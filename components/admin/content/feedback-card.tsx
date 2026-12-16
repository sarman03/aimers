"use client";

import Link from "next/link";
import { Star } from "lucide-react";
import { saveFeedbackAction } from "@/app/admin/feedback/actions";
import { SelectField, TextArea } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { FeedbackRow } from "@/lib/admin/content/feedback";
import { formatDateTime } from "@/lib/format";

const STATUS_OPTIONS = [{ value: "new", label: "New" }, { value: "reviewed", label: "Reviewed" }];

export function FeedbackCard({ item: f }: { item: FeedbackRow }) {
  const { state, pending, fe, formProps } = useAdminAction(saveFeedbackAction);
  const about = [f.course && `Course: ${f.course}`, f.liveClass && `Class: ${f.liveClass}`].filter(Boolean).join(" · ") || "General feedback";
  return (
    <article className="rounded-2xl border border-navy-100 bg-white p-5" aria-labelledby={`fb-${f.id}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={`fb-${f.id}`} className="text-lg font-bold">
          <Link href={`/admin/students/${f.student.id}`} className="underline-offset-4 hover:underline">{f.student.name}</Link>
        </h2>
        <p className="text-sm text-slate-600"><time dateTime={f.createdAt}>{formatDateTime(f.createdAt)}</time></p>
      </div>
      <p className="mt-1 flex items-center gap-0.5" aria-label={`${f.rating} out of 5 stars`}>
        {[1, 2, 3, 4, 5].map((n) => <Star key={n} aria-hidden className={n <= f.rating ? "h-5 w-5 fill-gold-500 text-gold-500" : "h-5 w-5 text-slate-300"} />)}
      </p>
      <p className="mt-2 text-sm font-semibold text-slate-700">{about}</p>
      {f.comment && <p className="mt-2 whitespace-pre-line text-navy-900">{f.comment}</p>}
      <form {...formProps} className="mt-4 grid gap-3 border-t border-navy-100 pt-4 sm:grid-cols-[12rem_1fr_auto] sm:items-end">
        <div className="sm:col-span-3"><FormAlert state={state} /></div>
        <input type="hidden" name="id" value={f.id} />
        <SelectField name="status" label="Status" options={STATUS_OPTIONS} defaultValue={f.status} required error={fe.status} />
        <TextArea name="adminNote" label="Note (admins only)" defaultValue={f.adminNote} rows={1} error={fe.adminNote} />
        <div className="sm:pb-0.5"><SubmitButton pending={pending}>Save</SubmitButton></div>
      </form>
    </article>
  );
}
