/** Sends a browser error to /api/client-errors. Fire and forget; never throws. At most 10 reports per page load. */
let sent = 0;

export function reportClientError(err: unknown, extra: { digest?: string; kind?: string } = {}): void {
  try {
    if (sent >= 10 || typeof navigator === "undefined") return;
    sent++;
    const e = err instanceof Error ? err : new Error(typeof err === "string" ? err : "Unknown error");
    const digest = extra.digest ?? (typeof err === "object" && err !== null && "digest" in err ? String((err as { digest: unknown }).digest) : undefined);
    const body = JSON.stringify({
      message: e.message.slice(0, 500), type: e.name, stack: e.stack?.slice(0, 2500), url: location.pathname, digest, kind: extra.kind,
    });
    const blob = new Blob([body], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/client-errors", blob)) {
      void fetch("/api/client-errors", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => {});
    }
  } catch {
    // Reporting must never break the page.
  }
}
