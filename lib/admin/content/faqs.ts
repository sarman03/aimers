import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Faq } from "@/lib/db/models";
import type { Actor } from "../actor";
import { NotFoundError, rethrowDuplicate } from "../errors";
import { checkbox, intField, optionalText, requiredText } from "../form-data";

export const faqSchema = z.object({
  question: requiredText("Question", 300),
  answer: requiredText("Answer", 3000),
  category: z.preprocess((v) => (typeof v === "string" && v.trim() ? v : "General"), optionalText(60)),
  order: intField("Order", 0, 9999, 0),
  isPublished: checkbox,
});
export type FaqInput = z.infer<typeof faqSchema>;
export type FaqRow = FaqInput & { id: string };

const DUPLICATE = "This question already exists";
const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `faq.${action}`, targetType: "faq", targetId: id, meta });

export async function listFaqsAdmin(): Promise<FaqRow[]> {
  await connectDB();
  const rows = await Faq.find().sort({ category: 1, order: 1, question: 1 }).lean();
  return rows.map((f) => ({ id: f._id.toString(), question: f.question, answer: f.answer, category: f.category ?? "General", order: f.order ?? 0, isPublished: f.isPublished ?? true }));
}

export async function getFaqAdmin(id: string): Promise<FaqRow | null> {
  return (await listFaqsAdmin()).find((f) => f.id === id) ?? null;
}

export async function createFaq(input: FaqInput, actor: Actor): Promise<string> {
  await connectDB();
  try {
    const doc = await Faq.create(input);
    await audit(actor, "created", doc._id.toString());
    return doc._id.toString();
  } catch (err) {
    rethrowDuplicate(err, "question", DUPLICATE);
  }
}

export async function updateFaq(id: string, input: FaqInput, actor: Actor): Promise<void> {
  await connectDB();
  try {
    const res = await Faq.updateOne({ _id: id }, { $set: input });
    if (res.matchedCount === 0) throw new NotFoundError("This FAQ");
  } catch (err) {
    if (err instanceof NotFoundError) throw err;
    rethrowDuplicate(err, "question", DUPLICATE);
  }
  await audit(actor, "updated", id);
}

export async function deleteFaq(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const res = await Faq.deleteOne({ _id: id });
  if (res.deletedCount === 0) throw new NotFoundError("This FAQ");
  await audit(actor, "deleted", id);
}
