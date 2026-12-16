import { cacheLife } from "next/cache";

/** Cache Components forbids `new Date()` during prerender outside a cached scope, so the year is cached daily. */
export async function currentYear(): Promise<number> {
  "use cache";
  cacheLife("days");
  return new Date().getFullYear();
}
