import type { Types } from "mongoose";
import { connectDB } from "@/lib/db/connect";
import { Batch, Course, Enrolment, InstalmentPlan, Payment, type InstalmentPlanDoc } from "@/lib/db/models";
import { GRACE_DAYS, SOON_DAYS } from "./plan-limits";

const DAY = 86_400_000;

export type PlanStage = "paid" | "on_track" | "soon" | "late" | "paused";
type Part = { amount: number; dueOn: Date };
export type PlanProgress = {
  paid: number;
  balance: number;
  /** Every part still in the schedule, with what is left to pay of it. */
  parts: { amount: number; left: number; dueOn: Date }[];
  /** The earliest part not fully paid. */
  next: { left: number; dueOn: Date; pausesOn: Date } | null;
  stage: PlanStage;
};

/**
 * Where a plan stands. Payments fill the schedule from its earliest part, so paying a little less or more than one
 * instalment simply leaves more or less of the next.
 */
export function planProgress(plan: { total: number; parts: Part[] }, paid: number, now: Date): PlanProgress {
  const scheduled = plan.parts.reduce((n, p) => n + p.amount, 0);
  let credit = paid - (plan.total - scheduled); // paid since the schedule was last saved
  const parts = plan.parts.map((p) => {
    const used = Math.max(0, Math.min(credit, p.amount));
    credit -= used;
    return { amount: p.amount, left: p.amount - used, dueOn: p.dueOn };
  });
  const balance = Math.max(0, plan.total - paid);
  const due = balance > 0 ? parts.find((p) => p.left > 0) : undefined;
  if (!due) return { paid, balance, parts, next: null, stage: "paid" };
  const pausesOn = new Date(due.dueOn.getTime() + GRACE_DAYS * DAY);
  const stage = now > pausesOn ? "paused" : now > due.dueOn ? "late" : due.dueOn.getTime() - now.getTime() <= SOON_DAYS * DAY ? "soon" : "on_track";
  return { paid, balance, parts, next: { left: due.left, dueOn: due.dueOn, pausesOn }, stage };
}

type LeanPlan = InstalmentPlanDoc & { _id: Types.ObjectId };

async function paidByPlan(ids: Types.ObjectId[]): Promise<Map<string, { paid: number; count: number }>> {
  const rows = await Payment.aggregate<{ _id: Types.ObjectId; paid: number; count: number }>([{ $match: { plan: { $in: ids }, status: "paid" } }, { $group: { _id: "$plan", paid: { $sum: "$amount" }, count: { $sum: 1 } } }]);
  return new Map(rows.map((r) => [r._id.toString(), { paid: r.paid, count: r.count }]));
}

export async function progressOf(plan: LeanPlan, now = new Date()): Promise<PlanProgress> {
  return planProgress(plan, (await paidByPlan([plan._id])).get(plan._id.toString())?.paid ?? 0, now);
}

/**
 * Makes access match the plan: pauses it when an instalment is past its grace days, and opens it again once that is no
 * longer so. Only ever touches "active" and "paused", so an admin's own suspension or a refund stays as it is.
 */
export async function syncPlanAccess(planId: Types.ObjectId | string, now = new Date()): Promise<PlanProgress | null> {
  const plan = await InstalmentPlan.findById(planId).lean<LeanPlan>();
  if (!plan || plan.status === "refunded") return null;
  const progress = await progressOf(plan, now);
  if (plan.status === "active" && progress.stage === "paused") {
    await Enrolment.updateMany({ plan: plan._id, status: "active" }, { $set: { status: "paused" } });
    return progress;
  }
  await Enrolment.updateMany({ plan: plan._id, status: "paused" }, { $set: { status: "active" } });
  if (plan.status === "active" && progress.stage === "paid") await InstalmentPlan.updateOne({ _id: plan._id, status: "active" }, { $set: { status: "completed" } });
  return progress;
}

export type PlanView = {
  id: string; studentId: string; courses: string; batches: string; batchIds: string[]; status: string; total: number;
  /** The earliest exam of its batches; every instalment is due before it. */
  examDate: string | null;
  paid: number; balance: number; stage: PlanStage;
  /** How many payments have been made. */
  paidCount: number;
  parts: { amount: number; left: number; dueOn: string }[];
  next: { left: number; dueOn: string; pausesOn: string } | null;
};

/** Plans with their progress, for the student's and the admin's pages. Amounts are in paise. */
export async function listPlans(filter: { student?: string; status?: "active"; _id?: string }, now = new Date()): Promise<PlanView[]> {
  await connectDB();
  const plans = await InstalmentPlan.find(filter).sort({ createdAt: -1 }).lean<LeanPlan[]>();
  if (!plans.length) return [];
  const all = plans.flatMap((p) => p.unlocks);
  const [paid, courses, batches] = await Promise.all([
    paidByPlan(plans.map((p) => p._id)),
    Course.find({ _id: { $in: all.map((x) => x.course) } }, { title: 1 }).lean(),
    Batch.find({ _id: { $in: all.map((x) => x.batch) } }, { name: 1, examDate: 1 }).lean(),
  ]);
  const title = new Map(courses.map((c) => [c._id.toString(), c.title]));
  const batch = new Map(batches.map((b) => [b._id.toString(), b]));
  return plans.map((p) => {
    const g = planProgress(p, paid.get(p._id.toString())?.paid ?? 0, now);
    const exams = p.unlocks.map((x) => batch.get(x.batch.toString())?.examDate).filter((d) => !!d).sort((a, b) => a.getTime() - b.getTime());
    return {
      id: p._id.toString(), studentId: p.student.toString(), status: p.status ?? "active", total: p.total,
      courses: p.unlocks.map((x) => title.get(x.course.toString()) ?? "Course removed").join(" + "),
      batches: [...new Set(p.unlocks.map((x) => batch.get(x.batch.toString())?.name ?? "Batch removed"))].join(" + "),
      batchIds: p.unlocks.map((x) => x.batch.toString()),
      examDate: exams[0]?.toISOString() ?? null,
      paidCount: paid.get(p._id.toString())?.count ?? 0,
      paid: g.paid, balance: g.balance, stage: g.stage,
      parts: g.parts.map((x) => ({ ...x, dueOn: x.dueOn.toISOString() })),
      next: g.next && { left: g.next.left, dueOn: g.next.dueOn.toISOString(), pausesOn: g.next.pausesOn.toISOString() },
    };
  });
}
