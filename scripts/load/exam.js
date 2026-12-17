// k6 load test for a live exam (spec §10): each virtual student starts the test, saves an answer every 20-40 seconds
// and submits at the end. Prepare scripts/load/kit.json first with make-sessions.ts.
//
//   k6 run -e BASE_URL=https://<site> -e MINUTES=60 scripts/load/exam.js
//
// Pass: under 1% failed requests and 95% of saves answered within 800 ms.
import http from "k6/http";
import { check, sleep } from "k6";
import { SharedArray } from "k6/data";
import exec from "k6/execution";

const kit = JSON.parse(open("./kit.json"));
const cookies = new SharedArray("cookies", () => kit.cookies);
const BASE = __ENV.BASE_URL || "http://localhost:3000";
const MINUTES = Number(__ENV.MINUTES || 60);

export const options = {
  scenarios: {
    exam: { executor: "per-vu-iterations", vus: cookies.length, iterations: 1, maxDuration: `${MINUTES + 10}m` },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    "http_req_duration{name:save}": ["p(95)<800"],
    "http_req_duration{name:start}": ["p(95)<2000"],
  },
};

export default function exam() {
  const cookie = cookies[exec.vu.idInTest - 1];
  const headers = { cookie, "content-type": "application/json", origin: BASE };
  // Students arrive over the first two minutes.
  sleep(Math.random() * 120);
  const start = http.post(`${BASE}/api/tests/${kit.testId}/attempts`, null, { headers, tags: { name: "start" } });
  if (!check(start, { started: (r) => r.status === 200 })) return;
  const attemptId = start.json("attemptId");
  const endAt = Date.now() + (MINUTES * 60 - 150) * 1000;
  let i = 0;
  while (Date.now() < endAt) {
    const q = kit.questions[i % kit.questions.length];
    const choice = q.options[Math.floor(Math.random() * q.options.length)] ?? null;
    const save = http.put(`${BASE}/api/attempts/${attemptId}/answers/${q.key}`, JSON.stringify({ selectedOptionId: choice, markedForReview: Math.random() < 0.1 }), {
      headers,
      tags: { name: "save" },
    });
    check(save, { saved: (r) => r.status === 200 });
    i++;
    sleep(20 + Math.random() * 20);
  }
  const submit = http.post(`${BASE}/api/attempts/${attemptId}/submit`, null, { headers, tags: { name: "submit" } });
  check(submit, { submitted: (r) => r.status === 200 || r.status === 409 });
}
