import { TestimonialForm } from "@/components/admin/content/testimonial-form";
import { PageHeader } from "@/components/admin/page-header";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function NewTestimonialPage() {
  await requireRole(["admin"], "/admin/website/testimonials/new");
  return (
    <>
      <PageHeader title="Add testimonial" />
      <TestimonialForm />
    </>
  );
}
