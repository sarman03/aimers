"use client";

import { ChevronDown, ChevronUp, EyeOff, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { ViewError, loadMaterial, stampWatermark, type LoadedMaterial, type PagedDoc } from "./material-doc";

const ZOOMS = [1, 1.25, 1.5, 2, 2.5, 3];
const MAX_PAGE_WIDTH = 960;

type Status = { kind: "loading" } | { kind: "ready"; material: LoadedMaterial } | { kind: "error"; message: string };

/**
 * Shows a study material on the page with the reader's details across it, and without a way to download, print or
 * select it. This deters copying; it can't prevent it, because a website can't stop screenshots.
 */
export function MaterialViewer({ materialId, title, watermark }: { materialId: string; title: string; watermark: string[] }) {
  const [status, setStatus] = useState<Status>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [zoom, setZoom] = useState(0);
  const [page, setPage] = useState(1);
  const [away, setAway] = useState(false);
  const [width, setWidth] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctl = new AbortController();
    let doc: PagedDoc | null = null;
    loadMaterial(materialId, ctl.signal).then(
      (material) => {
        if (material.kind === "pages") doc = material.doc;
        if (ctl.signal.aborted) doc?.close();
        else setStatus({ kind: "ready", material });
      },
      (err: unknown) => {
        if (ctl.signal.aborted) return;
        if (!(err instanceof ViewError)) console.error("[materials] viewer", err);
        setStatus({ kind: "error", message: err instanceof ViewError ? err.message : "Couldn't open this material. Check your connection and try again." });
      },
    );
    return () => {
      ctl.abort();
      doc?.close();
    };
  }, [materialId, attempt]);

  // Blur while another window is in front (some snipping tools count as one), and block the print and save shortcuts.
  useEffect(() => {
    const hide = () => setAway(true);
    const show = () => setAway(false);
    const onVisibility = () => (document.hidden ? hide() : show());
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && ["p", "s"].includes(e.key.toLowerCase())) e.preventDefault();
    };
    window.addEventListener("blur", hide);
    window.addEventListener("focus", show);
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("blur", hide);
      window.removeEventListener("focus", show);
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    const el = scroller.current!;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Keep the same spot in view when the zoom changes.
  const lastZoom = useRef(ZOOMS[0]);
  useLayoutEffect(() => {
    const el = scroller.current!;
    const by = ZOOMS[zoom] / lastZoom.current;
    lastZoom.current = ZOOMS[zoom];
    if (by !== 1) el.scrollTo({ top: el.scrollTop * by, left: (el.scrollLeft + el.clientWidth / 2) * by - el.clientWidth / 2 });
  }, [zoom]);

  const material = status.kind === "ready" ? status.material : null;
  const pages = material?.kind === "pages" ? material.doc.pages : 1;
  const pageEls = () => [...scroller.current!.querySelectorAll<HTMLElement>("[data-page]")];
  const onScroll = () => {
    const box = scroller.current!.getBoundingClientRect();
    const i = pageEls().findIndex((el) => el.getBoundingClientRect().bottom > box.top + box.height / 2);
    if (i >= 0) setPage(i + 1);
  };
  const goTo = (n: number) => {
    const el = pageEls()[n - 1];
    if (el) scroller.current!.scrollBy({ top: el.getBoundingClientRect().top - scroller.current!.getBoundingClientRect().top - 12 });
  };
  const pageWidth = Math.min(MAX_PAGE_WIDTH, Math.max(0, width - 24)) * ZOOMS[zoom];

  return (
    <>
      <p className="hidden print:block">Study material can&rsquo;t be printed. Read it on the Aimers website.</p>
      <section aria-label={title} className="mt-5 overflow-hidden rounded-2xl border border-navy-100 bg-white print:hidden">
        <div role="toolbar" aria-label="Viewer controls" className="flex items-center justify-between gap-2 border-b border-navy-100 px-2 py-1.5 sm:px-3">
          <div className="flex items-center gap-1">
            {pages > 1 && (
              <>
                <ToolButton label="Previous page" disabled={page <= 1} onClick={() => goTo(page - 1)}><ChevronUp className="h-5 w-5" aria-hidden /></ToolButton>
                <ToolButton label="Next page" disabled={page >= pages} onClick={() => goTo(page + 1)}><ChevronDown className="h-5 w-5" aria-hidden /></ToolButton>
              </>
            )}
            {material?.kind === "pages" && <span className="px-1 text-sm tabular-nums text-slate-700">Page {page} of {pages}</span>}
          </div>
          <div className="flex items-center gap-1">
            <ToolButton label="Zoom out" disabled={!material || zoom === 0} onClick={() => setZoom(zoom - 1)}><ZoomOut className="h-5 w-5" aria-hidden /></ToolButton>
            <span className="w-12 text-center text-sm tabular-nums text-slate-700">{Math.round(ZOOMS[zoom] * 100)}%</span>
            <ToolButton label="Zoom in" disabled={!material || zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)}><ZoomIn className="h-5 w-5" aria-hidden /></ToolButton>
          </div>
        </div>

        <div className="relative">
          <div
            ref={scroller}
            tabIndex={0}
            role="region"
            aria-label="Pages"
            onScroll={onScroll}
            onContextMenu={(e) => e.preventDefault()}
            onCopy={(e) => e.preventDefault()}
            onDragStart={(e) => e.preventDefault()}
            className={`relative h-[78dvh] min-h-80 select-none overflow-auto bg-slate-200 p-3 [-webkit-touch-callout:none] ${away ? "blur-xl" : ""}`}
          >
            {material?.kind === "pages" && width > 0 && (
              <div className="mx-auto grid gap-3" style={{ width: pageWidth }}>
                {Array.from({ length: pages }, (_, i) => (
                  <PageCanvas key={i} doc={material.doc} n={i + 1} width={pageWidth} watermark={watermark} root={scroller} />
                ))}
              </div>
            )}
            {material?.kind === "text" && <TextPage text={material.text} zoom={ZOOMS[zoom]} watermark={watermark} />}
            {status.kind === "loading" && <p role="status" className="grid h-full place-items-center text-sm font-semibold text-slate-700">Opening…</p>}
            {status.kind === "error" && (
              <div role="alert" className="grid h-full place-content-center justify-items-center gap-4 p-6 text-center">
                <p className="max-w-sm text-sm font-semibold text-navy-900">{status.message}</p>
                <button
                  type="button"
                  onClick={() => { setStatus({ kind: "loading" }); setAttempt(attempt + 1); }}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-navy-900 px-4 text-sm font-semibold text-white hover:bg-navy-800"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden /> Try again
                </button>
              </div>
            )}
          </div>
          {away && (
            <button type="button" onClick={() => setAway(false)} className="absolute inset-0 grid place-content-center justify-items-center gap-2 bg-white/40 text-sm font-semibold text-navy-900">
              <EyeOff className="h-6 w-6" aria-hidden /> Hidden while you&rsquo;re in another window. Tap to continue.
            </button>
          )}
        </div>
      </section>
    </>
  );
}

function ToolButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="grid h-11 w-11 place-items-center rounded-xl text-navy-900 hover:bg-mist disabled:opacity-35">
      {children}
    </button>
  );
}

/** One page. It is drawn only while it's near the visible part, so long files don't fill a phone's memory. */
function PageCanvas({ doc, n, width, watermark, root }: { doc: PagedDoc; n: number; width: number; watermark: string[]; root: RefObject<HTMLDivElement | null> }) {
  const holder = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [ratio, setRatio] = useState(doc.ratio);
  const [failed, setFailed] = useState(false);
  const mark = watermark.join("\n");

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { root: root.current, rootMargin: "100% 0px" });
    io.observe(holder.current!);
    return () => io.disconnect();
  }, [root]);

  useEffect(() => {
    const el = holder.current!;
    if (!near) {
      el.replaceChildren();
      return;
    }
    const ctl = new AbortController();
    doc.draw(n, width * Math.min(2, window.devicePixelRatio || 1), ctl.signal).then(
      (canvas) => {
        if (ctl.signal.aborted) return;
        stampWatermark(canvas, mark.split("\n"));
        canvas.className = "block h-full w-full";
        el.replaceChildren(canvas);
        setRatio(canvas.height / canvas.width);
        setFailed(false);
      },
      (err: unknown) => {
        if (ctl.signal.aborted) return;
        console.error(`[materials] page ${n}`, err);
        setFailed(true);
      },
    );
    return () => ctl.abort();
  }, [doc, n, width, near, mark]);

  return (
    <div data-page={n} role="img" aria-label={`Page ${n}`} className="relative bg-white shadow-sm" style={{ width, height: width * ratio }}>
      <div ref={holder} className="h-full w-full" />
      {failed && <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm font-semibold text-slate-700">Page {n} couldn&rsquo;t be shown.</p>}
    </div>
  );
}

const escapeXml = (s: string) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);

function TextPage({ text, zoom, watermark }: { text: string; zoom: number; watermark: string[] }) {
  const w = Math.max(...watermark.map((l) => l.length)) * 8 + 60;
  const lines = watermark.map((l, i) => `<text x="${w / 2}" y="${90 + i * 18}">${escapeXml(l)}</text>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="190"><g transform="rotate(-20 ${w / 2} 95)" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="600" fill="rgb(40,50,80)" fill-opacity="0.17">${lines}</g></svg>`;
  return (
    <div data-page={1} className="relative mx-auto min-h-full max-w-[960px] bg-white p-5 shadow-sm sm:p-8">
      <p className="whitespace-pre-wrap text-navy-900 [overflow-wrap:anywhere]" style={{ fontSize: `${zoom}rem`, lineHeight: 1.6 }}>{text}</p>
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{ backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(svg)}")` }} />
    </div>
  );
}
