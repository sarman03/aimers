"use client";

import { saveTestimonial } from "@/app/admin/website/testimonials/actions";
import { CheckboxField, NumberField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { ImageField } from "@/components/admin/image-field";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { TestimonialRow } from "@/lib/admin/content/testimonials";

export function TestimonialForm({ initial }: { initial?: TestimonialRow }) {
  const { state, pending, fe, formProps } = useAdminAction(saveTestimonial);
  return (
    <form {...formProps} className="grid max-w-3xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-2 sm:p-6">
      <div className="sm:col-span-2"><FormAlert state={state} /></div>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <div className="sm:col-span-2">
        <ImageField name="photo" label="Photo (optional)" current={initial?.photo ?? null} error={fe.photo} hint="Only with the student's consent. JPG, PNG or WebP, up to 4 MB." />
      </div>
      <TextField name="studentName" label="Student name" defaultValue={initial?.studentName} required error={fe.studentName} />
      <TextField name="exam" label="Exam" defaultValue={initial?.exam} required error={fe.exam} hint="e.g. PAU CET" />
      <NumberField name="year" label="Year" defaultValue={initial?.year ?? null} min={2000} max={2100} required error={fe.year} />
      <TextField name="achievement" label="Rank or score (optional)" defaultValue={initial?.achievement} error={fe.achievement} />
      <TextArea className="sm:col-span-2" name="quote" label="Quote" defaultValue={initial?.quote} rows={4} required error={fe.quote} />
      <NumberField name="order" label="Display order" defaultValue={initial?.order ?? 0} min={0} max={9999} error={fe.order} />
      <div className="grid content-end gap-1 sm:col-span-2">
        <CheckboxField name="consentRecorded" label="Consent to publish is recorded" defaultChecked={initial?.consentRecorded} hint="Written consent from the student (or a guardian, if under 18) to show their name, photo and result." />
        {fe.consentRecorded && <p role="alert" className="text-sm text-red-700">{fe.consentRecorded}</p>}
        <CheckboxField name="isPublished" label="Ready to publish" defaultChecked={initial?.isPublished} hint="Testimonials are not shown on the website yet; ticked ones will appear once results go public." />
      </div>
      <div className="sm:col-span-2"><SubmitButton pending={pending}>{initial ? "Save changes" : "Add testimonial"}</SubmitButton></div>
    </form>
  );
}
