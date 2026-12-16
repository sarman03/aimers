import Link from "next/link";
import { Plus } from "lucide-react";
import { Flash } from "@/components/admin/flash";
import { PageHeader } from "@/components/admin/page-header";
import { Table, Td, Th } from "@/components/admin/table";
import { ButtonLink } from "@/components/ui/button";
import { listAnnouncementsAdmin, type AnnouncementRow } from "@/lib/admin/content/announcements";
import { istDateTime } from "@/lib/admin/dates";
import { requireRole } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export const instant = false;

const AUDIENCE: Record<AnnouncementRow["audience"], string> = { public: "Website", all_students: "All students", batches: "Chosen batches" };
const STATE: Record<AnnouncementRow["state"], { label: string; className: string }> = {
  live: { label: "Showing", className: "bg-emerald-50 text-emerald-800" },
  scheduled: { label: "Scheduled", className: "bg-gold-50 text-gold-700" },
  expired: { label: "Ended", className: "bg-slate-100 text-slate-700" },
};

export default async function AnnouncementsPage({ searchParams }: PageProps<"/admin/announcements">) {
  await requireRole(["admin"], "/admin/announcements");
  const rows = await listAnnouncementsAdmin();
  return (
    <>
      <PageHeader
        title="Announcements"
        description="The newest showing website announcement (pinned first) appears in the bar at the top of every public page."
        action={<ButtonLink href="/admin/announcements/new"><Plus className="h-4 w-4" aria-hidden /> New announcement</ButtonLink>}
      />
      <Flash searchParams={searchParams} />
      <Table caption="Announcements" head={<><Th>Title</Th><Th>Audience</Th><Th>From</Th><Th>Status</Th></>}>
        {rows.map((a) => (
          <tr key={a.id}>
            <Td>
              <Link href={`/admin/announcements/${a.id}`} className="font-semibold underline-offset-2 hover:underline">{a.title}</Link>
              {a.pinned && <span className="ml-2 text-xs font-bold uppercase tracking-wider text-gold-700">Pinned</span>}
            </Td>
            <Td className="text-slate-600">{AUDIENCE[a.audience]}</Td>
            <Td className="whitespace-nowrap text-slate-600">{formatDateTime(istDateTime(a.publishAt).toISOString())}</Td>
            <Td><span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold", STATE[a.state].className)}>{STATE[a.state].label}</span></Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
