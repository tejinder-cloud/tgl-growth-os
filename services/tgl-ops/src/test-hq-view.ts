// Offline checks for HQ at /pipeline/hq (9 Dec 2026). No network, no Supabase.
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { createApp } from "./app.js";
import { makeSession, SESSION_COOKIE } from "./agents/pipeline/auth.js";
import { HQ_GROUPS, renderHqMain, renderHqPage } from "./agents/pipeline/hq-view.js";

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

  // Route: sign-in required, then the page.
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
    const html = await res.text();
    assert.ok(html.includes("TrueLead dashboard") && html.includes("Add to Dock"));
  } finally {
    server.close();
    process.env = env;
  }
  console.log("test-hq-view: all checks passed");
}
main().catch((e) => { console.error(e); process.exit(1); });
