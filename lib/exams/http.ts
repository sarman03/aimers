import { NextResponse } from "next/server";
import { getCurrentUser, type SessionUser } from "@/lib/auth/session";
import { AttemptError } from "./attempts";

const NO_STORE = { "cache-control": "no-store" };

/** Runs an exam API call for a signed-in student, turning AttemptErrors into JSON with their status. */
export async function asStudent(fn: (user: SessionUser) => Promise<unknown>): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Your session has ended. Log in again.", code: "unauthenticated" }, { status: 401, headers: NO_STORE });
  if (user.role !== "student") return NextResponse.json({ error: "Only students can take tests.", code: "forbidden" }, { status: 403, headers: NO_STORE });
  try {
    return NextResponse.json(await fn(user), { headers: NO_STORE });
  } catch (err) {
    if (err instanceof AttemptError) return NextResponse.json({ error: err.message, code: err.code }, { status: err.status, headers: NO_STORE });
    throw err;
  }
}
