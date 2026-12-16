// Placeholder content for development and first launch. Prices, descriptions and
// batch dates are PLACEHOLDERS for the client to replace from the admin panel.
// Never add testimonials, results or invented faculty here.

export const SEED_CATEGORIES = [
  { slug: "pau-cet", name: "PAU CET", shortName: "PAU CET", order: 1,
    description: "Preparation for the Punjab Agricultural University Common Entrance Test." },
  { slug: "ppmet", name: "PPMET", shortName: "PPMET", order: 2,
    description: "Preparation for the Punjab Pre-Medical Entrance Test and related examinations." },
  { slug: "university-entrance", name: "Other University Entrance Examinations", shortName: "University Entrance", order: 3,
    description: "Preparation for entrance examinations of other universities and institutions." },
  { slug: "agriculture-exams", name: "Agriculture Competitive Examinations", shortName: "Agriculture Exams", order: 4,
    description: "Preparation for competitive examinations in the agriculture sector." },
] as const;

export const SEED_SUBJECTS = [
  { name: "Physics", categories: ["pau-cet", "ppmet", "university-entrance"] },
  { name: "Chemistry", categories: ["pau-cet", "ppmet", "university-entrance"] },
  { name: "Biology", categories: ["pau-cet", "ppmet", "university-entrance"] },
  { name: "Mathematics", categories: ["pau-cet", "university-entrance"] },
  { name: "Agriculture", categories: ["pau-cet", "agriculture-exams"] },
  { name: "English", categories: ["university-entrance", "agriculture-exams"] },
  { name: "General Knowledge", categories: ["agriculture-exams"] },
] as const;

export const SEED_FACULTY = [
  {
    slug: "armaan-sood",
    name: "Armaan Sood",
    title: "Founder, Aimers",
    specialisation: "",
    subjectsAtAimers: [] as string[],
    bio: "Founder of Aimers by Armaan Sood. Full profile to be added by the admin.",
    order: 1,
  },
];

type SeedCourse = {
  slug: string;
  title: string;
  category: (typeof SEED_CATEGORIES)[number]["slug"];
  description: string;
  highlights: string[];
  subjects: string[];
  price: number;
  mrp: number | null;
  durationText: string;
  order: number;
  batch: { name: string; startDate: string };
};

const commonHighlights = [
  "Live interactive classes on Google Meet",
  "Chapter-wise and full-length online tests",
  "Instant results with performance analysis",
  "Downloadable study material",
];

export const SEED_COURSES: SeedCourse[] = [
  {
    slug: "pau-cet-complete-course-2027", title: "PAU CET Complete Course 2027", category: "pau-cet",
    description: "Complete preparation for PAU CET 2027 covering the full syllabus with live classes, notes and tests.",
    highlights: commonHighlights, subjects: ["Physics", "Chemistry", "Biology", "Mathematics", "Agriculture"],
    price: 9999, mrp: 14999, durationText: "10 months", order: 1,
    batch: { name: "PAU CET 2027 — Batch A", startDate: "2027-01-15T03:30:00.000Z" },
  },
  {
    slug: "pau-cet-crash-course-2027", title: "PAU CET Crash Course 2027", category: "pau-cet",
    description: "Fast-paced revision of the most important topics with intensive test practice before PAU CET 2027.",
    highlights: commonHighlights, subjects: ["Physics", "Chemistry", "Biology", "Agriculture"],
    price: 3999, mrp: 5999, durationText: "2 months", order: 2,
    batch: { name: "PAU CET 2027 — Crash Batch", startDate: "2027-03-01T03:30:00.000Z" },
  },
  {
    slug: "ppmet-complete-course-2027", title: "PPMET Complete Course 2027", category: "ppmet",
    description: "Structured preparation for PPMET 2027 with subject-wise live classes and a full test series.",
    highlights: commonHighlights, subjects: ["Physics", "Chemistry", "Biology"],
    price: 9999, mrp: 14999, durationText: "10 months", order: 1,
    batch: { name: "PPMET 2027 — Batch A", startDate: "2027-01-20T03:30:00.000Z" },
  },
  {
    slug: "university-entrance-foundation-2027", title: "University Entrance Foundation Course 2027", category: "university-entrance",
    description: "Strong foundations for university entrance examinations with concept-focused classes and practice.",
    highlights: commonHighlights, subjects: ["Physics", "Chemistry", "Biology", "Mathematics", "English"],
    price: 7999, mrp: 11999, durationText: "8 months", order: 1,
    batch: { name: "University Entrance 2027 — Batch A", startDate: "2027-02-01T03:30:00.000Z" },
  },
  {
    slug: "agriculture-exams-complete-course-2027", title: "Agriculture Competitive Exams Complete Course 2027", category: "agriculture-exams",
    description: "Comprehensive preparation for agriculture competitive examinations including agriculture, English and general knowledge.",
    highlights: commonHighlights, subjects: ["Agriculture", "English", "General Knowledge"],
    price: 8999, mrp: 12999, durationText: "9 months", order: 1,
    batch: { name: "Agriculture Exams 2027 — Batch A", startDate: "2027-02-10T03:30:00.000Z" },
  },
];

export const SEED_FAQS = [
  { category: "Admissions", order: 1, question: "How do I enrol in a course?",
    answer: "Create a free account, open the course you want, choose a batch and pay online through Razorpay. Your course is activated automatically as soon as the payment is confirmed." },
  { category: "Admissions", order: 2, question: "Can I pay by bank transfer instead of online?",
    answer: "Yes. Contact our team on WhatsApp for bank details. Once we verify your payment, we will activate your course manually." },
  { category: "Courses", order: 3, question: "How long can I access my course?",
    answer: "Courses are valid for one year from the date of activation unless a different validity is mentioned on the course page." },
  { category: "Classes", order: 4, question: "How are live classes conducted?",
    answer: "Live classes are held on Google Meet. Enrolled students see the class schedule and a Join button on their dashboard shortly before each class starts." },
  { category: "Tests", order: 5, question: "How do online tests work?",
    answer: "Tests are taken directly on the Aimers website in a real exam-style interface with a timer, question palette and mark-for-review. Your score is shown immediately after you submit." },
  { category: "Payments", order: 6, question: "Will I receive a receipt for my payment?",
    answer: "Yes. A receipt is available in the Payment History section of your dashboard for every successful payment." },
  { category: "Support", order: 7, question: "How do I contact the Aimers team?",
    answer: "Use the WhatsApp button on any page, or send us an enquiry from the Contact page. We usually reply within one working day." },
];
