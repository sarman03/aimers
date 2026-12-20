import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { Batch, Course, DevEmail, EmailQueue, ExamCategory, Faculty, Subject, TeacherAssignment } from "@/lib/db/models";
import { FieldError } from "@/lib/admin/errors";
import { adminAuth } from "@/lib/admin/students/accounts";
import { checkPassword } from "@/lib/auth/passwords";
import { createTeacher, resendTemporaryPassword, deleteTeacherProfile, getTeacherAdmin, getTeacherPerson, listTeacherPeople, listTeachersAdmin, removeAssignment, saveAssignment, saveTeacherPerson, setTeacherStatus, teacherProfileSchema, updateTeacher } from "@/lib/admin/teachers/teachers";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };
const users = () => mongoose.connection.db!.collection("users");

async function setup() {
  const cat = await ExamCategory.create({ name: "PAU CET", shortName: "PAU CET", slug: "pau-cet" });
  const [bio, chem, maths] = await Subject.create([{ name: "Biology" }, { name: "Chemistry" }, { name: "Maths" }]);
  const course = await Course.create({ title: "Crash", slug: "crash", examCategory: cat._id, price: 1, subjects: [bio._id, chem._id] });
  const batch = await Batch.create({ course: course._id, name: "Morning", startDate: new Date() });
  const [f1, f2] = await Faculty.create([{ name: "Armaan Sood", slug: "armaan" }, { name: "Other", slug: "other" }]);
  return { bio: bio._id.toString(), chem: chem._id.toString(), maths: maths._id.toString(), batch: batch._id.toString(), f1: f1._id.toString(), f2: f2._id.toString() };
}

describe("admin teachers", () => {
  it("creates a teacher linked to a faculty profile and refuses clashes", async () => {
    const s = await setup();
    const { id } = await createTeacher({ name: "Armaan", email: "armaan@x.com", facultyId: s.f1 }, actor);
    const mail = (await DevEmail.find({ to: "armaan@x.com" }).lean()).map((m) => m.subject);
    expect(mail).toEqual(["Your Aimers teacher account"]);
    expect(await users().findOne({ email: "armaan@x.com" })).toMatchObject({ role: "teacher", emailVerified: true });
    expect(await getTeacherAdmin(id)).toMatchObject({ name: "Armaan", faculty: { id: s.f1, name: "Armaan Sood" } });

    await expect(createTeacher({ name: "B", email: "armaan@x.com", facultyId: null }, actor)).rejects.toThrow("Another teacher already uses this email");
    await users().insertOne({ email: "kid@x.com", name: "Kid", role: "student" });
    await expect(createTeacher({ name: "B", email: "kid@x.com", facultyId: null }, actor)).rejects.toThrow("This email belongs to a student account");
    await expect(createTeacher({ name: "B", email: "b@x.com", facultyId: s.f1 }, actor)).rejects.toThrow(/already linked to Armaan/);

    const { id: other } = await createTeacher({ name: "B", email: "b@x.com", facultyId: s.f2 }, actor);
    await updateTeacher(other, { name: "Bee", email: "bee@x.com", facultyId: null }, actor);
    expect(await getTeacherAdmin(other)).toMatchObject({ name: "Bee", email: "bee@x.com", faculty: null });
    expect((await listTeachersAdmin()).map((t) => t.name)).toEqual(["Armaan", "Bee"]);
  });

  it("assigns batches with subjects from the course only", async () => {
    const s = await setup();
    const { id } = await createTeacher({ name: "T", email: "t@x.com", facultyId: null }, actor);
    await expect(saveAssignment(id, { batchId: s.batch, subjects: [s.maths] }, actor)).rejects.toThrow("Choose subjects taught in this course");
    await expect(saveAssignment(id, { batchId: s.batch, subjects: [] }, actor)).rejects.toThrow(FieldError);
    await saveAssignment(id, { batchId: s.batch, subjects: [s.bio] }, actor);
    await saveAssignment(id, { batchId: s.batch, subjects: [s.bio, s.chem] }, actor);
    expect(await TeacherAssignment.countDocuments()).toBe(1);
    const t = await getTeacherAdmin(id);
    expect(t!.assignments[0]).toMatchObject({ batch: "Morning", course: "Crash" });
    expect(t!.assignments[0].subjects.map((x) => x.name).sort()).toEqual(["Biology", "Chemistry"]);
    await removeAssignment(t!.assignments[0].id, actor);
    expect(await TeacherAssignment.countDocuments()).toBe(0);
  });

  it("emails a temporary password that logs in and must be changed, never queued or stored", async () => {
    const { id, emailed } = await createTeacher({ name: "T", email: "t@x.com", facultyId: null }, actor);
    expect(emailed).toBe(true);
    const mail = (await DevEmail.findOne({ to: "t@x.com" }).lean())!;
    const password = mail.text.match(/Temporary password: (\S+)/)![1];
    expect(password).toMatch(/^[A-Za-z2-9]{4}-[A-Za-z2-9]{4}-[A-Za-z2-9]{4}$/);
    expect(await checkPassword(adminAuth(), { email: "t@x.com", password }, "ip")).toEqual({ ok: true });
    expect(await users().findOne({ email: "t@x.com" })).toMatchObject({ mustChangePassword: true });
    expect(await EmailQueue.countDocuments()).toBe(0);
    expect(JSON.stringify(await mongoose.connection.db!.collection("accounts").find().toArray())).not.toContain(password);

    // A new one replaces it.
    expect(await resendTemporaryPassword(id, actor)).toBe(true);
    const again = (await DevEmail.findOne({ to: "t@x.com", subject: "Your new Aimers password" }).lean())!;
    const second = again.text.match(/Temporary password: (\S+)/)![1];
    expect(await checkPassword(adminAuth(), { email: "t@x.com", password }, "ip")).toMatchObject({ ok: false });
    expect(await checkPassword(adminAuth(), { email: "t@x.com", password: second }, "ip")).toEqual({ ok: true });
  });

  it("suspends a teacher", async () => {
    await setup();
    const { id } = await createTeacher({ name: "T", email: "t@x.com", facultyId: null }, actor);
    await setTeacherStatus(id, "suspended", actor);
    expect((await getTeacherAdmin(id))!.status).toBe("suspended");
  });
});

describe("one teacher = profile + optional login", () => {
  const input = (o: Record<string, string> = {}) => teacherProfileSchema.parse({ name: "Tara Singh", title: "Biology", isPublished: "on", ...o });

  it("adds a profile without a login, then a login later", async () => {
    const { id } = await saveTeacherPerson(null, input(), "/media/a", actor);
    expect(await getTeacherPerson(id)).toMatchObject({ id, name: "Tara Singh", profile: { photo: "/media/a", slug: "tara-singh" }, login: null });
    expect(await DevEmail.countDocuments()).toBe(0);
    expect(await saveTeacherPerson(id, input({ name: "Tara S", email: " Tara@X.com " }), "/media/a", actor)).toEqual({ id, emailed: true });
    expect(await getTeacherPerson(id)).toMatchObject({ name: "Tara S", login: { email: "tara@x.com", name: "Tara S", faculty: { id } } });
    expect(await DevEmail.countDocuments({ to: "tara@x.com", subject: "Your Aimers teacher account" })).toBe(1);
    expect(await listTeacherPeople()).toHaveLength(1);
  });

  it("leaves nothing behind when the email is taken, and won't drop a login silently", async () => {
    await users().insertOne({ email: "kid@x.com", role: "student" });
    await expect(saveTeacherPerson(null, input({ email: "kid@x.com" }), null, actor)).rejects.toThrow("belongs to a student account");
    expect(await Faculty.countDocuments()).toBe(0);
    const { id } = await saveTeacherPerson(null, input({ email: "t@x.com" }), null, actor);
    await expect(saveTeacherPerson(id, input(), null, actor)).rejects.toThrow("Suspend login");
  });

  it("gives a login-only teacher a profile, and keeps the login when the profile is deleted", async () => {
    const { id: login } = await createTeacher({ name: "T", email: "t@x.com", facultyId: null }, actor);
    expect(await getTeacherPerson(login)).toMatchObject({ id: login, profile: null });
    const { id } = await saveTeacherPerson(login, input({ email: "t@x.com" }), null, actor);
    expect(id).not.toBe(login);
    expect(await listTeacherPeople()).toMatchObject([{ id, login: { id: login } }]);
    expect(await getTeacherPerson(login)).toMatchObject({ id });
    await deleteTeacherProfile(id, actor);
    expect(await listTeacherPeople()).toMatchObject([{ id: login, profile: null, login: { email: "t@x.com", faculty: null } }]);
  });
});
