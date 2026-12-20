"use client";

import { useState } from "react";
import { requestClassAction } from "@/app/teacher/classes/actions";
import { CheckboxGroup, DateTimeField, NumberField, SelectField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { TeacherClassOptions } from "@/lib/classes/requests";

const PLATFORMS = [
  { value: "google_meet", label: "Google Meet" },
  { value: "youtube_live", label: "YouTube Live" },
  { value: "zoom", label: "Zoom" },
  { value: "other", label: "Other" },
];

/** A teacher asks for a class in their own batches. The admin approves it before students see it. */
export function ClassRequestForm({ options, defaultStart }: { options: TeacherClassOptions; defaultStart: string }) {
  const { state, pending, fe, formProps } = useAdminAction(requestClassAction);
  const [batches, setBatches] = useState<string[]>([]);
  const [subjectId, setSubjectId] = useState("");
  const [chapterId, setChapterId] = useState("");
  // Only subjects taught in every chosen batch.
  const chosen = options.batches.filter((b) => batches.includes(b.value));
  const subjects = options.subjects.filter((s) => chosen.every((b) => b.subjects.includes(s.value)));
  const chapters = options.chapters.filter((c) => c.parent === subjectId);
  const topics = options.topics.filter((t) => t.parent === chapterId);
  return (
    <form {...formProps} className="grid max-w-3xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-2 sm:p-6">
      <div className="sm:col-span-2"><FormAlert state={state} /></div>
      <TextField className="sm:col-span-2" name="title" label="Class title" required error={fe.title} placeholder="e.g. Cell structure: live doubt session" />
      <div
        className="sm:col-span-2"
        onChange={(e) => {
          const box = e.target;
          if (box instanceof HTMLInputElement && box.name === "batches") setBatches((b) => (box.checked ? [...b, box.value] : b.filter((x) => x !== box.value)));
        }}
      >
        <CheckboxGroup name="batches" legend="Batches" options={options.batches} error={fe.batches} />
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
        <SelectField key={`s-${batches.join()}`} name="subjectId" label="Subject" options={subjects} defaultValue={subjects.some((s) => s.value === subjectId) ? subjectId : ""} required placeholder={subjects.length ? "Choose a subject" : "No subject you teach in all of them"} error={fe.subjectId} />
        <SelectField key={`c-${subjectId}`} name="chapterId" label="Chapter (optional)" options={chapters} placeholder={subjectId ? "Any chapter" : "Choose a subject first"} error={fe.chapterId} />
        <SelectField key={`t-${chapterId}`} name="topicId" label="Topic (optional)" options={topics} placeholder={chapterId ? "Any topic" : "Choose a chapter first"} error={fe.topicId} />
      </div>
      <DateTimeField name="startAt" label="Starts at" defaultValue={defaultStart} required error={fe.startAt} hint="India time." />
      <NumberField name="durationMin" label="Duration (minutes)" defaultValue={60} min={15} max={60} required error={fe.durationMin} hint="Google Meet's free plan ends calls at 60 minutes." />
      <SelectField name="platform" label="Platform" options={PLATFORMS} defaultValue="google_meet" required error={fe.platform} />
      <TextField
        type="url"
        name="meetingUrl"
        label="Meeting link"
        required
        error={fe.meetingUrl}
        hint="Students never see this link directly: the Join button checks they are enrolled."
      />
      <TextArea className="sm:col-span-2" name="notes" label="Notes for students (optional)" rows={3} error={fe.notes} />
      <div className="sm:col-span-2"><SubmitButton pending={pending}>Send for approval</SubmitButton></div>
    </form>
  );
}
