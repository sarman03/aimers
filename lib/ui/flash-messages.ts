/** Messages shown as a toast after a redirect such as ?done=saved (components/ui/toast.tsx). */
const MESSAGES: Record<string, string> = {
  saved: "Saved.",
  created: "Created.",
  deleted: "Deleted.",
  recorded: "Payment recorded and access activated.",
  extended: "Payment recorded. The student's existing access was extended.",
  granted: "Access granted.",
  uploaded: "Material saved.",
  lecture_saved: "Lecture saved.",
  archived: "Question archived. It no longer appears in the list or in new tests.",
  restored: "Question restored.",
  archived_used: "This question is used in a test, so it was archived instead of deleted.",
  duplicated: "Copy made. It's a draft: check the window and who it is for, then publish.",
  test_uploaded: "Test made from your file. It's a draft: check it, then publish.",
  published: "Published. Its students can see it now.",
  unpublished: "Moved back to draft.",
  closed: "Test closed. Nobody can start it now.",
  reopened: "Test reopened.",
  answers_released: "Answers released. Students can now see correct answers and explanations.",
  cancelled: "Class cancelled. Students in its batches see a notice and are being emailed.",
  rescheduled: "Rescheduled. Students in its batches see a notice and are being emailed.",
  series_cancelled: "Classes cancelled. Students in their batches see one notice and are being emailed once.",
  series_rescheduled: "Classes rescheduled. Students in their batches see one notice and are being emailed once.",
  time_changed: "Time changed. The admin has been told.",
  class_approved: "Approved. Students in its batches can see it now, and the teacher has been told.",
  class_declined: "Declined. The teacher has been told, and the time is free again.",
  class_requested: "Sent to the admin for approval. Students will see it once it's approved.",
  class_withdrawn: "Done. The class is cancelled.",
  profile_approved: "Approved. Their profile shows the changes now, and they've been told.",
  profile_declined: "Declined. The teacher has been told, and their profile stays as it was.",
  profile_withdrawn: "Withdrawn. Your profile stays as it is.",
  teacher_created: "Teacher created. We've emailed them a temporary password to log in.",
  teacher_login_sent: "Saved. We've emailed the teacher a temporary password to log in.",
  teacher_login_unsent: "Saved, but the email with the teacher's temporary password couldn't be sent. Use \"Email a new temporary password\" on their page.",
};

export function flashMessage(done: string, n?: string | null): string | undefined {
  if (done === "questions_created") {
    const count = Number(n);
    return count > 1 ? `${count} questions saved.` : "Question saved.";
  }
  if (done === "questions_written") return n === "1" ? "Question added to the test." : `${Number(n)} questions added to the test.`;
  if (done === "plan_uploaded") return `${n === "1" ? "1 entry" : `${Number(n)} entries`} added to the study plan.`;
  if (done === "series_created" || done === "series_requested") {
    const [count, skipped] = (n ?? "").split("-").map(Number);
    if (!count) return undefined;
    const left = skipped > 0 ? ` ${skipped === 1 ? "1 clashing date was" : `${skipped} clashing dates were`} left out.` : "";
    const classes = count === 1 ? "1 class" : `${count} classes`;
    return done === "series_created" ? `${classes} scheduled.${left}` : `${classes} sent to the admin for approval.${left}`;
  }
  return Object.hasOwn(MESSAGES, done) ? MESSAGES[done] : undefined;
}
