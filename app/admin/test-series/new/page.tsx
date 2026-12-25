import { TestSeriesForm } from "@/components/admin/catalog/test-series-form";
import { PageHeader } from "@/components/admin/page-header";
import { examCategoryOptions } from "@/lib/admin/catalog/exam-categories";
import { seriesCourseOptions } from "@/lib/admin/catalog/test-series";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function NewTestSeriesPage() {
  await requireRole(["admin"], "/admin/test-series/new");
  const [categories, courses] = await Promise.all([examCategoryOptions(), seriesCourseOptions()]);
  return (
    <>
      <PageHeader title="New test series" description="It stays hidden from the website until you tick Published. Add its tests after creating it." />
      <TestSeriesForm categories={categories} courses={courses} />
    </>
  );
}
