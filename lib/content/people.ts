import { cacheLife, cacheTag } from "next/cache";
import type { Types } from "mongoose";
import { connectDB } from "@/lib/db/connect";
import { Faculty, Testimonial, type FacultyDoc } from "@/lib/db/models";
import { CACHE_TAGS } from "./cache-tags";
import type { FacultyProfile, FacultySummary, TestimonialItem } from "./types";

type Lean<T> = T & { _id: Types.ObjectId };

export function toFacultySummary(f: Lean<FacultyDoc>): FacultySummary {
  return {
    id: f._id.toString(),
    name: f.name,
    slug: f.slug,
    photo: f.photo ?? null,
    title: f.title ?? "",
    qualifications: f.qualifications ?? "",
    specialisation: f.specialisation ?? "",
    subjectsAtAimers: [...(f.subjectsAtAimers ?? [])],
    bio: f.bio ?? "",
  };
}

export async function listFaculty(): Promise<FacultySummary[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAGS.people);
  await connectDB();
  const rows = await Faculty.find({ isPublished: true }).sort({ order: 1, name: 1 }).lean<Lean<FacultyDoc>[]>();
  return rows.map(toFacultySummary);
}

export async function getFaculty(slug: string): Promise<FacultyProfile | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAGS.people);
  await connectDB();
  const f = await Faculty.findOne({ slug, isPublished: true }).lean<Lean<FacultyDoc>>();
  if (!f) return null;
  return {
    ...toFacultySummary(f),
    university: f.university ?? "",
    background: f.background ?? "",
    experience: f.experience ?? "",
  };
}

export async function listTestimonials(opts: { limit?: number } = {}): Promise<TestimonialItem[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAGS.people);
  await connectDB();
  let q = Testimonial.find({ isPublished: true, consentRecorded: true }).sort({ order: 1, year: -1 });
  if (opts.limit) q = q.limit(opts.limit);
  const rows = await q.lean();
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
    screenshot: t.screenshot ?? null,
  }));
}
