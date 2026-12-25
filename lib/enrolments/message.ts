export type EnrolMessageInput = {
  courseTitle: string;
  /** Says plainly that only the tests are wanted, so nobody quotes the course fee. */
  isSeries?: boolean;
  batchName?: string;
  name: string;
  mobile?: string;
  email: string;
  city?: string;
  state?: string;
  targetExam?: string;
};

/** The WhatsApp message drafted for a student who wants to enrol. Details we don't have are left out. */
export function enrolMessage(i: EnrolMessageInput): string {
  const place = [i.city, i.state].filter(Boolean).join(", ");
  const details: [string, string | undefined][] = [
    ["Name", i.name], ["Mobile", i.mobile], ["Email", i.email], ["City", place], ["Target exam", i.targetExam],
  ];
  return [
    `Hello Aimers, I want to enrol in ${i.courseTitle}${i.isSeries ? " (test series only)" : i.batchName ? ` (${i.batchName})` : ""}.`,
    "",
    "My details:",
    ...details.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`),
    "",
    "Please share the fee and payment details.",
  ].join("\n");
}
