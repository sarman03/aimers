import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { MaterialForm } from "@/components/materials/material-form";
import { requireRole } from "@/lib/auth/session";
import { materialFormOptions } from "@/lib/materials/materials";
import { saveTeacherMaterialAction } from "../actions";

export const instant = false;

export default async function NewMaterialPage() {
  const user = await requireRole(["teacher"], "/teacher/materials/new");
  const options = await materialFormOptions({ id: user.id, role: user.role });
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-slate-600">
        <Link href="/teacher/materials" className="font-semibold text-navy-800 underline-offset-4 hover:underline">Study material</Link> / Upload
      </nav>
      <PageHeader title="Upload material" description="Choose the file first; it uploads while you fill in the details." />
      <MaterialForm action={saveTeacherMaterialAction} options={options} />
    </>
  );
}
