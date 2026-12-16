import { Flash } from "@/components/admin/flash";
import { PageHeader } from "@/components/admin/page-header";
import { MaterialFiltersForm, Pager, StaffMaterialsTable, filtersHref, readMaterialFilters } from "@/components/materials/staff-materials";
import { ButtonLink } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { listMaterialsForStaff, materialFormOptions } from "@/lib/materials/materials";

export const instant = false;

const BASE = "/admin/materials";
const NOTICES: Record<string, string> = {
  forbidden: "That material isn't for one of your batches.",
  not_found: "That material no longer exists.",
};

export default async function MaterialsPage({ searchParams }: PageProps<"/admin/materials">) {
  const user = await requireRole(["admin"], BASE);
  const actor = { id: user.id, role: user.role };
  const sp = await searchParams;
  const filters = readMaterialFilters(sp);
  const notice = typeof sp.notice === "string" ? NOTICES[sp.notice] : undefined;
  const [{ rows, total, pageSize }, options] = await Promise.all([listMaterialsForStaff(actor, filters), materialFormOptions(actor)]);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <>
      <Flash searchParams={searchParams} />
      {notice && <p role="status" className="mb-4 rounded-xl border border-gold-300 bg-gold-50 p-4 text-sm font-semibold text-navy-900">{notice}</p>}
      <PageHeader title="Study materials" description="PDF notes, practice papers and previous years’ papers. Students in a material’s batches can download it while their enrolment is active." action={<ButtonLink href={`${BASE}/new`}>Upload material</ButtonLink>} />
      <MaterialFiltersForm base={BASE} filters={filters} subjects={options.subjects} batches={options.batches} />
      <StaffMaterialsTable rows={rows} base={BASE} emptyText="Upload a PDF to share it with a batch." />
      <Pager page={filters.page ?? 1} pages={pages} href={(p) => filtersHref(BASE, filters, p)} />
    </>
  );
}
