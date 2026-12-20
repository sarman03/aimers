import { expect, type APIRequestContext } from "@playwright/test";

/** Polls the dev outbox until an email to `to` sent at or after `after` appears. */
export async function latestEmail(request: APIRequestContext, to: string, after: Date, onlyCodes = false): Promise<{ subject: string; text: string }> {
  let found: { subject: string; text: string; sentAt: string } | null = null;
  await expect
    .poll(
      async () => {
        const res = await request.get(`/api/dev/outbox?to=${encodeURIComponent(to)}${onlyCodes ? "&code=1" : ""}`);
        if (!res.ok()) return false;
        found = await res.json();
        return new Date(found!.sentAt) >= after;
      },
      { timeout: 15_000 },
    )
    .toBe(true);
  return found!;
}

export async function latestCode(request: APIRequestContext, to: string, after: Date): Promise<string> {
  // Other emails (a welcome, a class notice) can arrive at the same moment, so ask only for ones with a code.
  const email = await latestEmail(request, to, after, true);
  return email.text.match(/\b(\d{6})\b/)![1];
}

/** Runs one scheduler tick on the e2e server, which sends queued (bulk) email to the dev outbox. */
export async function runScheduler(request: APIRequestContext): Promise<void> {
  const res = await request.post("/api/cron/tick", { headers: { authorization: "Bearer e2e-cron-secret" } });
  expect(res.ok()).toBe(true);
}
