"use client";

import { Check, ChevronLeft, ChevronRight, CloudOff, Flag, LayoutGrid, Loader2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ExamPayload } from "@/lib/exams/views";
import { OPTION_LETTERS } from "@/lib/questions/labels";
import { cn } from "@/lib/utils";

type Answer = { selectedOptionId: string | null; markedForReview: boolean };
type Status = "not_visited" | "not_answered" | "answered" | "marked" | "answered_marked";
type SaveState = "saved" | "saving" | "offline" | "signed_out";
/** What survives a reload: answers not yet confirmed by the server, which questions were opened, and where the student was. */
type Stored = { queue: Record<string, Answer>; visited: string[]; index: number };

const SAVE_DELAY_MS = 300;
const RETRY_MS = 5000;
const storageKey = (attemptId: string) => `aimers-exam:${attemptId}`;

function readStored(attemptId: string): Stored | null {
  try {
    const raw = window.localStorage.getItem(storageKey(attemptId));
    return raw ? (JSON.parse(raw) as Stored) : null;
  } catch {
    return null;
  }
}

const STATUS_LABEL: Record<Status, string> = {
  not_visited: "Not visited",
  not_answered: "Not answered",
  answered: "Answered",
  marked: "Marked for review",
  answered_marked: "Answered and marked for review",
};
const STATUS_CLASS: Record<Status, string> = {
  not_visited: "border-slate-300 bg-white text-navy-900",
  not_answered: "border-red-700 bg-red-700 text-white",
  answered: "border-emerald-700 bg-emerald-700 text-white",
  marked: "border-violet-700 bg-violet-700 text-white",
  answered_marked: "border-violet-700 bg-violet-700 text-white ring-2 ring-emerald-600 ring-offset-2",
};

function clock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function spokenTime(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60000));
  return m >= 1 ? `${m} minute${m === 1 ? "" : "s"} left` : "less than a minute left";
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function ExamScreen({ payload }: { payload: ExamPayload }) {
  const router = useRouter();
  const { attemptId, questions, sections } = payload;
  const resultsHref = `/student/attempts/${attemptId}`;

  // Rendered only in the browser (see exam-loader), so the saved state can be read while initialising.
  const [stored] = useState(() => readStored(attemptId));
  const [answers, setAnswers] = useState<Record<string, Answer>>(() => ({ ...payload.answers, ...(stored?.queue ?? {}) }));
  // Every question has an (empty) answer slot from the start, so only answered or marked ones count as visited.
  const [visited, setVisited] = useState<Set<string>>(() => new Set([
    ...(stored?.visited ?? []),
    ...Object.entries(payload.answers).filter(([, a]) => a.selectedOptionId || a.markedForReview).map(([k]) => k),
    questions[0]?.key,
  ].filter(Boolean)));
  const [index, setIndex] = useState(() => Math.min(Math.max(stored?.index ?? 0, 0), questions.length - 1));
  const [remaining, setRemaining] = useState<number | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [announcement, setAnnouncement] = useState("");
  const [phase, setPhase] = useState<"exam" | "submitting" | "time_up">("exam");
  const [submitError, setSubmitError] = useState("");

  const queue = useRef(new Map<string, Answer>(Object.entries(stored?.queue ?? {})));
  const visitedRef = useRef(visited);
  const indexRef = useRef(index);
  const offset = useRef(0);
  const flushing = useRef<Promise<void> | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const finished = useRef(false);
  const submitDialog = useRef<HTMLDialogElement>(null);
  const paletteDialog = useRef<HTMLDialogElement>(null);

  const current = questions[index];
  const section = sections.find((s) => s.key === current?.sectionKey);
  const answer = current ? answers[current.key] : undefined;

  const persist = useCallback(() => {
    try {
      const data: Stored = { queue: Object.fromEntries(queue.current), visited: [...visitedRef.current], index: indexRef.current };
      window.localStorage.setItem(storageKey(attemptId), JSON.stringify(data));
    } catch {
      // Private mode or a full disk: saving still works online, it just won't survive a reload.
    }
  }, [attemptId]);

  const goToResults = useCallback(() => {
    finished.current = true;
    try { window.localStorage.removeItem(storageKey(attemptId)); } catch { /* ignore */ }
    router.replace(resultsHref);
  }, [attemptId, resultsHref, router]);

  /** Sends queued answers one at a time, oldest first. Only one run at a time; callers can await it. */
  const flush = useCallback((): Promise<void> => {
    if (flushing.current) return flushing.current;
    const run = (async () => {
      while (queue.current.size > 0 && !finished.current) {
        const [key, sent] = queue.current.entries().next().value as [string, Answer];
        setSaveState("saving");
        const startedAt = Date.now();
        let res: Response;
        try {
          res = await fetch(`/api/attempts/${attemptId}/answers/${encodeURIComponent(key)}`, {
            method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(sent), cache: "no-store",
          });
        } catch {
          setSaveState("offline");
          return;
        }
        if (res.ok) {
          const body = (await res.json().catch(() => ({}))) as { serverNow?: string };
          if (body.serverNow) offset.current = Date.parse(body.serverNow) - (startedAt + Date.now()) / 2;
          // A newer choice for the same question may have been queued meanwhile; keep that one.
          if (queue.current.get(key) === sent) queue.current.delete(key);
          persist();
          continue;
        }
        if (res.status === 409 || res.status === 404) return goToResults(); // submitted elsewhere, or time ran out
        if (res.status === 401) {
          setSaveState("signed_out");
          return;
        }
        if (res.status === 400) {
          queue.current.delete(key); // not a valid answer for this question: drop it rather than retry forever
          persist();
          continue;
        }
        setSaveState("offline");
        return;
      }
      if (queue.current.size === 0) setSaveState("saved");
    })().finally(() => {
      flushing.current = null;
    });
    flushing.current = run;
    return run;
  }, [attemptId, goToResults, persist]);

  const setAnswer = useCallback((key: string, next: Answer) => {
    setAnswers((a) => ({ ...a, [key]: next }));
    queue.current.set(key, next);
    persist();
    setSaveState("saving");
    clearTimeout(debounce.current);
    debounce.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
  }, [flush, persist]);

  const goTo = useCallback((i: number) => {
    const next = Math.min(Math.max(i, 0), questions.length - 1);
    const key = questions[next].key;
    indexRef.current = next;
    setIndex(next);
    if (!visitedRef.current.has(key)) {
      visitedRef.current = new Set(visitedRef.current).add(key);
      setVisited(visitedRef.current);
    }
    persist();
    document.getElementById("question-text")?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [persist, questions]);

  const submit = useCallback(async (auto: boolean) => {
    if (finished.current) return;
    setSubmitError("");
    setPhase(auto ? "time_up" : "submitting");
    clearTimeout(debounce.current);
    await flush();
    if (queue.current.size > 0) await flush();
    if (!auto && queue.current.size > 0) {
      setPhase("exam");
      setSubmitError("Some answers haven't reached the server yet. Check your connection and try again.");
      return;
    }
    // Keep trying: the server also submits the attempt itself once time runs out, so nothing is lost by waiting.
    for (let n = 0; !finished.current; n++) {
      try {
        const res = await fetch(`/api/attempts/${attemptId}/submit`, { method: "POST", cache: "no-store" });
        if (res.ok || res.status === 409 || res.status === 404) return goToResults();
        if (res.status === 401) {
          setSaveState("signed_out");
          setPhase("exam");
          return;
        }
      } catch {
        setSaveState("offline");
      }
      await sleep(Math.min(2000 * 2 ** n, 15000));
    }
  }, [attemptId, flush, goToResults]);

  const submitRef = useRef(submit);
  useEffect(() => {
    submitRef.current = submit;
  }, [submit]);

  // The countdown follows the server's clock: the offset starts from the page's server time and is corrected by every save.
  useEffect(() => {
    offset.current = Date.parse(payload.serverNow) - Date.now();
    const deadline = Date.parse(payload.deadline);
    const warned = new Set<number>();
    const tick = () => {
      const left = deadline - (Date.now() + offset.current);
      setRemaining(left);
      for (const m of [5, 1]) {
        if (left <= m * 60_000 && left > 0 && !warned.has(m)) {
          warned.add(m);
          if (left > (m - 1) * 60_000 + 30_000) setAnnouncement(m === 5 ? "5 minutes left." : "1 minute left. The test submits itself when time runs out.");
        }
      }
      if (left <= 0) {
        clearInterval(id);
        void submitRef.current(true);
      }
    };
    const id = setInterval(tick, 500);
    const first = setTimeout(tick, 0);
    return () => {
      clearInterval(id);
      clearTimeout(first);
    };
  }, [payload.deadline, payload.serverNow]);

  // Answers kept on this device from before a reload, or while offline, are sent now and retried until they arrive.
  useEffect(() => {
    const retry = () => {
      if (queue.current.size > 0) void flush();
    };
    const first = setTimeout(retry, 0);
    const id = setInterval(retry, RETRY_MS);
    window.addEventListener("online", retry);
    const warn = (e: BeforeUnloadEvent) => {
      if (queue.current.size > 0 && !finished.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      clearTimeout(first);
      clearInterval(id);
      window.removeEventListener("online", retry);
      window.removeEventListener("beforeunload", warn);
    };
  }, [flush]);

  const statusOf = useCallback((key: string): Status => {
    const a = answers[key];
    const answered = Boolean(a?.selectedOptionId);
    if (a?.markedForReview) return answered ? "answered_marked" : "marked";
    if (answered) return "answered";
    return visited.has(key) ? "not_answered" : "not_visited";
  }, [answers, visited]);

  const counts = useMemo(() => {
    const c: Record<Status, number> = { not_visited: 0, not_answered: 0, answered: 0, marked: 0, answered_marked: 0 };
    for (const q of questions) c[statusOf(q.key)] += 1;
    return c;
  }, [questions, statusOf]);
  const answeredCount = counts.answered + counts.answered_marked;
  const costly = new Set(sections.filter((s) => s.blankMarks > 0).map((s) => s.key));
  const costlyBlanks = questions.filter((q) => costly.has(q.sectionKey) && !answers[q.key]?.selectedOptionId).length;

  if (!current) return <p className="p-8">This test has no questions.</p>;

  const last = index === questions.length - 1;
  const lowTime = remaining !== null && remaining <= 5 * 60_000;
  const busy = phase !== "exam";

  const palette = (inDrawer: boolean) => (
    <div className="grid gap-5">
      {sections.map((s) => {
        const qs = questions.filter((q) => q.sectionKey === s.key);
        if (qs.length === 0) return null;
        return (
          <div key={s.key}>
            {sections.length > 1 && <p className="mb-2 text-sm font-bold text-navy-900">{s.name}</p>}
            <ol className="grid grid-cols-5 gap-2 sm:grid-cols-6 lg:grid-cols-5">
              {qs.map((q) => {
                const st = statusOf(q.key);
                const i = questions.indexOf(q);
                return (
                  <li key={q.key}>
                    <button
                      type="button"
                      onClick={() => { goTo(i); if (inDrawer) paletteDialog.current?.close(); }}
                      aria-label={`Question ${q.number}: ${STATUS_LABEL[st]}`}
                      aria-current={i === index ? "step" : undefined}
                      className={cn(
                        "flex h-11 w-full items-center justify-center rounded-lg border-2 text-sm font-bold tabular-nums",
                        STATUS_CLASS[st],
                        i === index && "outline outline-2 outline-offset-2 outline-gold-500",
                      )}
                    >
                      {q.number}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        );
      })}
      <ul className="grid gap-2 border-t border-navy-100 pt-4 text-xs text-slate-700" aria-label="What the colours mean">
        {(Object.keys(STATUS_LABEL) as Status[]).map((st) => (
          <li key={st} className="flex items-center gap-2">
            <span aria-hidden className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 text-[10px] font-bold", STATUS_CLASS[st])}>{counts[st]}</span>
            {STATUS_LABEL[st]} <span className="sr-only">: {counts[st]}</span>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50">
      <header className="sticky top-0 z-20 border-b border-navy-100 bg-white">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2">
          <h1 className="min-w-0 flex-1 truncate text-base font-bold text-navy-900 sm:text-lg">{payload.title}</h1>
          <SaveIndicator state={saveState} />
          <div
            role="timer"
            aria-label={remaining === null ? "Time left" : `Time left: ${spokenTime(remaining)}`}
            className={cn(
              "rounded-lg px-3 py-1.5 font-mono text-lg font-bold tabular-nums",
              lowTime ? "bg-red-700 text-white" : "bg-navy-900 text-white",
            )}
          >
            {remaining === null ? "--:--" : clock(remaining)}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => { setSubmitError(""); submitDialog.current?.showModal(); }}
            className="hidden min-h-11 rounded-lg bg-gold-500 px-4 text-sm font-bold text-navy-950 hover:bg-gold-400 disabled:opacity-60 sm:inline-flex sm:items-center"
          >
            Submit test
          </button>
        </div>
        <p aria-live="polite" role="status" className="sr-only">{announcement}</p>
        {lowTime && remaining !== null && remaining > 0 && (
          <p className="bg-red-50 px-4 py-1 text-center text-sm font-semibold text-red-800">{remaining <= 60_000 ? "Less than a minute left." : `${spokenTime(remaining)[0].toUpperCase()}${spokenTime(remaining).slice(1)}.`}</p>
        )}
        {saveState === "signed_out" && (
          <p role="alert" className="bg-red-50 px-4 py-2 text-center text-sm font-semibold text-red-800">
            You&rsquo;ve been signed out. Your answers are kept on this device. <a href={`/login?next=/exam/${attemptId}`} className="underline underline-offset-4">Log in again</a> to send them.
          </p>
        )}
      </header>

      <div className="mx-auto grid w-full max-w-7xl flex-1 gap-6 px-4 py-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <main id="main" className="min-w-0 pb-28 lg:pb-6">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 text-sm text-slate-600">
            <p>
              <span className="font-bold text-navy-900">Question {current.number}</span> of {questions.length}
              {section && sections.length > 1 && <> · {section.name}</>}
            </p>
            {section && <p>+{section.marksPerQuestion} right{section.negativeMarks ? ` · −${section.negativeMarks} wrong` : " · no negative marks"}{section.blankMarks ? ` · −${section.blankMarks} blank` : ""}</p>}
          </div>

          <div className="rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
            <p id="question-text" tabIndex={-1} className="whitespace-pre-line text-lg text-navy-900 outline-none [overflow-wrap:anywhere]">{current.text}</p>
            {/* eslint-disable-next-line @next/next/no-img-element -- question images come from /media or an imported https link */}
            {current.image && <img src={current.image} alt={`Figure for question ${current.number}`} className="mt-4 max-h-80 max-w-full rounded-lg border border-navy-100 object-contain" />}

            <fieldset className="mt-5">
              <legend className="sr-only">Options for question {current.number}</legend>
              <div className="grid gap-2.5">
                {current.options.map((o, i) => {
                  const chosen = answer?.selectedOptionId === o.id;
                  return (
                    <label
                      key={o.id}
                      className={cn(
                        "flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border-2 p-3 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-gold-500",
                        chosen ? "border-navy-900 bg-navy-50" : "border-navy-100 hover:border-navy-300",
                      )}
                    >
                      <input
                        type="radio"
                        name={`q-${current.key}`}
                        value={o.id}
                        checked={chosen}
                        disabled={busy}
                        onChange={() => setAnswer(current.key, { selectedOptionId: o.id, markedForReview: answer?.markedForReview ?? false })}
                        className="sr-only"
                      />
                      <span aria-hidden className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold", chosen ? "bg-navy-900 text-white" : "bg-navy-50 text-navy-900")}>
                        {chosen ? <Check className="h-4 w-4" /> : OPTION_LETTERS[i]}
                      </span>
                      <span className="min-w-0 pt-1">
                        <span className="sr-only">Option {OPTION_LETTERS[i]}: </span>
                        {o.text && <span className="block whitespace-pre-line text-navy-900 [overflow-wrap:anywhere]">{o.text}</span>}
                        {/* eslint-disable-next-line @next/next/no-img-element -- see above */}
                        {o.image && <img src={o.image} alt={`Option ${OPTION_LETTERS[i]} figure`} className="mt-1 max-h-48 max-w-full rounded-lg border border-navy-100 object-contain" />}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </div>
        </main>

        <aside aria-label="Question palette" className="hidden lg:block">
          <div className="sticky top-20 rounded-2xl border border-navy-100 bg-white p-4">
            <p className="mb-3 text-sm text-slate-600"><span className="font-bold text-navy-900">{answeredCount}</span> of {questions.length} answered</p>
            {palette(false)}
          </div>
        </aside>
      </div>

      <nav aria-label="Question navigation" className="fixed inset-x-0 bottom-0 z-20 border-t border-navy-100 bg-white lg:sticky">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 py-2.5">
          <button type="button" onClick={() => goTo(index - 1)} disabled={index === 0 || busy} className={navButton}>
            <ChevronLeft className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Previous</span><span className="sr-only sm:hidden">Previous</span>
          </button>
          <button type="button" onClick={() => paletteDialog.current?.showModal()} className={cn(navButton, "lg:hidden")}>
            <LayoutGrid className="h-4 w-4" aria-hidden /> {answeredCount}/{questions.length}<span className="sr-only"> answered. Open question palette</span>
          </button>
          <button
            type="button"
            disabled={busy || !answer?.selectedOptionId}
            onClick={() => setAnswer(current.key, { selectedOptionId: null, markedForReview: answer?.markedForReview ?? false })}
            className={cn(navButton, "hidden sm:inline-flex")}
          >
            Clear response
          </button>
          <div className="ml-auto flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setAnswer(current.key, { selectedOptionId: answer?.selectedOptionId ?? null, markedForReview: !answer?.markedForReview });
                if (!last && !answer?.markedForReview) goTo(index + 1);
              }}
              className={cn(navButton, "border-violet-700 text-violet-800 hover:bg-violet-50")}
            >
              <Flag className="h-4 w-4" aria-hidden />
              {answer?.markedForReview ? "Unmark" : <><span className="sm:hidden">Mark</span><span className="hidden sm:inline">{last ? "Mark for review" : "Mark for review & Next"}</span></>}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => (last ? submitDialog.current?.showModal() : goTo(index + 1))}
              className="inline-flex min-h-11 items-center gap-1 rounded-lg bg-navy-900 px-4 text-sm font-bold text-white hover:bg-navy-800 disabled:opacity-60"
            >
              {last ? "Finish" : <>Save &amp; Next <ChevronRight className="h-4 w-4" aria-hidden /></>}
            </button>
          </div>
        </div>
        <div className="flex gap-2 px-4 pb-2.5 sm:hidden">
          <button
            type="button"
            disabled={busy || !answer?.selectedOptionId}
            onClick={() => setAnswer(current.key, { selectedOptionId: null, markedForReview: answer?.markedForReview ?? false })}
            className={cn(navButton, "flex-1 justify-center")}
          >
            Clear response
          </button>
          <button type="button" disabled={busy} onClick={() => { setSubmitError(""); submitDialog.current?.showModal(); }} className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg bg-gold-500 px-4 text-sm font-bold text-navy-950 disabled:opacity-60">
            Submit test
          </button>
        </div>
      </nav>

      <dialog ref={paletteDialog} aria-labelledby="palette-title" className="m-0 mt-auto max-h-[80dvh] w-full max-w-none rounded-t-2xl p-0 backdrop:bg-navy-950/50 lg:hidden">
        <div className="sticky top-0 flex items-center justify-between border-b border-navy-100 bg-white px-4 py-2">
          <h2 id="palette-title" className="font-bold text-navy-900">Questions · {answeredCount} of {questions.length} answered</h2>
          <button type="button" onClick={() => paletteDialog.current?.close()} aria-label="Close question palette" className="inline-flex h-11 w-11 items-center justify-center rounded-lg hover:bg-navy-50">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="p-4">{palette(true)}</div>
      </dialog>

      <dialog ref={submitDialog} aria-labelledby="submit-title" className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-2xl p-0 backdrop:bg-navy-950/50">
        <div className="p-6">
          <h2 id="submit-title" className="text-xl font-extrabold text-navy-900">Submit the test?</h2>
          <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-emerald-50 p-3"><dt className="text-xs font-semibold text-emerald-800">Answered</dt><dd className="text-2xl font-extrabold tabular-nums text-emerald-900">{answeredCount}</dd></div>
            <div className="rounded-xl bg-red-50 p-3"><dt className="text-xs font-semibold text-red-800">Unanswered</dt><dd className="text-2xl font-extrabold tabular-nums text-red-900">{questions.length - answeredCount}</dd></div>
            <div className="rounded-xl bg-violet-50 p-3"><dt className="text-xs font-semibold text-violet-800">Marked</dt><dd className="text-2xl font-extrabold tabular-nums text-violet-900">{counts.marked + counts.answered_marked}</dd></div>
          </dl>
          <p className="mt-4 text-sm text-slate-600">You can&rsquo;t change your answers after submitting.{remaining !== null && remaining > 0 && ` You still have ${spokenTime(remaining)}.`}</p>
          {costlyBlanks > 0 && (
            <p className="mt-3 rounded-lg bg-gold-50 p-3 text-sm font-medium text-navy-900">
              {costlyBlanks === 1 ? "1 question is blank. You lose marks for it." : `${costlyBlanks} questions are blank. You lose marks for these.`}{payload.skipOption && " Choose E if you don't know."}
            </p>
          )}
          {submitError && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800">{submitError}</p>}
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => submitDialog.current?.close()} disabled={phase === "submitting"} className={navButton}>Keep working</button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void submit(false)}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-gold-500 px-4 text-sm font-bold text-navy-950 hover:bg-gold-400 disabled:opacity-60"
            >
              {phase === "submitting" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {phase === "submitting" ? "Submitting…" : "Submit test"}
            </button>
          </div>
        </div>
      </dialog>

      {phase === "time_up" && (
        <div role="alertdialog" aria-modal="true" aria-labelledby="timeup-title" className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/70 p-4">
          <div className="max-w-sm rounded-2xl bg-white p-6 text-center">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-navy-800" aria-hidden />
            <h2 id="timeup-title" className="mt-3 text-xl font-extrabold text-navy-900">Time&rsquo;s up</h2>
            <p className="mt-2 text-sm text-slate-600">Submitting your answers{saveState === "offline" ? ". Waiting for the connection to come back…" : "…"}</p>
          </div>
        </div>
      )}
    </div>
  );
}

const navButton = "inline-flex min-h-11 items-center gap-1 rounded-lg border border-navy-200 px-3 text-sm font-semibold text-navy-900 hover:bg-navy-50 disabled:opacity-40";

function SaveIndicator({ state }: { state: SaveState }) {
  if (state === "offline") {
    return (
      <span role="status" className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900">
        <CloudOff className="h-3.5 w-3.5" aria-hidden /> <span className="hidden sm:inline">Offline: answers kept on this device</span><span className="sm:hidden">Offline</span>
      </span>
    );
  }
  if (state === "saving") return <span role="status" className="hidden text-xs font-medium text-slate-600 sm:inline">Saving…</span>;
  if (state === "saved") return <span role="status" className="hidden text-xs font-medium text-emerald-800 sm:inline">All answers saved</span>;
  return null;
}
