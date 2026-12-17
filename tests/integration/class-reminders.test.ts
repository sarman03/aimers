import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { cancelClass, rescheduleClass } from "@/lib/admin/classes/classes";
import { toDateTimeInput } from "@/lib/admin/dates";
import { queueClassReminders } from "@/lib/classes/reminders";
import { DevEmail, EmailQueue, Enrolment, LiveClass } from "@/lib/db/models";
import { drainEmailQueue } from "@/lib/email/queue";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const MIN = 60_000;
const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };

async function world(startInMin: number, over: Record<string, unknown> = {}) {
  const w = await examWorld();
  const cls = await LiveClass.create({
    title: "Cell structure", batches: [w.a._id], subject: w.bio._id, startAt: new Date(Date.now() + startInMin * MIN), durationMin: 60,
    meetingUrl: "https://meet.google.com/abc-defg-hij", ...over,
  });
  return { ...w, cls, id: cls._id.toString() };
}

describe("class reminders", () => {
  it("emails the class's active students once, within the hour before it starts", async () => {
    const w = await world(45);
    expect(await queueClassReminders()).toBe(1); // Sia is in Morning; Om is in Evening
    const mail = (await EmailQueue.findOne({ kind: "class_reminder" }).lean())!;
    expect(mail).toMatchObject({ to: "s@x.com", ref: `class:${w.id}` });
    expect(mail.subject).toMatch(/^Live class at .+: Cell structure$/);
    expect(mail.text).toContain("Cell structure (Biology)");
    expect(mail.text).toContain("/student/classes");
    expect(mail.text).not.toContain("meet.google.com"); // joining goes through the site's access check
    expect(mail.expiresAt!.getTime()).toBe(w.cls.startAt.getTime() + 60 * MIN);
    // Later ticks: already reminded.
    expect(await queueClassReminders()).toBe(0);
    expect(await queueClassReminders(new Date(Date.now() + 30 * MIN))).toBe(0);
  });

  it("waits until the hour before, and skips cancelled, started and inaccessible classes", async () => {
    const w = await world(3 * 60);
    expect(await queueClassReminders()).toBe(0);
    expect(await queueClassReminders(new Date(Date.now() + 2 * 60 * MIN + 5 * MIN))).toBe(1);

    await LiveClass.create([
      { title: "Gone", batches: [w.a._id], subject: w.bio._id, startAt: new Date(Date.now() + 30 * MIN), meetingUrl: "https://x.y/z", status: "cancelled" },
      { title: "Started", batches: [w.a._id], subject: w.bio._id, startAt: new Date(Date.now() - 5 * MIN), meetingUrl: "https://x.y/z" },
    ]);
    // Sia's access has ended: nobody to remind about a Morning class.
    await Enrolment.updateOne({ student: w.student.id }, { $set: { validUntil: new Date(Date.now() - MIN) } });
    await LiveClass.create({ title: "Later", batches: [w.a._id], subject: w.bio._id, startAt: new Date(Date.now() + 20 * MIN), meetingUrl: "https://x.y/z" });
    expect(await queueClassReminders()).toBe(0);
  });

  it("never reminds twice when two scheduler runs overlap", async () => {
    await world(30);
    const [a, b] = await Promise.all([queueClassReminders(), queueClassReminders()]);
    expect(a + b).toBe(1);
    expect(await EmailQueue.countDocuments({ kind: "class_reminder" })).toBe(1);
  });

  it("withdraws an unsent reminder when the class is cancelled", async () => {
    const w = await world(30);
    await queueClassReminders();
    await cancelClass(w.id, { reason: "Teacher unwell" }, actor);
    await drainEmailQueue();
    expect(await DevEmail.countDocuments({ subject: /^Live class at/ })).toBe(0);
    expect(await DevEmail.countDocuments({ subject: "Class cancelled: Cell structure" })).toBe(1);
    expect((await EmailQueue.findOne({ kind: "class_reminder" }).lean())).toMatchObject({ status: "failed", lastError: expect.stringMatching(/^Withdrawn/) });
  });

  it("reminds again for the new time after a reschedule", async () => {
    const w = await world(30);
    await queueClassReminders();
    await rescheduleClass(w.id, { startAt: toDateTimeInput(new Date(Date.now() + 50 * MIN)), durationMin: 60, reason: "" }, actor);
    expect(await EmailQueue.countDocuments({ kind: "class_reminder", status: "queued" })).toBe(0);
    expect(await queueClassReminders()).toBe(1);
    expect(await EmailQueue.countDocuments({ kind: "class_reminder", status: "queued" })).toBe(1);
  });

  it("does not send a reminder once the class is over", async () => {
    const w = await world(30);
    await queueClassReminders();
    const later = new Date(w.cls.startAt.getTime() + 61 * MIN);
    expect(await drainEmailQueue({ now: () => later })).toEqual({ sent: 0, failed: 0, capped: false });
    expect(await DevEmail.countDocuments()).toBe(0);
    expect((await EmailQueue.findOne({ kind: "class_reminder" }).lean())).toMatchObject({ status: "failed", lastError: "Expired before it could be sent" });
  });
});
