// Offline checks for HQ at /pipeline/hq (9 Dec 2026). No network, no Supabase.
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { createApp } from "./app.js";
import { makeSession, SESSION_COOKIE } from "./agents/pipeline/auth.js";
import { HQ_BUILDS, HQ_GROUPS, HQ_MORE, greeting, renderHqMain, renderHqPage } from "./agents/pipeline/hq-view.js";
import { BUILD_PLAN } from "./agents/pipeline/build-plan.js";
import { loadBrands, parseBrands, renderBrands, setBrandsSourceForTests, statsLine } from "./agents/pipeline/hq-brands.js";
import { datedStatus, falkanStatus, loadBuilds, plannedByToday, scheduleLabel, setHqSourcesForTests, tglStatus } from "./agents/pipeline/hq-builds.js";

const EMOJI = /(?:\p{Extended_Pictographic}|[\u{2600}-\u{27BF}])/u;

async function main() {
  // Data: every link is internal or https, names are unique, nothing is empty.
  const names = new Set<string>();
  for (const g of [...HQ_GROUPS, ...HQ_MORE]) {
    assert.ok(g.links.length > 0, `${g.title} has links`);
    for (const l of g.links) {
      assert.ok(l.href.startsWith("/pipeline") || l.href.startsWith("https://"), `${l.name}: ${l.href}`);
      assert.ok(l.what.trim() && l.name.trim());
      assert.ok(!names.has(`${g.id}:${l.name}`), `duplicate ${l.name}`);
      names.add(`${g.id}:${l.name}`);
    }
  }
  for (const want of ["The Growth Lab", "Falkan Media", "TrueVisible", "TrueSocial and The Prompt Mind", "My LabOS", "BrandIn30"]) {
    assert.ok(HQ_GROUPS.some((g) => g.title === want), `group ${want}`);
  }

  // Render: escaped, external links open in a new tab, no emojis, HQ tab current.
  const grp = [{ id: "t", title: "A <b>", mark: "T", lead: "L", links: [{ name: "X", what: "Y", href: "https://x.example/?a=1&b=2" }, { name: "In", what: "Here", href: "/pipeline" }] }];
  const main = renderHqMain({}, grp, [], []);
  assert.ok(main.includes("A &lt;b&gt;") && main.includes("a=1&amp;b=2"));
  assert.ok(main.includes('href="https://x.example/?a=1&amp;b=2" target="_blank" rel="noopener"'));
  assert.ok(main.includes('<a href="/pipeline"><b>In</b><span class="to">In HQ</span>'), "internal links stay in the tab");
  assert.ok(main.includes(">x.example<"), "external links show their address");
  assert.ok(HQ_BUILDS.every((b) => b.key || b.why), "a build without a source says why");
  const page = renderHqPage("me@x.example", {}, new Date("2026-12-09T08:00:00Z"));
  assert.ok(page.includes('<a href="/pipeline/hq" aria-current="page">HQ</a>'));
  assert.ok(page.indexOf(">HQ</a>") < page.indexOf(">Overview</a>"), "HQ is the first tab");
  assert.ok(page.includes("Good afternoon") && page.includes("Wednesday 9 December"));
  assert.ok(page.includes("Could not be read"), "builds with no data say so, never a number");
  assert.ok(!EMOJI.test(page), "no emojis");
  assert.equal(greeting(new Date("2026-12-09T03:00:00Z")), "Good morning");
  assert.equal(greeting(new Date("2026-12-09T13:00:00Z")), "Good evening");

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
  const html = renderHqMain(loaded);
  assert.ok(html.includes("98<small>%</small>") && html.includes("Could not be read") && html.includes("Behind by 12 build days") && html.includes('class="plan"'));
  assert.ok(html.includes("1 ahead") || html.includes("behind"), "the tally counts builds");
  assert.ok(!EMOJI.test(html));

  // Brands: parsed defensively, every product shown, only https links, numbers and notes escaped.
  const raw = [
    { slug: "falkan-media", name: "Falkan <Media>", tagline: "Agency", logins: 1, products: [
      { product: "truelead", status: "live", note: "Leads", url: "https://falkanmedia.com/truelead", stats: { leads_7d: 30, hot_7d: 7 } },
      { product: "truesocial", status: "live", note: "Posts", url: "javascript:alert(1)", stats: { queued: 21, posted_7d: 11, failed_7d: 2 } },
      { product: "truevisible", status: "planned", note: "AEO later", url: null, stats: null },
      { product: "bogus", status: "live" },
    ] },
    { slug: "the-growth-lab", name: "The Growth Lab", tagline: "AEO", logins: 0, products: [{ product: "truesocial", status: "setup", note: "Its own team", url: null, stats: null }] },
    { name: "no slug" },
  ];
  const brands = parseBrands(raw);
  assert.equal(brands.length, 2);
  assert.equal(brands[0].products.length, 3, "unknown products are dropped");
  assert.equal(statsLine(brands[0].products[0]), "30 leads in 7 days, 7 hot");
  assert.equal(statsLine(brands[0].products[1]), "21 queued, 11 posted in 7 days, 2 failed");
  const bh = renderBrands({ brands });
  assert.ok(bh.includes("Falkan &lt;Media&gt;") && !bh.includes("Falkan <Media>"));
  assert.ok(bh.includes('href="https://falkanmedia.com/truelead" target="_blank" rel="noopener"'));
  assert.ok(!bh.includes("javascript:"), "non-https links are never rendered");
  const inHq = renderBrands({ brands: parseBrands([{ slug: "b", name: "B", products: [{ product: "truesocial", status: "live", note: "", url: "https://x.example", hq_url: "/pipeline/truesocial/bb", stats: null }, { product: "truelead", status: "live", note: "", url: null, hq_url: "https://evil.example", stats: null }] }]) });
  assert.ok(inHq.includes('<a class="prod" href="/pipeline/truesocial/bb"') && !inHq.includes("x.example") && !inHq.includes("evil.example"), "a screen inside HQ opens in HQ; nothing else is taken as one");
  assert.ok(bh.includes("Setting up") && bh.includes("Planned") && bh.includes("Not taken") && bh.includes("1 customer login") && bh.includes("No customer logins yet"));
  assert.ok(!EMOJI.test(bh));
  assert.ok(renderBrands({ error: "x" }).includes("could not be read"));
  assert.equal(renderBrands(undefined), "");
  assert.throws(() => parseBrands("nonsense"));
  setBrandsSourceForTests(async () => { throw new Error("db down"); });
  assert.deepEqual(await loadBrands(), { error: "db down" });
  setBrandsSourceForTests(async () => raw);
  const lb = await loadBrands();
  assert.ok("brands" in lb && lb.brands.length === 2);
  const withBrands = renderHqMain({}, grp, [], [], { brands });
  assert.ok(withBrands.indexOf(">Builds<") < withBrands.indexOf(">Brands<") && withBrands.indexOf(">Brands<") < withBrands.indexOf(">Businesses<"), "Brands sits between Builds and Businesses");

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
    assert.ok(page2.includes('rel="apple-touch-icon" sizes="512x512" href="/book/assets/hq-icon-512.png"') && page2.includes('content="TGL HQ"'), "Dock icon and name");
    for (const f of ["hq-icon-512.png", "hq-icon-180.png", "hq-icon-32.png"]) {
      const ir = await fetch(`${base}/book/assets/${f}`);
      assert.equal(ir.status, 200, f);
      assert.equal(ir.headers.get("content-type"), "image/png");
    }
    assert.ok(page2.includes("TrueLead dashboard") && page2.includes("Add to Dock") && page2.includes("26<small>%</small>"));
    assert.ok(page2.includes(">Brands<") && page2.includes("21 queued, 11 posted in 7 days, 2 failed"), "the page shows the brands");
  } finally {
    server.close();
    setHqSourcesForTests(null);
    setBrandsSourceForTests(null);
    process.env = env;
  }
  console.log("test-hq-view: all checks passed");
}
main().catch((e) => { console.error(e); process.exit(1); });
