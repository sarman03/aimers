import mongoose, { type Types } from "mongoose";
import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Batch, Course, Faculty, Subject, TeacherAssignment } from "@/lib/db/models";
import { enqueueEmails } from "@/lib/email/queue";
import { teacherWelcomeEmail } from "@/lib/email/templates";
import { absoluteUrl } from "@/lib/seo";
import type { Actor } from "../actor";
import { FieldError, NotFoundError } from "../errors";
import { objectId, objectIdList, requiredText } from "../form-data";
import { createAccount, setAccountStatus, usersCollection } from "../students/accounts";

const oid = (id: string) => new mongoose.Types.ObjectId(id);
const optionalId = z.preprocess((v) => (v === "" || v == null ? null : v), objectId.nullable());

export const teacherSchema = z.object({
  name: requiredText("Name", 100),
  email: z.email({ error: "Enter a valid email address" }).trim().toLowerCase(),
  facultyId: optionalId,
});
export type TeacherInput = z.infer<typeof teacherSchema>;

export const assignmentSchema = z.object({ batchId: objectId, subjects: objectIdList });
export type AssignmentInput = z.infer<typeof assignmentSchema>;

export type TeacherAssignmentRow = { id: string; batchId: string; batch: string; course: string; subjects: { id: string; name: string }[] };
export type TeacherRow = {
  id: string; name: string; email: string; status: string; faculty: { id: string; name: string } | null; assignments: TeacherAssignmentRow[];
};

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `teacher.${action}`, targetType: "user", targetId: id, meta });

async function assignmentsFor(teacherIds: Types.ObjectId[]): Promise<Map<string, TeacherAssignmentRow[]>> {
  const rows = await TeacherAssignment.find({ teacher: { $in: teacherIds } }).lean();
  const [batches, subjects] = await Promise.all([
    Batch.find({ _id: { $in: rows.map((r) => r.batch) } }, { name: 1, course: 1 }).lean(),
    Subject.find({ _id: { $in: rows.flatMap((r) => r.subjects) } }, { name: 1 }).lean(),
  ]);
  const courses = await Course.find({ _id: { $in: batches.map((b) => b.course) } }, { title: 1 }).lean();
  const b = new Map(batches.map((x) => [x._id.toString(), x]));
  const c = new Map(courses.map((x) => [x._id.toString(), x.title]));
  const s = new Map(subjects.map((x) => [x._id.toString(), x.name]));
  const out = new Map<string, TeacherAssignmentRow[]>();
  for (const r of rows) {
    const batch = b.get(r.batch.toString());
    const list = out.get(r.teacher.toString()) ?? [];
    list.push({
      id: r._id.toString(),
      batchId: r.batch.toString(),
      batch: batch?.name ?? "Batch removed",
      course: batch ? (c.get(batch.course.toString()) ?? "Course removed") : "",
      subjects: r.subjects.map((x) => ({ id: x.toString(), name: s.get(x.toString()) ?? "Subject removed" })),
    });
    out.set(r.teacher.toString(), list);
  }
  return out;
}

async function toRows(users: Record<string, unknown>[]): Promise<TeacherRow[]> {
  const ids = users.map((u) => u._id as Types.ObjectId);
  const facultyIds = users.map((u) => u.faculty).filter(Boolean) as Types.ObjectId[];
  const [assign, faculty] = await Promise.all([assignmentsFor(ids), Faculty.find({ _id: { $in: facultyIds } }, { name: 1 }).lean()]);
  const f = new Map(faculty.map((x) => [x._id.toString(), x.name]));
  return users.map((u) => {
    const fid = u.faculty ? String(u.faculty) : null;
    return {
      id: String(u._id),
      name: String(u.name ?? ""),
      email: String(u.email ?? ""),
      status: String(u.status ?? "active"),
      faculty: fid && f.has(fid) ? { id: fid, name: f.get(fid)! } : null,
      assignments: assign.get(String(u._id)) ?? [],
    };
  });
}

export async function listTeachersAdmin(): Promise<TeacherRow[]> {
  await connectDB();
  return toRows(await usersCollection().find({ role: "teacher" }).sort({ name: 1 }).toArray());
}

export async function getTeacherAdmin(id: string): Promise<TeacherRow | null> {
  if (!mongoose.isValidObjectId(id)) return null;
  await connectDB();
  const u = await usersCollection().findOne({ _id: oid(id), role: "teacher" });
  return u ? (await toRows([u]))[0] : null;
}

async function checkEmail(email: string, selfId?: string) {
  const other = await usersCollection().findOne({ email }, { projection: { role: 1 } });
  if (!other || other._id.toString() === selfId) return;
  if (other.role === "teacher") throw new FieldError("email", "Another teacher already uses this email");
  throw new FieldError("email", `This email belongs to ${other.role === "admin" ? "an admin" : "a student"} account`);
}

async function checkFaculty(facultyId: string | null, selfId?: string) {
  if (!facultyId) return;
  if (!(await Faculty.exists({ _id: facultyId }))) throw new FieldError("facultyId", "This faculty profile no longer exists");
  const other = await usersCollection().findOne({ role: "teacher", faculty: oid(facultyId) }, { projection: { name: 1 } });
  if (other && other._id.toString() !== selfId) throw new FieldError("facultyId", `This profile is already linked to ${other.name}`);
}

export async function createTeacher(input: TeacherInput, actor: Actor): Promise<string> {
  await connectDB();
  await checkEmail(input.email);
  await checkFaculty(input.facultyId);
  const id = await createAccount({ email: input.email, name: input.name, role: "teacher" }, actor);
  if (input.facultyId) await usersCollection().updateOne({ _id: oid(id) }, { $set: { faculty: oid(input.facultyId) } });
  await audit(actor, "created", id, { faculty: input.facultyId });
  await enqueueEmails([{ kind: "teacher_welcome", to: input.email, ...teacherWelcomeEmail({ teacherName: input.name, email: input.email, link: absoluteUrl("/forgot-password") }) }]).catch((err) =>
    console.error("teacher email could not be queued", err),
  );
  return id;
}

export async function updateTeacher(id: string, input: TeacherInput, actor: Actor): Promise<void> {
  await connectDB();
  if (!(await usersCollection().findOne({ _id: oid(id), role: "teacher" }, { projection: { _id: 1 } }))) throw new NotFoundError("This teacher");
  await checkEmail(input.email, id);
  await checkFaculty(input.facultyId, id);
  await usersCollection().updateOne(
    { _id: oid(id) },
    { $set: { name: input.name, email: input.email, faculty: input.facultyId ? oid(input.facultyId) : null, updatedAt: new Date() } },
  );
  await audit(actor, "updated", id, { faculty: input.facultyId });
}

export async function setTeacherStatus(id: string, status: "active" | "suspended", actor: Actor): Promise<void> {
  await connectDB();
  await setAccountStatus(id, "teacher", status, actor);
}

/** Adds a batch to a teacher, or changes the subjects they teach in it. */
export async function saveAssignment(teacherId: string, input: AssignmentInput, actor: Actor): Promise<void> {
  await connectDB();
  if (!(await usersCollection().findOne({ _id: oid(teacherId), role: "teacher" }, { projection: { _id: 1 } }))) throw new NotFoundError("This teacher");
  const batch = await Batch.findById(input.batchId).lean();
  if (!batch) throw new FieldError("batchId", "This batch no longer exists");
  if (input.subjects.length === 0) throw new FieldError("subjects", "Choose at least one subject");
  const course = await Course.findById(batch.course, { subjects: 1 }).lean();
  const allowed = new Set((course?.subjects ?? []).map(String));
  if (allowed.size > 0 && input.subjects.some((s) => !allowed.has(s))) throw new FieldError("subjects", "Choose subjects taught in this course");
  if ((await Subject.countDocuments({ _id: { $in: input.subjects } })) !== input.subjects.length) throw new FieldError("subjects", "A chosen subject no longer exists");
  await TeacherAssignment.updateOne(
    { teacher: oid(teacherId), batch: batch._id },
    { $set: { subjects: input.subjects.map(oid) } },
    { upsert: true },
  );
  await audit(actor, "assignment_saved", teacherId, { batch: input.batchId, subjects: input.subjects });
}

export async function removeAssignment(assignmentId: string, actor: Actor): Promise<void> {
  await connectDB();
  const a = await TeacherAssignment.findByIdAndDelete(assignmentId).lean();
  if (!a) throw new NotFoundError("This assignment");
  await audit(actor, "assignment_removed", a.teacher.toString(), { batch: a.batch.toString() });
}

/** Subjects per course, for the assignment form: a course with no subjects listed allows every subject. */
export async function assignmentOptions() {
  await connectDB();
  const [batches, courses, subjects] = await Promise.all([
    Batch.find().sort({ startDate: -1 }).lean(),
    Course.find({}, { title: 1, subjects: 1 }).lean(),
    Subject.find({}, { name: 1 }).sort({ name: 1 }).lean(),
  ]);
  const c = new Map(courses.map((x) => [x._id.toString(), x]));
  const all = subjects.map((s) => ({ value: s._id.toString(), label: s.name }));
  return batches.map((b) => {
    const course = c.get(b.course.toString());
    const ids = new Set((course?.subjects ?? []).map(String));
    return {
      value: b._id.toString(),
      label: `${course?.title ?? "Course"}: ${b.name}`,
      subjects: ids.size ? all.filter((s) => ids.has(s.value)) : all,
    };
  });
}

export async function facultyOptions(): Promise<{ value: string; label: string }[]> {
  await connectDB();
  const rows = await Faculty.find({}, { name: 1 }).sort({ order: 1, name: 1 }).lean();
  return rows.map((f) => ({ value: f._id.toString(), label: f.name }));
}
