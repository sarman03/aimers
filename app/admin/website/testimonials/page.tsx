import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { StatusPill, Table, Td, Th } from "@/components/admin/table";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { listTestimonialsAdmin } from "@/lib/admin/content/testimonials";
import { SUPPORT_LABELS } from "@/lib/content/types";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function TestimonialsAdminPage() {
  await requireRole(["admin"], "/admin/website/testimonials");
  const rows = await listTestimonialsAdmin();
  return (
    <>
      <PageHeader
        title="Testimonials"
        description="Student ranks and messages for the homepage and the Results page. Each one stays hidden until the student has agreed."
        action={<ButtonLink href="/admin/website/testimonials/new"><Plus className="h-4 w-4" aria-hidden /> Add testimonial</ButtonLink>}
      />
      <Table caption="Testimonials" head={<><Th>Student</Th><Th>Exam</Th><Th>Result</Th><Th>Took</Th><Th>Consent</Th><Th>Status</Th></>}>
        {rows.map((t) => (
          <tr key={t.id}>
            <Td>
              <span className="flex items-center gap-3">
                <Avatar name={t.studentName} photo={t.photo} size={40} />
                <Link href={`/admin/website/testimonials/${t.id}`} className="font-semibold underline-offset-2 hover:underline">{t.studentName}</Link>
              </span>
            </Td>
            <Td>{t.exam} {t.year}</Td>
            <Td className="text-slate-600">{[t.rank !== null && `Rank ${t.rank}`, t.achievement].filter(Boolean).join(" · ") || "Message"}</Td>
            <Td className={t.support ? "text-slate-600" : "text-slate-500"}>{t.support ? SUPPORT_LABELS[t.support] : "Not recorded"}</Td>
            <Td><StatusPill on={t.consentRecorded} onLabel="Recorded" offLabel="Missing" /></Td>
            <Td><StatusPill on={t.isPublished} onLabel="On the website" offLabel="Hidden" /></Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
