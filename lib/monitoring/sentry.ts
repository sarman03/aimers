import { randomBytes } from "node:crypto";

export type Dsn = { key: string; host: string; projectId: string; envelopeUrl: string };

/** "https://<key>@o1.ingest.sentry.io/123" -> the parts needed to post an event. Returns null if malformed. */
export function parseDsn(dsn: string | undefined): Dsn | null {
  if (!dsn) return null;
  try {
    const u = new URL(dsn);
    const parts = u.pathname.split("/").filter(Boolean);
    const projectId = parts.pop();
    if (!u.username || !projectId || !/^\d+$/.test(projectId)) return null;
    const prefix = parts.length ? `/${parts.join("/")}` : "";
    const envelopeUrl = `${u.protocol}//${u.host}${prefix}/api/${projectId}/envelope/?sentry_key=${encodeURIComponent(u.username)}&sentry_version=7`;
    return { key: u.username, host: u.host, projectId, envelopeUrl };
  } catch {
    return null;
  }
}

export type ErrorEvent = {
  message: string;
  type: string;
  stack?: string;
  source: "server" | "browser";
  tags: Record<string, string | undefined>;
  request?: { url?: string; method?: string };
  now?: Date;
};

/** A Sentry envelope holding one error event. Only the fields Sentry needs; no headers, cookies or bodies. */
export function buildEnvelope(dsn: string, e: ErrorEvent): string {
  const eventId = randomBytes(16).toString("hex");
  const now = e.now ?? new Date();
  const tags = Object.fromEntries(Object.entries(e.tags).filter(([, v]) => v !== undefined && v !== "")) as Record<string, string>;
  const event = {
    event_id: eventId,
    timestamp: now.getTime() / 1000,
    platform: e.source === "browser" ? "javascript" : "node",
    level: "error",
    logger: e.source,
    environment: process.env.CONTEXT || process.env.NODE_ENV || "development",
    release: process.env.COMMIT_REF || undefined,
    exception: { values: [{ type: e.type, value: e.message }] },
    tags: { source: e.source, ...tags },
    request: e.request,
    extra: e.stack ? { stack: e.stack.slice(0, 8000) } : undefined,
  };
  return [
    JSON.stringify({ event_id: eventId, sent_at: now.toISOString(), dsn }),
    JSON.stringify({ type: "event" }),
    JSON.stringify(event),
  ].join("\n");
}
