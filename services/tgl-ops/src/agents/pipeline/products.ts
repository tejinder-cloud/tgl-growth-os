// services/tgl-ops/src/agents/pipeline/products.ts
// The universal build view (Architect, 30 Nov 2026): every area TGL is building on one page, so progress across
// all of them can be read at a glance. The outreach machine reads its own plan (build-plan.ts); TrueVisible and
// TrueLead are kept here by hand. Only facts with evidence: each done item carries the date it shipped and where
// that can be checked. Claude updates this file when one of these products changes.

import type { Owner, TaskStatus } from "./build-plan.js";
import { ROOM, allDays } from "./truevisible-room.js";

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
  /** A page of its own for this area. The Build page then shows the summary and links there. */
  room?: string;
}

/** TrueVisible, "your AI AEO team" and TrueVisible Pro are one build (22 Dec 2026). Its days live in
 *  truevisible-room.ts, which has its own page; this entry is derived from it so the Build page, HQ and the
 *  build room always show the same numbers. */
const TV_DAYS: Milestone[] = allDays()
  .filter((d) => d.status !== "moved")
  .map((d) => ({ title: `Day ${d.n}: ${d.title}`, status: d.status === "done" ? "done" : d.status === "doing" ? "doing" : "todo", owner: /^Pro plan: price/.test(d.title) ? "You" : "Claude", date: d.date, note: d.note }) as Milestone);

export const TRUEVISIBLE: ProductArea = {
  key: "truevisible",
  name: "TrueVisible",
  what: "The AI-visibility dashboard and its agents, in one build: the dashboard (Days 16 to 33, built), \"your AI AEO team\" (Days 34 to 46) and TrueVisible Pro, full SEO (Days 47 to 59). Track ₹3,999 a month, Managed ₹13,999.",
  status: "Building",
  next: "Day 34: self-monitoring. Before any trial invite, Gemini needs a top-up: its checks stopped after 11 Dec.",
  checked: ROOM.checked,
  room: "/pipeline/truevisible",
  milestones: [
    ...TV_DAYS,
    { title: "First outside business on the 7-day trial", status: "todo", owner: "You", note: "From warm contacts, after the free audit" },
    { title: "First paying customer", status: "todo", owner: "You" },
  ],
  facts: [
    "Checks run every day on The Growth Lab and Falkan Media on ChatGPT and Perplexity. Gemini checks stopped after 11 Dec, when its prepaid credit ran out.",
    "184 recommendations and over 9,000 citations stored (counted 3 Dec).",
    "No outside brand and no paying subscription yet.",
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

export const OTHER_AREAS: ProductArea[] = [TRUEVISIBLE, TRUELEAD];

export function areaProgress(a: ProductArea): { done: number; total: number; percent: number } {
  const done = a.milestones.filter((m) => m.status === "done").length;
  const total = a.milestones.length;
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}
