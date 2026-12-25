import type { SeriesSchedule } from "@/lib/admin/catalog/series-schedule";
import type { VideoGroup } from "./videos";

export type ExamCategorySummary = { id: string; name: string; shortName: string; slug: string; description: string };

export type FacultySummary = {
  id: string;
  name: string;
  slug: string;
  photo: string | null;
  title: string;
  qualifications: string;
  specialisation: string;
  subjectsAtAimers: string[];
  bio: string;
};

export type FacultyProfile = FacultySummary & { university: string; background: string; experience: string };

export type CourseSummary = {
  id: string;
  title: string;
  slug: string;
  category: { name: string; shortName: string; slug: string };
  description: string;
  price: number;
  mrp: number | null;
  validityDays: number;
  durationText: string;
  thumbnail: string | null;
  isFree: boolean;
};

/** One subject of the course and its topics. */
export type SyllabusSection = { title: string; items: string[] };
export type BatchSummary = { id: string; name: string; startDate: string; endDate: string | null };

export type CourseDetail = CourseSummary & {
  highlights: string[];
  syllabus: SyllabusSection[];
  subjects: string[];
  faculty: FacultySummary[];
  openBatches: BatchSummary[];
  /** Schedule pictures the website may show. */
  schedulePictures: SeriesSchedule | null;
};

/** What the student took with Aimers. Empty: not recorded, so no label is shown. */
export const SUPPORT_LABELS = { full_course: "Full course", test_series: "Test series", counselling: "Counselling guidance" } as const;
export type SupportType = keyof typeof SUPPORT_LABELS | "";

export type TestimonialItem = {
  id: string;
  studentName: string;
  photo: string | null;
  exam: string;
  year: number;
  /** A short note, e.g. "SC category". */
  achievement: string;
  support: SupportType;
  rank: number | null;
  previousRank: number | null;
  previousExam: string;
  quote: string;
  quoteEnglish: string;
  screenshot: string | null;
};

export type FreeResourceType = "video" | "demo_lecture" | "sample_test" | "notes" | "article";
export type FreeResourceItem = { id: string; type: FreeResourceType; title: string; description: string; url: string };
export type FreeVideo = {
  id: string; title: string; description: string; url: string; youtubeId: string; group: VideoGroup; duration: string;
  exam: { name: string; slug: string } | null;
};
export type FaqItem = { id: string; question: string; answer: string; category: string };
