import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { BACKUP_COLLECTIONS, backupKey, backupStep, parseBackup } from "@/lib/backups/backup";
import { RestoreRefused, restoreCollection } from "@/lib/backups/restore";
import { backupStore } from "@/lib/backups/store";
import { indiaDay } from "@/lib/jobs/day";

let dir = "";
beforeAll(async () => {
  await startTestDB();
  dir = await mkdtemp(path.join(tmpdir(), "aimers-backup-"));
  process.env.LOCAL_STORAGE_DIR = dir;
});
afterAll(async () => {
  await stopTestDB();
  await rm(dir, { recursive: true, force: true });
});
beforeEach(clearTestDB);

const DAY = 86_400_000;

describe("nightly backup", () => {
  it("saves one collection per call, then prunes old days, then is done for the day", async () => {
    await examWorld();
    const store = backupStore()!;
    expect(store.name).toBe("local");
    const now = new Date();
    const day = indiaDay(now);
    // A backup from 40 days ago, which should be pruned, and one from 10 days ago, which stays.
    const old = indiaDay(new Date(now.getTime() - 40 * DAY));
    const recent = indiaDay(new Date(now.getTime() - 10 * DAY));
    await store.put(backupKey(old, "users"), new Uint8Array([1]));
    await store.put(backupKey(recent, "users"), new Uint8Array([1]));

    const results = [];
    for (let i = 0; i < BACKUP_COLLECTIONS.length; i++) results.push(await backupStep(now, store));
    expect(results.map((r) => ("collection" in r ? r.collection : r))).toEqual([...BACKUP_COLLECTIONS]);
    expect(results[0]).toEqual({ collection: "users", count: 5 });
    expect(await backupStep(now, store)).toEqual({ pruned: 1 });
    expect(await backupStep(now, store)).toEqual({ done: true });
    const keys = await store.list("backups/");
    expect(keys.filter((k) => k.startsWith(`backups/${day}/`))).toHaveLength(BACKUP_COLLECTIONS.length);
    expect(keys.some((k) => k.includes(old))).toBe(false);
    expect(keys.some((k) => k.includes(recent))).toBe(true);
  });

  it("skips when there is no store (production without R2)", async () => {
    expect(await backupStep(new Date(), null)).toEqual({ skipped: "R2 is not configured" });
  });

  it("restores a backup into an empty database with identical documents", async () => {
    await examWorld();
    const store = backupStore()!;
    const now = new Date();
    await backupStep(now, store); // users
    const body = (await store.get(backupKey(indiaDay(now), "users")))!;
    const docs = parseBackup(body);
    const original = await mongoose.connection.db!.collection("users").find().sort({ _id: 1 }).toArray();
    expect(docs).toHaveLength(original.length);

    const target = mongoose.connection.getClient().db("aimers-restore-test");
    expect(await restoreCollection(target, "users", docs)).toBe(original.length);
    const restored = await target.collection("users").find().sort({ _id: 1 }).toArray();
    expect(restored).toEqual(original);
    expect(restored[0]._id).toBeInstanceOf(mongoose.Types.ObjectId);

    await expect(restoreCollection(target, "users", docs)).rejects.toBeInstanceOf(RestoreRefused);
    expect(await restoreCollection(target, "users", docs.slice(0, 2), { replace: true })).toBe(2);
    expect(await target.collection("users").countDocuments()).toBe(2);
    await target.dropDatabase();
  });
});
