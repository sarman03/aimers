"use client";

import { saveFaq } from "@/app/admin/website/faqs/actions";
import { CheckboxField, NumberField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { FaqRow } from "@/lib/admin/content/faqs";

export function FaqForm({ initial }: { initial?: FaqRow }) {
  const { state, pending, fe, formProps } = useAdminAction(saveFaq);
  return (
    <form {...formProps} className="grid max-w-2xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
      <FormAlert state={state} />
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <TextField name="question" label="Question" defaultValue={initial?.question} required error={fe.question} />
      <TextArea name="answer" label="Answer" defaultValue={initial?.answer} rows={5} required error={fe.answer} />
      <TextField name="category" label="Category" defaultValue={initial?.category ?? "General"} error={fe.category} hint='Questions are grouped by category, e.g. "Courses", "Payments".' />
      <NumberField name="order" label="Display order" defaultValue={initial?.order ?? 0} min={0} max={9999} error={fe.order} />
      <CheckboxField name="isPublished" label="Published (visible on the website)" defaultChecked={initial?.isPublished ?? true} />
      <div><SubmitButton pending={pending}>{initial ? "Save changes" : "Add FAQ"}</SubmitButton></div>
    </form>
  );
}
