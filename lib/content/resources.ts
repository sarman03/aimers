import { cacheLife, cacheTag } from "next/cache";
import { connectDB } from "@/lib/db/connect";
import { ExamCategory, Faq, FreeResource } from "@/lib/db/models";
import { CACHE_TAGS } from "./cache-tags";
import type { FaqItem, FreeResourceItem, FreeResourceType, FreeVideo } from "./types";
import { youtubeId } from "./videos";

/** Links that open elsewhere: everything but the videos, which listFreeVideos returns. */
export async function listFreeResources(opts: { type?: FreeResourceType } = {}): Promise<FreeResourceItem[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAGS.resources);
  await connectDB();
  const filter = opts.type ? { isPublished: true, type: opts.type } : { isPublished: true, type: { $ne: "video" as const } };
  const rows = await FreeResource.find(filter).sort({ order: 1, createdAt: -1 }).lean();
  return rows.map((r) => ({
    id: r._id.toString(),
    type: r.type as FreeResourceType,
    title: r.title,
    description: r.description ?? "",
    url: r.url,
  }));
}

/** Published videos in their display order; with `examSlug`, only that exam's. */
export async function listFreeVideos(opts: { examSlug?: string } = {}): Promise<FreeVideo[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAGS.resources, CACHE_TAGS.catalog);
  await connectDB();
  const [rows, exams] = await Promise.all([
    FreeResource.find({ isPublished: true, type: "video" }).sort({ order: 1, createdAt: -1 }).lean(),
    ExamCategory.find({ isPublished: true }, { shortName: 1, slug: 1 }).lean(),
  ]);
  const examOf = new Map(exams.map((e) => [e._id.toString(), { name: e.shortName, slug: e.slug }]));
  return rows.flatMap((r) => {
    const id = youtubeId(r.url);
    const exam = (r.exam && examOf.get(r.exam.toString())) || null;
    if (!id || !r.group || (opts.examSlug && exam?.slug !== opts.examSlug)) return [];
    return [{ id: r._id.toString(), title: r.title, description: r.description ?? "", url: r.url, youtubeId: id, group: r.group, duration: r.duration ?? "", exam }];
  });
}

export async function listFaqs(): Promise<FaqItem[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAGS.resources);
  await connectDB();
  const rows = await Faq.find({ isPublished: true }).sort({ order: 1, question: 1 }).lean();
  return rows.map((f) => ({ id: f._id.toString(), question: f.question, answer: f.answer, category: f.category ?? "General" }));
}
