import mongoose from "mongoose";
import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Announcement, ANNOUNCEMENT_AUDIENCES } from "@/lib/db/models";
import type { Actor } from "../actor";
import { istDateTime, toDateTimeInput } from "../dates";
import { NotFoundError } from "../errors";
import { checkbox, linkField, objectIdList, optionalText, requiredText } from "../form-data";

const dateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choose a date and time");

export const announcementSchema = z
  .object({
    title: requiredText("Title", 120),
    body: optionalText(1000),
    linkLabel: optionalText(40),
    linkUrl: linkField("Link", false),
    audience: z.enum(ANNOUNCEMENT_AUDIENCES, { error: "Choose who sees this" }),
    batches: objectIdList,
    pinned: checkbox,
    publishAt: dateTime,
    expiresAt: z.preprocess((v) => (typeof v === "string" ? v : ""), z.union([z.literal(""), dateTime])),
  })
  .superRefine((v, ctx) => {
    if (v.audience === "batches" && v.batches.length === 0) ctx.addIssue({ code: "custom", path: ["batches"], message: "Choose at least one batch" });
    if (Boolean(v.linkLabel) !== Boolean(v.linkUrl)) {
      ctx.addIssue({ code: "custom", path: [v.linkLabel ? "linkUrl" : "linkLabel"], message: "Fill in both the link text and the link, or neither" });
    }
    if (v.expiresAt && v.expiresAt <= v.publishAt) ctx.addIssue({ code: "custom", path: ["expiresAt"], message: "End time must be after the start time" });
  });
export type AnnouncementInput = z.infer<typeof announcementSchema>;

export type AnnouncementRow = {
  id: string; title: string; body: string; linkLabel: string; linkUrl: string; audience: (typeof ANNOUNCEMENT_AUDIENCES)[number];
  batchIds: string[]; pinned: boolean; publishAt: string; expiresAt: string; state: "scheduled" | "live" | "expired";
};

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `announcement.${action}`, targetType: "announcement", targetId: id, meta });

const toDoc = (input: AnnouncementInput) => ({
  title: input.title,
  body: input.body,
  linkLabel: input.linkLabel,
  linkUrl: input.linkUrl,
  audience: input.audience,
  batches: input.audience === "batches" ? input.batches.map((b) => new mongoose.Types.ObjectId(b)) : [],
  pinned: input.pinned,
  publishAt: istDateTime(input.publishAt),
  expiresAt: input.expiresAt ? istDateTime(input.expiresAt) : null,
});

export async function listAnnouncementsAdmin(now = new Date()): Promise<AnnouncementRow[]> {
  await connectDB();
  const rows = await Announcement.find().sort({ pinned: -1, publishAt: -1 }).lean();
  return rows.map((a) => ({
    id: a._id.toString(),
    title: a.title,
    body: a.body ?? "",
    linkLabel: a.linkLabel ?? "",
    linkUrl: a.linkUrl ?? "",
    audience: a.audience as AnnouncementRow["audience"],
    batchIds: (a.batches ?? []).map(String),
    pinned: a.pinned ?? false,
    publishAt: toDateTimeInput(a.publishAt),
    expiresAt: toDateTimeInput(a.expiresAt),
    state: a.publishAt > now ? "scheduled" : a.expiresAt && a.expiresAt <= now ? "expired" : "live",
  }));
}

export async function getAnnouncementAdmin(id: string): Promise<AnnouncementRow | null> {
  return (await listAnnouncementsAdmin()).find((a) => a.id === id) ?? null;
}

export async function createAnnouncement(input: AnnouncementInput, actor: Actor): Promise<string> {
  await connectDB();
  const doc = await Announcement.create({ ...toDoc(input), createdBy: new mongoose.Types.ObjectId(actor.id) });
  await audit(actor, "created", doc._id.toString(), { title: input.title, audience: input.audience });
  return doc._id.toString();
}

export async function updateAnnouncement(id: string, input: AnnouncementInput, actor: Actor): Promise<void> {
  await connectDB();
  const res = await Announcement.updateOne({ _id: id }, { $set: toDoc(input) });
  if (res.matchedCount === 0) throw new NotFoundError("This announcement");
  await audit(actor, "updated", id, { title: input.title, audience: input.audience });
}

export async function deleteAnnouncement(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const res = await Announcement.deleteOne({ _id: id });
  if (res.deletedCount === 0) throw new NotFoundError("This announcement");
  await audit(actor, "deleted", id);
}
