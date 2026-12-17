/**
 * The home hero background: an answer sheet laid out as tiles. Each tile holds one question (number + bubbles A to D);
 * about half are answered, and those bubbles fill in gold once on load. A few answered tiles glow slowly.
 * Pure CSS (globals.css: .sheet-fill, .tile-glow, .hero-sheet-mask), so it plays before JavaScript loads.
 * Decorative only: hidden from screen readers and from pointer events.
 */
const CELL_W = 176;
const CELL_H = 56;
const COLS = 9;
const ROWS = 14;
const LETTERS = ["A", "B", "C", "D"];

// Deterministic answers so the server and the browser render the same sheet.
const answerFor = (q: number) => (q * 7 + (q >> 2)) % 4;
// Tiles that glow, all away from the text: around the edges for the home hero, on the right for page headers.
const GLOWING_CENTRE = new Set([1, 8, 11, 24, 33, 45, 62, 71, 98, 102, 108, 116]);
const GLOWING_SIDE = new Set([7, 17, 24, 34, 44, 51]);

/** `centre`: the home hero (clear in the middle). `side`: page headers (shows on the right only, hidden on phones). */
export function HeroSheet({ variant = "centre" }: { variant?: "centre" | "side" }) {
  const side = variant === "side";
  const glowingSet = side ? GLOWING_SIDE : GLOWING_CENTRE;
  const cells = Array.from({ length: COLS * (side ? 8 : ROWS) }, (_, q) => q);
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 -z-10 ${side ? "hidden md:block" : ""}`}>
      {!side && <div className="absolute left-1/2 top-[42%] h-[30rem] w-[52rem] max-w-[160vw] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold-400/10 blur-3xl" />}
      <div className={`${side ? "hero-sheet-mask-side" : "hero-sheet-mask"} absolute inset-0`}>
        <div
          className="absolute left-1/2 top-0 grid -translate-x-1/2 border-l border-t border-white/[0.06]"
          style={{ gridTemplateColumns: `repeat(${COLS}, ${CELL_W}px)`, gridAutoRows: `${CELL_H}px` }}
        >
          {cells.map((q) => {
            const glowing = glowingSet.has(q);
            const answer = q % 2 === 0 || glowing ? answerFor(q) : -1;
            return (
              <div key={q} className="relative flex items-center justify-center gap-1.5 border-b border-r border-white/[0.06]">
                {glowing && (
                  <span
                    className="tile-glow absolute inset-0 bg-gold-300/[0.10] shadow-[inset_0_0_0_1px_rgb(230_198_92/0.4),0_0_36px_rgb(230_198_92/0.18)]"
                    style={{ animationDelay: `${-(q % 7) * 1.4}s` }}
                  />
                )}
                <span className="relative w-6 text-right font-display text-[11px] tabular-nums text-white/25">{q + 1}</span>
                {LETTERS.map((l, i) => (
                  <span key={l} className="relative flex h-5 w-5 items-center justify-center rounded-full text-[9px] text-white/25 ring-1 ring-inset ring-white/15">
                    {l}
                    {i === answer && (
                      <span
                        className="sheet-fill absolute inset-0 rounded-full bg-gold-300/55"
                        style={{ animationDelay: `${0.4 + ((q * 37) % 60) * 0.035}s` }}
                      />
                    )}
                  </span>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
