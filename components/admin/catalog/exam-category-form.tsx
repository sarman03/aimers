"use client";

import { saveExamCategory } from "@/app/admin/exam-categories/actions";
import { CheckboxField, NumberField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { ExamCategoryRow } from "@/lib/admin/catalog/exam-categories";

export function ExamCategoryForm({ initial }: { initial?: ExamCategoryRow }) {
  const { state, pending, fe, formProps } = useAdminAction(saveExamCategory);
  return (
    <form {...formProps} className="grid max-w-2xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
      <FormAlert state={state} />
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <TextField name="name" label="Name" defaultValue={initial?.name} required error={fe.name} />
      <TextField name="shortName" label="Short name" defaultValue={initial?.shortName} required error={fe.shortName} hint="Shown on course cards, e.g. PAU CET." />
      <TextField name="slug" label="Web address (slug)" defaultValue={initial?.slug} error={fe.slug} hint="Leave blank to make one from the name. Changing it breaks old links." />
      <TextArea name="description" label="Description" defaultValue={initial?.description} error={fe.description} />
      <NumberField name="order" label="Display order" defaultValue={initial?.order ?? 0} min={0} max={9999} error={fe.order} hint="Lower numbers appear first." />
      <CheckboxField name="isPublished" label="Published (visible on the website)" defaultChecked={initial?.isPublished ?? true} />
      <div><SubmitButton pending={pending}>{initial ? "Save changes" : "Create category"}</SubmitButton></div>
    </form>
  );
}
