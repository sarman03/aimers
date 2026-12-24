import mongoose, { type Types } from "mongoose";
import { z } from "zod";
import type { Actor } from "@/lib/admin/actor";
import { cancelClass, checkRefs, classToDoc, rescheduleClass, updateClass, type cancelSchema, type ClassInput, type ClassUpdateInput, type rescheduleSchema } from "@/lib/admin/classes/classes";
import { istDateTime } from "@/lib/admin/dates";
import { AdminRuleError, ClashError, FieldError, NotFoundError } from "@/lib/admin/errors";
import { checkbox } from "@/lib/admin/form-data";
import { writeAudit } from "@/lib/audit/write-audit";
import { isDay } from "@/lib/calendar/range";
import { connectDB } from "@/lib/db/connect";
import { APPROVED_CLASS, LiveClass, type LiveClassDoc } from "@/lib/db/models";
import { findClashes, type Clash } from "./clash";
import { notifyClassChange } from "./notify";
import { withdrawClassReminders } from "./reminders";
import { describeSchedule, lastRepeatDay, movedStart, repeatStarts, WEEKDAYS } from "./repeat";

/**
 * Repeating classes. Each date is an ordinary class of its own (reminders, attendance, recordings and joining know
 * nothing about repeats); classes scheduled together only share a `series` id, used to change several at once.
 */

export type LeanClass = LiveClassDoc & { _id: Types.ObjectId };
const oid = (id: string) => new mongoose.Types.ObjectId(id);
const MIN = 60_000;

const audit = (actor: Actor, action: string, seriesId: string, meta: Record<string, unknown>) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `class_series.${action}`, targetType: "class_series", targetId: seriesId, meta });

// ---------- Scheduling ----------

const repeatSchema = z.object({
  repeat: checkbox,
  days: z.array(z.enum(WEEKDAYS.map((d) => d.value))).default([]),
  until: z.string().default(""),
  /** Leave out the dates that clash with another class. */
  skipClashes: checkbox,
});
export type Repeat = { starts: string[]; skipClashes: boolean };

/** The form's Repeat fields: null when the class doesn't repeat, otherwise every start time. */
export function parseRepeat(values: Record<string, unknown>, startAt: string): Repeat | null {
  const p = repeatSchema.safeParse(values);
  if (!p.success) throw new FieldError("days", "Choose the days again");
  if (!p.data.repeat) return null;
  const { days, until, skipClashes } = p.data;
  const first = startAt.slice(0, 10);
  if (days.length === 0) throw new FieldError("days", "Choose at least one day");
  if (!isDay(until)) throw new FieldError("until", "Choose the last date");
  if (until > lastRepeatDay(first)) throw new FieldError("until", "Choose a date within 6 months of the first class");
  const starts = repeatStarts(startAt, days, until);
  if (starts.length < 2) throw new FieldError("until", "This makes fewer than 2 classes. Choose a later date, or untick Repeat.");
  return { starts, skipClashes };
}

const clashText = (clashes: Clash[]) => clashes.map((c) => c.text);

/**
 * Creates one class per start time. Clashing dates stop everything with the full list, until the person chooses to
 * leave them out (or, for an admin, to keep them).
 */
export async function createSeries(input: ClassInput, repeat: Repeat, actor: Actor, as: { teacher: Types.ObjectId | null; approval: "approved" | "pending" }): Promise<{ classes: LeanClass[]; skipped: number }> {
  await connectDB();
  await checkRefs(input);
  const all = repeat.starts.map(istDateTime);
  const clashes = actor.role === "admin" && input.allowClash && !repeat.skipClashes ? [] : await findClashes({ batches: input.batches.map(oid), durationMin: input.durationMin, teacher: as.teacher, starts: all });
  if (clashes.length > 0 && !repeat.skipClashes) {
    throw new ClashError(`${clashes.length === 1 ? "1 of the dates clashes" : `${clashes.length} of the ${all.length} dates clash`} with another class. Nothing is scheduled yet.`, clashText(clashes));
  }
  const taken = new Set(clashes.map((c) => c.startAt.getTime()));
  const starts = all.filter((s) => !taken.has(s.getTime()));
  if (starts.length === 0) throw new AdminRuleError("Every date clashes with another class. Choose another time.");
  const series = new mongoose.Types.ObjectId();
  const docs = await LiveClass.insertMany(starts.map((startAt) => ({
    ...classToDoc(input), teacher: as.teacher, startAt, durationMin: input.durationMin, createdBy: oid(actor.id), approval: as.approval, series,
  })));
  await audit(actor, as.approval === "pending" ? "requested" : "created", series.toString(), { title: input.title, classes: starts.length, from: starts[0], to: starts[starts.length - 1], skipped: clashes.length });
  return { classes: docs.map((d) => d.toObject() as LeanClass), skipped: clashes.length };
}

// ---------- Changing this and all later classes ----------

export type SeriesInfo = { summary: string; later: number };

const sameApproval = (c: { approval?: string | null }) => (c.approval === "pending" || c.approval === "declined" ? { approval: c.approval as "pending" | "declined" } : APPROVED_CLASS);

/** This class and the later ones of its set that can still change: not cancelled, not started. Earliest first. */
async function thisAndLater(cls: LeanClass, now = new Date()): Promise<LeanClass[]> {
  const later = cls.series
    ? await LiveClass.find({ series: cls.series, _id: { $ne: cls._id }, status: { $ne: "cancelled" }, startAt: { $gte: cls.startAt, $gt: now }, ...sameApproval(cls) }).sort({ startAt: 1 }).lean<LeanClass[]>()
    : [];
  return [cls, ...later];
}

/** For the class page and the calendar panel; null for a class that doesn't repeat. Counts only classes in the same state. */
export async function seriesInfo(id: string, now = new Date()): Promise<SeriesInfo | null> {
  if (!mongoose.isValidObjectId(id)) return null;
  await connectDB();
  const cls = await LiveClass.findById(id).lean<LeanClass>();
  if (!cls?.series) return null;
  const [all, later] = await Promise.all([
    LiveClass.find({ series: cls.series, $or: [{ _id: cls._id }, { status: { $ne: "cancelled" }, ...sameApproval(cls) }] }, { startAt: 1 }).lean(),
    thisAndLater(cls, now),
  ]);
  return { summary: describeSchedule(all.map((c) => c.startAt)), later: later.length - 1 };
}

async function load(id: string): Promise<LeanClass> {
  if (!mongoose.isValidObjectId(id)) throw new NotFoundError("This class");
  await connectDB();
  const cls = await LiveClass.findById(id).lean<LeanClass>();
  if (!cls) throw new NotFoundError("This class");
  return cls;
}

export type Scope = "one" | "later";
export const scopeOf = (v: unknown): Scope => (v === "later" ? "later" : "one");
export type SeriesChange = { emailed: number; changed: LeanClass[] };

const allBatches = (list: LeanClass[]) => [...new Map(list.flatMap((c) => c.batches).map((b) => [b.toString(), b])).values()];
const withdraw = (list: LeanClass[]) => Promise.all(list.filter((c) => c.reminderSentFor).map((c) => withdrawClassReminders(c._id.toString())));

/** A clash in any of these moves or edits stops all of them, unless an admin keeps it anyway. */
async function assertNoClashes(list: { cls: LeanClass; startAt: Date; durationMin: number; batches: Types.ObjectId[]; teacher: Types.ObjectId | null }[], allowClash: boolean | undefined, actor: Actor) {
  if (actor.role === "admin" && allowClash) return;
  const excludeIds = list.map((x) => x.cls._id);
  // Classes with the same batches, teacher and length are checked together: usually all of them.
  const groups = Map.groupBy(list, (x) => [x.durationMin, x.teacher, ...x.batches].join());
  const clashes = (await Promise.all([...groups.values()].map((g) => findClashes({ batches: g[0].batches, teacher: g[0].teacher, durationMin: g[0].durationMin, starts: g.map((x) => x.startAt), excludeIds })))).flat();
  if (clashes.length === 0) return;
  throw new ClashError(`${clashes.length === 1 ? "1 class clashes" : `${clashes.length} classes clash`} with another class, so nothing was changed. ${actor.role === "admin" ? 'Tick "Schedule anyway" to keep both.' : "Choose another time."}`, clashText(clashes));
}

export async function rescheduleSeries(id: string, input: z.infer<typeof rescheduleSchema>, scope: Scope, actor: Actor): Promise<SeriesChange> {
  const cls = await load(id);
  if (scope === "one" || !cls.series) {
    const { emailed } = await rescheduleClass(id, input, actor);
    return { emailed, changed: [await load(id)] };
  }
  if (cls.status === "cancelled") throw new AdminRuleError("A cancelled class can't be rescheduled.");
  const before = await thisAndLater(cls);
  const moves = before.map((c) => ({ cls: c, startAt: movedStart(c.startAt, cls.startAt, input.startAt), durationMin: input.durationMin, batches: c.batches, teacher: c.teacher ?? null }));
  const real = moves.filter((m) => m.startAt.getTime() !== m.cls.startAt.getTime() || m.durationMin !== m.cls.durationMin);
  if (real.length === 0) throw new FieldError("startAt", "Choose a different time");
  const order = moves.map((m) => m.startAt.getTime()).sort((a, b) => a - b);
  if (order.some((t, i) => i > 0 && t < order[i - 1] + input.durationMin * MIN)) throw new AdminRuleError("Two classes of this set would be at the same time, because one was moved earlier by itself. Move or cancel that one first.");
  await assertNoClashes(moves, input.allowClash, actor);

  const pending = cls.approval === "pending"; // students never saw these, so they simply move
  await LiveClass.bulkWrite(real.map((m) => ({
    updateOne: {
      filter: { _id: m.cls._id, status: { $ne: "cancelled" as const }, startAt: m.cls.startAt },
      update: pending
        ? { $set: { startAt: m.startAt, durationMin: m.durationMin } }
        : { $set: { startAt: m.startAt, durationMin: m.durationMin, status: "rescheduled" as const }, $push: { previousStartAt: m.cls.startAt } },
    },
  })));
  await withdraw(before);
  const changed = await LiveClass.find({ _id: { $in: before.map((c) => c._id) } }).sort({ startAt: 1 }).lean<LeanClass[]>();
  const { emailed } = await notifyClassChange(
    { ...changed[0], title: cls.title, batches: allBatches(changed) },
    { kind: "rescheduled", oldStartAt: cls.startAt, reason: input.reason },
    actor.id,
    changed.length > 1 ? { oldTime: describeSchedule(before.map((c) => c.startAt)), newTime: describeSchedule(changed.map((c) => c.startAt)) } : undefined,
  );
  await audit(actor, "rescheduled", cls.series.toString(), { fromClass: id, classes: changed.length, from: cls.startAt, to: istDateTime(input.startAt), reason: input.reason, emailed });
  return { emailed, changed };
}

export async function cancelSeries(id: string, input: z.infer<typeof cancelSchema>, scope: Scope, actor: Actor): Promise<SeriesChange> {
  const cls = await load(id);
  if (scope === "one" || !cls.series) {
    const { emailed } = await cancelClass(id, input, actor);
    return { emailed, changed: [cls] };
  }
  if (cls.status === "cancelled") throw new AdminRuleError("This class is already cancelled.");
  const list = await thisAndLater(cls);
  await LiveClass.updateMany({ _id: { $in: list.map((c) => c._id) }, status: { $ne: "cancelled" } }, { $set: { status: "cancelled", cancelReason: input.reason } });
  await withdraw(list);
  const { emailed } = await notifyClassChange({ ...cls, batches: allBatches(list) }, { kind: "cancelled", reason: input.reason }, actor.id, list.length > 1 ? { oldTime: describeSchedule(list.map((c) => c.startAt)) } : undefined);
  await audit(actor, "cancelled", cls.series.toString(), { fromClass: id, classes: list.length, reason: input.reason, emailed });
  return { emailed, changed: list };
}

/** Edits everything except the time. For later classes, only what was changed here: their own chapter or title stays. */
export async function updateSeries(id: string, input: ClassUpdateInput, scope: Scope, actor: Actor): Promise<number> {
  const cls = await load(id);
  if (scope === "one" || !cls.series) {
    await updateClass(id, input, actor);
    return 1;
  }
  await checkRefs(input);
  const next: Record<string, unknown> = classToDoc(input);
  const now = cls as unknown as Record<string, unknown>;
  const same = (a: unknown, b: unknown) => String(a ?? "") === String(b ?? "");
  const changes = Object.fromEntries(Object.entries(next).filter(([k, v]) => !same(v, now[k])));
  // A chapter belongs to its subject and a topic to its chapter, so they change together.
  if ("subject" in changes) changes.chapter = next.chapter;
  if ("subject" in changes || "chapter" in changes) changes.topic = next.topic;
  if (cls.status === "cancelled") throw new AdminRuleError("A cancelled class can't be edited.");
  if (Object.keys(changes).length === 0) return 0;
  const list = await thisAndLater(cls);
  if ("batches" in changes || "teacher" in changes) {
    const as = { batches: next.batches as Types.ObjectId[], teacher: next.teacher as Types.ObjectId | null };
    await assertNoClashes(list.map((c) => ({ cls: c, startAt: c.startAt, durationMin: c.durationMin, batches: "batches" in changes ? as.batches : c.batches, teacher: "teacher" in changes ? as.teacher : (c.teacher ?? null) })), input.allowClash, actor);
  }
  await LiveClass.updateMany({ _id: { $in: list.map((c) => c._id) }, status: { $ne: "cancelled" } }, { $set: changes });
  await audit(actor, "updated", cls.series.toString(), { fromClass: id, classes: list.length, fields: Object.keys(changes) });
  return list.length;
}

// ---------- Approving a teacher's set ----------

/** Every class of this one's set (or just this one) that still waits for the admin and hasn't started. */
export async function waitingWith(cls: LeanClass, now = new Date()): Promise<LeanClass[]> {
  if (!cls.series) return [cls];
  return LiveClass.find({ series: cls.series, approval: "pending", status: { $ne: "cancelled" }, startAt: { $gt: now } }).sort({ startAt: 1 }).lean<LeanClass[]>();
}

export async function assertApprovable(list: LeanClass[], allowClash: boolean | undefined, actor: Actor): Promise<void> {
  await assertNoClashes(list.map((c) => ({ cls: c, startAt: c.startAt, durationMin: c.durationMin, batches: c.batches, teacher: c.teacher ?? null })), allowClash, actor);
}
