import mongoose from "mongoose";
import type { Actor } from "@/lib/admin/actor";
import { NotFoundError } from "@/lib/admin/errors";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Batch, Course, Enrolment, EnrolmentRequest, ExamCategory, REQUEST_STATUSES } from "@/lib/db/models";
import { alertTeam } from "@/lib/email/team";
import { enrolmentRequestAlert } from "@/lib/email/templates";
import { EXPIRY_WARNING_DAYS } from "@/lib/payments/student";
import { absoluteUrl } from "@/lib/seo";
import { enrolMessage } from "./message";

const DAY = 86_400_000;
const PAGE_SIZE = 25;
const users = () => mongoose.connection.db!.collection("users");

export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export type EnrolView = {
  course: { id: string; title: string; slug: string; isSeries: boolean };
  batch: { name: string; startDate: string } | null;
  /** Set when the student already has the course and it isn't close to ending, so there is nothing to ask for. */
  activeEnrolmentId: string | null;
  /** For a test series: a course the student already has that includes it. */
  includedIn: string | null;
  message: string;
};

/** What the enrol page needs: the course, its batch and the message with the student's saved details. Never cached. */
export async function getEnrolView(slug: string, studentId: string): Promise<EnrolView | null> {
  await connectDB();
  const c = await Course.findOne({ slug, isPublished: true }, { title: 1, slug: 1, kind: 1, includedIn: 1 }).lean();
  if (!c) return null;
  const isSeries = c.kind === "test_series";
  const current = { student: studentId, status: "active" as const, validUntil: { $gt: new Date(Date.now() + EXPIRY_WARNING_DAYS * DAY) } };
  const [batches, active, through, u] = await Promise.all([
    Batch.find({ course: c._id, isOpenForEnrolment: true }).sort({ startDate: 1 }).lean(),
    // Paused for a late instalment is still enrolled: they pay the instalment, not the fee again.
    Enrolment.findOne({ ...current, status: { $in: ["active", "paused"] }, course: c._id }, { _id: 1 }).lean(),
    isSeries ? Enrolment.findOne({ ...current, course: { $in: c.includedIn ?? [] } }, { course: 1 }).lean() : null,
    users().findOne({ _id: new mongoose.Types.ObjectId(studentId) }),
  ]);
  const exam = u?.targetExam ? await ExamCategory.findOne({ slug: String(u.targetExam) }, { name: 1 }).lean() : null;
  const throughCourse = through ? await Course.findById(through.course, { title: 1 }).lean() : null;
  // A series' one batch is only for staff. With several open batches the team asks which one; naming one here would be a guess.
  const batch = !isSeries && batches.length === 1 ? { name: batches[0].name, startDate: batches[0].startDate.toISOString() } : null;
  return {
    course: { id: c._id.toString(), title: c.title, slug: c.slug, isSeries },
    batch,
    activeEnrolmentId: active?._id.toString() ?? null,
    includedIn: throughCourse?.title ?? null,
    message: enrolMessage({
      courseTitle: c.title, isSeries, batchName: batch?.name, name: String(u?.name ?? ""), mobile: String(u?.mobile ?? ""), email: String(u?.email ?? ""),
      city: String(u?.city ?? ""), state: String(u?.state ?? ""), targetExam: exam?.name ?? String(u?.targetExam ?? ""),
    }),
  };
}

export async function recordEnrolmentRequest(studentId: string, courseId: string): Promise<void> {
  if (!mongoose.isValidObjectId(courseId)) return;
  await connectDB();
  const course = await Course.findOne({ _id: courseId, isPublished: true }, { title: 1, kind: 1 }).lean();
  if (!course) return;
  // Returns the request as it was before this press (null the first time).
  const save = () =>
    EnrolmentRequest.findOneAndUpdate(
      { student: studentId, course: courseId },
      { $set: { status: "new", lastClickedAt: new Date() }, $inc: { clicks: 1 } },
      { upsert: true, setDefaultsOnInsert: false, returnDocument: "before" },
    ).lean();
  let before;
  try {
    before = await save();
  } catch (err) {
    if ((err as { code?: number }).code !== 11000) throw err;
    before = await save(); // two clicks raced to create it; the second now updates
  }
  if (before?.status === "new") return; // the team already knows; pressing again is only counted
  const u = await users().findOne({ _id: new mongoose.Types.ObjectId(studentId) });
  if (!u) return;
  await alertTeam("team_enrolment", enrolmentRequestAlert({
    studentName: String(u.name ?? "A student"), mobile: String(u.mobile ?? ""), email: String(u.email ?? ""), city: String(u.city ?? ""), courseTitle: course.title, isSeries: course.kind === "test_series",
    link: absoluteUrl("/admin/enrolments"),
  }));
}

/** Called after an admin gives access, so handled requests leave the "New" list by themselves. */
export async function markRequestsActivated(studentId: string, courseIds: string[]): Promise<void> {
  await connectDB();
  await EnrolmentRequest.updateMany({ student: studentId, course: { $in: courseIds }, status: { $ne: "activated" } }, { $set: { status: "activated" } });
}

export type RequestRow = {
  id: string; status: RequestStatus; clicks: number; lastClickedAt: string; course: { id: string; title: string; isSeries: boolean };
  student: { id: string; name: string; email: string; mobile: string; city: string };
};

export async function listRequestsAdmin(opts: { status: RequestStatus; page?: number }) {
  await connectDB();
  const page = Math.max(1, Math.floor(opts.page ?? 1) || 1);
  const [docs, grouped] = await Promise.all([
    EnrolmentRequest.find({ status: opts.status }).sort({ lastClickedAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean(),
    EnrolmentRequest.aggregate<{ _id: RequestStatus; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
  ]);
  const [people, courses] = await Promise.all([
    users().find({ _id: { $in: docs.map((d) => d.student) } }).toArray(),
    Course.find({ _id: { $in: docs.map((d) => d.course) } }, { title: 1, kind: 1 }).lean(),
  ]);
  const u = new Map(people.map((x) => [x._id.toString(), x]));
  const c = new Map(courses.map((x) => [x._id.toString(), x]));
  const counts: Record<RequestStatus, number> = { new: 0, activated: 0, dismissed: 0 };
  for (const g of grouped) counts[g._id] = g.n;
  const rows = docs.map((d): RequestRow => {
    const p = u.get(d.student.toString());
    return {
      id: d._id.toString(),
      status: d.status ?? "new",
      clicks: d.clicks ?? 1,
      lastClickedAt: d.lastClickedAt.toISOString(),
      course: { id: d.course.toString(), title: c.get(d.course.toString())?.title ?? "Course removed", isSeries: c.get(d.course.toString())?.kind === "test_series" },
      student: {
        id: d.student.toString(), name: String(p?.name ?? "Deleted user"), email: String(p?.email ?? ""), mobile: String(p?.mobile ?? ""), city: String(p?.city ?? ""),
      },
    };
  });
  return { rows, counts, total: counts[opts.status], pageSize: PAGE_SIZE };
}

export async function countNewRequests(): Promise<number> {
  await connectDB();
  return EnrolmentRequest.countDocuments({ status: "new" });
}

export async function setRequestStatus(id: string, status: "new" | "dismissed", actor: Actor): Promise<void> {
  if (!mongoose.isValidObjectId(id)) throw new NotFoundError("This request");
  await connectDB();
  const res = await EnrolmentRequest.updateOne({ _id: id }, { $set: { status } });
  if (res.matchedCount === 0) throw new NotFoundError("This request");
  await writeAudit({ actorId: actor.id, actorRole: actor.role, action: `enrolment_request.${status === "dismissed" ? "dismissed" : "reopened"}`, targetType: "enrolment_request", targetId: id });
}
