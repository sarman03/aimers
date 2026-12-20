import type { Types } from "mongoose";
import { batchLabels } from "@/lib/admin/classes/classes";
import { connectDB } from "@/lib/db/connect";
import { Enrolment, LiveClass, Subject, TeacherAssignment, type LiveClassDoc } from "@/lib/db/models";
import { facultyIdFor } from "./access";
import { CLASS_PUBLIC_FIELDS, toClassViews, type ClassView } from "./student";

const HOUR = 3_600_000;

/** Classes a teacher works with: taught by their faculty profile, or held for one of their assigned batches. */
export async function listTeacherClasses(userId: string, when: "upcoming" | "past", now = new Date(), limit = 100): Promise<ClassView[]> {
  await connectDB();
  const [faculty, batches] = await Promise.all([facultyIdFor(userId), TeacherAssignment.distinct("batch", { teacher: userId })]);
  const or: Record<string, unknown>[] = [];
  if (faculty) or.push({ teacher: faculty });
  if (batches.length) or.push({ batches: { $in: batches } });
  if (or.length === 0) return [];
  const startAt = when === "upcoming" ? { $gte: new Date(now.getTime() - HOUR) } : { $lt: now };
  const docs = await LiveClass.find({ $or: or, startAt }, CLASS_PUBLIC_FIELDS)
    .sort({ startAt: when === "upcoming" ? 1 : -1 })
    .limit(limit)
    .lean<(LiveClassDoc & { _id: Types.ObjectId })[]>();
  const views = await toClassViews(docs, now);
  return views.filter((v) => (when === "upcoming" ? new Date(v.endAt) > now : new Date(v.endAt) <= now || v.status === "cancelled"));
}

/** Ids of the classes this teacher asked for; they can reschedule or cancel these. */
export async function ownClassIds(userId: string): Promise<string[]> {
  await connectDB();
  return (await LiveClass.distinct("_id", { createdBy: userId })).map(String);
}

export type TeacherBatch = { id: string; label: string; subjects: string[]; activeStudents: number };

export async function teacherBatches(userId: string, now = new Date()): Promise<TeacherBatch[]> {
  await connectDB();
  const rows = await TeacherAssignment.find({ teacher: userId }).lean();
  const [labels, subjects, counts] = await Promise.all([
    batchLabels(rows.map((r) => r.batch)),
    Subject.find({ _id: { $in: rows.flatMap((r) => r.subjects) } }, { name: 1 }).lean(),
    Enrolment.aggregate<{ _id: Types.ObjectId; n: number }>([
      { $match: { batch: { $in: rows.map((r) => r.batch) }, status: "active", validUntil: { $gt: now } } },
      { $group: { _id: "$batch", n: { $sum: 1 } } },
    ]),
  ]);
  const s = new Map(subjects.map((x) => [x._id.toString(), x.name]));
  const n = new Map(counts.map((c) => [c._id.toString(), c.n]));
  return rows
    .map((r) => ({
      id: r.batch.toString(),
      label: labels.get(r.batch.toString()) ?? "Batch removed",
      subjects: r.subjects.map((x) => s.get(x.toString()) ?? "").filter(Boolean),
      activeStudents: n.get(r.batch.toString()) ?? 0,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}
