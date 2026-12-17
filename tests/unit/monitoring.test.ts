import { afterEach, describe, expect, it, vi } from "vitest";
import { reportError, stripQuery } from "@/lib/monitoring/report";
import { buildEnvelope, parseDsn } from "@/lib/monitoring/sentry";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Sentry DSN", () => {
  it("parses a DSN into its envelope URL", () => {
    expect(parseDsn("https://abc123@o42.ingest.sentry.io/7")).toEqual({
      key: "abc123", host: "o42.ingest.sentry.io", projectId: "7",
      envelopeUrl: "https://o42.ingest.sentry.io/api/7/envelope/?sentry_key=abc123&sentry_version=7",
    });
    expect(parseDsn(undefined)).toBeNull();
    expect(parseDsn("not a url")).toBeNull();
    expect(parseDsn("https://o42.ingest.sentry.io/7")).toBeNull();
  });

  it("builds a three-line envelope with the error and tags, and no headers", () => {
    const env = buildEnvelope("https://k@h.io/1", {
      message: "boom", type: "TypeError", source: "server", tags: { route: "/admin", digest: "123", empty: undefined },
      request: { url: "/admin", method: "GET" }, now: new Date("2026-12-17T00:00:00Z"),
    });
    const [head, item, event] = env.split("\n").map((l) => JSON.parse(l));
    expect(head).toMatchObject({ dsn: "https://k@h.io/1", sent_at: "2026-12-17T00:00:00.000Z" });
    expect(item).toEqual({ type: "event" });
    expect(event).toMatchObject({
      platform: "node", level: "error", exception: { values: [{ type: "TypeError", value: "boom" }] },
      tags: { source: "server", route: "/admin", digest: "123" }, request: { url: "/admin", method: "GET" },
    });
    expect(event.tags).not.toHaveProperty("empty");
    expect(event.event_id).toMatch(/^[0-9a-f]{32}$/);
  });
});

describe("reportError", () => {
  it("logs one line with the digest and drops query strings", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await reportError(Object.assign(new Error("bad"), { digest: "999" }), { source: "server", tags: {}, request: { url: "/consent?token=secret", method: "GET" } });
    const line = String(log.mock.calls[0][0]);
    expect(line).toContain('"digest":"999"');
    expect(line).toContain('"path":"/consent"');
    expect(line).not.toContain("secret");
    expect(stripQuery("/a?b=c")).toBe("/a");
  });

  it("posts to Sentry when a DSN is set, and never throws when that fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("SENTRY_DSN", "https://k@h.io/1");
    const fetchMock = vi.fn().mockRejectedValue(new Error("network down"));
    vi.stubGlobal("fetch", fetchMock);
    await expect(reportError(new Error("x"), { source: "browser", tags: {} })).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith("https://h.io/api/1/envelope/?sentry_key=k&sentry_version=7", expect.objectContaining({ method: "POST" }));
    expect(warn).toHaveBeenCalled();
  });
});
