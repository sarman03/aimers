import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    name: { type: String, required: true },
    mobile: { type: String, required: true },
    email: { type: String, default: null },
    purpose: { type: String, enum: ["admission", "course", "support", "general"], required: true },
    message: { type: String, default: "" },
    source: { type: String, default: "contact" },
    status: { type: String, enum: ["new", "contacted", "closed"], default: "new", index: true },
    adminNote: { type: String, default: "" },
  },
  { timestamps: true },
);

export type EnquiryDoc = InferSchemaType<typeof schema>;
export const Enquiry: Model<EnquiryDoc> = (models.Enquiry as Model<EnquiryDoc>) ?? model<EnquiryDoc>("Enquiry", schema);
