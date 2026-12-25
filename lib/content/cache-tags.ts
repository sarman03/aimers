/** Cache tags for the public content layer. Admin screens call updateTag(tag) after edits. */
export const CACHE_TAGS = {
  siteContent: "site-content",
  catalog: "catalog",
  schedule: "schedule", // class dates on course pages
  people: "people",
  resources: "resources",
  announcements: "announcements",
} as const;
