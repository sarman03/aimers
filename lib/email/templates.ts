import type { OutgoingEmail } from "./send";

type Template = Omit<OutgoingEmail, "to">;

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function layout(body: string): string {
  return `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#0b1f3a">
<p style="font-size:20px;font-weight:bold;margin:0 0 16px">Aimers <span style="color:#836715">by Armaan Sood</span></p>
${body}
<p style="font-size:12px;color:#64748b;margin-top:32px">If you did not expect this email, you can ignore it.</p></div>`;
}

export function otpEmail(otp: string): Template {
  return {
    subject: "Your Aimers verification code",
    text: `Your Aimers verification code is ${otp}. It is valid for 10 minutes. Do not share it with anyone.`,
    html: layout(`<p>Your verification code is</p>
<p style="font-size:32px;font-weight:bold;letter-spacing:6px;margin:8px 0">${escapeHtml(otp)}</p>
<p>It is valid for 10 minutes. Do not share it with anyone.</p>`),
  };
}

export function guardianConsentEmail(args: { guardianName: string; studentName: string; link: string }): Template {
  const g = escapeHtml(args.guardianName);
  const s = escapeHtml(args.studentName);
  return {
    subject: `Please confirm ${args.studentName}'s Aimers account`,
    text: `Dear ${args.guardianName},\n\n${args.studentName} has registered on Aimers and gave your email as their parent or guardian. Because they are under 18, we need your consent before they can buy a course.\n\nOpen this link to review and confirm: ${args.link}\n\nThe link is valid for 7 days.`,
    html: layout(`<p>Dear ${g},</p>
<p>${s} has registered on Aimers and gave your email as their parent or guardian. Because they are under 18, we need your consent before they can buy a course.</p>
<p><a href="${escapeHtml(args.link)}" style="display:inline-block;background:#c9a227;color:#071428;padding:12px 20px;border-radius:8px;font-weight:bold;text-decoration:none">Review and confirm</a></p>
<p>The link is valid for 7 days.</p>`),
  };
}

export function paymentConfirmationEmail(args: {
  studentName: string;
  courseTitle: string;
  batchName: string;
  amount: string;
  receiptNo: string;
  validUntil: string;
  link: string;
}): Template {
  const e = Object.fromEntries(Object.entries(args).map(([k, v]) => [k, escapeHtml(v)])) as typeof args;
  return {
    subject: `You're enrolled: ${args.courseTitle}`,
    text: `Dear ${args.studentName},\n\nYour payment of ${args.amount} was received and your course is active.\n\nCourse: ${args.courseTitle}\nBatch: ${args.batchName}\nReceipt: ${args.receiptNo}\nValid until: ${args.validUntil}\n\nOpen your course: ${args.link}`,
    html: layout(`<p>Dear ${e.studentName},</p>
<p>Your payment of <strong>${e.amount}</strong> was received and your course is active.</p>
<p>Course: <strong>${e.courseTitle}</strong><br>Batch: ${e.batchName}<br>Receipt: ${e.receiptNo}<br>Valid until: ${e.validUntil}</p>
<p><a href="${e.link}" style="display:inline-block;background:#c9a227;color:#071428;padding:12px 20px;border-radius:8px;font-weight:bold;text-decoration:none">Open my course</a></p>`),
  };
}

export function classChangedEmail(args: {
  studentName: string;
  classTitle: string;
  kind: "rescheduled" | "cancelled";
  oldTime: string;
  newTime?: string;
  reason?: string;
  link: string;
}): Template {
  const e = Object.fromEntries(Object.entries(args).map(([k, v]) => [k, escapeHtml(String(v ?? ""))])) as Record<keyof typeof args, string>;
  const what = args.kind === "cancelled" ? "has been cancelled" : `has moved to ${args.newTime}`;
  const reason = args.reason ? `\nReason: ${args.reason}` : "";
  return {
    subject: args.kind === "cancelled" ? `Class cancelled: ${args.classTitle}` : `Class rescheduled: ${args.classTitle}`,
    text: `Dear ${args.studentName},\n\nYour live class "${args.classTitle}" (was ${args.oldTime}) ${what}.${reason}\n\nSee your timetable: ${args.link}`,
    html: layout(`<p>Dear ${e.studentName},</p>
<p>Your live class <strong>${e.classTitle}</strong> (was ${e.oldTime}) ${args.kind === "cancelled" ? "has been <strong>cancelled</strong>" : `has moved to <strong>${e.newTime}</strong>`}.</p>
${args.reason ? `<p>Reason: ${e.reason}</p>` : ""}
<p><a href="${e.link}" style="display:inline-block;background:#c9a227;color:#071428;padding:12px 20px;border-radius:8px;font-weight:bold;text-decoration:none">See my timetable</a></p>`),
  };
}
