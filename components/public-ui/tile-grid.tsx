/**
 * A plain square-tile background for dark panels (login, register, guardian consent): thin grid lines, a soft gold
 * glow, and a few tiles that slowly light up and fade (`.tile-glow` in globals.css; still under reduced motion).
 * Decorative only: hidden from screen readers and from pointer events.
 */
const TILE = 64;
const COLS = 32;
const ROWS = 16;
// [column, row] of the tiles that glow. Picked (by measuring login and register from 1024 to 1920 px wide) so none
// sits under the heading, the list, the sample sheet or the form; columns 0-4 and 27+ only show on wide screens.
const LIT: [number, number][] = [
  [5, 4], [5, 8], [6, 12], [9, 2], [12, 13], [8, 14],
  [26, 3], [26, 6], [26, 10], [26, 13],
  [2, 6], [3, 11], [29, 9], [30, 4],
];

export function TileGrid() {
  return (
    <div aria-hidden className="tile-grid-mask pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="absolute left-[30%] top-1/2 h-[28rem] w-[40rem] max-w-[140vw] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold-400/10 blur-3xl" />
      <div
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
        style={{
          width: COLS * TILE,
          height: ROWS * TILE,
          backgroundImage:
            "linear-gradient(to right, rgb(255 255 255 / 0.06) 1px, transparent 1px), linear-gradient(to bottom, rgb(255 255 255 / 0.06) 1px, transparent 1px)",
          backgroundSize: `${TILE}px ${TILE}px`,
        }}
      >
        {LIT.map(([c, r], i) => (
          <span
            key={`${c}-${r}`}
            className="tile-glow absolute bg-gold-300/[0.10] shadow-[inset_0_0_0_1px_rgb(230_198_92/0.4),0_0_36px_rgb(230_198_92/0.18)]"
            style={{ left: c * TILE, top: r * TILE, width: TILE + 1, height: TILE + 1, animationDelay: `${-(i % 7) * 1.3}s` }}
          />
        ))}
      </div>
    </div>
  );
}
