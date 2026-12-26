import type { NavItem } from "./dashboard-frame";

export const TEACHER_NAV: NavItem[] = [
  { href: "/teacher", label: "Home", icon: "home" },
  { href: "/teacher/courses", label: "My courses", icon: "courses" },
  { href: "/teacher/calendar", label: "Calendar", icon: "calendar" },
  { href: "/teacher/study-plan", label: "Study plan", icon: "plan" },
  { href: "/teacher/classes", label: "Classes", icon: "classes" },
  { href: "/teacher/lectures", label: "Recorded lectures", icon: "lectures" },
  { href: "/teacher/materials", label: "Study material", icon: "materials" },
  { href: "/teacher/questions", label: "Question bank", icon: "questions" },
  { href: "/teacher/test-series", label: "Test series", icon: "series" },
  { href: "/teacher/tests", label: "Chapter tests", icon: "tests" },
  { href: "/teacher/reports", label: "Reports", icon: "reports" },
  { href: "/teacher/settings", label: "Settings", icon: "settings" },
];
