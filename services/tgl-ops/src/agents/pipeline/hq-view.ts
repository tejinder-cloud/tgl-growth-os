// services/tgl-ops/src/agents/pipeline/hq-view.ts
// /pipeline/hq: The Growth Lab HQ (9 Dec 2026). The Architect's front door: every build with its progress against
// plan, then every business with its dashboards, then the services underneath.
// Design (9 Dec 2026, second pass): one memorable element, the build rail, where a plan mark shows where the build
// should be today and the fill shows where it is. Everything else stays quiet: brand cream and ink, Fraunces only
// for numbers and the greeting, DM Sans for the rest.
import { esc, renderShell } from "./shell.js";
import { scheduleLabel, type BuildKey, type BuildStatus } from "./hq-builds.js";
import { BRANDS_CSS, renderBrands, type BrandsResult } from "./hq-brands.js";

export interface HqLink {
  name: string;
  /** What it is for, one short line. */
  what: string;
  href: string;
  /** Where it opens, when the address alone would not say (e.g. "In Claude"). */
  where?: string;
}

export interface HqGroup {
  id: string;
  title: string;
  /** Two or three letters for the card's mark. */
  mark: string;
  lead: string;
  links: HqLink[];
}

export interface HqBuild {
  name: string;
  business: string;
  href: string;
  /** Where progress is read from; absent when HQ cannot read it. */
  key?: BuildKey;
  /** Shown in place of a rail when there is no key. */
  why?: string;
}

const ADS_ACCOUNT = "275758873556537";
const SUPABASE_PROJECT = "rmrauejublipukulnjou";
const LABOS = "https://www.getmylabos.com";

export const HQ_BUILDS: HqBuild[] = [
  { name: "WhatsApp outreach", business: "The Growth Lab", href: "/pipeline/build", key: "tgl" },
  { name: "TrueVisible", business: "The Growth Lab", href: "/pipeline/truevisible", key: "truevisible" },
  { name: "Lead generation agency", business: "Falkan Media", href: "https://falkanmedia.com/builddashboard/", key: "falkan" },
  { name: "Outreach agents", business: "My LabOS", href: `${LABOS}/ops`, key: "mylabos_outreach" },
  { name: "Onboarding", business: "My LabOS", href: `${LABOS}/ops?project=onboarding`, key: "mylabos_onboarding" },
  { name: "Launch", business: "BrandIn30", href: "https://brandin30.in/ops", key: "brandin30" },
  { name: "Prompt Mind Build Room", business: "TrueSocial and The Prompt Mind", href: "https://claude.ai/artifact/AFac4MkkT1CdyVU7AYJzqq", why: "Its progress lives inside Claude, so it shows on the board itself" },
];

export const HQ_GROUPS: HqGroup[] = [
  {
    id: "growth-lab",
    title: "The Growth Lab",
    mark: "GL",
    lead: "The company: outreach, pipeline and the build tracker.",
    links: [
      { name: "Overview", what: "What needs you, problems, activity and money", href: "/pipeline/live" },
      { name: "Outreach", what: "Emails sent, next in line, waiting and paused", href: "/pipeline/outreach" },
      { name: "Pipeline", what: "Every deal, stage by stage", href: "/pipeline" },
      { name: "Build tracker", what: "Plan, tasks, risks and decisions", href: "/pipeline/build" },
      { name: "WhatsApp console", what: "Templates and template messages", href: "/pipeline/whatsapp/console" },
      { name: "Website", what: "The public site", href: "https://thegrowthlab.co.in" },
      { name: "Website admin", what: "WordPress", href: "https://thegrowthlab.co.in/wp-admin/" },
      { name: "Public agent board", what: "The live board visitors see", href: "https://project.thegrowthlab.co.in" },
    ],
  },
  {
    id: "falkan",
    title: "Falkan Media",
    mark: "FM",
    lead: "Done-for-you lead generation: leads, calls and the ads behind them.",
    links: [
      { name: "TrueLead dashboard", what: "Leads, calls, WhatsApp chats and remarks", href: "https://falkanmedia.com/truelead/" },
      { name: "Build dashboard", what: "The 30-day build, and prospects", href: "https://falkanmedia.com/builddashboard/" },
      { name: "Cold email", what: "Connect the sending inbox, preview the emails", href: "/pipeline/falkan-outreach" },
      { name: "Website", what: "The public site", href: "https://falkanmedia.com" },
      { name: "Roadmap form", what: "The free 90-day growth roadmap", href: "https://falkanmedia.com/roadmap/" },
      { name: "Ads Manager", what: "Falkan's Meta campaigns", where: "Meta", href: `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${ADS_ACCOUNT}` },
    ],
  },
  {
    id: "truevisible",
    title: "TrueVisible",
    mark: "TV",
    lead: "What ChatGPT, Gemini and Perplexity say about a business.",
    links: [
      { name: "TrueVisible app", what: "The AI visibility dashboard, Google sign-in", href: "https://truevisible-app-production.up.railway.app", where: "TrueVisible app" },
      { name: "Build room", what: "Every build day, agents, risks and costs", href: "/pipeline/truevisible" },
    ],
  },
  {
    id: "social",
    title: "TrueSocial and The Prompt Mind",
    mark: "TS",
    lead: "Your own organic marketing: posts, blog and newsletter.",
    links: [
      { name: "TrueSocial", what: "Organic social dashboard, also a Mac app", href: "https://claude.ai/artifact/VRkT1H1fSdG24P6pmJaLX3", where: "In Claude" },
      { name: "Prompt Mind Build Room", what: "What is being built for The Prompt Mind", href: "https://claude.ai/artifact/AFac4MkkT1CdyVU7AYJzqq", where: "In Claude" },
      { name: "The Prompt Mind blog", what: "The public blog", href: "https://blog.tejindersingh.in" },
      { name: "Blog admin", what: "WordPress", href: "https://blog.tejindersingh.in/wp-admin/" },
    ],
  },
  {
    id: "mylabos",
    title: "My LabOS",
    mark: "ML",
    lead: "Software for dental labs: the app, subscriptions and the agents.",
    links: [
      { name: "My LabOS app", what: "Orders, riders, invoices", href: `${LABOS}/dashboard` },
      { name: "Subscriptions", what: "Every lab that signed up, trials and payments", href: `${LABOS}/admin` },
      { name: "Agents live", what: "The outreach agent team at work", href: `${LABOS}/ops/live` },
      { name: "Build dashboard", what: "Outreach agents and onboarding", href: `${LABOS}/ops` },
      { name: "Website", what: "The public site", href: LABOS },
    ],
  },
  {
    id: "brandin30",
    title: "BrandIn30",
    mark: "B30",
    lead: "Brand identity for small businesses in 30 minutes.",
    links: [
      { name: "Build dashboard", what: "The launch plan, tasks and the waitlist", href: "https://brandin30.in/ops" },
      { name: "Website", what: "The public site", href: "https://brandin30.in" },
    ],
  },
];

/** Smaller groups in the bottom row: plain chips. */
export const HQ_MORE: HqGroup[] = [
  {
    id: "plans",
    title: "Plans and boards",
    mark: "",
    lead: "",
    links: [
      { name: "One dashboard plan", what: "Whiteboard", href: "https://claude.ai/artifact/PdXDjdvWmKuf33CdQQUkbQ", where: "In Claude" },
      { name: "Falkan agent roster", what: "Whiteboard", href: "https://claude.ai/artifact/G3mkJFfrqvHtaSmRPRJhN3", where: "In Claude" },
    ],
  },
  {
    id: "behind",
    title: "Behind the scenes",
    mark: "",
    lead: "",
    links: [
      { name: "Slack", what: "Alerts and approvals", href: "https://itsthegrowthlab.slack.com" },
      { name: "Supabase", what: "Falkan and TrueVisible database", href: `https://supabase.com/dashboard/project/${SUPABASE_PROJECT}` },
      { name: "Railway", what: "Growth OS, TrueVisible, Prompt Mind and My LabOS servers", href: "https://railway.com/dashboard" },
      { name: "Vercel", what: "falkanmedia.com, My LabOS and BrandIn30", href: "https://vercel.com/dashboard" },
      { name: "Meta Business Suite", what: "Pages, Instagram, WhatsApp and lead forms", href: "https://business.facebook.com" },
    ],
  },
  {
    id: "parked",
    title: "Parked",
    mark: "",
    lead: "",
    links: [{ name: "TrueLead (SaaS)", what: "gettruelead.com, not being built now", href: "https://www.gettruelead.com" }],
  },
];

export type BuildMap = Partial<Record<BuildKey, BuildStatus>>;

const HQ_CSS = `
.hq-sec{margin:0 0 38px}.hq-sec:first-child{margin-top:14px}
.hq-sec>header{display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:0 0 12px}
.hq-sec>header h2{font-size:1.15rem}
.tally{display:flex;gap:6px;flex-wrap:wrap;margin:0;padding:0;list-style:none}
.tally li{font-size:.8rem;font-weight:600;border-radius:999px;padding:3px 11px;background:var(--white);border:1.5px solid var(--grey);color:var(--ink-2)}
.tally li.good{border-color:#CFE0C5;background:#EEF5E9;color:var(--sage-dk)}.tally li.warn{border-color:#EFDDAE;background:#FBF3DE;color:#7A5A12}.tally li.bad{border-color:#EBC3B5;background:#FBEAE3;color:var(--terra-text)}

.builds{background:var(--white);border:2px solid var(--ink);border-radius:18px;box-shadow:4px 4px 0 var(--ink);overflow:hidden}
.build{display:grid;grid-template-columns:minmax(180px,1.1fr) minmax(220px,2.4fr) 92px 190px;gap:8px 26px;align-items:center;padding:18px 26px;text-decoration:none;border-top:1px solid var(--paper-2)}
.build:first-child{border-top:0}
a.build:hover{background:#FBF7F0}
a.build:hover .bn{text-decoration:underline;text-decoration-color:var(--terra);text-underline-offset:3px}
.bn{font-weight:600;font-size:1rem;display:block}
.bb{font-size:.8rem;color:var(--mute);display:block;margin-top:1px}
.rail{position:relative;display:block;height:12px;border-radius:99px;background:var(--paper-2);margin-top:14px}
.rail .fill{position:absolute;left:0;top:0;bottom:0;border-radius:99px;background:var(--sage)}
.rail .fill.warn{background:var(--mustard)}.rail .fill.bad{background:var(--terra)}.rail .fill.none{background:var(--grey)}
.rail .plan{position:absolute;top:-7px;bottom:-7px;width:2px;background:var(--ink);border-radius:2px;transform:translateX(-1px)}
.rail .plan span{position:absolute;bottom:100%;left:50%;transform:translateX(-50%);font-size:.66rem;font-weight:600;color:var(--ink-2);white-space:nowrap;padding-bottom:2px}
.rail-note{display:block;font-size:.78rem;color:var(--mute);margin-top:9px}
.pc{font-family:var(--serif);font-style:italic;font-weight:500;font-size:2.3rem;line-height:1;letter-spacing:-.03em;text-align:right;font-variant-numeric:tabular-nums lining-nums}
.pc small{font-size:.5em;font-style:normal;font-family:var(--sans);font-weight:600;color:var(--mute);margin-left:1px}
.state{justify-self:start}
.state .pill{font-size:.78rem;padding:4px 12px}
.build.quiet .pc{color:var(--grey)}

.biz{display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:18px}
.card{background:var(--white);border:2px solid var(--ink);border-radius:18px;padding:20px 22px 10px;display:flex;flex-direction:column}
.card>header{display:flex;gap:14px;align-items:flex-start;margin-bottom:12px}
.mk{flex:none;width:44px;height:44px;border-radius:12px;background:var(--ink);color:var(--paper);display:grid;place-items:center;font-family:var(--serif);font-style:italic;font-weight:600;font-size:1.05rem;letter-spacing:-.02em}
.card h3{font-size:1.05rem;line-height:1.2}
.card header p{font-size:.84rem;color:var(--mute);margin-top:3px}
.lk{list-style:none;margin:0;padding:0}
.lk li{border-top:1px solid var(--paper-2)}
.lk a{display:grid;grid-template-columns:1fr auto;gap:1px 12px;padding:10px 0;text-decoration:none}
.lk b{font-weight:600;font-size:.93rem}
.lk .w{font-size:.82rem;color:var(--mute);grid-column:1}
.lk .to{grid-row:1;grid-column:2;font-size:.72rem;color:var(--mute);display:flex;align-items:center;gap:4px;white-space:nowrap}
.lk .to svg{width:11px;height:11px}
.lk a:hover b{text-decoration:underline;text-decoration-color:var(--terra);text-underline-offset:3px}

.more{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}
.more section{border-top:2px solid var(--ink);padding-top:12px}
.more h3{font-size:.95rem;margin-bottom:10px}
.chips{display:flex;flex-wrap:wrap;gap:8px;list-style:none;margin:0;padding:0}
.chips a{display:inline-block;text-decoration:none;font-size:.84rem;font-weight:600;background:var(--white);border:1.5px solid var(--grey);border-radius:10px;padding:6px 11px}
.chips a:hover{border-color:var(--ink)}
.dock{display:flex;gap:8px;align-items:center;flex-wrap:wrap;color:var(--mute);font-size:.85rem;margin-top:30px;padding-top:16px;border-top:1px solid var(--grey)}
.dock kbd{font:600 .78rem var(--sans);background:var(--white);border:1.5px solid var(--grey);border-bottom-width:3px;border-radius:7px;padding:1px 7px;color:var(--ink)}

@media (max-width:900px){
  .build{grid-template-columns:1fr auto;padding:16px 18px}
  .build>.who{grid-column:1 / -1}
  .build>.track{grid-column:1 / -1;order:2}
  .build>.pc{order:3;text-align:left;font-size:1.9rem}
  .build>.state{order:4;justify-self:end}
  .more{grid-template-columns:1fr}
}
@media (prefers-reduced-motion:no-preference){
  .rail .fill{animation:grow .9s cubic-bezier(.2,.7,.2,1) both}
  @keyframes grow{from{width:0}}
}`;

const EXT = `<svg viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4.5 2.5h5v5M9.5 2.5 3 9"/></svg>`;

function isExternal(href: string): boolean {
  return /^https?:\/\//.test(href);
}

function linkAttrs(href: string): string {
  return isExternal(href) ? ` target="_blank" rel="noopener"` : "";
}

/** "In HQ", "In Claude" or the site's own address. */
function destination(l: HqLink): string {
  if (l.where) return l.where;
  if (!isExternal(l.href)) return "In HQ";
  return new URL(l.href).hostname.replace(/^www\./, "");
}

function buildRow(b: HqBuild, builds: BuildMap): string {
  const who = `<span class="who"><span class="bn">${esc(b.name)}</span><span class="bb">${esc(b.business)}</span></span>`;
  const s = b.key ? builds[b.key] : undefined;
  if (!b.key || !s || s.error || s.percent === null) {
    const why = !b.key ? b.why || "" : "HQ could not read this board just now. Open the board to see it.";
    const label = !b.key ? "On its board" : "Could not be read";
    return `<a class="build quiet" href="${esc(b.href)}"${linkAttrs(b.href)}>${who}<span class="track"><span class="rail"><span class="fill none" style="width:0%"></span></span><span class="rail-note">${esc(why)}</span></span><span class="pc" aria-label="No figure">--</span><span class="state"><span class="pill">${esc(label)}</span></span></a>`;
  }
  const { label, tone } = scheduleLabel(s);
  const fillTone = tone === "bad" ? " bad" : tone === "warn" ? " warn" : label === "No dates in the plan" ? " none" : "";
  const width = Math.max(0, Math.min(100, s.percent));
  let plan = "";
  let note = s.basis && !/build days/.test(s.basis) ? `${s.basis} done` : "";
  if (s.totalDays && s.daysDone !== undefined) {
    const days = `${s.daysDone} of ${s.totalDays} build days done`;
    note = note ? `${note}, ${days}` : days;
    if (s.planned !== null && s.planned !== undefined && label !== "Finished") {
      const at = Math.max(0, Math.min(100, (s.planned / s.totalDays) * 100));
      plan = `<span class="plan" style="left:${at.toFixed(1)}%"><span>Plan</span></span>`;
      note += `. The plan had ${s.planned} done by today`;
    }
  }
  if (s.note) note += `. ${s.note}`;
  return `<a class="build" href="${esc(b.href)}"${linkAttrs(b.href)}>${who}<span class="track"><span class="rail" role="img" aria-label="${esc(`${s.percent}% done. ${label}`)}"><span class="fill${fillTone}" style="width:${width}%"></span>${plan}</span><span class="rail-note">${esc(note)}</span></span><span class="pc">${s.percent}<small>%</small></span><span class="state"><span class="pill${tone ? ` ${tone}` : ""}">${esc(label)}</span></span></a>`;
}

function tally(builds: BuildMap, list: HqBuild[]): string {
  const n = { ahead: 0, ontime: 0, behind: 0, done: 0 };
  for (const b of list) {
    const s = b.key ? builds[b.key] : undefined;
    if (!s || s.error || s.percent === null) continue;
    const l = scheduleLabel(s).label;
    if (l.startsWith("Ahead")) n.ahead++;
    else if (l === "On time") n.ontime++;
    else if (l.startsWith("Behind")) n.behind++;
    else if (l === "Finished") n.done++;
  }
  const items = [
    n.ahead ? `<li class="good">${n.ahead} ahead</li>` : "",
    n.ontime ? `<li class="good">${n.ontime} on time</li>` : "",
    n.behind ? `<li class="${n.behind > 1 ? "bad" : "warn"}">${n.behind} behind</li>` : "",
    n.done ? `<li>${n.done} finished</li>` : "",
  ].join("");
  return items ? `<ul class="tally" aria-label="Schedule">${items}</ul>` : "";
}

function card(g: HqGroup): string {
  const links = g.links
    .map((l) => `<li><a href="${esc(l.href)}"${linkAttrs(l.href)}><b>${esc(l.name)}</b><span class="to">${esc(destination(l))}${isExternal(l.href) ? EXT : ""}</span><span class="w">${esc(l.what)}</span></a></li>`)
    .join("");
  return `<section class="card" id="${esc(g.id)}" aria-labelledby="${esc(g.id)}-h"><header><span class="mk" aria-hidden="true">${esc(g.mark)}</span><div><h3 id="${esc(g.id)}-h">${esc(g.title)}</h3><p>${esc(g.lead)}</p></div></header><ul class="lk">${links}</ul></section>`;
}

function chips(g: HqGroup): string {
  return `<section aria-labelledby="${esc(g.id)}-h"><h3 id="${esc(g.id)}-h">${esc(g.title)}</h3><ul class="chips">${g.links.map((l) => `<li><a href="${esc(l.href)}"${linkAttrs(l.href)} title="${esc(l.what)}">${esc(l.name)}</a></li>`).join("")}</ul></section>`;
}

export function renderHqMain(builds: BuildMap = {}, groups: HqGroup[] = HQ_GROUPS, list: HqBuild[] = HQ_BUILDS, more: HqGroup[] = HQ_MORE, brands?: BrandsResult): string {
  return `<section class="hq-sec" aria-labelledby="b-h"><header><h2 id="b-h">Builds</h2>${tally(builds, list)}</header>
<div class="builds">${list.map((b) => buildRow(b, builds)).join("")}</div></section>
${renderBrands(brands)}
<section class="hq-sec" aria-labelledby="z-h"><header><h2 id="z-h">Businesses</h2></header><div class="biz">${groups.map(card).join("")}</div></section>
<div class="more">${more.map(chips).join("")}</div>
<p class="dock">Keep HQ on your Dock: open it in Safari, then <kbd>File</kbd> <kbd>Add to Dock</kbd>.</p>`;
}

/** "Good morning" until noon IST, "Good afternoon" until 5 pm, then "Good evening". */
export function greeting(now: Date): string {
  const h = new Date(now.getTime() + 330 * 60_000).getUTCHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function longDate(now: Date): string {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" }).format(now).replace(",", "");
}

export function renderHqPage(email: string, builds: BuildMap = {}, now = new Date(), brands?: BrandsResult): string {
  return renderShell({
    title: "HQ",
    tab: "hq",
    email,
    heading: `${esc(greeting(now))}. <span class="acc">Here is everything.</span>`,
    subline: `${longDate(now)}. Each build shows the same percentage as its own board; the plan mark shows where it should be today.`,
    main: renderHqMain(builds, HQ_GROUPS, HQ_BUILDS, HQ_MORE, brands),
    css: HQ_CSS + BRANDS_CSS,
  });
}
