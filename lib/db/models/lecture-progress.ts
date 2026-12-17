import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/** How far a student has watched a lecture. Saved by the player about once a minute and on pause. */
const schema = new Schema(
  {
    lecture: { type: Schema.Types.ObjectId, ref: "Lecture", required: true },
    student: { type: Schema.Types.ObjectId, required: true }, // users._id
    positionSec: { type: Number, default: 0 },
    durationSec: { type: Number, default: null },
    completed: { type: Boolean, default: false }, // once true, stays true
    lastWatchedAt: { type: Date, required: true },
  },
  { timestamps: true },
);
schema.index({ lecture: 1, student: 1 }, { unique: true });
schema.index({ student: 1, lastWatchedAt: -1 });

export type LectureProgressDoc = InferSchemaType<typeof schema>;
export const LectureProgress: Model<LectureProgressDoc> =
  (models.LectureProgress as Model<LectureProgressDoc>) ?? model<LectureProgressDoc>("LectureProgress", schema);
