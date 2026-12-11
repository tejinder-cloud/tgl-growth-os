// Offline checks for TrueSocial in HQ (11 Dec 2026). No network, no Supabase.
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { createApp } from "./app.js";
import { makeSession, SESSION_COOKIE } from "./agents/pipeline/auth.js";
import { ALLOWED_TOOLS, baseHtml, brandify, mediaUrlOk, type BrandPage } from "./agents/truesocial/page.js";
import { loadBrandPage, runTool, setTrueSocialSourceForTests } from "./agents/truesocial/service.js";

const FALKAN: BrandPage = {
  slug: "falkan-media",
  name: "Falkan <Media>",
  config: {
    brief: false,
    tabs: ["today", "calendar", "approvals", "inbox", "team", "rules"],
    rules: [{ title: "Never <b>", items: ["No price </script><script>alert(1)</script>"] }],
    rules_updated: "11 Dec 2026",
  },
  team: [{ slug: "content-strategist", name: "Content Strategist", job: "Plans </script> the calendar" }],
};

async function main() {
  // The page: the base screen, with the brand's parts swapped in and the bridge before the main script.
  const base = baseHtml();
  const h = brandify(base, FALKAN);
  assert.ok(h.includes("<title>TrueSocial, Falkan &lt;Media&gt;</title>"));
  assert.ok(h.includes(`const SOFT="2000-01-01",FULL="2000-01-01";`), "an already-live brand has no launch dates");
  assert.ok(h.includes("function expectedBrief(k,items){return null;"), "no Today in AI placeholder");
  assert.ok(h.includes("const DAILY=[];"));
  assert.ok(h.includes('const TEAM=[["content-strategist","Plans \\u003c/script> the calendar","w",[],"other"]];'), "team from settings, script-safe");
  assert.ok(!/<\/script><script>alert/.test(h), "rules are escaped");
  assert.ok(h.includes("<h2>Never &lt;b&gt;</h2>") && h.includes("Falkan &lt;Media&gt;'s team follows"));
  assert.ok(!h.includes("admissions practice"), "Prompt Mind's rules are gone");
  assert.ok(h.includes('nav [data-tab="reddit"]') && h.includes('nav [data-tab="blog"]') && !h.includes('nav [data-tab="today"],'), "tabs not taken are hidden");
  assert.ok(h.indexOf("window.claude=") < h.indexOf("<script>\nconst ") || h.indexOf("window.claude=") < h.lastIndexOf("claude.use('mcp')"), "bridge runs first");
  assert.ok(h.includes(`API="/pipeline/truesocial",HOME="/pipeline/hq"`) && h.includes("fetch(API+'/'+encodeURIComponent(BRAND)+'/api/'"));
  assert.ok(h.includes("tool!=='then'"), "the server is not mistaken for a promise");
  assert.ok(h.includes("(www\\.)?falkanmedia\\.com"), "previews from the brand's site");
  assert.equal(h.split("<script>").length, base.split("<script>").length + 1, "one script added, nothing else");
  // A changed base fails loudly instead of serving a half-branded page.
  assert.throws(() => brandify(base.replace("const SOFT='2026-12-14',FULL='2026-12-21';", ""), FALKAN), /launch dates found 0 times/);
  // A brand with a launch ahead and the brief keeps them.
  const pm = brandify(base, { ...FALKAN, config: { brief: true, soft: "2026-12-14", full: "2026-12-21", tabs: ["today", "reddit"] } });
  assert.ok(pm.includes(`const SOFT="2026-12-14",FULL="2026-12-21";`) && !pm.includes("function expectedBrief(k,items){return null;") && !pm.includes('nav [data-tab="reddit"]'));
  const bad = brandify(base, { ...FALKAN, config: { soft: "x'); alert(1); ('" } });
  assert.ok(bad.includes(`const SOFT="2000-01-01"`), "dates are checked");

  // Media: https from the brand's own site only.
  assert.ok(mediaUrlOk("https://falkanmedia.com/social/a.jpg"));
  assert.equal(mediaUrlOk("http://falkanmedia.com/a.jpg"), null);
  assert.equal(mediaUrlOk("https://falkanmedia.com.evil.example/a.jpg"), null);
  assert.equal(mediaUrlOk("https://169.254.169.254/latest"), null);
  assert.ok(!ALLOWED_TOOLS.has("queue_add") && !ALLOWED_TOOLS.has("x_reply") && !ALLOWED_TOOLS.has("inbox_reply"));

  // Tool calls: only allowed tools reach the database, always for the brand in the address.
  const calls: string[] = [];
  setTrueSocialSourceForTests({
    brand: async (slug) => (slug === "falkan-media" ? { slug, name: "Falkan Media", config: { tabs: ["today"] }, team: [{ slug: "copywriter", name: "Copywriter", job: "Writes" }, { slug: "Bad Slug", name: "x" }] } : null),
    tool: async (slug, tool, args) => { calls.push(`${slug}:${tool}:${JSON.stringify(args)}`); if (tool === "health_get") throw new Error("db down"); return [{ id: "1" }]; },
    fetchMedia: async () => ({ contentType: "image/jpeg", bytes: new Uint8Array([1, 2, 3]) }),
  });
  assert.deepEqual(await runTool("falkan-media", "queue_list", { limit: 3 }), { ok: true, result: [{ id: "1" }] });
  assert.equal(calls[0], 'falkan-media:queue_list:{"limit":3}');
  assert.deepEqual(await runTool("falkan-media", "x_reply", {}), { ok: false, error: "Not set up for this brand yet", status: 200 });
  assert.deepEqual(await runTool("../etc", "queue_list", {}), { ok: false, error: "Unknown brand", status: 404 });
  assert.deepEqual(await runTool("falkan-media", "health_get", {}), { ok: false, error: "db down", status: 200 });
  assert.equal(calls.length, 2, "refused calls never reach the database");
  const media = await runTool("falkan-media", "media_get", { url: "https://falkanmedia.com/social/a.jpg" });
  assert.ok(media.ok && (media.result as any).data_base64 === "AQID" && (media.result as any).content_type === "image/jpeg");
  assert.equal((await runTool("falkan-media", "media_get", { url: "https://example.com/a.jpg" })).ok, false);
  const bp = await loadBrandPage("falkan-media");
  assert.ok(bp && bp.team.length === 1, "malformed agents are dropped");
  assert.equal(await loadBrandPage("nope"), null);
  assert.equal(await loadBrandPage("<x>"), null);

  // Routes: sign-in required, JSON only, same origin only.
  const env = { ...process.env };
  process.env.PIPELINE_ALLOWED_EMAILS = "me@x.example";
  process.env.PIPELINE_SESSION_SECRET = "s3cret";
  const server = createApp("x").listen(0);
  const base2 = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const cookie = `${SESSION_COOKIE}=${encodeURIComponent(makeSession("me@x.example", "s3cret"))}`;
  try {
    assert.match(await (await fetch(`${base2}/pipeline/truesocial/falkan-media`)).text(), /Sign in with Google/);
    const page = await fetch(`${base2}/pipeline/truesocial/falkan-media`, { headers: { cookie } });
    assert.equal(page.status, 200);
    assert.equal(page.headers.get("cache-control"), "no-store");
    const html = await page.text();
    assert.ok(html.includes("<title>TrueSocial, Falkan Media</title>") && html.includes('const TEAM=[["copywriter","Writes","w",[],"other"]];'));
    assert.equal((await fetch(`${base2}/pipeline/truesocial/nope`, { headers: { cookie } })).status, 404);
    const post = (tool: string, body: string, headers: Record<string, string> = {}) =>
      fetch(`${base2}/pipeline/truesocial/falkan-media/api/${tool}`, { method: "POST", headers: { cookie, "content-type": "application/json", ...headers }, body });
    assert.equal((await fetch(`${base2}/pipeline/truesocial/falkan-media/api/queue_list`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).status, 401);
    assert.equal((await post("queue_list", "{}", { "content-type": "text/plain" })).status, 415);
    assert.equal((await post("queue_list", "{}", { origin: "https://evil.example" })).status, 403);
    assert.equal((await post("queue_list", "{}", { origin: "null", "sec-fetch-site": "same-origin" })).status, 200, "a browser on the page passes");
    assert.equal((await post("queue_list", "{}", { origin: "null", "sec-fetch-site": "cross-site" })).status, 403);
    const ok = await post("queue_list", '{"status":"approved"}', { origin: base2 });
    assert.equal(ok.status, 200);
    assert.deepEqual(await ok.json(), { ok: true, result: [{ id: "1" }] });
    assert.deepEqual(await (await post("queue_add", "{}")).json(), { ok: false, error: "Not set up for this brand yet" });
  } finally {
    server.close();
    setTrueSocialSourceForTests(null);
    process.env = env;
  }
  console.log("test-truesocial: all checks passed");
}
main().catch((e) => { console.error(e); process.exit(1); });
