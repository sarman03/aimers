import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Testimonial } from "@/lib/db/models";
import { deleteImageByUrl } from "@/lib/media/images";
import type { Actor } from "../actor";
import { NotFoundError } from "../errors";
import { checkbox, intField, optionalInt, optionalText, requiredText } from "../form-data";

export const testimonialSchema = z
  .object({
    studentName: requiredText("Student name", 100),
    exam: requiredText("Exam", 80),
    year: intField("Year", 2000, 2100),
    achievement: optionalText(120),
    support: z.enum(["", "full_course", "test_series", "counselling"], { error: "Choose what the student took" }).default(""),
    rank: optionalInt("Rank", 1, 999999),
    previousRank: optionalInt("Earlier rank", 1, 999999),
    previousExam: optionalText(80),
    quote: optionalText(1500),
    quoteEnglish: optionalText(1500),
    adminNote: optionalText(500),
    consentRecorded: checkbox,
    isPublished: checkbox,
    order: intField("Order", 0, 9999, 0),
  })
  .refine((v) => !v.isPublished || v.consentRecorded, {
    path: ["consentRecorded"],
    message: "Record the student's (or guardian's) consent before publishing",
  })
  .refine((v) => v.quote || v.rank !== null, { path: ["quote"], message: "Enter the student's message, their rank, or both" })
  .refine((v) => v.previousRank === null || v.rank !== null, { path: ["rank"], message: "Enter the new rank too" });
export type TestimonialInput = z.infer<typeof testimonialSchema>;
export type TestimonialRow = TestimonialInput & { id: string; photo: string | null; screenshot: string | null };

export type ReviewImages = { photo: string | null; screenshot: string | null };

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `testimonial.${action}`, targetType: "testimonial", targetId: id, meta });

export async function listTestimonialsAdmin(): Promise<TestimonialRow[]> {
  await connectDB();
  const rows = await Testimonial.find().sort({ order: 1, year: -1, createdAt: -1 }).lean();
  return rows.map((t) => ({
    id: t._id.toString(),
    studentName: t.studentName,
    photo: t.photo ?? null,
    exam: t.exam,
    year: t.year,
    achievement: t.achievement ?? "",
    support: t.support ?? "",
    rank: t.rank ?? null,
    previousRank: t.previousRank ?? null,
    previousExam: t.previousExam ?? "",
    quote: t.quote ?? "",
    quoteEnglish: t.quoteEnglish ?? "",
    adminNote: t.adminNote ?? "",
    screenshot: t.screenshot ?? null,
    consentRecorded: t.consentRecorded ?? false,
    isPublished: t.isPublished ?? false,
    order: t.order ?? 0,
  }));
}

export async function getTestimonialAdmin(id: string): Promise<TestimonialRow | null> {
  return (await listTestimonialsAdmin()).find((t) => t.id === id) ?? null;
}

export async function createTestimonial(input: TestimonialInput, images: ReviewImages, actor: Actor): Promise<string> {
  await connectDB();
  const doc = await Testimonial.create({ ...input, ...images });
  await audit(actor, "created", doc._id.toString(), { studentName: input.studentName, consentRecorded: input.consentRecorded });
  return doc._id.toString();
}

export async function updateTestimonial(id: string, input: TestimonialInput, images: ReviewImages, actor: Actor): Promise<void> {
  await connectDB();
  const res = await Testimonial.updateOne({ _id: id }, { $set: { ...input, ...images } });
  if (res.matchedCount === 0) throw new NotFoundError("This testimonial");
  await audit(actor, "updated", id, { consentRecorded: input.consentRecorded, isPublished: input.isPublished });
}

export async function deleteTestimonial(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const doc = await Testimonial.findByIdAndDelete(id).lean();
  if (!doc) throw new NotFoundError("This testimonial");
  await deleteImageByUrl(doc.photo);
  await deleteImageByUrl(doc.screenshot);
  await audit(actor, "deleted", id, { studentName: doc.studentName });
}
