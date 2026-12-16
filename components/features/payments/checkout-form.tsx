"use client";

import { useId } from "react";
import { FormAlert } from "@/components/admin/form-alert";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/button";
import type { AdminFormState } from "@/lib/admin/form-data";
import { formatDate, formatINR } from "@/lib/format";
import type { CheckoutBatch } from "@/lib/payments/checkout-view";
import { cn } from "@/lib/utils";

type Props = {
  action: (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;
  courseId: string;
  price: number;
  isFree: boolean;
  batches: CheckoutBatch[];
};

export function CheckoutForm({ action, courseId, price, isFree, batches }: Props) {
  const { state, pending, fe, formProps } = useAdminAction(action);
  const errId = useId();
  const firstOpen = batches.find((b) => !b.full)?.id;
  const label = isFree ? "Enrol for free" : `Pay ${formatINR(price)}`;
  return (
    <form {...formProps} className="space-y-5">
      <FormAlert state={state} />
      <input type="hidden" name="courseId" value={courseId} />
      <fieldset aria-describedby={fe.batchId ? errId : undefined}>
        <legend className="text-base font-bold text-navy-900">Choose your batch</legend>
        <div className="mt-3 grid gap-3">
          {batches.map((b) => (
            <label
              key={b.id}
              className={cn(
                "flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-navy-100 bg-white p-4 has-[:checked]:border-gold-500 has-[:checked]:ring-2 has-[:checked]:ring-gold-200",
                b.full && "cursor-not-allowed opacity-60",
              )}
            >
              <input type="radio" name="batchId" value={b.id} defaultChecked={b.id === firstOpen} disabled={b.full} className="h-5 w-5 accent-navy-900" />
              <span className="flex-1">
                <span className="block font-semibold text-navy-900">{b.name}</span>
                <span className="block text-sm text-slate-600">Starts {formatDate(b.startDate)}</span>
              </span>
              {b.full && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">Full</span>}
            </label>
          ))}
        </div>
        {fe.batchId && <p id={errId} className="mt-2 text-sm font-medium text-red-700">{fe.batchId}</p>}
      </fieldset>
      <Button type="submit" size="lg" className="w-full" disabled={pending || !firstOpen} aria-disabled={pending || !firstOpen}>
        {pending ? "Processing…" : label}
      </Button>
    </form>
  );
}
