import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    data: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true, minimize: false },
);

export type SiteContentDoc = InferSchemaType<typeof schema>;
export const SiteContent: Model<SiteContentDoc> =
  (models.SiteContent as Model<SiteContentDoc>) ?? model<SiteContentDoc>("SiteContent", schema);
