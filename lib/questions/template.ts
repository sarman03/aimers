import type { Actor } from "@/lib/admin/actor";
import { connectDB } from "@/lib/db/connect";
import { Chapter, ExamCategory, Subject, Topic } from "@/lib/db/models";
import { DIFFICULTIES } from "@/lib/db/models/question";
import { IMPORT_COLUMNS, MAX_IMPORT_BYTES, MAX_IMPORT_ROWS } from "./import";
import { OPTION_LETTERS } from "./labels";
import { inScope, subjectScope } from "./scope";
import type { Sheet } from "./xlsx";

export type Guide = { column: string; need: "Yes" | "No" | "Unless free"; what: string; width: number };

/** What each question column means. Shared by the question bank's template and the test template. */
export const questionGuide = (subjects: string[], exams: string[]): Guide[] => [
  { column: "exam", need: "No", what: `Used only to sort the question bank. ${exams.length ? `One of: ${exams.join(", ")}.` : ""}`, width: 18 },
  { column: "subject", need: "Yes", what: `One of: ${subjects.join(", ")}.`, width: 14 },
  { column: "chapter", need: "No", what: "A chapter of that subject. Tick \"Create missing chapters and topics\" when uploading to add new ones.", width: 18 },
  { column: "topic", need: "No", what: "A topic of that chapter.", width: 18 },
  { column: "difficulty", need: "No", what: `${DIFFICULTIES.join(", ")}. Blank means medium.`, width: 11 },
  { column: "question", need: "Yes", what: "The question.", width: 48 },
  ...OPTION_LETTERS.map((l): Guide => ({ column: `option_${l.toLowerCase()}`, need: l === "A" || l === "B" ? "Yes" : "No", what: `Option ${l}. Fill the options in order, without gaps.`, width: 20 })),
  { column: "correct", need: "Yes", what: "The letter of the right option, A to F.", width: 9 },
  { column: "explanation", need: "No", what: "Shown with the answer.", width: 36 },
  { column: "marks", need: "No", what: "Marks for a right answer. Blank means 1. A test can use its own marks instead.", width: 8 },
  { column: "negative_marks", need: "No", what: "Marks taken away for a wrong answer, such as 0.25. Blank means 0.", width: 15 },
  { column: "image_url", need: "No", what: "An https:// link to a picture for the question. You can also add pictures after uploading, in the question bank.", width: 26 },
];

/** The file staff fill in for the question bank: two example rows, what each column means, and the chapters and topics they can use. */
export async function questionTemplate(actor: Actor): Promise<Sheet[]> {
  await connectDB();
  const [scope, allSubjects, exams] = await Promise.all([
    subjectScope(actor), Subject.find({}, { name: 1 }).sort({ name: 1 }).lean(), ExamCategory.find({}, { shortName: 1 }).sort({ shortName: 1 }).lean(),
  ]);
  const subjects = allSubjects.filter((s) => inScope(scope, s._id));
  const chapters = await Chapter.find({ subject: { $in: subjects.map((s) => s._id) } }, { name: 1, subject: 1 }).sort({ name: 1 }).lean();
  const topics = await Topic.find({ chapter: { $in: chapters.map((c) => c._id) } }, { name: 1, chapter: 1 }).sort({ name: 1 }).lean();
  const names = subjects.flatMap((s) => chapters.filter((c) => c.subject.equals(s._id)).flatMap((c) => {
    const own = topics.filter((t) => t.chapter.equals(c._id));
    return own.length ? own.map((t) => [s.name, c.name, t.name]) : [[s.name, c.name, ""]];
  }));

  const subject = subjects.find((s) => s.name === "Biology") ?? subjects[0];
  const info = questionGuide(subjects.map((s) => s.name), exams.map((e) => e.shortName));
  const first: Record<string, string> = {
    exam: exams[0]?.shortName ?? "", subject: subject?.name ?? "", chapter: chapters.find((c) => subject && c.subject.equals(subject._id))?.name ?? "", difficulty: "easy",
    question: "Example: Which organelle is called the powerhouse of the cell?", option_a: "Nucleus", option_b: "Mitochondria", option_c: "Ribosome", option_d: "Golgi body",
    correct: "B", explanation: "Mitochondria produce most of the cell's ATP.", marks: "1", negative_marks: "0.25",
  };
  const second: Record<string, string> = {
    subject: subject?.name ?? "", difficulty: "medium", question: "Example: Which of these is not a nucleotide base in DNA?",
    option_a: "Adenine", option_b: "Guanine", option_c: "Uracil", option_d: "Thymine", correct: "C", explanation: "Uracil is found in RNA in place of thymine.",
  };
  return [
    {
      name: "Questions",
      rows: [IMPORT_COLUMNS, ...[first, second].map((r) => IMPORT_COLUMNS.map((c) => r[c] ?? ""))],
      widths: IMPORT_COLUMNS.map((c) => info.find((g) => g.column === c)?.width ?? 16),
      highlight: info.filter((g) => g.need === "Yes").map((g) => g.column),
      choices: { difficulty: DIFFICULTIES, correct: OPTION_LETTERS, subject: subjects.map((s) => s.name), exam: exams.map((e) => e.shortName) },
    },
    {
      name: "How to fill",
      rows: [
        ["Column", "Needed?", "What to write"],
        ["(the file)", "", "Each row is one question. Delete the two example rows first. Keep the column names in the first row."],
        ["(limits)", "", `Up to ${MAX_IMPORT_ROWS.toLocaleString("en-IN")} questions and ${MAX_IMPORT_BYTES / 1024 / 1024} MB.`],
        ...info.map((g) => [g.column, g.need, g.what]),
      ],
      widths: [20, 13, 110],
    },
    { name: "Chapters and topics", rows: [["Subject", "Chapter", "Topic"], ...names], widths: [16, 50, 60] },
  ];
}
