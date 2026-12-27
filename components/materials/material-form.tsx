"use client";

import { useEffect, useState } from "react";
import { CheckboxField, CheckboxGroup, SelectField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { AdminFormState } from "@/lib/admin/form-data";
import { MATERIAL_TYPE_LABELS } from "@/lib/materials/labels";
import { viewKind } from "@/lib/storage/formats";
import type { MaterialFormOptions, StaffMaterialRow } from "@/lib/materials/materials";
import { UploadField } from "./upload-field";

const TYPES = Object.entries(MATERIAL_TYPE_LABELS).map(([value, label]) => ({ value, label }));

export function MaterialForm({ action, initial, options }: {
  action: (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;
  initial?: StaffMaterialRow;
  options: MaterialFormOptions;
}) {
  const { state, pending, fe, formProps } = useAdminAction(action);
  // The server found a problem with the uploaded file itself.
  useEffect(() => {
    if (state.fieldErrors?.file) toast(state.fieldErrors.file, "error");
  }, [state]);
  const [subjectId, setSubjectId] = useState(initial?.subjectId ?? "");
  const [chapterId, setChapterId] = useState(initial?.chapterId ?? "");
  const [uploading, setUploading] = useState(false);
  const chapters = options.chapters.filter((c) => c.parent === subjectId);
  const topics = options.topics.filter((t) => t.parent === chapterId);
  return (
    // The key resets the upload field after a save, so a replaced file isn't submitted twice.
    <form key={state.at ?? 0} {...formProps} className="grid max-w-3xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-2 sm:p-6">
      <div className="sm:col-span-2"><FormAlert state={state} /></div>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <div className="sm:col-span-2">
        {initial && !viewKind(initial.fileName) && (
          <p className="mb-3 rounded-xl border border-gold-300 bg-gold-50 p-3 text-sm font-semibold text-navy-900">
            Students can&rsquo;t see this material: this type of file can&rsquo;t be shown on the website. Save it as a PDF and replace the file below.
          </p>
        )}
        <UploadField current={initial ? { name: initial.fileName, size: initial.fileSize } : undefined} error={fe.file} onBusyChange={setUploading} />
      </div>
      <TextField className="sm:col-span-2" name="title" label="Title" defaultValue={initial?.title} required error={fe.title} placeholder="e.g. Cell structure: chapter notes" hint="Students see this above the file." />
      <SelectField name="type" label="Type" options={TYPES} defaultValue={initial?.type ?? "notes"} required error={fe.type} />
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
        <SelectField key={`c-${subjectId}`} name="chapterId" label="Chapter (optional)" options={chapters} defaultValue={subjectId === initial?.subjectId ? initial?.chapterId : ""} placeholder={subjectId ? "Whole subject" : "Choose a subject first"} error={fe.chapterId} />
        <SelectField key={`t-${chapterId}`} name="topicId" label="Topic (optional)" options={topics} defaultValue={chapterId === initial?.chapterId ? initial?.topicId : ""} placeholder={chapterId ? "Whole chapter" : "Choose a chapter first"} error={fe.topicId} />
      </div>
      <div className="sm:col-span-2">
        <CheckboxGroup name="batches" legend="Batches" options={options.batches} defaultValues={initial?.batches.map((b) => b.id)} error={fe.batches} />
        {options.batches.length === 0 && !options.canMakeGeneral && <p className="mt-1 text-sm text-slate-600">You have no batches yet. The admin assigns your batches and subjects.</p>}
      </div>
      <TextArea className="sm:col-span-2" name="description" label="Description (optional)" defaultValue={initial?.description} rows={3} error={fe.description} />
      <div className="sm:col-span-2 grid gap-1">
        <CheckboxField
          name="isFree"
          label="Free for every signed-in student"
          defaultChecked={initial?.isFree}
          hint={options.canMakeGeneral ? "Anyone with an account can read it, enrolled or not. Free material can be left without a batch." : "Anyone with an account can read it, enrolled or not."}
        />
        <CheckboxField name="isPublished" label="Visible to students" defaultChecked={initial?.isPublished ?? true} hint="Untick to keep it as a draft." />
      </div>
      <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending || uploading} aria-disabled={pending || uploading}>{pending ? "Saving…" : initial ? "Save changes" : "Save material"}</Button>
        {uploading && <span className="text-sm text-slate-600">Wait for the upload to finish.</span>}
      </div>
    </form>
  );
}
