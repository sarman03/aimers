/** Cache tags for the public content layer. Admin screens call revalidateTag(tag) after edits. */
export const CACHE_TAGS = {
  siteContent: "site-content",
  catalog: "catalog",
  people: "people",
  resources: "resources",
} as const;
