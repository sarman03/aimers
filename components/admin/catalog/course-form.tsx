"use client";

import { saveCourse } from "@/app/admin/courses/actions";
import { CheckboxField, CheckboxGroup, NumberField, SelectField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { ImageField } from "@/components/admin/image-field";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { CourseRow } from "@/lib/admin/catalog/courses";
import { formatSyllabus } from "@/lib/admin/catalog/syllabus";

type Opt = { value: string; label: string };

export function CourseForm({ initial, categories, subjects, faculty }: { initial?: CourseRow; categories: Opt[]; subjects: Opt[]; faculty: Opt[] }) {
  const { state, pending, fe, formProps } = useAdminAction(saveCourse);
  return (
    <form {...formProps} className="grid gap-6">
      <FormAlert state={state} />
      {initial && <input type="hidden" name="id" value={initial.id} />}

      <fieldset className="grid gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-2 sm:p-6">
        <legend className="px-1 text-base font-bold">Basics</legend>
        <TextField className="sm:col-span-2" name="title" label="Course title" defaultValue={initial?.title} required error={fe.title} />
        <TextField name="slug" label="Web address (slug)" defaultValue={initial?.slug} error={fe.slug} hint="Leave blank to make one from the title. Changing it breaks old links." />
        <SelectField name="examCategory" label="Exam category" options={categories} defaultValue={initial?.examCategoryId} required error={fe.examCategory} />
        <TextArea className="sm:col-span-2" name="description" label="Short description" defaultValue={initial?.description} rows={3} error={fe.description} hint="Shown on course cards and at the top of the course page." />
        <div className="sm:col-span-2">
          <ImageField name="thumbnail" label="Cover image (optional)" current={initial?.thumbnail ?? null} error={fe.thumbnail} hint="Wide images (16:9) work best. Without one, the card uses the designed navy cover." />
        </div>
      </fieldset>

      <fieldset className="grid gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-3 sm:p-6">
        <legend className="px-1 text-base font-bold">Price and validity</legend>
        <NumberField name="price" label="Price (₹)" defaultValue={initial?.price} min={0} error={fe.price} hint="For your records. Not shown on the website." />
        <NumberField name="mrp" label="MRP (₹, optional)" defaultValue={initial?.mrp} min={0} error={fe.mrp} hint="For your records. Not shown on the website." />
        <NumberField name="validityDays" label="Validity (days)" defaultValue={initial?.validityDays ?? 365} min={1} max={3650} error={fe.validityDays} />
        <TextField name="durationText" label="Duration" defaultValue={initial?.durationText} error={fe.durationText} hint="e.g. 6 months" />
        <NumberField name="order" label="Display order" defaultValue={initial?.order ?? 0} min={0} max={9999} error={fe.order} />
        <div className="grid content-end">
          <CheckboxField name="isFree" label="Free course" defaultChecked={initial?.isFree} />
        </div>
      </fieldset>

      <fieldset className="grid gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
        <legend className="px-1 text-base font-bold">Content</legend>
        <TextArea name="highlights" label="Highlights" defaultValue={initial?.highlights.join("\n")} rows={5} error={fe.highlights} hint="One per line, up to 12." />
        <TextArea
          name="syllabus"
          label="Syllabus"
          defaultValue={initial ? formatSyllabus(initial.syllabus) : ""}
          rows={10}
          error={fe.syllabus}
          hint='Start each section with "# Title", then one topic per line.'
          placeholder={"# Biology\n- Cell structure\n- Genetics\n\n# Chemistry\n- Mole concept"}
        />
        <CheckboxGroup name="subjects" legend="Subjects" options={subjects} defaultValues={initial?.subjectIds} error={fe.subjects} />
        <CheckboxGroup name="faculty" legend="Faculty" options={faculty} defaultValues={initial?.facultyIds} error={fe.faculty} />
      </fieldset>

      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-navy-100 bg-white p-5">
        <CheckboxField name="isPublished" label="Published (visible on the website)" defaultChecked={initial?.isPublished ?? false} />
        <div className="ml-auto"><SubmitButton pending={pending}>{initial ? "Save course" : "Create course"}</SubmitButton></div>
      </div>
    </form>
  );
}
