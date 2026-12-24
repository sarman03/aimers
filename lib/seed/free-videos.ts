import { ExamCategory, FreeResource } from "@/lib/db/models";
import { youtubeId, type VideoGroup } from "@/lib/content/videos";

type Row = { id: string; title: string; description: string; group: VideoGroup; exam: "pau-cet" | "ppmet"; duration: string };

/** The first videos chosen from the YouTube channel (December 2026), in display order; the first four go on the homepage. */
export const FREE_VIDEOS: Row[] = [
  { id: "OP5XAqariiw", title: "PPMET 2027: complete preparation guide", description: "Eligibility, exam pattern, syllabus, books and a plan for beginners.", group: "prepare", exam: "ppmet", duration: "32:22" },
  { id: "JVbb1LLF4t0", title: "PAU CET 2027: how to start from day 1", description: "When to begin, what to study and how to make a realistic schedule.", group: "prepare", exam: "pau-cet", duration: "27:52" },
  { id: "IdShAl4bDeY", title: "PAU CET 2026: closing ranks for every course", description: "The rank each course needed, with counselling advice.", group: "counselling", exam: "pau-cet", duration: "18:30" },
  { id: "qzk_vIJsZhg", title: "PAU CET previous-year paper and exam pattern", description: "From 2024.", group: "papers", exam: "pau-cet", duration: "8:43" },
  { id: "3DlEjG5wKZM", title: "PAU CET 2026: strategy, syllabus and roadmap", description: "", group: "prepare", exam: "pau-cet", duration: "6:05" },
  { id: "eFsgWS3HLNE", title: "PAU CET 2026: second counselling, all courses and categories", description: "", group: "counselling", exam: "pau-cet", duration: "12:49" },
  { id: "5mlF-xBdXIo", title: "BSET 2026: Ballowal first counselling ranks by category", description: "", group: "counselling", exam: "pau-cet", duration: "6:59" },
  { id: "hoEXiCoMTZ4", title: "Ballowal Saunkhri: what it is really like", description: "Ranks, good and bad points, and shifting to PAU.", group: "counselling", exam: "pau-cet", duration: "14:43" },
  { id: "DHhuvPqtAZ0", title: "Free PAU CET sample paper", description: "From 2024. The paper is linked under the video on YouTube.", group: "papers", exam: "pau-cet", duration: "4:57" },
  { id: "kyAXCVIMv0c", title: "BSET 2026: free sample paper", description: "Expected questions for the Ballowal Saunkhri entrance test.", group: "papers", exam: "pau-cet", duration: "6:48" },
  { id: "qF8i0haJ3zY", title: "Your first day at PAU: complete guide", description: "Registration, hostel, fees and the documents to bring.", group: "campus", exam: "pau-cet", duration: "23:14" },
  { id: "0fs24J7j8IM", title: "How PAU exams and OCPA work", description: "Credits, marks and how to get an OCPA above 8.", group: "campus", exam: "pau-cet", duration: "42:20" },
];

/** Adds the videos that aren't there yet. Never changes or removes one, so edits made in the admin panel stay. Connect first. */
export async function addFreeVideos(): Promise<string[]> {
  const exams = new Map((await ExamCategory.find({}, { slug: 1 }).lean()).map((e) => [e.slug, e._id]));
  const have = new Set((await FreeResource.find({ type: "video" }, { url: 1 }).lean()).map((r) => youtubeId(r.url)));
  const missing = FREE_VIDEOS.map((v, i) => ({ v, order: (i + 1) * 10 })).filter(({ v }) => !have.has(v.id));
  await FreeResource.create(missing.map(({ v, order }) => ({
    type: "video" as const, title: v.title, description: v.description, url: `https://www.youtube.com/watch?v=${v.id}`, group: v.group, exam: exams.get(v.exam) ?? null, duration: v.duration, order, isPublished: true,
  })));
  return missing.map(({ v }) => v.title);
}
