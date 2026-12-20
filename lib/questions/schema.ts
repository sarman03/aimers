import { randomBytes } from "node:crypto";
import { z } from "zod";
import { DIFFICULTIES } from "@/lib/db/models/question";
import { objectId } from "@/lib/admin/form-data";
import { MAX_OPTIONS, MIN_OPTIONS } from "./labels";

/** An image we stored (/media/<id> or /media/<id>-<token>) or an https link (allowed from imports). */
export const IMAGE_URL_RE = /^(\/media\/[a-f0-9]{24}(-[a-f0-9]{24})?|https:\/\/[^\s"'<>]+)$/;
const OPTION_ID_RE = /^[a-z0-9]{4,12}$/;

const optionalId = z.preprocess((v) => (v === "" || v == null ? null : v), objectId.nullable());
const image = z.preprocess(
  (v) => (typeof v === "string" && v.trim() ? v.trim() : null),
  z.string().max(500).regex(IMAGE_URL_RE, "Use an uploaded image or an https:// link").nullable(),
);
/** Trims the ends but keeps line breaks inside; Windows line endings become \n. */
const body = (label: string, max: number, required: boolean) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").trim() : ""),
    required ? z.string().min(1, `Enter the ${label}`).max(max, `Keep the ${label} under ${max} characters`) : z.string().max(max, `Keep the ${label} under ${max} characters`),
  );
const marks = (label: string, fallback: number) =>
  z.preprocess(
    (v) => (v === "" || v == null ? fallback : Number(v)),
    z.number({ error: `Enter ${label} as a number` }).min(0, `${label} can't be negative`).max(100, `${label} must be 100 or less`).multipleOf(0.25, `${label} must be a multiple of 0.25`),
  );

export const optionSchema = z.object({
  id: z.string().regex(OPTION_ID_RE),
  text: body("option text", 1000, false),
  image,
});

export const questionSchema = z
  .object({
    text: body("question", 5000, true),
    image,
    options: z.array(optionSchema).min(MIN_OPTIONS, `Add at least ${MIN_OPTIONS} options`).max(MAX_OPTIONS, `Use at most ${MAX_OPTIONS} options`),
    correctOptionId: z.string({ error: "Choose the correct option" }).min(1, "Choose the correct option"),
    explanation: body("explanation", 5000, false),
    examCategoryId: optionalId,
    subjectId: objectId,
    chapterId: optionalId,
    topicId: optionalId,
    difficulty: z.enum(DIFFICULTIES, { error: "Choose a difficulty" }),
    defaultMarks: marks("Marks", 1),
    defaultNegative: marks("Negative marks", 0),
  })
  .superRefine((q, ctx) => {
    const ids = new Set<string>();
    q.options.forEach((o, i) => {
      if (!o.text && !o.image) ctx.addIssue({ code: "custom", path: ["options"], message: `Option ${i + 1} needs text or an image` });
      if (ids.has(o.id)) ctx.addIssue({ code: "custom", path: ["options"], message: "Each option must be different" });
      ids.add(o.id);
    });
    if (!ids.has(q.correctOptionId)) ctx.addIssue({ code: "custom", path: ["correctOptionId"], message: "Choose the correct option" });
  });
export type QuestionInput = z.infer<typeof questionSchema>;

export const newOptionId = () => randomBytes(6).toString("hex").slice(0, 8);

/** Rebuilds the structured input from the question form's parallel option fields. */
export function questionFromForm(v: Record<string, unknown>): Record<string, unknown> {
  const arr = (k: string) => (Array.isArray(v[k]) ? (v[k] as unknown[]).map(String) : []);
  const ids = arr("optionId");
  const texts = arr("optionText");
  const images = arr("optionImage");
  return {
    ...v,
    // An option left completely empty is left out, so four blank boxes don't stop a two-option question.
    options: ids.map((id, i) => ({ id, text: texts[i] ?? "", image: images[i] ?? "" })).filter((o) => o.text.trim() !== "" || o.image !== ""),
    correctOptionId: v.correctOptionId ?? "",
  };
}
