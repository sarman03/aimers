"use client";

import { useId, useState } from "react";
import { Star } from "lucide-react";
import { sendFeedbackAction } from "@/app/student/support/actions";
import { SelectField, TextArea } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Option = { value: string; label: string };

export function FeedbackForm({ courses, classes }: { courses: Option[]; classes: Option[] }) {
  const { state, pending, fe, formProps } = useAdminAction(sendFeedbackAction, { resetOnSuccess: true });
  const errId = useId();
  const [chosen, setChosen] = useState({ rating: 0, at: 0 });
  const [hover, setHover] = useState(0);
  // The form resets after a successful send, so a rating chosen before it no longer counts.
  const rating = state.ok && (state.at ?? 0) > chosen.at ? 0 : chosen.rating;
  return (
    <form {...formProps} className="grid gap-5 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
      <FormAlert state={state} />
      <fieldset aria-describedby={fe.rating ? errId : undefined}>
        <legend className="text-sm font-semibold text-navy-900">How was your experience?</legend>
        <div className="mt-2 flex gap-1" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <label
              key={n}
              onMouseEnter={() => setHover(n)}
              className={cn(
                "flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-navy-900",
                n <= (hover || rating) ? "text-gold-500" : "text-slate-300",
              )}
            >
              <input type="radio" name="rating" value={n} className="sr-only" checked={rating === n} onChange={() => setChosen({ rating: n, at: Date.now() })} />
              <Star aria-hidden className="h-7 w-7 fill-current" />
              <span className="sr-only">{n} {n === 1 ? "star" : "stars"}</span>
            </label>
          ))}
        </div>
        {fe.rating && <p id={errId} className="mt-1 text-sm text-red-700">{fe.rating}</p>}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField name="courseId" label="About a course (optional)" options={courses} placeholder="General feedback" error={fe.courseId} />
        <SelectField name="classId" label="About a recent class (optional)" options={classes} placeholder="No particular class" error={fe.classId} />
      </div>
      <TextArea name="comment" label="Tell us more (optional)" rows={4} error={fe.comment} hint="What went well, and what could be better? Only the Aimers team sees this." />
      <div><Button type="submit" disabled={pending} aria-disabled={pending}>{pending ? "Sending…" : "Send feedback"}</Button></div>
    </form>
  );
}
