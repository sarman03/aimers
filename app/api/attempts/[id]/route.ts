import { asStudent } from "@/lib/exams/http";
import { attemptState } from "@/lib/exams/views";

/** The attempt as the exam screen needs it after a reconnect: saved answers, deadline and server time. */
export async function GET(_req: Request, ctx: RouteContext<"/api/attempts/[id]">): Promise<Response> {
  const { id } = await ctx.params;
  return asStudent((user) => attemptState(user.id, id));
}
