import { absoluteUrl } from "@/lib/seo";
import type { OutgoingEmail } from "./send";

export type Template = Omit<OutgoingEmail, "to">;

/** Part of a sentence: plain text, or text to show in bold. Everything is escaped, so names and titles are safe here. */
export type Part = string | { b: string };
export type EmailContent = {
  subject: string;
  /** The grey line inboxes show after the subject. */
  preview: string;
  heading: string;
  greeting?: string;
  paragraphs?: (string | Part[])[];
  /** A large login code. */
  code?: string;
  /** Label and value lines in a tinted box. Empty values are left out. */
  details?: [label: string, value: string | undefined][];
  button?: { href: string; label: string };
  /** Small print under the button. */
  after?: string[];
  /** Team emails leave out the student-facing contact block. */
  audience?: "person" | "team";
};

/** Replaced with the institute's current phone, WhatsApp and email when the message is sent (lib/email/contact.ts). */
export const CONTACT_SLOT = "<!--aimers-contact-->";

// The website's colours (app/globals.css). Email apps ignore stylesheets and web fonts, so every style is inline,
// the layout is tables, and headings use the closest font that every device has.
const C = { night: "#050f24", navy: "#0b1f3a", gold: "#c9a227", goldDark: "#836715", mist: "#f3f6fb", line: "#d6deec", text: "#334155", muted: "#64748b" };
const FONT = "'Instrument Sans','Segoe UI',Helvetica,Arial,sans-serif";
const HEAD = "'Bricolage Grotesque','Segoe UI',Helvetica,Arial,sans-serif";

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

const parts = (p: string | Part[]): Part[] => (typeof p === "string" ? [p] : p);
const asText = (p: string | Part[]) => parts(p).map((x) => (typeof x === "string" ? x : x.b)).join("");
const asHtml = (p: string | Part[]) =>
  parts(p).map((x) => (typeof x === "string" ? escapeHtml(x) : `<strong style="color:${C.navy}">${escapeHtml(x.b)}</strong>`)).join("");

/** Builds the plain-text and HTML versions of an email from the same content, in the website's look. */
export function renderEmail(c: EmailContent): Template {
  const details = (c.details ?? []).filter((d): d is [string, string] => !!d[1]);
  const person = c.audience !== "team";
  const text = [
    c.greeting,
    ...(c.paragraphs ?? []).map(asText),
    c.code,
    details.map(([k, v]) => `${k}: ${v}`).join("\n"),
    c.button && `${c.button.label}: ${c.button.href}`,
    ...(c.after ?? []),
  ].filter(Boolean).join("\n\n");

  const para = (inner: string, color = C.text, size = 16) => `<p style="margin:0 0 16px;font-size:${size}px;line-height:1.6;color:${color}">${inner}</p>`;
  const body = [
    c.greeting && para(escapeHtml(c.greeting)),
    ...(c.paragraphs ?? []).map((p) => para(asHtml(p))),
    c.code && `<p style="margin:4px 0 20px;padding:18px 12px;background:${C.mist};border:1px solid ${C.line};border-radius:14px;text-align:center;font-family:${HEAD};font-size:34px;line-height:1.2;font-weight:bold;letter-spacing:8px;color:${C.navy}">${escapeHtml(c.code)}</p>`,
    details.length > 0 && `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 20px;background:${C.mist};border-radius:14px"><tr><td style="padding:8px 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${details
      .map(([k, v], i) => {
        const top = i > 0 ? `border-top:1px solid ${C.line};` : "";
        return `<tr><td valign="top" width="34%" style="${top}padding:10px 12px 10px 0;font-size:14px;line-height:1.5;color:${C.muted}">${escapeHtml(k)}</td><td valign="top" style="${top}padding:10px 0;font-size:15px;line-height:1.5;font-weight:bold;color:${C.navy};word-break:break-word">${escapeHtml(v).replace(/\n/g, "<br>")}</td></tr>`;
      })
      .join("")}</table></td></tr></table>`,
    c.button && `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 20px"><tr><td bgcolor="${C.gold}" style="border-radius:12px"><a href="${escapeHtml(c.button.href)}" style="display:inline-block;padding:14px 26px;font-size:16px;font-weight:bold;color:#071428;text-decoration:none;border-radius:12px">${escapeHtml(c.button.label)}</a></td></tr></table>`,
    ...(c.after ?? []).map((a) => para(escapeHtml(a), C.muted, 14)),
  ].filter(Boolean).join("\n");

  const footNote = person
    ? "If you did not expect this email, you can ignore it."
    : "Sent to the Aimers team by the website. Change the address under Admin, Website, Contact details.";
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(c.subject)}</title></head>
<body style="margin:0;padding:0;background:${C.mist}">
<div style="display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px;color:${C.mist}">${escapeHtml(c.preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.mist}" style="background:${C.mist};font-family:${FONT}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td bgcolor="${C.night}" style="background:${C.night};border-radius:20px 20px 0 0;border-bottom:4px solid ${C.gold};padding:20px 28px"><a href="${escapeHtml(absoluteUrl("/"))}" style="color:#ffffff;font-size:20px;font-weight:bold;text-decoration:none"><img src="${escapeHtml(absoluteUrl("/brand/logo-light.png"))}" width="91" height="64" alt="Aimers by Armaan Sood" style="display:block;border:0;width:91px;height:64px;color:#ffffff"></a></td></tr>
<tr><td bgcolor="#ffffff" style="background:#ffffff;border:1px solid ${C.line};border-top:0;border-radius:0 0 20px 20px;padding:30px 28px 14px">
<h1 style="margin:0 0 18px;font-family:${HEAD};font-size:25px;line-height:1.25;font-weight:bold;color:${C.navy}">${escapeHtml(c.heading)}</h1>
${body}
</td></tr>
<tr><td align="center" style="padding:22px 20px 8px;font-size:13px;line-height:1.7;color:${C.muted}">
${person ? CONTACT_SLOT : ""}<p style="margin:0">${footNote}</p>
</td></tr></table></td></tr></table></body></html>`;
  return { subject: c.subject.replace(/\s+/g, " ").trim(), text, html };
}

/** The contact block in the footer, from the admin's contact details. */
export function contactHtml(c: { phone: string; email: string; whatsappLink: string }): string {
  const a = (href: string, label: string) => `<a href="${escapeHtml(href)}" style="color:${C.goldDark};font-weight:bold;text-decoration:none">${escapeHtml(label)}</a>`;
  const links = [
    c.whatsappLink && a(c.whatsappLink, "WhatsApp us"),
    c.phone && a(`tel:${c.phone.replace(/[^\d+]/g, "")}`, c.phone),
    c.email && a(`mailto:${c.email}`, c.email),
  ].filter(Boolean);
  return links.length ? `<p style="margin:0 0 8px">Need help? ${links.join(" &nbsp;|&nbsp; ")}</p>` : "";
}
