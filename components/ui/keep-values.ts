import { startTransition, type FormEvent } from "react";

/**
 * onSubmit for a public form that also has action={...}: sends it without React's reset. React 19 empties a form after
 * its action runs, so one mistake would wipe everything the visitor typed. (Admin forms: use-admin-action.ts.)
 */
export const keepValues = (action: (fd: FormData) => void) => (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  const fd = new FormData(e.currentTarget);
  startTransition(() => action(fd));
};
