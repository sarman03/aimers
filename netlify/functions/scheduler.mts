// Netlify scheduled function: every 5 minutes, ask the app to run its timed jobs (exam auto-submit, queued email,
// daily reminders and backups). All logic lives in the app (POST /api/cron/tick); moving host only means calling
// that URL on a schedule.

export default async function handler(): Promise<Response> {
  const base = process.env.URL ?? process.env.NEXT_PUBLIC_SITE_URL;
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) return new Response("URL and CRON_SECRET must be set", { status: 500 });
  const res = await fetch(`${base}/api/cron/tick`, { method: "POST", headers: { authorization: `Bearer ${secret}` } });
  return new Response(await res.text(), { status: res.status });
}

export const config = { schedule: "*/5 * * * *" };
