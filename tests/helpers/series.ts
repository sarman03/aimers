import { Batch, Enrolment, Test } from "@/lib/db/models";
import { createTestSeries, testSeriesSchema, type TestSeriesInput } from "@/lib/admin/catalog/test-series";
import { addQuestions, createTest, publishTest } from "@/lib/exams/builder";
import type { TestDetailsInput } from "@/lib/exams/schema";
import type { examWorld } from "./exams";

type World = Awaited<ReturnType<typeof examWorld>>;
const DAY = 86_400_000;

export async function makeSeries(w: World, over: Partial<TestSeriesInput> = {}) {
  const input = testSeriesSchema.parse({ title: "PAU Test Series", examCategory: w.exam._id.toString(), includedIn: [], isPublished: "on", ...over });
  const id = await createTestSeries(input, w.admin);
  const batch = (await Batch.findOne({ course: id }).lean())!;
  return { id, input, batchId: batch._id.toString() };
}

export async function publishedTest(w: World, over: Partial<TestDetailsInput> = {}) {
  const id = await createTest(w.details(over), w.admin);
  const t = (await Test.findById(id).lean())!;
  await addQuestions(id, t.sections[0].key, [await w.q()], w.admin);
  await publishTest(id, w.admin);
  return id;
}

export const enrol = (student: string, course: string, batch: string, days = 30) =>
  Enrolment.create({ student, course, batch, validFrom: new Date(Date.now() - DAY), validUntil: new Date(Date.now() + days * DAY), source: "offline" });
