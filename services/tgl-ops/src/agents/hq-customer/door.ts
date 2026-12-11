// services/tgl-ops/src/agents/hq-customer/door.ts
// The customer door of The Growth Lab HQ (11 Dec 2026). Customers are the emails in hq.access (TrueVisible Supabase
// project); they are never added to PIPELINE_ALLOWED_EMAILS. A customer asks for a one-time link by email (15 minutes,
// at most 3 per 15 minutes), confirms it with one press (so mail scanners that open links do not use it up), and gets
// a signed cookie for /hq only. Every request checks hq.access again, so removing a row there locks the person out at
// once. Database side: sql/hq-customer.sql.
import crypto from "node:crypto";

export const CUSTOMER_COOKIE = "tgl_hq";
export const CUSTOMER_DAYS = 7;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LIMIT_MS = 10_000;

export type Role = "viewer" | "approver";

export interface CustomerProduct {
  product: "truelead" | "truesocial" | "truevisible";
  status: string;
  note: string;
  role: Role;
  url: string | null;
  hq_url: string | null;
}
export interface CustomerBrand {
  slug: string;
  name: string;
  tagline: string;
  products: CustomerProduct[];
}

export interface CustomerSource {
  linkCreate: (email: string) => Promise<{ token: string; email: string } | null>;
  linkUse: (token: string) => Promise<string | null>;
  brands: (email: string) => Promise<unknown>;
  role: (email: string, brand: string, product: string) => Promise<string | null>;
  trueleadHandoff: (email: string, brand: string) => Promise<string | null>;
  sendLink: (to: string, link: string) => Promise<string | null>;
}

async function rpc(name: string, args: Record<string, unknown>): Promise<unknown> {
  const { getSupabase } = await import("../prospect-researcher/db.js");
  const sb = getSupabase();
  if (!sb) throw new Error("database not connected");
  const { data, error } = await sb.rpc(name, args);
  if (error) throw new Error(error.message);
  return data;
}

/** Sender: HQ_FROM when set, otherwise the REPORTS_FROM address shown as "The Growth Lab HQ". */
export function hqFrom(env: Record<string, string | undefined> = process.env): string | null {
  const own = (env.HQ_FROM || "").trim();
  if (own) return own;
  const reports = (env.REPORTS_FROM || "").trim();
  const address = (reports.match(/<([^>]+)>/)?.[1] || reports).trim();
  return EMAIL.test(address) ? `The Growth Lab HQ <${address}>` : null;
}

export function linkEmail(link: string): { subject: string; text: string; html: string } {
  const e = esc(link);
  return {
    subject: "Your sign-in link for The Growth Lab HQ",
    text: ["Hi,", "", "Here is your sign-in link for The Growth Lab HQ:", link, "", "It works once and expires in 15 minutes. If you did not ask for it, you can ignore this email.", "", "The Growth Lab"].join("\n"),
    html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#2C2118;max-width:520px"><p>Hi,</p><p>Here is your sign-in link for The Growth Lab HQ.</p><p style="margin:24px 0"><a href="${e}" style="background:#2C2118;color:#F5F0E8;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:bold;display:inline-block">Sign in to HQ</a></p><p style="color:#6B5E52;font-size:13px">It works once and expires in 15 minutes. If you did not ask for it, you can ignore this email.</p><p style="color:#6B5E52;font-size:13px">The Growth Lab</p></div>`,
  };
}

const defaultSource: CustomerSource = {
  linkCreate: async (email) => {
    const d = (await rpc("hq_login_link_create", { p_email: email })) as any;
    return d && typeof d.token === "string" ? { token: d.token, email: String(d.email) } : null;
  },
  linkUse: async (token) => {
    const d = await rpc("hq_login_link_use", { p_token: token });
    return typeof d === "string" && d ? d : null;
  },
  brands: (email) => rpc("hq_customer", { p_email: email }),
  role: async (email, brand, product) => {
    const d = await rpc("hq_customer_role", { p_email: email, p_brand: brand, p_product: product });
    return typeof d === "string" ? d : null;
  },
  trueleadHandoff: async (email, brand) => {
    const d = await rpc("hq_truelead_handoff", { p_email: email, p_brand: brand });
    return typeof d === "string" && /^[0-9a-f]{64}$/.test(d) ? d : null;
  },
  sendLink: async (to, link) => {
    const key = (process.env.RESEND_API_KEY || "").trim(), from = hqFrom();
    if (!key || !from) return "RESEND_API_KEY / HQ_FROM (or REPORTS_FROM) not set";
    const m = linkEmail(link);
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject: m.subject, text: m.text, html: m.html }),
    });
    return res.ok ? null : `Resend HTTP ${res.status}`;
  },
};
let source: CustomerSource = defaultSource;
export function setCustomerSourceForTests(s: Partial<CustomerSource> | null): void {
  source = s ? { ...defaultSource, ...s } : defaultSource;
}
export function customerSource(): CustomerSource {
  return source;
}

export function withLimit<T>(p: Promise<T>, ms = LIMIT_MS): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timed out")), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

export function validEmail(v: unknown): v is string {
  return typeof v === "string" && v.length <= 200 && EMAIL.test(v.trim());
}

// ---------- session ----------
// Its own key (derived from the HQ session secret with a fixed label), so a customer cookie can never be read as an
// owner cookie and the other way round.
function key(secret: string): Buffer {
  return crypto.createHmac("sha256", secret).update("tgl-hq-customer-v1").digest();
}

export function makeCustomerSession(email: string, secret: string, now: Date = new Date()): string {
  const payload = Buffer.from(JSON.stringify({ c: email.toLowerCase(), x: now.getTime() + CUSTOMER_DAYS * 86400000 })).toString("base64url");
  return `${payload}.${crypto.createHmac("sha256", key(secret)).update(payload).digest("base64url")}`;
}

/** The email in a valid, unexpired customer cookie, or null. Access itself is checked per request against hq.access. */
export function readCustomerSession(token: string | undefined, secret: string, now: Date = new Date()): string | null {
  if (!token || !secret) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const a = Buffer.from(sig), b = Buffer.from(crypto.createHmac("sha256", key(secret)).update(payload).digest("base64url"));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const { c, x } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof x !== "number" || x < now.getTime() || !validEmail(c)) return null;
    return String(c);
  } catch {
    return null;
  }
}

// ---------- what a customer may do in TrueSocial ----------
const READ_TOOLS = new Set(["queue_list", "queue_get", "report_list", "health_get", "learning_list", "inbox_list", "media_get"]);

/**
 * A customer's tool call, cut down to what their role allows, or a refusal. Viewers read only. Approvers may also
 * approve, reject or move a piece and leave feedback; they cannot edit text or the team's notes.
 */
export function customerToolArgs(role: Role, tool: string, args: unknown): { ok: true; args: Record<string, unknown> } | { ok: false; error: string } {
  const a = args && typeof args === "object" && !Array.isArray(args) ? (args as Record<string, unknown>) : {};
  if (READ_TOOLS.has(tool)) return { ok: true, args: a };
  if (role !== "approver") return { ok: false, error: "Your access is view only" };
  if (tool === "queue_update") {
    const out: Record<string, unknown> = { id: a.id };
    if ("status" in a) {
      if (!["approved", "rejected", "in_review"].includes(String(a.status))) return { ok: false, error: "You can approve or reject a piece here" };
      out.status = a.status;
    }
    if ("scheduled_at" in a) out.scheduled_at = a.scheduled_at;
    if (Object.keys(out).length === 1) return { ok: false, error: "Only the team can change that" };
    return { ok: true, args: out };
  }
  if (tool === "feedback_add") {
    const note = String(a.note || "").replace(/Tejinder/g, "The customer").slice(0, 2000);
    return { ok: true, args: { content_id: a.content_id, reason: a.reason, note, source: "customer" } };
  }
  return { ok: false, error: "Only the team can change that" };
}

export function parseCustomerBrands(raw: unknown): CustomerBrand[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomerBrand[] = [];
  for (const b of raw as any[]) {
    if (!b || typeof b.slug !== "string") continue;
    const products = (Array.isArray(b.products) ? b.products : [])
      .filter((p: any) => p && ["truelead", "truesocial", "truevisible"].includes(p.product))
      .map((p: any) => ({
        product: p.product,
        status: String(p.status || ""),
        note: String(p.note || ""),
        role: p.role === "approver" ? "approver" : "viewer",
        url: typeof p.url === "string" && p.url.startsWith("https://") ? p.url : null,
        hq_url: typeof p.hq_url === "string" && /^\/hq\/(truesocial|truelead)\/[a-z0-9-]{2,40}$/.test(p.hq_url) ? p.hq_url : null,
      })) as CustomerProduct[];
    out.push({ slug: b.slug, name: String(b.name || b.slug), tagline: String(b.tagline || ""), products });
  }
  return out;
}

// ---------- pages ----------
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const CSS = `@font-face{font-family:"DM Sans";font-weight:400 700;src:url(/book/assets/dm-sans-latin.woff2) format("woff2")}
*{box-sizing:border-box}body{margin:0;background:#F5F0E8;color:#2C2118;font-family:"DM Sans",system-ui,sans-serif;min-height:100vh;padding:20px}
.center{display:grid;place-items:center;min-height:calc(100vh - 40px)}main.narrow{max-width:400px;text-align:center}img.logo{height:44px}
h1{font-size:1.6rem;letter-spacing:-.03em;margin:22px 0 8px}p{color:#3A3028;margin:0 0 18px}.msg{background:#F8E2DA;border-left:3px solid #C75B3B;padding:10px;text-align:left;border-radius:0 8px 8px 0}
.ok{background:#E3EEDD;border-left:3px solid #5B8C4A;padding:10px;text-align:left;border-radius:0 8px 8px 0}
input{width:100%;font:inherit;padding:13px 14px;border:2px solid #2C2118;border-radius:12px;background:#fff;margin:0 0 14px}
button,a.btn{display:inline-block;font:inherit;font-weight:600;padding:13px 22px;border:2px solid #2C2118;border-radius:14px;background:#2C2118;color:#F5F0E8;text-decoration:none;box-shadow:4px 4px 0 #C75B3B;cursor:pointer}
a.ghost{display:inline-block;font-weight:600;padding:9px 16px;border:2px solid #2C2118;border-radius:12px;color:#2C2118;text-decoration:none}
.wrap{max-width:960px;margin:0 auto}.top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:22px}.top .who{color:#6B5E52;font-size:.9rem}
.brand{background:#fff;border:2px solid #2C2118;border-radius:18px;padding:20px;margin:0 0 18px}.brand h2{margin:0;font-size:1.25rem}.brand .tag{color:#6B5E52;margin:2px 0 14px}
.prods{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}.prod{border:1px solid #D9CFC2;border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:6px}
.prod h3{margin:0;font-size:1.05rem}.prod .note{color:#3A3028;font-size:.92rem}.prod .meta{color:#6B5E52;font-size:.82rem}.prod .go{margin-top:auto;padding-top:6px}`;

function shell(title: string, body: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)} | The Growth Lab HQ</title><style>${CSS}</style></head><body>${body}</body></html>`;
}

export function customerLoginPage(opts: { message?: string; sent?: boolean } = {}): string {
  const note = opts.sent
    ? `<p class="ok" role="status">If this email has access to HQ, a sign-in link is on its way. It works once, for 15 minutes.</p>`
    : opts.message ? `<p class="msg" role="alert">${esc(opts.message)}</p>` : "";
  return shell("Sign in", `<div class="center"><main class="narrow"><img class="logo" src="/book/assets/logo.png" alt="The Growth Lab"><h1>The Growth Lab HQ</h1><p>Your TrueLead, TrueSocial and TrueVisible, in one place. Enter the email you were given access with and we will send you a sign-in link.</p>${note}
<form method="post" action="/hq/login"><input type="email" name="email" required autocomplete="email" placeholder="you@company.com" aria-label="Email"><button type="submit">Email me a link</button></form></main></div>`);
}

export function confirmPage(token: string): string {
  return shell("Sign in", `<div class="center"><main class="narrow"><img class="logo" src="/book/assets/logo.png" alt="The Growth Lab"><h1>Sign in to HQ</h1><p>Press the button to finish signing in.</p>
<form method="post" action="/hq/login/confirm"><input type="hidden" name="t" value="${esc(token)}"><button type="submit">Sign in</button></form></main></div>`);
}

const NAMES: Record<CustomerProduct["product"], string> = { truelead: "TrueLead", truesocial: "TrueSocial", truevisible: "TrueVisible" };
const STATUS: Record<string, string> = { live: "Live", setup: "Being set up", planned: "Coming soon" };

export function customerHomePage(email: string, brands: CustomerBrand[]): string {
  const cards = brands.map((b) => {
    const prods = b.products.map((p) => {
      const href = p.hq_url || p.url;
      const go = href && p.status === "live" ? `<div class="go"><a class="btn" href="${esc(href)}">Open ${NAMES[p.product]}</a></div>` : "";
      const role = p.role === "approver" ? "You can approve and reject" : "View only";
      return `<div class="prod"><h3>${NAMES[p.product]}</h3><div class="note">${esc(p.note)}</div><div class="meta">${esc(STATUS[p.status] || p.status)} · ${role}</div>${go}</div>`;
    }).join("");
    return `<section class="brand"><h2>${esc(b.name)}</h2><div class="tag">${esc(b.tagline)}</div><div class="prods">${prods || '<div class="prod"><div class="note">Nothing here yet.</div></div>'}</div></section>`;
  }).join("\n");
  return shell("HQ", `<div class="wrap"><div class="top"><img class="logo" src="/book/assets/logo.png" alt="The Growth Lab"><div class="who">${esc(email)} · <a class="ghost" href="/hq/logout">Sign out</a></div></div>
<h1 style="margin-top:0">Your HQ</h1>
${cards || '<p class="msg">Your access has not been set up yet. Reply to the email you got from us and we will sort it out.</p>'}</div>`);
}
