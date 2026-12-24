import mongoose from "mongoose";
import { z } from "zod";
import type { Actor } from "@/lib/admin/actor";
import { NotFoundError } from "@/lib/admin/errors";
import { writeAudit } from "@/lib/audit/write-audit";
import { QUALIFICATIONS, STREAMS } from "@/lib/auth/registration-schema";
import { connectDB } from "@/lib/db/connect";

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const optional = (max: number, label: string) => z.preprocess(blank, z.string().trim().max(max, `${label} is too long`).optional()).transform((v) => v ?? "");

/** What a student may change themselves. Email and date of birth are fixed. */
export function studentProfileSchema(opts: { examSlugs: string[]; today: string }) {
  const year = Number(opts.today.slice(0, 4));
  return z.object({
    name: z.string().trim().min(2, "Enter your full name").max(80),
    mobile: z
      .string()
      .transform((v) => v.replace(/[\s-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, ""))
      .pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number")),
    address: optional(200, "Address"),
    city: z.string().trim().min(2, "Enter your city").max(60),
    state: z.string().trim().min(2, "Enter your state").max(60),
    pincode: z.preprocess(blank, z.string().trim().regex(/^[1-9]\d{5}$/, "Enter a 6-digit PIN code").optional()).transform((v) => v ?? ""),
    qualification: z.enum(QUALIFICATIONS, { error: "Choose your current qualification" }),
    /** Optional here: accounts made before December 2026 have none. */
    stream: z.union([z.literal(""), z.enum(STREAMS)], { error: "Choose your stream" }).default(""),
    targetExam: z.string().refine((v) => opts.examSlugs.includes(v), "Choose your target exam"),
    targetYear: z.coerce.number({ error: "Choose a year" }).int().min(year - 1, "Choose a recent year").max(year + 4),
    coursePreference: optional(160, "Course preference"),
  });
}
export type StudentProfileInput = z.output<ReturnType<typeof studentProfileSchema>>;

export type StudentProfile = StudentProfileInput & { email: string; image: string | null; dateOfBirth: string };

const users = () => mongoose.connection.db!.collection("users");
const str = (v: unknown) => (typeof v === "string" ? v : "");

export async function getStudentProfile(userId: string): Promise<StudentProfile> {
  await connectDB();
  const u = await users().findOne({ _id: new mongoose.Types.ObjectId(userId) });
  if (!u) throw new NotFoundError("Your account");
  return {
    name: str(u.name), email: str(u.email), image: str(u.image) || null, mobile: str(u.mobile), address: str(u.address), city: str(u.city),
    state: str(u.state), pincode: str(u.pincode), qualification: (str(u.qualification) || "Other") as StudentProfileInput["qualification"],
    stream: str(u.stream) as StudentProfileInput["stream"],
    targetExam: str(u.targetExam), targetYear: Number(u.targetYear) || 0, coursePreference: str(u.coursePreference),
    dateOfBirth: str(u.dateOfBirth),
  };
}

/** Saves the student's own details and photo (null removes it). */
export async function saveStudentProfile(actor: Actor, input: StudentProfileInput, image: string | null): Promise<void> {
  await connectDB();
  await users().updateOne({ _id: new mongoose.Types.ObjectId(actor.id) }, { $set: { ...input, image, updatedAt: new Date() } });
  await writeAudit({ actorId: actor.id, actorRole: actor.role, action: "profile.updated", targetType: "user", targetId: actor.id, meta: { fields: Object.keys(input) } });
}
