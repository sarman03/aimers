import { toCsv } from "@/lib/csv";
import mongoose from "mongoose";
import { z } from "zod";
import { todayInIndia } from "@/lib/auth/age";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Batch, Course, Enrolment, InstalmentPlan, Payment, PAYMENT_STATUSES } from "@/lib/db/models";
import { activateEnrolment } from "@/lib/payments/enrolment";
import { markRequestsActivated } from "@/lib/enrolments/requests";
import { METHOD_LABELS, unlockLabels, unlocksOf } from "@/lib/payments/student";
import type { Actor } from "../actor";
import { resolveBatches } from "../catalog/access";
import { FieldError, NotFoundError } from "../errors";
import { objectId, optionalText } from "../form-data";
import { paymentFields } from "./fields";
import { assertNoOpenPlan, checkSchedule, type ScheduleInput } from "./instalments";
import { findOrCreateStudent, usersCollection } from "../students/accounts";

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
const PAGE_SIZE = 25;

const istDayStart = (d: Date) => new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d)}T00:00:00+05:30`);

export const offlinePaymentSchema = z.object({
  studentEmail: z.email({ error: "Enter a valid email address" }).trim().toLowerCase(),
  studentName: optionalText(100),
  batchIds: z.array(objectId).min(1, "Choose at least one course or test series").max(50),
  ...paymentFields,
});
export type OfflinePaymentInput = z.infer<typeof offlinePaymentSchema>;

/** With a schedule, this is the first instalment of a fee paid in parts: access opens now, for the full period. */
export async function recordOfflinePayment(
  input: OfflinePaymentInput,
  actor: Actor,
  schedule?: ScheduleInput,
): Promise<{ paymentId: string; studentId: string; createdStudent: boolean; extended: boolean }> {
  await connectDB();
  const [batch, ...others] = await resolveBatches(input.batchIds);
  const courses = schedule ? await Course.find({ _id: { $in: [batch, ...others].map((b) => b.course) } }, { kind: 1, validityDays: 1 }).lean() : [];
  if (courses.some((c) => c.kind === "test_series")) throw new FieldError("batchIds", "Only courses can be paid in instalments. Untick the test series");
  const accessEnds = new Date(Date.now() + Math.min(...courses.map((c) => c.validityDays ?? 365)) * 86_400_000);
  const plan = schedule && checkSchedule(schedule, input.amount * 100, accessEnds);
  const student = await findOrCreateStudent({ email: input.studentEmail, name: input.studentName }, actor);
  await assertNoOpenPlan(student.id, input.batchIds);
  const wasActive = await Enrolment.exists({ student: student.id, batch: { $in: [batch, ...others].map((b) => b._id) }, status: "active", validUntil: { $gt: new Date() } });
  const unlocks = [batch, ...others].map((b) => ({ course: b.course, batch: b._id }));
  const planDoc = plan && await InstalmentPlan.create({ student: student.id, unlocks, ...plan, createdBy: actor.id });
  const p = await Payment.create({
    ...(planDoc && { plan: planDoc._id, instalment: { number: 1, paid: input.amount * 100, total: planDoc.total } }),
    student: student.id, course: batch.course, batch: batch._id, alsoUnlocks: others.map((b) => ({ course: b.course, batch: b._id })), amount: input.amount * 100, method: input.method, gateway: "none",
    reference: input.reference, note: input.note, paidAt: new Date(`${input.paidOn}T12:00:00+05:30`), recordedBy: actor.id,
  }).catch(async (err) => {
    if (planDoc) await InstalmentPlan.deleteOne({ _id: planDoc._id }); // no payment, so no plan
    throw err;
  });
  const { receiptNo } = await activateEnrolment(p._id.toString());
  await markRequestsActivated(student.id, [batch, ...others].map((b) => b.course.toString()));
  await writeAudit({
    actorId: actor.id, actorRole: actor.role, action: "payment.offline_recorded", targetType: "payment", targetId: p._id.toString(),
    meta: { student: student.id, batches: input.batchIds, amount: input.amount, method: input.method, receiptNo, ...(planDoc && { plan: planDoc._id.toString(), total: planDoc.total / 100 }) },
  });
  return { paymentId: p._id.toString(), studentId: student.id, createdStudent: student.created, extended: !!wasActive };
}

export type AdminPaymentRow = {
  id: string; receiptNo: string | null; date: string; amount: number; method: string; status: PaymentStatus; reference: string;
  /** Which instalment this is, for a fee paid in parts. */
  instalment: number | null;
  student: { id: string; name: string; email: string }; course: string; batch: string;
};

async function studentIdsMatching(q: string): Promise<mongoose.Types.ObjectId[]> {
  const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  const users = await usersCollection().find({ $or: [{ email: rx }, { name: rx }, { mobile: rx }] }, { projection: { _id: 1 } }).limit(500).toArray();
  return users.map((u) => u._id as mongoose.Types.ObjectId);
}

async function buildFilter(opts: { status?: PaymentStatus | "all"; q?: string; studentId?: string }) {
  const filter: Record<string, unknown> = {};
  if (opts.status && opts.status !== "all") filter.status = opts.status;
  if (opts.studentId) filter.student = new mongoose.Types.ObjectId(opts.studentId);
  const q = opts.q?.trim();
  if (q) {
    const or: Record<string, unknown>[] = [{ student: { $in: await studentIdsMatching(q) } }, { receiptNo: q.toUpperCase() }];
    if (q.length >= 3) or.push({ reference: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") });
    filter.$or = or;
  }
  return filter;
}

async function toRows(docs: Awaited<ReturnType<typeof findPayments>>): Promise<AdminPaymentRow[]> {
  const [users, courses, batches] = await Promise.all([
    usersCollection().find({ _id: { $in: docs.map((d) => d.student) } }, { projection: { name: 1, email: 1 } }).toArray(),
    Course.find({ _id: { $in: docs.flatMap(unlocksOf).map((x) => x.course) } }, { title: 1 }).lean(),
    Batch.find({ _id: { $in: docs.flatMap(unlocksOf).map((x) => x.batch) } }, { name: 1 }).lean(),
  ]);
  const u = new Map(users.map((x) => [x._id.toString(), x]));
  const c = new Map(courses.map((x) => [x._id.toString(), x.title]));
  const b = new Map(batches.map((x) => [x._id.toString(), x.name]));
  return docs.map((d) => {
    const user = u.get(d.student.toString());
    return {
      id: d._id.toString(),
      receiptNo: d.receiptNo ?? null,
      date: (d.paidAt ?? d.createdAt ?? new Date()).toISOString(),
      amount: d.amount,
      method: d.method,
      status: (d.status ?? "created") as PaymentStatus,
      reference: d.reference ?? "",
      instalment: d.instalment?.number ?? null,
      student: { id: d.student.toString(), name: String(user?.name ?? "Deleted user"), email: String(user?.email ?? "") },
      ...unlockLabels(d, (id) => c.get(id), (id) => b.get(id)),
    };
  });
}

function findPayments(filter: Record<string, unknown>, skip = 0, limit = 0) {
  return Payment.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean();
}

export async function listPaymentsAdmin(opts: { status: PaymentStatus | "all"; q?: string; page?: number; studentId?: string }) {
  await connectDB();
  const page = Math.max(1, Math.floor(opts.page ?? 1) || 1);
  const filter = await buildFilter(opts);
  const [docs, total] = await Promise.all([findPayments(filter, (page - 1) * PAGE_SIZE, PAGE_SIZE), Payment.countDocuments(filter)]);
  return { rows: await toRows(docs), total, pageSize: PAGE_SIZE };
}

export async function getPaymentAdmin(id: string): Promise<AdminPaymentRow> {
  if (!mongoose.isValidObjectId(id)) throw new NotFoundError("This payment");
  await connectDB();
  const doc = await Payment.findById(id).lean();
  if (!doc) throw new NotFoundError("This payment");
  return (await toRows([doc]))[0];
}

export async function paymentStats(now = new Date()) {
  await connectDB();
  const today = istDayStart(now);
  const ym = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit" }).format(now);
  const month = new Date(`${ym}-01T00:00:00+05:30`);
  const sum = async (from: Date) =>
    (await Payment.aggregate<{ t: number }>([{ $match: { status: "paid", paidAt: { $gte: from } } }, { $group: { _id: null, t: { $sum: "$amount" } } }]))[0]?.t ?? 0;
  const [revenueToday, revenueMonth, activeEnrolments, recent] = await Promise.all([
    sum(today),
    sum(month),
    Enrolment.countDocuments({ status: "active", validUntil: { $gt: now } }),
    findPayments({ status: "paid" }, 0, 5),
  ]);
  return { revenueToday, revenueMonth, activeEnrolments, recent: await toRows(recent) };
}

/** Spreadsheet-safe CSV: quotes every cell and defuses cells that Excel would treat as formulas. */
export { toCsv };

export async function exportPaymentsCsv(opts: { status: PaymentStatus | "all"; q?: string }): Promise<string> {
  await connectDB();
  const rows = await toRows(await findPayments(await buildFilter(opts), 0, 10_000));
  return toCsv([
    ["Receipt no", "Date", "Student", "Email", "Course", "Batch", "Amount (Rs)", "Method", "Status", "Reference", "Instalment"],
    ...rows.map((r) => [
      r.receiptNo ?? "", todayInIndia(new Date(r.date)), r.student.name, r.student.email, r.course, r.batch, r.amount / 100, METHOD_LABELS[r.method] ?? r.method, r.status, r.reference, r.instalment ?? "",
    ]),
  ]);
}
