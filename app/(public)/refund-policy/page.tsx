import { LegalPage } from "@/components/features/public/legal-page";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Refund & Cancellation Policy", description: "When Aimers refunds course fees, how to ask, and how long it takes.", path: "/refund-policy" });

export default function RefundPolicyPage() {
  return (
    <LegalPage
      title="Refund & Cancellation Policy"
      updated="25 December 2026"
      sections={[
        { heading: "Before you join", body: ["We want you to be sure before you pay. You can watch our free videos and ask us anything on WhatsApp first."] },
        { heading: "Full refund", body: ["Ask before your batch starts, or within 7 days of its first class, and we refund the full fee. If you join after the batch has started, the 7 days begin when your access is activated."] },
        { heading: "After 7 days", body: ["We refund the fee for the unused part of your course, counted in days from your request to the end of your access."] },
        { heading: "If you pay in instalments", body: ["The same rules apply to what you have paid so far. Nothing more is due after a refund."] },
        { heading: "Changing course or batch", body: ["You can ask for one free change of course or batch within 15 days of joining."] },
        { heading: "Failed or duplicate payments", body: ["If you paid twice, we refund the extra payment in full. If you paid and your access was not activated, we activate it or refund the payment in full."] },
        { heading: "If we cancel", body: ["If Aimers cancels a course or batch before it starts, you can choose a full refund or a transfer to another batch or course."] },
        { heading: "How to ask for a refund", body: ["Use the Contact page and give your registered email, course name and payment reference. We reply within 3 working days."] },
        { heading: "When you get the money", body: ["We send approved refunds to the original payment method within 10 days of your request. Your bank may take longer to show it."] },
        { heading: "After a refund", body: ["Access ends for every course that payment unlocked, including classes, recordings, notes and tests."] },
      ]}
    />
  );
}
