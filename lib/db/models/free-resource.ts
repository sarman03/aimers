import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const FREE_RESOURCE_TYPES = ["demo_lecture", "sample_test", "notes", "article"] as const;

const schema = new Schema(
  {
    type: { type: String, enum: FREE_RESOURCE_TYPES, required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    url: { type: String, required: true },
    order: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export type FreeResourceDoc = InferSchemaType<typeof schema>;
export const FreeResource: Model<FreeResourceDoc> =
  (models.FreeResource as Model<FreeResourceDoc>) ?? model<FreeResourceDoc>("FreeResource", schema);
