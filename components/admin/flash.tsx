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
  duplicated: "Copy made. It's a draft: check the window and batches, then publish.",
  published: "Published. Students in its batches can see it now.",
  unpublished: "Moved back to draft.",
  closed: "Test closed. Nobody can start it now.",
  reopened: "Test reopened.",
  answers_released: "Answers released. Students can now see correct answers and explanations.",
  cancelled: "Class cancelled. Students in its batches see a notice and are being emailed.",
  teacher_created: "Teacher created. We've emailed them a temporary password to log in.",
  teacher_login_sent: "Saved. We've emailed the teacher a temporary password to log in.",
  teacher_login_unsent: "Saved, but the email with the teacher's temporary password couldn't be sent. Use \"Email a new temporary password\" on their page.",
};

/** Shows a one-line confirmation after a redirect such as ?done=saved. */
export async function Flash({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const done = (await searchParams).done;
  const text = typeof done === "string" ? MESSAGES[done] : undefined;
  if (!text) return null;
  return <p role="status" className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{text}</p>;
}
