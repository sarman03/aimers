import { Batch, Course, ExamCategory, Faculty, Faq, SiteContent, Subject } from "@/lib/db/models";
import { DEFAULT_SITE_CONTENT, type SiteContentKey } from "@/lib/content/site-content";
import { SEED_CATEGORIES, SEED_COURSES, SEED_FACULTY, SEED_FAQS, SEED_SUBJECTS } from "./seed-data";

export type SeedOptions = { whatsappNumber?: string; contactPhone?: string; contactEmail?: string };
export type SeedSummary = {
  categories: number; subjects: number; faculty: number; courses: number; batches: number; faqs: number; siteContent: number;
};

/** Inserts placeholder content that is missing. Never modifies existing documents. Assumes connectDB() was called. */
export async function seed(options: SeedOptions = {}): Promise<SeedSummary> {
  for (const c of SEED_CATEGORIES) {
    await ExamCategory.updateOne({ slug: c.slug }, { $setOnInsert: { ...c, isPublished: true } }, { upsert: true });
  }
  const categories = await ExamCategory.find({ slug: { $in: SEED_CATEGORIES.map((c) => c.slug) } }).lean();
  const catId = new Map(categories.map((c) => [c.slug, c._id]));

  for (const s of SEED_SUBJECTS) {
    await Subject.updateOne(
      { name: s.name },
      { $setOnInsert: { name: s.name, examCategories: s.categories.map((slug) => catId.get(slug)!) } },
      { upsert: true },
    );
  }
  const subjects = await Subject.find().lean();
  const subjectId = new Map(subjects.map((s) => [s.name, s._id]));

  for (const f of SEED_FACULTY) {
    await Faculty.updateOne({ slug: f.slug }, { $setOnInsert: { ...f, isPublished: true } }, { upsert: true });
  }
  const founder = await Faculty.findOne({ slug: "armaan-sood" }).lean();

  for (const c of SEED_COURSES) {
    const { batch, category, subjects: subjectNames, ...fields } = c;
    await Course.updateOne(
      { slug: c.slug },
      {
        $setOnInsert: {
          ...fields,
          examCategory: catId.get(category)!,
          subjects: subjectNames.map((n) => subjectId.get(n)!),
          faculty: founder ? [founder._id] : [],
          syllabus: subjectNames.map((n) => ({ title: n, items: ["Detailed chapter list to be added by the admin"] })),
          validityDays: 365,
          isPublished: true,
          isFree: false,
        },
      },
      { upsert: true },
    );
    const course = await Course.findOne({ slug: c.slug }).lean();
    await Batch.updateOne(
      { course: course!._id, name: batch.name },
      { $setOnInsert: { course: course!._id, name: batch.name, startDate: new Date(batch.startDate), isOpenForEnrolment: true } },
      { upsert: true },
    );
  }

  for (const q of SEED_FAQS) {
    await Faq.updateOne({ question: q.question }, { $setOnInsert: { ...q, isPublished: true } }, { upsert: true });
  }

  const siteData: { [K in SiteContentKey]: unknown } = {
    ...DEFAULT_SITE_CONTENT,
    contact: {
      ...DEFAULT_SITE_CONTENT.contact,
      phone: options.contactPhone ?? DEFAULT_SITE_CONTENT.contact.phone,
      email: options.contactEmail ?? DEFAULT_SITE_CONTENT.contact.email,
    },
    whatsapp: { ...DEFAULT_SITE_CONTENT.whatsapp, number: options.whatsappNumber ?? DEFAULT_SITE_CONTENT.whatsapp.number },
  };
  for (const [key, data] of Object.entries(siteData)) {
    await SiteContent.updateOne({ key }, { $setOnInsert: { key, data } }, { upsert: true });
  }

  const [nCategories, nSubjects, nFaculty, nCourses, nBatches, nFaqs, nSite] = await Promise.all([
    ExamCategory.countDocuments(), Subject.countDocuments(), Faculty.countDocuments(), Course.countDocuments(),
    Batch.countDocuments(), Faq.countDocuments(), SiteContent.countDocuments(),
  ]);
  return { categories: nCategories, subjects: nSubjects, faculty: nFaculty, courses: nCourses, batches: nBatches, faqs: nFaqs, siteContent: nSite };
}
