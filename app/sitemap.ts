import type { MetadataRoute } from "next";
import { listCourses, listExamCategories } from "@/lib/content/catalog";
import { listFaculty } from "@/lib/content/people";
import { getSiteUrl } from "@/lib/seo";

const STATIC_PATHS = [
  "", "/about", "/courses", "/test-series", "/study-material", "/faculty", "/results",
  "/free-resources", "/faq", "/contact", "/privacy", "/terms", "/refund-policy",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = getSiteUrl();
  const [categories, courses, faculty] = await Promise.all([listExamCategories(), listCourses(), listFaculty()]);
  return [
    ...STATIC_PATHS.map((p) => ({ url: `${base}${p}`, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.7 })),
    ...categories.map((c) => ({ url: `${base}/exams/${c.slug}`, changeFrequency: "weekly" as const, priority: 0.8 })),
    ...courses.map((c) => ({ url: `${base}/courses/${c.slug}`, changeFrequency: "weekly" as const, priority: 0.9 })),
    ...faculty.map((f) => ({ url: `${base}/faculty/${f.slug}`, changeFrequency: "monthly" as const, priority: 0.5 })),
  ];
}
