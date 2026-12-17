import { NextResponse } from "next/server";
import { dashboardPathFor } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";
import { canJoin } from "@/lib/classes/access";
import { recordJoin } from "@/lib/classes/attendance";

/**
 * The only way to a class's meeting link. Checks the session, the enrolment (or teacher assignment) and the join
 * window, records a student's join for attendance, then redirects to the meeting. Refusals go back to the user's class list with a notice.
 */
export async function GET(req: Request, ctx: RouteContext<"/api/classes/[id]/join">): Promise<Response> {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  const origin = new URL(req.url).origin;
  if (!user) return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent("/student/classes")}`, origin), 303);
  const d = await canJoin(user, id);
  if (d.ok) {
    console.info(`[classes] join user=${user.id} role=${user.role} class=${id}`);
    // The click is the attendance sheet's suggestion. A failure here must not keep the student out of the class.
    if (user.role === "student") await recordJoin(id, user.id).catch((err) => console.error("[classes] could not record join", err));
    return NextResponse.redirect(d.url, { status: 302, headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" } });
  }
  const back = user.role === "admin" ? `/admin/classes/${id}` : `${dashboardPathFor(user.role)}/classes?notice=${d.reason}`;
  return NextResponse.redirect(new URL(back, origin), 303);
}
