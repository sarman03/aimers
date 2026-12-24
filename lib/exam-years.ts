/**
 * The years offered at sign-up, and the one chosen to start with. Entrance exams finish by the end of July, so from
 * August a new student is preparing for next year's; before that, for this year's.
 */
export function examYears(now: Date): { years: number[]; defaultYear: number } {
  const year = now.getFullYear();
  return { years: [0, 1, 2, 3].map((n) => year + n), defaultYear: now.getMonth() >= 7 ? year + 1 : year };
}
