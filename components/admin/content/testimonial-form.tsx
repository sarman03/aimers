"use client";

import { saveTestimonial } from "@/app/admin/website/testimonials/actions";
import { CheckboxField, NumberField, SelectField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { ImageField } from "@/components/admin/image-field";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { SUPPORT_LABELS } from "@/lib/content/types";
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
      <div className="sm:col-span-2">
        <ImageField name="screenshot" label="Screenshot of the message (optional)" current={initial?.screenshot ?? null} error={fe.screenshot} hint="Opens from “See original”. Crop it to this student's message: no sidebar, other names or phone numbers." />
      </div>
      <TextField name="studentName" label="Student name" defaultValue={initial?.studentName} required error={fe.studentName} hint="Shown on the website. A first name is enough." />
      <TextField name="exam" label="Exam" defaultValue={initial?.exam} required error={fe.exam} hint="e.g. PAU CET" />
      <NumberField name="year" label="Year" defaultValue={initial?.year ?? null} min={2000} max={2100} required error={fe.year} />
      <TextField name="achievement" label="Note beside the result (optional)" defaultValue={initial?.achievement} error={fe.achievement} hint="e.g. SC category. Always add it when the rank is within a category." />
      <NumberField name="rank" label="Rank (optional)" defaultValue={initial?.rank} min={1} max={999999} error={fe.rank} />
      <SelectField name="support" label="What they took with Aimers" options={Object.entries(SUPPORT_LABELS).map(([value, label]) => ({ value, label }))} defaultValue={initial?.support} clearable placeholder="Not recorded" error={fe.support} hint="Shown as a label on their result." />
      <NumberField name="previousRank" label="Earlier rank (optional)" defaultValue={initial?.previousRank} min={1} max={999999} error={fe.previousRank} hint="Shows the improvement, e.g. 1152 → 35." />
      <TextField name="previousExam" label="Exam of the earlier rank" defaultValue={initial?.previousExam} error={fe.previousExam} />
      <TextArea className="sm:col-span-2" name="quote" label="Quote" defaultValue={initial?.quote} rows={4} error={fe.quote} hint="Their own words, in their own language. Use … where you leave something out." />
      <TextArea className="sm:col-span-2" name="quoteEnglish" label="In English (optional)" defaultValue={initial?.quoteEnglish} rows={3} error={fe.quoteEnglish} />
      <TextArea className="sm:col-span-2" name="adminNote" label="Private note (optional)" defaultValue={initial?.adminNote} rows={2} error={fe.adminNote} hint="Only admins see this, e.g. which chat it came from." />
      <NumberField name="order" label="Display order" defaultValue={initial?.order ?? 0} min={0} max={9999} error={fe.order} hint="Lower numbers come first." />
      <div className="grid content-end gap-1 sm:col-span-2">
        <CheckboxField name="consentRecorded" label="Consent to publish is recorded" defaultChecked={initial?.consentRecorded} hint="Written consent from the student (or a guardian, if under 18) to show their name, message and result." />
        {fe.consentRecorded && <p role="alert" className="text-sm text-red-700">{fe.consentRecorded}</p>}
        <CheckboxField name="isPublished" label="Show on the website" defaultChecked={initial?.isPublished} hint="Appears on the homepage and the Results page." />
      </div>
      <div className="sm:col-span-2"><SubmitButton pending={pending}>{initial ? "Save changes" : "Add testimonial"}</SubmitButton></div>
    </form>
  );
}
