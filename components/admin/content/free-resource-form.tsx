"use client";

import { saveFreeResource } from "@/app/admin/website/free-resources/actions";
import { CheckboxField, NumberField, SelectField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { FREE_RESOURCE_LABELS } from "@/components/features/public/free-resource-card";
import type { FreeResourceRow } from "@/lib/admin/content/free-resources";
import type { FreeResourceType } from "@/lib/content/types";

const TYPES = Object.entries(FREE_RESOURCE_LABELS).map(([value, label]) => ({ value, label }));

export function FreeResourceForm({ initial }: { initial?: FreeResourceRow }) {
  const { state, pending, fe, formProps } = useAdminAction(saveFreeResource);
  return (
    <form {...formProps} className="grid max-w-2xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
      <FormAlert state={state} />
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <SelectField name="type" label="Type" options={TYPES} defaultValue={initial?.type as FreeResourceType | undefined} required error={fe.type} />
      <TextField name="title" label="Title" defaultValue={initial?.title} required error={fe.title} />
      <TextArea name="description" label="Short description" defaultValue={initial?.description} rows={3} error={fe.description} />
      <TextField name="url" label="Link" defaultValue={initial?.url} required error={fe.url} hint="A YouTube or Google Drive link (https://…), or a page path such as /test-series." />
      <NumberField name="order" label="Display order" defaultValue={initial?.order ?? 0} min={0} max={9999} error={fe.order} />
      <CheckboxField name="isPublished" label="Published (visible on the website)" defaultChecked={initial?.isPublished ?? true} />
      <div><SubmitButton pending={pending}>{initial ? "Save changes" : "Add resource"}</SubmitButton></div>
    </form>
  );
}
