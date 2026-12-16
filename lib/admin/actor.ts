import { requireRole } from "@/lib/auth/session";
import type { Role } from "@/lib/auth/roles";

export type Actor = { id: string; role: Role };

/** For server actions: signed-out users are redirected to login, other roles to their dashboard. */
export async function adminActor(): Promise<Actor> {
  const user = await requireRole(["admin"], "/admin");
  return { id: user.id, role: user.role };
}
