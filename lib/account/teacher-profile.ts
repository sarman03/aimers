import mongoose, { type Types } from "mongoose";
import { z } from "zod";
import type { Actor } from "@/lib/admin/actor";
import { facultySchema } from "@/lib/admin/catalog/faculty";
import { AdminRuleError, NotFoundError } from "@/lib/admin/errors";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Faculty, ProfileRequest } from "@/lib/db/models";
import { enqueueEmails } from "@/lib/email/queue";
import { alertTeam } from "@/lib/email/team";
import { profileDecisionEmail, profileRequestAlert } from "@/lib/email/templates";
import { deleteImageByUrl } from "@/lib/media/images";
import { absoluteUrl } from "@/lib/seo";

/** What a teacher may ask to change. Web address, order, subjects and visibility stay with the admin. */
export const TEACHER_FIELDS = ["name", "mobile", "photo", "title", "qualifications", "university", "specialisation", "experience", "background", "bio"] as const;
export type TeacherField = (typeof TEACHER_FIELDS)[number];
/** Only on the public profile: hidden for a teacher who has none. */
const PROFILE_ONLY = new Set<TeacherField>(["title", "qualifications", "university", "specialisation", "experience", "background", "bio"]);

export const FIELD_LABELS: Record<TeacherField, string> = {
  name: "Full name", mobile: "Phone", photo: "Photo", title: "Title", qualifications: "Qualifications", university: "University",
  specialisation: "Specialisation", experience: "Experience", background: "Background", bio: "Biography",
};

export const teacherProfileChangeSchema = facultySchema
  .pick({ name: true, title: true, qualifications: true, university: true, specialisation: true, experience: true, background: true, bio: true })
  .extend({
    mobile: z
      .string()
      .transform((v) => v.replace(/[\s-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, ""))
      .pipe(z.union([z.literal(""), z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number")])),
  });
export type TeacherProfileChangeInput = z.output<typeof teacherProfileChangeSchema>;

type Values = Partial<Record<TeacherField, string | null>>;
const users = () => mongoose.connection.db!.collection("users");
const oid = (id: string | Types.ObjectId) => new mongoose.Types.ObjectId(id.toString());
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** Their current values: the website profile where there is one, otherwise the login's own. */
async function currentValues(userId: string): Promise<{ values: Values; faculty: Types.ObjectId | null; email: string }> {
  const u = await users().findOne({ _id: oid(userId) });
  if (!u) throw new NotFoundError("Your account");
  const faculty = (u.faculty as Types.ObjectId | undefined) ?? null;
  const p = faculty ? await Faculty.findById(faculty).lean() : null;
  const values: Values = { name: p?.name ?? str(u.name), mobile: str(u.mobile), photo: p?.photo ?? (str(u.image) || null) };
  if (p) for (const f of PROFILE_ONLY) values[f] = str((p as Record<string, unknown>)[f]);
  return { values, faculty: p ? faculty : null, email: str(u.email) };
}

export type PendingChange = { id: string; field: TeacherField; label: string; before: string | null; after: string | null }[];
export type TeacherSettings = { values: Values; hasProfile: boolean; pending: { id: string; at: Date; changes: PendingChange } | null; lastDecision: { status: "approved" | "declined"; reason: string; at: Date } | null };

function describe(before: Values, changes: Values): PendingChange {
  return (Object.keys(changes) as TeacherField[]).map((field) => ({ id: field, field, label: FIELD_LABELS[field], before: before[field] ?? null, after: changes[field] ?? null }));
}

export async function getTeacherSettings(userId: string): Promise<TeacherSettings> {
  await connectDB();
  const { values, faculty } = await currentValues(userId);
  const [pending, last] = await Promise.all([
    ProfileRequest.findOne({ user: oid(userId), status: "pending" }).lean(),
    ProfileRequest.findOne({ user: oid(userId), status: { $in: ["approved", "declined"] } }).sort({ decidedAt: -1 }).lean(),
  ]);
  return {
    values,
    hasProfile: !!faculty,
    pending: pending ? { id: pending._id.toString(), at: pending.createdAt, changes: describe(pending.before as Values, pending.changes as Values) } : null,
    lastDecision: last ? { status: last.status as "approved" | "declined", reason: last.reason, at: last.decidedAt! } : null,
  };
}

/**
 * The teacher asks for their changes. Only fields that differ are kept; a newer request replaces one still waiting.
 * Returns false when nothing changed. The team is emailed.
 */
export async function requestProfileChange(actor: Actor, input: TeacherProfileChangeInput, photo: { url: string | null; uploaded: string | null }): Promise<boolean> {
  await connectDB();
  const { values, faculty } = await currentValues(actor.id);
  const wanted: Values = { ...input, photo: photo.url };
  const changes: Values = {};
  for (const f of TEACHER_FIELDS) {
    if (!faculty && PROFILE_ONLY.has(f)) continue;
    if (!(f in wanted)) continue;
    if ((wanted[f] ?? null) !== (values[f] ?? null) && !(wanted[f] === "" && !values[f])) changes[f] = wanted[f] ?? null;
  }
  if (Object.keys(changes).length === 0) {
    if (photo.uploaded) await deleteImageByUrl(photo.uploaded);
    return false;
  }
  const old = await ProfileRequest.findOneAndUpdate({ user: oid(actor.id), status: "pending" }, { $set: { status: "withdrawn", decidedAt: new Date() } }).lean();
  const oldPhoto = (old?.changes as Values | undefined)?.photo;
  if (oldPhoto && oldPhoto !== changes.photo) await deleteImageByUrl(oldPhoto);
  const before = Object.fromEntries(Object.keys(changes).map((f) => [f, values[f as TeacherField] ?? null]));
  await ProfileRequest.create({ user: oid(actor.id), faculty, changes, before });
  await writeAudit({ actorId: actor.id, actorRole: actor.role, action: "profile.change_requested", targetType: "user", targetId: actor.id, meta: { fields: Object.keys(changes) } });
  const link = absoluteUrl(`/admin/teachers/${faculty ? faculty.toString() : actor.id}`);
  await alertTeam("team_profile", profileRequestAlert({ teacherName: values.name ?? "A teacher", changes: describe(before as Values, changes), link }));
  return true;
}

/** The teacher takes back changes still waiting. */
export async function withdrawProfileChange(actor: Actor): Promise<void> {
  await connectDB();
  const req = await ProfileRequest.findOneAndUpdate({ user: oid(actor.id), status: "pending" }, { $set: { status: "withdrawn", decidedAt: new Date() } }).lean();
  const photo = (req?.changes as Values | undefined)?.photo;
  if (photo) await deleteImageByUrl(photo);
}

/** For the admin's teacher page: the changes waiting, if any, for this login. */
export async function pendingProfileChange(userId: string): Promise<{ id: string; at: Date; changes: PendingChange } | null> {
  await connectDB();
  const r = await ProfileRequest.findOne({ user: oid(userId), status: "pending" }).lean();
  return r ? { id: r._id.toString(), at: r.createdAt, changes: describe(r.before as Values, r.changes as Values) } : null;
}

/** The logins with profile changes waiting, for the Teachers list. */
export async function pendingProfileUsers(): Promise<Set<string>> {
  await connectDB();
  const ids = await ProfileRequest.distinct("user", { status: "pending" });
  return new Set(ids.map(String));
}

async function tellTeacher(userId: Types.ObjectId, approved: boolean, reason: string) {
  const u = await users().findOne({ _id: userId }, { projection: { name: 1, email: 1 } });
  if (!u?.email) return;
  await enqueueEmails([{ kind: "profile_decision", to: String(u.email), ...profileDecisionEmail({ teacherName: str(u.name), approved, reason, link: absoluteUrl("/teacher/settings") }) }]).catch((err) =>
    console.error("profile decision email could not be queued", err),
  );
}

/** Applies the teacher's changes: the website profile, and their login's name, phone and photo. */
export async function approveProfileChange(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const req = await ProfileRequest.findOneAndUpdate(
    { _id: id, status: "pending" },
    { $set: { status: "approved", decidedBy: oid(actor.id), decidedAt: new Date() } },
    { returnDocument: "after" },
  ).lean();
  if (!req) throw new AdminRuleError("These changes aren't waiting for approval any more.");
  const c = req.changes as Values;
  const profile: Record<string, unknown> = {};
  for (const f of TEACHER_FIELDS) if (f in c && f !== "mobile") profile[f] = c[f];
  const login: Record<string, unknown> = { updatedAt: new Date() };
  if ("name" in c) login.name = c.name;
  if ("mobile" in c) login.mobile = c.mobile;
  if ("photo" in c) login.image = c.photo;
  let replacedPhoto: string | null = null;
  if (req.faculty && Object.keys(profile).length > 0) {
    const before = await Faculty.findByIdAndUpdate(req.faculty, { $set: profile }).lean();
    if ("photo" in c && before?.photo && before.photo !== c.photo) replacedPhoto = before.photo;
  }
  await users().updateOne({ _id: req.user }, { $set: login });
  if (replacedPhoto) await deleteImageByUrl(replacedPhoto);
  await writeAudit({ actorId: actor.id, actorRole: actor.role, action: "profile.change_approved", targetType: "user", targetId: req.user.toString(), meta: { fields: Object.keys(c) } });
  await tellTeacher(req.user, true, "");
}

export async function declineProfileChange(id: string, reason: string, actor: Actor): Promise<void> {
  await connectDB();
  const req = await ProfileRequest.findOneAndUpdate(
    { _id: id, status: "pending" },
    { $set: { status: "declined", reason, decidedBy: oid(actor.id), decidedAt: new Date() } },
    { returnDocument: "after" },
  ).lean();
  if (!req) throw new AdminRuleError("These changes aren't waiting for approval any more.");
  const photo = (req.changes as Values).photo;
  if (photo) await deleteImageByUrl(photo);
  await writeAudit({ actorId: actor.id, actorRole: actor.role, action: "profile.change_declined", targetType: "user", targetId: req.user.toString(), meta: { reason } });
  await tellTeacher(req.user, false, reason);
}
