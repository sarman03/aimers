import mongoose, { type Types } from "mongoose";
import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Batch, Course, Faculty, Subject, TeacherAssignment } from "@/lib/db/models";
import { setTemporaryPassword } from "@/lib/auth/passwords";
import { sendEmail } from "@/lib/email/send";
import { teacherWelcomeEmail } from "@/lib/email/templates";
import { absoluteUrl } from "@/lib/seo";
import type { Actor } from "../actor";
import { createFaculty, deleteFaculty, facultySchema, getFacultyAdmin, listFacultyAdmin, updateFaculty, type FacultyInput, type FacultyRow } from "../catalog/faculty";
import { FieldError, NotFoundError } from "../errors";
import { objectId, objectIdList, requiredText } from "../form-data";
import { adminAuth, createAccount, setAccountStatus, usersCollection } from "../students/accounts";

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
  const courses = await Course.find({ _id: { $in: batches.map((b) => b.course) } }, { title: 1, kind: 1 }).lean();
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

/** Creates the login and emails a temporary password. emailed is false when that email couldn't be sent. */
export async function createTeacher(input: TeacherInput, actor: Actor): Promise<{ id: string; emailed: boolean }> {
  await connectDB();
  await checkEmail(input.email);
  await checkFaculty(input.facultyId);
  const id = await createAccount({ email: input.email, name: input.name, role: "teacher" }, actor);
  if (input.facultyId) await usersCollection().updateOne({ _id: oid(id) }, { $set: { faculty: oid(input.facultyId) } });
  await audit(actor, "created", id, { faculty: input.facultyId });
  return { id, emailed: await emailTemporaryPassword(id, { name: input.name, email: input.email }, false) };
}

/**
 * Sets a temporary password and emails it at once (not through the queue, which keeps sent emails for 30 days).
 * The teacher logs in with it and is then asked for their own.
 */
async function emailTemporaryPassword(id: string, to: { name: string; email: string }, again: boolean): Promise<boolean> {
  const password = await setTemporaryPassword(adminAuth(), id);
  try {
    await sendEmail({ to: to.email, ...teacherWelcomeEmail({ teacherName: to.name, email: to.email, password, link: absoluteUrl("/login"), again }) });
    return true;
  } catch (err) {
    console.error("temporary password email could not be sent", err);
    return false;
  }
}

/** "Email a new temporary password": for a teacher who never got the first email, or who is locked out. */
export async function resendTemporaryPassword(id: string, actor: Actor): Promise<boolean> {
  await connectDB();
  const u = await usersCollection().findOne({ _id: oid(id), role: "teacher" }, { projection: { name: 1, email: 1 } });
  if (!u) throw new NotFoundError("This teacher");
  await audit(actor, "temporary_password_sent", id);
  return emailTemporaryPassword(id, { name: String(u.name), email: String(u.email) }, true);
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
    Course.find({}, { title: 1, subjects: 1, kind: 1 }).lean(),
    Subject.find({}, { name: 1 }).sort({ name: 1 }).lean(),
  ]);
  const c = new Map(courses.map((x) => [x._id.toString(), x]));
  const all = subjects.map((s) => ({ value: s._id.toString(), label: s.name }));
  return batches.map((b) => {
    const course = c.get(b.course.toString());
    const ids = new Set((course?.subjects ?? []).map(String));
    return {
      value: b._id.toString(),
      label: course?.kind === "test_series" ? `Test series: ${course.title}` : `${course?.title ?? "Course"}: ${b.name}`,
      subjects: ids.size ? all.filter((s) => ids.has(s.value)) : all,
    };
  });
}

/*
 * Admins see one "teacher": the public profile (photo, bio) together with the optional login. They are stored apart,
 * as a Faculty document and a user whose `faculty` points at it. A teacher's id in the admin panel is the profile's
 * id, or the login's id for a login that has no profile.
 */

export const teacherProfileSchema = facultySchema.extend({
  email: z.preprocess((v) => (typeof v === "string" ? v.trim().toLowerCase() : ""), z.union([z.literal(""), z.email({ error: "Enter a valid email address" })])),
});
export type TeacherProfileInput = z.infer<typeof teacherProfileSchema>;

export type TeacherPerson = { id: string; name: string; profile: FacultyRow | null; login: TeacherRow | null };

export async function listTeacherPeople(): Promise<TeacherPerson[]> {
  const [profiles, logins] = await Promise.all([listFacultyAdmin(), listTeachersAdmin()]);
  const byProfile = new Map(logins.filter((l) => l.faculty).map((l) => [l.faculty!.id, l]));
  return [
    ...profiles.map((p) => ({ id: p.id, name: p.name, profile: p, login: byProfile.get(p.id) ?? null })),
    ...logins.filter((l) => !l.faculty).map((l) => ({ id: l.id, name: l.name, profile: null, login: l })),
  ];
}

export async function getTeacherPerson(id: string): Promise<TeacherPerson | null> {
  if (!/^[a-f0-9]{24}$/.test(id)) return null;
  await connectDB();
  const login = await getTeacherAdmin(id);
  const profile = await getFacultyAdmin(login?.faculty?.id ?? id);
  if (login) return { id: profile?.id ?? login.id, name: profile?.name ?? login.name, profile, login };
  if (!profile) return null;
  const u = await usersCollection().findOne({ role: "teacher", faculty: oid(id) });
  return { id, name: profile.name, profile, login: u ? (await toRows([u]))[0] : null };
}

/**
 * Saves the profile and, when an email is given, the login. Returns the teacher's id in the admin panel, and for a new
 * login whether its temporary password was emailed.
 */
export async function saveTeacherPerson(id: string | null, input: TeacherProfileInput, photo: string | null, actor: Actor): Promise<{ id: string; emailed?: boolean }> {
  const { email, ...profile }: { email: string } & FacultyInput = input;
  const current = id ? await getTeacherPerson(id) : null;
  if (id && !current) throw new NotFoundError("This teacher");
  if (current?.login && !email) throw new FieldError("email", "Enter an email. To stop this teacher logging in, use Suspend login");
  // Checked before anything is saved, so a clash never leaves a half-made teacher.
  await connectDB();
  if (email) await checkEmail(email, current?.login?.id);

  let profileId = current?.profile?.id ?? null;
  const isNew = !profileId;
  if (profileId) await updateFaculty(profileId, profile, photo, actor);
  else profileId = await createFaculty(profile, photo, actor);
  let emailed: boolean | undefined;
  try {
    const login = { name: profile.name, email, facultyId: profileId };
    if (current?.login) await updateTeacher(current.login.id, login, actor);
    else if (email) emailed = (await createTeacher(login, actor)).emailed;
  } catch (err) {
    if (isNew) await Faculty.deleteOne({ _id: profileId });
    throw err;
  }
  return { id: profileId, emailed };
}

/** Removes the public profile from the website and every course. A login, if there is one, stays. */
export async function deleteTeacherProfile(profileId: string, actor: Actor): Promise<void> {
  await deleteFaculty(profileId, actor);
  await usersCollection().updateMany({ role: "teacher", faculty: oid(profileId) }, { $set: { faculty: null, updatedAt: new Date() } });
}
