import { LegalPage } from "@/components/features/public/legal-page";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Privacy Policy", path: "/privacy" });

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      updated="25 December 2026"
      sections={[
        { heading: "Who we are", body: ["Aimers by Armaan Sood (\"Aimers\", \"we\") operates this website and online learning platform. This policy explains what personal data we collect, why, and how we protect it, in line with India's Digital Personal Data Protection Act, 2023."] },
        { heading: "What we collect", body: ["Information you give us: name, mobile number, email address, city, state, educational qualification, stream, target examination and year, course preferences and date of birth.", "Information created when you use the platform: enrolments, payments (we never store card or bank details; fees are paid directly to Aimers, for example by UPI), class attendance links, test attempts and results.", "Enquiries you send us through our forms or WhatsApp."] },
        { heading: "Why we use it", body: ["To create and manage your account, check that you are old enough to join, provide the courses you purchase, conduct classes and examinations, show your results and performance, issue receipts, respond to enquiries and send important updates about your courses."] },
        { heading: "Sharing", body: ["We share data only with service providers who help us run the platform (for example payment processing, hosting, email and video-meeting providers), and only as needed for that purpose, or where required by law. We do not sell personal data."] },
        { heading: "YouTube videos", body: ["Our free videos are hosted on YouTube, which is run by Google. Pages that show them load their pictures from YouTube, and pressing play loads YouTube's player. YouTube then receives technical information such as your IP address and device type, and may use cookies or similar storage when you play a video. Google's own Privacy Policy covers how it uses this information."] },
        { heading: "Retention and security", body: ["We keep personal data for as long as your account is active and as required for legal, tax and accounting purposes. We use access controls, encryption in transit and reputable hosting providers to protect your data."] },
        { heading: "Your rights", body: ["You may request access to, correction of, or deletion of your personal data, and may withdraw consent, by contacting us through the Contact page. We will respond within a reasonable time."] },
        { heading: "Contact", body: ["For any privacy questions or requests, please contact us through the Contact page on this website."] },
      ]}
    />
  );
}
