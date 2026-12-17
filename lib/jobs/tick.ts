import { queueClassReminders } from "@/lib/classes/reminders";
import { backupStep, type BackupStepResult } from "@/lib/backups/backup";
import { connectDB } from "@/lib/db/connect";
import { drainEmailQueue, type DrainResult } from "@/lib/email/queue";
import { sweepExpiredAttempts } from "@/lib/exams/attempts";
import { runDailyJobs, type DailyResult } from "./daily";

export type TickResult = {
  finalised: number | null;
  classReminders: number | null;
  daily: DailyResult | null;
  backup: BackupStepResult | null;
  emails: DrainResult | null;
  errors: string[];
};

/** Runs one step; a failure is logged and recorded so the remaining steps still run. */
async function step<T>(name: string, errors: string[], fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch (err) {
    errors.push(name);
    console.error(`[scheduler] ${name} failed`, err);
    return null;
  }
}

/**
 * One scheduler run (every 5 minutes): finish exam attempts whose time ran out, queue reminders for classes starting
 * within the hour, run the daily jobs if today's haven't
 * run, save one piece of tonight's backup, then send queued email with the time that's left. Sized to stay well
 * inside a 10-second function limit.
 */
export async function runTick(now = new Date()): Promise<TickResult> {
  await connectDB();
  const errors: string[] = [];
  const finalised = await step("exam-sweep", errors, async () => {
    let total = 0;
    // Up to 5 batches of 200 per run.
    for (let i = 0; i < 5; i++) {
      const n = await sweepExpiredAttempts();
      total += n;
      if (n < 200) break;
    }
    return total;
  });
  const classReminders = await step("class-reminders", errors, () => queueClassReminders(now));
  const daily = await step("daily", errors, () => runDailyJobs(now));
  // If the daily jobs failed, the backup waits for the next tick.
  const backup = daily ? await step("backup", errors, () => backupStep(now)) : null;
  const emails = await step("email", errors, () => drainEmailQueue({ budgetMs: 5000 }));
  return { finalised, classReminders, daily, backup, emails, errors };
}
