import { describe, expect, it } from "vitest";
import { subscribeUrl, youtubeId } from "@/lib/content/videos";
import { FREE_VIDEOS } from "@/lib/seed/free-videos";

describe("YouTube links", () => {
  it("finds the video in every usual link", () => {
    for (const url of ["https://www.youtube.com/watch?v=OP5XAqariiw", "https://youtu.be/OP5XAqariiw?si=abc", "https://m.youtube.com/watch?list=PL1&v=OP5XAqariiw", "https://youtube.com/shorts/OP5XAqariiw", "https://www.youtube.com/live/OP5XAqariiw?t=4"])
      expect(youtubeId(url)).toBe("OP5XAqariiw");
  });
  it("refuses channels, playlists, other sites and broken links", () => {
    for (const url of ["https://www.youtube.com/@Aimersbyarmaansood", "https://www.youtube.com/playlist?list=PL123", "https://evil.com/watch?v=OP5XAqariiw", "https://youtu.be/short", "/courses", "", "https://youtube.com.evil.com/watch?v=OP5XAqariiw"])
      expect(youtubeId(url)).toBeNull();
  });
  it("asks to subscribe only on a channel's address", () => {
    expect(subscribeUrl("https://www.youtube.com/@Aimersbyarmaansood")).toBe("https://www.youtube.com/@Aimersbyarmaansood?sub_confirmation=1");
    expect(subscribeUrl("https://youtu.be/OP5XAqariiw")).toBe("https://youtu.be/OP5XAqariiw");
  });
  it("starts with different, valid videos", () => {
    expect(new Set(FREE_VIDEOS.map((v) => youtubeId(`https://youtu.be/${v.id}`))).size).toBe(FREE_VIDEOS.length);
  });
});
