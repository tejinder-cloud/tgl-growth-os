// services/tgl-ops/src/agents/truesocial/service.ts
// The data side of TrueSocial in HQ (11 Dec 2026): a brand's settings and its tool calls, read from the TrueVisible
// Supabase project with the service role (public.truesocial_brand and public.truesocial_tool, recorded in
// sql/truesocial.sql). media_get is answered here: it fetches a picture from the brand's own site so the screen
// can preview it. Each call has a time limit and never throws to the route.
import { ALLOWED_TOOLS, MEDIA_MAX_BYTES, mediaUrlOk, type BrandPage } from "./page.js";

const SLUG = /^[a-z0-9-]{2,40}$/;
const LIMIT_MS = 10_000;

export type ToolResult = { ok: true; result: unknown } | { ok: false; error: string; status: number };

export interface TrueSocialSource {
  brand: (slug: string) => Promise<unknown>;
  tool: (slug: string, tool: string, args: Record<string, unknown>) => Promise<unknown>;
  fetchMedia: (url: URL) => Promise<{ contentType: string; bytes: Uint8Array }>;
}

async function rpc(name: string, args: Record<string, unknown>): Promise<unknown> {
  const { getSupabase } = await import("../prospect-researcher/db.js");
  const sb = getSupabase();
  if (!sb) throw new Error("database not connected");
  const { data, error } = await sb.rpc(name, args);
  if (error) throw new Error(error.message);
  return data;
}

const defaultSource: TrueSocialSource = {
  brand: (slug) => rpc("truesocial_brand", { p_brand: slug }),
  tool: (slug, tool, args) => rpc("truesocial_tool", { p_brand: slug, p_tool: tool, p_args: args }),
  fetchMedia: async (url) => {
    const res = await fetch(url, { redirect: "error" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const type = String(res.headers.get("content-type") || "").split(";")[0].trim();
    if (!/^(image|video)\//.test(type)) throw new Error("not a picture or video");
    const len = Number(res.headers.get("content-length") || 0);
    if (len > MEDIA_MAX_BYTES) throw new Error("too large to preview");
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength > MEDIA_MAX_BYTES) throw new Error("too large to preview");
    return { contentType: type, bytes: buf };
  },
};
let source: TrueSocialSource = defaultSource;
export function setTrueSocialSourceForTests(s: TrueSocialSource | null): void {
  source = s || defaultSource;
}

function withLimit<T>(p: Promise<T>, ms = LIMIT_MS): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timed out")), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

export function validSlug(slug: unknown): slug is string {
  return typeof slug === "string" && SLUG.test(slug);
}

/** The brand's settings and team, or null when it has no TrueSocial. */
export async function loadBrandPage(slug: string): Promise<BrandPage | null> {
  if (!validSlug(slug)) return null;
  const d = (await withLimit(source.brand(slug))) as any;
  if (!d || typeof d !== "object" || d.slug !== slug) return null;
  const team = Array.isArray(d.team) ? d.team.filter((a: any) => a && validSlug(a.slug) && typeof a.name === "string").map((a: any) => ({ slug: a.slug, name: a.name, job: String(a.job || "") })) : [];
  return { slug, name: String(d.name || slug), config: d.config && typeof d.config === "object" ? d.config : {}, team };
}

/** One tool call from the screen, for one brand. */
export async function runTool(slug: string, tool: string, args: unknown): Promise<ToolResult> {
  if (!validSlug(slug)) return { ok: false, error: "Unknown brand", status: 404 };
  if (!ALLOWED_TOOLS.has(tool)) return { ok: false, error: "Not set up for this brand yet", status: 200 };
  const a = args && typeof args === "object" && !Array.isArray(args) ? (args as Record<string, unknown>) : {};
  try {
    if (tool === "media_get") {
      const url = mediaUrlOk(a.url);
      if (!url) return { ok: false, error: "Only pictures from the brand's own site can be previewed", status: 200 };
      const m = await withLimit(source.fetchMedia(url));
      return { ok: true, result: { content_type: m.contentType, bytes: m.bytes.byteLength, data_base64: Buffer.from(m.bytes).toString("base64") } };
    }
    return { ok: true, result: await withLimit(source.tool(slug, tool, a)) };
  } catch (e) {
    const msg = String((e as Error)?.message || "failed").slice(0, 200);
    return { ok: false, error: msg, status: 200 };
  }
}
