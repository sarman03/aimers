import { notFound, redirect } from "next/navigation";
import { ExamLoader } from "@/components/exams/exam-loader";
import { requireRole } from "@/lib/auth/session";
import { AttemptError } from "@/lib/exams/attempts";
import { attemptState } from "@/lib/exams/views";

export const instant = false;

export default async function ExamPage({ params }: PageProps<"/exam/[attemptId]">) {
  const { attemptId } = await params;
  const user = await requireRole(["student"], `/exam/${attemptId}`);
  let state: Awaited<ReturnType<typeof attemptState>>;
  try {
    state = await attemptState(user.id, attemptId);
  } catch (err) {
    if (err instanceof AttemptError && err.code === "not_found") notFound();
    throw err;
  }
  // Finished (or time ran out while away): show the result instead.
  if (state.finished) redirect(`/student/attempts/${attemptId}`);
  return <ExamLoader payload={state.payload} />;
}
