import type { Instrumentation } from "next";

/** Every server error (pages, route handlers, server actions) is logged with its digest and sent to Sentry if set up. */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportError } = await import("@/lib/monitoring/report");
  await reportError(err, {
    source: "server",
    tags: { route: context.routePath, routeType: context.routeType, renderSource: context.renderSource },
    request: { url: request.path, method: request.method },
  });
};
