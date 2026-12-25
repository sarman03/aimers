import type { Types } from "mongoose";
import { Batch, Course } from "@/lib/db/models";
import { FieldError } from "../errors";

/** Older courses have no `kind`, so courses are "not a test series" rather than kind "course". */
export const NOT_SERIES = { kind: { $ne: "test_series" as const } };

/** The batch behind each test series. Staff never see these as batches; tests, enrolments and teachers point at them. */
export async function seriesBatchIds(): Promise<Types.ObjectId[]> {
  const series = await Course.find({ kind: "test_series" }, { _id: 1 }).lean();
  return (await Batch.find({ course: { $in: series.map((c) => c._id) } }, { _id: 1 }).lean()).map((b) => b._id);
}

/** Leaves out test series, for the batch pickers of classes, lectures and study materials. */
export async function onlyCourseBatches(ids: Types.ObjectId[]): Promise<Types.ObjectId[]> {
  const series = new Set((await seriesBatchIds()).map(String));
  return ids.filter((b) => !series.has(b.toString()));
}

/** A test series gives tests only, so nothing else may be saved to one. */
export async function assertCourseBatches(ids: string[]): Promise<void> {
  const series = new Set((await seriesBatchIds()).map(String));
  if (ids.some((b) => series.has(b))) throw new FieldError("batches", "A test series can only have tests. Choose a course batch");
}
