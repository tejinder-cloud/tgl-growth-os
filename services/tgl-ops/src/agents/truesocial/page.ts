// services/tgl-ops/src/agents/truesocial/page.ts
// TrueSocial for every brand, opened from HQ (11 Dec 2026). The screen is Tejinder's own TrueSocial page
// (tejinder-cloud/prompt-mind-agents truesocial/app/index.html at 37d1742), kept as src/assets/truesocial/base.html
// byte for byte. For each brand HQ serves it with:
//   - a small bridge script, so its connector calls (queue_list, queue_get, ...) go to this service, which answers
//     from that brand's own rows in Supabase (public.truesocial_tool) instead of the Prompt Mind connector;
//   - the parts written for The Prompt Mind replaced from the brand's settings (hq.products.config, hq.agents):
//     launch dates, the daily Today in AI placeholder, the team roster, the rules and which tabs show.
// Every replacement must find its text exactly once. If the base file changes and a replacement no longer fits,
// brandify() throws and the test suite fails, rather than serving a half-branded page.
// To update the base: copy the new index.html over base.html and run test-truesocial.ts.
import fs from "node:fs";
import path from "node:path";

export const TABS = ["today", "calendar", "approvals", "inbox", "reddit", "channels", "analytics", "blog", "team", "rules"] as const;
export type Tab = (typeof TABS)[number];

export interface BrandAgent {
  slug: string;
  name: string;
  job: string;
}

export interface BrandPage {
  slug: string;
  name: string;
  config: {
    /** Show the Prompt Mind "Today in AI" placeholder on weekdays. */
    brief?: boolean;
    /** Launch dates, YYYY-MM-DD. Omitted: the brand is already live. */
    soft?: string;
    full?: string;
    tabs?: string[];
    rules?: { title: string; items: string[] }[];
    rules_note?: string;
    rules_updated?: string;
  };
  team: BrandAgent[];
}

/** Tools the screen may call for a brand. Everything else is refused before it reaches the database. */
export const ALLOWED_TOOLS = new Set([
  "queue_list", "queue_get", "queue_update", "feedback_add", "report_list", "health_get", "learning_list", "inbox_list", "media_get",
]);

let baseCache: string | null = null;
export function baseHtml(): string {
  if (baseCache) return baseCache;
  const candidates = [
    path.resolve(__dirname, "../../assets/truesocial/base.html"),
    path.join(process.cwd(), "src/assets/truesocial/base.html"),
    path.join(process.cwd(), "dist/assets/truesocial/base.html"),
  ];
  const p = candidates.find((c) => fs.existsSync(c));
  if (!p) throw new Error("TrueSocial base page is missing");
  baseCache = fs.readFileSync(p, "utf8");
  return baseCache;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A value placed inside the page's script, safe from closing the script tag. */
const js = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function replaceOnce(html: string, find: string | RegExp, by: string, what: string): string {
  const n = typeof find === "string" ? html.split(find).length - 1 : (html.match(new RegExp(find.source, find.flags.includes("g") ? find.flags : find.flags + "g")) || []).length;
  if (n !== 1) throw new Error(`TrueSocial base page changed: ${what} found ${n} times`);
  return typeof find === "string" ? html.replace(find, () => by) : html.replace(find, () => by);
}

/** The bridge: claude.use('mcp') gives a server whose tools post to this service for one brand. */
function bridge(slug: string, tabs: string[], door: Door): string {
  return `<script>
(function(){
var BRAND=${js(slug)},TABS=${js(tabs)},API=${js(door.api)},HOME=${js(door.home)};
try{var t=localStorage.getItem('ts-tab');if(t&&TABS.indexOf(t)<0)localStorage.removeItem('ts-tab')}catch(e){}
function call(tool,input){return fetch(API+'/'+encodeURIComponent(BRAND)+'/api/'+encodeURIComponent(tool),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify(input||{})}).then(function(r){
if(r.status===401){location.href=HOME;throw new Error('signed out')}
return r.json().then(function(j){if(!r.ok||!j||j.ok!==true){var e=new Error((j&&j.error)||('HTTP '+r.status));e.code=(j&&j.error)||('HTTP '+r.status);throw e}return j.result})})}
var server=new Proxy({},{get:function(_,tool){return typeof tool==='string'&&tool!=='then'?function(input){return call(tool,input)}:undefined}});
window.claude={use:function(cap){return Promise.resolve(cap==='mcp'?{server:function(name){return Promise.resolve(name==='Prompt Mind Team'?server:null)}}:null)}};
})();
</script>`;
}

function rulesHtml(b: BrandPage): string {
  const c = b.config;
  const updated = c.rules_updated ? ` Last updated ${esc(c.rules_updated)}.` : "";
  const cards = (c.rules || []).map((r) => `<section class="card rc"><h2>${esc(r.title)}</h2><ul>${r.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul></section>`).join("\n");
  return `<section id="v-rules" hidden>
<div class="datebar"><h1>Rules</h1><span class="mute small">The standing decisions ${esc(b.name)}'s team follows. Read-only: nothing here changes without your OK.${updated}</span></div>
<div class="rgrid">
${cards || '<section class="card rc"><h2>No rules yet</h2><ul><li>This brand\'s rules are written when its team is set up.</li></ul></section>'}
</div>
<p class="mute small" style="margin-top:10px">${esc(c.rules_note || "To change a rule, tell Claude in chat.")}</p>
</section>
`;
}

/** Where the screen's tool calls go, and where it sends a signed-out person: HQ for Tejinder, the customer door for customers. */
export interface Door {
  api: string;
  home: string;
}
export const OWNER_DOOR: Door = { api: "/pipeline/truesocial", home: "/pipeline/hq" };
export const CUSTOMER_DOOR: Door = { api: "/hq/truesocial", home: "/hq" };

/** The base page, made into this brand's TrueSocial. Pure. */
export function brandify(base: string, b: BrandPage, door: Door = OWNER_DOOR): string {
  const c = b.config || {};
  const tabs = (c.tabs && c.tabs.length ? c.tabs : ["today", "calendar", "approvals", "inbox", "team", "rules"]).filter((t): t is Tab => (TABS as readonly string[]).includes(t));
  if (!tabs.includes("today")) tabs.unshift("today");
  const soft = c.soft && DATE.test(c.soft) ? c.soft : "2000-01-01";
  const full = c.full && DATE.test(c.full) ? c.full : soft;
  let h = base;
  h = replaceOnce(h, "<title>TrueSocial</title>", `<title>TrueSocial, ${esc(b.name)}</title>`, "title");
  h = replaceOnce(h, "const SOFT='2026-12-14',FULL='2026-12-21';", `const SOFT=${js(soft)},FULL=${js(full)};`, "launch dates");
  if (!c.brief) h = replaceOnce(h, "function expectedBrief(k,items){", "function expectedBrief(k,items){return null;", "daily brief placeholder");
  h = replaceOnce(h, /const DAILY=\[[^\]]*\];/, "const DAILY=[];", "daily roster");
  const team = b.team.map((a) => [a.slug, a.job, "w", [], "other"]);
  h = replaceOnce(h, /const TEAM=\[\n[\s\S]*?\]\]\];\n(?=const DOWN=)/, `const TEAM=${js(team)};\n`, "team roster");
  h = replaceOnce(h, /<section id="v-rules" hidden>[\s\S]*?(?=<section id="v-team" hidden>)/, rulesHtml(b), "rules");
  h = replaceOnce(h, '<span><b style="font-weight:600">True</b>Social</span>', `<span><b style="font-weight:600">True</b>Social <span class="mute" style="font-weight:400">${esc(b.name)}</span></span>`, "header");
  if (!c.brief) h = replaceOnce(h, "Times in India time · news publishes at 11:00 am unless rejected", "Times in India time · each post goes out at its time unless rejected", "schedule note");
  h = replaceOnce(h, '; the Chief of Staff and Alert Agent report in Slack.</p>', ".</p>", "team note");
  // Agents with no fixed run times are listed together, not under "Every week".
  h = replaceOnce(h, '<section class="card"><h2>Every day</h2><div id="tmDaily"></div></section>', '<section class="card" hidden><h2>Every day</h2><div id="tmDaily"></div></section>', "daily card");
  h = replaceOnce(h, '<h2>Every week</h2><div id="tmWeekly">', '<h2>The team</h2><div id="tmWeekly">', "weekly card");
  // Previews: the base page shows pictures inline only from the Prompt Mind blog; here, from the brand's own site.
  h = replaceOnce(h, "if(!/^https:\\/\\/blog\\.tejindersingh\\.in\\//.test(x.url))", "if(!/^https:\\/\\/(www\\.)?falkanmedia\\.com\\//.test(x.url))", "preview host");
  const hide = TABS.filter((t) => !tabs.includes(t)).map((t) => `nav [data-tab="${t}"]`).join(",");
  const style = `<style>${hide ? `${hide}{display:none!important}` : ""}#install,#installHint{display:none!important}</style>`;
  h = replaceOnce(h, "</head>", `${style}\n${bridge(b.slug, tabs, door)}\n</head>`, "head");
  return h;
}

/** Only images and videos from these sites are fetched for the screen's previews. */
export const MEDIA_HOSTS = new Set(["falkanmedia.com", "www.falkanmedia.com"]);
export const MEDIA_MAX_BYTES = 15 * 1024 * 1024;

export function mediaUrlOk(u: unknown): URL | null {
  try {
    const x = new URL(String(u));
    return x.protocol === "https:" && MEDIA_HOSTS.has(x.hostname) ? x : null;
  } catch {
    return null;
  }
}
