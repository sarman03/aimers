import { startAttempt } from "@/lib/exams/attempts";
import { asStudent } from "@/lib/exams/http";

/** Starts the test, or returns the attempt already in progress. */
export async function POST(_req: Request, ctx: RouteContext<"/api/tests/[id]/attempts">): Promise<Response> {
  const { id } = await ctx.params;
  return asStudent((user) => startAttempt(user.id, id));
}
