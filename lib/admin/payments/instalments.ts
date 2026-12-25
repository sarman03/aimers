import mongoose from "mongoose";
import { z } from "zod";
import { todayInIndia } from "@/lib/auth/age";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Enrolment, InstalmentPlan, Payment } from "@/lib/db/models";
import { withdrawEmails } from "@/lib/email/queue";
import { formatDate, formatINR } from "@/lib/format";
import { sendInstalmentConfirmation } from "@/lib/payments/instalment-emails";
import { listPlans, progressOf, syncPlanAccess, type PlanView } from "@/lib/payments/instalments";
import { MAX_INSTALMENTS } from "@/lib/payments/plan-limits";
import { nextReceiptNo } from "@/lib/payments/receipt-number";
import type { Actor } from "../actor";
import { endOfIstDay, toDateInput } from "../dates";
import { AdminRuleError, FieldError, NotFoundError } from "../errors";
import { collectRows, intField, objectId } from "../form-data";
import { usersCollection } from "../students/accounts";
import { paymentFields } from "./fields";

const rupees = (paise: number) => formatINR(paise / 100);

const partSchema = z.object({
  amount: intField("Amount", 1, 1_000_000),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a due date"),
});

/** The instalments still to come: amounts in whole rupees, dates from today on and in order. */
export const scheduleSchema = z
  .object({
    planTotal: intField("Total fee", 1, 5_000_000),
    parts: z.array(z.record(z.string(), z.string())).min(1, "Add at least one more instalment").max(MAX_INSTALMENTS - 1, `At most ${MAX_INSTALMENTS} instalments in all`),
  })
  .transform((v, ctx) => {
    const parts: { amount: number; date: string }[] = [];
    const fail = (message: string) => ctx.addIssue({ code: "custom", path: ["parts"], message });
    for (const [i, raw] of v.parts.entries()) {
      const row = partSchema.safeParse(raw);
      const name = v.parts.length === 1 ? "The next instalment" : `Remaining instalment ${i + 1}`;
      if (!row.success) fail(`${name}: enter a whole amount and a due date`);
      else if (row.data.date < todayInIndia()) fail(`${name}: the due date can't be in the past`);
      else if (parts.length > 0 && row.data.date <= parts[parts.length - 1].date) fail(`${name}: the due date must be after the one before it`);
      else parts.push(row.data);
      if (parts.length !== i + 1) return z.NEVER; // one problem at a time
    }
    return { total: v.planTotal, parts };
  });
export type ScheduleInput = z.infer<typeof scheduleSchema>;

/** The schedule's fields as sent by components/admin/payments/instalment-fields.tsx. */
export const scheduleValues = (fd: FormData) => ({
  planTotal: fd.get("planTotal"),
  parts: collectRows(fd, "due", ["amount", "date"], MAX_INSTALMENTS, (r) => !r.amount && !r.date),
});

/** The schedule must add up with what is already paid, and finish before access ends. Returns it ready to store. */
export function checkSchedule(input: ScheduleInput, paid: number, accessEnds: Date | null) {
  const total = input.total * 100;
  const sum = paid + input.parts.reduce((n, p) => n + p.amount * 100, 0);
  if (sum !== total) throw new FieldError("parts", `The payments add up to ${rupees(sum)}, but the total fee is ${rupees(total)}`);
  const last = input.parts[input.parts.length - 1].date;
  if (accessEnds && last >= toDateInput(accessEnds)) throw new FieldError("parts", `The last instalment must be due before access ends on ${formatDate(accessEnds.toISOString())}`);
  return { total, parts: input.parts.map((p) => ({ amount: p.amount * 100, dueOn: endOfIstDay(p.date) })) };
}

/** Free access or a full payment on top of an open plan would leave the plan's balance wrong, so both are refused. */
export async function assertNoOpenPlan(studentId: string, batchIds: string[], field = "batchIds"): Promise<void> {
  if (await InstalmentPlan.exists({ student: studentId, status: "active", "unlocks.batch": { $in: batchIds } })) {
    throw new FieldError(field, "This student is paying for this course in instalments. Use Instalments on the student's page");
  }
}

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown>) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `instalments.${action}`, targetType: "instalment_plan", targetId: id, meta });

async function openPlan(id: string) {
  if (!mongoose.isValidObjectId(id)) throw new NotFoundError("This instalment plan");
  await connectDB();
  const plan = await InstalmentPlan.findById(id).lean();
  if (!plan) throw new NotFoundError("This instalment plan");
  if (plan.status !== "active") throw new AdminRuleError("Nothing more is due on this plan. Reload the page to see it as it is now.");
  return plan;
}

export const instalmentSchema = z.object({ planId: objectId, ...paymentFields });

/** Records a later instalment with its own receipt. It never adds time; it only reopens access that was paused. */
export async function recordInstalment(input: z.infer<typeof instalmentSchema>, actor: Actor): Promise<{ balance: number; stage: string }> {
  const plan = await openPlan(input.planId);
  const before = await progressOf(plan);
  const amount = input.amount * 100;
  if (amount > before.balance) throw new FieldError("amount", `Only ${rupees(before.balance)} is left to pay`);
  const [first, ...rest] = plan.unlocks;
  const number = (await Payment.countDocuments({ plan: plan._id, status: "paid" })) + 1;
  const receiptNo = await nextReceiptNo();
  const payment = await Payment.create({
    student: plan.student, course: first.course, batch: first.batch, alsoUnlocks: rest.map((x) => ({ course: x.course, batch: x.batch })),
    amount, method: input.method, gateway: "none", status: "paid", reference: input.reference, note: input.note,
    paidAt: new Date(`${input.paidOn}T12:00:00+05:30`), receiptNo, recordedBy: actor.id,
    plan: plan._id, instalment: { number, paid: before.paid + amount, total: plan.total },
  });
  const after = (await syncPlanAccess(plan._id))!;
  await withdrawEmails(`plan:${plan._id}`, "Payment received");
  await audit(actor, "payment_recorded", plan._id.toString(), { student: plan.student.toString(), payment: payment._id.toString(), amount: input.amount, method: input.method, receiptNo, balance: after.balance / 100 });
  await sendInstalmentConfirmation(payment._id.toString()).catch((err) => console.error("[instalments] confirmation email failed", err));
  return { balance: after.balance, stage: after.stage };
}

/** Changes what is still to come: more time, other amounts, or another total. What is already paid stays. */
export async function updateSchedule(id: string, input: ScheduleInput, actor: Actor): Promise<void> {
  const plan = await openPlan(id);
  const [view] = await listPlans({ _id: id });
  const room = Math.max(1, MAX_INSTALMENTS - view.paidCount);
  if (input.parts.length > room) throw new FieldError("parts", `${view.paidCount} already paid, so at most ${room} more (${MAX_INSTALMENTS} instalments in all)`);
  // Access already over (or for life) sets no limit.
  const first = await Enrolment.findOne({ plan: plan._id, validUntil: { $gt: new Date() } }, { validUntil: 1 }).sort({ validUntil: 1 }).lean();
  const next = checkSchedule(input, view.paid, first?.validUntil ?? null);
  await InstalmentPlan.updateOne({ _id: plan._id, status: "active" }, { $set: next });
  await syncPlanAccess(plan._id);
  await withdrawEmails(`plan:${plan._id}`, "Schedule changed");
  await audit(actor, "schedule_changed", id, { student: plan.student.toString(), from: { total: plan.total, parts: plan.parts }, to: next });
}

/** Stops expecting the rest. The student keeps their access. */
export async function closePlan(id: string, actor: Actor): Promise<void> {
  const plan = await openPlan(id);
  const { balance } = await progressOf(plan);
  await InstalmentPlan.updateOne({ _id: plan._id, status: "active" }, { $set: { status: "closed" } });
  await syncPlanAccess(plan._id);
  await withdrawEmails(`plan:${plan._id}`, "Plan closed");
  await audit(actor, "closed", id, { student: plan.student.toString(), unpaid: balance / 100 });
}

export type FeeDueRow = PlanView & { student: { name: string; email: string; mobile: string } };

/** Every student who still owes an instalment, the longest overdue first. */
export async function listFeesDue(now = new Date()): Promise<FeeDueRow[]> {
  const plans = (await listPlans({ status: "active" }, now)).filter((p) => p.next);
  const users = await usersCollection().find({ _id: { $in: plans.map((p) => new mongoose.Types.ObjectId(p.studentId)) } }, { projection: { name: 1, email: 1, mobile: 1 } }).toArray();
  const byId = new Map(users.map((u) => [u._id.toString(), u]));
  return plans
    .map((p) => {
      const u = byId.get(p.studentId);
      return { ...p, student: { name: String(u?.name ?? "Deleted user"), email: String(u?.email ?? ""), mobile: String(u?.mobile ?? "") } };
    })
    .sort((a, b) => a.next!.dueOn.localeCompare(b.next!.dueOn));
}

/** Late or paused, for the admin's home page. */
export async function countFeesLate(): Promise<number> {
  return (await listPlans({ status: "active" })).filter((p) => p.stage === "late" || p.stage === "paused").length;
}
