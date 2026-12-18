import nodemailer, { type Transporter } from "nodemailer";
import { connectDB } from "@/lib/db/connect";
import { DevEmail } from "@/lib/db/models";
import { withContact } from "./contact";

export type OutgoingEmail = { to: string; subject: string; text: string; html: string };

/** "smtp" when Gmail credentials are set; "outbox" in development/test; production without SMTP is an error. */
export function emailMode(): "smtp" | "outbox" {
  if (process.env.SMTP_USER && process.env.SMTP_PASS) return "smtp";
  if (process.env.NODE_ENV === "production") {
    throw new Error("SMTP_USER and SMTP_PASS must be set in production.");
  }
  return "outbox";
}

const g = globalThis as unknown as { _aimersMailer?: Transporter };

function transporter(): Transporter {
  g._aimersMailer ??= nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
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
  const from = process.env.EMAIL_FROM || `Aimers <${process.env.SMTP_USER}>`;
  await transporter().sendMail({ from, to, subject: msg.subject, text: msg.text, html: msg.html });
}
