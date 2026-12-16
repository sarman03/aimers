import mongoose from "mongoose";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { Course, ExamCategory, Faculty, MediaImage } from "@/lib/db/models";
import { FieldError } from "@/lib/admin/errors";
import { createFaculty, deleteFaculty, facultySchema, listFacultyAdmin, updateFaculty } from "@/lib/admin/catalog/faculty";
import { saveImage } from "@/lib/media/images";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };
const input = (over: Record<string, unknown> = {}) =>
  facultySchema.parse({ name: "Dr. Meera Kaur", slug: "", title: "Biology", subjectsAtAimers: "Botany, Zoology ,", order: "1", isPublished: "on", ...over });

describe("faculty service", () => {
  it("creates with a slug and split subjects, and rejects a duplicate slug", async () => {
    const id = await createFaculty(input(), null, actor);
    expect(await listFacultyAdmin()).toMatchObject([{ id, slug: "dr-meera-kaur", subjectsAtAimers: ["Botany", "Zoology"], photo: null }]);
    await expect(createFaculty(input(), null, actor)).rejects.toBeInstanceOf(FieldError);
  });

  it("stores the photo URL and updates fields", async () => {
    const id = await createFaculty(input(), "/media/aaaaaaaaaaaaaaaaaaaaaaaa", actor);
    await updateFaculty(id, input({ bio: "Teaches biology", slug: "dr-meera-kaur" }), null, actor);
    expect(await Faculty.findById(id).lean()).toMatchObject({ bio: "Teaches biology", photo: null });
  });

  it("deletes the person, removes them from courses and deletes their photo", async () => {
    const png = await sharp({ create: { width: 20, height: 20, channels: 3, background: "#fff" } }).png().toBuffer();
    const photo = await saveImage(new File([png], "p.png", { type: "image/png" }), { maxEdge: 800, actorId: null });
    const id = await createFaculty(input(), photo, actor);
    const cat = await ExamCategory.create({ name: "X", shortName: "X", slug: "x" });
    await Course.create({ title: "C", slug: "c", examCategory: cat._id, price: 1, faculty: [id] });
    await deleteFaculty(id, actor);
    expect(await Faculty.countDocuments()).toBe(0);
    expect((await Course.findOne().lean())!.faculty).toHaveLength(0);
    expect(await MediaImage.countDocuments()).toBe(0);
  });
});
