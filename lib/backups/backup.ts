import { gunzipSync, gzipSync, strFromU8, strToU8 } from "fflate";
import mongoose from "mongoose";
import { JobRun } from "@/lib/db/models";
import { onceFor } from "@/lib/jobs/daily";
import { daysBefore, indiaDay } from "@/lib/jobs/day";
import { backupStore, type BackupStore } from "./store";

/** The collections that matter most if the database is lost (spec §9.4). */
export const BACKUP_COLLECTIONS = ["users", "enrolments", "payments", "instalmentplans", "attempts", "questions", "tests"] as const;
export const KEEP_DAYS = 30;

export const backupKey = (day: string, collection: string) => `backups/${day}/${collection}.json.gz`;

/** One collection as gzipped Extended JSON, one document per line (ObjectIds and dates survive the round trip). */
export async function exportCollection(name: string): Promise<{ body: Uint8Array; count: number }> {
  const { EJSON } = mongoose.mongo.BSON;
  const lines: string[] = [];
  for await (const doc of mongoose.connection.db!.collection(name).find({})) lines.push(EJSON.stringify(doc, { relaxed: false }));
  return { body: gzipSync(strToU8(lines.join("\n")), { level: 6 }), count: lines.length };
}

export function parseBackup(body: Uint8Array): Record<string, unknown>[] {
  const { EJSON } = mongoose.mongo.BSON;
  const text = strFromU8(gunzipSync(body));
  return text ? text.split("\n").map((l) => EJSON.parse(l, { relaxed: false }) as Record<string, unknown>) : [];
}

/** Deletes day folders older than KEEP_DAYS. Returns how many files were removed. */
export async function pruneBackups(store: BackupStore, today: string): Promise<number> {
  const oldest = daysBefore(today, KEEP_DAYS);
  const stale = (await store.list("backups/")).filter((k) => (k.split("/")[1] ?? "") < oldest);
  for (const k of stale) await store.remove(k);
  return stale.length;
}

export type BackupStepResult = { collection: string; count: number } | { pruned: number } | { done: true } | { skipped: string };

/**
 * One piece of tonight's backup per call, so each scheduler tick stays short: the next collection not yet saved
 * today, then the clean-up of old days. Waits until the day's other daily jobs have run.
 */
export async function backupStep(now: Date, store: BackupStore | null = backupStore()): Promise<BackupStepResult> {
  if (!store) return { skipped: "R2 is not configured" };
  const day = indiaDay(now);
  const key = `backup:${day}`;
  for (const name of BACKUP_COLLECTIONS) {
    const r = await onceFor(key, name, now, async () => {
      const { body, count } = await exportCollection(name);
      await store.put(backupKey(day, name), body);
      console.info(`[backup] ${day} ${name}: ${count} documents, ${body.byteLength} bytes`);
      return { collection: name, count };
    });
    if (r) return r;
    // null: already done, or another tick holds the lock. Only move on if it is done.
    if (!(await isDone(key, name))) return { skipped: "busy" };
  }
  const pruned = await onceFor(key, "prune", now, () => pruneBackups(store, day));
  return pruned === null ? { done: true } : { pruned };
}

async function isDone(key: string, step: string): Promise<boolean> {
  return !!(await JobRun.exists({ key, done: step }));
}
