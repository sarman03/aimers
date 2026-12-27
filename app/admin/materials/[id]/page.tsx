import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteButton } from "@/components/admin/delete-button";
import { MaterialForm } from "@/components/materials/material-form";
import { requireRole } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { getMaterialForStaff, materialFormOptions } from "@/lib/materials/materials";
import { deleteMaterialAction, saveMaterialAction } from "../actions";

export const instant = false;

export default async function MaterialPage({ params }: PageProps<"/admin/materials/[id]">) {
  const { id } = await params;
  const user = await requireRole(["admin"], `/admin/materials/${id}`);
  const actor = { id: user.id, role: user.role };
  const m = await getMaterialForStaff(actor, id);
  if (!m) notFound();
  const options = await materialFormOptions(actor);
  return (
    <>
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
        <Link href="/admin/materials" className="font-semibold text-navy-800 underline-offset-4 hover:underline">Study materials</Link> / {m.title}
      </nav>
      <h1 className="mt-3 text-3xl font-extrabold">{m.title}</h1>
      <p className="mt-2 text-sm text-slate-600">
        {m.typeLabel} · added {formatDate(m.createdAt)} · {m.downloads === 1 ? "opened once" : `opened ${m.downloads} times`} ·{" "}
        <a href={`/api/materials/${m.id}/download`} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center font-semibold text-navy-800 underline underline-offset-4">Open file</a>
      </p>
      <section aria-labelledby="details" className="mt-6">
        <h2 id="details" className="mb-3 text-xl font-bold">Details</h2>
        <MaterialForm action={saveMaterialAction} initial={m} options={options} />
      </section>
      <section aria-labelledby="remove" className="mt-10 max-w-3xl">
        <h2 id="remove" className="text-xl font-bold">Delete</h2>
        <p className="mt-1 text-sm text-slate-600">Removes the material and its file. Students lose access straight away.</p>
        <div className="mt-2"><DeleteButton action={deleteMaterialAction} id={m.id} confirmText={`Delete "${m.title}" and its file?`} /></div>
      </section>
    </>
  );
}
