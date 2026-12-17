import { reportClientError } from "@/lib/monitoring/client";

// Uncaught browser errors and rejected promises go to the server's error log (and Sentry, if set up).
window.addEventListener("error", (event) => {
  // Errors from browser extensions and cross-origin scripts carry no detail; skip them.
  if (!event.error && event.message === "Script error.") return;
  reportClientError(event.error ?? event.message, { kind: "error" });
});
window.addEventListener("unhandledrejection", (event) => reportClientError(event.reason, { kind: "unhandledrejection" }));
