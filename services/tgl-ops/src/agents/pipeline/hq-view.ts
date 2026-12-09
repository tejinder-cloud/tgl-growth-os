// services/tgl-ops/src/agents/pipeline/hq-view.ts
// /pipeline/hq: The Growth Lab HQ (9 Dec 2026). One page that links to every dashboard, app and build board the
// Architect runs, grouped by business. Links only: no live numbers, so nothing here can be wrong about a status.
// First step of the "one dashboard" plan (whiteboard, 8 Dec 2026); logins, workspaces and module switches come later.
import { esc, renderShell } from "./shell.js";

export interface HqLink {
  name: string;
  /** What it is for, one short line. */
  what: string;
  href: string;
  /** Where it opens, when that is not obvious from the name. */
  note?: string;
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
      { name: "Build", what: "Build tracker: plan, tasks, risks, decisions", href: "/pipeline/build" },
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
      { name: "Falkan build dashboard", what: "What is being built for Falkan, and prospects", href: "https://falkanmedia.com/builddashboard/" },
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
    ],
  },
  {
    id: "social",
    title: "TrueSocial and The Prompt Mind",
    lead: "Your own organic marketing: posts, blog and newsletter.",
    links: [
      { name: "TrueSocial", what: "Organic social dashboard; also installed as a Mac app", href: "https://claude.ai/artifact/VRkT1H1fSdG24P6pmJaLX3", note: "Opens in Claude" },
      { name: "Prompt Mind Build Room", what: "What is being built for The Prompt Mind", href: "https://claude.ai/artifact/AFac4MkkT1CdyVU7AYJzqq", note: "Opens in Claude" },
      { name: "The Prompt Mind blog", what: "blog.tejindersingh.in", href: "https://blog.tejindersingh.in" },
      { name: "Blog admin", what: "WordPress for the blog", href: "https://blog.tejindersingh.in/wp-admin/" },
    ],
  },
  {
    id: "products",
    title: "Other products",
    lead: "Products with their own sites.",
    links: [
      { name: "My LabOS", what: "getmylabos.com", href: "https://www.getmylabos.com" },
      { name: "BrandIn30", what: "brandin30.in", href: "https://brandin30.in" },
      { name: "TrueLead (SaaS)", what: "gettruelead.com, parked", href: "https://www.gettruelead.com" },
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
.dock{color:var(--mute);font-size:.85rem;margin-top:4px}`;

function isExternal(href: string): boolean {
  return /^https?:\/\//.test(href);
}

function linkItem(l: HqLink): string {
  const ext = isExternal(l.href);
  const where = l.note || (ext ? "" : "Here");
  return `<li><a href="${esc(l.href)}"${ext ? ' target="_blank" rel="noopener"' : ""}><b>${esc(l.name)}</b>${where ? `<span class="where">${esc(where)}</span>` : ""}<span class="sub">${esc(l.what)}</span></a></li>`;
}

export function renderHqMain(groups: HqGroup[] = HQ_GROUPS): string {
  const panels = groups
    .map((g) => `<section class="panel" id="${esc(g.id)}" aria-labelledby="${esc(g.id)}-h"><h2 id="${esc(g.id)}-h">${esc(g.title)}</h2><p class="lead">${esc(g.lead)}</p><ul class="links">${g.links.map(linkItem).join("")}</ul></section>`)
    .join("");
  return `<div class="groups">${panels}</div>
<p class="dock">To keep HQ on your Mac's Dock: open this page in Safari, then choose File, Add to Dock.</p>`;
}

export function renderHqPage(email: string, groups: HqGroup[] = HQ_GROUPS): string {
  return renderShell({
    title: "HQ",
    tab: "hq",
    email,
    heading: `The Growth Lab <span class="acc">HQ</span>`,
    subline: "Every dashboard, app and build board in one place.",
    main: renderHqMain(groups),
    css: HQ_CSS,
  });
}
