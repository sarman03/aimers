"use client";

import { useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

/** A password box with a button to show what was typed. */
export function PasswordInput({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
  const [show, setShow] = useState(false);
  const Icon = show ? EyeOff : Eye;
  return (
    <span className="relative mt-1.5 block">
      <input {...props} type={show ? "text" : "password"} className={cn(className, "mt-0 pr-12")} />
      <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide what you typed" : "Show what you typed"} className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-xl text-slate-500 hover:text-navy-900">
        <Icon aria-hidden className="h-5 w-5" />
      </button>
    </span>
  );
}
