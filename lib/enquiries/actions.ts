"use server";

import { headers } from "next/headers";
import { createEnquiry } from "./create-enquiry";

export type EnquiryFormState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
};

export async function submitEnquiry(_prev: EnquiryFormState, formData: FormData): Promise<EnquiryFormState> {
  const h = await headers();
  const ip = h.get("x-nf-client-connection-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const result = await createEnquiry(Object.fromEntries(formData), { ip });

  if (result.ok) return { status: "success", message: "Thank you! Our team will contact you shortly." };
  if (result.reason === "rate_limited") {
    return { status: "error", message: "Too many enquiries from your network. Please try again later or message us on WhatsApp." };
  }
  return { status: "error", message: "Please correct the highlighted fields.", fieldErrors: result.fieldErrors };
}
