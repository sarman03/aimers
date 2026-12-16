/** Icons available to "Why choose Aimers" reasons. Kept free of server imports so client forms can use it. */
export const WHY_ICONS = ["faculty", "live", "tests", "practice", "analysis", "affordable", "support", "material"] as const;
export type WhyIcon = (typeof WHY_ICONS)[number];
