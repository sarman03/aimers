import { z } from "zod";
import { ENQUIRY_PURPOSES } from "./purposes";

export const enquirySchema = z.object({
  name: z.string().trim().min(2, "Please enter your full name").max(100),
  mobile: z
    .string()
    .trim()
    .transform((s) => s.replace(/[\s-]/g, "").replace(/^(\+?91)(?=\d{10}$)/, ""))
    .pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number")),
  email: z
    .union([z.literal(""), z.email("Enter a valid email address")])
    .optional()
    .transform((v) => (v ? v : undefined)),
  purpose: z.enum(ENQUIRY_PURPOSES, { error: "Please choose a purpose" }),
  message: z.string().trim().max(1000, "Message is too long").default(""),
  source: z.string().trim().max(50).default("contact"),
});

export type EnquiryInput = z.infer<typeof enquirySchema>;
