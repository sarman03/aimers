import type { Auth } from "./auth";
import type { Ticket } from "./ticket";

/**
 * For testing only: when true, the emailed code is also shown in the browser console, on the live site too, so the code
 * proves nothing about who owns an email address. Keep it false now that real students can join.
 */
export const SHOW_CODES_IN_BROWSER = false;

const latest = new Map<string, string>();

export function rememberCode(email: string, otp: string): void {
  if (SHOW_CODES_IN_BROWSER) latest.set(email.toLowerCase(), otp);
}

/** Never for an admin's password reset: that form asks only for an email, so anyone could take over the admin account. */
export async function codeForBrowser(auth: Auth, email: string, purpose: Ticket["purpose"]): Promise<string | undefined> {
  if (!SHOW_CODES_IN_BROWSER) return undefined;
  if (purpose === "reset") {
    const found = await (await auth.$context).internalAdapter.findUserByEmail(email);
    if ((found?.user as { role?: string } | undefined)?.role === "admin") return undefined;
  }
  return latest.get(email);
}
