/** Subject colours, chosen by the subject's place in creation order so each keeps its colour. Names are always written too. */
const PALETTE = [
  "border-l-sky-600 bg-sky-50 text-sky-950", "border-l-emerald-600 bg-emerald-50 text-emerald-950", "border-l-violet-600 bg-violet-50 text-violet-950",
  "border-l-orange-600 bg-orange-50 text-orange-950", "border-l-rose-600 bg-rose-50 text-rose-950", "border-l-teal-600 bg-teal-50 text-teal-950",
  "border-l-indigo-600 bg-indigo-50 text-indigo-950", "border-l-lime-700 bg-lime-50 text-lime-950",
];
const DOTS = ["bg-sky-600", "bg-emerald-600", "bg-violet-600", "bg-orange-600", "bg-rose-600", "bg-teal-600", "bg-indigo-600", "bg-lime-700"];

export type Colours = { box: (subjectId: string) => string; dot: (subjectId: string) => string };
export function subjectColours(subjects: { value: string }[]): Colours {
  const at = new Map(subjects.map((s, i) => [s.value, i % PALETTE.length]));
  return { box: (id) => PALETTE[at.get(id) ?? 0], dot: (id) => DOTS[at.get(id) ?? 0] };
}
export const HOUR_PX = 60;
