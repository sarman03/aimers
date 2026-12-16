"use client";

import { saveFaculty } from "@/app/admin/faculty/actions";
import { CheckboxField, NumberField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { ImageField } from "@/components/admin/image-field";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { FacultyRow } from "@/lib/admin/catalog/faculty";

export function FacultyForm({ initial }: { initial?: FacultyRow }) {
  const { state, pending, fe, formProps } = useAdminAction(saveFaculty);
  return (
    <form {...formProps} className="grid max-w-3xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-2 sm:p-6">
      <div className="sm:col-span-2"><FormAlert state={state} /></div>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <ImageField name="photo" label="Photo" current={initial?.photo ?? null} error={fe.photo} hint="Square photos look best. JPG, PNG or WebP, up to 4 MB." />
      <div className="hidden sm:block" />
      <TextField name="name" label="Full name" defaultValue={initial?.name} required error={fe.name} />
      <TextField name="slug" label="Web address (slug)" defaultValue={initial?.slug} error={fe.slug} hint="Leave blank to make one from the name." />
      <TextField name="title" label="Title" defaultValue={initial?.title} error={fe.title} hint="e.g. Senior Biology Faculty" />
      <TextField name="qualifications" label="Qualifications" defaultValue={initial?.qualifications} error={fe.qualifications} />
      <TextField name="university" label="University" defaultValue={initial?.university} error={fe.university} />
      <TextField name="specialisation" label="Specialisation" defaultValue={initial?.specialisation} error={fe.specialisation} />
      <TextField name="experience" label="Experience" defaultValue={initial?.experience} error={fe.experience} hint="e.g. 8 years" />
      <TextField name="subjectsAtAimers" label="Subjects at Aimers" defaultValue={initial?.subjectsAtAimers.join(", ")} error={fe.subjectsAtAimers} hint="Separate with commas." />
      <TextArea className="sm:col-span-2" name="background" label="Background" defaultValue={initial?.background} rows={2} error={fe.background} />
      <TextArea className="sm:col-span-2" name="bio" label="Biography" defaultValue={initial?.bio} rows={6} error={fe.bio} />
      <NumberField name="order" label="Display order" defaultValue={initial?.order ?? 0} min={0} max={9999} error={fe.order} />
      <CheckboxField name="isPublished" label="Published (visible on the website)" defaultChecked={initial?.isPublished ?? true} />
      <div className="sm:col-span-2"><SubmitButton pending={pending}>{initial ? "Save changes" : "Create profile"}</SubmitButton></div>
    </form>
  );
}
