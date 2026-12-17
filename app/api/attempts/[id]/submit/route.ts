import { submitAttempt } from "@/lib/exams/attempts";
import { asStudent } from "@/lib/exams/http";

/** Submits once; submitting again returns the result already stored. */
export async function POST(_req: Request, ctx: RouteContext<"/api/attempts/[id]/submit">): Promise<Response> {
  const { id } = await ctx.params;
  return asStudent(async (user) => {
    const r = await submitAttempt(user.id, id);
    return { attemptId: r.attemptId, status: r.status, score: r.result.score, maxScore: r.result.maxScore, percent: r.result.percent };
  });
}
