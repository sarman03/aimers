import { getAuth } from "@/lib/auth/auth";

// Logging in happens only through the site's own forms (lib/auth/actions.ts), which check the password before a code is
// sent. Better Auth's other endpoints would let anyone ask for a code directly and skip the password, so they are closed.
const OPEN = new Set(["/api/auth/ok", "/api/auth/get-session"]);

async function handle(request: Request) {
  if (!OPEN.has(new URL(request.url).pathname)) return new Response("Not found", { status: 404 });
  const auth = await getAuth();
  return auth.handler(request);
}

export { handle as GET, handle as POST };
