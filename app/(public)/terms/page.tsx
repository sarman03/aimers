import { LegalPage } from "@/components/features/public/legal-page";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Terms & Conditions", path: "/terms" });

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms & Conditions"
      updated="25 December 2026"
      sections={[
        { heading: "Acceptance", body: ["By creating an account or purchasing a course on Aimers, you agree to these terms."] },
        { heading: "Accounts", body: ["You must be at least 16 years old to create an account. Each account is personal to one student. You must not share your login, class links, study material or test content with anyone else. We may suspend accounts that are shared or misused."] },
        { heading: "Courses and validity", body: ["Course access lasts until the end of the exam day set for your batch. If the exam is postponed, we move the date. A test series on its own is valid for the period shown on its page. Access ends automatically on the last day."] },
        { heading: "Content and intellectual property", body: ["All lectures, notes, tests and other material on Aimers are owned by Aimers or its faculty and are provided for your personal learning only. Copying, recording, redistributing or reselling any content is prohibited."] },
        { heading: "Live classes", body: ["Live classes are conducted on third-party platforms such as Google Meet. Schedules may change; we will inform you of any rescheduling or cancellation through the platform."] },
        { heading: "Payments", body: ["Fees are in Indian Rupees and are shared by our team when you enrol. You pay Aimers directly, for example by UPI, and we activate your access after verifying the payment. If you pay in instalments, please pay each one by its due date. If one is more than 5 days late, your access is paused until we receive it. Refunds are governed by our Refund & Cancellation Policy."] },
        { heading: "Conduct in examinations", body: ["You must attempt tests yourself without unfair means. Results may be withheld or cancelled if misconduct is detected."] },
        { heading: "Limitation of liability", body: ["We work hard to keep the platform available and accurate, but we do not guarantee any particular examination result. To the extent permitted by law, our liability is limited to the amount you paid for the relevant course."] },
        { heading: "Changes", body: ["We may update these terms from time to time. Continued use of the platform after changes means you accept the updated terms."] },
      ]}
    />
  );
}
