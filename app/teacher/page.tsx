import { ClipboardCheck, FileText, Library, Users } from "lucide-react";
import { ComingSoonGrid } from "@/components/dashboard/coming-soon-grid";
import { requireRole } from "@/lib/auth/session";

// The page reads the session to guard the route; see the layout.
export const instant = false;

export default async function TeacherHome() {
  const user = await requireRole(["teacher"], "/teacher");
  return (
    <>
      <h1 className="text-3xl font-extrabold">Welcome, {user.name.split(" ")[0]}</h1>
      <p className="mt-2 text-slate-600">Your teaching tools will appear here as they are built.</p>
      <ComingSoonGrid
        items={[
          { title: "My batches", description: "Batches you teach and their students.", icon: Users },
          { title: "Question bank", description: "Add and organise questions.", icon: Library },
          { title: "Study material", description: "Upload notes and papers.", icon: FileText },
          { title: "Tests", description: "Build and review tests.", icon: ClipboardCheck },
        ]}
      />
    </>
  );
}
