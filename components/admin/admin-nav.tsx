import { DashboardNav } from "@/components/dashboard/dashboard-nav";

const ITEMS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/students", label: "Students" },
  { href: "/admin/payments", label: "Payments" },
  { href: "/admin/classes", label: "Live classes" },
  { href: "/admin/materials", label: "Study materials" },
  { href: "/admin/questions", label: "Question bank" },
  { href: "/admin/tests", label: "Tests" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/teachers", label: "Teachers" },
  { href: "/admin/exam-categories", label: "Exam categories" },
  { href: "/admin/subjects", label: "Subjects" },
  { href: "/admin/courses", label: "Courses" },
  { href: "/admin/faculty", label: "Faculty" },
  { href: "/admin/website", label: "Website" },
  { href: "/admin/announcements", label: "Announcements" },
  { href: "/admin/enquiries", label: "Enquiries" },
  { href: "/admin/feedback", label: "Feedback" },
];

export function AdminNav() {
  return <DashboardNav label="Admin" items={ITEMS} />;
}
