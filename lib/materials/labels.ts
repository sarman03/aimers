import type { MaterialType } from "@/lib/db/models/material";

export const MATERIAL_TYPE_LABELS: Record<MaterialType, string> = {
  notes: "Notes",
  practice_paper: "Practice paper",
  pyq: "Previous years' papers",
  important_questions: "Important questions",
  revision: "Revision sheet",
  other: "Other",
};

export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
