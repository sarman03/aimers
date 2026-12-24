import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { SiteContent } from "@/lib/db/models";
import { DEFAULT_SITE_CONTENT, WHY_ICONS, type SiteContentKey, type SiteContentMap } from "@/lib/content/site-content";
import { normalizeIndianNumber } from "@/lib/whatsapp";
import type { Actor } from "../actor";
import { linesToList, linkField, optionalEmail, optionalText, optionalUrl, parseBlocks, requiredText } from "../form-data";

export const SITE_SECTIONS: { key: SiteContentKey; label: string; description: string; publicPath: string }[] = [
  { key: "hero", label: "Homepage banner", description: "Headline, text, buttons and highlights at the top of the homepage.", publicPath: "/" },
  { key: "about", label: "About Aimers", description: "Introduction and sections on the About page and homepage.", publicPath: "/about" },
  { key: "visionMission", label: "Vision & mission", description: "Vision statement and mission points.", publicPath: "/about" },
  { key: "whyChoose", label: "Why choose Aimers", description: "Up to eight reasons, each with an icon.", publicPath: "/" },
  { key: "contact", label: "Contact details", description: "Phone, email, address and hours (footer and Contact page).", publicPath: "/contact" },
  { key: "social", label: "Social links", description: "Instagram, YouTube, Facebook and Telegram links in the footer.", publicPath: "/" },
  { key: "whatsapp", label: "WhatsApp", description: "Number and pre-filled messages for the WhatsApp button.", publicPath: "/contact" },
];

export const isSiteContentKey = (v: unknown): v is SiteContentKey => SITE_SECTIONS.some((s) => s.key === v);

const lines = (label: string, max: number, maxLen: number, min = 0) =>
  z.preprocess(
    (v) => linesToList(typeof v === "string" ? v : ""),
    z.array(z.string().max(maxLen, `Each line must be at most ${maxLen} characters`)).min(min, `Add at least ${min} ${label}`).max(max, `At most ${max} ${label}`),
  );

const blocksText = (label: string, max: number) =>
  z.preprocess((v) => (typeof v === "string" ? v : ""), z.string().max(10000)).superRefine((text, ctx) => {
    const { blocks, error } = parseBlocks(text);
    if (error) ctx.addIssue({ code: "custom", message: error });
    else if (blocks.length > max) ctx.addIssue({ code: "custom", message: `At most ${max} ${label}` });
    else if (blocks.some((b) => b.body.length > 1500)) ctx.addIssue({ code: "custom", message: "Each section's text must be at most 1500 characters" });
  });

const whatsappNumber = z.preprocess(
  (v) => (typeof v === "string" ? v.trim() : ""),
  z.string().refine((v) => v === "" || normalizeIndianNumber(v) !== "", "Enter a 10-digit Indian mobile number, or leave blank to hide the WhatsApp button"),
);

export const SECTION_SCHEMAS: { [K in SiteContentKey]: z.ZodType<SiteContentMap[K]> } = {
  hero: z
    .object({
      eyebrow: optionalText(80),
      headline: requiredText("Headline", 160),
      description: requiredText("Description", 400),
      dates: optionalText(120),
      audience: optionalText(160),
      primaryLabel: requiredText("Main button text", 40),
      primaryHref: linkField("Main button link", true),
      secondaryLabel: requiredText("Second button text", 40),
      secondaryHref: linkField("Second button link", true),
      highlights: lines("highlights", 6, 80),
    })
    .transform((v) => ({
      eyebrow: v.eyebrow,
      headline: v.headline,
      description: v.description,
      dates: v.dates,
      audience: v.audience,
      primaryCta: { label: v.primaryLabel, href: v.primaryHref },
      secondaryCta: { label: v.secondaryLabel, href: v.secondaryHref },
      highlights: v.highlights,
    })),
  about: z
    .object({ title: requiredText("Title", 80), intro: requiredText("Introduction", 1000), sections: blocksText("sections", 6) })
    .transform((v) => ({ title: v.title, intro: v.intro, sections: parseBlocks(v.sections).blocks })),
  visionMission: z.object({ vision: requiredText("Vision", 600), mission: lines("mission points", 8, 300, 1) }),
  whyChoose: z.object({
    title: requiredText("Title", 80),
    description: optionalText(300),
    items: z
      .array(z.object({ icon: z.enum(WHY_ICONS, { error: "Choose an icon" }), title: requiredText("Reason title", 60), description: requiredText("Reason text", 200) }))
      .min(1, "Add at least one reason")
      .max(8, "At most eight reasons"),
  }),
  contact: z.object({ phone: optionalText(30), email: optionalEmail, address: optionalText(300), hours: optionalText(120) }),
  social: z.object({ instagram: optionalUrl, youtube: optionalUrl, facebook: optionalUrl, telegram: optionalUrl }),
  whatsapp: z
    .object({
      number: whatsappNumber,
      msg_admission: requiredText("Admission message", 300),
      msg_course: requiredText("Course message", 300),
      msg_support: requiredText("Support message", 300),
      msg_general: requiredText("General message", 300),
    })
    .transform((v) => ({
      number: v.number,
      messages: { admission: v.msg_admission, course: v.msg_course, support: v.msg_support, general: v.msg_general },
    })),
};

/** Uncached read for the admin form: stored data merged over the defaults (the same merge the public site uses). */
export async function getSiteSectionAdmin<K extends SiteContentKey>(key: K): Promise<SiteContentMap[K]> {
  await connectDB();
  const doc = await SiteContent.findOne({ key }).lean();
  const defaults = DEFAULT_SITE_CONTENT[key];
  if (!doc || typeof doc.data !== "object" || doc.data === null) return defaults;
  return { ...defaults, ...(doc.data as Partial<SiteContentMap[K]>) };
}

export async function saveSiteSection<K extends SiteContentKey>(key: K, data: SiteContentMap[K], actor: Actor): Promise<void> {
  await connectDB();
  await SiteContent.updateOne({ key }, { $set: { key, data } }, { upsert: true });
  await writeAudit({ actorId: actor.id, actorRole: actor.role, action: "site_content.updated", targetType: "site_content", targetId: key });
}
