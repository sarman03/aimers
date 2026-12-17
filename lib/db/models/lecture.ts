import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/**
 * A recorded lecture: a video in the private bucket. videoKey is never sent to a browser; students get a short-lived
 * link from /api/lectures/[id]/play after an access check.
 */
const schema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    batches: [{ type: Schema.Types.ObjectId, ref: "Batch" }],
    courses: [{ type: Schema.Types.ObjectId, ref: "Course" }], // derived from batches, for filtering
    subject: { type: Schema.Types.ObjectId, ref: "Subject", required: true },
    chapter: { type: Schema.Types.ObjectId, ref: "Chapter", default: null },
    topic: { type: Schema.Types.ObjectId, ref: "Topic", default: null },
    liveClass: { type: Schema.Types.ObjectId, ref: "LiveClass", default: null }, // the class this is a recording of
    durationSec: { type: Number, default: null }, // read from the file in the uploader's browser
    videoKey: { type: String, required: true },
    videoName: { type: String, required: true },
    videoSize: { type: Number, required: true },
    isFree: { type: Boolean, default: false },
    isPublished: { type: Boolean, default: true },
    uploadedBy: { type: Schema.Types.ObjectId, required: true }, // users._id
  },
  { timestamps: true },
);
schema.index({ batches: 1, isPublished: 1, createdAt: -1 });
schema.index({ isFree: 1, isPublished: 1, createdAt: -1 });
schema.index({ uploadedBy: 1, createdAt: -1 });
schema.index({ liveClass: 1 }, { partialFilterExpression: { liveClass: { $type: "objectId" } } });

export type LectureDoc = InferSchemaType<typeof schema>;
export const Lecture: Model<LectureDoc> = (models.Lecture as Model<LectureDoc>) ?? model<LectureDoc>("Lecture", schema);
