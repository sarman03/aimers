import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "./auth";
import { dashboardPathFor, isRole, type Role } from "./roles";

export type SessionUser = { id: string; name: string; email: string; role: Role; dateOfBirth: string | null; guardianConsentAt: Date | null; mustChangePassword: boolean };

/** Reads the session cookie and returns a narrow user, or null. Suspended users count as signed out. Call it only inside <Suspense>. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const u = session.user as typeof session.user & Record<string, unknown>;
  if (u.status === "suspended" || !isRole(u.role)) return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    dateOfBirth: (u.dateOfBirth as string | null) ?? null,
    guardianConsentAt: u.guardianConsentAt ? new Date(u.guardianConsentAt as Date | string) : null,
    mustChangePassword: u.mustChangePassword === true,
  };
});

/** Server-side gate. Signed-out users go to login (and come back), and users with the wrong role go to their own dashboard. */
export async function requireRole(roles: Role[], path: string): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(path)}`);
  if (!roles.includes(user.role)) redirect(dashboardPathFor(user.role));
  return user;
}
