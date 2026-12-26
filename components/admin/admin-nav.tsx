import type { NavItem } from "@/components/dashboard/dashboard-frame";

/** Grouped so the sections stay scannable in the sidebar. Tests click them by name. */
export const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Overview", icon: "home" },
  { href: "/admin/students", label: "Students", icon: "students", group: "People" },
  { href: "/admin/enrolments", label: "Enrolment requests", icon: "requests", group: "People" },
  { href: "/admin/teachers", label: "Teachers", icon: "teachers", group: "People" },
  { href: "/admin/enquiries", label: "Enquiries", icon: "enquiries", group: "People" },
  { href: "/admin/feedback", label: "Feedback", icon: "feedback", group: "People" },
  { href: "/admin/calendar", label: "Calendar", icon: "calendar", group: "Teaching" },
  { href: "/admin/study-plan", label: "Study plan", icon: "plan", group: "Teaching" },
  { href: "/admin/classes", label: "Live classes", icon: "classes", group: "Teaching" },
  { href: "/admin/lectures", label: "Recorded lectures", icon: "lectures", group: "Teaching" },
  { href: "/admin/materials", label: "Study materials", icon: "materials", group: "Teaching" },
  { href: "/admin/questions", label: "Question bank", icon: "questions", group: "Teaching" },
  { href: "/admin/test-series", label: "Test series", icon: "series", group: "Teaching" },
  { href: "/admin/tests", label: "Chapter tests", icon: "tests", group: "Teaching" },
  { href: "/admin/reports", label: "Reports", icon: "reports", group: "Teaching" },
  { href: "/admin/exam-categories", label: "Exam categories", icon: "categories", group: "Catalogue" },
  { href: "/admin/subjects", label: "Subjects", icon: "subjects", group: "Catalogue" },
  { href: "/admin/courses", label: "Courses", icon: "courses", group: "Catalogue" },
  { href: "/admin/website", label: "Website", icon: "website", group: "Website" },
  { href: "/admin/announcements", label: "Announcements", icon: "announcements", group: "Website" },
  { href: "/admin/payments", label: "Payments", icon: "payments", group: "Money" },
];
