"use client";

import Image from "next/image";
import { useEffect, useId, useState } from "react";
import { toast } from "@/components/ui/toast";
import { IMAGE_TYPES, imageProblem } from "@/lib/storage/formats";

export function ImageField({ name, label, current, hint, error }: { name: string; label: string; current: string | null; hint: string; error?: string }) {
  const id = `${useId()}${name}`; // see fields.tsx: ids must stay unique while Next keeps hidden pages mounted
  const [preview, setPreview] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const shown = preview ?? current;
  const message = localError ?? error;
  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold text-navy-900">{label}</label>
      <div className="mt-1.5 flex flex-wrap items-center gap-4">
        <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-navy-100 bg-navy-50 text-xs text-slate-600">
          {shown ? <Image src={shown} alt="" width={96} height={96} unoptimized className="h-full w-full object-cover" /> : "No image"}
        </div>
        <div className="min-w-0 flex-1">
          <input
            id={id}
            name={name}
            type="file"
            accept={IMAGE_TYPES.join(",")}
            aria-invalid={message ? true : undefined}
            aria-describedby={`${id}-hint${message ? ` ${id}-error` : ""}`}
            className="block w-full text-sm file:mr-3 file:min-h-11 file:rounded-lg file:border-0 file:bg-navy-900 file:px-4 file:font-semibold file:text-white"
            onChange={(e) => {
              const f = e.currentTarget.files?.[0];
              setLocalError(null);
              if (!f) return setPreview(null);
              const problem = imageProblem(f);
              if (problem) {
                e.currentTarget.value = "";
                setPreview(null);
                toast(problem, "error");
                return setLocalError(problem);
              }
              setPreview(URL.createObjectURL(f));
            }}
          />
          <p id={`${id}-hint`} className="mt-1 text-xs text-slate-600">{hint}</p>
          {current && (
            <label className="mt-1 flex min-h-11 items-center gap-2 text-sm text-navy-900">
              <input type="checkbox" name={`${name}Remove`} className="h-5 w-5 accent-navy-900" /> Remove the current image
            </label>
          )}
          {message && <p id={`${id}-error`} className="mt-1 text-sm text-red-700">{message}</p>}
        </div>
      </div>
    </div>
  );
}
