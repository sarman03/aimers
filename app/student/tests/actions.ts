"use server";

import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { AttemptError, startAttempt } from "@/lib/exams/attempts";

/** Starts a new attempt, or resumes the one already running, and opens the exam screen. */
export async function startTestAction(fd: FormData): Promise<void> {
  const testId = String(fd.get("testId") ?? "");
  const user = await requireRole(["student"], `/student/tests/${testId}`);
  let attemptId: string;
  try {
    ({ attemptId } = await startAttempt(user.id, testId));
  } catch (err) {
    if (err instanceof AttemptError) redirect(`/student/tests/${testId}?notice=${err.code}`);
    throw err;
  }
  redirect(`/exam/${attemptId}`);
}
