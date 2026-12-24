import { cacheLife, cacheTag } from "next/cache";
import { connectDB } from "@/lib/db/connect";
import { SiteContent } from "@/lib/db/models";
import type { EnquiryPurpose } from "@/lib/enquiries/purposes";
import { buildWhatsAppLink } from "@/lib/whatsapp";
import { CACHE_TAGS } from "./cache-tags";
import type { WhyIcon } from "./why-icons";

export { WHY_ICONS, type WhyIcon } from "./why-icons";

export type Cta = { label: string; href: string };

export type SiteContentMap = {
  hero: { eyebrow: string; headline: string; description: string; dates: string; audience: string; primaryCta: Cta; secondaryCta: Cta; highlights: string[] };
  about: { title: string; intro: string; sections: { title: string; body: string }[] };
  visionMission: { vision: string; mission: string[] };
  whyChoose: { title: string; description: string; items: { icon: WhyIcon; title: string; description: string }[] };
  contact: { phone: string; email: string; address: string; hours: string };
  social: { instagram: string; youtube: string; facebook: string; telegram: string };
  whatsapp: { number: string; messages: Record<EnquiryPurpose, string> };
};
export type SiteContentKey = keyof SiteContentMap;

export const DEFAULT_SITE_CONTENT: SiteContentMap = {
  hero: {
    eyebrow: "Fateh Batch 2027",
    headline: "Confused after 12th? Your PAU CET & BSET 2027 preparation starts here.",
    description: "Live and recorded classes, chapter-wise tests, CET-based practice and personal mentorship.",
    dates: "Launch: 29 December 2026 · Classes start: 12 January 2027",
    audience: "For Class 12 students, students deciding after Class 12, and droppers.",
    primaryCta: { label: "Join Fateh Batch", href: "/courses/pau-cet-complete-course-2027" },
    secondaryCta: { label: "Talk on WhatsApp", href: buildWhatsAppLink("919041514900", "Hello Aimers, I want to know about Fateh Batch 2027 for PAU CET & BSET.") },
    highlights: ["Live interactive classes", "Chapter-wise & full-length tests", "Instant results & analysis", "1-year course access"],
  },
  about: {
    title: "About Aimers",
    intro:
      "Aimers by Armaan Sood is an online learning platform dedicated to helping students prepare for PAU CET, BSET, PPMET and nursing entrance examinations with clarity, discipline and confidence.",
    sections: [
      { title: "Our educational philosophy", body: "We believe every student can succeed with the right guidance, consistent practice and honest feedback. Concepts come first; shortcuts come after understanding." },
      { title: "Our teaching methodology", body: "Structured live classes, chapter-wise practice, regular tests and performance analysis work together so that students always know what to study next and why." },
      { title: "Affordable, quality education", body: "We keep our courses affordable so that quality preparation is within reach of every serious aspirant, wherever they live." },
    ],
  },
  visionMission: {
    vision: "To become a trusted digital education brand that helps every aspiring student reach the institution of their dreams.",
    mission: [
      "Deliver structured, exam-focused teaching through live online classes.",
      "Provide high-quality practice through an integrated online test series.",
      "Give every student clear, data-driven feedback on their progress.",
      "Keep quality education affordable and accessible.",
    ],
  },
  whyChoose: {
    title: "Why choose Aimers?",
    description: "Everything you need to prepare, practise and improve, in one place.",
    items: [
      { icon: "faculty", title: "Experienced faculty", description: "Learn from qualified teachers who know these examinations inside out." },
      { icon: "live", title: "Live interactive classes", description: "Structured live sessions where you can ask questions in real time." },
      { icon: "tests", title: "Comprehensive test series", description: "Scheduled live tests and full-length mocks in a real exam interface." },
      { icon: "practice", title: "Chapter-wise practice", description: "Targeted practice tests for every subject, chapter and topic." },
      { icon: "analysis", title: "Performance analysis", description: "Instant results with subject- and chapter-wise insights." },
      { icon: "material", title: "Study material", description: "Chapter-wise notes, previous-year papers and revision material." },
      { icon: "affordable", title: "Affordable fees", description: "Quality preparation at a price that respects your family's budget." },
      { icon: "support", title: "Student support", description: "Reach our team on WhatsApp whenever you need help." },
    ],
  },
  contact: { phone: "+91 90415 14900", email: "aimersbyarmaansood@gmail.com", address: "", hours: "Monday to Saturday, 9:00 AM – 7:00 PM" },
  social: { instagram: "", youtube: "", facebook: "", telegram: "" },
  whatsapp: {
    number: "919041514900",
    messages: {
      admission: "Hello Aimers, I would like to know about new admissions.",
      course: "Hello Aimers, I have a question about a course.",
      support: "Hello Aimers, I am an existing student and need support.",
      general: "Hello Aimers, I have a general enquiry.",
    },
  },
};

export async function getSiteContent<K extends SiteContentKey>(key: K): Promise<SiteContentMap[K]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAGS.siteContent);
  await connectDB();
  const doc = await SiteContent.findOne({ key }).lean();
  const defaults = DEFAULT_SITE_CONTENT[key];
  if (!doc || typeof doc.data !== "object" || doc.data === null) return defaults;
  return { ...defaults, ...(doc.data as Partial<SiteContentMap[K]>) };
}
