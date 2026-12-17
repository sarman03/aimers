import { DashboardNav } from "./dashboard-nav";

const ITEMS = [
  { href: "/student", label: "Home" },
  { href: "/student/courses", label: "My courses" },
  { href: "/student/classes", label: "Classes" },
  { href: "/student/tests", label: "Tests" },
  { href: "/student/performance", label: "Performance" },
  { href: "/student/materials", label: "Study material" },
  { href: "/student/announcements", label: "Announcements" },
  { href: "/student/payments", label: "Payments" },
  { href: "/student/support", label: "Support" },
];

export function StudentNav() {
  return <DashboardNav label="Student" items={ITEMS} />;
}
