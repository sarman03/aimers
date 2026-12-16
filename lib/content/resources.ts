import { cacheLife, cacheTag } from "next/cache";
import { connectDB } from "@/lib/db/connect";
import { Faq, FreeResource } from "@/lib/db/models";
import { CACHE_TAGS } from "./cache-tags";
import type { FaqItem, FreeResourceItem, FreeResourceType } from "./types";

export async function listFreeResources(opts: { type?: FreeResourceType } = {}): Promise<FreeResourceItem[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAGS.resources);
  await connectDB();
  const filter = opts.type ? { isPublished: true, type: opts.type } : { isPublished: true };
  const rows = await FreeResource.find(filter).sort({ order: 1, createdAt: -1 }).lean();
  return rows.map((r) => ({
    id: r._id.toString(),
    type: r.type as FreeResourceType,
    title: r.title,
    description: r.description ?? "",
    url: r.url,
  }));
}

export async function listFaqs(): Promise<FaqItem[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAGS.resources);
  await connectDB();
  const rows = await Faq.find({ isPublished: true }).sort({ order: 1, question: 1 }).lean();
  return rows.map((f) => ({ id: f._id.toString(), question: f.question, answer: f.answer, category: f.category ?? "General" }));
}
