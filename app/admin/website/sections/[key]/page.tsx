import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { SectionForm } from "@/components/admin/content/section-form";
import { PageHeader } from "@/components/admin/page-header";
import { getSiteSectionAdmin, isSiteContentKey, SITE_SECTIONS } from "@/lib/admin/content/site-sections";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function SiteSectionPage({ params }: PageProps<"/admin/website/sections/[key]">) {
  const { key } = await params;
  await requireRole(["admin"], `/admin/website/sections/${key}`);
  if (!isSiteContentKey(key)) notFound();
  const meta = SITE_SECTIONS.find((s) => s.key === key)!;
  const data = await getSiteSectionAdmin(key);
  return (
    <>
      <PageHeader
        title={meta.label}
        description={meta.description}
        action={
          <Link href={meta.publicPath} target="_blank" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-gold-700 underline-offset-2 hover:underline">
            View on website <ExternalLink className="h-4 w-4" aria-hidden />
          </Link>
        }
      />
      <SectionForm {...({ sectionKey: key, data } as Parameters<typeof SectionForm>[0])} />
    </>
  );
}
