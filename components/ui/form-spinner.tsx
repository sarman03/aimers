"use client";

import { useFormStatus } from "react-dom";

/** A small spinner shown while the surrounding <form action={…}> is being sent. Renders nothing otherwise. */
export function FormSpinner() {
  return useFormStatus().pending ? <span aria-hidden className="spinner" /> : null;
}
