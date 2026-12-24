import type { NavItem } from "./dashboard-frame";

export const STUDENT_NAV: NavItem[] = [
  { href: "/student", label: "Home", icon: "home" },
  { href: "/student/courses", label: "My courses", icon: "courses" },
  { href: "/student/calendar", label: "Calendar", icon: "calendar" },
  { href: "/student/classes", label: "Classes", icon: "classes" },
  { href: "/student/lectures", label: "Recorded lectures", icon: "lectures" },
  { href: "/student/tests", label: "Tests", icon: "tests" },
  { href: "/student/performance", label: "Performance", icon: "reports" },
  { href: "/student/materials", label: "Study material", icon: "materials" },
  { href: "/student/announcements", label: "Announcements", icon: "announcements" },
  { href: "/student/payments", label: "Payments", icon: "payments" },
  { href: "/student/support", label: "Support", icon: "support" },
  { href: "/student/settings", label: "Settings", icon: "settings" },
];
