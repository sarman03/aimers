"use client";

import Image from "next/image";
import { X } from "lucide-react";
import { useRef, useState } from "react";

/** "See original": opens the cropped screenshot of the student's message. The picture loads only when asked for. */
export function OriginalMessage({ src, name }: { src: string; name: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={`See ${name}'s original message`}
        onClick={() => { setOpened(true); dialog.current?.showModal(); }}
        className="ml-auto inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-gold-700 underline-offset-4 hover:underline group-data-[lead]:text-gold-200"
      >
        See original
      </button>
      <dialog
        ref={dialog}
        aria-label={`${name}'s original message`}
        onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl bg-white p-4 text-navy-900 shadow-2xl backdrop:bg-night/70"
      >
        <div className="mb-3 flex items-center justify-between gap-4">
          <p className="font-semibold">{name}&apos;s message</p>
          <button type="button" aria-label="Close" onClick={() => dialog.current?.close()} className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-mist">
            <X aria-hidden className="h-5 w-5" />
          </button>
        </div>
        {opened && <Image src={src} alt={`Screenshot of ${name}'s message`} width={900} height={600} unoptimized className="h-auto max-h-[70vh] w-full rounded-xl object-contain" />}
      </dialog>
    </>
  );
}
