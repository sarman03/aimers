import { z } from "zod";

export const PASSWORD_MIN = 8;
/** Not trimmed: spaces are allowed and count. */
export const passwordSchema = z
  .string({ error: `Use at least ${PASSWORD_MIN} characters` })
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters`)
  .max(128, "Use 128 characters or fewer");
