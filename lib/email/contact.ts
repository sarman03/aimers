import { connectDB } from "@/lib/db/connect";
import { SiteContent } from "@/lib/db/models";
import { buildWhatsAppLink, normalizeIndianNumber } from "@/lib/whatsapp";
import { CONTACT_SLOT, contactHtml } from "./layout";
import type { OutgoingEmail } from "./send";

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

// Read straight from the database: the website's cached readers aren't available to the scheduler's jobs.
export async function siteContact() {
  await connectDB();
  const docs = await SiteContent.find({ key: { $in: ["contact", "whatsapp"] } }).lean();
  const data = (key: string) => (docs.find((d) => d.key === key)?.data ?? {}) as Record<string, unknown>;
  const number = str(data("whatsapp").number);
  return {
    phone: str(data("contact").phone),
    email: str(data("contact").email),
    whatsappLink: normalizeIndianNumber(number) ? buildWhatsAppLink(number, "Hello Aimers, I have a question.") : "",
  };
}

/** Puts the institute's current contact details in the footer. An email still goes out if they can't be read. */
export async function withContact(msg: OutgoingEmail): Promise<OutgoingEmail> {
  if (!msg.html.includes(CONTACT_SLOT)) return msg;
  const c = await siteContact().catch((err) => {
    console.error("[email] contact details could not be read", err);
    return { phone: "", email: "", whatsappLink: "" };
  });
  const help = [c.phone, c.email].filter(Boolean).join(" or ");
  return {
    ...msg,
    html: msg.html.replace(CONTACT_SLOT, () => contactHtml(c)),
    text: `${msg.text}\n\nAimers by Armaan Sood${help ? `\nNeed help? ${help}` : ""}`,
  };
}
