import { buildEnvelope, parseDsn, type ErrorEvent } from "./sentry";

/** Drops the query string: links can carry one-time tokens (guardian consent, signed downloads). */
export function stripQuery(path: string | undefined): string | undefined {
  return path?.split("?")[0];
}

/**
 * Records an error: always one structured log line (visible in Netlify's function logs, searchable by digest), and,
 * when SENTRY_DSN is set, an event in Sentry. Never throws and gives Sentry at most 2 seconds.
 */
export async function reportError(err: unknown, ctx: Omit<ErrorEvent, "message" | "type" | "stack">): Promise<void> {
  const e = err instanceof Error ? err : new Error(typeof err === "string" ? err : JSON.stringify(err));
  const digest = typeof err === "object" && err !== null && "digest" in err ? String((err as { digest: unknown }).digest) : undefined;
  const tags = { ...ctx.tags, digest: ctx.tags.digest ?? digest };
  const request = ctx.request ? { ...ctx.request, url: stripQuery(ctx.request.url) } : undefined;
  console.error(`[error] ${JSON.stringify({ source: ctx.source, message: e.message, type: e.name, ...tags, path: request?.url, method: request?.method })}`, e.stack ?? "");

  const dsnText = process.env.SENTRY_DSN;
  const dsn = parseDsn(dsnText);
  if (!dsn) return;
  try {
    const body = buildEnvelope(dsnText!, { message: e.message, type: e.name, stack: e.stack, source: ctx.source, tags, request, now: ctx.now });
    await fetch(dsn.envelopeUrl, { method: "POST", body, headers: { "content-type": "application/x-sentry-envelope" }, signal: AbortSignal.timeout(2000) });
  } catch (sendErr) {
    console.warn("[error] could not send to Sentry", sendErr instanceof Error ? sendErr.message : sendErr);
  }
}
