"use client";

import { startTransition, useActionState, useEffect, useRef, type FormEvent } from "react";
import type { AdminFormState } from "@/lib/admin/form-data";

type Action = (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;

/**
 * Submits through onSubmit instead of <form action>, because React 19 resets a form after every action,
 * which would wipe what the admin typed whenever validation fails. Forms reset only on success, and only when asked.
 */
export function useAdminAction(action: Action, opts: { resetOnSuccess?: boolean } = {}) {
  const [state, dispatch, pending] = useActionState<AdminFormState, FormData>(action, {});
  const ref = useRef<HTMLFormElement>(null);
  const { resetOnSuccess } = opts;
  useEffect(() => {
    if (resetOnSuccess && state.ok) ref.current?.reset();
  }, [state, resetOnSuccess]);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => dispatch(fd));
  };
  return { state, pending, fe: state.fieldErrors ?? {}, formProps: { ref, onSubmit } };
}
