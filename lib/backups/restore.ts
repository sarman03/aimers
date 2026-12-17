import type mongoose from "mongoose";

type Db = mongoose.mongo.Db;

export class RestoreRefused extends Error {}

/**
 * Writes backed-up documents into `db.<name>`. Refuses a collection that already has documents unless `replace` is set,
 * in which case the collection is emptied first. Returns how many documents were written.
 */
export async function restoreCollection(db: Db, name: string, docs: Record<string, unknown>[], opts: { replace?: boolean } = {}): Promise<number> {
  const coll = db.collection(name);
  const existing = await coll.estimatedDocumentCount();
  if (existing > 0 && !opts.replace) throw new RestoreRefused(`${name} already has ${existing} documents. Use --replace to empty it first.`);
  if (existing > 0) await coll.deleteMany({});
  for (let i = 0; i < docs.length; i += 1000) await coll.insertMany(docs.slice(i, i + 1000), { ordered: false });
  return docs.length;
}
