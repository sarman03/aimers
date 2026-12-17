import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { DevEmail, EmailQueue, Enrolment, Test } from "@/lib/db/models";
import { drainEmailQueue, enqueueEmails } from "@/lib/email/queue";
import * as send from "@/lib/email/send";
import { addQuestions, createTest, publishTest } from "@/lib/exams/builder";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);
afterEach(() => vi.restoreAllMocks());

const mail = (n: number) => ({ kind: "welcome" as const, to: `s${n}@x.com`, subject: `Hello ${n}`, text: "t", html: "<p>t</p>" });

describe("email queue", () => {
  it("sends oldest first and stops at the daily cap", async () => {
    await enqueueEmails([mail(1), mail(2), mail(3)]);
    expect(await drainEmailQueue({ cap: 2 })).toEqual({ sent: 2, failed: 0, capped: true });
    expect((await DevEmail.find().sort({ createdAt: 1 }).lean()).map((e) => e.to)).toEqual(["s1@x.com", "s2@x.com"]);
    // Same India day: still capped.
    expect(await drainEmailQueue({ cap: 2 })).toEqual({ sent: 0, failed: 0, capped: true });
    // Next day the rest goes.
    const tomorrow = new Date(Date.now() + 86_400_000);
    expect(await drainEmailQueue({ cap: 2, now: () => tomorrow })).toEqual({ sent: 1, failed: 0, capped: false });
    expect(await EmailQueue.countDocuments({ status: "sent" })).toBe(3);
  });

  it("skips addresses that are not email addresses", async () => {
    expect(await enqueueEmails([{ ...mail(1), to: "" }, { ...mail(2), to: "nobody" }, mail(3)])).toBe(1);
  });

  it("retries a failed send later, then gives up after 4 tries", async () => {
    const spy = vi.spyOn(send, "sendEmail").mockRejectedValue(new Error("SMTP down"));
    await enqueueEmails([mail(1)]);
    let t = Date.now();
    expect(await drainEmailQueue({ now: () => new Date(t) })).toEqual({ sent: 0, failed: 0, capped: false });
    let job = (await EmailQueue.findOne().lean())!;
    expect(job).toMatchObject({ status: "queued", attempts: 1, lastError: "SMTP down" });
    expect(job.sendAfter.getTime()).toBe(t + 5 * 60_000);
    // Not due yet: nothing is tried.
    await drainEmailQueue({ now: () => new Date(t) });
    expect(spy).toHaveBeenCalledTimes(1);
    for (const wait of [5, 15, 60]) {
      t += wait * 60_000;
      await drainEmailQueue({ now: () => new Date(t) });
    }
    job = (await EmailQueue.findOne().lean())!;
    expect(job).toMatchObject({ status: "failed", attempts: 4 });
    expect(spy).toHaveBeenCalledTimes(4);
  });

  it("never sends the same email twice when two runs overlap", async () => {
    await enqueueEmails([mail(1), mail(2), mail(3), mail(4)]);
    const [a, b] = await Promise.all([drainEmailQueue(), drainEmailQueue()]);
    expect(a.sent + b.sent).toBe(4);
    expect(await DevEmail.countDocuments()).toBe(4);
  });

  it("picks up an email left 'sending' by a crashed run once its lock has passed", async () => {
    await enqueueEmails([mail(1)]);
    await EmailQueue.updateOne({}, { $set: { status: "sending", lockedUntil: new Date(Date.now() - 1000), attempts: 1 } });
    expect((await drainEmailQueue()).sent).toBe(1);
  });
});

describe("new test emails", () => {
  it("queues one email per active student of the test's batches when it is published", async () => {
    const w = await examWorld();
    const id = await createTest(w.details({ title: "Weekly 1" }), w.admin);
    await addQuestions(id, (await Test.findById(id).lean())!.sections[0].key, [await w.q()], w.admin);
    await publishTest(id, w.admin);
    const queued = await EmailQueue.find({ kind: "test_published" }).lean();
    expect(queued.map((q) => q.to)).toEqual(["s@x.com"]);
    expect(queued[0].subject).toBe("New test: Weekly 1");
    expect(queued[0].text).toContain(`/student/tests/${id}`);
  });

  it("sends nothing for free tests or to expired students", async () => {
    const w = await examWorld();
    const free = await createTest(w.details({ isFree: true, batches: [] }), w.admin);
    await addQuestions(free, (await Test.findById(free).lean())!.sections[0].key, [await w.q()], w.admin);
    await publishTest(free, w.admin);
    await Enrolment.updateMany({}, { $set: { validUntil: new Date(Date.now() - 1000) } });
    const paid = await createTest(w.details(), w.admin);
    await addQuestions(paid, (await Test.findById(paid).lean())!.sections[0].key, [await w.q()], w.admin);
    await publishTest(paid, w.admin);
    expect(await EmailQueue.countDocuments()).toBe(0);
  });
});
