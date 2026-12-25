import { connectDB } from "@/lib/db/connect";
import { Announcement } from "@/lib/db/models";
import { testBatchIds } from "@/lib/exams/access";

export type DashboardAnnouncement = { id: string; title: string; body: string; linkLabel: string; linkUrl: string; publishAt: string; pinned: boolean };

/** Showing announcements for a student: everyone, all students, their active batches and test series. Pinned first, then newest. */
export async function listStudentAnnouncements(studentId: string, limit = 50, now = new Date()): Promise<DashboardAnnouncement[]> {
  await connectDB();
  const batches = await testBatchIds(studentId, now);
  const rows = await Announcement.find({
    publishAt: { $lte: now },
    $and: [
      { $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] },
      { $or: [{ audience: { $in: ["public", "all_students"] } }, { audience: "batches", batches: { $in: batches } }] },
    ],
  })
    .sort({ pinned: -1, publishAt: -1 })
    .limit(limit)
    .lean();
  return rows.map((a) => ({
    id: a._id.toString(),
    title: a.title,
    body: a.body ?? "",
    linkLabel: a.linkLabel ?? "",
    linkUrl: a.linkUrl ?? "",
    publishAt: a.publishAt.toISOString(),
    pinned: a.pinned ?? false,
  }));
}
