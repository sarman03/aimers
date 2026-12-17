/**
 * Restores a nightly backup (lib/backups/backup.ts) into the database at RESTORE_MONGODB_URI.
 *
 *   npm run restore -- --day 2026-12-17                    # show what the backup holds (no writes)
 *   npm run restore -- --day 2026-12-17 --yes              # restore every collection into an empty database
 *   npm run restore -- --day 2026-12-17 --collection users --yes [--replace]
 *   npm run restore -- --file ./users.json.gz --collection users --yes
 *
 * The target is never MONGODB_URI, so a restore can't overwrite the live database by accident: restore into a new
 * database, check it, then point the site at it (or copy collections across).
 */
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import mongoose from "mongoose";
import { BACKUP_COLLECTIONS, backupKey, parseBackup } from "@/lib/backups/backup";
import { restoreCollection } from "@/lib/backups/restore";
import { backupStore } from "@/lib/backups/store";

async function main() {
  const { values } = parseArgs({
    options: {
      day: { type: "string" }, collection: { type: "string" }, file: { type: "string" },
      yes: { type: "boolean", default: false }, replace: { type: "boolean", default: false },
    },
  });
  if (!values.day && !values.file) throw new Error("Give --day YYYY-MM-DD (from the backup store) or --file <path> with --collection.");
  if (values.file && !values.collection) throw new Error("--file needs --collection.");
  const names = values.collection ? [values.collection] : [...BACKUP_COLLECTIONS];

  const sets: Array<{ name: string; docs: Record<string, unknown>[] }> = [];
  for (const name of names) {
    let body: Uint8Array | null;
    if (values.file) body = new Uint8Array(await readFile(values.file));
    else {
      const store = backupStore();
      if (!store) throw new Error("No backup store: set the R2_* variables.");
      body = await store.get(backupKey(values.day!, name));
    }
    if (!body) {
      console.warn(`${name}: no backup file found`);
      continue;
    }
    const docs = parseBackup(body);
    sets.push({ name, docs });
    console.log(`${name}: ${docs.length} documents`);
  }
  if (!values.yes) {
    console.log("\nNothing written. Add --yes to restore into RESTORE_MONGODB_URI.");
    return;
  }
  const uri = process.env.RESTORE_MONGODB_URI;
  if (!uri) throw new Error("Set RESTORE_MONGODB_URI to the database to restore into (not the live one).");
  if (process.env.MONGODB_URI && uri === process.env.MONGODB_URI) throw new Error("RESTORE_MONGODB_URI must not be the live MONGODB_URI.");
  const client = await mongoose.mongo.MongoClient.connect(uri);
  try {
    const db = client.db();
    for (const s of sets) console.log(`${s.name}: restored ${await restoreCollection(db, s.name, s.docs, { replace: values.replace })}`);
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
