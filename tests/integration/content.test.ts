import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Batch, Course, ExamCategory, Faculty, Faq, FreeResource, SiteContent, Subject, Testimonial } from "@/lib/db/models";
import { DEFAULT_SITE_CONTENT, getSiteContent } from "@/lib/content/site-content";
import { getCourse, getExamCategory, listCourses, listExamCategories } from "@/lib/content/catalog";
import { getFaculty, listFaculty, listTestimonials } from "@/lib/content/people";
import { addFreeVideos } from "@/lib/seed/free-videos";
import { listFaqs, listFreeResources, listFreeVideos } from "@/lib/content/resources";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

async function makeCatalog() {
  const pau = await ExamCategory.create({ name: "PAU CET", shortName: "PAU CET", slug: "pau-cet", order: 1 });
  const hidden = await ExamCategory.create({ name: "Hidden", shortName: "H", slug: "hidden", order: 2, isPublished: false });
  const bio = await Subject.create({ name: "Biology" });
  const [chem, physics] = await Subject.create([{ name: "Chemistry" }, { name: "Physics" }]);
  const teacher = await Faculty.create({ name: "Armaan Sood", slug: "armaan-sood", order: 1 });
  const course = await Course.create({
    title: "Complete Course",
    slug: "complete",
    examCategory: pau._id,
    price: 7999,
    mrp: 9999,
    subjects: [physics._id, chem._id, bio._id],
    faculty: [teacher._id],
    syllabus: [{ subject: chem._id, items: ["Atoms"] }, { subject: bio._id, items: ["Genetics"] }],
    order: 2,
  });
  await Course.create({ title: "Crash Course", slug: "crash", examCategory: pau._id, price: 2999, order: 1 });
  await Course.create({ title: "Draft", slug: "draft", examCategory: pau._id, price: 1, isPublished: false });
  await Course.create({ title: "In hidden category", slug: "in-hidden", examCategory: hidden._id, price: 1 });
  await Batch.create({ course: course._id, name: "Morning 2027", startDate: new Date("2027-01-15T03:30:00Z") });
  await Batch.create({ course: course._id, name: "Closed", startDate: new Date("2026-06-01"), isOpenForEnrolment: false });
  return { pau, course };
}

describe("getSiteContent", () => {
  it("returns defaults when nothing is stored", async () => {
    expect(await getSiteContent("hero")).toEqual(DEFAULT_SITE_CONTENT.hero);
  });
  it("merges stored fields over defaults", async () => {
    await SiteContent.create({ key: "hero", data: { headline: "Custom headline" } });
    const hero = await getSiteContent("hero");
    expect(hero.headline).toBe("Custom headline");
    expect(hero.primaryCta).toEqual(DEFAULT_SITE_CONTENT.hero.primaryCta);
  });
});

describe("catalog", () => {
  it("lists only published categories in order", async () => {
    await makeCatalog();
    const cats = await listExamCategories();
    expect(cats.map((c) => c.slug)).toEqual(["pau-cet"]);
    expect(typeof cats[0]!.id).toBe("string");
    expect(await getExamCategory("hidden")).toBeNull();
  });

  it("lists published courses in published categories, ordered", async () => {
    await makeCatalog();
    const all = await listCourses();
    expect(all.map((c) => c.slug)).toEqual(["crash", "complete"]);
    expect(all[1]!.category).toEqual({ name: "PAU CET", shortName: "PAU CET", slug: "pau-cet" });
    expect(await listCourses({ categorySlug: "nope" })).toEqual([]);
  });

  it("groups courses by exam category order before course order", async () => {
    const first = await ExamCategory.create({ name: "First", shortName: "F", slug: "first", order: 1 });
    const second = await ExamCategory.create({ name: "Second", shortName: "S", slug: "second", order: 2 });
    await Course.create({ title: "Z in second", slug: "z2", examCategory: second._id, price: 1, order: 1 });
    await Course.create({ title: "B in first", slug: "b1", examCategory: first._id, price: 1, order: 2 });
    await Course.create({ title: "A in first", slug: "a1", examCategory: first._id, price: 1, order: 1 });
    expect((await listCourses()).map((c) => c.slug)).toEqual(["a1", "b1", "z2"]);
  });

  it("returns course detail with names, faculty and only open batches", async () => {
    await makeCatalog();
    const c = await getCourse("complete");
    expect(c).not.toBeNull();
    expect(c!.subjects).toEqual(["Biology", "Chemistry", "Physics"]);
    // In the subjects' order; Physics has no topics yet, so it is left out.
    expect(c!.syllabus).toEqual([{ title: "Biology", items: ["Genetics"] }, { title: "Chemistry", items: ["Atoms"] }]);
    expect(c!.faculty.map((f) => f.slug)).toEqual(["armaan-sood"]);
    expect(c!.openBatches).toEqual([
      { id: expect.any(String), name: "Morning 2027", startDate: "2027-01-15T03:30:00.000Z", endDate: null },
    ]);
    expect(c!.mrp).toBe(9999);
    expect(JSON.parse(JSON.stringify(c))).toEqual(c); // plain and serialisable
  });

  it("hides unpublished courses and courses in hidden categories", async () => {
    await makeCatalog();
    expect(await getCourse("draft")).toBeNull();
    expect(await getCourse("in-hidden")).toBeNull();
  });
});

describe("people", () => {
  it("lists published faculty and returns a profile", async () => {
    await Faculty.create({ name: "B", slug: "b", order: 2 });
    await Faculty.create({ name: "A", slug: "a", order: 1, bio: "Hello" });
    await Faculty.create({ name: "Hidden", slug: "h", isPublished: false });
    expect((await listFaculty()).map((f) => f.slug)).toEqual(["a", "b"]);
    expect((await getFaculty("a"))!.bio).toBe("Hello");
    expect(await getFaculty("h")).toBeNull();
  });

  it("only returns testimonials that are published AND have consent", async () => {
    await Testimonial.create({ studentName: "Ok", exam: "PAU CET", year: 2026, quote: "q", isPublished: true, consentRecorded: true });
    await Testimonial.create({ studentName: "NoConsent", exam: "PAU CET", year: 2026, quote: "q", isPublished: true });
    await Testimonial.create({ studentName: "Draft", exam: "PAU CET", year: 2026, quote: "q", consentRecorded: true });
    expect((await listTestimonials()).map((t) => t.studentName)).toEqual(["Ok"]);
  });
});

describe("resources", () => {
  it("filters free resources by type and lists FAQs in order", async () => {
    await FreeResource.create({ type: "notes", title: "N", url: "https://x" });
    await FreeResource.create({ type: "sample_test", title: "S", url: "https://y" });
    await Faq.create({ question: "Q2", answer: "A", order: 2 });
    await Faq.create({ question: "Q1", answer: "A", order: 1 });
    expect((await listFreeResources({ type: "notes" })).map((r) => r.title)).toEqual(["N"]);
    expect(await listFreeResources()).toHaveLength(2);
    expect((await listFaqs()).map((f) => f.question)).toEqual(["Q1", "Q2"]);
  });

  it("lists published videos in order, by exam, and apart from the other resources", async () => {
    const exam = await ExamCategory.create({ name: "PPMET & Nursing", shortName: "PPMET", slug: "ppmet" });
    const hidden = await ExamCategory.create({ name: "Hidden", shortName: "H", slug: "hidden", isPublished: false });
    const video = { type: "video", group: "prepare" } as const;
    await FreeResource.create({ ...video, title: "Second", url: "https://youtu.be/JVbb1LLF4t0", order: 2, exam: hidden._id });
    await FreeResource.create({ ...video, title: "First", url: "https://youtu.be/OP5XAqariiw", order: 1, exam: exam._id, duration: "32:22" });
    await FreeResource.create({ ...video, title: "Draft", url: "https://youtu.be/IdShAl4bDeY", isPublished: false });
    await FreeResource.create({ type: "notes", title: "N", url: "https://x" });
    const all = await listFreeVideos();
    expect(all.map((v) => v.title)).toEqual(["First", "Second"]);
    expect(all[0]).toMatchObject({ youtubeId: "OP5XAqariiw", exam: { name: "PPMET", slug: "ppmet" }, duration: "32:22" });
    expect(all[1].exam).toBeNull(); // no link to an exam page that isn't published
    expect((await listFreeVideos({ examSlug: "ppmet" })).map((v) => v.title)).toEqual(["First"]);
    expect((await listFreeResources()).map((r) => r.title)).toEqual(["N"]);
  });

  it("adds the starting videos once, keeping later edits", async () => {
    expect(await addFreeVideos()).toHaveLength(12);
    await FreeResource.updateOne({ title: /PPMET 2027/ }, { $set: { title: "Renamed", isPublished: false } });
    expect(await addFreeVideos()).toEqual([]);
    expect(await FreeResource.countDocuments({ title: "Renamed", isPublished: false })).toBe(1);
  });
});
