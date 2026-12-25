import { z } from "zod";
import { todayInIndia } from "@/lib/auth/age";
import { intField, optionalText } from "../form-data";

export const OFFLINE_METHODS = ["bank_transfer", "upi_offline", "cash", "other"] as const;

/** What an admin enters about money received, for a full payment or an instalment. */
export const paymentFields = {
  amount: intField("Amount", 1, 1_000_000),
  method: z.enum(OFFLINE_METHODS, { error: "Choose how they paid" }),
  paidOn: z
    .string({ error: "Enter the payment date" })
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the payment date")
    .refine((d) => d <= todayInIndia(), "The date can't be in the future"),
  reference: optionalText(100),
  note: optionalText(500),
};
