"use client";

import { saveSubject } from "@/app/admin/subjects/actions";
import { CheckboxGroup, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { SubjectRow } from "@/lib/admin/catalog/subjects";

export function SubjectForm({ initial, categories }: { initial?: SubjectRow; categories: { value: string; label: string }[] }) {
  const { state, pending, fe, formProps } = useAdminAction(saveSubject);
  return (
    <form {...formProps} className="grid max-w-2xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
      <FormAlert state={state} />
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <TextField name="name" label="Subject name" defaultValue={initial?.name} required error={fe.name} />
      <CheckboxGroup name="examCategories" legend="Exam categories" options={categories} defaultValues={initial?.examCategoryIds} error={fe.examCategories} />
      <div><SubmitButton pending={pending}>{initial ? "Save subject" : "Create subject"}</SubmitButton></div>
    </form>
  );
}
