/**
 * Prepares a k6 load test (scripts/load/exam.js): creates N load-test students enrolled in the test's batch, signs
 * them in, and writes scripts/load/kit.json (gitignored) with their session cookies and the test's questions.
 *
 *   LOAD_TEST=1 node --env-file=.env.load --import tsx scripts/load/make-sessions.ts --test <testId> --count 300
 *   LOAD_TEST=1 node --env-file=.env.load --import tsx scripts/load/make-sessions.ts --cleanup
 *
 * .env.load must hold the target deploy's MONGODB_URI, BETTER_AUTH_SECRET and BETTER_AUTH_URL. Run it against a
 * staging copy or before real students use the site; --cleanup removes every load-test account afterwards.
 */
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { getAuth } from "@/lib/auth/auth";
import { disconnectDB } from "@/lib/db/connect";
import { makeLoadKit, removeLoadData } from "@/lib/load/sessions";

async function main() {
  if (process.env.LOAD_TEST !== "1") throw new Error("Set LOAD_TEST=1 to confirm this database may get load-test accounts.");
  const { values } = parseArgs({ options: { test: { type: "string" }, count: { type: "string", default: "300" }, cleanup: { type: "boolean", default: false } } });
  if (values.cleanup) {
    console.log(`Removed ${await removeLoadData()} load-test accounts.`);
    return;
  }
  if (!values.test) throw new Error("Give --test <published test id>.");
  const count = Math.min(1000, Math.max(1, Number(values.count) || 300));
  const kit = await makeLoadKit(await getAuth(), { testId: values.test, count });
  const out = path.join(/* turbopackIgnore: true */ process.cwd(), "scripts", "load", "kit.json");
  await writeFile(out, JSON.stringify(kit));
  console.log(`Wrote ${out}: ${kit.cookies.length} students, ${kit.questions.length} questions.`);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => disconnectDB());
