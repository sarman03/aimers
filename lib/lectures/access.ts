import mongoose, { type Types } from "mongoose";
import type { Role } from "@/lib/auth/roles";
import { activeBatchIds } from "@/lib/classes/student";
import { connectDB } from "@/lib/db/connect";
import { Chapter, Course, Enrolment, Lecture, LectureProgress, LiveClass, Subject, TeacherAssignment, type LectureDoc } from "@/lib/db/models";

export type WatchDecision = { ok: true; videoKey: string; videoName: string; title: string } | { ok: false; reason: "not_found" | "forbidden" };

/** Completed once watched this far. */
export const COMPLETE_AT = 0.9;

/**
 * Who may watch a lecture (as for study material):
 * students: published, and free or for a batch they have an active, in-date enrolment in;
 * teachers: what they uploaded, or anything for one of their assigned batches;
 * admins: everything.
 */
export async function canWatch(user: { id: string; role: Role }, id: string, now = new Date()): Promise<WatchDecision> {
  if (!mongoose.isValidObjectId(id)) return { ok: false, reason: "not_found" };
  await connectDB();
  const l = await Lecture.findById(id, { batches: 1, isFree: 1, isPublished: 1, uploadedBy: 1, videoKey: 1, videoName: 1, title: 1 }).lean();
  if (!l) return { ok: false, reason: "not_found" };
  const yes: WatchDecision = { ok: true, videoKey: l.videoKey, videoName: l.videoName, title: l.title };
  if (user.role === "admin") return yes;
  if (user.role === "teacher") {
    if (l.uploadedBy.toString() === user.id) return yes;
    return (await TeacherAssignment.exists({ teacher: user.id, batch: { $in: l.batches } })) ? yes : { ok: false, reason: "forbidden" };
  }
  if (!l.isPublished) return { ok: false, reason: "not_found" };
  if (l.isFree) return yes;
  const enrolled = await Enrolment.exists({ student: user.id, batch: { $in: l.batches }, status: "active", validUntil: { $gt: now } });
  return enrolled ? yes : { ok: false, reason: "forbidden" };
}

export type StudentProgress = { positionSec: number; durationSec: number | null; percent: number; completed: boolean; lastWatchedAt: string };

export type StudentLectureView = {
  id: string; title: string; description: string; subject: string; subjectId: string; chapter: string;
  durationSec: number | null; isFree: boolean; createdAt: string; classDate: string | null;
  progress: StudentProgress | null;
};

export type StudentLectureFilters = { course?: string; subject?: string; q?: string; status?: string };

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
type LeanLecture = LectureDoc & { _id: Types.ObjectId; createdAt: Date };

const toProgress = (p: { positionSec: number; durationSec?: number | null; completed: boolean; lastWatchedAt: Date }, fallback: number | null): StudentProgress => {
  const duration = p.durationSec ?? fallback;
  const percent = p.completed ? 100 : duration ? Math.min(99, Math.round((p.positionSec / duration) * 100)) : 0;
  return { positionSec: p.positionSec, durationSec: duration, percent, completed: p.completed, lastWatchedAt: p.lastWatchedAt.toISOString() };
};

async function toViews(docs: LeanLecture[], studentId: string): Promise<StudentLectureView[]> {
  const [subjects, chapters, progress, classes] = await Promise.all([
    Subject.find({ _id: { $in: docs.map((d) => d.subject) } }, { name: 1 }).lean(),
    Chapter.find({ _id: { $in: docs.map((d) => d.chapter).filter(Boolean) } }, { name: 1 }).lean(),
    LectureProgress.find({ student: studentId, lecture: { $in: docs.map((d) => d._id) } }).lean(),
    LiveClass.find({ _id: { $in: docs.map((d) => d.liveClass).filter(Boolean) } }, { startAt: 1 }).lean(),
  ]);
  const s = new Map(subjects.map((x) => [x._id.toString(), x.name]));
  const ch = new Map(chapters.map((x) => [x._id.toString(), x.name]));
  const p = new Map(progress.map((x) => [x.lecture.toString(), x]));
  const when = new Map(classes.map((c) => [c._id.toString(), c.startAt.toISOString()]));
  return docs.map((d) => {
    const pr = p.get(d._id.toString());
    return {
      id: d._id.toString(),
      title: d.title,
      description: d.description ?? "",
      subject: s.get(d.subject.toString()) ?? "",
      subjectId: d.subject.toString(),
      chapter: d.chapter ? (ch.get(d.chapter.toString()) ?? "") : "",
      durationSec: d.durationSec ?? null,
      isFree: d.isFree ?? false,
      createdAt: d.createdAt.toISOString(),
      classDate: d.liveClass ? (when.get(d.liveClass.toString()) ?? null) : null,
      progress: pr ? toProgress(pr, d.durationSec ?? null) : null,
    };
  });
}

async function visibleFilter(studentId: string, now: Date) {
  const batchIds = await activeBatchIds(studentId, now);
  return { batchIds, base: { isPublished: true, $or: [{ batches: { $in: batchIds } }, { isFree: true }] } };
}

/** Published lectures for the student's active batches, plus free ones, newest first; with filter choices. */
export async function listLecturesForStudent(studentId: string, f: StudentLectureFilters = {}, now = new Date()) {
  await connectDB();
  const { batchIds, base } = await visibleFilter(studentId, now);
  const and: Record<string, unknown>[] = [base];
  if (f.course && mongoose.isValidObjectId(f.course)) and.push({ courses: new mongoose.Types.ObjectId(f.course) });
  if (f.subject && mongoose.isValidObjectId(f.subject)) and.push({ subject: new mongoose.Types.ObjectId(f.subject) });
  if (f.q?.trim()) and.push({ title: { $regex: escapeRe(f.q.trim().slice(0, 100)), $options: "i" } });
  const [docs, courseIds, subjectIds] = await Promise.all([
    Lecture.find({ $and: and }, { videoKey: 0 }).sort({ createdAt: -1 }).limit(300).lean<LeanLecture[]>(),
    Enrolment.distinct("course", { student: studentId, status: "active", validUntil: { $gt: now } }),
    Lecture.distinct("subject", base),
  ]);
  const [subjects, courses] = await Promise.all([
    Subject.find({ _id: { $in: subjectIds } }, { name: 1 }).sort({ name: 1 }).lean(),
    Course.find({ _id: { $in: courseIds } }, { title: 1 }).sort({ title: 1 }).lean(),
  ]);
  let items = await toViews(docs, studentId);
  if (f.status === "unwatched") items = items.filter((i) => !i.progress);
  if (f.status === "in_progress") items = items.filter((i) => i.progress && !i.progress.completed);
  if (f.status === "completed") items = items.filter((i) => i.progress?.completed);
  return {
    items,
    enrolled: batchIds.length > 0,
    options: {
      courses: courses.map((c) => ({ value: c._id.toString(), label: c.title })),
      subjects: subjects.map((x) => ({ value: x._id.toString(), label: x.name })),
    },
  };
}

/** The lecture a student opened, with more lectures from the same subject. Null if they can't watch it. */
export async function lectureForStudent(studentId: string, id: string, now = new Date()) {
  const d = await canWatch({ id: studentId, role: "student" }, id, now);
  if (!d.ok) return null;
  const doc = (await Lecture.findById(id, { videoKey: 0 }).lean<LeanLecture>())!;
  const { base } = await visibleFilter(studentId, now);
  const others = await Lecture.find({ $and: [base, { subject: doc.subject, _id: { $ne: doc._id } }] }, { videoKey: 0 })
    .sort({ createdAt: -1 }).limit(12).lean<LeanLecture[]>();
  const [lecture, ...more] = await toViews([doc, ...others], studentId);
  return { lecture, more };
}

/** The latest lecture a student started and hasn't finished, for "Continue watching". */
export async function continueWatching(studentId: string, now = new Date()): Promise<StudentLectureView | null> {
  await connectDB();
  const recent = await LectureProgress.find({ student: studentId, completed: false }).sort({ lastWatchedAt: -1 }).limit(5).lean();
  for (const p of recent) {
    const view = await lectureForStudent(studentId, p.lecture.toString(), now);
    if (view) return view.lecture;
  }
  return null;
}

/** Saves where a student is in a lecture. Positions never go past the duration; completion is sticky. */
export async function saveProgress(studentId: string, lectureId: string, input: { positionSec: number; durationSec: number | null; ended?: boolean }, now = new Date()) {
  const duration = input.durationSec && input.durationSec > 0 ? input.durationSec : null;
  const position = Math.max(0, Math.min(input.positionSec, duration ?? input.positionSec));
  const completed = Boolean(input.ended) || (duration !== null && position >= duration * COMPLETE_AT);
  await LectureProgress.updateOne(
    { lecture: new mongoose.Types.ObjectId(lectureId), student: new mongoose.Types.ObjectId(studentId) },
    {
      $set: { positionSec: Math.round(position), lastWatchedAt: now, ...(duration ? { durationSec: Math.round(duration) } : {}) },
      ...(completed ? { $max: { completed: true } } : { $setOnInsert: { completed: false } }),
    },
    { upsert: true },
  );
  // Fill in the duration for lectures whose uploader's browser couldn't read it.
  if (duration) await Lecture.updateOne({ _id: lectureId, durationSec: null }, { $set: { durationSec: Math.round(duration) } });
}
