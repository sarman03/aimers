import mongoose, { type Types } from "mongoose";
import { toSchedule, type SeriesSchedule } from "@/lib/admin/catalog/series-schedule";
import type { Actor } from "@/lib/admin/actor";
import { addedById, topicAdders } from "@/lib/admin/catalog/chapters";
import { parseTopics, syllabusField } from "@/lib/admin/catalog/syllabus";
import { AdminRuleError, FieldError, NotFoundError } from "@/lib/admin/errors";
import { writeAudit } from "@/lib/audit/write-audit";
import { NOT_SERIES } from "@/lib/admin/catalog/series-batches";
import { connectDB } from "@/lib/db/connect";
import { Batch, Chapter, Course, Enrolment, ExamCategory, Subject, TeacherAssignment, Topic } from "@/lib/db/models";

const oid = (id: string | Types.ObjectId) => new mongoose.Types.ObjectId(id.toString());

export type SubjectSummary = { id: string; name: string; chapters: number; topics: number };
export type TeacherCourse = {
  id: string; title: string; slug: string;
  /** The course's subjects that this teacher teaches in it, each with its topics on the course page. */
  syllabus: { subjectId: string; name: string; items: string[] }[];
  /** Shown on the website: the course and its exam are both published. */
  isPublic: boolean;
  schedule: SeriesSchedule;
  batches: { id: string; name: string; startDate: Date; endDate: Date | null; students: number; subjects: SubjectSummary[] }[];
};

/** The course's own subjects that these assignments cover in its batches. */
function taughtInCourse(rows: { batch: Types.ObjectId; subjects: Types.ObjectId[] }[], batches: { _id: Types.ObjectId }[], courseSubjects: Types.ObjectId[]): Set<string> {
  const inCourse = new Set(batches.map((b) => b._id.toString()));
  const taught = new Set(rows.filter((r) => inCourse.has(r.batch.toString())).flatMap((r) => r.subjects.map(String)));
  return new Set(courseSubjects.map(String).filter((id) => taught.has(id)));
}

/** Everything a teacher teaches: each course with their batches in it, and the subjects they teach in each batch. */
export async function teacherCourses(userId: string, now = new Date()): Promise<{ courses: TeacherCourse[]; subjects: SubjectSummary[] }> {
  await connectDB();
  const rows = await TeacherAssignment.find({ teacher: userId }).lean();
  const subjectIds = [...new Set(rows.flatMap((r) => r.subjects.map(String)))].map(oid);
  const [batches, subjects, chapters, counts] = await Promise.all([
    Batch.find({ _id: { $in: rows.map((r) => r.batch) } }).lean(),
    Subject.find({ _id: { $in: subjectIds } }, { name: 1 }).sort({ name: 1 }).lean(),
    Chapter.find({ subject: { $in: subjectIds } }, { subject: 1 }).lean(),
    Enrolment.aggregate<{ _id: Types.ObjectId; n: number }>([
      { $match: { batch: { $in: rows.map((r) => r.batch) }, status: "active", validUntil: { $gt: now } } },
      { $group: { _id: "$batch", n: { $sum: 1 } } },
    ]),
  ]);
  const topicCounts = await Topic.aggregate<{ _id: Types.ObjectId; n: number }>([
    { $match: { chapter: { $in: chapters.map((c) => c._id) } } },
    { $group: { _id: "$chapter", n: { $sum: 1 } } },
  ]);
  const topicsByChapter = new Map(topicCounts.map((t) => [t._id.toString(), t.n]));
  const summary = new Map<string, SubjectSummary>(
    subjects.map((s) => {
      const own = chapters.filter((c) => c.subject.toString() === s._id.toString());
      return [s._id.toString(), { id: s._id.toString(), name: s.name, chapters: own.length, topics: own.reduce((n, c) => n + (topicsByChapter.get(c._id.toString()) ?? 0), 0) }];
    }),
  );
  const students = new Map(counts.map((c) => [c._id.toString(), c.n]));
  const courses = await Course.find({ _id: { $in: batches.map((b) => b.course) }, ...NOT_SERIES }, { title: 1, slug: 1, syllabus: 1, subjects: 1, isPublished: 1, examCategory: 1, schedule: 1 }).sort({ title: 1 }).lean();
  const publicExams = new Set((await ExamCategory.find({ _id: { $in: courses.map((c) => c.examCategory) }, isPublished: true }, { _id: 1 }).lean()).map((e) => e._id.toString()));
  return {
    subjects: [...summary.values()],
    courses: courses.map((c) => ({
      id: c._id.toString(),
      title: c.title,
      slug: c.slug,
      schedule: toSchedule(c.schedule),
      isPublic: c.isPublished !== false && publicExams.has(c.examCategory.toString()),
      syllabus: subjects
        .filter((s) => taughtInCourse(rows, batches.filter((b) => b.course.toString() === c._id.toString()), c.subjects).has(s._id.toString()))
        .map((s) => ({ subjectId: s._id.toString(), name: s.name, items: [...(c.syllabus?.find((x) => String(x.subject) === s._id.toString())?.items ?? [])] })),
      batches: batches
        .filter((b) => b.course.toString() === c._id.toString())
        .sort((a, b) => a.startDate.getTime() - b.startDate.getTime())
        .map((b) => ({
          id: b._id.toString(),
          name: b.name,
          startDate: b.startDate,
          endDate: b.endDate ?? null,
          students: students.get(b._id.toString()) ?? 0,
          subjects: (rows.find((r) => r.batch.toString() === b._id.toString())?.subjects ?? []).map((s) => summary.get(s.toString())).filter((s): s is SubjectSummary => !!s),
        })),
    })),
  };
}

/** True when the teacher teaches this subject in at least one batch. Admins may edit any. */
export async function teachesSubject(actor: Actor, subjectId: string | Types.ObjectId): Promise<boolean> {
  if (actor.role === "admin") return true;
  if (actor.role !== "teacher" || !mongoose.isValidObjectId(subjectId)) return false;
  await connectDB();
  return !!(await TeacherAssignment.exists({ teacher: actor.id, subjects: oid(subjectId) }));
}

/** The subject a chapter or topic edit belongs to, so it can be checked against the teacher's subjects. */
export async function outlineSubject(kind: "chapter" | "topic", ref: { id?: string; parentId?: string }): Promise<string | null> {
  await connectDB();
  const valid = (v?: string) => (v && mongoose.isValidObjectId(v) ? v : null);
  if (kind === "chapter") {
    if (valid(ref.id)) return (await Chapter.findById(ref.id, { subject: 1 }).lean())?.subject.toString() ?? null;
    return valid(ref.parentId);
  }
  const chapterId = valid(ref.id) ? (await Topic.findById(ref.id, { chapter: 1 }).lean())?.chapter.toString() : valid(ref.parentId);
  if (!chapterId) return null;
  return (await Chapter.findById(chapterId, { subject: 1 }).lean())?.subject.toString() ?? null;
}

/** The course's subjects whose syllabus this person may write: a teacher's own subjects there, or all for an admin. */
export async function syllabusSubjects(actor: Actor, courseId: string): Promise<Set<string>> {
  if (!mongoose.isValidObjectId(courseId)) return new Set();
  await connectDB();
  const course = await Course.findById(courseId, { subjects: 1 }).lean();
  if (!course) return new Set();
  if (actor.role === "admin") return new Set(course.subjects.map(String));
  if (actor.role !== "teacher") return new Set();
  const batches = await Batch.find({ course: courseId }, { _id: 1 }).lean();
  const rows = await TeacherAssignment.find({ teacher: actor.id, batch: { $in: batches.map((b) => b._id) } }).lean();
  return taughtInCourse(rows, batches, course.subjects);
}

/** Saves the topics of the given subjects (subject id → text). The course's other subjects are left as they are. */
export async function saveCourseSyllabus(actor: Actor, courseId: string, texts: Record<string, string>): Promise<void> {
  const allowed = await syllabusSubjects(actor, courseId);
  if (allowed.size === 0) throw new NotFoundError("This course");
  const ids = Object.keys(texts);
  if (ids.length === 0 || ids.some((id) => !allowed.has(id))) {
    throw new AdminRuleError("You can only change the syllabus of subjects you teach in this course. Reload the page and try again.");
  }
  const sections = ids.map((id) => {
    const { items, error } = parseTopics(texts[id]);
    if (error) throw new FieldError(syllabusField(id), error);
    return { subject: oid(id), items };
  });
  // One update, so two teachers saving different subjects at the same moment both keep their work.
  const res = await Course.updateOne(
    { _id: oid(courseId) },
    [{
      $set: {
        syllabus: {
          $concatArrays: [
            { $filter: { input: { $ifNull: ["$syllabus", []] }, cond: { $not: [{ $in: ["$$this.subject", sections.map((s) => s.subject)] }] } } },
            { $literal: sections.filter((s) => s.items.length > 0) },
          ],
        },
      },
    }],
    { updatePipeline: true },
  );
  if (res.matchedCount === 0) throw new NotFoundError("This course");
  await writeAudit({ actorId: actor.id, actorRole: actor.role, action: "course.syllabus_updated", targetType: "course", targetId: courseId, meta: { subjects: ids } });
}

/** The other teachers of a subject (in any batch), by name: they share its chapters and topics. */
export async function coTeachers(actor: Actor, subjectId: string): Promise<string[]> {
  if (!mongoose.isValidObjectId(subjectId)) return [];
  await connectDB();
  const ids = (await TeacherAssignment.distinct("teacher", { subjects: oid(subjectId) })).map(String).filter((id) => id !== actor.id);
  if (ids.length === 0) return [];
  const users = await mongoose.connection.db!
    .collection("users")
    .find({ _id: { $in: ids.map(oid) }, status: { $ne: "suspended" } }, { projection: { name: 1 } })
    .toArray();
  return users.map((u) => String(u.name ?? "")).filter(Boolean).sort();
}

/**
 * Shared subjects: a teacher deletes only what they added, so nobody loses another teacher's work. A chapter goes
 * only if its topics are theirs too. Returns why not, or null when they may.
 */
export async function whyTeacherCannotDelete(actor: Actor, kind: "chapter" | "topic", id: string): Promise<string | null> {
  if (actor.role === "admin") return null;
  if ((await addedById(kind, id)) !== actor.id) return `You can delete only ${kind}s you added. Ask the admin to remove this one.`;
  if (kind === "chapter" && (await topicAdders(id)).some((by) => by !== actor.id)) return "Someone else added topics to this chapter, so only the admin can delete it.";
  return null;
}
