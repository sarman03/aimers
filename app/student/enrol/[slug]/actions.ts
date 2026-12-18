"use server";

import { getCurrentUser } from "@/lib/auth/session";
import { recordEnrolmentRequest } from "@/lib/enrolments/requests";

/** Notes that the student is heading to WhatsApp, so the team can follow up even if the message is never sent. */
export async function noteEnrolRequest(courseId: string): Promise<void> {
  const user = await getCurrentUser();
  if (user?.role === "student") await recordEnrolmentRequest(user.id, String(courseId));
}
