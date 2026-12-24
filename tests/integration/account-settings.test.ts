import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { getStudentProfile, saveStudentProfile, studentProfileSchema } from "@/lib/account/student-profile";
import {
  approveProfileChange, declineProfileChange, getTeacherSettings, pendingProfileUsers, requestProfileChange, teacherProfileChangeSchema, withdrawProfileChange,
} from "@/lib/account/teacher-profile";
import { AdminRuleError } from "@/lib/admin/errors";
import { EmailQueue, Faculty, ProfileRequest } from "@/lib/db/models";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const users = () => mongoose.connection.db!.collection("users");
const oid = (id: string) => new mongoose.Types.ObjectId(id);

describe("student settings", () => {
  const schema = studentProfileSchema({ examSlugs: ["pau-cet"], today: "2026-12-20" });
  const base = { name: "Sia Kaur", mobile: "+91 98765-43210", address: "12 Model Town", city: "Ludhiana", state: "Punjab", pincode: "141002", qualification: "Class 12", targetExam: "pau-cet", targetYear: "2027", coursePreference: "" };

  it("checks the details", () => {
    expect(schema.parse(base)).toMatchObject({ mobile: "9876543210", targetYear: 2027, pincode: "141002" });
    const r = schema.safeParse({ ...base, mobile: "12345", pincode: "12", targetExam: "other", name: "" });
    expect(Object.keys(r.error!.flatten().fieldErrors).sort()).toEqual(["mobile", "name", "pincode", "targetExam"]);
    expect(schema.parse(base).stream).toBe(""); // accounts from before the question existed can still save
    expect(schema.parse({ ...base, stream: "Medical" }).stream).toBe("Medical");
    expect(schema.safeParse({ ...base, stream: "Arts" }).success).toBe(false);
    expect(schema.parse({ ...base, pincode: "", address: " " })).toMatchObject({ pincode: "", address: "" });
  });

  it("saves their own details and photo, never the email or date of birth", async () => {
    const w = await examWorld();
    await users().updateOne({ _id: oid(w.student.id) }, { $set: { dateOfBirth: "2008-01-01" } });
    await saveStudentProfile(w.student, schema.parse(base), "/media/photo-1");
    const p = await getStudentProfile(w.student.id);
    expect(p).toMatchObject({ name: "Sia Kaur", email: "s@x.com", image: "/media/photo-1", address: "12 Model Town", pincode: "141002", dateOfBirth: "2008-01-01" });
    await saveStudentProfile(w.student, schema.parse({ ...base, email: "evil@x.com", dateOfBirth: "1990-01-01" }), null);
    expect(await getStudentProfile(w.student.id)).toMatchObject({ email: "s@x.com", image: null, dateOfBirth: "2008-01-01" });
  });
});

describe("teacher settings: changes wait for the admin", () => {
  async function world() {
    const w = await examWorld();
    const faculty = await Faculty.create({ name: "Tara Kaur", slug: "tara", title: "Biology Faculty", bio: "Old bio", photo: null });
    await users().updateOne({ _id: oid(w.teacher.id) }, { $set: { faculty: faculty._id, name: "Tara Kaur" } });
    const input = (over: Record<string, string> = {}) =>
      teacherProfileChangeSchema.parse({ name: "Tara Kaur", mobile: "", title: "Biology Faculty", qualifications: "", university: "", specialisation: "", experience: "", background: "", bio: "Old bio", ...over });
    return { ...w, faculty, input };
  }
  const none = { url: null, uploaded: null };

  it("keeps only what changed, emails the team, and changes nothing until approved", async () => {
    const w = await world();
    expect(await requestProfileChange(w.teacher, w.input(), none)).toBe(false);
    expect(await requestProfileChange(w.teacher, w.input({ bio: "New bio", mobile: "9876543210" }), { url: "/media/new", uploaded: "/media/new" })).toBe(true);
    const s = await getTeacherSettings(w.teacher.id);
    expect(s.pending!.changes.map((c) => [c.field, c.before, c.after])).toEqual([["mobile", "", "9876543210"], ["photo", null, "/media/new"], ["bio", "Old bio", "New bio"]]);
    expect(s.values.bio).toBe("Old bio");
    expect((await Faculty.findById(w.faculty._id).lean())!.bio).toBe("Old bio");
    expect([...(await pendingProfileUsers())]).toEqual([w.teacher.id]);
    const alert = await EmailQueue.findOne({ kind: "team_profile" }).lean();
    expect(alert!.subject).toBe("Profile changes from Tara Kaur");

    // Sending again replaces the waiting changes.
    await requestProfileChange(w.teacher, w.input({ title: "Head of Biology" }), none);
    expect(await ProfileRequest.countDocuments({ status: "pending" })).toBe(1);
    expect((await getTeacherSettings(w.teacher.id)).pending!.changes.map((c) => c.field)).toEqual(["title"]);
  });

  it("approval updates the website profile and the login; the teacher is emailed", async () => {
    const w = await world();
    await requestProfileChange(w.teacher, w.input({ name: "Tara K. Kaur", bio: "New bio", mobile: "9876543210" }), { url: "/media/new", uploaded: "/media/new" });
    const id = (await getTeacherSettings(w.teacher.id)).pending!.id;
    await approveProfileChange(id, w.admin);
    expect(await Faculty.findById(w.faculty._id).lean()).toMatchObject({ name: "Tara K. Kaur", bio: "New bio", photo: "/media/new" });
    expect(await users().findOne({ _id: oid(w.teacher.id) })).toMatchObject({ name: "Tara K. Kaur", mobile: "9876543210", image: "/media/new" });
    expect((await EmailQueue.findOne({ kind: "profile_decision" }).lean())!).toMatchObject({ to: "t@x.com", subject: "Your profile changes are approved" });
    await expect(approveProfileChange(id, w.admin)).rejects.toThrow(AdminRuleError);
  });

  it("decline keeps the profile and tells the teacher why; they can withdraw too", async () => {
    const w = await world();
    await requestProfileChange(w.teacher, w.input({ bio: "Too long" }), none);
    await declineProfileChange((await getTeacherSettings(w.teacher.id)).pending!.id, "Keep it short", w.admin);
    expect((await Faculty.findById(w.faculty._id).lean())!.bio).toBe("Old bio");
    expect((await getTeacherSettings(w.teacher.id)).lastDecision).toMatchObject({ status: "declined", reason: "Keep it short" });
    expect((await EmailQueue.findOne({ kind: "profile_decision" }).lean())!.text).toContain("Keep it short");

    await requestProfileChange(w.teacher, w.input({ bio: "Short" }), none);
    await withdrawProfileChange(w.teacher);
    expect((await getTeacherSettings(w.teacher.id)).pending).toBeNull();
  });

  it("a teacher without a website profile changes only their name, phone and photo", async () => {
    const w = await examWorld();
    await requestProfileChange(w.teacher2, teacherProfileChangeSchema.parse({ name: "Tej Singh", mobile: "", title: "Ignored", bio: "Ignored" }), none);
    const s = await getTeacherSettings(w.teacher2.id);
    expect(s.hasProfile).toBe(false);
    expect(s.pending!.changes.map((c) => c.field)).toEqual(["name"]);
    await approveProfileChange(s.pending!.id, w.admin);
    expect(await users().findOne({ _id: oid(w.teacher2.id) })).toMatchObject({ name: "Tej Singh" });
  });
});
