import { z } from "zod";
import { ageOn } from "./age";
import { passwordSchema } from "./password-rules";

export const QUALIFICATIONS = ["Class 10", "Class 11", "Class 12", "12th pass", "Graduate", "Other"] as const;

const blankToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const optionalText = (max: number) => z.preprocess(blankToUndefined, z.string().trim().max(max).optional());

export function registrationSchema(opts: { examSlugs: string[]; today: string }) {
  const year = Number(opts.today.slice(0, 4));
  return z
    .object({
      name: z.string().trim().min(2, "Enter your full name").max(80),
      email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email")),
      password: passwordSchema,
      mobile: z
        .string()
        .transform((v) => v.replace(/[\s-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, ""))
        .pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number")),
      city: z.string().trim().min(2, "Enter your city").max(60),
      state: z.string().trim().min(2, "Enter your state").max(60),
      qualification: z.enum(QUALIFICATIONS, { error: "Choose your current qualification" }),
      targetExam: z.string().refine((v) => opts.examSlugs.includes(v), "Choose your target exam"),
      targetYear: z.coerce.number().int().min(year, "Choose this year or later").max(year + 4),
      coursePreference: optionalText(120),
      dateOfBirth: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter your date of birth")
        .refine((d) => {
          const age = ageOn(d, opts.today);
          return age >= 10 && age <= 70;
        }, "Enter a valid date of birth"),
      guardianName: optionalText(80),
      guardianEmail: z.preprocess(blankToUndefined, z.string().trim().toLowerCase().pipe(z.email("Enter a valid email")).optional()),
      acceptTerms: z.preprocess((v) => v === "on" || v === true, z.literal(true, { error: "You must accept the terms and privacy policy" })),
    })
    .superRefine((v, ctx) => {
      if (ageOn(v.dateOfBirth, opts.today) >= 18) return;
      if (!v.guardianName) ctx.addIssue({ code: "custom", path: ["guardianName"], message: "A parent or guardian's name is required for students under 18" });
      if (!v.guardianEmail) ctx.addIssue({ code: "custom", path: ["guardianEmail"], message: "A parent or guardian's email is required for students under 18" });
      else if (v.guardianEmail === v.email) ctx.addIssue({ code: "custom", path: ["guardianEmail"], message: "Use your parent or guardian's own email" });
    });
}

export type RegistrationInput = z.output<ReturnType<typeof registrationSchema>>;
