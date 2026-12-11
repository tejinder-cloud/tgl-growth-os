// Offline checks for the customer door of HQ (11 Dec 2026). No network, no Supabase, no email.
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { createApp } from "./app.js";
import { makeSession, SESSION_COOKIE } from "./agents/pipeline/auth.js";
import {
  CUSTOMER_COOKIE, customerHomePage, customerToolArgs, hqFrom, linkEmail, makeCustomerSession, parseCustomerBrands,
  readCustomerSession, setCustomerSourceForTests,
} from "./agents/hq-customer/door.js";
import { baseHtml, brandify, CUSTOMER_DOOR } from "./agents/truesocial/page.js";
import { setTrueSocialSourceForTests } from "./agents/truesocial/service.js";
import { resetHqLimitsForTests } from "./routes/hq.js";

const TOKEN = "a".repeat(64);

async function main() {
  // Sessions: own key, expiry, no forgery, and never interchangeable with the owner's cookie.
  const s = makeCustomerSession("Client@Firm.example", "k");
  assert.equal(readCustomerSession(s, "k"), "client@firm.example");
  assert.equal(readCustomerSession(s, "other"), null);
  assert.equal(readCustomerSession(s.replace(/^./, "x"), "k"), null);
  assert.equal(readCustomerSession(makeCustomerSession("a@b.example", "k", new Date(Date.now() - 8 * 86400000)), "k"), null);
  assert.equal(readCustomerSession(makeSession("me@x.example", "k"), "k"), null, "an owner cookie is not a customer cookie");

  // What a customer may send to TrueSocial.
  assert.deepEqual(customerToolArgs("viewer", "queue_list", { limit: 5 }), { ok: true, args: { limit: 5 } });
  assert.equal(customerToolArgs("viewer", "queue_update", { id: "1", status: "approved" }).ok, false);
  assert.deepEqual(customerToolArgs("approver", "queue_update", { id: "1", status: "rejected", body: "new text", meta: { x: 1 } }), { ok: true, args: { id: "1", status: "rejected" } });
  assert.equal(customerToolArgs("approver", "queue_update", { id: "1", status: "published" }).ok, false);
  assert.equal(customerToolArgs("approver", "queue_update", { id: "1", meta: { recorded_at: "x" } }).ok, false, "meta edits stay with the team");
  assert.deepEqual(customerToolArgs("approver", "feedback_add", { content_id: "1", reason: "tone", note: "Rejected by Tejinder in TrueSocial: too long", source: "tejinder" }),
    { ok: true, args: { content_id: "1", reason: "tone", note: "Rejected by The customer in TrueSocial: too long", source: "customer" } });
  assert.equal(customerToolArgs("approver", "queue_add", {}).ok, false);

  // Brands list: only known products, only safe links.
  const brands = parseCustomerBrands([{ slug: "falkan-media", name: "Falkan <Media>", tagline: "t", products: [
    { product: "truesocial", status: "live", note: "n", role: "approver", hq_url: "/hq/truesocial/falkan-media" },
    { product: "truelead", status: "live", note: "n", role: "viewer", hq_url: "javascript:alert(1)" },
    { product: "other", status: "live" },
    { product: "truevisible", status: "planned", note: "soon", role: "viewer", url: "http://x.example" },
  ] }]);
  assert.equal(brands[0].products.length, 3);
  assert.equal(brands[0].products[1].hq_url, null);
  assert.equal(brands[0].products[2].url, null);
  const home = customerHomePage("c@x.example", brands);
  assert.ok(home.includes("Falkan &lt;Media&gt;") && home.includes('href="/hq/truesocial/falkan-media"') && !home.includes("javascript:"));
  assert.ok(home.includes("Coming soon") && home.includes("You can approve and reject"));
  assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(home), "no emojis");

  // Email and sender.
  assert.equal(hqFrom({ REPORTS_FROM: "TrueVisible <reports@tgl.example>" }), "The Growth Lab HQ <reports@tgl.example>");
  assert.equal(hqFrom({ HQ_FROM: "HQ <hq@tgl.example>", REPORTS_FROM: "x@y.example" }), "HQ <hq@tgl.example>");
  assert.equal(hqFrom({}), null);
  assert.ok(linkEmail("https://h.example/hq/login?t=1&x=<b>").html.includes("&amp;x=&lt;b&gt;"));

  // The customer's TrueSocial page talks to the customer door, not the owner's.
  const page = brandify(baseHtml(), { slug: "falkan-media", name: "Falkan", config: {}, team: [] }, CUSTOMER_DOOR);
  assert.ok(page.includes(`API="/hq/truesocial",HOME="/hq"`) && !page.includes("/pipeline/truesocial"));

  // Routes.
  const sent: string[] = [];
  const toolCalls: string[] = [];
  const access: Record<string, string> = { "c@x.example|falkan-media|truesocial": "approver", "v@x.example|falkan-media|truesocial": "viewer", "c@x.example|falkan-media|truelead": "viewer" };
  setCustomerSourceForTests({
    linkCreate: async (email) => (email === "c@x.example" ? { token: TOKEN, email } : null),
    linkUse: async (t) => (t === TOKEN ? "c@x.example" : null),
    brands: async (email) => (email === "c@x.example" ? [{ slug: "falkan-media", name: "Falkan Media", tagline: "", products: [{ product: "truesocial", status: "live", note: "", role: "approver", hq_url: "/hq/truesocial/falkan-media" }] }] : []),
    role: async (email, brand, product) => access[`${email}|${brand}|${product}`] || null,
    trueleadHandoff: async () => "b".repeat(64),
    sendLink: async (to, link) => { sent.push(`${to} ${link}`); return null; },
  });
  setTrueSocialSourceForTests({
    brand: async (slug) => ({ slug, name: "Falkan Media", config: { tabs: ["today"] }, team: [] }),
    tool: async (slug, tool, args) => { toolCalls.push(`${slug}:${tool}:${JSON.stringify(args)}`); return { id: "1" }; },
    fetchMedia: async () => ({ contentType: "image/jpeg", bytes: new Uint8Array([1]) }),
  });
  const env = { ...process.env };
  process.env.PIPELINE_ALLOWED_EMAILS = "me@x.example";
  process.env.PIPELINE_SESSION_SECRET = "s3cret";
  process.env.BOOKING_PUBLIC_URL = "https://hq.example";
  const server = createApp("x").listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const form = (path: string, body: string, headers: Record<string, string> = {}) =>
    fetch(`${base}${path}`, { method: "POST", redirect: "manual", headers: { "content-type": "application/x-www-form-urlencoded", ...headers }, body });
  try {
    resetHqLimitsForTests();
    const login = await fetch(`${base}/hq`);
    assert.equal(login.status, 200);
    assert.match(await login.text(), /Email me a link/);
    assert.equal(login.headers.get("cache-control"), "no-store");

    // Same answer with and without access; only the customer gets an email.
    const yes = await (await form("/hq/login", "email=C%40x.example")).text();
    const no = await (await form("/hq/login", "email=stranger%40x.example")).text();
    assert.equal(yes, no);
    assert.deepEqual(sent, [`c@x.example https://hq.example/hq/login?t=${TOKEN}`]);
    assert.equal((await form("/hq/login", "email=bad")).status, 400);
    assert.equal((await form("/hq/login", "email=c%40x.example", { origin: "https://evil.example" })).status, 403);
    // A browser on this page posts with Origin: null (no-referrer) and Sec-Fetch-Site: same-origin; that must pass.
    assert.equal((await form("/hq/login", "email=stranger%40x.example", { origin: "null", "sec-fetch-site": "same-origin" })).status, 200);
    assert.equal((await form("/hq/login", "email=stranger%40x.example", { origin: "null", "sec-fetch-site": "cross-site" })).status, 403);

    // Opening the link only shows a button; pressing it signs in.
    const confirm = await (await fetch(`${base}/hq/login?t=${TOKEN}`)).text();
    assert.ok(confirm.includes(`value="${TOKEN}"`) && confirm.includes('action="/hq/login/confirm"'));
    assert.equal((await fetch(`${base}/hq/login?t=nope`)).status, 400);
    assert.equal((await form("/hq/login/confirm", `t=${"c".repeat(64)}`)).status, 400);
    const done = await form("/hq/login/confirm", `t=${TOKEN}`);
    assert.equal(done.status, 303);
    assert.equal(done.headers.get("location"), "/hq");
    const set = String(done.headers.get("set-cookie"));
    assert.ok(set.startsWith(`${CUSTOMER_COOKIE}=`) && set.includes("Path=/hq") && set.includes("HttpOnly") && set.includes("SameSite=Lax"));
    const cookie = set.split(";")[0];
    assert.match(await (await fetch(`${base}/hq`, { headers: { cookie } })).text(), /Open TrueSocial/);

    // The owner's pipeline does not accept the customer cookie.
    assert.match(await (await fetch(`${base}/pipeline/hq`, { headers: { cookie: `${SESSION_COOKIE}=${cookie.split("=")[1]}` } })).text(), /Sign in with Google/);

    // TrueSocial: only the brands given, and only what the role allows.
    const ts = await fetch(`${base}/hq/truesocial/falkan-media`, { headers: { cookie } });
    assert.equal(ts.status, 200);
    assert.ok((await ts.text()).includes(`API="/hq/truesocial"`));
    assert.equal((await fetch(`${base}/hq/truesocial/the-growth-lab`, { headers: { cookie } })).status, 404);
    assert.equal((await fetch(`${base}/hq/truesocial/falkan-media`, { redirect: "manual" })).status, 302);
    const api = (tool: string, body: unknown, c = cookie, headers: Record<string, string> = {}) =>
      fetch(`${base}/hq/truesocial/falkan-media/api/${tool}`, { method: "POST", headers: { cookie: c, "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
    assert.equal((await api("queue_list", {}, "")).status, 401);
    assert.equal((await api("queue_list", {}, cookie, { origin: "https://evil.example" })).status, 403);
    assert.deepEqual(await (await api("queue_update", { id: "1", status: "rejected", body: "x" })).json(), { ok: true, result: { id: "1" } });
    assert.equal(toolCalls.at(-1), 'falkan-media:queue_update:{"id":"1","status":"rejected"}');
    const viewer = `${CUSTOMER_COOKIE}=${encodeURIComponent(makeCustomerSession("v@x.example", "s3cret"))}`;
    assert.deepEqual(await (await api("queue_update", { id: "1", status: "approved" }, viewer)).json(), { ok: false, error: "Your access is view only" });
    const before = toolCalls.length;
    const other = `${CUSTOMER_COOKIE}=${encodeURIComponent(makeCustomerSession("x@x.example", "s3cret"))}`;
    assert.equal((await api("queue_list", {}, other)).status, 403);
    assert.equal(toolCalls.length, before, "refused calls never reach the database");

    // TrueLead hand-off.
    const tl = await fetch(`${base}/hq/truelead/falkan-media`, { headers: { cookie }, redirect: "manual" });
    assert.equal(tl.headers.get("location"), `https://falkanmedia.com/truelead/?login=${"b".repeat(64)}`);
    assert.equal((await fetch(`${base}/hq/truelead/falkan-media`, { headers: { cookie: viewer }, redirect: "manual" })).status, 404);

    // Sign out.
    const out = await fetch(`${base}/hq/logout`, { redirect: "manual" });
    assert.ok(String(out.headers.get("set-cookie")).includes("Max-Age=0"));

    // Asking too often from one place is refused.
    resetHqLimitsForTests();
    let last = 0;
    for (let i = 0; i < 11; i++) last = (await form("/hq/login", "email=stranger%40x.example")).status;
    assert.equal(last, 429);
  } finally {
    server.close();
    setCustomerSourceForTests(null);
    setTrueSocialSourceForTests(null);
    resetHqLimitsForTests();
    process.env = env;
  }
  console.log("test-hq-door: all checks passed");
}
main().catch((e) => { console.error(e); process.exit(1); });
