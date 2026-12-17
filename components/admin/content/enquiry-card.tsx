"use client";

import { Mail, Phone } from "lucide-react";
import { saveEnquiry } from "@/app/admin/enquiries/actions";
import { SelectField, TextArea } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { EnquiryRow } from "@/lib/admin/content/enquiries";
import { ENQUIRY_PURPOSE_LABELS } from "@/lib/enquiries/purposes";
import { formatDateTime } from "@/lib/format";
import { buildWhatsAppLink } from "@/lib/whatsapp";
import { WhatsAppIcon } from "@/components/brand/whatsapp-icon";

const STATUS_OPTIONS = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "closed", label: "Closed" },
];
const linkClass = "inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-navy-900 hover:bg-navy-50";

export function EnquiryCard({ enquiry: e }: { enquiry: EnquiryRow }) {
  const { state, pending, fe, formProps } = useAdminAction(saveEnquiry);
  return (
    <article className="rounded-2xl border border-navy-100 bg-white p-5" aria-labelledby={`enq-${e.id}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={`enq-${e.id}`} className="text-lg font-bold">{e.name}</h2>
        <p className="text-sm text-slate-600">
          {ENQUIRY_PURPOSE_LABELS[e.purpose]} · <time dateTime={e.createdAt}>{formatDateTime(e.createdAt)}</time>
        </p>
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        <a href={`tel:${e.mobile.replace(/\s/g, "")}`} className={linkClass}><Phone className="h-4 w-4" aria-hidden /> {e.mobile}</a>
        <a href={buildWhatsAppLink(e.mobile, `Hello ${e.name}, this is Aimers replying to your enquiry.`)} target="_blank" rel="noopener noreferrer" className={linkClass}>
          <WhatsAppIcon className="h-4 w-4" /> WhatsApp
        </a>
        {e.email && <a href={`mailto:${e.email}`} className={linkClass}><Mail className="h-4 w-4" aria-hidden /> {e.email}</a>}
      </div>
      {e.message && <p className="mt-3 whitespace-pre-line rounded-xl bg-navy-50/60 p-3 text-sm text-navy-900">{e.message}</p>}
      <form {...formProps} className="mt-4 grid gap-3 sm:grid-cols-[12rem_1fr_auto] sm:items-end">
        <input type="hidden" name="id" value={e.id} />
        <SelectField name="status" label="Status" options={STATUS_OPTIONS} defaultValue={e.status} error={fe.status} />
        <TextArea name="adminNote" label="Note (only admins see this)" defaultValue={e.adminNote} rows={1} error={fe.adminNote} />
        <SubmitButton pending={pending} size="sm">Save</SubmitButton>
        <div className="sm:col-span-3"><FormAlert state={state} /></div>
      </form>
    </article>
  );
}
