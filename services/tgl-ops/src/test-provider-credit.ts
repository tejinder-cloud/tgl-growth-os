// Offline checks for empty provider accounts (3 Dec 2026): OpenAI's credits ran out on 2 Dec and outreach read it
// as a passing rate limit. Uses the real error body recorded that day. Nothing is sent.
import assert from "node:assert/strict";
import { creditOut } from "./lib/provider-credit.js";
import { plainError } from "./lib/plain-error.js";
import { runTick } from "./agents/outreach-sequencer/worker.js";
import { buildNeedsItems, renderNeedsSection } from "./agents/chief-of-staff/plain-card.js";
import { makeExecute } from "./agents/outreach-sequencer/execute.js";

const OPENAI_2_DEC = 'audit or one-pager failed: HTTP 429: {\n  "error": {\n    "message": "You have no credits remaining. Add credits to continue using the API at https://platform.openai.com/settings/organization/billing/.",\n    "type": "insufficient_quota",\n    "param": null,\n    "code": "credit_balance_exhausted"\n  }\n}';

async function main() {
  // 1. Recognition: the real OpenAI body, others, and a plain rate limit that is not an empty account.
  assert.equal(creditOut(OPENAI_2_DEC)?.provider, "OpenAI");
  assert.equal(creditOut("Your credit balance is too low to access the Anthropic API")?.provider, "Anthropic");
  assert.equal(creditOut("Your prepayment credits are depleted")?.provider, "Gemini");
  assert.equal(creditOut("HTTP 429: Rate limit reached for requests"), null, "a rate limit is not an empty account");
  assert.equal(creditOut(""), null);

  // 2. The sentence the Architect reads names the provider and the fix, not "tried again later".
  const s = plainError(OPENAI_2_DEC);
  assert.match(s, /^OpenAI has run out of credits\. Top up at platform\.openai\.com/);
  assert.ok(!/tried again later/.test(s));
  assert.match(plainError("HTTP 429: Rate limit reached"), /usage limit was reached/, "rate limits keep their own sentence");

  // 3. The tick: on an empty account, one alert, and the rest of the run's first emails wait (no paid audits wasted).
  const executed: string[] = [];
  const alerts: string[] = [];
  const due = [
    { prospectId: "f1", company: "Follow One", touch: 4, channel: "email", dueAt: "2026-12-02T04:00:00Z" },
    { prospectId: "a", company: "A Clinic", touch: 1, channel: "email", dueAt: "2026-11-26T04:00:00Z" },
    { prospectId: "b", company: "B Clinic", touch: 1, channel: "email", dueAt: "2026-11-26T04:01:00Z" },
  ];
  const ports = {
    now: () => new Date("2026-12-03T04:00:00Z"),
    env: { OUTREACH_LIVE: "1", OUTREACH_DAILY_SEND_CAP: "5" } as any,
    countToday: async () => 0,
    countFirstToday: async () => 0,
    listDue: async () => due as any,
    execute: async (item: any) => {
      executed.push(item.prospectId);
      return item.touch === 1 ? ({ status: "held", reason: OPENAI_2_DEC, attempts: 0 } as any) : ({ status: "sent" } as any);
    },
    alert: async (t: string) => { alerts.push(t); },
  };
  await runTick(ports);
  assert.deepEqual(executed, ["f1", "a"], "B is not tried after A found the account empty");
  assert.equal(alerts.length, 1);
  assert.match(alerts[0], /^\*OpenAI has run out of credits\.\* First emails are waiting: top up at platform\.openai\.com/);
  await runTick(ports);
  assert.equal(alerts.length, 1, "one alert per provider per day");

  // 4. An empty account never counts toward pausing the business: after many tries it is still active, so it goes
  //    out once the account is topped up with nothing to resume. A real failure still counts.
  {
    let state: any = { state: "active", enrolled_at: "2026-11-26T04:00:00Z", next_touch: 1, next_due_at: "2026-11-26T04:00:00Z", touches: [] };
    let fail = OPENAI_2_DEC.replace("audit or one-pager failed: ", "");
    const ports: any = {
      now: () => new Date("2026-12-03T04:00:00Z"),
      senderName: "Tejinder",
      whatsappEnabled: false,
      auditEveryTouch: true,
      loadProspect: async () => ({ id: "p1", company: "Test Dental", category: "dental_clinic", city: "Chandigarh", email: "dr@test-dental.in", decisionMakerName: "Dr. Test", outreach: state }),
      saveState: async (_id: string, s: any) => { state = s; },
      buildOnePager: async () => { throw new Error(fail); },
      signOnePagerUrl: async () => "https://example.test/x.pdf",
      upsertContact: async () => "c1",
      sendMessage: async () => ({ messageId: "m1" }),
    };
    const exec = makeExecute(ports);
    const it = { prospectId: "p1", company: "Test Dental", touch: 1, channel: "email", dueAt: "2026-11-26T04:00:00Z" } as any;
    for (let i = 0; i < 6; i++) assert.equal((await exec(it, "live")).status, "held");
    assert.equal(state.state, "active", "six empty-account holds do not pause it");
    assert.equal(state.audit_attempts || 0, 0);
    fail = "pdf upload failed";
    await exec(it, "live");
    assert.equal(state.audit_attempts, 1, "a real failure still counts");
  }

  // 5. The morning card leads with it.
  const items = buildNeedsItems({ openApprovals: [], emptyProviders: [{ provider: "OpenAI", fix: "top up at platform.openai.com (Settings, Billing)" }] });
  assert.match(renderNeedsSection(items), /^\*Needs you:\*\n1\. OpenAI has run out of credits: top up at platform\.openai\.com/);

  console.log("test-provider-credit: all checks passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
