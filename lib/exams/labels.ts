import type { ANSWER_POLICIES, TEST_TYPES } from "@/lib/db/models/test";

export const TEST_TYPE_LABELS: Record<(typeof TEST_TYPES)[number], string> = {
  live: "Live test",
  practice: "Practice test",
  chapter: "Chapter test",
  topic: "Topic test",
  subject: "Subject test",
  mock: "Full-length test",
  pyq: "Previous year paper",
  special: "Special test",
};

export const ANSWER_POLICY_LABELS: Record<(typeof ANSWER_POLICIES)[number], string> = {
  immediate: "Straight after submitting",
  after_window: "After the test window closes",
  manual: "When staff release them",
};

/** Saves are accepted for this long after the deadline, to cover the last click's network trip. */
export const SAVE_GRACE_MS = 15_000;
