import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    examCategories: [{ type: Schema.Types.ObjectId, ref: "ExamCategory" }],
  },
  { timestamps: true },
);

export type SubjectDoc = InferSchemaType<typeof schema>;
export const Subject: Model<SubjectDoc> = (models.Subject as Model<SubjectDoc>) ?? model<SubjectDoc>("Subject", schema);
