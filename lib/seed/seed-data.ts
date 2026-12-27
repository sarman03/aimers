// Placeholder content for development and first launch. Prices, descriptions and
// batch dates are PLACEHOLDERS for the client to replace from the admin panel.
// Never add testimonials, results or invented faculty here.

export const SEED_CATEGORIES = [
  { slug: "pau-cet", name: "PAU CET & BSET", shortName: "PAU CET & BSET", order: 1, isPublished: true,
    description: "Preparation for the Punjab Agricultural University Common Entrance Test and BSET." },
  { slug: "ppmet", name: "PPMET & Nursing", shortName: "PPMET & Nursing", order: 2, isPublished: true,
    description: "Preparation for the Punjab Pre-Medical Entrance Test and nursing entrance examinations." },
  // Hidden until they have courses; publish them under Admin > Exam categories.
  { slug: "university-entrance", name: "Other University Entrance Examinations", shortName: "University Entrance", order: 3, isPublished: false,
    description: "Preparation for entrance examinations of other universities and institutions." },
  { slug: "agriculture-exams", name: "Agriculture Competitive Examinations", shortName: "Agriculture Exams", order: 4, isPublished: false,
    description: "Preparation for competitive examinations in the agriculture sector." },
] as const;

export const SEED_SUBJECTS = [
  { name: "Physics", categories: ["pau-cet", "ppmet", "university-entrance"] },
  { name: "Chemistry", categories: ["pau-cet", "ppmet", "university-entrance"] },
  { name: "Biology", categories: ["pau-cet", "ppmet", "university-entrance"] },
  { name: "Mathematics", categories: ["pau-cet", "university-entrance"] },
  { name: "Agriculture", categories: ["pau-cet", "agriculture-exams"] },
  { name: "English", categories: ["ppmet", "university-entrance", "agriculture-exams"] },
  { name: "General Knowledge", categories: ["agriculture-exams"] },
  { name: "Nursing", categories: ["ppmet"] },
  { name: "Aptitude", categories: ["ppmet"] },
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

const highlightsFor = (exam: string) => [
  "Live interactive classes on Google Meet",
  "Recorded lectures",
  "Chapter-wise and full-length online tests",
  `${exam}-based practice`,
  "One-on-one live mentorship, with guidance and report reviews",
  "Instant results with performance analysis",
  "Study material to read online",
];

export const SEED_COURSES: SeedCourse[] = [
  {
    slug: "pau-cet-complete-course-2027", title: "PAU CET & BSET Course 2027", category: "pau-cet",
    description: "Complete preparation for PAU CET and BSET 2027 with live classes, recorded lectures, chapter-wise tests and personal mentorship.",
    highlights: highlightsFor("CET"), subjects: ["Physics", "Chemistry", "Biology", "Mathematics"],
    price: 9999, mrp: 14999, durationText: "10 months", order: 1,
    batch: { name: "Fateh Batch 2027", startDate: "2027-01-12T00:00:00+05:30" },
  },
  {
    slug: "ppmet-complete-course-2027", title: "PPMET & Nursing Course 2027", category: "ppmet",
    description: "Complete preparation for PPMET and nursing entrance exams 2027 with live classes, recorded lectures, chapter-wise tests and personal mentorship.",
    highlights: highlightsFor("PPMET"), subjects: ["Physics", "Chemistry", "Biology", "Nursing", "Aptitude", "English"],
    price: 9999, mrp: 14999, durationText: "10 months", order: 1,
    batch: { name: "Fateh Batch 2027", startDate: "2027-01-12T00:00:00+05:30" },
  },
];

export const SEED_FAQS = [
  { category: "Admissions", order: 0, question: "When does Fateh Batch start?",
    answer: "Fateh Batch 2027 launches on 29 December 2026. Classes start on 12 January 2027." },
  { category: "Admissions", order: 0, question: "Who can join Fateh Batch?",
    answer: "Class 12 students, students deciding what to do after Class 12, and droppers preparing for PAU CET, BSET or PPMET 2027. You must be at least 16 years old." },
  { category: "Admissions", order: 0, question: "Is there a limit on seats?",
    answer: "No, there is no seat limit for Fateh Batch." },
  { category: "Admissions", order: 2, question: "When will I know the fee?",
    answer: "Our team tells you the exact fee on WhatsApp before you pay. Creating an account is free." },
  { category: "Payments", order: 6, question: "Can I pay the fee in instalments?",
    answer: "Yes, for courses. You can pay in up to 5 instalments, and the total is a little more than paying at once. Our team agrees the amounts and dates with you on WhatsApp before you pay. Test series are paid for in full." },
  { category: "Classes", order: 4, question: "Where will I see the class days, timings and syllabus?",
    answer: "Your teachers add them. Class days and timings appear in the calendar on your dashboard, and the syllabus appears on the course page." },
  { category: "Classes", order: 4, question: "What does personal mentorship include?",
    answer: "One-on-one live sessions, guidance on your preparation, and a review of your reports to show you what to improve." },
  { category: "Support", order: 7, question: "Do parents get updates?",
    answer: "No, we do not send separate updates to parents at the moment. You can show them your scores and performance on your dashboard." },
  { category: "Courses", order: 3, question: "Which subjects are covered?",
    answer: "The PAU CET & BSET course covers Physics, Chemistry, Biology and Mathematics. The PPMET & Nursing course covers Physics, Chemistry, Biology, Nursing, Aptitude and English." },
  { category: "Courses", order: 3, question: "If I join one course, do I get the others?",
    answer: "Yes. Enrolling in any one course unlocks all current Aimers courses at no extra cost. Their test series are included too." },
  { category: "Courses", order: 3, question: "Can I buy only the test series?",
    answer: "Yes. Choose one on the Test Series page and press Enrol. You get its tests with instant results and analysis. Live classes, recorded lectures and mentorship come with a course." },
  { category: "Courses", order: 3, question: "Can I see how you teach before joining?",
    answer: "Yes. Our Free Resources page has free guidance videos by Armaan Sood, and you don't need an account to watch them." },
  { category: "Classes", order: 4, question: "Are classes live or recorded?",
    answer: "Both. You join live classes on Google Meet, and the course also includes recorded lectures. Not every live class is recorded, so join live whenever you can." },
  { category: "Classes", order: 4, question: "What language are the classes in?",
    answer: "Classes are taught in Hinglish, a mix of Hindi and English." },
  { category: "Tests", order: 5, question: "How will I know if I am improving?",
    answer: "You see your score straight after each test, with your accuracy by subject and chapter." },
  { category: "Admissions", order: 1, question: "How do I enrol in a course?",
    answer: "Create a free account, open the course you want and press Enrol. We open WhatsApp with your details filled in; send the message and our team shares the fee and payment details. Your access is activated once we confirm your payment." },
  { category: "Admissions", order: 2, question: "How do I pay the course fee?",
    answer: "Our team sends you a payment QR on WhatsApp. Once we verify your payment, we activate your course and email you a receipt." },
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
