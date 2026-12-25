import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { EmailQueue, Enrolment, JobRun } from "@/lib/db/models";
import { runDailyJobs } from "@/lib/jobs/daily";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const DAY = 86_400_000;

describe("daily jobs", () => {
  it("reminds students whose access ends within 7 days, once per end date", async () => {
    const w = await examWorld();
    const now = new Date();
    // Sia ends in 5 days (due); Om ends in 30 days (not yet).
    await Enrolment.updateOne({ student: w.student.id }, { $set: { validUntil: new Date(now.getTime() + 5 * DAY) } });
    const first = await runDailyJobs(now);
    expect(first.reminders).toBe(1);
    const mail = (await EmailQueue.findOne({ kind: "expiry_reminder" }).lean())!;
    expect(mail).toMatchObject({ to: "s@x.com", subject: "Your course access ends in 5 days: Crash" });

    // Same day again: nothing runs.
    expect(await runDailyJobs(now)).toMatchObject({ reminders: null, expired: null });
    // Next day: already reminded for this end date.
    expect((await runDailyJobs(new Date(now.getTime() + DAY))).reminders).toBe(0);
    // Renewed, and later close to the new end date: reminded again.
    await Enrolment.updateOne({ student: w.student.id }, { $set: { validUntil: new Date(now.getTime() + 40 * DAY) } });
    // (Om's access ended on day 30, so he gets no reminder.)
    expect((await runDailyJobs(new Date(now.getTime() + 35 * DAY))).reminders).toBe(1);
    expect(await EmailQueue.countDocuments({ to: "s@x.com" })).toBe(2);
  });

  it("marks enrolments whose validity has passed as expired", async () => {
    const w = await examWorld();
    const now = new Date();
    await Enrolment.updateOne({ student: w.other.id }, { $set: { validUntil: new Date(now.getTime() - 1000) } });
    const r = await runDailyJobs(now);
    expect(r.expired).toBe(1);
    expect((await Enrolment.findOne({ student: w.other.id }).lean())!.status).toBe("expired");
    expect((await Enrolment.findOne({ student: w.student.id }).lean())!.status).toBe("active");
    expect((await JobRun.findOne().lean())!.done.sort()).toEqual(["expiryReminders", "instalments", "markExpired"]);
  });

  it("runs once even when two ticks overlap", async () => {
    const w = await examWorld();
    const now = new Date();
    await Enrolment.updateMany({}, { $set: { validUntil: new Date(now.getTime() + 3 * DAY) } });
    const [a, b] = await Promise.all([runDailyJobs(now), runDailyJobs(now)]);
    expect((a.reminders ?? 0) + (b.reminders ?? 0)).toBe(2);
    expect(await EmailQueue.countDocuments()).toBe(2);
    void w;
  });
});
