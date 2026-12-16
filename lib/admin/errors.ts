/** A business rule stopped the change (e.g. deleting a category that still has courses). Shown to the admin as-is. */
export class AdminRuleError extends Error {}

/** A problem with one field that only the database can detect (e.g. a duplicate slug). */
export class FieldError extends Error {
  constructor(public field: string, message: string) {
    super(message);
  }
}

export class NotFoundError extends Error {
  constructor(what = "This item") {
    super(`${what} no longer exists. It may have been deleted.`);
  }
}

/** Converts MongoDB's duplicate-key error (11000) into a FieldError; rethrows anything else. */
export function rethrowDuplicate(err: unknown, field: string, message: string): never {
  if (typeof err === "object" && err !== null && (err as { code?: number }).code === 11000) throw new FieldError(field, message);
  throw err;
}
