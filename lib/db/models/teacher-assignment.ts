import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/** Which batches (and which subjects in them) a teacher login works with. */
const schema = new Schema(
  {
    teacher: { type: Schema.Types.ObjectId, required: true, index: true }, // users._id
    batch: { type: Schema.Types.ObjectId, ref: "Batch", required: true, index: true },
    subjects: [{ type: Schema.Types.ObjectId, ref: "Subject" }],
  },
  { timestamps: true },
);
schema.index({ teacher: 1, batch: 1 }, { unique: true });

export type TeacherAssignmentDoc = InferSchemaType<typeof schema>;
export const TeacherAssignment: Model<TeacherAssignmentDoc> =
  (models.TeacherAssignment as Model<TeacherAssignmentDoc>) ?? model<TeacherAssignmentDoc>("TeacherAssignment", schema);
