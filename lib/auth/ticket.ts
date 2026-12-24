import { symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
import { z } from "zod";

/** Kept in an encrypted, http-only cookie between the first step and the emailed code. */
export const TICKET_COOKIE = "aimers_login_step";
export const TICKET_SECONDS = 30 * 60;

const ticketSchema = z.object({
  email: z.string(),
  /**
   * "switch": the password was correct but the student is logged in on another device. "register": the form was accepted. "reset": only an email was entered, so the
   * code may set a new password but never logs in by itself.
   */
  purpose: z.enum(["register", "reset", "switch"]),
  /** The password chosen at sign-up, saved only once the code proves the email belongs to this person. */
  passwordHash: z.string().optional(),
  exp: z.number(),
});
export type Ticket = z.infer<typeof ticketSchema>;

export function sealTicket(secret: string, t: Omit<Ticket, "exp">, now = Date.now()): Promise<string> {
  return symmetricEncrypt({ key: secret, data: JSON.stringify({ ...t, exp: now + TICKET_SECONDS * 1000 }) });
}

export async function openTicket(secret: string, value: string | undefined, now = Date.now()): Promise<Ticket | null> {
  if (!value) return null;
  try {
    const t = ticketSchema.parse(JSON.parse(await symmetricDecrypt({ key: secret, data: value })));
    return t.exp > now ? t : null;
  } catch {
    return null; // changed, from an old secret, or not ours
  }
}
