import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    photo: { type: String, default: null },
    title: { type: String, default: "" },
    qualifications: { type: String, default: "" },
    university: { type: String, default: "" },
    background: { type: String, default: "" },
    specialisation: { type: String, default: "" },
    subjectsAtAimers: { type: [String], default: [] },
    bio: { type: String, default: "" },
    experience: { type: String, default: "" },
    order: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export type FacultyDoc = InferSchemaType<typeof schema>;
export const Faculty: Model<FacultyDoc> = (models.Faculty as Model<FacultyDoc>) ?? model<FacultyDoc>("Faculty", schema);
