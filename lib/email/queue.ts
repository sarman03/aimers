import { connectDB } from "@/lib/db/connect";
import { EmailQueue, type EmailKind } from "@/lib/db/models";
import { startOfIndiaDay } from "@/lib/jobs/day";
import { sendEmail, type OutgoingEmail } from "./send";

const MIN = 60_000;
/** Waits before the 2nd, 3rd and 4th try. After the 4th failure the email is marked failed. */
const RETRY_WAITS = [5 * MIN, 15 * MIN, 60 * MIN];
const LOCK_MS = 2 * MIN;

export function emailDailyCap(): number {
  const n = Number(process.env.EMAIL_DAILY_CAP);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 300;
}

export type QueuedEmail = OutgoingEmail & {
  kind: EmailKind;
  /** Not sent after this time; marked failed instead (a reminder for a class that is over is no use). */
  expiresAt?: Date;
  /** What the email is about, e.g. "class:<id>", so queued copies can be withdrawn with withdrawEmails(). */
  ref?: string;
};

/** Adds bulk emails to the queue. They go out on the next scheduler tick, oldest first, within the daily cap. */
export async function enqueueEmails(items: QueuedEmail[]): Promise<number> {
  const valid = items.filter((i) => i.to && i.to.includes("@"));
  if (!valid.length) return 0;
  await connectDB();
  await EmailQueue.insertMany(
    valid.map((i) => ({ to: i.to, subject: i.subject, text: i.text, html: i.html, kind: i.kind, expiresAt: i.expiresAt ?? null, ref: i.ref ?? null })),
    { ordered: false },
  );
  return valid.length;
}

/** Stops queued emails about `ref` from going out (they are marked failed with the reason). Returns how many. */
export async function withdrawEmails(ref: string, reason: string): Promise<number> {
  await connectDB();
  const r = await EmailQueue.updateMany({ ref, status: "queued" }, { $set: { status: "failed", lastError: reason } });
  return r.modifiedCount;
}

const notExpired = (now: Date) => ({ $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] });

export type DrainResult = { sent: number; failed: number; capped: boolean };

/**
 * Sends queued email one at a time until the queue is empty, the time budget is used or today's cap (India time) is
 * reached. Each email is claimed first (queued -> sending with a short lock), so overlapping ticks never send the same
 * email twice; a claim left behind by a crashed run is picked up again once its lock expires.
 */
export async function drainEmailQueue(opts: { budgetMs?: number; cap?: number; now?: () => Date } = {}): Promise<DrainResult> {
  await connectDB();
  const clock = opts.now ?? (() => new Date());
  const budgetMs = opts.budgetMs ?? 6000;
  const cap = opts.cap ?? emailDailyCap();
  const started = Date.now();
  let sent = 0;
  let failed = 0;
  // Emails whose moment has passed are not sent (and don't count against the cap).
  await EmailQueue.updateMany(
    { expiresAt: { $ne: null, $lte: clock() }, $or: [{ status: "queued" }, { status: "sending", lockedUntil: { $lte: clock() } }] },
    { $set: { status: "failed", lastError: "Expired before it could be sent" } },
  );
  let sentToday = await EmailQueue.countDocuments({ sentAt: { $gte: startOfIndiaDay(clock()) } });
  while (Date.now() - started < budgetMs) {
    if (sentToday >= cap) return { sent, failed, capped: true };
    const now = clock();
    const job = await EmailQueue.findOneAndUpdate(
      {
        $or: [
          { status: "queued", sendAfter: { $lte: now } },
          { status: "sending", lockedUntil: { $lte: now } },
        ],
        $and: [notExpired(now)],
      },
      { $set: { status: "sending", lockedUntil: new Date(now.getTime() + LOCK_MS) }, $inc: { attempts: 1 } },
      { sort: { sendAfter: 1, createdAt: 1 }, returnDocument: "after" },
    ).lean();
    if (!job) break;
    try {
      await sendEmail({ to: job.to, subject: job.subject, text: job.text, html: job.html });
      await EmailQueue.updateOne({ _id: job._id }, { $set: { status: "sent", sentAt: clock(), lockedUntil: null, lastError: null } });
      sent++;
      sentToday++;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const wait = RETRY_WAITS[job.attempts - 1];
      await EmailQueue.updateOne(
        { _id: job._id },
        wait === undefined
          ? { $set: { status: "failed", lockedUntil: null, lastError: message } }
          : { $set: { status: "queued", sendAfter: new Date(now.getTime() + wait), lockedUntil: null, lastError: message } },
      );
      if (wait === undefined) {
        failed++;
        console.error(`[email-queue] gave up on ${job.kind} email ${job._id} after ${job.attempts} tries: ${message}`);
      }
    }
  }
  return { sent, failed, capped: false };
}
