// services/tgl-ops/src/agents/pipeline/hq-view.ts
// /pipeline/hq: The Growth Lab HQ (9 Dec 2026). One page that links to every dashboard, app and build board the
// Architect runs, grouped by business. Links only: no live numbers, so nothing here can be wrong about a status.
// First step of the "one dashboard" plan (whiteboard, 8 Dec 2026); logins, workspaces and module switches come later.
import { esc, renderShell } from "./shell.js";
import { scheduleLabel, type BuildKey, type BuildStatus } from "./hq-builds.js";

export interface HqLink {
  name: string;
  /** What it is for, one short line. */
  what: string;
  href: string;
  /** Where it opens, when that is not obvious from the name. */
  note?: string;
  /** A build board: HQ shows its progress and schedule beside the link. */
  build?: BuildKey;
}

export interface HqGroup {
  id: string;
  title: string;
  lead: string;
  links: HqLink[];
}

const ADS_ACCOUNT = "275758873556537";
const SUPABASE_PROJECT = "rmrauejublipukulnjou";

export const HQ_GROUPS: HqGroup[] = [
  {
    id: "growth-lab",
    title: "The Growth Lab",
    lead: "The company: outreach, pipeline and the build tracker.",
    links: [
      { name: "Overview", what: "Today: what needs you, problems, activity and money", href: "/pipeline/live" },
      { name: "Outreach", what: "Emails sent, next in line, waiting and paused", href: "/pipeline/outreach" },
      { name: "Pipeline", what: "Every deal, stage by stage", href: "/pipeline" },
      { name: "Build: WhatsApp outreach", what: "Build tracker: plan, tasks, risks, decisions", href: "/pipeline/build", build: "tgl" },
      { name: "WhatsApp console", what: "Templates and template messages", href: "/pipeline/whatsapp/console" },
      { name: "Website", what: "thegrowthlab.co.in", href: "https://thegrowthlab.co.in" },
      { name: "Website admin", what: "WordPress for thegrowthlab.co.in", href: "https://thegrowthlab.co.in/wp-admin/" },
      { name: "Public agent board", what: "The live board visitors see", href: "https://project.thegrowthlab.co.in" },
    ],
  },
  {
    id: "falkan",
    title: "Falkan Media",
    lead: "Done-for-you lead generation: leads, calls and the ads behind them.",
    links: [
      { name: "TrueLead dashboard", what: "Leads, calls, WhatsApp chats and remarks", href: "https://falkanmedia.com/truelead/" },
      { name: "Falkan build dashboard", what: "What is being built for Falkan, and prospects", href: "https://falkanmedia.com/builddashboard/", build: "falkan" },
      { name: "Website", what: "falkanmedia.com", href: "https://falkanmedia.com" },
      { name: "Roadmap form", what: "The free 90-day growth roadmap page", href: "https://falkanmedia.com/roadmap/" },
      { name: "Ads Manager", what: "Falkan's Meta campaigns", href: `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${ADS_ACCOUNT}` },
    ],
  },
  {
    id: "truevisible",
    title: "TrueVisible and AEO",
    lead: "What ChatGPT, Gemini and Perplexity say about a business.",
    links: [
      { name: "TrueVisible app", what: "The AI visibility dashboard (Google sign-in)", href: "https://truevisible-app-production.up.railway.app" },
      { name: "Build: TrueVisible", what: "Milestones, on the Build tab", href: "/pipeline/build", build: "truevisible" },
    ],
  },
  {
    id: "social",
    title: "TrueSocial and The Prompt Mind",
    lead: "Your own organic marketing: posts, blog and newsletter.",
    links: [
      { name: "TrueSocial", what: "Organic social dashboard; also installed as a Mac app", href: "https://claude.ai/artifact/VRkT1H1fSdG24P6pmJaLX3", note: "Opens in Claude" },
      { name: "Prompt Mind Build Room", what: "What is being built for The Prompt Mind. Its progress lives inside Claude, so it shows on the board only", href: "https://claude.ai/artifact/AFac4MkkT1CdyVU7AYJzqq", note: "Opens in Claude" },
      { name: "The Prompt Mind blog", what: "blog.tejindersingh.in", href: "https://blog.tejindersingh.in" },
      { name: "Blog admin", what: "WordPress for the blog", href: "https://blog.tejindersingh.in/wp-admin/" },
    ],
  },
  {
    id: "mylabos",
    title: "My LabOS",
    lead: "Software for dental labs: the app, subscriptions and its two builds.",
    links: [
      { name: "My LabOS app", what: "The lab dashboard: orders, riders, invoices", href: "https://www.getmylabos.com/dashboard" },
      { name: "Subscriptions admin", what: "Every lab that signed up, trials and payments", href: "https://www.getmylabos.com/admin" },
      { name: "Agents live", what: "The outreach agent team at work", href: "https://www.getmylabos.com/ops/live" },
      { name: "Build: outreach agents", what: "From finding labs to booked demos", href: "https://www.getmylabos.com/ops", build: "mylabos_outreach" },
      { name: "Build: onboarding", what: "From free trial to paying lab", href: "https://www.getmylabos.com/ops?project=onboarding", build: "mylabos_onboarding" },
      { name: "Website", what: "getmylabos.com", href: "https://www.getmylabos.com" },
    ],
  },
  {
    id: "brandin30",
    title: "BrandIn30",
    lead: "Brand identity for small businesses in 30 minutes.",
    links: [
      { name: "Build dashboard and waitlist", what: "The build plan, tasks and who joined the waitlist", href: "https://brandin30.in/ops", build: "brandin30" },
      { name: "Website", what: "brandin30.in", href: "https://brandin30.in" },
    ],
  },
  {
    id: "products",
    title: "Parked",
    lead: "Not being built right now.",
    links: [
      { name: "TrueLead (SaaS)", what: "gettruelead.com", href: "https://www.gettruelead.com" },
    ],
  },
  {
    id: "plans",
    title: "Plans and boards",
    lead: "Where the big plans live.",
    links: [
      { name: "One dashboard plan", what: "Whiteboard: one HQ, the right view for each person", href: "https://claude.ai/artifact/PdXDjdvWmKuf33CdQQUkbQ", note: "Opens in Claude" },
      { name: "Falkan agent roster", what: "Whiteboard: Falkan's AI agents", href: "https://claude.ai/artifact/G3mkJFfrqvHtaSmRPRJhN3", note: "Opens in Claude" },
    ],
  },
  {
    id: "behind",
    title: "Behind the scenes",
    lead: "The services everything runs on.",
    links: [
      { name: "Slack", what: "Alerts and approvals", href: "https://itsthegrowthlab.slack.com" },
      { name: "Supabase", what: "Falkan and TrueLead database", href: `https://supabase.com/dashboard/project/${SUPABASE_PROJECT}` },
      { name: "Railway", what: "Growth OS, TrueVisible, Prompt Mind and My LabOS servers", href: "https://railway.com/dashboard" },
      { name: "Vercel", what: "falkanmedia.com, My LabOS and BrandIn30 sites", href: "https://vercel.com/dashboard" },
      { name: "Meta Business Suite", what: "Pages, Instagram, WhatsApp and lead forms", href: "https://business.facebook.com" },
    ],
  },
];

const HQ_CSS = `.groups{columns:3 320px;column-gap:16px}
.groups .panel{break-inside:avoid;margin-bottom:16px;display:block}
.links{list-style:none;margin:0;padding:0}
.links li{border-bottom:1px solid var(--paper-2)}.links li:last-child{border-bottom:0}
.links a{display:grid;grid-template-columns:1fr auto;gap:2px 10px;padding:9px 0;text-decoration:none}
.links a:hover b{text-decoration:underline}
.links b{font-weight:600}
.links .sub{grid-column:1}
.links .where{grid-row:1;grid-column:2;font-size:.72rem;color:var(--mute);white-space:nowrap;align-self:center}
.dock{color:var(--mute);font-size:.85rem;margin-top:4px}
.bs{grid-column:1 / -1;display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;margin-top:6px}
.bs .pc{font-weight:700;font-size:1.05rem;min-width:3.2ch}
.bs .bar{flex:1 1 90px;height:6px;border-radius:99px;background:var(--paper-2);overflow:hidden;min-width:60px}
.bs .bar i{display:block;height:100%;background:var(--sage)}
.bs .sub{flex-basis:100%;margin:0}
.rule{color:var(--mute);font-size:.82rem;margin:0 0 14px;max-width:80ch}`;

function isExternal(href: string): boolean {
  return /^https?:\/\//.test(href);
}

export type BuildMap = Partial<Record<BuildKey, BuildStatus>>;

function buildLine(s: BuildStatus | undefined): string {
  if (!s) return "";
  const { label, tone } = scheduleLabel(s);
  if (s.error || s.percent === null) {
    return `<span class="bs"><span class="pill">${esc(label)}</span></span>`;
  }
  const days = s.totalDays !== undefined && s.daysDone !== undefined
    ? `${s.daysDone} of ${s.totalDays} build days done${s.planned !== null && s.planned !== undefined && label !== "Finished" ? `, ${s.planned} planned by today` : ""}`
    : "";
  const detail = [s.basis && !/build days/.test(s.basis) ? `${s.basis} done` : "", days, s.note || ""].filter(Boolean).join(". ");
  return `<span class="bs"><span class="pc">${s.percent}%</span><span class="bar" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, s.percent))}%"></i></span><span class="pill${tone ? ` ${tone}` : ""}">${esc(label)}</span>${detail ? `<span class="sub">${esc(detail)}</span>` : ""}</span>`;
}

function linkItem(l: HqLink, builds: BuildMap): string {
  const ext = isExternal(l.href);
  const where = l.note || (ext ? "" : "Here");
  return `<li><a href="${esc(l.href)}"${ext ? ' target="_blank" rel="noopener"' : ""}><b>${esc(l.name)}</b>${where ? `<span class="where">${esc(where)}</span>` : ""}<span class="sub">${esc(l.what)}</span>${l.build ? buildLine(builds[l.build]) : ""}</a></li>`;
}

export function renderHqMain(groups: HqGroup[] = HQ_GROUPS, builds: BuildMap = {}): string {
  const panels = groups
    .map((g) => `<section class="panel" id="${esc(g.id)}" aria-labelledby="${esc(g.id)}-h"><h2 id="${esc(g.id)}-h">${esc(g.title)}</h2><p class="lead">${esc(g.lead)}</p><ul class="links">${g.links.map((l) => linkItem(l, builds)).join("")}</ul></section>`)
    .join("");
  return `<p class="rule">Each build shows the same percentage as its own board. On time, behind or ahead compares build days finished with the build days the plan put before today.</p>
<div class="groups">${panels}</div>
<p class="dock">To keep HQ on your Mac's Dock: open this page in Safari, then choose File, Add to Dock.</p>`;
}

export function renderHqPage(email: string, builds: BuildMap = {}, groups: HqGroup[] = HQ_GROUPS): string {
  return renderShell({
    title: "HQ",
    tab: "hq",
    email,
    heading: `The Growth Lab <span class="acc">HQ</span>`,
    subline: "Every dashboard, app and build board in one place.",
    main: renderHqMain(groups, builds),
    css: HQ_CSS,
  });
}
