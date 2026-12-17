import type { Types } from "mongoose";
import type { Actor } from "@/lib/admin/actor";
import { connectDB } from "@/lib/db/connect";
import { Attempt, Test } from "@/lib/db/models";
import type { AttemptResult } from "@/lib/exams/evaluate";
import { batchScope } from "@/lib/exams/scope";
import { mean, percentOf } from "./stats";

export type OverviewTest = { id: string; title: string; windowStart: string | null; windowEnd: string | null; open: boolean };
export type RecentTest = { id: string; title: string; attempted: number; averagePercent: number | null };
export type StaffOverview = { upcoming: OverviewTest[]; recent: RecentTest[]; drafts: number; published: number };

/** Tests coming up or open now, the latest tests with results, and draft/published counts, within the actor's batches. */
export async function staffOverview(actor: Actor, now = new Date()): Promise<StaffOverview> {
  await connectDB();
  const scope = await batchScope(actor);
  const inScope = scope ? { $or: [{ batches: { $in: scope } }, { createdBy: actor.id }] } : {};
  const [upcomingDocs, recentDocs, drafts, published] = await Promise.all([
    Test.find({ ...inScope, status: "published", $and: [{ $or: [{ windowEnd: null }, { windowEnd: { $gt: now } }] }] }, { title: 1, windowStart: 1, windowEnd: 1 })
      .sort({ windowStart: 1, publishedAt: -1 }).limit(5).lean(),
    Test.find({ ...inScope, status: { $in: ["published", "closed"] } }, { title: 1 }).sort({ publishedAt: -1 }).limit(5).lean(),
    Test.countDocuments({ ...inScope, status: "draft", ...(actor.role === "teacher" ? { createdBy: actor.id } : {}) }),
    Test.countDocuments({ ...inScope, status: "published" }),
  ]);
  const attempts = await Attempt.find({ test: { $in: recentDocs.map((t) => t._id) }, result: { $ne: null } }, { test: 1, student: 1, attemptNo: 1, "result.score": 1, "result.maxScore": 1 })
    .sort({ attemptNo: 1 }).lean<{ test: Types.ObjectId; student: Types.ObjectId; result: Pick<AttemptResult, "score" | "maxScore"> }[]>();
  const first = new Map<string, number[]>();
  const seen = new Set<string>();
  for (const a of attempts) {
    const k = `${a.test}:${a.student}`;
    if (seen.has(k)) continue;
    seen.add(k);
    first.set(a.test.toString(), [...(first.get(a.test.toString()) ?? []), percentOf(a.result.score, a.result.maxScore)]);
  }
  return {
    upcoming: upcomingDocs.map((t) => ({
      id: t._id.toString(), title: t.title, windowStart: t.windowStart?.toISOString() ?? null, windowEnd: t.windowEnd?.toISOString() ?? null,
      open: !t.windowStart || t.windowStart <= now,
    })),
    recent: recentDocs.map((t) => {
      const p = first.get(t._id.toString()) ?? [];
      return { id: t._id.toString(), title: t.title, attempted: p.length, averagePercent: mean(p) };
    }),
    drafts,
    published,
  };
}
