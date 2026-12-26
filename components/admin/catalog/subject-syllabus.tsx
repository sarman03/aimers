import { CheckboxGroup, TextArea } from "@/components/admin/fields";
import type { ConfirmOptions } from "@/components/ui/confirm-dialog";
import { formatTopics, syllabusField, type SubjectTopics } from "@/lib/admin/catalog/syllabus";

type Opt = { value: string; label: string };

/**
 * The course's subjects, then a syllabus box for each ticked one. Every box is always in the form and CSS hides those
 * of unticked subjects: ticking works before the page has finished loading, and re-ticking brings back what was typed.
 */
export function SubjectSyllabus({ subjects, chosen, syllabus = [], errors }: { subjects: Opt[]; chosen?: string[]; syllabus?: SubjectTopics[]; errors: Record<string, string> }) {
  const css = subjects
    .map((s) => `[data-subject-syllabus]:not(:has(input[name="subjects"][value="${s.value}"]:checked)) [data-syllabus="${s.value}"]{display:none}`)
    .join("\n");
  return (
    <div data-subject-syllabus className="grid gap-4">
      <style>{css}</style>
      <CheckboxGroup name="subjects" legend="Subjects" options={subjects} defaultValues={chosen} error={errors.subjects} />
      <div role="group" aria-label="Syllabus" className="grid gap-4 rounded-xl bg-navy-50/60 p-4">
        <div>
          <p className="text-sm font-semibold text-navy-900">Syllabus</p>
          <p className="mt-1 text-xs text-slate-600">Each subject you tick gets its own box here. Write one chapter per line, without titles or notes. Put Class 11 and Class 12 on lines of their own to group the chapters. The course page adds the numbers.</p>
        </div>
        {subjects.map((s) => (
          <div key={s.value} data-syllabus={s.value}>
            <TextArea
              name={syllabusField(s.value)}
              label={`${s.label} syllabus`}
              defaultValue={formatTopics(syllabus.find((x) => x.subjectId === s.value)?.items ?? [])}
              rows={6}
              error={errors[syllabusField(s.value)]}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Asks before a save that would remove a saved syllabus because its subject was unticked. */
export function droppedSyllabus(form: HTMLFormElement | null | undefined, subjects: Opt[], saved: SubjectTopics[] = []): ConfirmOptions | null {
  if (!form) return null;
  const ticked = new Set(new FormData(form).getAll("subjects").map(String));
  const names = subjects.filter((s) => !ticked.has(s.value) && saved.some((x) => x.subjectId === s.value && x.items.length > 0)).map((s) => s.label);
  if (names.length === 0) return null;
  return {
    title: `Remove the ${names.join(", ")} syllabus?`,
    body: "You unticked a subject that has a syllabus. Saving removes its topics from this course.",
    confirmLabel: "Save and remove",
    tone: "danger",
  };
}
