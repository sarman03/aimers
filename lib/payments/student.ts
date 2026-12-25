import mongoose, { type Types } from "mongoose";
import { toSchedule, type SeriesSchedule } from "@/lib/admin/catalog/series-schedule";
import { connectDB } from "@/lib/db/connect";
import { Batch, Course, Enrolment, Payment } from "@/lib/db/models";

const DAY = 86_400_000;
export const EXPIRY_WARNING_DAYS = 15;

export type EnrolmentState = "active" | "expiring" | "expired" | "paused" | "suspended" | "refunded";
export type MyEnrolment = {
  id: string;
  course: { id: string; title: string; slug: string; isSeries: boolean; schedule: SeriesSchedule };
  batch: { id: string; name: string; startDate: string };
  state: EnrolmentState;
  daysLeft: number;
  validFrom: string;
  validUntil: string;
};
export type PaymentRow = {
  id: string;
  receiptNo: string | null;
  amount: number; // paise
  method: string;
  status: string;
  reference: string;
  date: string;
  course: string;
  batch: string;
  /** For a fee paid in parts, as it stood when this was recorded (paise). */
  instalment: { number: number; paid: number; total: number } | null;
};
export type ReceiptData = PaymentRow & { student: { name: string; email: string; mobile: string } };

export const METHOD_LABELS: Record<string, string> = {
  online: "Online payment",
  bank_transfer: "Bank transfer",
  upi_offline: "UPI or QR",
  cash: "Cash",
  other: "Other",
  free: "Free enrolment",
};

export function enrolmentState(e: { status: string; validUntil: Date }, now = new Date()): { state: EnrolmentState; daysLeft: number } {
  const daysLeft = Math.max(0, Math.ceil((e.validUntil.getTime() - now.getTime()) / DAY));
  if (e.status === "paused" && e.validUntil <= now) return { state: "expired", daysLeft: 0 };
  if (e.status === "paused" || e.status === "suspended" || e.status === "refunded") return { state: e.status, daysLeft };
  if (e.status === "expired" || e.validUntil <= now) return { state: "expired", daysLeft: 0 };
  return { state: daysLeft <= EXPIRY_WARNING_DAYS ? "expiring" : "active", daysLeft };
}

type Lean<T> = T & { _id: Types.ObjectId };

async function lookups(courseIds: Types.ObjectId[], batchIds: Types.ObjectId[]) {
  const [courses, batches] = await Promise.all([
    Course.find({ _id: { $in: courseIds } }, { title: 1, slug: 1, kind: 1, schedule: 1 }).lean(),
    Batch.find({ _id: { $in: batchIds } }, { name: 1, startDate: 1 }).lean(),
  ]);
  return { course: new Map(courses.map((c) => [c._id.toString(), c])), batch: new Map(batches.map((b) => [b._id.toString(), b])) };
}

function toEnrolment(
  e: Lean<{ course: Types.ObjectId; batch: Types.ObjectId; status: string; validFrom: Date; validUntil: Date }>,
  maps: Awaited<ReturnType<typeof lookups>>,
): MyEnrolment {
  const c = maps.course.get(e.course.toString());
  const b = maps.batch.get(e.batch.toString());
  return {
    id: e._id.toString(),
    course: { id: e.course.toString(), title: c?.title ?? "Course removed", slug: c?.slug ?? "", isSeries: c?.kind === "test_series", schedule: toSchedule(c?.schedule) },
    batch: { id: e.batch.toString(), name: b?.name ?? "Batch removed", startDate: (b?.startDate ?? e.validFrom).toISOString() },
    ...enrolmentState(e),
    validFrom: e.validFrom.toISOString(),
    validUntil: e.validUntil.toISOString(),
  };
}

const STATE_ORDER: Record<EnrolmentState, number> = { paused: -1, expiring: 0, active: 1, suspended: 2, expired: 3, refunded: 4 };

export async function listMyEnrolments(studentId: string): Promise<MyEnrolment[]> {
  await connectDB();
  const rows = await Enrolment.find({ student: studentId }).sort({ validUntil: -1 }).lean();
  const maps = await lookups(rows.map((r) => r.course), rows.map((r) => r.batch));
  return rows.map((r) => toEnrolment(r, maps)).sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state]);
}

export async function getMyEnrolment(studentId: string, enrolmentId: string): Promise<MyEnrolment | null> {
  if (!mongoose.isValidObjectId(enrolmentId)) return null;
  await connectDB();
  const e = await Enrolment.findOne({ _id: enrolmentId, student: studentId }).lean();
  if (!e) return null;
  return toEnrolment(e, await lookups([e.course], [e.batch]));
}

type Unlocks = { course: Types.ObjectId; batch: Types.ObjectId; alsoUnlocks?: { course: Types.ObjectId; batch: Types.ObjectId }[] | null };
/** Every course and batch a payment unlocked, the main one first. */
export const unlocksOf = (p: Unlocks) => [{ course: p.course, batch: p.batch }, ...(p.alsoUnlocks ?? [])];

export function unlockLabels(p: Unlocks, title: (id: string) => string | undefined, batch: (id: string) => string | undefined): { course: string; batch: string } {
  const all = unlocksOf(p);
  return {
    course: all.map((x) => title(x.course.toString()) ?? "Course removed").join(" + "),
    batch: [...new Set(all.map((x) => batch(x.batch.toString()) ?? "Batch removed"))].join(" + "),
  };
}

function toPaymentRow(
  p: Lean<{ course: Types.ObjectId; batch: Types.ObjectId; amount: number; method: string; status?: string | null; reference?: string | null; alsoUnlocks?: { course: Types.ObjectId; batch: Types.ObjectId }[] | null; paidAt?: Date | null; receiptNo?: string | null; createdAt?: Date; instalment?: { number: number; paid: number; total: number } | null }>,
  maps: Awaited<ReturnType<typeof lookups>>,
): PaymentRow {
  return {
    id: p._id.toString(),
    receiptNo: p.receiptNo ?? null,
    amount: p.amount,
    method: p.method,
    status: p.status ?? "created",
    reference: p.reference ?? "",
    date: (p.paidAt ?? p.createdAt ?? new Date()).toISOString(),
    instalment: p.instalment ? { number: p.instalment.number, paid: p.instalment.paid, total: p.instalment.total } : null,
    ...unlockLabels(p, (id) => maps.course.get(id)?.title, (id) => maps.batch.get(id)?.name),
  };
}

/** Students see completed payments only (paid or refunded); abandoned checkouts are an admin concern. */
export async function listMyPayments(studentId: string): Promise<PaymentRow[]> {
  await connectDB();
  const rows = await Payment.find({ student: studentId, status: { $in: ["paid", "refunded"] } }).sort({ paidAt: -1, createdAt: -1 }).lean();
  const all = rows.flatMap(unlocksOf);
  const maps = await lookups(all.map((x) => x.course), all.map((x) => x.batch));
  return rows.map((r) => toPaymentRow(r, maps));
}

/** Receipt for a paid/refunded payment. Pass a studentId to restrict to that student's own payments. */
export async function getReceipt(paymentId: string, opts: { studentId?: string } = {}): Promise<ReceiptData | null> {
  if (!mongoose.isValidObjectId(paymentId)) return null;
  await connectDB();
  const filter: Record<string, unknown> = { _id: paymentId, status: { $in: ["paid", "refunded"] } };
  if (opts.studentId) filter.student = opts.studentId;
  const p = await Payment.findOne(filter).lean();
  if (!p) return null;
  const [maps, user] = await Promise.all([
    lookups(unlocksOf(p).map((x) => x.course), unlocksOf(p).map((x) => x.batch)),
    mongoose.connection.db!.collection("users").findOne({ _id: p.student }, { projection: { name: 1, email: 1, mobile: 1 } }),
  ]);
  return {
    ...toPaymentRow(p, maps),
    student: { name: String(user?.name ?? ""), email: String(user?.email ?? ""), mobile: String(user?.mobile ?? "") },
  };
}
