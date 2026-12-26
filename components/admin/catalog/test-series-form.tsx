"use client";

import { saveTestSeriesAction } from "@/app/admin/test-series/actions";
import { CheckboxField, CheckboxGroup, NumberField, SelectField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { ImageField } from "@/components/admin/image-field";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { TestSeriesRow } from "@/lib/admin/catalog/test-series";

type Opt = { value: string; label: string };

export function TestSeriesForm({ initial, categories, courses }: { initial?: TestSeriesRow; categories: Opt[]; courses: Opt[] }) {
  const { state, pending, fe, formProps } = useAdminAction(saveTestSeriesAction);
  return (
    <form {...formProps} className="grid max-w-3xl gap-5 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-2 sm:p-6">
      <div className="sm:col-span-2"><FormAlert state={state} /></div>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <TextField className="sm:col-span-2" name="title" label="Title" defaultValue={initial?.title} required error={fe.title} placeholder="PPMET & Nursing Test Series 2027" />
      <SelectField name="examCategory" label="Exam category" options={categories} defaultValue={initial?.examCategoryId} required error={fe.examCategory} />
      <TextField name="slug" label="Web address (slug)" defaultValue={initial?.slug} error={fe.slug} hint="Leave blank to make one from the title. Changing it breaks old links." />
      <div className="sm:col-span-2">
        <CheckboxGroup name="includedIn" legend="Included in these courses" options={courses} defaultValues={initial?.includedIn.map((c) => c.id)} error={fe.includedIn} />
        <p className="mt-1 text-xs text-slate-600">Students of a ticked course get this series as part of the course, for as long as their course lasts.</p>
      </div>
      <TextArea className="sm:col-span-2" name="description" label="Short description" defaultValue={initial?.description} rows={3} error={fe.description} />
      <TextArea className="sm:col-span-2" name="highlights" label="What is included" defaultValue={initial?.highlights.join("\n")} rows={5} error={fe.highlights} hint="One per line, up to 12. For example: Chapter-wise tests, Full-length tests." />
      <div className="sm:col-span-2">
        <ImageField name="thumbnail" label="Banner (optional)" current={initial?.thumbnail ?? null} error={fe.thumbnail} hint="Wide images (16:9) work best. Shown on the test series card and its details page." />
      </div>
      <NumberField name="validityDays" label="Access length (days)" defaultValue={initial?.validityDays ?? 365} min={1} max={3650} error={fe.validityDays} hint="Used when you record a payment for this series, and shown on the website." />
      <NumberField name="price" label="Fee (₹, optional)" defaultValue={initial?.price || null} min={0} error={fe.price} hint="For your records. Not shown on the website." />
      <NumberField name="order" label="Display order" defaultValue={initial?.order ?? 0} min={0} max={9999} error={fe.order} />
      <div className="grid content-end"><CheckboxField name="isPublished" label="Published (visible on the website)" defaultChecked={initial?.isPublished ?? false} /></div>
      <div className="sm:col-span-2"><SubmitButton pending={pending}>{initial ? "Save test series" : "Create test series"}</SubmitButton></div>
    </form>
  );
}
