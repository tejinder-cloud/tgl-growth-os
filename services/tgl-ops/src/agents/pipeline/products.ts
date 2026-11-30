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
  next: "Confirm a stranger can sign up (rehearsal, 1 Dec), then invite the first warm contacts to the 7-day trial.",
  checked: "2026-11-30",
  milestones: [
    { title: "Data model, tenants and security rules", status: "done", owner: "Claude", date: "2026-10-30", note: "truevisible-app, Day 1" },
    { title: "Sign-in and the setup wizard (brand, competitors, questions)", status: "done", owner: "Claude", date: "2026-10-30", note: "Day 1" },
    { title: "Dashboard overview from stored checks", status: "done", owner: "Claude", date: "2026-11-03", note: "Day 20" },
    { title: "Prompts, Citations and Settings tabs", status: "done", owner: "Claude", date: "2026-11-04", note: "Day 21" },
    { title: "Recommendations tab and Start Managed AEO", status: "done", owner: "Claude", date: "2026-11-04", note: "Day 22" },
    { title: "Reports tab and the monthly review PDF", status: "done", owner: "Claude", date: "2026-11-05", note: "Days 23 and 24" },
    { title: "Google Analytics connection and the Impact tab", status: "done", owner: "Claude", date: "2026-11-05", note: "Day 24" },
    { title: "Three plans, the 7-day trial and upgrade by Razorpay", status: "done", owner: "Claude", date: "2026-11-07", note: "Days 26a and 26b" },
    { title: "Fixes published to WordPress, change pack download", status: "done", owner: "Claude", date: "2026-11-07", note: "Days 28 and 29" },
    { title: "The 90-day plan tab", status: "done", owner: "Claude", date: "2026-11-10", note: "Day 29b" },
    { title: "Competitors tab", status: "done", owner: "Claude", date: "2026-11-10", note: "Day 30" },
    { title: "Legal pages (terms, DPDP privacy notice, refunds) and GST invoices", status: "done", owner: "Claude", date: "2026-11-10", note: "Days 32 and 32b" },
    { title: "Confirm a stranger can sign up and reach the dashboard", status: "todo", owner: "Claude", note: "In the 1 Dec rehearsal, with a test address" },
    { title: "First outside business on the 7-day trial", status: "todo", owner: "You", note: "From warm contacts, after the free audit" },
    { title: "First paying customer", status: "todo", owner: "You" },
    { title: "Show made-up claims (hallucinations) on screen", status: "todo", owner: "Claude", note: "No data collected yet; not claimed until it is" },
    { title: "Agency screens (white-label plan)", status: "todo", owner: "Claude", note: "Version 2, after direct customers" },
  ],
  facts: [
    "Checks run every day on The Growth Lab and Falkan Media: 350 AI answers in the 7 days to 30 Nov.",
    "184 recommendations and over 9,000 citations stored.",
    "No outside brand and no paying subscription yet. The app code was last changed on 11 Nov.",
  ],
};

export const TRUELEAD: ProductArea = {
  key: "truelead",
  name: "TrueLead",
  what: "Lead scoring for Meta leads, sending quality signals back to Meta, with a dashboard for the client's calling team.",
  status: "Parked",
  next: "Stays parked until TrueVisible has paying customers (your decision, 30 Oct). Then choose between the two versions.",
  checked: "2026-11-30",
  milestones: [
    { title: "Name and domain chosen (TrueLead, gettruelead.com)", status: "done", owner: "You", date: "2026-10-16" },
    { title: "Version 0 decided: lead accountability, callers work inside the dashboard", status: "done", owner: "You", date: "2026-10-25" },
    { title: "Choose between the 16 Oct plan (scoring and Meta signal) and the 25 Oct plan (dashboard for callers)", status: "blocked", owner: "You", note: "Open since 30 Oct" },
    { title: "Build version 1 for TGL's own clients", status: "blocked", owner: "Claude", note: "Waits for the choice above and for TrueVisible customers" },
    { title: "First paying agency", status: "todo", owner: "You" },
  ],
  facts: ["The method already runs for Navkiran Nursing Classes as a client service; the product itself is not built."],
};

export const OTHER_AREAS: ProductArea[] = [TRUEVISIBLE, TRUELEAD];

export function areaProgress(a: ProductArea): { done: number; total: number; percent: number } {
  const done = a.milestones.filter((m) => m.status === "done").length;
  const total = a.milestones.length;
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}
