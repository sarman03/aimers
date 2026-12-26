import { connectDB } from "@/lib/db/connect";
import { during, findPlan, planView, stillPlanned, subjectNames, visiblePlan, type PlanView } from "./plan";

/** A student's plan between two days: what their course and series give them now, until each planned test is published. */
export async function studentPlan(studentId: string, range: { from: string; to: string }, now = new Date()): Promise<PlanView[]> {
  await connectDB();
  const docs = await stillPlanned(await findPlan({ $and: [await visiblePlan({ id: studentId, role: "student" }, now), during(range.from, range.to)] }));
  const subjects = await subjectNames(docs);
  return docs.map((d) => planView(d, subjects));
}
