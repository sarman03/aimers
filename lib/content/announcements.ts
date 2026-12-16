import { cacheLife, cacheTag } from "next/cache";
import { connectDB } from "@/lib/db/connect";
import { Announcement } from "@/lib/db/models";
import { CACHE_TAGS } from "./cache-tags";

export type PublicAnnouncement = { id: string; title: string; linkLabel: string; linkUrl: string };

/**
 * The announcement for the public notice bar. Edits refresh it immediately (updateTag). Scheduled start and end
 * times take effect within about a minute on the server ("minutes" revalidates every 60s); a visitor's browser may
 * keep its copy for up to 5 minutes. A stale time under 5 minutes would push the bar out of the App Shell and make
 * every public page block on it.
 */
export async function getPublicAnnouncement(): Promise<PublicAnnouncement | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CACHE_TAGS.announcements);
  await connectDB();
  const now = new Date();
  const a = await Announcement.findOne({
    audience: "public",
    publishAt: { $lte: now },
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
  })
    .sort({ pinned: -1, publishAt: -1 })
    .lean();
  return a ? { id: a._id.toString(), title: a.title, linkLabel: a.linkLabel ?? "", linkUrl: a.linkUrl ?? "" } : null;
}
