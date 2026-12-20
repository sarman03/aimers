import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    chapter: { type: Schema.Types.ObjectId, ref: "Chapter", required: true },
    name: { type: String, required: true, trim: true },
    order: { type: Number, default: 0 },
    createdBy: { type: Schema.Types.ObjectId, default: null }, // users._id; older ones are found in the audit log
  },
  { timestamps: true },
);
schema.index({ chapter: 1, name: 1 }, { unique: true });

export type TopicDoc = InferSchemaType<typeof schema>;
export const Topic: Model<TopicDoc> = (models.Topic as Model<TopicDoc>) ?? model<TopicDoc>("Topic", schema);
