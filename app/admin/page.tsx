import { BookOpen, CalendarClock, Inbox, LayoutTemplate, Receipt, Users } from "lucide-react";
import { ComingSoonGrid } from "@/components/dashboard/coming-soon-grid";
import { requireRole } from "@/lib/auth/session";

// The page reads the session to guard the route; see the layout.
export const instant = false;

export default async function AdminHome() {
  const user = await requireRole(["admin"], "/admin");
  return (
    <>
      <h1 className="text-3xl font-extrabold">Welcome, {user.name.split(" ")[0]}</h1>
      <p className="mt-2 text-slate-600">Manage Aimers from here. These sections arrive in the next build steps.</p>
      <ComingSoonGrid
        items={[
          { title: "Courses & batches", description: "Catalogue, prices and batches.", icon: BookOpen },
          { title: "Students", description: "Accounts, enrolments and consent.", icon: Users },
          { title: "Payments", description: "Online and offline payments.", icon: Receipt },
          { title: "Live classes", description: "Schedule classes and Meet links.", icon: CalendarClock },
          { title: "Website content", description: "Homepage, FAQs and resources.", icon: LayoutTemplate },
          { title: "Enquiries", description: "Admission and course enquiries.", icon: Inbox },
        ]}
      />
    </>
  );
}
