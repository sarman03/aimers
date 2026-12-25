import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { getSiteContent } from "@/lib/content/site-content";
import { formatDate, formatINR } from "@/lib/format";
import type { PlanView } from "@/lib/payments/instalments";
import { buildWhatsAppLink, normalizeIndianNumber } from "@/lib/whatsapp";

/** Opens WhatsApp with a message about the next instalment, the same way students enrol. */
export async function PayInstalment({ p, student }: { p: PlanView; student: { name: string; email: string } }) {
  if (!p.next) return null;
  const { number } = await getSiteContent("whatsapp");
  if (!normalizeIndianNumber(number)) return <ButtonLink href="/student/support" size="sm">Contact us to pay</ButtonLink>;
  const message = [
    `Hello Aimers, I want to pay my instalment of ${formatINR(p.next.left / 100)} for ${p.courses} (due ${formatDate(p.next.dueOn)}).`,
    "", `Name: ${student.name}`, `Email: ${student.email}`, "", "Please share the payment QR.",
  ].join("\n");
  return <a href={buildWhatsAppLink(number, message)} target="_blank" rel="noopener noreferrer" className={buttonClasses({ size: "sm" })}>Pay on WhatsApp</a>;
}

/** What the student should know now, or null when nothing is due soon. */
export function planNotice(p: PlanView): string | null {
  if (p.status !== "active" || !p.next) return null;
  const amount = formatINR(p.next.left / 100);
  if (p.stage === "soon") return `Your instalment of ${amount} is due on ${formatDate(p.next.dueOn)}.`;
  if (p.stage === "late") return `Your instalment of ${amount} was due on ${formatDate(p.next.dueOn)}. Pay by ${formatDate(p.next.pausesOn)} to keep your access.`;
  if (p.stage === "paused") return `Your access is paused because your instalment of ${amount} was due on ${formatDate(p.next.dueOn)}. It opens again once we confirm your payment.`;
  return null;
}
