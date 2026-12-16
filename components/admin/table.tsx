import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Table({ caption, head, children }: { caption: string; head: ReactNode; children: ReactNode }) {
  return (
    <div className="relative overflow-x-auto rounded-2xl border border-navy-100 bg-white">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-navy-100 bg-navy-50/60 text-xs uppercase tracking-wider text-slate-600">
          <tr>{head}</tr>
        </thead>
        <tbody className="divide-y divide-navy-50">{children}</tbody>
      </table>
    </div>
  );
}

export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return <th scope="col" className={cn("px-4 py-3 font-semibold", className)}>{children}</th>;
}

export function Td({ children, className }: { children?: ReactNode; className?: string }) {
  return <td className={cn("px-4 py-3 align-middle text-navy-900", className)}>{children}</td>;
}

export function StatusPill({ on, onLabel = "Published", offLabel = "Hidden" }: { on: boolean; onLabel?: string; offLabel?: string }) {
  return (
    <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold", on ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-700")}>
      {on ? onLabel : offLabel}
    </span>
  );
}
