// services/tgl-ops/src/routes/hq.ts
// The customer door of The Growth Lab HQ (11 Dec 2026). Separate from /pipeline (Tejinder's own HQ, Google sign-in):
// customers sign in with a one-time email link and see only the brands and products they were given in hq.access.
// GET  /hq                         the customer's HQ, or the sign-in page
// POST /hq/login                   emails a sign-in link (same answer whether or not the email has access)
// GET  /hq/login?t=...             the link from the email: one press to confirm
// POST /hq/login/confirm           uses the link once and sets the cookie (Path=/hq)
// GET  /hq/logout                  ends the session
// GET  /hq/truesocial/:brand       the brand's TrueSocial, for a customer with TrueSocial for that brand
// POST /hq/truesocial/:brand/api/:tool  its tool calls; viewers read only, approvers may also approve, reject and move
// GET  /hq/truelead/:brand         hands the customer to TrueLead with a one-time TrueLead sign-in link
import { Router, type Request, type Response } from "express";
import { loadGoogleBookingConfig } from "../agents/booking/google.js";
import { cookieValue, sessionSecret } from "../agents/pipeline/auth.js";
import {
  confirmPage, CUSTOMER_COOKIE, CUSTOMER_DAYS, customerHomePage, customerLoginPage, customerSource, customerToolArgs,
  makeCustomerSession, parseCustomerBrands, readCustomerSession, validEmail, withLimit, type Role,
} from "../agents/hq-customer/door.js";

export const hqRouter = Router();

const SLUG = /^[a-z0-9-]{2,40}$/;
const TOKEN = /^[0-9a-f]{64}$/;
const TRUELEAD_URL = "https://falkanmedia.com/truelead/";

function noStore(res: Response) {
  res.set("Cache-Control", "no-store").set("X-Robots-Tag", "noindex").set("Referrer-Policy", "no-referrer");
}

function customer(req: Request): string | null {
  return readCustomerSession(cookieValue(req.headers.cookie, CUSTOMER_COOKIE), sessionSecret());
}

// Pages here send Referrer-Policy: no-referrer, so browsers post their forms with "Origin: null". Modern browsers also
// send Sec-Fetch-Site, which is the reliable signal: same-origin (or none, typed by the person) passes. Without it,
// a real Origin must be this host.
function sameOrigin(req: Request): boolean {
  const site = String(req.headers["sec-fetch-site"] || "");
  if (site) return site === "same-origin" || site === "none";
  const origin = req.headers.origin;
  return !origin || origin === `${req.protocol}://${req.get("host")}` || origin === `https://${req.get("host")}`;
}

function publicUrl(req: Request): string {
  return loadGoogleBookingConfig().publicUrl || `https://${req.get("host")}`;
}

// Sign-in requests per address (IP) per 15 minutes; the database also caps links per email.
const asked = new Map<string, number[]>();
const ASK_LIMIT = 10;
function tooMany(ip: string, now = Date.now()): boolean {
  const recent = (asked.get(ip) || []).filter((t) => now - t < 15 * 60_000);
  recent.push(now);
  asked.set(ip, recent);
  if (asked.size > 5000) asked.clear();
  return recent.length > ASK_LIMIT;
}
export function resetHqLimitsForTests(): void {
  asked.clear();
}

async function roleFor(email: string, brand: string, product: string): Promise<Role | null> {
  if (!SLUG.test(brand)) return null;
  try {
    const r = await withLimit(customerSource().role(email, brand, product));
    return r === "viewer" || r === "approver" ? r : null;
  } catch (err) {
    console.warn("[HQ door] access check failed:", (err as Error).message);
    throw err;
  }
}

hqRouter.get("/", async (req: Request, res: Response) => {
  noStore(res);
  const email = customer(req);
  if (!email) return void res.status(200).type("html").send(customerLoginPage());
  try {
    const brands = parseCustomerBrands(await withLimit(customerSource().brands(email)));
    res.status(200).type("html").send(customerHomePage(email, brands));
  } catch (err) {
    console.warn("[HQ door] home could not be loaded:", (err as Error).message);
    res.status(503).type("html").send(customerLoginPage({ message: "HQ could not be opened just now. Try again in a minute." }));
  }
});

hqRouter.post("/login", async (req: Request, res: Response) => {
  noStore(res);
  if (!sameOrigin(req)) return void res.status(403).type("text").send("Forbidden");
  const raw = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  if (!validEmail(raw)) return void res.status(400).type("html").send(customerLoginPage({ message: "Enter a valid email address." }));
  if (tooMany(String(req.ip || ""))) return void res.status(429).type("html").send(customerLoginPage({ message: "Too many tries. Wait 15 minutes and try again." }));
  try {
    const made = await withLimit(customerSource().linkCreate(raw));
    if (made) {
      const link = `${publicUrl(req)}/hq/login?t=${made.token}`;
      const err = await withLimit(customerSource().sendLink(made.email, link));
      if (err) {
        console.warn("[HQ door] link email not sent:", err);
        return void res.status(502).type("html").send(customerLoginPage({ message: "The email could not be sent just now. Try again in a minute." }));
      }
    }
  } catch (err) {
    console.warn("[HQ door] link request failed:", (err as Error).message);
    return void res.status(503).type("html").send(customerLoginPage({ message: "The email could not be sent just now. Try again in a minute." }));
  }
  res.status(200).type("html").send(customerLoginPage({ sent: true }));
});

hqRouter.get("/login", (req: Request, res: Response) => {
  noStore(res);
  const t = String(req.query.t || "");
  if (!TOKEN.test(t)) return void res.status(400).type("html").send(customerLoginPage({ message: "That sign-in link is not complete. Ask for a new one below." }));
  res.status(200).type("html").send(confirmPage(t));
});

hqRouter.post("/login/confirm", async (req: Request, res: Response) => {
  noStore(res);
  if (!sameOrigin(req)) return void res.status(403).type("text").send("Forbidden");
  const t = typeof req.body?.t === "string" ? req.body.t : "";
  const secret = sessionSecret();
  if (!secret) return void res.status(503).type("html").send(customerLoginPage({ message: "Sign-in is not set up yet." }));
  let email: string | null = null;
  try {
    email = TOKEN.test(t) ? await withLimit(customerSource().linkUse(t)) : null;
  } catch (err) {
    console.warn("[HQ door] link check failed:", (err as Error).message);
    return void res.status(503).type("html").send(customerLoginPage({ message: "Could not sign you in just now. Open the link again in a minute." }));
  }
  if (!email || !validEmail(email)) return void res.status(400).type("html").send(customerLoginPage({ message: "That sign-in link has expired or was already used. Ask for a new one below." }));
  const secure = publicUrl(req).startsWith("https://") ? "; Secure" : "";
  res.setHeader("Set-Cookie", `${CUSTOMER_COOKIE}=${encodeURIComponent(makeCustomerSession(email, secret))}; Path=/hq; HttpOnly; SameSite=Lax; Max-Age=${CUSTOMER_DAYS * 86400}${secure}`);
  res.redirect(303, "/hq");
});

hqRouter.get("/logout", (_req: Request, res: Response) => {
  noStore(res);
  res.setHeader("Set-Cookie", `${CUSTOMER_COOKIE}=; Path=/hq; HttpOnly; SameSite=Lax; Max-Age=0`);
  res.redirect(302, "/hq");
});

hqRouter.get("/truesocial/:brand", async (req: Request, res: Response) => {
  noStore(res);
  const email = customer(req);
  if (!email) return void res.redirect(302, "/hq");
  const brand = String(req.params.brand || "");
  let role: Role | null;
  try {
    role = await roleFor(email, brand, "truesocial");
  } catch {
    return void res.status(503).type("text").send("TrueSocial could not be opened just now. Try again in a minute.");
  }
  if (!role) return void res.status(404).type("text").send("You do not have TrueSocial for this brand.");
  const [{ loadBrandPage }, { brandify, baseHtml, CUSTOMER_DOOR }] = await Promise.all([import("../agents/truesocial/service.js"), import("../agents/truesocial/page.js")]);
  try {
    const b = await loadBrandPage(brand);
    if (!b) return void res.status(404).type("text").send("This brand has no TrueSocial.");
    res.set("Content-Security-Policy", "frame-ancestors 'none'").status(200).type("html").send(brandify(baseHtml(), b, CUSTOMER_DOOR));
  } catch (err) {
    console.warn("[HQ door] TrueSocial page could not be built:", (err as Error).message);
    res.status(503).type("text").send("TrueSocial could not be opened just now. Try again in a minute.");
  }
});

hqRouter.post("/truesocial/:brand/api/:tool", async (req: Request, res: Response) => {
  noStore(res);
  const email = customer(req);
  if (!email) return void res.status(401).json({ ok: false, error: "signed_out" });
  if (!String(req.headers["content-type"] || "").includes("application/json")) return void res.status(415).json({ ok: false, error: "JSON only" });
  if (!sameOrigin(req)) return void res.status(403).json({ ok: false, error: "forbidden" });
  const brand = String(req.params.brand || "");
  let role: Role | null;
  try {
    role = await roleFor(email, brand, "truesocial");
  } catch {
    return void res.status(503).json({ ok: false, error: "Try again in a minute" });
  }
  if (!role) return void res.status(403).json({ ok: false, error: "forbidden" });
  const allowed = customerToolArgs(role, String(req.params.tool || ""), req.body);
  if (!allowed.ok) return void res.status(200).json({ ok: false, error: allowed.error });
  const { runTool } = await import("../agents/truesocial/service.js");
  const out = await runTool(brand, String(req.params.tool || ""), allowed.args);
  if (out.ok) res.status(200).json({ ok: true, result: out.result });
  else res.status(out.status).json({ ok: false, error: out.error });
});

hqRouter.get("/truelead/:brand", async (req: Request, res: Response) => {
  noStore(res);
  const email = customer(req);
  if (!email) return void res.redirect(302, "/hq");
  const brand = String(req.params.brand || "");
  try {
    if (!(await roleFor(email, brand, "truelead"))) return void res.status(404).type("text").send("You do not have TrueLead for this brand.");
    const token = await withLimit(customerSource().trueleadHandoff(email, brand));
    // No TrueLead account yet, or too many links asked for: TrueLead's own sign-in page.
    res.redirect(302, token ? `${TRUELEAD_URL}?login=${token}` : TRUELEAD_URL);
  } catch (err) {
    console.warn("[HQ door] TrueLead hand-off failed:", (err as Error).message);
    res.redirect(302, TRUELEAD_URL);
  }
});
