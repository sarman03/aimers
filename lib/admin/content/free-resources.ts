import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { ExamCategory, FREE_RESOURCE_TYPES, FreeResource } from "@/lib/db/models";
import type { FreeResourceType } from "@/lib/content/types";
import { VIDEO_GROUP_VALUES, youtubeId } from "@/lib/content/videos";
import type { Actor } from "../actor";
import { NotFoundError } from "../errors";
import { checkbox, intField, linkField, objectId, optionalText, requiredText } from "../form-data";

const emptyToNull = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

export const freeResourceSchema = z.object({
  type: z.enum(FREE_RESOURCE_TYPES, { error: "Choose a type" }),
  title: requiredText("Title", 160),
  description: optionalText(500),
  url: linkField("Link", true),
  order: intField("Order", 0, 9999, 0),
  isPublished: checkbox,
  group: z.preprocess(emptyToNull, z.enum(VIDEO_GROUP_VALUES, { error: "Choose a group" }).nullable()),
  exam: z.preprocess(emptyToNull, objectId.nullable()),
  duration: z.preprocess((v) => emptyToNull(v) ?? "", z.union([z.literal(""), z.string().regex(/^(\d{1,2}:)?\d{1,2}:\d{2}$/, "Write it as minutes:seconds, for example 13:15")])),
}).superRefine((v, ctx) => {
  if (v.type !== "video") return;
  if (!youtubeId(v.url)) ctx.addIssue({ code: "custom", path: ["url"], message: "Paste the link of one YouTube video, for example https://youtu.be/…" });
  if (!v.group) ctx.addIssue({ code: "custom", path: ["group"], message: "Choose a group" });
});
export type FreeResourceInput = z.infer<typeof freeResourceSchema>;
export type FreeResourceRow = FreeResourceInput & { id: string; type: FreeResourceType };

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `free_resource.${action}`, targetType: "free_resource", targetId: id, meta });

export async function listFreeResourcesAdmin(): Promise<FreeResourceRow[]> {
  await connectDB();
  const rows = await FreeResource.find().sort({ type: 1, order: 1, createdAt: -1 }).lean();
  return rows.map((r) => ({ id: r._id.toString(), type: r.type as FreeResourceType, title: r.title, description: r.description ?? "", url: r.url, order: r.order ?? 0, isPublished: r.isPublished ?? true, group: r.group ?? null, exam: r.exam?.toString() ?? null, duration: r.duration ?? "" }));
}

export async function examOptions(): Promise<{ value: string; label: string }[]> {
  await connectDB();
  const rows = await ExamCategory.find({}, { name: 1 }).sort({ order: 1, name: 1 }).lean();
  return rows.map((e) => ({ value: e._id.toString(), label: e.name }));
}

export async function getFreeResourceAdmin(id: string): Promise<FreeResourceRow | null> {
  return (await listFreeResourcesAdmin()).find((r) => r.id === id) ?? null;
}

export async function createFreeResource(input: FreeResourceInput, actor: Actor): Promise<string> {
  await connectDB();
  const doc = await FreeResource.create(input);
  await audit(actor, "created", doc._id.toString(), { title: input.title });
  return doc._id.toString();
}

export async function updateFreeResource(id: string, input: FreeResourceInput, actor: Actor): Promise<void> {
  await connectDB();
  const res = await FreeResource.updateOne({ _id: id }, { $set: input });
  if (res.matchedCount === 0) throw new NotFoundError("This resource");
  await audit(actor, "updated", id, { title: input.title });
}

export async function deleteFreeResource(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const res = await FreeResource.deleteOne({ _id: id });
  if (res.deletedCount === 0) throw new NotFoundError("This resource");
  await audit(actor, "deleted", id);
}
