import Link from "next/link";
import { redirect } from "next/navigation";
import { MaterialViewer } from "@/components/materials/material-viewer";
import { requireRole } from "@/lib/auth/session";
import { requestNow } from "@/lib/classes/status";
import { formatDate } from "@/lib/format";
import { canOpen, materialHeading } from "@/lib/materials/access";

export const instant = false;

export default async function StudentMaterialPage({ params }: PageProps<"/student/materials/[id]">) {
  const { id } = await params;
  const user = await requireRole(["student"], `/student/materials/${id}`);
  const now = new Date(requestNow());
  const d = await canOpen(user, id, now);
  if (!d.ok) redirect(`/student/materials?notice=${d.reason}`);
  const m = await materialHeading(id);
  if (!m) redirect("/student/materials?notice=not_found");
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-slate-600 [overflow-wrap:anywhere] print:hidden">
        <Link href="/student/materials" className="font-semibold text-navy-800 underline-offset-4 hover:underline">Study material</Link> / {m.title}
      </nav>
      <h1 className="text-2xl font-extrabold sm:text-3xl [overflow-wrap:anywhere] print:hidden">{m.title}</h1>
      <p className="mt-1 text-sm text-slate-600 print:hidden">{[m.typeLabel, m.subject, m.chapter].filter(Boolean).join(" › ")}</p>
      {m.description && <p className="mt-2 max-w-prose whitespace-pre-line text-sm text-slate-700 print:hidden">{m.description}</p>}
      <MaterialViewer materialId={id} title={m.title} watermark={[user.name, `${user.email} · ${formatDate(now.toISOString())}`]} />
    </>
  );
}
