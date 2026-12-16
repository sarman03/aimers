import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { Announcement, AuditLog } from "@/lib/db/models";
import { announcementSchema, createAnnouncement, deleteAnnouncement, listAnnouncementsAdmin, updateAnnouncement } from "@/lib/admin/content/announcements";
import { getPublicAnnouncement } from "@/lib/content/announcements";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };
const HOUR = 3600_000;
const ist = (d: Date) => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 16);
const base = (over: Record<string, unknown> = {}) => ({ title: "Admissions open", body: "", linkLabel: "", linkUrl: "", audience: "public", batches: [], publishAt: ist(new Date(Date.now() - HOUR)), expiresAt: "", ...over });

describe("announcement schema", () => {
  it("validates audience, batches, link pairs and dates", () => {
    expect(announcementSchema.safeParse(base({ audience: "batches" })).success).toBe(false);
    expect(announcementSchema.safeParse(base({ linkUrl: "/courses" })).success).toBe(false);
    expect(announcementSchema.safeParse(base({ linkLabel: "See courses", linkUrl: "javascript:x" })).success).toBe(false);
    expect(announcementSchema.safeParse(base({ expiresAt: base().publishAt })).success).toBe(false);
    expect(announcementSchema.parse(base({ linkLabel: "See courses", linkUrl: "/courses", pinned: "on" }))).toMatchObject({ pinned: true, audience: "public" });
  });
});

describe("announcements", () => {
  it("picks the live public announcement, pinned first, and reports states", async () => {
    const now = Date.now();
    await createAnnouncement(announcementSchema.parse(base({ title: "Old live" , publishAt: ist(new Date(now - 5 * HOUR)) })), actor);
    const pinned = await createAnnouncement(announcementSchema.parse(base({ title: "Pinned", pinned: "on", publishAt: ist(new Date(now - 6 * HOUR)), linkLabel: "Apply", linkUrl: "/register" })), actor);
    await createAnnouncement(announcementSchema.parse(base({ title: "Future", publishAt: ist(new Date(now + 5 * HOUR)) })), actor);
    await createAnnouncement(announcementSchema.parse(base({ title: "Expired", publishAt: ist(new Date(now - 9 * HOUR)), expiresAt: ist(new Date(now - 2 * HOUR)) })), actor);
    await createAnnouncement(announcementSchema.parse(base({ title: "Students only", audience: "all_students", pinned: "on" })), actor);

    expect(await getPublicAnnouncement()).toEqual({ id: pinned, title: "Pinned", linkLabel: "Apply", linkUrl: "/register" });
    const states = Object.fromEntries((await listAnnouncementsAdmin()).map((a) => [a.title, a.state]));
    expect(states).toEqual({ "Old live": "live", Pinned: "live", Future: "scheduled", Expired: "expired", "Students only": "live" });

    await updateAnnouncement(pinned, announcementSchema.parse(base({ title: "Pinned", publishAt: ist(new Date(now - 6 * HOUR)) })), actor);
    expect((await getPublicAnnouncement())?.title).toBe("Old live");
    await deleteAnnouncement(pinned, actor);
    expect(await Announcement.countDocuments()).toBe(4);
    expect(await AuditLog.countDocuments({ targetType: "announcement" })).toBe(7);
  });
});
