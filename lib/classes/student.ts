import type { Types } from "mongoose";
import { batchLabels } from "@/lib/admin/classes/classes";
import { connectDB } from "@/lib/db/connect";
import { APPROVED_CLASS, Chapter, Enrolment, Faculty, Lecture, LiveClass, Subject, Topic, type LiveClassDoc } from "@/lib/db/models";
import { studentMarks, type StudentClassMark } from "./attendance";
import { classEnd, displayStatus, joinOpensAt, joinWindow, type DisplayStatus, type JoinWindow } from "./status";

const HOUR = 3_600_000;

/** What a class looks like outside the admin area. Deliberately has no meetingUrl. */
export type ClassView = {
  id: string; title: string; subject: string; chapter: string; topic: string; teacher: string; batches: string[];
  startAt: string; endAt: string; opensAt: string; durationMin: number; status: DisplayStatus; join: JoinWindow;
  notes: string; cancelReason: string; previousStartAt: string[];
  /** Only teachers ever see a class that isn't approved: their own requests. */
  approval: "pending" | "approved" | "declined"; declineReason: string;
  /** Whether a teacher or admin has saved this class's attendance sheet. */
  attendanceTaken: boolean;
  /** A published recorded lecture of this class, if there is one. */
  recordingId: string | null;
  /** The signed-in student's own mark, when filled in by withStudentMarks(). */
  myMark?: StudentClassMark | null;
};

type LeanClass = LiveClassDoc & { _id: Types.ObjectId };

export async function toClassViews(docs: LeanClass[], now = new Date()): Promise<ClassView[]> {
  const ids = <T extends { _id: Types.ObjectId; name: string }>(list: T[]) => new Map(list.map((x) => [x._id.toString(), x.name]));
  const [labels, s, ch, t, f, recordings] = await Promise.all([
    batchLabels(docs.flatMap((d) => d.batches)),
    Subject.find({ _id: { $in: docs.map((d) => d.subject) } }, { name: 1 }).lean().then(ids),
    Chapter.find({ _id: { $in: docs.map((d) => d.chapter).filter(Boolean) } }, { name: 1 }).lean().then(ids),
    Topic.find({ _id: { $in: docs.map((d) => d.topic).filter(Boolean) } }, { name: 1 }).lean().then(ids),
    Faculty.find({ _id: { $in: docs.map((d) => d.teacher).filter(Boolean) } }, { name: 1 }).lean().then(ids),
    Lecture.find({ liveClass: { $in: docs.map((d) => d._id) }, isPublished: true }, { liveClass: 1 }).sort({ createdAt: 1 }).lean()
      .then((rows) => new Map(rows.map((r) => [r.liveClass!.toString(), r._id.toString()]))),
  ]);
  return docs.map((d) => ({
    id: d._id.toString(),
    title: d.title,
    subject: s.get(d.subject.toString()) ?? "",
    chapter: d.chapter ? (ch.get(d.chapter.toString()) ?? "") : "",
    topic: d.topic ? (t.get(d.topic.toString()) ?? "") : "",
    teacher: d.teacher ? (f.get(d.teacher.toString()) ?? "") : "",
    batches: d.batches.map((b) => labels.get(b.toString()) ?? ""),
    startAt: d.startAt.toISOString(),
    endAt: classEnd(d).toISOString(),
    opensAt: joinOpensAt(d).toISOString(),
    durationMin: d.durationMin,
    status: displayStatus(d, now),
    join: joinWindow(d, now),
    notes: d.notes ?? "",
    cancelReason: d.cancelReason ?? "",
    previousStartAt: (d.previousStartAt ?? []).map((x) => x.toISOString()),
    approval: (d.approval ?? "approved") as ClassView["approval"],
    declineReason: d.declineReason ?? "",
    attendanceTaken: Boolean(d.attendanceTakenAt),
    recordingId: recordings.get(d._id.toString()) ?? null,
  }));
}

/** Adds the student's own attendance mark to each class. */
export async function withStudentMarks(studentId: string, views: ClassView[]): Promise<ClassView[]> {
  const marks = await studentMarks(studentId, views.map((v) => v.id));
  return views.map((v) => ({ ...v, myMark: marks.get(v.id) ?? null }));
}

/** The class fields the dashboards need; meetingUrl is never selected. */
export const CLASS_PUBLIC_FIELDS = { meetingUrl: 0 } as const;

export async function activeBatchIds(studentId: string, now = new Date()): Promise<Types.ObjectId[]> {
  await connectDB();
  return Enrolment.distinct("batch", { student: studentId, status: "active", validUntil: { $gt: now } });
}

export async function listClassesForBatches(batchIds: Types.ObjectId[], when: "upcoming" | "past", now = new Date(), limit = 100): Promise<ClassView[]> {
  if (batchIds.length === 0) return [];
  await connectDB();
  const cutoff = new Date(now.getTime() - HOUR);
  const filter = { ...APPROVED_CLASS, batches: { $in: batchIds }, startAt: when === "upcoming" ? { $gte: cutoff } : { $lt: now } };
  const docs = await LiveClass.find(filter, CLASS_PUBLIC_FIELDS).sort({ startAt: when === "upcoming" ? 1 : -1 }).limit(limit).lean<LeanClass[]>();
  const views = await toClassViews(docs, now);
  // "Upcoming" means not over yet; "past" means over (a class in progress is upcoming).
  return views.filter((v) => (when === "upcoming" ? new Date(v.endAt) > now : new Date(v.endAt) <= now || v.status === "cancelled"));
}

export async function listStudentClasses(studentId: string, when: "upcoming" | "past", now = new Date()): Promise<ClassView[]> {
  return listClassesForBatches(await activeBatchIds(studentId, now), when, now);
}

export async function nextClassForStudent(studentId: string, now = new Date()): Promise<ClassView | null> {
  const upcoming = await listStudentClasses(studentId, "upcoming", now);
  return upcoming.find((c) => c.status !== "cancelled") ?? null;
}
