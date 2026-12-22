// services/tgl-ops/src/agents/pipeline/truevisible-room.ts
// The TrueVisible build room (Architect, 22 Dec 2026): one page with everything about TrueVisible and nothing else.
// TrueVisible, "your AI AEO team" and TrueVisible Pro are one build here, in phases, day by day (Days 16 to 59;
// Days 1 to 15 are the outreach machine). Kept by hand, like products.ts: only facts with evidence. A done day
// carries the date it shipped. Claude updates this file when a day changes; the Build page and HQ read from it.

export type DayStatus = "done" | "doing" | "todo" | "moved";

export interface RoomDay {
  /** "16", "29b", "33+". */
  n: string;
  title: string;
  status: DayStatus;
  /** YYYY-MM-DD it shipped, for done days. */
  date?: string;
  /** Where it can be checked, or what it waits for. */
  note?: string;
}

export interface RoomPhase {
  title: string;
  /** What is true when the phase is finished. */
  goal: string;
  days: RoomDay[];
}

export type AgentStage = "Planned" | "Built" | "Tested" | "Live";

export interface RoomAgent {
  name: string;
  job: string;
  /** Build day it belongs to, or "Later" when it has no day yet. */
  day: string;
  stage: AgentStage;
}

export type Tone = "good" | "warn" | "bad" | "";

export interface RoomLine { name: string; detail: string; state: string; tone: Tone }

export interface RoomDecision { date: string; what: string }

export const ROOM = {
  mission: "The most in-depth AEO automation tool for Indian businesses: it shows what AI says about a business, and its agents do the work to change it.",
  now: "Days 16 to 33 are built and no outside customer has signed up yet. Next is Day 34. Gemini checks have been stopped since 11 Dec, waiting for a top-up.",
  checked: "2026-12-22",
  customers: { paying: 0, trials: 0, revenue: "₹0", goal: "Goal: first outside trial from about 10 warm contacts" },

  yourTasks: [
    "Top up Gemini in Google AI Studio, project \"tgl-growth-os\" (checks stopped after 11 Dec)",
    "List about 10 warm contacts to invite to the 7-day trial",
    "Approve the wording \"TrueVisible, by The Growth Lab\" for outreach",
    "Review the Managed AEO Agreement draft (needed before Day 41)",
    "File the LUT and confirm the invoice service code with the accountant (open since 10 Nov)",
  ],
  claudeTasks: [
    "Day 34: self-monitoring, once Tejinder says start",
    "Measure what SEO data costs per customer before any Pro day that needs it (Day 47)",
  ],

  phases: [
    {
      title: "Foundation",
      goal: "A business can sign up, set itself up, and have AI asked its buyers' questions every day.",
      days: [
        { n: "16", title: "Data model, tenants and security rules", status: "done", date: "2026-10-30", note: "truevisible-app, first build day" },
        { n: "17", title: "Citation tracker: AI checks on ChatGPT, Gemini and Perplexity, every answer and source stored", status: "done", date: "2026-10-31", note: "tgl-growth-os #61" },
        { n: "18", title: "Sign-in and the setup wizard (brand, competitors, questions)", status: "done", date: "2026-10-30" },
        { n: "19", title: "Setup check: every new setup is reviewed before the first audit", status: "done", date: "2026-10-31", note: "tgl-growth-os #63" },
      ],
    },
    {
      title: "The dashboard",
      goal: "The customer sees their score, the questions, the sources, what to fix, and gets reports.",
      days: [
        { n: "20", title: "Overview from stored checks", status: "done", date: "2026-11-03" },
        { n: "21", title: "Prompts, Citations and Settings tabs", status: "done", date: "2026-11-04" },
        { n: "22", title: "Recommendations tab and Start Managed AEO", status: "done", date: "2026-11-04" },
        { n: "23", title: "Reports tab, the daily digest and the weekly email", status: "done", date: "2026-11-05", note: "tgl-growth-os #102" },
        { n: "24", title: "Monthly review PDF, Google Analytics connection and the Impact tab", status: "done", date: "2026-11-05" },
      ],
    },
    {
      title: "Plans and payment",
      goal: "A customer can try it free for 7 days and pay by Razorpay.",
      days: [
        { n: "25", title: "Alerts by WhatsApp and email", status: "moved", note: "Not built. Moved to Day 42" },
        { n: "26", title: "Three plans, the 7-day trial and upgrade by Razorpay", status: "done", date: "2026-11-07" },
        { n: "27", title: "Agency data model (seats, white-label settings, grace rules)", status: "done", date: "2026-11-07", note: "Data and rules only; agency screens have no day yet" },
      ],
    },
    {
      title: "Doing the work",
      goal: "Fixes reach the customer's WordPress site, with a 90-day plan and a view of who AI names instead.",
      days: [
        { n: "28", title: "WordPress connection and the change pack download", status: "done", date: "2026-11-07", note: "tgl-growth-os #125" },
        { n: "29", title: "Fixes drafted and published to WordPress (pages, posts, SEO titles)", status: "done", date: "2026-11-08", note: "First used on The Growth Lab's own site" },
        { n: "29b", title: "The 90-day plan for Managed AEO", status: "done", date: "2026-11-10", note: "tgl-growth-os #150 to #153" },
        { n: "30", title: "Competitors tab: who AI names instead, including rivals nobody listed", status: "done", date: "2026-11-10", note: "tgl-growth-os #155" },
      ],
    },
    {
      title: "Customers and compliance",
      goal: "A stranger can sign up, get the first audit, upgrade and ask for Managed, with legal pages and GST invoices in place.",
      days: [
        { n: "31", title: "Trial and customer emails, and the Monday account-health list", status: "done", date: "2026-11-10", note: "tgl-growth-os #156" },
        { n: "32", title: "Legal pages (terms, DPDP privacy notice, refunds), consent and GST invoices", status: "done", date: "2026-11-10", note: "tgl-growth-os #159 and #161" },
        { n: "33", title: "Rehearsal: sign-up, first audit, upgrade and the Managed request, end to end", status: "done", date: "2026-12-03", note: "Test account 10 Nov; consent-page loop and first audit for new trials fixed 3 Dec (#245)" },
        { n: "33+", title: "Sample screens and the guided tour for the website", status: "done", date: "2026-11-11", note: "Sample data, labelled as such" },
      ],
    },
    {
      title: "Your AI AEO team: runs without us",
      goal: "The service keeps going with nobody clicking: it watches itself, approves what passes, publishes on schedule and collects missing facts.",
      days: [
        { n: "34", title: "Self-monitoring: stopped checks and empty provider credit are flagged daily until fixed", status: "todo", note: "Gemini ran out of credit on 12 Dec and its checks stopped" },
        { n: "35", title: "Setups and 90-day plans go through on their own; only flagged ones and a spot-check sample reach a person", status: "todo", note: "The plan side is built but switched off" },
        { n: "36", title: "Each week's plan items are drafted and published to WordPress on schedule", status: "todo", note: "Today a person clicks for each item" },
        { n: "37", title: "An agent asks the customer for missing facts once, then fills them into the drafts", status: "todo", note: "Drafts with placeholders are still never published" },
      ],
    },
    {
      title: "Your AI AEO team: seen and proven",
      goal: "The customer sees the team, can ask it questions, sees proof a fix worked, and can buy Managed without us.",
      days: [
        { n: "38", title: "Did the fix work: each published page is tracked to whether AI now cites it", status: "todo" },
        { n: "39", title: "The team on screen: named agents and a weekly feed of what each one did", status: "todo" },
        { n: "40", title: "Ask your team: questions answered from the customer's own stored data", status: "todo" },
        { n: "41", title: "Managed bought by self-serve checkout, with the agreement accepted online", status: "todo", note: "The agreement text needs Tejinder's approval first" },
        { n: "42", title: "Alerts by email and WhatsApp (visibility drop, competitor overtakes, report ready)", status: "todo", note: "Was Day 25" },
      ],
    },
    {
      title: "Your AI AEO team: reach",
      goal: "Agents handle work off the customer's site and on sites that are not WordPress, proven by a month with no clicks from us.",
      days: [
        { n: "43", title: "Off-site agents: listings and outreach prepared; threads on Reddit, Quora and YouTube found and replies drafted; a person does the posting", status: "todo", note: "Posting stays manual (agreed 22 Dec). No paid links" },
        { n: "44", title: "Google Business Profile connection", status: "todo", note: "Needs Google's approval of the extra permission" },
        { n: "45", title: "Schema and llms.txt applied on WordPress; a path for sites that are not WordPress", status: "todo" },
        { n: "46", title: "Rehearsal: one test brand runs a full month with no clicks from us", status: "todo" },
      ],
    },
    {
      title: "TrueVisible Pro: technical SEO",
      goal: "The whole site is crawled every week, speed and mobile are scored, and fixes go to WordPress. No price set yet.",
      days: [
        { n: "47", title: "Pro spec, and the measured cost of SEO data per customer per month", status: "todo", note: "Data from DataForSEO is paid per lookup; approach borrowed from OpenSEO (MIT licence)" },
        { n: "48", title: "Weekly crawl of the whole site (broken links, missing titles, pages Google can't index)", status: "todo", note: "No data cost; extends the existing site-health check" },
        { n: "49", title: "Speed and mobile scores per page", status: "todo", note: "Google Lighthouse; no data cost" },
        { n: "50", title: "Technical SEO tab, with fixes published to WordPress", status: "todo" },
        { n: "51", title: "Google Search Console connection (clicks, impressions, queries)", status: "todo", note: "Needs Google's approval of the extra permission" },
      ],
    },
    {
      title: "TrueVisible Pro: on-page and off-page SEO",
      goal: "Keywords, Google rankings, page rewrites and backlinks, on top of AI visibility.",
      days: [
        { n: "52", title: "Keyword research", status: "todo", note: "Paid data; waits for the Day 47 cost" },
        { n: "53", title: "Google rank tracking per keyword", status: "todo", note: "Paid data; waits for the Day 47 cost" },
        { n: "54", title: "A target keyword per page, with title and content rewrites", status: "todo" },
        { n: "55", title: "Backlink profile and the link gap against competitors", status: "todo", note: "Paid data; waits for the Day 47 cost" },
        { n: "56", title: "Listings and outreach drafts for links", status: "todo", note: "No paid links" },
      ],
    },
    {
      title: "TrueVisible Pro: launch",
      goal: "Pro is in the reports, has a price and a checkout, and has been rehearsed.",
      days: [
        { n: "57", title: "SEO in the weekly email and the monthly PDF", status: "todo" },
        { n: "58", title: "Pro plan: price and checkout", status: "todo", note: "Tejinder decides the price in the company project, after the Day 47 cost" },
        { n: "59", title: "Rehearsal with a test account", status: "todo" },
      ],
    },
  ] as RoomPhase[],

  /** Found on 22 Dec, agreed as gaps, no build day yet. Tejinder decides the order. */
  unscheduled: [
    "Content research agent: finds buyer questions beyond the tracked ones, reads the competitor pages AI quotes, writes a brief",
    "Content writing agent: full articles in the customer's voice, fact-checked before publishing, with refreshes and a calendar",
    "More AI engines: Google AI Overviews and Copilot (in the first spec), then Claude, Meta AI and Grok",
    "What AI gets wrong about the business, and how positively it describes it (both in the first spec)",
    "Ask each question several times, so one odd answer does not move the score",
    "Track which AI crawlers visit the site and which pages they read",
    "Reviews and reputation on the sites AI leans on",
    "One consistent set of brand facts across the web",
    "More than one product, customer type or city per brand; regional languages",
    "Enquiries and sales that came from AI, not only visits",
    "Dashboard filters, question groups, and trends over time for competitors and citations (from the HubSpot comparison)",
    "Agency screens (white-label plan)",
  ],

  agents: [
    { name: "Citation Tracker", job: "Asks AI the buyer questions and stores every answer and source", day: "16-17", stage: "Live" },
    { name: "Setup Reviewer", job: "Checks a new brand's competitors and questions against evidence", day: "19", stage: "Live" },
    { name: "Recommender", job: "Ranks what to fix and writes the draft for each", day: "22", stage: "Live" },
    { name: "Reporter", job: "Daily digest, weekly email and monthly PDF", day: "23-24", stage: "Live" },
    { name: "Impact", job: "Visits from AI, from Google Analytics", day: "24", stage: "Built" },
    { name: "Billing", job: "Razorpay payments and GST invoices", day: "26, 32", stage: "Tested" },
    { name: "Publisher", job: "Drafts and publishes fixes on WordPress", day: "29", stage: "Live" },
    { name: "Planner", job: "The 90-day plan and each week's work", day: "29b", stage: "Live" },
    { name: "Competitor Analyst", job: "Who AI names instead, and why", day: "30", stage: "Live" },
    { name: "Concierge", job: "Trial and customer emails, account health", day: "31", stage: "Built" },
    { name: "Site Health", job: "Warns when the site blocks AI or Google", day: "33", stage: "Live" },
    { name: "Watchdog", job: "Flags stopped checks and empty credit", day: "34", stage: "Planned" },
    { name: "Fact Collector", job: "Asks the customer for missing facts", day: "37", stage: "Planned" },
    { name: "Proof Tracker", job: "Shows whether a published fix got cited", day: "38", stage: "Planned" },
    { name: "Team Assistant", job: "Answers the customer's questions from their data", day: "40", stage: "Planned" },
    { name: "Alerts", job: "Email and WhatsApp when something changes", day: "42", stage: "Planned" },
    { name: "Off-site", job: "Listings, outreach and replies on Reddit, Quora and YouTube, prepared for a person to post", day: "43", stage: "Planned" },
    { name: "Profile Manager", job: "Google Business Profile", day: "44", stage: "Planned" },
    { name: "Site Crawler", job: "Technical SEO: crawl, speed and mobile", day: "48-49", stage: "Planned" },
    { name: "Keyword Researcher", job: "Keywords and Google rankings", day: "52-53", stage: "Planned" },
    { name: "On-page Editor", job: "Target keyword and rewrites per page", day: "54", stage: "Planned" },
    { name: "Link Analyst", job: "Backlinks and the gap against competitors", day: "55", stage: "Planned" },
    { name: "Content Researcher", job: "Questions, competitor pages and briefs", day: "Later", stage: "Planned" },
    { name: "Content Writer", job: "Full articles, fact-checked", day: "Later", stage: "Planned" },
  ] as RoomAgent[],

  connections: [
    { name: "ChatGPT (OpenAI)", detail: "Daily checks running", state: "Connected", tone: "good" },
    { name: "Perplexity", detail: "Daily checks running", state: "Connected", tone: "good" },
    { name: "Gemini (Google AI Studio)", detail: "Prepaid credit ran out on 12 Dec; no checks since 11 Dec", state: "Out of credit", tone: "bad" },
    { name: "Database (Supabase)", detail: "Shared with the outreach machine and Falkan Media", state: "Connected", tone: "good" },
    { name: "Hosting (Railway)", detail: "The dashboard and the agents; on the Railway address, no custom domain", state: "Connected", tone: "good" },
    { name: "Email (Resend)", detail: "Reports, invoices and customer emails", state: "Connected", tone: "good" },
    { name: "Slack", detail: "Approvals and alerts for the team", state: "Connected", tone: "good" },
    { name: "WordPress", detail: "The Growth Lab's own site, since 7 Nov", state: "Connected", tone: "good" },
    { name: "Razorpay", detail: "Proven in test mode on 10 Nov; live keys to confirm", state: "Test mode", tone: "warn" },
    { name: "Google sign-in", detail: "Google's verification of the sign-in screen to confirm", state: "To confirm", tone: "warn" },
  ] as RoomLine[],

  risks: [
    { name: "Gemini has no credit", detail: "One of three AI engines has no new data since 11 Dec. Fix before anyone is invited to a trial.", state: "Open", tone: "bad" },
    { name: "No outside customer yet", detail: "Everything is proven only on our own two brands and test accounts.", state: "Open", tone: "bad" },
    { name: "Every approval waits for one person", detail: "Setups, plans and publishing all need Tejinder today. Days 35 and 36 reduce this.", state: "Watch", tone: "warn" },
    { name: "Pro's data cost is unknown", detail: "Keyword, ranking and backlink data are paid per lookup. Measured on Day 47, before any price.", state: "Watch", tone: "warn" },
    { name: "Dollar sales are hidden", detail: "The LUT is not filed, so checkout is in rupees only.", state: "Watch", tone: "warn" },
    { name: "The database is shared", detail: "TrueVisible, the outreach machine and Falkan Media use one Supabase project.", state: "Watch", tone: "warn" },
    { name: "A website outage blocked every merge", detail: "A required test opened the live website. It now uses a stored page.", state: "Closed 22 Dec", tone: "good" },
  ] as RoomLine[],

  costs: [
    { name: "AI checks, per paying brand", detail: "50 questions on 3 AIs, weekly. Measured 1 to 4 Nov.", state: "About ₹1,250 a month", tone: "" },
    { name: "Gemini", detail: "Cap set by Tejinder on 22 Dec, until the first client closes. About ₹0.72 an answer.", state: "₹500 a month cap", tone: "" },
    { name: "90-day plans", detail: "Daily spending cap on the Planner", state: "$1 a day cap", tone: "" },
    { name: "Competitor reports", detail: "Daily spending cap on the Competitor Analyst", state: "$1 a day cap", tone: "" },
    { name: "SEO data for Pro", detail: "DataForSEO, paid per lookup", state: "To measure, Day 47", tone: "" },
    { name: "Hosting and database", detail: "Railway and Supabase, shared with other builds", state: "To confirm", tone: "" },
  ] as RoomLine[],

  decisions: [
    { date: "2026-12-22", what: "TrueVisible, \"your AI AEO team\" and TrueVisible Pro are one build with its own page; build days run on from Day 33." },
    { date: "2026-12-22", what: "Managed AEO is to become \"your AI AEO team\": agents as a service. Positioning wording goes through the company project." },
    { date: "2026-12-22", what: "TrueVisible Pro adds full SEO (technical, on-page, off-page). No price until the data cost is measured." },
    { date: "2026-12-22", what: "Claude merges its own changes once the automated checks pass; database changes still wait for Tejinder." },
    { date: "2026-12-22", what: "Reddit, Quora and YouTube: agents find the threads and draft replies; a person posts. Part of Day 43." },
    { date: "2026-12-22", what: "Gemini spend capped at ₹500 a month until the first client closes." },
    { date: "2026-11-10", what: "Invoices are issued by Falkan Media. Managed scope each month: 4 pages, 10 listings or outreach, 1 Google Business Profile; Managed Plus 8, 20 and up to 5." },
    { date: "2026-11-10", what: "A person approves every 90-day plan while clients are few; the \"flagged only\" switch is built for later." },
    { date: "2026-11-07", what: "Three plans: Track ₹3,999, Managed ₹13,999, Managed Plus ₹24,999 a month before GST. Weekly checks on paid plans, a 7-day trial." },
  ] as RoomDecision[],
};

export function allDays(): RoomDay[] {
  return ROOM.phases.flatMap((p) => p.days);
}

/** Days that count towards progress: a day moved elsewhere is not counted twice. */
export function roomProgress(): { done: number; total: number; percent: number; next: RoomDay | null; last: string } {
  const days = allDays().filter((d) => d.status !== "moved");
  const done = days.filter((d) => d.status === "done").length;
  const next = days.find((d) => d.status !== "done") ?? null;
  return { done, total: days.length, percent: days.length ? Math.round((done / days.length) * 100) : 0, next, last: days[days.length - 1]?.n ?? "" };
}

export function phaseProgress(p: RoomPhase): { done: number; total: number; range: string } {
  const days = p.days.filter((d) => d.status !== "moved");
  const first = p.days[0]?.n ?? "", last = p.days[p.days.length - 1]?.n ?? "";
  return { done: days.filter((d) => d.status === "done").length, total: days.length, range: first === last ? `Day ${first}` : `Days ${first} to ${last}` };
}
