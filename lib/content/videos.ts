/** The groups of the free videos, in the order the Free resources page shows them. */
export const VIDEO_GROUPS = [
  { value: "prepare", label: "How to prepare", description: "Where to start, what to study and how to plan your time." },
  { value: "counselling", label: "Counselling and ranks", description: "Closing ranks, seats and how to choose. Ranks change each year, so check which year a video is about." },
  { value: "papers", label: "Papers and exam pattern", description: "Previous-year papers and sample papers, explained." },
  { value: "campus", label: "Life at PAU", description: "What to expect after you get in." },
] as const;
export type VideoGroup = (typeof VIDEO_GROUPS)[number]["value"];
export const VIDEO_GROUP_VALUES = VIDEO_GROUPS.map((g) => g.value) as [VideoGroup, ...VideoGroup[]];

const HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"]);

/** The 11-character id in any usual YouTube video link (watch, share, Shorts, live or embed), or null. */
export function youtubeId(link: string): string | null {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  if (!HOSTS.has(url.hostname)) return null;
  const path = url.pathname.split("/").filter(Boolean);
  const id = url.hostname === "youtu.be" ? path[0] : path[0] === "watch" ? url.searchParams.get("v") : ["shorts", "live", "embed"].includes(path[0]) ? path[1] : null;
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

/** The channel's address with YouTube's own "Subscribe?" question. */
export function subscribeUrl(channel: string): string {
  if (!/^https:\/\/(www\.|m\.)?youtube\.com\/(@|channel\/|c\/)/.test(channel)) return channel;
  const url = new URL(channel);
  url.search = "?sub_confirmation=1";
  return url.toString();
}
