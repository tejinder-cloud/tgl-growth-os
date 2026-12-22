// services/tgl-ops/src/agents/pipeline/products.ts
// The universal build view (Architect, 30 Nov 2026): every area TGL is building on one page, so progress across
// all of them can be read at a glance. The outreach machine reads its own plan (build-plan.ts); TrueVisible and
// TrueLead are kept here by hand. Only facts with evidence: each done item carries the date it shipped and where
// that can be checked. Claude updates this file when one of these products changes.

import type { Owner, TaskStatus } from "./build-plan.js";

export type AreaStatus = "Building" | "Built, no customers yet" | "Live" | "Parked";

export interface Milestone {
  title: string;
  status: TaskStatus;
  owner: Owner;
  /** YYYY-MM-DD it shipped, for done items. */
  date?: string;
  /** Where it can be checked, or why it waits. */
  note?: string;
}

export interface ProductArea {
  key: string;
  name: string;
  what: string;
  status: AreaStatus;
  /** The one thing that moves this area next. */
  next: string;
  /** When the facts below were last checked against the code and the database. */
  checked: string;
  milestones: Milestone[];
  facts?: string[];
}

export const TRUEVISIBLE: ProductArea = {
  key: "truevisible",
  name: "TrueVisible",
  what: "The AI-visibility dashboard: weekly checks of how ChatGPT, Gemini and Perplexity name a business, with fixes and reports. Track ₹3,999 a month, Managed ₹13,999.",
  status: "Built, no customers yet",
  next: "Invite the first warm contacts to the 7-day trial: sign-up, consent, setup and the first audit were proven end to end on 3 Dec.",
  checked: "2026-12-22",
  milestones: [
    { title: "Day 16: Data model, tenants and security rules", status: "done", owner: "Claude", date: "2026-10-30", note: "truevisible-app, first build day" },
    { title: "Day 17: Citation tracker: daily AI checks on ChatGPT, Gemini and Perplexity, with every answer and source stored", status: "done", owner: "Claude", date: "2026-10-31", note: "tgl-growth-os #61" },
    { title: "Day 18: Sign-in and the setup wizard (brand, competitors, questions)", status: "done", owner: "Claude", date: "2026-10-30" },
    { title: "Day 19: Setup check: every new setup is reviewed before the first audit", status: "done", owner: "Claude", date: "2026-10-31", note: "tgl-growth-os #63" },
    { title: "Day 20: Dashboard overview from stored checks", status: "done", owner: "Claude", date: "2026-11-03" },
    { title: "Day 21: Prompts, Citations and Settings tabs", status: "done", owner: "Claude", date: "2026-11-04" },
    { title: "Day 22: Recommendations tab and Start Managed AEO", status: "done", owner: "Claude", date: "2026-11-04" },
    { title: "Day 23: Reports tab, the daily digest and the weekly email", status: "done", owner: "Claude", date: "2026-11-05", note: "tgl-growth-os #102" },
    { title: "Day 24: Monthly review PDF, Google Analytics connection and the Impact tab", status: "done", owner: "Claude", date: "2026-11-05" },
    { title: "Day 25: Alerts by WhatsApp and email", status: "todo", owner: "Claude", note: "Not built. Now Day 42 of the AI AEO team project" },
    { title: "Day 26: Three plans, the 7-day trial and upgrade by Razorpay", status: "done", owner: "Claude", date: "2026-11-07" },
    { title: "Day 27: Agency data model (seats, white-label settings, grace rules)", status: "done", owner: "Claude", date: "2026-11-07", note: "Data and rules only; agency screens are below" },
    { title: "Day 28: WordPress connection and the change pack download", status: "done", owner: "Claude", date: "2026-11-07", note: "tgl-growth-os #125" },
    { title: "Day 29: Fixes drafted and published to WordPress (pages, posts, SEO titles)", status: "done", owner: "Claude", date: "2026-11-08", note: "First used on The Growth Lab's own site" },
    { title: "Day 29b: The 90-day plan tab for Managed AEO", status: "done", owner: "Claude", date: "2026-11-10", note: "tgl-growth-os #150 to #153" },
    { title: "Day 30: Competitors tab: who AI names instead, including rivals nobody listed", status: "done", owner: "Claude", date: "2026-11-10", note: "tgl-growth-os #155" },
    { title: "Day 31: Trial and customer emails, and the Monday account-health list", status: "done", owner: "Claude", date: "2026-11-10", note: "tgl-growth-os #156" },
    { title: "Day 32: Legal pages (terms, DPDP privacy notice, refunds), consent and GST invoices", status: "done", owner: "Claude", date: "2026-11-10", note: "tgl-growth-os #159 and #161" },
    { title: "Day 33: Rehearsal: a stranger can sign up, get the first audit, upgrade and ask for Managed", status: "done", owner: "Claude", date: "2026-12-03", note: "Test account 10 Nov; consent-page loop and first audit for new trials fixed 3 Dec (#245)" },
    { title: "After Day 33: Sample screens and the guided tour for the website", status: "done", owner: "Claude", date: "2026-11-11", note: "Sample data, labelled as such" },
    { title: "First outside business on the 7-day trial", status: "todo", owner: "You", note: "From warm contacts, after the free audit" },
    { title: "First paying customer", status: "todo", owner: "You" },
    { title: "Show made-up claims (hallucinations) on screen", status: "todo", owner: "Claude", note: "No data collected yet; not claimed until it is" },
    { title: "Agency screens (white-label plan)", status: "todo", owner: "Claude", note: "Version 2, after direct customers" },
  ],
  facts: [
    "Checks run every day on The Growth Lab and Falkan Media: 350 AI answers in the 7 days to 30 Nov.",
    "184 recommendations and over 9,000 citations stored.",
    "No outside brand and no paying subscription yet. The app code was last changed on 22 Dec (two small fixes from November merged); two sign-up fixes went live on 3 Dec.",
    "Build days 1 to 15 belong to the outreach machine above. TrueVisible is Days 16 to 33.",
    "Gemini checks stopped after 11 Dec, when its prepaid credit ran out. ChatGPT and Perplexity still run daily.",
  ],
};

export const TRUEVISIBLE_TEAM: ProductArea = {
  key: "truevisible-team",
  name: "TrueVisible: your AI AEO team",
  what: "Makes Managed AEO a truly automated service: agents do the work on schedule, the customer sees what each agent did, and a person only sees flagged items and a spot-check sample. Build days continue from TrueVisible's Day 33.",
  status: "Building",
  next: "Day 34: the system watches itself, so a provider running out of credit or a check that stops is flagged the same day and keeps being flagged.",
  checked: "2026-12-22",
  milestones: [
    { title: "Day 34: Self-monitoring: stopped checks and empty provider credit are flagged daily until fixed", status: "todo", owner: "Claude", note: "Gemini ran out of credit on 12 Dec and its checks stopped for 10 days" },
    { title: "Day 35: Setups and 90-day plans go through on their own; only flagged ones and a spot-check sample reach a person", status: "todo", owner: "Claude", note: "The plan side is built but switched off (AEO_PLAN_REVIEW)" },
    { title: "Day 36: Each week's plan items are drafted and published to WordPress on schedule", status: "todo", owner: "Claude", note: "Today a person clicks for each item" },
    { title: "Day 37: An agent asks the customer for missing facts once, then fills them into the drafts", status: "todo", owner: "Claude", note: "Drafts with placeholders are still never published" },
    { title: "Day 38: Did the fix work: each published page is tracked to whether AI now cites it", status: "todo", owner: "Claude" },
    { title: "Day 39: The team on screen: named agents and a weekly feed of what each one did", status: "todo", owner: "Claude" },
    { title: "Day 40: Ask your team: questions answered from the customer's own stored data", status: "todo", owner: "Claude" },
    { title: "Day 41: Managed bought by self-serve checkout, with the agreement accepted online", status: "todo", owner: "Claude", note: "The agreement text needs Tejinder's approval first" },
    { title: "Day 42: Alerts by email and WhatsApp (visibility drop, competitor overtakes, report ready)", status: "todo", owner: "Claude", note: "Was Day 25 in the first plan; not built" },
    { title: "Day 43: Off-site agents: listing submissions and outreach messages prepared, a person does only the final step", status: "todo", owner: "Claude", note: "No paid links" },
    { title: "Day 44: Google Business Profile connection", status: "todo", owner: "Claude", note: "Needs Google's approval of the extra permission" },
    { title: "Day 45: Schema and llms.txt applied on WordPress; a path for sites that are not WordPress", status: "todo", owner: "Claude" },
    { title: "Day 46: Rehearsal: one test brand runs a full month with no clicks from us", status: "todo", owner: "Claude" },
  ],
  facts: [
    "Started as a project on 22 Dec 2026. Nothing in it is built yet; the agents it builds on are live.",
    "Stays with a person: refunds, data-deletion requests, pricing, the Managed Plus monthly call, and a spot check of what agents publish.",
  ],
};

export const TRUEVISIBLE_PRO: ProductArea = {
  key: "truevisible-pro",
  name: "TrueVisible Pro",
  what: "Full SEO on top of AI visibility: technical, on-page and off-page SEO, with Google rank tracking. A separate project; its build days follow the AI AEO team project, from Day 47. No price set yet.",
  status: "Building",
  next: "Day 47: write the Pro spec and measure what keyword, ranking and backlink data costs per customer per month.",
  checked: "2026-12-22",
  milestones: [
    { title: "Day 47: Pro spec, and the measured cost of SEO data per customer per month", status: "todo", owner: "Claude", note: "Data from DataForSEO is paid per lookup; approach borrowed from OpenSEO (MIT licence)" },
    { title: "Day 48: Technical SEO: weekly crawl of the whole site (broken links, missing titles, pages Google can't index)", status: "todo", owner: "Claude", note: "No data cost; extends the existing site-health check" },
    { title: "Day 49: Technical SEO: speed and mobile scores per page", status: "todo", owner: "Claude", note: "Google Lighthouse; no data cost" },
    { title: "Day 50: Technical SEO tab, with fixes published to WordPress", status: "todo", owner: "Claude", note: "Reuses the WordPress publishing built on Days 28 and 29" },
    { title: "Day 51: Google Search Console connection (clicks, impressions, queries)", status: "todo", owner: "Claude", note: "Needs Google's approval of the extra permission" },
    { title: "Day 52: On-page SEO: keyword research", status: "todo", owner: "Claude", note: "Paid data; waits for the Day 47 cost" },
    { title: "Day 53: Google rank tracking per keyword", status: "todo", owner: "Claude", note: "Paid data; waits for the Day 47 cost" },
    { title: "Day 54: On-page SEO: a target keyword per page, with title and content rewrites", status: "todo", owner: "Claude" },
    { title: "Day 55: Off-page SEO: backlink profile and the link gap against competitors", status: "todo", owner: "Claude", note: "Paid data; waits for the Day 47 cost" },
    { title: "Day 56: Off-page SEO: listings and outreach drafts", status: "todo", owner: "Claude", note: "No paid links" },
    { title: "Day 57: SEO in the weekly email and the monthly PDF", status: "todo", owner: "Claude" },
    { title: "Day 58: Pro plan: price and checkout", status: "todo", owner: "You", note: "Price is decided in the company project, after the Day 47 cost" },
    { title: "Day 59: Rehearsal with a test account", status: "todo", owner: "Claude" },
  ],
  facts: [
    "Started as a project on 22 Dec 2026. Nothing is built yet.",
    "No plan guarantees a Google ranking or a place in AI answers.",
  ],
};

export const TRUELEAD: ProductArea = {
  key: "truelead",
  name: "TrueLead (Falkan Media)",
  what: "The lead dashboard inside Falkan Media's lead-generation service: AI scoring of Meta leads, quality signals back to Meta, and a view where the client's callers log every lead. Moved from TGL to Falkan Media on 30 Nov.",
  status: "Parked",
  next: "Planned in the Falkan Media chat: delivered by hand for the first 2 or 3 Falkan clients, then the repeated work becomes the product.",
  checked: "2026-12-03",
  milestones: [
    { title: "Name and domain chosen (TrueLead, gettruelead.com)", status: "done", owner: "You", date: "2026-10-16" },
    { title: "Version 0 decided: lead accountability, callers work inside the dashboard", status: "done", owner: "You", date: "2026-10-25" },
    { title: "Moved to Falkan Media, as the dashboard in its ₹25,000 a month lead-generation service", status: "done", owner: "You", date: "2026-11-30" },
    { title: "Choose between the 16 Oct plan (scoring and Meta signal) and the 25 Oct plan (dashboard for callers)", status: "blocked", owner: "You", note: "To settle in the Falkan Media chat" },
    { title: "First Falkan Media lead-generation client", status: "todo", owner: "You", note: "Separate from TGL's 5-client target" },
    { title: "Build version 1 from what the first clients need", status: "blocked", owner: "Claude", note: "Waits for the choice above and the first client" },
  ],
  facts: ["The method already runs for Navkiran Nursing Classes as a client service; the product itself is not built."],
};

export const OTHER_AREAS: ProductArea[] = [TRUEVISIBLE, TRUEVISIBLE_TEAM, TRUEVISIBLE_PRO, TRUELEAD];

export function areaProgress(a: ProductArea): { done: number; total: number; percent: number } {
  const done = a.milestones.filter((m) => m.status === "done").length;
  const total = a.milestones.length;
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}
