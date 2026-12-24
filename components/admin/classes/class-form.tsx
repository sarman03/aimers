"use client";

import { useState } from "react";
import { saveClassAction } from "@/app/admin/classes/actions";
import { CheckboxField, CheckboxGroup, SelectField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { ScopeField } from "@/components/admin/classes/scope-field";
import { ClashList, WhenFields } from "@/components/admin/classes/when-fields";
import type { SeriesInfo } from "@/lib/classes/series";
import type { AdminClassRow, ClassFormOptions } from "@/lib/admin/classes/classes";

const PLATFORMS = [
  { value: "google_meet", label: "Google Meet" },
  { value: "youtube_live", label: "YouTube Live" },
  { value: "zoom", label: "Zoom" },
  { value: "other", label: "Other" },
];

export function ClassForm({ initial, options, defaultStart, defaultTeacher = "", series }: { initial?: AdminClassRow; series?: SeriesInfo | null; options: ClassFormOptions; defaultStart?: string; defaultTeacher?: string }) {
  const { state, pending, fe, formProps } = useAdminAction(saveClassAction);
  const [subjectId, setSubjectId] = useState(initial?.subjectId ?? "");
  const [chapterId, setChapterId] = useState(initial?.chapterId ?? "");
  const chapters = options.chapters.filter((c) => c.parent === subjectId);
  const topics = options.topics.filter((t) => t.parent === chapterId);
  return (
    <form {...formProps} className="grid max-w-3xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-2 sm:p-6">
      <div className="sm:col-span-2"><FormAlert state={state} /><ClashList state={state} canSkip={!initial} /></div>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <TextField className="sm:col-span-2" name="title" label="Class title" defaultValue={initial?.title} required error={fe.title} placeholder="e.g. Cell structure: live doubt session" />
      <div className="sm:col-span-2">
        <CheckboxGroup name="batches" legend="Batches" options={options.batches} defaultValues={initial?.batches.map((b) => b.id)} error={fe.batches} />
      </div>
      <div
        className="grid gap-4 sm:col-span-2 sm:grid-cols-3"
        onChange={(e) => {
          const t = e.target;
          if (!(t instanceof HTMLSelectElement)) return;
          if (t.name === "subjectId") { setSubjectId(t.value); setChapterId(""); }
          if (t.name === "chapterId") setChapterId(t.value);
        }}
      >
        <SelectField name="subjectId" label="Subject" options={options.subjects} defaultValue={initial?.subjectId} required placeholder="Choose a subject" error={fe.subjectId} />
        <SelectField key={`c-${subjectId}`} name="chapterId" label="Chapter (optional)" options={chapters} defaultValue={subjectId === initial?.subjectId ? initial?.chapterId : ""} placeholder={subjectId ? "Any chapter" : "Choose a subject first"} error={fe.chapterId} />
        <SelectField key={`t-${chapterId}`} name="topicId" label="Topic (optional)" options={topics} defaultValue={chapterId === initial?.chapterId ? initial?.topicId : ""} placeholder={chapterId ? "Any topic" : "Choose a chapter first"} error={fe.topicId} />
      </div>
      <SelectField name="teacherId" label="Teacher (optional)" options={options.faculty} defaultValue={initial?.teacherId ?? defaultTeacher} placeholder="Not set" error={fe.teacherId} />
      <SelectField name="platform" label="Platform" options={PLATFORMS} defaultValue={initial?.platform ?? "google_meet"} required error={fe.platform} />
      <TextField
        className="sm:col-span-2"
        type="url"
        name="meetingUrl"
        label="Meeting link"
        defaultValue={initial?.meetingUrl}
        required
        error={fe.meetingUrl}
        hint="Students never see this link directly: the Join button checks they are enrolled, then opens it."
      />
      {!initial && (
        <WhenFields defaultStart={defaultStart} fe={fe} />
      )}
      <TextArea className="sm:col-span-2" name="notes" label="Notes for students (optional)" defaultValue={initial?.notes} rows={3} error={fe.notes} />
      <div className="sm:col-span-2"><CheckboxField name="allowClash" label="Schedule anyway, even if it overlaps another class of the same batch or teacher" /></div>
      <ScopeField className="sm:col-span-2" series={series} note="Later classes get only what you change here; their own titles and chapters stay." />
      <div className="sm:col-span-2"><SubmitButton pending={pending}>{initial ? "Save changes" : "Schedule class"}</SubmitButton></div>
    </form>
  );
}
