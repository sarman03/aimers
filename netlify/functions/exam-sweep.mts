// Netlify scheduled function: every 5 minutes, ask the app to auto-submit exam attempts whose time ran out.
// All logic lives in the app (POST /api/cron/exam-sweep); moving host only means calling that URL on a schedule.

export default async function handler(): Promise<Response> {
  const base = process.env.URL ?? process.env.NEXT_PUBLIC_SITE_URL;
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) return new Response("URL and CRON_SECRET must be set", { status: 500 });
  const res = await fetch(`${base}/api/cron/exam-sweep`, { method: "POST", headers: { authorization: `Bearer ${secret}` } });
  return new Response(await res.text(), { status: res.status });
}

export const config = { schedule: "*/5 * * * *" };
