import { VIDEO_GROUP_VALUES } from "@/lib/content/videos";
import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const FREE_RESOURCE_TYPES = ["video", "demo_lecture", "sample_test", "notes", "article"] as const;

const schema = new Schema(
  {
    type: { type: String, enum: FREE_RESOURCE_TYPES, required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    url: { type: String, required: true },
    // For videos only: the group on the Free resources page, the exam (none = every exam) and how long it is, e.g. "32:22".
    group: { type: String, enum: [...VIDEO_GROUP_VALUES, null], default: null },
    exam: { type: Schema.Types.ObjectId, ref: "ExamCategory", default: null },
    duration: { type: String, default: "" },
    order: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export type FreeResourceDoc = InferSchemaType<typeof schema>;
export const FreeResource: Model<FreeResourceDoc> =
  (models.FreeResource as Model<FreeResourceDoc>) ?? model<FreeResourceDoc>("FreeResource", schema);
