import { cacheLife, cacheTag } from "next/cache";
import { connectDB } from "@/lib/db/connect";
import { Announcement } from "@/lib/db/models";
import { CACHE_TAGS } from "./cache-tags";

export type PublicAnnouncement = { id: string; title: string; linkLabel: string; linkUrl: string };

/**
 * The announcement for the public notice bar. Edits refresh it immediately (updateTag); scheduled start and end
 * times take effect within about a minute, because the cached result is refreshed every 60 seconds.
 */
export async function getPublicAnnouncement(): Promise<PublicAnnouncement | null> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 60, expire: 3600 });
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
