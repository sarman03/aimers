"use client";

import { useFormStatus } from "react-dom";
import { buttonClasses } from "@/components/ui/button";
import { FormSpinner } from "@/components/ui/form-spinner";

export function StartButton({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={buttonClasses({ size: "lg" })}>
      <FormSpinner />
      {pending ? "Opening…" : children}
    </button>
  );
}
