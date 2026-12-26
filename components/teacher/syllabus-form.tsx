"use client";

import { TextArea } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { saveSyllabusAction } from "@/app/teacher/courses/actions";
import { formatTopics, syllabusField } from "@/lib/admin/catalog/syllabus";

/** The syllabus of the teacher's own subjects in one course: a box per subject, one topic per line. */
export function SyllabusForm({ courseId, courseTitle, subjects }: { courseId: string; courseTitle: string; subjects: { subjectId: string; name: string; items: string[] }[] }) {
  const { state, pending, fe, formProps } = useAdminAction(saveSyllabusAction);
  return (
    <form {...formProps} aria-label={`Syllabus for ${courseTitle}`} className="grid gap-4">
      <FormAlert state={state} />
      <input type="hidden" name="courseId" value={courseId} />
      <p className="text-sm text-slate-600">Write one topic per line. The course page on the website shows them under each subject.</p>
      {subjects.map((s) => (
        <TextArea key={s.subjectId} name={syllabusField(s.subjectId)} label={`${s.name} syllabus`} defaultValue={formatTopics(s.items)} rows={8} hint="One chapter per line, without titles or notes. Put Class 11 and Class 12 on lines of their own to group them. The course page adds the numbers." error={fe[syllabusField(s.subjectId)]} />
      ))}
      <div><SubmitButton pending={pending}>Save syllabus</SubmitButton></div>
    </form>
  );
}
