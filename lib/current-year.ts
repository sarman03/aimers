import { cacheLife } from "next/cache";
import { examYears } from "@/lib/exam-years";

/** Cache Components forbids `new Date()` during prerender outside a cached scope, so the year is cached daily. */
export async function currentYear(): Promise<number> {
  "use cache";
  cacheLife("days");
  return new Date().getFullYear();
}

/** The target years for the sign-up form, cached daily for the same reason. */
export async function signUpYears() {
  "use cache";
  cacheLife("days");
  return examYears(new Date());
}
