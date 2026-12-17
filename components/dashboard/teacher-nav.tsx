import { DashboardNav } from "./dashboard-nav";

const ITEMS = [
  { href: "/teacher", label: "Home" },
  { href: "/teacher/classes", label: "Classes" },
  { href: "/teacher/materials", label: "Study material" },
  { href: "/teacher/questions", label: "Question bank" },
  { href: "/teacher/tests", label: "Tests" },
  { href: "/teacher/reports", label: "Reports" },
];

export function TeacherNav() {
  return <DashboardNav label="Teacher" items={ITEMS} />;
}
