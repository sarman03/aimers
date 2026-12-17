import type { Types } from "mongoose";
import type { Actor } from "@/lib/admin/actor";
import { toCsv } from "@/lib/csv";
import { connectDB } from "@/lib/db/connect";
import { Chapter, ExamCategory, Question, Subject, Topic, type QuestionDoc } from "@/lib/db/models";
import { IMPORT_COLUMNS } from "./import";
import { OPTION_LETTERS } from "./labels";
import { questionFilter, type QuestionFilters } from "./questions";
import { toXlsx } from "./xlsx";

export const MAX_EXPORT_ROWS = 5000;

const EXAMPLE = [
  "PAU CET", "Biology", "Cell", "Mitochondria", "easy", "Which organelle is called the powerhouse of the cell?",
  "Nucleus", "Mitochondria", "Ribosome", "Golgi body", "", "", "B", "Mitochondria produce most of the cell's ATP.", "1", "0", "",
];

/** Header plus one row per question, in exactly the import format. */
export async function exportTable(actor: Actor, f: QuestionFilters): Promise<string[][]> {
  await connectDB();
  const docs = await Question.find(await questionFilter(actor, f)).sort({ createdAt: 1, _id: 1 }).limit(MAX_EXPORT_ROWS).lean<(QuestionDoc & { _id: Types.ObjectId })[]>();
  const [exams, subjects, chapters, topics] = await Promise.all([
    ExamCategory.find({ _id: { $in: docs.map((d) => d.examCategory).filter(Boolean) } }, { shortName: 1 }).lean(),
    Subject.find({ _id: { $in: docs.map((d) => d.subject) } }, { name: 1 }).lean(),
    Chapter.find({ _id: { $in: docs.map((d) => d.chapter).filter(Boolean) } }, { name: 1 }).lean(),
    Topic.find({ _id: { $in: docs.map((d) => d.topic).filter(Boolean) } }, { name: 1 }).lean(),
  ]);
  const m = <T extends { _id: Types.ObjectId }>(l: T[], f2: (x: T) => string) => new Map(l.map((x) => [x._id.toString(), f2(x)]));
  const [e, s, c, t] = [m(exams, (x) => x.shortName), m(subjects, (x) => x.name), m(chapters, (x) => x.name), m(topics, (x) => x.name)];
  const name = (map: Map<string, string>, id: Types.ObjectId | null | undefined) => (id ? (map.get(id.toString()) ?? "") : "");
  const rows = docs.map((d) => {
    const opts = OPTION_LETTERS.map((_, i) => d.options[i]?.text ?? "");
    const correct = OPTION_LETTERS[d.options.findIndex((o) => o.id === d.correctOptionId)] ?? "";
    return [
      name(e, d.examCategory), name(s, d.subject), name(c, d.chapter), name(t, d.topic), d.difficulty, d.text,
      ...opts, correct, d.explanation ?? "", String(d.defaultMarks), String(d.defaultNegative), d.image ?? "",
    ];
  });
  return [IMPORT_COLUMNS, ...rows];
}

export const templateTable = (): string[][] => [IMPORT_COLUMNS, EXAMPLE];

export function encodeTable(table: string[][], format: "csv" | "xlsx"): { body: Uint8Array | string; type: string; ext: string } {
  if (format === "xlsx") return { body: toXlsx(table), type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ext: "xlsx" };
  return { body: `﻿${toCsv(table)}`, type: "text/csv; charset=utf-8", ext: "csv" };
}
