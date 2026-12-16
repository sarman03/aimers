"use client";

import { useId } from "react";
import { removeOutlineItem, saveOutlineItem } from "@/app/admin/subjects/actions";
import { DeleteButton } from "@/components/admin/delete-button";
import { inputClass } from "@/components/admin/fields";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { ChapterTree } from "@/lib/admin/catalog/chapters";
import { cn } from "@/lib/utils";

type Kind = "chapter" | "topic";

/** One inline row: name + order + Save. With no id it is an "Add" row that clears itself after success. */
function OutlineRow({ kind, parentId, id, name, order, label }: { kind: Kind; parentId: string; id?: string; name?: string; order?: number; label: string }) {
  const { state, pending, fe, formProps } = useAdminAction(saveOutlineItem, { resetOnSuccess: !id });
  const base = useId();
  return (
    <form {...formProps} className="flex flex-wrap items-start gap-2">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="parentId" value={parentId} />
      {id && <input type="hidden" name="id" value={id} />}
      <div className="min-w-48 flex-1">
        <label htmlFor={`${base}-name`} className="sr-only">{label}</label>
        <input id={`${base}-name`} name="name" defaultValue={name} required placeholder={label} aria-invalid={fe.name ? true : undefined} className={cn(inputClass, "mt-0")} />
      </div>
      <div className="w-24">
        <label htmlFor={`${base}-order`} className="sr-only">Order for {label}</label>
        <input id={`${base}-order`} name="order" type="number" min={0} max={9999} defaultValue={order ?? 0} className={cn(inputClass, "mt-0")} />
      </div>
      <SubmitButton pending={pending} size="sm">{id ? "Save" : "Add"}</SubmitButton>
      {(state.error || fe.name) && <p role="alert" className="basis-full text-sm text-red-700">{fe.name ?? state.error}</p>}
    </form>
  );
}

export function ChapterManager({ subjectId, tree }: { subjectId: string; tree: ChapterTree }) {
  return (
    <section aria-labelledby="chapters-heading" className="mt-10">
      <h2 id="chapters-heading" className="text-xl font-bold">Chapters and topics</h2>
      <p className="mt-1 text-sm text-slate-600">Order decides the display order (lower first). Deleting a chapter also deletes its topics.</p>
      <ol className="mt-4 space-y-4">
        {tree.map((c) => (
          <li key={c.id} className="rounded-2xl border border-navy-100 bg-white p-4">
            <div className="flex flex-wrap items-start gap-2">
              <div className="flex-1"><OutlineRow kind="chapter" parentId={subjectId} id={c.id} name={c.name} order={c.order} label={`Chapter name`} /></div>
              <DeleteButton action={removeOutlineItem} id={c.id} fields={{ kind: "chapter" }} confirmText={`Delete chapter "${c.name}" and its ${c.topics.length} topic(s)?`} />
            </div>
            <details className="mt-3 rounded-xl bg-navy-50/60 p-3" open={c.topics.length > 0}>
              <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold text-navy-900">Topics ({c.topics.length})</summary>
              <ul className="mt-2 space-y-2">
                {c.topics.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-start gap-2">
                    <div className="flex-1"><OutlineRow kind="topic" parentId={c.id} id={t.id} name={t.name} order={t.order} label="Topic name" /></div>
                    <DeleteButton action={removeOutlineItem} id={t.id} fields={{ kind: "topic" }} confirmText={`Delete topic "${t.name}"?`} />
                  </li>
                ))}
                <li><OutlineRow kind="topic" parentId={c.id} label="New topic name" /></li>
              </ul>
            </details>
          </li>
        ))}
      </ol>
      <div className="mt-4 rounded-2xl border border-dashed border-navy-200 bg-white p-4">
        <h3 className="mb-2 text-sm font-semibold">Add a chapter</h3>
        <OutlineRow kind="chapter" parentId={subjectId} label="New chapter name" />
      </div>
    </section>
  );
}
