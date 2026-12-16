import { DashboardNav } from "./dashboard-nav";

const ITEMS = [
  { href: "/student", label: "Home" },
  { href: "/student/courses", label: "My courses" },
  { href: "/student/payments", label: "Payments" },
];

export function StudentNav() {
  return <DashboardNav label="Student" items={ITEMS} />;
}
