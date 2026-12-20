import nodemailer, { type Transporter } from "nodemailer";
import { connectDB } from "@/lib/db/connect";
import { DevEmail } from "@/lib/db/models";
import { withContact } from "./contact";

export type OutgoingEmail = { to: string; subject: string; text: string; html: string };

/** "smtp" when SMTP credentials are set; "outbox" in development/test; production without SMTP is an error. */
export function emailMode(): "smtp" | "outbox" {
  if (process.env.SMTP_USER && process.env.SMTP_PASS) return "smtp";
  if (process.env.NODE_ENV === "production") {
    throw new Error("SMTP_USER and SMTP_PASS must be set in production.");
  }
  return "outbox";
}

type Env = Record<string, string | undefined>;

/**
 * The mail server and sender. Gmail unless SMTP_HOST names another server, e.g. Resend (smtp.resend.com, user
 * "resend", an API key as the password), which sends from the site's own domain and so stays out of spam.
 * EMAIL_REPLY_TO is where replies go when the sender address has no inbox (noreply@…).
 */
export function smtpSettings(env: Env = process.env) {
  const port = Number(env.SMTP_PORT) || 465;
  return {
    transport: { host: env.SMTP_HOST || "smtp.gmail.com", port, secure: port === 465, auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } },
    from: env.EMAIL_FROM || `Aimers <${env.SMTP_USER}>`,
    replyTo: env.EMAIL_REPLY_TO || undefined,
  };
}

const g = globalThis as unknown as { _aimersMailer?: Transporter };

function transporter(): Transporter {
  g._aimersMailer ??= nodemailer.createTransport(smtpSettings().transport);
  return g._aimersMailer;
}

export async function sendEmail(outgoing: OutgoingEmail): Promise<void> {
  const msg = await withContact(outgoing);
  const to = msg.to.trim().toLowerCase();
  if (emailMode() === "outbox") {
    await connectDB();
    await DevEmail.create({ ...msg, to });
    console.info(`[dev outbox] to=${to} subject="${msg.subject}"\n${msg.text}`);
    return;
  }
  const { from, replyTo } = smtpSettings();
  await transporter().sendMail({ from, replyTo, to, subject: msg.subject, text: msg.text, html: msg.html });
}
