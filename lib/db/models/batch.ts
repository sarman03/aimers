import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    course: { type: Schema.Types.ObjectId, ref: "Course", required: true, index: true },
    name: { type: String, required: true, trim: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, default: null },
    // The end of exam day in India. Students' access ends then (see Enrolment.followsExam). Older batches and test series have none.
    examDate: { type: Date, default: null },
    isOpenForEnrolment: { type: Boolean, default: true },
    capacity: { type: Number, default: null, min: 1 },
  },
  { timestamps: true },
);

export type BatchDoc = InferSchemaType<typeof schema>;
export const Batch: Model<BatchDoc> = (models.Batch as Model<BatchDoc>) ?? model<BatchDoc>("Batch", schema);
