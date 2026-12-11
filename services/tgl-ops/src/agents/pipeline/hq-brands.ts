// services/tgl-ops/src/agents/pipeline/hq-brands.ts
// The Brands section of HQ (11 Dec 2026). HQ is the single door: every brand (Falkan Media, The Growth Lab, The Prompt
// Mind, later each client) has its own TrueLead, TrueSocial and TrueVisible, and HQ shows each one with its state.
// The data lives in the hq schema of the TrueVisible Supabase project and is read through public.hq_brands()
// (sql/hq-brands.sql), which only the service role may call. It returns counts only: no customer emails, lead names
// or post text. If it cannot be read, the section says so and the rest of HQ is unaffected.
import { esc } from "./shell.js";

export type ProductKey = "truelead" | "truesocial" | "truevisible";
export type ProductState = "live" | "setup" | "planned";

export interface BrandProduct {
  product: ProductKey;
  status: ProductState;
  note: string;
  url: string | null;
  /** The product's screen inside HQ, when it has one (e.g. /pipeline/truesocial/falkan-media). */
  hqUrl?: string | null;
  stats: Record<string, number> | null;
}

export interface Brand {
  slug: string;
  name: string;
  tagline: string;
  /** Customer logins on the access list for this brand. */
  logins: number;
  products: BrandProduct[];
}

export type BrandsResult = { brands: Brand[] } | { error: string };

export const PRODUCTS: { key: ProductKey; name: string; what: string }[] = [
  { key: "truelead", name: "TrueLead", what: "Paid leads" },
  { key: "truesocial", name: "TrueSocial", what: "Organic social" },
  { key: "truevisible", name: "TrueVisible", what: "AEO" },
];

const STATES: ProductState[] = ["live", "setup", "planned"];
const HQ_PATH = /^\/pipeline\/truesocial\/[a-z0-9-]{2,40}$/;
const KEYS = PRODUCTS.map((p) => p.key);

/** Turns the database answer into brands, dropping anything malformed. Pure. */
export function parseBrands(x: unknown): Brand[] {
  if (!Array.isArray(x)) throw new Error("no data");
  const out: Brand[] = [];
  for (const b of x as any[]) {
    if (!b || typeof b.slug !== "string" || typeof b.name !== "string") continue;
    const products: BrandProduct[] = [];
    for (const p of Array.isArray(b.products) ? b.products : []) {
      if (!p || !KEYS.includes(p.product) || !STATES.includes(p.status)) continue;
      const stats: Record<string, number> = {};
      if (p.stats && typeof p.stats === "object") for (const [k, v] of Object.entries(p.stats)) if (Number.isFinite(Number(v))) stats[k] = Number(v);
      products.push({ product: p.product, status: p.status, note: typeof p.note === "string" ? p.note : "", url: typeof p.url === "string" ? p.url : null, hqUrl: typeof p.hq_url === "string" && HQ_PATH.test(p.hq_url) ? p.hq_url : null, stats: Object.keys(stats).length ? stats : null });
    }
    out.push({ slug: b.slug, name: b.name, tagline: typeof b.tagline === "string" ? b.tagline : "", logins: Number(b.logins) || 0, products });
  }
  return out;
}

// --- Reading the source --------------------------------------------------------------------------------

const LIMIT_MS = 5000;

const defaultSource = async (): Promise<unknown> => {
  const { getSupabase } = await import("../prospect-researcher/db.js");
  const sb = getSupabase();
  if (!sb) throw new Error("database not connected");
  const { data, error } = await sb.rpc("hq_brands");
  if (error) throw new Error(error.message);
  return data;
};
let source: () => Promise<unknown> = defaultSource;
export function setBrandsSourceForTests(s: (() => Promise<unknown>) | null): void {
  source = s || defaultSource;
}

/** Every brand with its products. Never throws. */
export async function loadBrands(): Promise<BrandsResult> {
  try {
    const data = await new Promise<unknown>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error("timed out")), LIMIT_MS);
      source().then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
    });
    return { brands: parseBrands(data) };
  } catch (e) {
    const error = (e as Error)?.message || "failed";
    console.warn("[HQ] Brands could not be read:", error);
    return { error };
  }
}

// --- Rendering -----------------------------------------------------------------------------------------

export const BRANDS_CSS = `
.brands{display:grid;gap:14px}
.brand{background:var(--white);border:2px solid var(--ink);border-radius:18px;padding:16px 20px;display:grid;grid-template-columns:minmax(180px,.8fr) repeat(3,minmax(0,1fr));gap:14px;align-items:stretch}
.brand .bh h3{font-size:1.05rem;line-height:1.2}
.brand .bh p{font-size:.82rem;color:var(--mute);margin-top:3px}
.brand .bh .lg{display:block;font-size:.76rem;color:var(--mute);margin-top:8px}
.prod{border-left:1px solid var(--paper-2);padding-left:14px;display:flex;flex-direction:column;gap:5px;text-decoration:none;color:inherit}
.prod .pt{display:flex;justify-content:space-between;gap:8px;align-items:center}
.prod b{font-weight:600;font-size:.92rem}
.prod .pill{font-size:.72rem;padding:2px 9px}
.prod .n{font-size:.8rem;color:var(--mute)}
.prod .st{font-size:.82rem;font-variant-numeric:tabular-nums}
.prod.off{opacity:.6}
a.prod:hover b{text-decoration:underline;text-decoration-color:var(--terra);text-underline-offset:3px}
.brands-err{color:var(--mute);font-size:.9rem}
@media (max-width:900px){.brand{grid-template-columns:1fr}.prod{border-left:0;border-top:1px solid var(--paper-2);padding:10px 0 0}}`;

const STATE_LABEL: Record<ProductState, { label: string; tone: string }> = {
  live: { label: "Live", tone: " good" },
  setup: { label: "Setting up", tone: " warn" },
  planned: { label: "Planned", tone: "" },
};

/** One short line of numbers for a product, or "". */
export function statsLine(p: BrandProduct): string {
  const s = p.stats;
  if (!s) return "";
  if (p.product === "truelead" && s.leads_7d !== undefined) return `${s.leads_7d} leads in 7 days, ${s.hot_7d ?? 0} hot`;
  if (p.product === "truesocial" && s.queued !== undefined) {
    const failed = s.failed_7d ? `, ${s.failed_7d} failed` : "";
    return `${s.queued} queued, ${s.posted_7d ?? 0} posted in 7 days${failed}`;
  }
  return "";
}

/** Only https links leave HQ; anything else is not linked. */
function safeHref(url: string | null): string | null {
  return url && /^https:\/\//.test(url) ? url : null;
}

function productCell(b: Brand, key: ProductKey, name: string): string {
  const p = b.products.find((x) => x.product === key);
  if (!p) return `<div class="prod off"><span class="pt"><b>${esc(name)}</b><span class="pill">Not taken</span></span><span class="n">Not part of this brand yet</span></div>`;
  const st = STATE_LABEL[p.status];
  const line = statsLine(p);
  const inner = `<span class="pt"><b>${esc(name)}</b><span class="pill${st.tone}">${st.label}</span></span>${line ? `<span class="st">${esc(line)}</span>` : ""}<span class="n">${esc(p.note)}</span>`;
  if (p.hqUrl) return `<a class="prod" href="${esc(p.hqUrl)}" aria-label="${esc(`${b.name} ${name}`)}">${inner}</a>`;
  const href = safeHref(p.url);
  return href
    ? `<a class="prod" href="${esc(href)}" target="_blank" rel="noopener" aria-label="${esc(`${b.name} ${name}`)}">${inner}</a>`
    : `<div class="prod${p.status === "planned" ? " off" : ""}">${inner}</div>`;
}

function brandRow(b: Brand): string {
  const logins = b.logins === 0 ? "No customer logins yet" : `${b.logins} customer login${b.logins === 1 ? "" : "s"}`;
  const cells = PRODUCTS.map((p) => productCell(b, p.key, p.name)).join("");
  return `<section class="brand" id="brand-${esc(b.slug)}" aria-labelledby="brand-${esc(b.slug)}-h"><div class="bh"><h3 id="brand-${esc(b.slug)}-h">${esc(b.name)}</h3><p>${esc(b.tagline)}</p><span class="lg">${esc(logins)}</span></div>${cells}</section>`;
}

/** The Brands section. Without data it says so in one line. */
export function renderBrands(r: BrandsResult | undefined): string {
  if (!r) return "";
  const body = "error" in r
    ? `<p class="brands-err">The brand list could not be read just now. Everything else on HQ is unaffected.</p>`
    : r.brands.length
      ? `<div class="brands">${r.brands.map(brandRow).join("")}</div>`
      : `<p class="brands-err">No brands yet.</p>`;
  return `<section class="hq-sec" aria-labelledby="br-h"><header><h2 id="br-h">Brands</h2></header>${body}</section>`;
}
