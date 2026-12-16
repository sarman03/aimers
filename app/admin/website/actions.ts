"use server";

import { refresh, updateTag } from "next/cache";
import { adminActor } from "@/lib/admin/actor";
import { isSiteContentKey, saveSiteSection, SECTION_SCHEMAS } from "@/lib/admin/content/site-sections";
import { collectRows, formValues, invalid, type AdminFormState } from "@/lib/admin/form-data";
import { CACHE_TAGS } from "@/lib/content/cache-tags";

export async function saveSiteSectionAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const key = fd.get("key");
  if (!isSiteContentKey(key)) return { error: "Unknown section. Reload the page and try again." };
  const raw = formValues(fd);
  if (key === "whyChoose") raw.items = collectRows(fd, "item", ["icon", "title", "description"], 8, (r) => !r.title && !r.description);
  const parsed = SECTION_SCHEMAS[key].safeParse(raw);
  if (!parsed.success) return invalid(parsed.error);
  await saveSiteSection(key, parsed.data as never, actor);
  updateTag(CACHE_TAGS.siteContent);
  refresh();
  return { ok: true, at: Date.now(), message: "Saved. The website now shows these changes." };
}
