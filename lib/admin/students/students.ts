import mongoose, { type Types } from "mongoose";
import { z } from "zod";
import { needsGuardianConsent, todayInIndia } from "@/lib/auth/age";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Batch, Course, Enrolment, Payment } from "@/lib/db/models";
import { hasPassword } from "@/lib/auth/passwords";
import { enqueueEmails } from "@/lib/email/queue";
import { accessGrantedEmail } from "@/lib/email/templates";
import { formatDate } from "@/lib/format";
import { absoluteUrl } from "@/lib/seo";
import { enrolmentState, type EnrolmentState } from "@/lib/payments/student";
import type { Actor } from "../actor";
import { markRequestsActivated } from "@/lib/enrolments/requests";
import { resolveBatches } from "../catalog/access";
import { AdminRuleError, FieldError, NotFoundError } from "../errors";
import { objectId } from "../form-data";
import { setAccountStatus, usersCollection } from "./accounts";

const PAGE_SIZE = 25;
const DAY = 86_400_000;
const escapeRx = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const oid = (id: string) => new mongoose.Types.ObjectId(id);
/** A date chosen in the form means "access until the end of that day in India". */
const endOfIstDay = (d: string) => new Date(`${d}T23:59:59+05:30`);

const dateInput = z.string({ error: "Enter a date" }).regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a date");
const futureDate = dateInput.refine((d) => d >= todayInIndia(), "Choose today or a later date");

export type StudentRow = { id: string; name: string; email: string; mobile: string; city: string; status: string; activeCourses: number; joined: string };

export async function listStudentsAdmin(opts: { q?: string; page?: number }) {
  await connectDB();
  const page = Math.max(1, Math.floor(opts.page ?? 1) || 1);
  const filter: Record<string, unknown> = { role: "student" };
  const q = opts.q?.trim();
  if (q) {
    const rx = new RegExp(escapeRx(q), "i");
    filter.$or = [{ name: rx }, { email: rx }, { mobile: rx }, { city: rx }];
  }
  const [users, total] = await Promise.all([
    usersCollection().find(filter).sort({ createdAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).toArray(),
    usersCollection().countDocuments(filter),
  ]);
  const counts = await Enrolment.aggregate<{ _id: Types.ObjectId; n: number }>([
    { $match: { student: { $in: users.map((u) => u._id) }, status: "active", validUntil: { $gt: new Date() } } },
    { $group: { _id: "$student", n: { $sum: 1 } } },
  ]);
  const n = new Map(counts.map((c) => [c._id.toString(), c.n]));
  return {
    rows: users.map((u): StudentRow => ({
      id: u._id.toString(),
      name: String(u.name ?? ""),
      email: String(u.email ?? ""),
      mobile: String(u.mobile ?? ""),
      city: String(u.city ?? ""),
      status: String(u.status ?? "active"),
      activeCourses: n.get(u._id.toString()) ?? 0,
      joined: (u.createdAt instanceof Date ? u.createdAt : new Date()).toISOString(),
    })),
    total,
    pageSize: PAGE_SIZE,
  };
}

export type AdminEnrolment = {
  id: string; courseId: string; course: string; batchId: string; batch: string; state: EnrolmentState; daysLeft: number;
  status: string; source: string; validFrom: string; validUntil: string; hasPayment: boolean;
};

export type StudentDetail = {
  id: string; name: string; email: string; mobile: string; city: string; state: string; qualification: string; targetExam: string;
  dateOfBirth: string | null; guardianName: string; guardianEmail: string; guardianConsentAt: string | null; needsConsent: boolean;
  status: string; joined: string; enrolments: AdminEnrolment[];
};

export async function getStudentAdmin(id: string): Promise<StudentDetail | null> {
  if (!mongoose.isValidObjectId(id)) return null;
  await connectDB();
  const u = await usersCollection().findOne({ _id: oid(id), role: "student" });
  if (!u) return null;
  const enrolments = await Enrolment.find({ student: u._id }).sort({ validUntil: -1 }).lean();
  const [courses, batches] = await Promise.all([
    Course.find({ _id: { $in: enrolments.map((e) => e.course) } }, { title: 1 }).lean(),
    Batch.find({ _id: { $in: enrolments.map((e) => e.batch) } }, { name: 1 }).lean(),
  ]);
  const c = new Map(courses.map((x) => [x._id.toString(), x.title]));
  const b = new Map(batches.map((x) => [x._id.toString(), x.name]));
  const consentAt = u.guardianConsentAt instanceof Date ? u.guardianConsentAt : null;
  return {
    id,
    name: String(u.name ?? ""),
    email: String(u.email ?? ""),
    mobile: String(u.mobile ?? ""),
    city: String(u.city ?? ""),
    state: String(u.state ?? ""),
    qualification: String(u.qualification ?? ""),
    targetExam: String(u.targetExam ?? ""),
    dateOfBirth: u.dateOfBirth ? String(u.dateOfBirth) : null,
    guardianName: String(u.guardianName ?? ""),
    guardianEmail: String(u.guardianEmail ?? ""),
    guardianConsentAt: consentAt?.toISOString() ?? null,
    needsConsent: needsGuardianConsent({ role: "student", dateOfBirth: u.dateOfBirth as string | null, guardianConsentAt: consentAt }, todayInIndia()),
    status: String(u.status ?? "active"),
    joined: (u.createdAt instanceof Date ? u.createdAt : new Date()).toISOString(),
    enrolments: enrolments.map((e) => ({
      id: e._id.toString(),
      courseId: e.course.toString(),
      course: c.get(e.course.toString()) ?? "Course removed",
      batchId: e.batch.toString(),
      batch: b.get(e.batch.toString()) ?? "Batch removed",
      ...enrolmentState(e),
      status: e.status ?? "active",
      source: e.source,
      validFrom: e.validFrom.toISOString(),
      validUntil: e.validUntil.toISOString(),
      hasPayment: !!e.payment,
    })),
  };
}

/** The student's id when they are under 18 and their guardian hasn't confirmed yet, otherwise null. */
export async function studentConsentPending(email: string): Promise<string | null> {
  await connectDB();
  const u = await usersCollection().findOne({ email: email.trim().toLowerCase(), role: "student" }, { projection: { dateOfBirth: 1, guardianConsentAt: 1 } });
  const waiting = !!u && needsGuardianConsent({ role: "student", dateOfBirth: u.dateOfBirth as string | null, guardianConsentAt: u.guardianConsentAt as Date | null }, todayInIndia());
  return waiting ? u._id.toString() : null;
}

export const grantAccessSchema = z.object({
  studentId: objectId,
  batchIds: z.array(objectId).min(1, "Choose at least one course").max(50),
  validUntil: z.preprocess((v) => (v === "" || v == null ? undefined : v), futureDate.optional()),
});

/**
 * Free access to one or several courses. Without a date, courses the student can already open are left alone,
 * so "All courses" never shortens or replaces something they paid for.
 */
export async function grantAccess(input: z.infer<typeof grantAccessSchema>, actor: Actor): Promise<{ granted: number; skipped: number }> {
  const batches = await resolveBatches(input.batchIds);
  const active = input.validUntil
    ? []
    : await Enrolment.find({ student: input.studentId, batch: { $in: batches.map((b) => b._id) }, status: "active", validUntil: { $gt: new Date() } }, { batch: 1 }).lean();
  const has = new Set(active.map((e) => e.batch.toString()));
  const todo = batches.filter((b) => !has.has(b._id.toString()));
  if (todo.length === 0) throw new FieldError("batchIds", "The student already has access to this. To change the end date, choose one");
  const granted: string[] = [];
  for (const b of todo) granted.push(await grantEnrolment({ studentId: input.studentId, batchId: b._id.toString(), validUntil: input.validUntil }, actor));
  await markRequestsActivated(input.studentId, batches.map((b) => b.course.toString()));
  await emailAccessGranted(input.studentId, granted).catch((err) => console.error("access email could not be queued", err));
  return { granted: todo.length, skipped: has.size };
}

/** One email listing every course just given, however many there are. */
async function emailAccessGranted(studentId: string, enrolmentIds: string[]): Promise<void> {
  const [student, enrolments] = await Promise.all([
    usersCollection().findOne({ _id: oid(studentId) }, { projection: { name: 1, email: 1 } }),
    Enrolment.find({ _id: { $in: enrolmentIds } }).lean(),
  ]);
  if (!student?.email || !enrolments.length) return;
  const [courses, batches] = await Promise.all([
    Course.find({ _id: { $in: enrolments.map((e) => e.course) } }, { title: 1 }).lean(),
    Batch.find({ _id: { $in: enrolments.map((e) => e.batch) } }, { name: 1 }).lean(),
  ]);
  await enqueueEmails([{
    kind: "access_granted",
    to: String(student.email),
    ...accessGrantedEmail({
      studentName: String(student.name ?? "Student"),
      courses: enrolments.map((e) => ({
        title: courses.find((c) => c._id.equals(e.course))?.title ?? "Course",
        batchName: batches.find((b) => b._id.equals(e.batch))?.name ?? "",
        validUntil: formatDate(e.validUntil.toISOString()),
      })),
      link: absoluteUrl(enrolments.length === 1 ? `/student/courses/${enrolments[0]._id.toString()}` : "/student"),
      needsPassword: !(await hasPassword(studentId)),
    }),
  }]);
}

/** Other open-or-closed batches of the same course, for "move to batch". */
export async function siblingBatchOptions(courseId: string): Promise<{ value: string; label: string }[]> {
  await connectDB();
  const batches = await Batch.find({ course: courseId }).sort({ startDate: 1 }).lean();
  return batches.map((b) => ({ value: b._id.toString(), label: b.name }));
}

export async function setStudentStatus(id: string, status: "active" | "suspended", actor: Actor): Promise<void> {
  await connectDB();
  await setAccountStatus(id, "student", status, actor);
}

export const grantEnrolmentSchema = z.object({
  studentId: objectId,
  batchId: objectId,
  validUntil: z.preprocess((v) => (v === "" || v == null ? undefined : v), futureDate.optional()),
});

/** Free access chosen by the admin (scholarship, staff child, replacement). Uses the course's validity unless a date is given. */
export async function grantEnrolment(input: z.infer<typeof grantEnrolmentSchema>, actor: Actor): Promise<string> {
  await connectDB();
  const batch = await Batch.findById(input.batchId).lean();
  if (!batch) throw new FieldError("batchId", "This batch no longer exists");
  const course = await Course.findById(batch.course, { validityDays: 1 }).lean();
  const student = await usersCollection().findOne({ _id: oid(input.studentId), role: "student" }, { projection: { _id: 1 } });
  if (!student) throw new NotFoundError("This student");
  const now = new Date();
  const validUntil = input.validUntil ? endOfIstDay(input.validUntil) : new Date(now.getTime() + (course?.validityDays ?? 365) * DAY);
  const e = await Enrolment.findOneAndUpdate(
    { student: student._id, batch: batch._id },
    { $set: { course: batch.course, status: "active", validUntil, source: "admin_grant", payment: null }, $setOnInsert: { validFrom: now } },
    { upsert: true, returnDocument: "after" },
  ).lean();
  await writeAudit({ actorId: actor.id, actorRole: actor.role, action: "enrolment.granted", targetType: "enrolment", targetId: e!._id.toString(), meta: { student: input.studentId, batch: input.batchId, validUntil } });
  return e!._id.toString();
}

export const enrolmentUpdateSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("extend"), validUntil: futureDate }),
  z.object({ op: z.literal("suspend") }),
  z.object({ op: z.literal("reactivate") }),
  z.object({ op: z.literal("move"), batchId: objectId }),
  z.object({ op: z.literal("refund") }),
], { error: "Unknown action" });
export type EnrolmentUpdate = z.infer<typeof enrolmentUpdateSchema>;

export async function updateEnrolment(id: string, input: EnrolmentUpdate, actor: Actor): Promise<void> {
  if (!mongoose.isValidObjectId(id)) throw new NotFoundError("This enrolment");
  await connectDB();
  const e = await Enrolment.findById(id).lean();
  if (!e) throw new NotFoundError("This enrolment");
  const meta: Record<string, unknown> = { student: e.student.toString() };
  switch (input.op) {
    case "extend": {
      const validUntil = endOfIstDay(input.validUntil);
      await Enrolment.updateOne({ _id: e._id }, { $set: { validUntil, ...(e.status === "expired" && { status: "active" }) } });
      Object.assign(meta, { from: e.validUntil, to: validUntil });
      break;
    }
    case "suspend":
      if (e.status === "refunded") throw new AdminRuleError("A refunded enrolment can't be suspended.");
      await Enrolment.updateOne({ _id: e._id }, { $set: { status: "suspended" } });
      break;
    case "reactivate":
      if (e.status === "refunded") throw new AdminRuleError("This enrolment was refunded. Grant access again instead.");
      await Enrolment.updateOne({ _id: e._id }, { $set: { status: "active" } });
      break;
    case "move": {
      if (input.batchId === e.batch.toString()) throw new FieldError("batchId", "The student is already in this batch");
      const target = await Batch.findOne({ _id: input.batchId, course: e.course }).lean();
      if (!target) throw new FieldError("batchId", "Choose a batch of the same course");
      if (await Enrolment.exists({ student: e.student, batch: target._id })) throw new FieldError("batchId", "This student is already in that batch");
      await Enrolment.updateOne({ _id: e._id }, { $set: { batch: target._id } });
      if (e.payment) {
        // The payment may have unlocked several courses: change only the entry for this one.
        await Payment.updateOne({ _id: e.payment, batch: e.batch }, { $set: { batch: target._id } });
        await Payment.updateOne({ _id: e.payment, "alsoUnlocks.batch": e.batch }, { $set: { "alsoUnlocks.$.batch": target._id } });
      }
      Object.assign(meta, { from: e.batch.toString(), to: input.batchId });
      break;
    }
    case "refund":
      if (e.status === "refunded") throw new AdminRuleError("This enrolment is already refunded.");
      await Enrolment.updateOne({ _id: e._id }, { $set: { status: "refunded" } });
      if (e.payment) {
        await Payment.updateOne({ _id: e.payment, status: "paid" }, { $set: { status: "refunded" } });
        await Enrolment.updateMany({ payment: e.payment, student: e.student }, { $set: { status: "refunded" } }); // every course that payment unlocked
      }
      break;
  }
  await writeAudit({ actorId: actor.id, actorRole: actor.role, action: `enrolment.${input.op}`, targetType: "enrolment", targetId: id, meta });
}
