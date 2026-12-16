/** Today's date in India as YYYY-MM-DD. Ages are decided on the Indian calendar date. */
export function todayInIndia(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Whole years between a YYYY-MM-DD birth date and a YYYY-MM-DD "today". */
export function ageOn(dob: string, today: string): number {
  const [by, bm, bd] = dob.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) age -= 1;
  return age;
}

export function isMinor(dob: string | null | undefined, today: string): boolean {
  return !!dob && ageOn(dob, today) < 18;
}

export function needsGuardianConsent(
  user: { role: string; dateOfBirth?: string | null; guardianConsentAt?: Date | string | null },
  today: string,
): boolean {
  return user.role === "student" && isMinor(user.dateOfBirth, today) && !user.guardianConsentAt;
}
