import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/** A checked question import waiting for "Import", or a test upload waiting for "Create draft test". Holds only the valid rows, already resolved; gone after an hour. */
const schema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, required: true },
    fileName: { type: String, required: true },
    rows: { type: [Schema.Types.Mixed], default: [] },
    /** Set only for a test upload: its details, and its sections with the rows that belong to each (lib/exams/upload.ts). */
    test: { type: Schema.Types.Mixed, default: null },
    /** A checked study plan file: its rows are plan entries, not questions (lib/plan/import.ts). */
    plan: { type: Boolean, default: false },
    skipped: { type: Number, default: 0 },
    createMissing: { type: Boolean, default: false },
    usedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type ImportBatchDoc = InferSchemaType<typeof schema>;
export const ImportBatch: Model<ImportBatchDoc> = (models.ImportBatch as Model<ImportBatchDoc>) ?? model<ImportBatchDoc>("ImportBatch", schema);
