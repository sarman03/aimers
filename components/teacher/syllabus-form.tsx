"use client";

import { TextArea } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { saveSyllabusAction } from "@/app/teacher/courses/actions";

/** The course page's syllabus, as text: "# Section" lines, then one topic per line. */
export function SyllabusForm({ courseId, courseTitle, text }: { courseId: string; courseTitle: string; text: string }) {
  const { state, pending, fe, formProps } = useAdminAction(saveSyllabusAction);
  return (
    <form {...formProps} className="grid gap-3">
      <FormAlert state={state} />
      <input type="hidden" name="courseId" value={courseId} />
      <TextArea
        name="syllabus"
        label={`Syllabus for ${courseTitle}`}
        defaultValue={text}
        rows={12}
        error={fe.syllabus}
        hint='Start each section with "# Title", then one topic per line. The course page on the website shows this.'
        placeholder={"# Biology\n- Cell structure\n- Genetics"}
      />
      <div><SubmitButton pending={pending}>Save syllabus</SubmitButton></div>
    </form>
  );
}
