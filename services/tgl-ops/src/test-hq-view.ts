// Offline checks for HQ at /pipeline/hq (9 Dec 2026). No network, no Supabase.
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { createApp } from "./app.js";
import { makeSession, SESSION_COOKIE } from "./agents/pipeline/auth.js";
import { HQ_GROUPS, renderHqMain, renderHqPage } from "./agents/pipeline/hq-view.js";
import { BUILD_PLAN } from "./agents/pipeline/build-plan.js";
import { datedStatus, falkanStatus, loadBuilds, plannedByToday, scheduleLabel, setHqSourcesForTests, tglStatus } from "./agents/pipeline/hq-builds.js";

const EMOJI = /(?:\p{Extended_Pictographic}|[\u{2600}-\u{27BF}])/u;

async function main() {
  // Data: every link is internal or https, names are unique, nothing is empty.
  const names = new Set<string>();
  for (const g of HQ_GROUPS) {
    assert.ok(g.links.length > 0, `${g.title} has links`);
    for (const l of g.links) {
      assert.ok(l.href.startsWith("/pipeline") || l.href.startsWith("https://"), `${l.name}: ${l.href}`);
      assert.ok(l.what.trim() && l.name.trim());
      assert.ok(!names.has(`${g.id}:${l.name}`), `duplicate ${l.name}`);
      names.add(`${g.id}:${l.name}`);
    }
  }
  for (const want of ["The Growth Lab", "Falkan Media", "TrueVisible and AEO", "TrueSocial and The Prompt Mind"]) {
    assert.ok(HQ_GROUPS.some((g) => g.title === want), `group ${want}`);
  }

  // Render: escaped, external links open in a new tab, no emojis, HQ tab current.
  const main = renderHqMain([{ id: "t", title: "A <b>", lead: "L", links: [{ name: "X", what: "Y", href: "https://x.example/?a=1&b=2" }, { name: "In", what: "Here", href: "/pipeline" }] }]);
  assert.ok(main.includes("A &lt;b&gt;") && main.includes("a=1&amp;b=2"));
  assert.ok(main.includes('href="https://x.example/?a=1&amp;b=2" target="_blank" rel="noopener"'));
  assert.ok(main.includes('<a href="/pipeline"><b>In</b>'), "internal links stay in the tab");
  const page = renderHqPage("me@x.example");
  assert.ok(page.includes('<a href="/pipeline/hq" aria-current="page">HQ</a>'));
  assert.ok(page.indexOf(">HQ</a>") < page.indexOf(">Overview</a>"), "HQ is the first tab");
  assert.ok(!EMOJI.test(page), "no emojis");

  // Schedule rule.
  assert.equal(plannedByToday("2026-11-24", "2026-12-15", 22, "2026-11-24"), 0, "nothing is due on the first day");
  assert.equal(plannedByToday("2026-11-24", "2026-12-15", 22, "2026-12-09"), 15);
  assert.equal(plannedByToday("2026-11-24", "2026-12-15", 22, "2027-01-30"), 22, "never more than the plan");
  assert.deepEqual(scheduleLabel({ key: "tgl", percent: 50, daysDone: 5, totalDays: 10, planned: 5 }), { label: "On time", tone: "good" });
  assert.deepEqual(scheduleLabel({ key: "tgl", percent: 50, daysDone: 6, totalDays: 10, planned: 5 }), { label: "Ahead by 1 build day", tone: "good" });
  assert.deepEqual(scheduleLabel({ key: "tgl", percent: 20, daysDone: 2, totalDays: 10, planned: 4 }), { label: "Behind by 2 build days", tone: "warn" });
  assert.deepEqual(scheduleLabel({ key: "tgl", percent: 20, daysDone: 1, totalDays: 10, planned: 4 }), { label: "Behind by 3 build days", tone: "bad" });
  assert.equal(scheduleLabel({ key: "tgl", percent: 100, daysDone: 10, totalDays: 10, planned: 4 }).label, "Finished");
  assert.equal(scheduleLabel({ key: "truevisible", percent: 76, planned: null }).label, "No dates in the plan");
  assert.equal(scheduleLabel({ key: "falkan", percent: null, error: "x" }).label, "Could not be read just now");

  // Each build keeps its own board's percentage.
  const tot = { days: 29, done_days: 2, due_days: 14, tasks: 21, tasks_done: 13 };
  assert.equal(datedStatus("brandin30", tot).percent, 7, "BrandIn30's board counts build days");
  assert.equal(datedStatus("mylabos_outreach", { ...tot, tasks: 44, tasks_done: 43 }).percent, 98, "My LabOS's board counts tasks");
  const fk = falkanStatus({ days: 30, done_days: 5, tasks: 123, tasks_done: 32 }, "2026-12-09");
  assert.equal(fk.percent, 26);
  assert.equal(fk.planned, 9, "one build day a day from 30 Nov");
  assert.equal(scheduleLabel(fk).label, "Behind by 4 build days");
  const tg = tglStatus(BUILD_PLAN, new Date("2026-12-09T06:00:00Z"));
  assert.equal(tg.planned, 15);
  assert.ok(tg.percent !== null && tg.percent >= 0 && tg.percent <= 100);

  // Sources: one failing source does not stop the others.
  setHqSourcesForTests({ falkan: async () => { throw new Error("db down"); }, mylabos: async () => ({ mylabos_outreach: { ...tot, tasks: 44, tasks_done: 43 }, mylabos_onboarding: tot, brandin30: tot }) });
  const loaded = await loadBuilds(new Date("2026-12-09T06:00:00Z"));
  assert.equal(loaded.falkan.error, "db down");
  assert.equal(loaded.brandin30.percent, 7);
  assert.equal(loaded.mylabos_outreach.percent, 98);
  setHqSourcesForTests({ falkan: () => new Promise(() => {}), mylabos: async () => "nonsense" });
  const slow = await loadBuilds(new Date("2026-12-09T06:00:00Z"));
  assert.equal(slow.falkan.error, "timed out", "a slow source gives up after the limit");
  assert.ok(slow.brandin30.error, "bad data is an error, not a number");
  const html = renderHqMain(undefined, loaded);
  assert.ok(html.includes("98%") && html.includes("Could not be read just now") && html.includes("Behind by 12 build days"));
  assert.ok(!EMOJI.test(html));

  // Route: sign-in required, then the page.
  setHqSourcesForTests({ falkan: async () => ({ days: 30, done_days: 5, tasks: 123, tasks_done: 32 }), mylabos: async () => ({ mylabos_outreach: tot, mylabos_onboarding: tot, brandin30: tot }) });
  const env = { ...process.env };
  process.env.PIPELINE_ALLOWED_EMAILS = "me@x.example";
  process.env.PIPELINE_SESSION_SECRET = "s3cret";
  const server = createApp("x").listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    assert.match(await (await fetch(`${base}/pipeline/hq`)).text(), /Sign in with Google/);
    const cookie = { cookie: `${SESSION_COOKIE}=${encodeURIComponent(makeSession("me@x.example", "s3cret"))}` };
    const res = await fetch(`${base}/pipeline/hq`, { headers: cookie });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store");
    const page2 = await res.text();
    assert.ok(page2.includes("TrueLead dashboard") && page2.includes("Add to Dock") && page2.includes("26%"));
  } finally {
    server.close();
    setHqSourcesForTests(null);
    process.env = env;
  }
  console.log("test-hq-view: all checks passed");
}
main().catch((e) => { console.error(e); process.exit(1); });
