"use client";

import dynamic from "next/dynamic";
import type { ExamPayload } from "@/lib/exams/views";

// Browser only: the screen restores unsent answers from localStorage as it starts, and its clock must not render on the server.
const ExamScreen = dynamic(() => import("./exam-screen").then((m) => m.ExamScreen), {
  ssr: false,
  loading: () => <p role="status" className="p-8 text-center text-slate-600">Loading your test…</p>,
});

export function ExamLoader({ payload }: { payload: ExamPayload }) {
  return <ExamScreen payload={payload} />;
}
