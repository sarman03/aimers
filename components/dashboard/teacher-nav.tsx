import { DashboardNav } from "./dashboard-nav";

const ITEMS = [
  { href: "/teacher", label: "Home" },
  { href: "/teacher/classes", label: "Classes" },
];

export function TeacherNav() {
  return <DashboardNav label="Teacher" items={ITEMS} />;
}
