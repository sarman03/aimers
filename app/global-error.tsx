"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/monitoring/client";

/** Last-resort page when the root layout itself fails. It renders its own document, so styles are inline. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = typeof error === "object" && error !== null && "digest" in error ? String((error as { digest: unknown }).digest) : undefined;
  useEffect(() => {
    reportClientError(error, { digest, kind: "global" });
  }, [error, digest]);
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", color: "#0b1f3a", background: "#fff" }}>
        <title>Something went wrong | Aimers</title>
        <main style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, padding: 16, textAlign: "center" }}>
          <p style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>
            Aimers <span style={{ color: "#836715" }}>by Armaan Sood</span>
          </p>
          <h1 style={{ fontSize: 28, margin: 0 }}>Something went wrong</h1>
          <p style={{ maxWidth: 420, color: "#475569", margin: 0 }}>Please try again. If it keeps happening, contact us and mention the code below.</p>
          <div style={{ display: "flex", gap: 12 }}>
            <button type="button" onClick={() => retry()} style={{ background: "#0b1f3a", color: "#fff", border: 0, borderRadius: 8, padding: "12px 20px", fontWeight: 700, cursor: "pointer" }}>
              Try again
            </button>
            {/* A full page load is the point here: the app shell failed. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" style={{ border: "1px solid #0b1f3a", color: "#0b1f3a", borderRadius: 8, padding: "12px 20px", fontWeight: 700, textDecoration: "none" }}>Go home</a>
          </div>
          {digest && <p style={{ fontSize: 12, color: "#64748b" }}>Error code: {digest}</p>}
        </main>
      </body>
    </html>
  );
}
