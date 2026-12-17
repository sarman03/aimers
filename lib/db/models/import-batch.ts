import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/** A checked question import waiting for "Import". Holds only the valid rows, already resolved; gone after an hour. */
const schema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, required: true },
    fileName: { type: String, required: true },
    rows: { type: [Schema.Types.Mixed], default: [] },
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
