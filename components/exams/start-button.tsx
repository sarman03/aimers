"use client";

import { useFormStatus } from "react-dom";
import { buttonClasses } from "@/components/ui/button";

export function StartButton({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={buttonClasses({ size: "lg" })}>
      {pending ? "Opening…" : children}
    </button>
  );
}
