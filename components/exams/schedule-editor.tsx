"use client";

import { ImagePlus, RefreshCw, Trash2 } from "lucide-react";
import { useId } from "react";
import { FormAlert } from "@/components/admin/form-alert";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { buttonClasses } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { AdminFormState } from "@/lib/admin/form-data";
import { IMAGE_TYPES, IMAGES_ALLOWED, imageProblem } from "@/lib/storage/formats";
import { cn } from "@/lib/utils";

type Action = (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;
type Props = { action: Action; id: string; title: string; images: string[]; isPublic: boolean; max: number; kind?: "course" | "series" };

/** Uploads as soon as an image is chosen: one page per request, so four large photos never go together. */
function UploadPage({ action, id, page, label }: { action: Action; id: string; page?: string; label: string }) {
  const inputId = useId();
  const { state, pending, formProps } = useAdminAction(action, { resetOnSuccess: true });
  const Icon = page ? RefreshCw : ImagePlus;
  return (
    <form {...formProps}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="op" value="upload" />
      {page && <input type="hidden" name="page" value={page} />}
      <input
        id={inputId}
        name="image"
        type="file"
        accept={IMAGE_TYPES.join(",")}
        disabled={pending}
        className="peer sr-only"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          if (!file) return;
          const problem = imageProblem(file);
          if (!problem) return e.currentTarget.form?.requestSubmit();
          e.currentTarget.value = "";
          toast(problem, "error");
        }}
      />
      <label
        htmlFor={inputId}
        className={cn(
          "cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-navy-700",
          page ? "inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-navy-800 hover:bg-navy-50" : buttonClasses({ variant: "outline" }),
          pending && "pointer-events-none opacity-60",
        )}
      >
        <Icon aria-hidden className="h-4 w-4" /> {pending ? "Uploading…" : label}
      </label>
      <FormAlert state={state} />
    </form>
  );
}

function RemovePage({ action, id, page, n }: { action: Action; id: string; page: string; n: number }) {
  const { state, pending, formProps } = useAdminAction(action, { confirm: { title: `Remove page ${n}?`, body: "Students will no longer see it.", confirmLabel: "Remove", tone: "danger" } });
  return (
    <form {...formProps}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="page" value={page} />
      <button type="submit" name="op" value="remove" disabled={pending} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60">
        <Trash2 aria-hidden className="h-4 w-4" /> Remove<span className="sr-only"> page {n}</span>
      </button>
      <FormAlert state={state} />
    </form>
  );
}

function PublicSwitch({ action, id, isPublic, kind }: { action: Action; id: string; isPublic: boolean; kind: "course" | "series" }) {
  const { state, pending, formProps } = useAdminAction(action);
  return (
    <form {...formProps} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-mist p-4">
      <input type="hidden" name="id" value={id} />
      <div className="text-sm">
        <p className="font-semibold text-navy-900">{isPublic ? "Shown on the website" : "Not shown on the website"}</p>
        <p className="text-slate-600">{isPublic ? `Visitors see the dates and pictures on the ${kind === "course" ? "course" : "test series"} page.` : "Visitors see no schedule. Students still see everything on their dashboard."}</p>
      </div>
      <button type="submit" name="op" value={isPublic ? "hide" : "show"} disabled={pending} className={buttonClasses({ variant: "outline" })}>{isPublic ? "Hide from website" : "Show on website"}</button>
      <FormAlert state={state} />
    </form>
  );
}

/** Staff upload the schedule here as pictures. Every change is saved straight away. */
export function ScheduleEditor({ action, id, title, images, isPublic, max, kind = "series" }: Props) {
  return (
    <div className="grid max-w-3xl gap-5 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
      <div className="grid gap-2 text-sm text-slate-600">
        <p>{kind === "course" ? "The website lists the approved classes and the tests with an opening date by itself, by week, by month or in full. It follows every change you make to them, and never shows the meeting link." : "The website lists the published tests with an opening date by itself, by week, by month or in full."}</p>
        <p>You can also upload the schedule as a picture, one page at a time, up to {max} pages. Changes are saved straight away. Keep its dates the same as the {kind === "course" ? "classes" : "tests"}, because both are shown.</p>
      </div>
      <PublicSwitch action={action} id={id} isPublic={isPublic} kind={kind} />
      {images.length > 0 && (
        <ul className="grid gap-5 sm:grid-cols-2">
          {images.map((src, i) => (
            <li key={src} className="overflow-hidden rounded-xl border border-navy-100">
              <a href={src} target="_blank" rel="noopener noreferrer" className="block bg-mist">
                {/* eslint-disable-next-line @next/next/no-img-element -- served as-is from /media */}
                <img src={src} alt={`${title} schedule, page ${i + 1} (opens full size)`} className="h-56 w-full object-contain" />
              </a>
              <div className="flex flex-wrap items-center gap-1 p-2">
                <span className="px-2 text-sm font-semibold text-slate-600">Page {i + 1}</span>
                <UploadPage action={action} id={id} page={src} label="Replace" />
                <RemovePage action={action} id={id} page={src} n={i + 1} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {images.length < max && (
        <div>
          <UploadPage action={action} id={id} label={images.length ? "Add another page" : "Upload schedule"} />
          <p className="mt-1.5 text-xs text-slate-600">{IMAGES_ALLOWED}</p>
        </div>
      )}
    </div>
  );
}
