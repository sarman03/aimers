import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const ANNOUNCEMENT_AUDIENCES = ["public", "all_students", "batches"] as const;

const schema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    body: { type: String, default: "" },
    linkLabel: { type: String, default: "" },
    linkUrl: { type: String, default: "" },
    audience: { type: String, enum: ANNOUNCEMENT_AUDIENCES, required: true },
    batches: [{ type: Schema.Types.ObjectId, ref: "Batch" }],
    pinned: { type: Boolean, default: false },
    publishAt: { type: Date, required: true },
    expiresAt: { type: Date, default: null },
    createdBy: { type: Schema.Types.ObjectId, default: null },
  },
  { timestamps: true },
);
schema.index({ audience: 1, publishAt: -1 });

export type AnnouncementDoc = InferSchemaType<typeof schema>;
export const Announcement: Model<AnnouncementDoc> =
  (models.Announcement as Model<AnnouncementDoc>) ?? model<AnnouncementDoc>("Announcement", schema);
