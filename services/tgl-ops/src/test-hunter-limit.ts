// Offline checks for 3 Dec 2026: Hunter's used-up monthly allowance becomes visible (a dashboard line each day, one
// Slack alert a month), and the build page labels the Chief of Staff and Booking honestly. Nothing is posted.
import assert from "node:assert/strict";
import {
  HUNTER_EVENT_SUMMARY,
  hunterAlertText,
  hunterTally,
  hunterUsedUp,
  isHunterLimitSummary,
  istMonthStart,
  noteHunterStatus,
  reportHunterLimit,
  resetHunterTally,
} from "./agents/prospect-researcher/hunter-limit.js";
import { buildLiveView, type LiveView } from "./agents/pipeline/live-view.js";
import { rosterPill } from "./agents/pipeline/build-view.js";

const EMOJI = /\p{Extended_Pictographic}/u;

async function main() {
  // 1. The tally: 429 is a refusal, 2xx an answer, anything else neither.
  resetHunterTally();
  noteHunterStatus(429);
  noteHunterStatus(429);
  noteHunterStatus(500);
  assert.deepEqual(hunterTally(), { ok: 0, limited: 2 });
  assert.equal(hunterUsedUp(hunterTally()), true);
  noteHunterStatus(200);
  assert.equal(hunterUsedUp(hunterTally()), false, "one answer means the plan still works; a stray refusal is not a used-up plan");
  resetHunterTally();
  assert.deepEqual(hunterTally(), { ok: 0, limited: 0 });
  assert.equal(hunterUsedUp(hunterTally()), false, "no lookups at all is not a limit");

  // 2. The month starts at midnight India time.
  assert.equal(istMonthStart(new Date("2026-12-03T10:00:00Z")), "2026-11-30T18:30:00.000Z");
  assert.equal(istMonthStart(new Date("2026-11-30T19:00:00Z")), "2026-11-30T18:30:00.000Z", "00:30 IST on 1 Dec is December");

  // 3. Reporting: nothing on a working day; record plus alert the first time in a month; record only after that.
  const now = new Date("2026-12-03T04:10:00Z");
  const made = () => {
    const out = { records: [] as string[], alerts: [] as string[], since: [] as string[] };
    return {
      out,
      deps: (already: boolean | "throws") => ({
        async recordedSince(s: string) {
          out.since.push(s);
          if (already === "throws") throw new Error("database down");
          return already;
        },
        async record(summary: string) {
          out.records.push(summary);
        },
        async alert(text: string) {
          out.alerts.push(text);
        },
      }),
    };
  };
  let m = made();
  assert.equal(await reportHunterLimit({ ok: 3, limited: 1 }, now, m.deps(false)), "none");
  assert.equal(m.out.records.length + m.out.alerts.length, 0);

  m = made();
  assert.equal(await reportHunterLimit({ ok: 0, limited: 52 }, now, m.deps(false)), "alerted");
  assert.deepEqual(m.out.records, [HUNTER_EVENT_SUMMARY]);
  assert.equal(m.out.alerts.length, 1);
  assert.equal(m.out.since[0], "2026-11-30T18:30:00.000Z");
  assert.match(m.out.alerts[0], /refused all 52 lookups/);

  m = made();
  assert.equal(await reportHunterLimit({ ok: 0, limited: 52 }, now, m.deps(true)), "recorded", "second day of the month: no new alert");
  assert.equal(m.out.alerts.length, 0);
  assert.equal(m.out.records.length, 1);

  m = made();
  assert.equal(await reportHunterLimit({ ok: 0, limited: 5 }, now, m.deps("throws")), "recorded", "when the record cannot be read, stay quiet rather than alert daily");

  // 4. Plain words, no emoji, no secrets.
  for (const t of [HUNTER_EVENT_SUMMARY, hunterAlertText({ ok: 0, limited: 9 })]) {
    assert.ok(!EMOJI.test(t), "no emoji");
    assert.ok(!/api_key|cd07/i.test(t), "no key");
  }
  assert.equal(isHunterLimitSummary(HUNTER_EVENT_SUMMARY), true);
  assert.equal(isHunterLimitSummary("Hunter found 3 emails"), false);

  // 5. The dashboard puts the reason beside a quiet researcher day.
  const base = { prospects: [], deals: [], agents: [], spend: null, capToday: 10 };
  const noon = new Date("2026-12-03T07:00:00Z"); // 12:30 IST
  const quiet = buildLiveView({ ...base, now: noon, events: [] });
  const researcher = (v: LiveView) => v.activity.find((a) => a.name === "Prospect researcher")!;
  assert.equal(researcher(quiet).state, "problem");
  assert.ok(!/Hunter/.test(researcher(quiet).what));
  const limited = buildLiveView({ ...base, now: noon, events: [{ at: "2026-12-03T04:07:00Z", agent: "prospect-researcher", kind: "check", summary: HUNTER_EVENT_SUMMARY }] });
  assert.equal(researcher(limited).state, "problem");
  assert.match(researcher(limited).what, /^No new businesses saved today \(it runs at 09:30\)\. Hunter's monthly allowance is used up/);

  // 6. The build page labels.
  const view = (feed: { at: string; agent: string; kind: string; summary: string }[] | null) => ({ ...limited, feed }) as LiveView;
  const cos = { key: "chief-of-staff", live: true };
  const booking = { key: "booking", live: true };
  assert.match(rosterPill(cos, undefined, view([{ at: "2026-12-03T03:30:00Z", agent: "chief-of-staff", kind: "card", summary: "Morning plan card posted in #architect." }])), /pill good">Ran 9:00\s?am</i);
  assert.match(rosterPill(cos, undefined, view([])), /No run recorded today/);
  assert.match(rosterPill(cos, undefined, null), /No run recorded today/);
  assert.match(rosterPill(booking, undefined, view([])), /Waits for bookings/);
  assert.match(rosterPill(booking, undefined, view([{ at: "2026-12-03T06:00:00Z", agent: "booking", kind: "booked", summary: "Call booked." }])), /1 booked today/);
  assert.match(rosterPill({ key: "prospect-researcher", live: true }, { state: "problem" }, null), /pill bad">Problem/);
  assert.match(rosterPill({ key: "prospect-researcher", live: true }, { state: "done" }, null), /Ran today/);
  assert.match(rosterPill({ key: "whatsapp", live: false }, undefined, null), /Not live yet/);
  assert.ok(!/Scheduled/.test(rosterPill(cos, undefined, view([]))), "the Chief of Staff no longer shows a vague Scheduled");

  console.log("test-hunter-limit: all checks passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
