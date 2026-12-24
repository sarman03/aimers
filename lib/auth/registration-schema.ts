import { z } from "zod";
import { ageOn } from "./age";
import { passwordSchema } from "./password-rules";

export const QUALIFICATIONS = ["Class 10", "Class 11", "Class 12", "12th pass", "Graduate", "Other"] as const;
export const STREAMS = ["Medical", "Non-Medical", "Agriculture", "Other"] as const;
/** For the forms: a Class 10 student has no stream yet. */
export const STREAM_OPTIONS = STREAMS.map((s) => ({ value: s, label: s === "Other" ? "Other / not chosen yet" : s }));

/** Aimers does not take students younger than this. */
export const MIN_AGE = 16;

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
      stream: z.enum(STREAMS, { error: "Choose your stream" }),
      targetExam: z.string().refine((v) => opts.examSlugs.includes(v), "Choose your target exam"),
      targetYear: z.coerce.number().int().min(year, "Choose this year or later").max(year + 4),
      coursePreference: optionalText(160),
      dateOfBirth: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter your date of birth")
        .refine((d) => {
          const age = ageOn(d, opts.today);
          return age >= 0 && age <= 70;
        }, "Enter a valid date of birth")
        .refine((d) => ageOn(d, opts.today) >= MIN_AGE, `You must be at least ${MIN_AGE} to join Aimers`),
      acceptTerms: z.preprocess((v) => v === "on" || v === true, z.literal(true, { error: "You must accept the terms and privacy policy" })),
    });
}

export type RegistrationInput = z.output<ReturnType<typeof registrationSchema>>;
