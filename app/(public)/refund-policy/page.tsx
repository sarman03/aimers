import { LegalPage } from "@/components/features/public/legal-page";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Refund & Cancellation Policy", path: "/refund-policy" });

export default function RefundPolicyPage() {
  return (
    <LegalPage
      title="Refund & Cancellation Policy"
      updated="16 December 2026"
      sections={[
        { heading: "Overview", body: ["We want every student to be confident before enrolling, which is why we offer free demo content and are happy to answer questions on WhatsApp before you buy."] },
        { heading: "Refund requests", body: ["Refund eligibility, time limits and any deductions will be stated here once finalised by Aimers. Until then, please contact our team before purchasing if you have any questions about refunds."] },
        { heading: "How to request a refund", body: ["Send a request through the Contact page with your registered email, course name and payment reference. Approved refunds are returned to the original payment method; bank processing times apply."] },
        { heading: "Cancellations by Aimers", body: ["If Aimers cancels a course or batch before it starts, you may choose a full refund or a transfer to another batch or course."] },
        { heading: "After a refund", body: ["Access to the course, its classes, material and tests ends once a refund is processed."] },
      ]}
    />
  );
}
