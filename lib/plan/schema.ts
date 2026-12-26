import { z } from "zod";
import { objectId, optionalText, requiredText } from "@/lib/admin/form-data";
import { addDays, isDay } from "@/lib/calendar/range";
import { PLAN_KINDS } from "@/lib/db/models/plan-item";
import type { PlanKind } from "./labels";

export const MAX_PLAN_DAYS = 31;

const day = (label: string) => z.string({ error: `${label} is required` }).trim().min(1, `${label} is required`).refine((v) => !v || isDay(v), "Enter a real date");

export const planItemSchema = z
  .object({
    kind: z.enum(PLAN_KINDS, { error: "Choose what this is" }),
    unit: optionalText(200),
    title: requiredText("Title", 200),
    syllabus: optionalText(1000),
    /** "" only for a test over several subjects. */
    subjectId: z.union([z.literal(""), objectId], { error: "Choose a subject" }).default(""),
    fromDay: day("First day"),
    toDay: z.string().trim().default("").refine((v) => !v || isDay(v), "Enter a real date"),
    batches: z.array(objectId).min(1, "Choose who this is for"),
  })
  .transform((v) => ({ ...v, toDay: v.toDay || v.fromDay }))
  .superRefine((v, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (v.kind !== "test" && !v.subjectId) issue("subjectId", "Choose a subject");
    if (!isDay(v.fromDay) || !isDay(v.toDay)) return;
    if (v.toDay < v.fromDay) issue("toDay", "The last day is before the first day");
    else if (v.toDay > addDays(v.fromDay, MAX_PLAN_DAYS - 1)) issue("toDay", `One entry can last at most ${MAX_PLAN_DAYS} days`);
  });
export type PlanItemInput = z.infer<typeof planItemSchema> & { kind: PlanKind };
