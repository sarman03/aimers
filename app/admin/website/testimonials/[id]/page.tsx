import { notFound } from "next/navigation";
import { removeTestimonial } from "../actions";
import { TestimonialForm } from "@/components/admin/content/testimonial-form";
import { DeleteButton } from "@/components/admin/delete-button";
import { PageHeader } from "@/components/admin/page-header";
import { getTestimonialAdmin } from "@/lib/admin/content/testimonials";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function EditTestimonialPage({ params }: PageProps<"/admin/website/testimonials/[id]">) {
  const { id } = await params;
  await requireRole(["admin"], `/admin/website/testimonials/${id}`);
  const t = /^[a-f0-9]{24}$/.test(id) ? await getTestimonialAdmin(id) : null;
  if (!t) notFound();
  return (
    <>
      <PageHeader title={t.studentName} description={`${t.exam} ${t.year}`} />
      <TestimonialForm initial={t} />
      <div className="mt-6">
        <DeleteButton action={removeTestimonial} id={t.id} label="Delete testimonial" confirmText={`Delete the testimonial from "${t.studentName}"?`} />
      </div>
    </>
  );
}
