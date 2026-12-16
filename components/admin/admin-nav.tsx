import { DashboardNav } from "@/components/dashboard/dashboard-nav";

const ITEMS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/students", label: "Students" },
  { href: "/admin/payments", label: "Payments" },
  { href: "/admin/exam-categories", label: "Exam categories" },
  { href: "/admin/subjects", label: "Subjects" },
  { href: "/admin/courses", label: "Courses" },
  { href: "/admin/faculty", label: "Faculty" },
  { href: "/admin/website", label: "Website" },
  { href: "/admin/announcements", label: "Announcements" },
  { href: "/admin/enquiries", label: "Enquiries" },
];

export function AdminNav() {
  return <DashboardNav label="Admin" items={ITEMS} />;
}
