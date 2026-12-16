"use client";

import { useState } from "react";
import { saveAnnouncement } from "@/app/admin/announcements/actions";
import { CheckboxField, CheckboxGroup, DateTimeField, SelectField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { AnnouncementRow } from "@/lib/admin/content/announcements";

const AUDIENCES = [
  { value: "public", label: "Everyone (website notice bar)" },
  { value: "all_students", label: "All students (dashboards, from step 5)" },
  { value: "batches", label: "Chosen batches (dashboards, from step 5)" },
];

export function AnnouncementForm({ initial, batches, defaultPublishAt }: { initial?: AnnouncementRow; batches: { value: string; label: string }[]; defaultPublishAt: string }) {
  const { state, pending, fe, formProps } = useAdminAction(saveAnnouncement);
  const [audience, setAudience] = useState(initial?.audience ?? "public");
  return (
    <form {...formProps} className="grid max-w-3xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-2 sm:p-6">
      <div className="sm:col-span-2"><FormAlert state={state} /></div>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <TextField className="sm:col-span-2" name="title" label="Title" defaultValue={initial?.title} required error={fe.title} hint="Keep it short: this is the line shown in the notice bar." />
      <TextArea className="sm:col-span-2" name="body" label="Details (optional)" defaultValue={initial?.body} rows={3} error={fe.body} hint="Shown on student dashboards from step 5." />
      <TextField name="linkLabel" label="Link text (optional)" defaultValue={initial?.linkLabel} error={fe.linkLabel} hint='e.g. "See courses"' />
      <TextField name="linkUrl" label="Link (optional)" defaultValue={initial?.linkUrl} error={fe.linkUrl} hint='A page path such as "/courses", or an https:// link.' />
      <div className="sm:col-span-2" onChange={(e) => { const t = e.target; if (t instanceof HTMLSelectElement && t.name === "audience") setAudience(t.value as typeof audience); }}>
        <SelectField name="audience" label="Who sees this" options={AUDIENCES} defaultValue={initial?.audience ?? "public"} required error={fe.audience} />
      </div>
      {audience === "batches" && (
        <div className="sm:col-span-2"><CheckboxGroup name="batches" legend="Batches" options={batches} defaultValues={initial?.batchIds} error={fe.batches} /></div>
      )}
      <DateTimeField name="publishAt" label="Show from" defaultValue={initial?.publishAt ?? defaultPublishAt} required error={fe.publishAt} hint="India time." />
      <DateTimeField name="expiresAt" label="Show until (optional)" defaultValue={initial?.expiresAt} error={fe.expiresAt} hint="Leave blank to keep showing it." />
      <div className="sm:col-span-2"><CheckboxField name="pinned" label="Pinned (shown before newer announcements)" defaultChecked={initial?.pinned} /></div>
      <div className="sm:col-span-2"><SubmitButton pending={pending}>{initial ? "Save changes" : "Create announcement"}</SubmitButton></div>
    </form>
  );
}
