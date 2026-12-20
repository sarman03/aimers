"use client";

import { startTransition, useActionState, useEffect, useLayoutEffect, useRef, type FormEvent } from "react";
import { askConfirm, type ConfirmOptions } from "@/components/ui/confirm-dialog";
import { toast } from "@/components/ui/toast";
import type { AdminFormState } from "@/lib/admin/form-data";

type Action = (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;
type Ask = ConfirmOptions | string;
/** Asks before sending: always, or depending on the clicked button (null: don't ask). */
export type ConfirmFirst = Ask | ((submitter: HTMLElement | null) => Ask | null);

/**
 * Submits through onSubmit instead of <form action>, because React 19 resets a form after every action,
 * which would wipe what the admin typed whenever validation fails. Forms reset only on success, and only when asked.
 */
export function useAdminAction(action: Action, opts: { resetOnSuccess?: boolean; confirm?: ConfirmFirst } = {}) {
  const [state, dispatch, pending] = useActionState<AdminFormState, FormData>(action, {});
  const ref = useRef<HTMLFormElement>(null);
  const { resetOnSuccess } = opts;
  // Set on submit, cleared when the server reports a problem.
  const submitted = useRef(false);
  // The clicked button, marked data-busy while its action runs (globals.css turns that into a spinner).
  const clicked = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!pending) clicked.current?.removeAttribute("data-busy");
  }, [pending]);
  useEffect(() => {
    if (state.error) {
      submitted.current = false;
      // Long forms: the message is at the top, the button at the bottom. Take the admin to the first problem.
      const form = ref.current;
      const field = form?.querySelector<HTMLElement>('[aria-invalid="true"]');
      if (field) field.focus();
      else form?.querySelector('[role="alert"]')?.scrollIntoView({ block: "center" });
    }
    // Success messages show as a toast; errors stay beside the form.
    if (state.ok && state.message) toast(state.message);
    if (resetOnSuccess && state.ok) ref.current?.reset();
  }, [state, resetOnSuccess]);
  // Next keeps visited pages mounted but hidden (React Activity). When a page is hidden after a successful submit,
  // clear its fields so "New category" starts empty next time; an unsubmitted draft is kept.
  useLayoutEffect(() => {
    const form = ref.current;
    // Ready: from now on this form's submits are handled here (components/ui/early-submit.tsx held any earlier one).
    form?.setAttribute("data-ready", "");
    return () => {
      if (submitted.current) form?.reset();
      submitted.current = false;
      clicked.current?.removeAttribute("data-busy");
    };
  }, []);
  // Send a Save that was clicked before the page had loaded. useEffect runs after React is listening for submits.
  useEffect(() => {
    const queue = (window as { __earlySubmits?: { form: HTMLFormElement; submitter: HTMLElement | null }[] }).__earlySubmits;
    const i = queue?.findIndex((q) => q.form === ref.current) ?? -1;
    if (!queue || i < 0) return;
    const [{ form, submitter }] = queue.splice(i, 1);
    form.requestSubmit(submitter?.isConnected && submitter.matches("button, input[type=submit], input[type=image]") ? submitter : undefined);
  }, []);
  const confirmFirst = opts.confirm;
  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // The clicked button's name and value are sent too, so one form can hold several actions (op=up, op=down…).
    const button = (e.nativeEvent as SubmitEvent).submitter;
    const fd = new FormData(e.currentTarget, button);
    const ask = typeof confirmFirst === "function" ? confirmFirst(button) : confirmFirst;
    if (ask && !(await askConfirm(ask))) return;
    submitted.current = true;
    clicked.current = button;
    button?.setAttribute("data-busy", "");
    startTransition(() => dispatch(fd));
  };
  return { state, pending, fe: state.fieldErrors ?? {}, formProps: { ref, onSubmit, "data-early-submit": "" } };
}
