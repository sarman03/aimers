import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Course, Feedback, FEEDBACK_STATUSES, LiveClass } from "@/lib/db/models";
import type { Actor } from "../actor";
import { NotFoundError } from "../errors";
import { optionalText } from "../form-data";
import { usersCollection } from "../students/accounts";

export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];
const PAGE_SIZE = 25;

export const feedbackUpdateSchema = z.object({ status: z.enum(FEEDBACK_STATUSES, { error: "Choose a status" }), adminNote: optionalText(1000) });

export type FeedbackRow = {
  id: string; rating: number; comment: string; status: FeedbackStatus; adminNote: string; createdAt: string;
  student: { id: string; name: string; email: string }; course: string; liveClass: string;
};

export async function listFeedbackAdmin(opts: { status: FeedbackStatus | "all"; page?: number }) {
  await connectDB();
  const filter = opts.status === "all" ? {} : { status: opts.status };
  const page = Math.max(1, Math.floor(opts.page ?? 1) || 1);
  const [docs, total, grouped] = await Promise.all([
    Feedback.find(filter).sort({ createdAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean(),
    Feedback.countDocuments(filter),
    Feedback.aggregate<{ _id: FeedbackStatus; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
  ]);
  const [users, courses, classes] = await Promise.all([
    usersCollection().find({ _id: { $in: docs.map((d) => d.student) } }, { projection: { name: 1, email: 1 } }).toArray(),
    Course.find({ _id: { $in: docs.map((d) => d.course).filter(Boolean) } }, { title: 1 }).lean(),
    LiveClass.find({ _id: { $in: docs.map((d) => d.liveClass).filter(Boolean) } }, { title: 1 }).lean(),
  ]);
  const u = new Map(users.map((x) => [x._id.toString(), x]));
  const c = new Map(courses.map((x) => [x._id.toString(), x.title]));
  const l = new Map(classes.map((x) => [x._id.toString(), x.title]));
  const counts = Object.fromEntries(FEEDBACK_STATUSES.map((s) => [s, grouped.find((g) => g._id === s)?.n ?? 0])) as Record<FeedbackStatus, number>;
  return {
    rows: docs.map((d): FeedbackRow => {
      const user = u.get(d.student.toString());
      return {
        id: d._id.toString(),
        rating: d.rating,
        comment: d.comment ?? "",
        status: (d.status ?? "new") as FeedbackStatus,
        adminNote: d.adminNote ?? "",
        createdAt: (d.createdAt as Date).toISOString(),
        student: { id: d.student.toString(), name: String(user?.name ?? "Deleted user"), email: String(user?.email ?? "") },
        course: d.course ? (c.get(d.course.toString()) ?? "Course removed") : "",
        liveClass: d.liveClass ? (l.get(d.liveClass.toString()) ?? "Class removed") : "",
      };
    }),
    total,
    counts,
    pageSize: PAGE_SIZE,
  };
}

export async function countNewFeedback(): Promise<number> {
  await connectDB();
  return Feedback.countDocuments({ status: "new" });
}

export async function updateFeedback(id: string, input: z.infer<typeof feedbackUpdateSchema>, actor: Actor): Promise<void> {
  await connectDB();
  const before = await Feedback.findByIdAndUpdate(id, { $set: input }, { projection: { status: 1 } }).lean();
  if (!before) throw new NotFoundError("This feedback");
  await writeAudit({ actorId: actor.id, actorRole: actor.role, action: "feedback.updated", targetType: "feedback", targetId: id, meta: { status: { from: before.status, to: input.status } } });
}
