export const ENQUIRY_PURPOSES = ["admission", "course", "support", "general"] as const;
export type EnquiryPurpose = (typeof ENQUIRY_PURPOSES)[number];

export const ENQUIRY_PURPOSE_LABELS: Record<EnquiryPurpose, string> = {
  admission: "New admission",
  course: "Course enquiry",
  support: "Existing student support",
  general: "General enquiry",
};
