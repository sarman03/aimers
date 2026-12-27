import mongoose, { type Types } from "mongoose";
import type { Role } from "@/lib/auth/roles";
import { activeBatchIds } from "@/lib/classes/student";
import { connectDB } from "@/lib/db/connect";
import { Chapter, Course, Enrolment, MATERIAL_TYPES, Material, Subject, TeacherAssignment, type MaterialDoc } from "@/lib/db/models";
import { VIEWABLE_NAME_RE, fileExt, formatLabel, viewKind } from "@/lib/storage/formats";
import { MATERIAL_TYPE_LABELS } from "./labels";

export type OpenDecision = { ok: true; fileKey: string; fileName: string } | { ok: false; reason: "not_found" | "forbidden" };

/**
 * Who may open a material (students in the on-site viewer, staff as a file):
 * students: published, of a type the viewer can show, and free or for a batch they have an active, in-date enrolment in;
 * teachers: what they uploaded, or anything for one of their assigned batches;
 * admins: everything.
 */
export async function canOpen(user: { id: string; role: Role }, id: string, now = new Date()): Promise<OpenDecision> {
  if (!mongoose.isValidObjectId(id)) return { ok: false, reason: "not_found" };
  await connectDB();
  const m = await Material.findById(id, { batches: 1, isFree: 1, isPublished: 1, uploadedBy: 1, fileKey: 1, fileName: 1, title: 1 }).lean();
  if (!m) return { ok: false, reason: "not_found" };
  const yes: OpenDecision = { ok: true, fileKey: m.fileKey, fileName: downloadName(m.title, m.fileName) };
  if (user.role === "admin") return yes;
  if (user.role === "teacher") {
    if (m.uploadedBy.toString() === user.id) return yes;
    return (await TeacherAssignment.exists({ teacher: user.id, batch: { $in: m.batches } })) ? yes : { ok: false, reason: "forbidden" };
  }
  if (!m.isPublished || !viewKind(m.fileName)) return { ok: false, reason: "not_found" };
  if (m.isFree) return yes;
  const enrolled = await Enrolment.exists({ student: user.id, batch: { $in: m.batches }, status: "active", validUntil: { $gt: now } });
  return enrolled ? yes : { ok: false, reason: "forbidden" };
}

/** The title makes a better download name than whatever the uploader's file was called. */
function downloadName(title: string, fileName: string): string {
  return title.trim() ? `${title.trim()}.${fileExt(fileName) ?? "pdf"}` : fileName;
}

export type StudentMaterialView = {
  id: string; title: string; description: string; type: MaterialDoc["type"]; typeLabel: string;
  subject: string; chapter: string; format: string; fileSize: number; isFree: boolean; createdAt: string;
};

export type StudentMaterialFilters = { course?: string; subject?: string; type?: string; q?: string };

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** What the viewer page says about a material. Check canOpen first. */
export async function materialHeading(id: string): Promise<{ title: string; description: string; typeLabel: string; subject: string; chapter: string } | null> {
  await connectDB();
  const m = await Material.findById(id, { title: 1, description: 1, type: 1, subject: 1, chapter: 1 }).lean();
  if (!m) return null;
  const [subject, chapter] = await Promise.all([Subject.findById(m.subject, { name: 1 }).lean(), m.chapter ? Chapter.findById(m.chapter, { name: 1 }).lean() : null]);
  return { title: m.title, description: m.description ?? "", typeLabel: MATERIAL_TYPE_LABELS[m.type], subject: subject?.name ?? "", chapter: chapter?.name ?? "" };
}

/** Published materials for the student's active batches, plus free ones; with the filter choices that apply to them. */
export async function listMaterialsForStudent(studentId: string, f: StudentMaterialFilters = {}, now = new Date()) {
  await connectDB();
  const batchIds = await activeBatchIds(studentId, now);
  const base = { isPublished: true, fileName: VIEWABLE_NAME_RE, $or: [{ batches: { $in: batchIds } }, { isFree: true }] };
  const and: Record<string, unknown>[] = [base];
  if (f.course && mongoose.isValidObjectId(f.course)) and.push({ courses: new mongoose.Types.ObjectId(f.course) });
  if (f.subject && mongoose.isValidObjectId(f.subject)) and.push({ subject: new mongoose.Types.ObjectId(f.subject) });
  if (f.type && (MATERIAL_TYPES as readonly string[]).includes(f.type)) and.push({ type: f.type });
  if (f.q?.trim()) and.push({ title: { $regex: escapeRe(f.q.trim().slice(0, 100)), $options: "i" } });

  const [docs, courseIds, subjectIds] = await Promise.all([
    Material.find({ $and: and }, { fileKey: 0 }).sort({ createdAt: -1 }).limit(200).lean<(MaterialDoc & { _id: Types.ObjectId; createdAt: Date })[]>(),
    Enrolment.distinct("course", { student: studentId, status: "active", validUntil: { $gt: now } }),
    Material.distinct("subject", base),
  ]);
  const [subjects, chapters, courses] = await Promise.all([
    Subject.find({ _id: { $in: subjectIds } }, { name: 1 }).sort({ name: 1 }).lean(),
    Chapter.find({ _id: { $in: docs.map((d) => d.chapter).filter(Boolean) } }, { name: 1 }).lean(),
    Course.find({ _id: { $in: courseIds } }, { title: 1 }).sort({ title: 1 }).lean(),
  ]);
  const s = new Map(subjects.map((x) => [x._id.toString(), x.name]));
  const ch = new Map(chapters.map((x) => [x._id.toString(), x.name]));
  const items: StudentMaterialView[] = docs.map((d) => ({
    id: d._id.toString(),
    title: d.title,
    description: d.description ?? "",
    type: d.type,
    typeLabel: MATERIAL_TYPE_LABELS[d.type],
    subject: s.get(d.subject.toString()) ?? "",
    chapter: d.chapter ? (ch.get(d.chapter.toString()) ?? "") : "",
    format: formatLabel(d.fileName),
    fileSize: d.fileSize,
    isFree: d.isFree ?? false,
    createdAt: d.createdAt.toISOString(),
  }));
  return {
    items,
    enrolled: batchIds.length > 0,
    options: {
      courses: courses.map((c) => ({ value: c._id.toString(), label: c.title })),
      subjects: subjects.map((x) => ({ value: x._id.toString(), label: x.name })),
    },
  };
}
