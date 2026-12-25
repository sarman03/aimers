import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Batch, Course, TeacherAssignment, type CourseDoc } from "@/lib/db/models";
import { deleteImageByUrl, saveImage } from "@/lib/media/images";
import type { Actor } from "../actor";
import { AdminRuleError, NotFoundError } from "../errors";

export const MAX_SCHEDULE_PAGES = 4;
/** Wide enough for the small print of a printed timetable; other site images are kept smaller. */
const MAX_EDGE = 2400;

/** The schedule of a course or test series as uploaded pictures, page by page. */
export type SeriesSchedule = { images: string[]; isPublic: boolean; updatedAt: string | null };

export function toSchedule(s: CourseDoc["schedule"]): SeriesSchedule {
  return { images: [...(s?.images ?? [])], isPublic: s?.isPublic ?? true, updatedAt: s?.updatedAt?.toISOString() ?? null };
}

/** Admins may change any schedule; teachers only those of the courses and series they are assigned to. */
async function assertCanEdit(id: string, actor: Actor): Promise<"course" | "test_series"> {
  await connectDB();
  const missing = new NotFoundError("This course or test series");
  if (!/^[a-f0-9]{24}$/.test(id)) throw missing;
  const series = await Course.findOne({ _id: id }, { kind: 1 }).lean();
  if (!series) throw missing;
  const kind = series.kind === "test_series" ? "test_series" : "course";
  if (actor.role === "admin") return kind;
  const batches = (await Batch.find({ course: series._id }, { _id: 1 }).lean()).map((b) => b._id);
  if (actor.role !== "teacher" || !(await TeacherAssignment.exists({ teacher: actor.id, batch: { $in: batches } }))) throw missing;
  return kind;
}

const stamp = (actor: Actor) => ({ "schedule.updatedAt": new Date(), "schedule.updatedBy": actor.id });
const audit = (actor: Actor, kind: string, id: string, change: string) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `${kind}.schedule_${change}`, targetType: "course", targetId: id });

/** Adds a page at the end, or puts the new image in the place of `replaces`. */
export async function saveSchedulePage(id: string, file: File, actor: Actor, replaces?: string): Promise<void> {
  const kind = await assertCanEdit(id, actor);
  const url = await saveImage(file, { maxEdge: MAX_EDGE, actorId: actor.id, private: true });
  let saved = false;
  try {
    // The filter holds the limit, so two uploads at once can't pass it together.
    const res = replaces
      ? await Course.updateOne({ _id: id, "schedule.images": replaces }, { $set: { "schedule.images.$": url, ...stamp(actor) } })
      : await Course.updateOne({ _id: id, [`schedule.images.${MAX_SCHEDULE_PAGES - 1}`]: { $exists: false } }, { $push: { "schedule.images": url }, $set: stamp(actor) });
    saved = res.matchedCount > 0;
  } finally {
    if (!saved) await deleteImageByUrl(url);
  }
  if (!saved) throw new AdminRuleError(replaces ? "This page was already changed. Reload to see the latest schedule." : `A schedule can have up to ${MAX_SCHEDULE_PAGES} pages. Replace or remove one first.`);
  if (replaces) await deleteImageByUrl(replaces);
  await audit(actor, kind, id, replaces ? "replaced" : "added");
}

export async function removeSchedulePage(id: string, url: string, actor: Actor): Promise<void> {
  const kind = await assertCanEdit(id, actor);
  const res = await Course.updateOne({ _id: id, "schedule.images": url }, { $pull: { "schedule.images": url }, $set: stamp(actor) });
  if (res.matchedCount === 0) throw new AdminRuleError("This page was already removed. Reload to see the latest schedule.");
  await deleteImageByUrl(url);
  await audit(actor, kind, id, "removed");
}

/** Students who have it always see the schedule; this decides whether the website shows it too. */
export async function setSchedulePublic(id: string, isPublic: boolean, actor: Actor): Promise<void> {
  const kind = await assertCanEdit(id, actor);
  await Course.updateOne({ _id: id }, { $set: { "schedule.isPublic": isPublic } });
  await audit(actor, kind, id, isPublic ? "shown" : "hidden");
}
