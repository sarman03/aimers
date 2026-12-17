import { Video } from "lucide-react";
import { Container } from "@/components/ui/container";
import { SectionTitle } from "@/components/public-ui/heading";
import { cn } from "@/lib/utils";
import { Stagger, StaggerItem } from "@/components/motion/motion";

/** Small, honest mock-ups of the real product (class card, exam palette, report). They are labelled as examples. */
function ClassMock() {
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-navy-100">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-gold-200"><Video className="h-5 w-5" /></span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-navy-900">Biology: Cell structure</p>
          <p className="text-[13px] text-slate-500">Today, 5:00 PM · 60 min</p>
        </div>
      </div>
      <p className="mt-4 rounded-lg bg-emerald-50 py-2 text-center text-sm font-semibold text-emerald-700">Join class</p>
    </div>
  );
}

const PALETTE = "aaamaaanaaamnaavaaanv"; // a answered, m marked, n not answered, v not visited
function PaletteMock() {
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-navy-100">
      <p className="text-sm font-semibold text-navy-900">Question palette</p>
      <div className="mt-3 grid grid-cols-7 gap-1.5">
        {PALETTE.split("").map((s, i) => (
          <span
            key={i}
            className={cn(
              "flex aspect-square items-center justify-center rounded-md text-[11px] font-semibold tabular-nums",
              s === "a" && "bg-emerald-500 text-white",
              s === "m" && "bg-violet-500 text-white",
              s === "n" && "bg-rose-100 text-rose-700",
              s === "v" && "bg-slate-100 text-slate-500",
            )}
          >
            {i + 1}
          </span>
        ))}
      </div>
    </div>
  );
}

const BARS = [
  { label: "Biology", value: 82 },
  { label: "Chemistry", value: 64 },
  { label: "Physics", value: 71 },
];
function ReportMock() {
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-navy-100">
      <p className="text-sm font-semibold text-navy-900">Accuracy by subject</p>
      <ul className="mt-3 space-y-2.5">
        {BARS.map((b) => (
          <li key={b.label} className="grid grid-cols-[5.5rem_1fr_2.5rem] items-center gap-2 text-[13px]">
            <span className="text-slate-600">{b.label}</span>
            <span className="h-2 rounded-full bg-slate-100"><span className="block h-2 rounded-full bg-navy-700" style={{ width: `${b.value}%` }} /></span>
            <span className="text-right font-semibold tabular-nums text-navy-900">{b.value}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const STEPS = [
  { title: "Learn in live classes", text: "Join scheduled classes on Google Meet from your dashboard, ask questions as you go, and keep the notes for revision.", mock: <ClassMock /> },
  { title: "Practise in a real exam screen", text: "Chapter tests and full mocks with a timer, a question palette and marking for review, just like the real exam.", mock: <PaletteMock /> },
  { title: "See exactly what to fix", text: "Results arrive straight after you submit, with accuracy by subject and chapter so you know what to study next.", mock: <ReportMock /> },
];

export function HowItWorks() {
  return (
    <section className="py-20 sm:py-28">
      <Container>
        <SectionTitle title="How preparing with Aimers works" description="Three things, repeated every week until the exam." />
        <Stagger as="ol" step={0.12} className="mt-12 grid gap-5 lg:grid-cols-3">
          {STEPS.map((s, i) => (
            <StaggerItem as="li" key={s.title} className="flex flex-col rounded-[28px] bg-mist p-6 sm:p-8">
              <span className="font-display text-sm font-semibold text-gold-700">Step {i + 1}</span>
              <h3 className="mt-2 font-display text-2xl font-bold text-navy-900">{s.title}</h3>
              <p className="mt-3 text-[15px] leading-relaxed text-slate-600">{s.text}</p>
              <div aria-hidden className="mt-auto pt-8">{s.mock}</div>
            </StaggerItem>
          ))}
        </Stagger>
        <p className="mt-4 text-[13px] text-slate-500">Screens shown are examples of the student dashboard.</p>
      </Container>
    </section>
  );
}
