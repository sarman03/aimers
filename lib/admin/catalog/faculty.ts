import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Course, Faculty } from "@/lib/db/models";
import { deleteImageByUrl } from "@/lib/media/images";
import { slugify } from "@/lib/slug";
import type { Actor } from "../actor";
import { FieldError, NotFoundError, rethrowDuplicate } from "../errors";
import { checkbox, intField, optionalSlug, optionalText, requiredText } from "../form-data";

export const facultySchema = z.object({
  name: requiredText("Name", 120),
  slug: optionalSlug,
  title: optionalText(120),
  qualifications: optionalText(300),
  university: optionalText(200),
  background: optionalText(300),
  specialisation: optionalText(200),
  subjectsAtAimers: z.preprocess(
    (v) => (typeof v === "string" ? v.split(",").map((s) => s.trim()).filter(Boolean) : []),
    z.array(z.string().max(60)).max(12, "At most 12 subjects"),
  ),
  bio: optionalText(4000),
  experience: optionalText(300),
  order: intField("Order", 0, 9999, 0),
  isPublished: checkbox,
});
export type FacultyInput = z.infer<typeof facultySchema>;

export type FacultyRow = FacultyInput & { id: string; photo: string | null; courseCount: number };

const DUPLICATE = "Another faculty profile already uses this slug";

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `faculty.${action}`, targetType: "faculty", targetId: id, meta });

function toDoc(input: FacultyInput, photo: string | null) {
  const slug = input.slug || slugify(input.name);
  if (!slug) throw new FieldError("slug", "Enter a slug using letters or numbers");
  return { ...input, slug, photo };
}

export async function listFacultyAdmin(): Promise<FacultyRow[]> {
  await connectDB();
  const [rows, counts] = await Promise.all([
    Faculty.find().sort({ order: 1, name: 1 }).lean(),
    Course.aggregate<{ _id: unknown; n: number }>([{ $unwind: "$faculty" }, { $group: { _id: "$faculty", n: { $sum: 1 } } }]),
  ]);
  const byId = new Map(counts.map((c) => [String(c._id), c.n]));
  return rows.map((f) => ({
    id: f._id.toString(),
    name: f.name,
    slug: f.slug,
    photo: f.photo ?? null,
    title: f.title ?? "",
    qualifications: f.qualifications ?? "",
    university: f.university ?? "",
    background: f.background ?? "",
    specialisation: f.specialisation ?? "",
    subjectsAtAimers: [...(f.subjectsAtAimers ?? [])],
    bio: f.bio ?? "",
    experience: f.experience ?? "",
    order: f.order ?? 0,
    isPublished: f.isPublished ?? true,
    courseCount: byId.get(f._id.toString()) ?? 0,
  }));
}

export async function getFacultyAdmin(id: string): Promise<FacultyRow | null> {
  return (await listFacultyAdmin()).find((f) => f.id === id) ?? null;
}

export async function facultyOptions(): Promise<{ value: string; label: string }[]> {
  return (await listFacultyAdmin()).map((f) => ({ value: f.id, label: f.isPublished ? f.name : `${f.name} (hidden)` }));
}

export async function createFaculty(input: FacultyInput, photo: string | null, actor: Actor): Promise<string> {
  await connectDB();
  try {
    const doc = await Faculty.create(toDoc(input, photo));
    await audit(actor, "created", doc._id.toString(), { name: input.name });
    return doc._id.toString();
  } catch (err) {
    rethrowDuplicate(err, "slug", DUPLICATE);
  }
}

export async function updateFaculty(id: string, input: FacultyInput, photo: string | null, actor: Actor): Promise<void> {
  await connectDB();
  try {
    const res = await Faculty.updateOne({ _id: id }, { $set: toDoc(input, photo) });
    if (res.matchedCount === 0) throw new NotFoundError("This faculty profile");
  } catch (err) {
    if (err instanceof NotFoundError) throw err;
    rethrowDuplicate(err, "slug", DUPLICATE);
  }
  await audit(actor, "updated", id, { name: input.name });
}

export async function deleteFaculty(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const doc = await Faculty.findByIdAndDelete(id).lean();
  if (!doc) throw new NotFoundError("This faculty profile");
  await Course.updateMany({ faculty: id }, { $pull: { faculty: id } });
  await deleteImageByUrl(doc.photo);
  await audit(actor, "deleted", id, { name: doc.name });
}
