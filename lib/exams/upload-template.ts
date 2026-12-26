import type { Actor } from "@/lib/admin/actor";
import { toDateInput } from "@/lib/admin/dates";
import { connectDB } from "@/lib/db/connect";
import { Chapter, ExamCategory, Subject } from "@/lib/db/models";
import { DIFFICULTIES } from "@/lib/db/models/question";
import { MAX_IMPORT_BYTES } from "@/lib/questions/import";
import { OPTION_LETTERS } from "@/lib/questions/labels";
import { inScope, subjectScope } from "@/lib/questions/scope";
import type { Sheet } from "@/lib/questions/xlsx";
import { testBatchOptions } from "./builder";
import { ANSWER_POLICY_LABELS, TEST_TYPE_LABELS } from "./labels";
import { PATTERNS, type PatternKey } from "./patterns";
import { MAX_QUESTIONS, MAX_SECTIONS } from "./schema";
import { UPLOAD_COLUMNS } from "./upload";

const TYPES = Object.values(TEST_TYPE_LABELS);
const POLICIES = Object.values(ANSWER_POLICY_LABELS);
const YES_NO = ["yes", "no"];
const DAY = 86_400_000;

type Guide = { column: string; need: "Yes" | "No" | "Unless free"; what: string; width: number };

const guide = (seriesNames: string[], subjects: string[], exams: string[]): Guide[] => [
  { column: "test_title", need: "Yes", what: "The name students see.", width: 30 },
  { column: "test_series", need: "Unless free", what: `Which test series get this test. Separate several with ; ${seriesNames.length ? `Yours: ${seriesNames.join("; ")}` : ""}`, width: 32 },
  { column: "test_type", need: "No", what: `One of: ${TYPES.join(", ")}. Blank means ${TEST_TYPE_LABELS.mock}.`, width: 18 },
  { column: "duration_minutes", need: "Yes", what: "5 to 300.", width: 17 },
  { column: "opens_at", need: "No", what: "Date and time in India, day first: 10/01/2027 10:00 AM. Blank means it opens as soon as it is published.", width: 21 },
  { column: "closes_at", need: "No", what: "Same format. Blank means it never closes.", width: 21 },
  { column: "attempts", need: "No", what: "How many times a student can take it, 1 to 20. Blank means 1.", width: 10 },
  { column: "pass_mark", need: "No", what: "Percent, 0 to 100. Blank means no pass or fail.", width: 11 },
  { column: "free", need: "No", what: "yes or no. A free test is open to any signed-in student. Blank means no.", width: 8 },
  { column: "shuffle_questions", need: "No", what: "yes or no. Blank means yes.", width: 17 },
  { column: "shuffle_options", need: "No", what: "yes or no. Blank means no.", width: 15 },
  { column: "skip_option", need: "No", what: "yes or no. yes adds option E, I don't know / skip, to every question, as in PPMET. It scores 0. Fill in options A to D only. Blank means no.", width: 12 },
  { column: "show_answers", need: "No", what: `One of: ${POLICIES.join(", ")}. Blank means ${ANSWER_POLICY_LABELS.immediate}.`, width: 24 },
  { column: "instructions", need: "No", what: "Shown before the student starts.", width: 34 },
  { column: "section", need: "No", what: `The part of the test, such as Physics. Blank means the same as the row above. Up to ${MAX_SECTIONS} sections.`, width: 14 },
  { column: "exam", need: "No", what: `Used only to sort the question bank. ${exams.length ? `One of: ${exams.join(", ")}.` : ""}`, width: 18 },
  { column: "subject", need: "Yes", what: `One of: ${subjects.join(", ")}.`, width: 14 },
  { column: "chapter", need: "No", what: "A chapter of that subject. Tick \"Create missing chapters and topics\" when uploading to add new ones.", width: 18 },
  { column: "topic", need: "No", what: "A topic of that chapter.", width: 18 },
  { column: "difficulty", need: "No", what: `${DIFFICULTIES.join(", ")}. Blank means medium.`, width: 11 },
  { column: "question", need: "Yes", what: "The question.", width: 48 },
  ...OPTION_LETTERS.map((l): Guide => ({ column: `option_${l.toLowerCase()}`, need: l === "A" || l === "B" ? "Yes" : "No", what: `Option ${l}. Fill the options in order, without gaps.`, width: 20 })),
  { column: "correct", need: "Yes", what: "The letter of the right option, A to F.", width: 9 },
  { column: "explanation", need: "No", what: "Shown with the answer.", width: 36 },
  { column: "marks", need: "No", what: "Marks for a right answer. The same for a whole section, so the section's first row is enough. Blank means 1.", width: 8 },
  { column: "negative_marks", need: "No", what: "Marks taken away for a wrong answer, such as 0.25. The same for a whole section. Blank means 0.", width: 15 },
  { column: "blank_marks", need: "No", what: "Marks taken away for a question left blank. The same for a whole section. Blank means 0.", width: 12 },
  { column: "image_url", need: "No", what: "An https:// link to a picture for the question. You can also add pictures after uploading, in the question bank.", width: 26 },
];

/** 10 in the morning in India, some days from now, written the way staff should write it. */
const example = (days: number) => `${toDateInput(new Date(Date.now() + days * DAY)).split("-").reverse().join("/")} 10:00 AM`;

/** One row for every question of the paper, with everything but the questions filled in. Rows left empty fail the upload's own checks. */
function patternRows(key: PatternKey, series: string, subjects: string[]): Record<string, string>[] {
  const p = PATTERNS[key];
  const rows = p.sections.flatMap((s) => Array.from({ length: s.questions }, (): Record<string, string> => ({
    section: s.name, subject: subjects.find((x) => x.toLowerCase() === s.name.toLowerCase()) ?? "",
    marks: String(s.marksPerQuestion), negative_marks: String(s.negativeMarks), blank_marks: String(s.blankMarks),
  })));
  Object.assign(rows[0], { test_series: series, test_type: TEST_TYPE_LABELS.mock, duration_minutes: String(p.durationMin), skip_option: p.skipOption ? "yes" : "no" });
  return rows;
}

/** The file staff fill in: the questions sheet with two example rows, or the rows of a whole paper, and a sheet that explains each column. */
export async function uploadTemplate(actor: Actor, pattern?: PatternKey): Promise<Sheet[]> {
  await connectDB();
  const [series, scope, allSubjects, exams] = await Promise.all([
    testBatchOptions(actor, "series"), subjectScope(actor), Subject.find({}, { name: 1 }).sort({ name: 1 }).lean(), ExamCategory.find({}, { shortName: 1 }).sort({ shortName: 1 }).lean(),
  ]);
  const subjects = allSubjects.filter((s) => inScope(scope, s._id));
  const subject = subjects.find((s) => s.name === "Biology") ?? subjects[0];
  const chapter = subject && (await Chapter.findOne({ subject: subject._id }, { name: 1 }).sort({ name: 1 }).lean());
  const info = guide(series.map((s) => s.label), subjects.map((s) => s.name), exams.map((e) => e.shortName));

  const first: Record<string, string> = {
    test_title: "Example: Full-length test 1", test_series: series[0]?.label ?? "", test_type: TEST_TYPE_LABELS.mock, duration_minutes: "120",
    opens_at: example(30), closes_at: example(37), attempts: "1", pass_mark: "40", free: "no", shuffle_questions: "yes", shuffle_options: "no", skip_option: "no",
    show_answers: ANSWER_POLICY_LABELS.immediate, instructions: "Attempt all questions.", section: subject?.name ?? "Section 1",
    exam: exams[0]?.shortName ?? "", subject: subject?.name ?? "", chapter: chapter?.name ?? "", difficulty: "easy",
    question: "Example: Which organelle is called the powerhouse of the cell?", option_a: "Nucleus", option_b: "Mitochondria", option_c: "Ribosome", option_d: "Golgi body",
    correct: "B", explanation: "Mitochondria produce most of the cell's ATP.", marks: "1", negative_marks: "0.25",
  };
  const second: Record<string, string> = {
    subject: subject?.name ?? "", difficulty: "medium", question: "Example: Which of these is not a nucleotide base in DNA?",
    option_a: "Adenine", option_b: "Guanine", option_c: "Uracil", option_d: "Thymine", correct: "C", explanation: "Uracil is found in RNA in place of thymine.",
  };
  const row = (r: Record<string, string>) => UPLOAD_COLUMNS.map((c) => r[c] ?? "");
  return [
    {
      name: "Test",
      rows: [UPLOAD_COLUMNS, ...(pattern ? patternRows(pattern, series[0]?.label ?? "", subjects.map((s) => s.name)) : [first, second]).map(row)],
      widths: UPLOAD_COLUMNS.map((c) => info.find((g) => g.column === c)?.width ?? 16),
      highlight: info.filter((g) => g.need !== "No").map((g) => g.column),
      choices: {
        test_type: TYPES, show_answers: POLICIES, free: YES_NO, shuffle_questions: YES_NO, shuffle_options: YES_NO, skip_option: YES_NO,
        difficulty: DIFFICULTIES, correct: OPTION_LETTERS, subject: subjects.map((s) => s.name),
      },
    },
    {
      name: "How to fill",
      rows: [
        ["Column", "Needed?", "What to write"],
        ["(the file)", "", `One file makes one test. Each row is one question. ${pattern ? "The rows for every section are ready: write test_title, then fill in each question. Where subject is blank, choose one." : "Delete the two example rows first."} Keep the column names in the first row.`],
        ["(test columns)", "", "Fill test_title to instructions only in the first question's row. Leave them blank below."],
        ["(limits)", "", `Up to ${MAX_QUESTIONS} questions and ${MAX_IMPORT_BYTES / 1024 / 1024} MB.`],
        ...info.map((g) => [g.column, g.need, g.what]),
      ],
      widths: [20, 13, 110],
    },
  ];
}
