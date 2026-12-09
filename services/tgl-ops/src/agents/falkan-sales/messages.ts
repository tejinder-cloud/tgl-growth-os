// services/tgl-ops/src/agents/falkan-sales/messages.ts
// Falkan Media Sales Assistant (9 Dec 2026): the words and Slack blocks it posts in #falkanmedia-sales.
// Pure functions only, so they can be tested without Slack or the database.
// The Instant Responder already sends WhatsApp call confirmations and reminders; this adds what happens around
// the call: a brief for Tejinder an hour before, an outcome check after, no-show and proposal follow-up drafts
// that Tejinder sends himself from his own WhatsApp, and an evening pipeline line. Nothing here messages a prospect.

export const BOOKING_LINK = "https://calendar.app.google/iyMCpSAScJ1EMNr3A";

export interface SalesContext {
  lead?: { name?: string; city?: string; source?: string; campaign?: string; ad?: string; score?: number | null; band?: string | null; reason?: string | null; answers?: Record<string, unknown>; received_at?: string } | null;
  roadmap?: { token?: string; business?: string; industry?: string; city?: string; inputs?: Record<string, unknown> } | null;
  prospect?: { page?: string; kind?: string; city?: string; active_ads?: number; newest_ad?: string; ask?: string; ad_link?: string; website?: string; band?: string; opening?: string; checked_at?: string } | null;
}

export interface BriefBooking { id: number; starts_at: string; name?: string | null; phone?: string | null; email?: string | null; notes?: string | null; confirmed?: boolean; context?: SalesContext | null }
export interface CheckBooking { id: number; starts_at: string; name?: string | null; phone?: string | null }
export interface Nudge { token: string; business: string; contact?: string | null; stage: "d2" | "d5" | "d10"; days: number; opens?: number; last_opened_at?: string | null; audit_first?: string | null }
export interface Pipeline { calls_tomorrow: number; calls_upcoming: number; awaiting_outcome: number; proposals_waiting: number; proposal_drafts: number; won_this_month: number }

export const OUTCOMES = [
  { id: "interested", label: "Interested", note: "Proposal next. Ask in chat for \"a proposal for {name}\" and add your call notes." },
  { id: "needs_time", label: "Needs time", note: "Tell me the follow-up date and what they are waiting for." },
  { id: "not_fit", label: "Not a fit", note: "Closed. Tell me the reason in one line so the Prospect Scout learns from it." },
  { id: "signed", label: "Signed", note: "Next: the Finance agent raises the advance and onboarding starts." },
  { id: "no_show", label: "No-show", note: "" },
  { id: "moved", label: "Moved", note: "Noted. The new time comes in from the calendar as usual." },
] as const;
export type OutcomeId = (typeof OUTCOMES)[number]["id"];
export const isOutcome = (v: string): v is OutcomeId => OUTCOMES.some((o) => o.id === v);

const esc = (s: unknown, max = 300) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const first = (name?: string | null) => String(name || "").trim().split(/\s+/)[0] || "there";

export function istTime(iso: string, withDay = true): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "time not known";
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", ...(withDay ? { weekday: "short", day: "numeric", month: "short" } : {}), hour: "numeric", minute: "2-digit", hour12: true }).format(d);
}

/** wa.me link with the message already typed, for Tejinder to open and send from his own WhatsApp. */
export function waDraftLink(phone: string | null | undefined, text: string): string | null {
  let d = String(phone || "").replace(/\D/g, "");
  if (d.length === 10) d = "91" + d;
  if (d.length < 11 || d.length > 15) return null;
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
}

// Form answers: keep what helps on a call, drop contact details.
const SKIP = /^(full_?name|name|email|phone|phone_number|city|consent|page|headline_variant|utm_|fbclid|roadmap_link|website)/i;
function prettyKey(k: string): string {
  const s = k.replace(/[_?]+/g, " ").replace(/\s+/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
export function answerLines(answers: Record<string, unknown> | undefined | null, max = 8): string[] {
  if (!answers || typeof answers !== "object") return [];
  return Object.entries(answers)
    .filter(([k, v]) => !SKIP.test(k) && v != null && String(v).trim() !== "")
    .slice(0, max)
    .map(([k, v]) => `• ${esc(prettyKey(k), 60)}: ${esc(v, 160)}`);
}

// The five things Tejinder needs before a call; whatever the records do not answer becomes a question to ask.
const NEEDS: { key: string; test: RegExp; ask: string }[] = [
  { key: "what they sell", test: /(offer|sell|business_type|type_of_business|course|service|industry)/i, ask: "What exactly do you sell, and which course or service matters most right now?" },
  { key: "ad budget", test: /(budget|ads?_now|running_ads|spend)/i, ask: "Are you running Meta ads now, and roughly what do you spend a month?" },
  { key: "enquiries and who calls", test: /(leads?_now|enquir|team|caller|calls)/i, ask: "How many enquiries come in a month, and who calls them back?" },
  { key: "biggest lead problem", test: /(problem|challenge|issue|pain)/i, ask: "What is the biggest problem with your leads today?" },
  { key: "who decides", test: /(role|decision|decide|owner)/i, ask: "Who else is part of the decision?" },
];
export function unknowns(ctx: SalesContext | null | undefined): { missing: string[]; questions: string[] } {
  const keys = [...Object.keys(ctx?.lead?.answers || {}), ...Object.keys(ctx?.roadmap?.inputs || {})].filter((k) => {
    const v = (ctx?.lead?.answers as any)?.[k] ?? (ctx?.roadmap?.inputs as any)?.[k];
    return v != null && String(v).trim() !== "";
  });
  const miss = NEEDS.filter((n) => !keys.some((k) => n.test.test(k)));
  const questions = miss.map((n) => n.ask);
  // Always three questions: fill with ones that go deeper.
  for (const q of ["Walk me through what happens to an enquiry from the moment it arrives.", "Which of your ads or offers has worked best so far, and how do you know?", "If the next 90 days went well, what would be different?"]) {
    if (questions.length >= 3) break;
    questions.push(q);
  }
  return { missing: miss.map((n) => n.key), questions: questions.slice(0, 3) };
}

const shortDate = (d?: string | null) => {
  const x = d ? new Date(String(d).length <= 10 ? String(d) + "T00:00:00Z" : String(d)) : null;
  return x && !isNaN(x.getTime()) ? x.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }) : esc(d, 12);
};

/** A plain read of fit from what they told us: the likely plan by ad budget, and anything that rules them out. Never a price. */
export function fitLine(ctx: SalesContext | null | undefined): string {
  const all: Record<string, unknown> = { ...(ctx?.roadmap?.inputs || {}), ...(ctx?.lead?.answers || {}) };
  const find = (re: RegExp) => Object.entries(all).find(([k, v]) => re.test(k) && v != null && String(v).trim() !== "")?.[1];
  const budget = String(find(/budget/i) ?? "").toLowerCase();
  const kind = String(find(/(type_of_business|business_type|industry|offer|sell)/i) ?? ctx?.roadmap?.industry ?? ctx?.prospect?.kind ?? "").toLowerCase();
  const flags: string[] = [];
  if (/\b(agency|marketing|advertis|digital media|lead gen)/.test(kind)) flags.push("looks like a marketing or lead generation business: likely a competitor or reseller, not a buyer");
  let plan = "budget not known";
  if (budget) {
    if (/not yet|no budget|^0|none|under ?₹? ?(10|15|20|25)[, ]?0{3}|below|less than/.test(budget)) { plan = "ad budget below the core plan's range"; flags.push("small budget: the plan would have to start with one offer in one area"); }
    else if (/(above|more than|over) ?₹? ?1[.,]5|1[.,]5 ?(l|lakh)? ?(to|-) ?4|4 ?(l|lakh)|crore/.test(budget)) plan = /above ?₹? ?4|more than ?₹? ?4|crore/.test(budget) ? "ad budget above the higher plan: your call on scope" : "likely the higher plan (ad budget above ₹1.5 lakh)";
    else plan = "likely the core plan (ad budget up to ₹1.5 lakh)";
  }
  if (ctx?.lead?.band === "junk") flags.push("scored junk by the lead scorer");
  return `*Fit:* ${plan}${flags.length ? `. Watch: ${flags.join("; ")}.` : "."}`;
}

function businessOf(b: BriefBooking): string {
  const a = (b.context?.lead?.answers || {}) as Record<string, unknown>;
  return String(a.business_name || a.company_name || b.context?.roadmap?.business || b.context?.prospect?.page || "").trim();
}

function cameIn(ctx: SalesContext | null | undefined): string {
  const l = ctx?.lead;
  if (!l) return ctx?.roadmap ? "Free 90-day roadmap" : ctx?.prospect ? "Cold email" : "Booked directly";
  const src = l.source === "meta_lead_form" ? "Meta instant form" : l.source === "landing_page" ? (ctx?.roadmap ? "Free 90-day roadmap" : "Landing page") : esc(l.source || "Unknown", 40);
  return [src, l.campaign && esc(l.campaign, 60), l.ad && `ad: ${esc(l.ad, 60)}`].filter(Boolean).join(" · ");
}

/** The brief posted one hour before a call. */
export function renderBrief(b: BriefBooking): string {
  const ctx = b.context || {};
  const biz = businessOf(b);
  const lines: string[] = [];
  lines.push(`*Call in 1 hour: ${esc(b.name || "Name not given", 80)}*${biz ? ` · ${esc(biz, 80)}` : ""}`);
  lines.push(`*When:* ${istTime(b.starts_at)} IST · ${b.confirmed ? "confirmed on WhatsApp" : "not confirmed yet"}`);
  lines.push(`*Came in:* ${cameIn(ctx)}`);
  if (ctx.lead?.score != null) lines.push(`*Score:* ${ctx.lead.score}${ctx.lead.band ? ` (${esc(ctx.lead.band, 10)})` : ""}${ctx.lead.reason ? `: ${esc(ctx.lead.reason, 200)}` : ""}`);
  const city = ctx.lead?.city || ctx.roadmap?.city || ctx.prospect?.city;
  if (city) lines.push(`*City:* ${esc(city, 60)}`);
  const told = [...answerLines(ctx.lead?.answers), ...answerLines(ctx.roadmap?.inputs, 6)];
  if (told.length) lines.push("*What they told us:*", ...told.slice(0, 10));
  if (ctx.roadmap?.token) lines.push(`*Their roadmap:* https://falkanmedia.com/roadmap?id=${esc(ctx.roadmap.token, 40)}`);
  if (ctx.prospect) {
    const p = ctx.prospect;
    lines.push(`*Their ads:* ${p.active_ads ?? "?"} live in Meta's Ad Library${p.newest_ad ? `, newest from ${shortDate(p.newest_ad)}` : ""}${p.ask ? `; ads ask people to ${esc(p.ask, 80)}` : ""}${p.checked_at ? ` (checked ${shortDate(String(p.checked_at).slice(0, 10))})` : ""}${p.ad_link ? ` · ${esc(p.ad_link, 200)}` : ""}`);
    if (p.opening) lines.push(`*What we noticed:* ${esc(p.opening, 240)}`);
  }
  lines.push(fitLine(ctx));
  if (b.notes) lines.push(`*Booking notes:* ${esc(b.notes, 300)}`);
  const u = unknowns(ctx);
  if (u.missing.length) lines.push(`*Not known yet:* ${u.missing.join(", ")}`);
  lines.push("*Worth asking:*", ...u.questions.map((q, i) => `${i + 1}. ${esc(q, 200)}`));
  lines.push("_The fee is yours to discuss. Nothing on this call is promised in numbers._");
  return lines.join("\n");
}

/** The after-call check, with one button per outcome. */
export function renderCheck(b: CheckBooking): { text: string; blocks: any[] } {
  const text = `Did the ${istTime(b.starts_at, false)} call with ${b.name || "this prospect"} happen? Tap what happened.`;
  return {
    text,
    blocks: [
      { type: "section", text: { type: "mrkdwn", text: `*Call check: ${esc(b.name || "Name not given", 80)}* · ${istTime(b.starts_at)} IST\nHow did it go? One tap records it.` } },
      { type: "actions", block_id: `fsales_${b.id}`, elements: OUTCOMES.map((o) => ({ type: "button", action_id: `fsales_${o.id}`, value: String(b.id), text: { type: "plain_text", text: o.label }, ...(o.id === "signed" ? { style: "primary" } : {}) })) },
    ],
  };
}

export function noShowText(name?: string | null): string {
  return `Hi ${first(name)}, sorry we missed each other on the call today. Would another time suit you? You can pick any slot here: ${BOOKING_LINK}`;
}
export function noShowSecondText(name?: string | null): string {
  return `Hi ${first(name)}, just checking once more whether you would still like to talk about getting better leads. If now is not the right time, no problem at all. Here is the link if you would like to pick a time: ${BOOKING_LINK}`;
}

/** What gets posted after an outcome is tapped. */
export function outcomeLine(o: OutcomeId, name: string | null | undefined, by: string, phone?: string | null): string {
  const label = OUTCOMES.find((x) => x.id === o)!.label;
  const head = `*${esc(name || "This prospect", 80)}: ${label}* (recorded by ${esc(by, 40)})`;
  if (o === "no_show") {
    const link = waDraftLink(phone, noShowText(name));
    return `${head}\nSend this from your WhatsApp now: ${link ?? "no usable phone number on the booking"}\n> ${esc(noShowText(name), 400)}\nIf they do not rebook, a second draft comes here in two days.`;
  }
  return `${head}\n${OUTCOMES.find((x) => x.id === o)!.note.replace("{name}", esc(name || "this prospect", 80))}`;
}

export function renderNoShowSecond(n: { name?: string | null; phone?: string | null }): string {
  const link = waDraftLink(n.phone, noShowSecondText(n.name));
  return `*${esc(n.name || "A prospect", 80)} has not rebooked* since missing the call two days ago.\nLast message, from your WhatsApp: ${link ?? "no usable phone number"}\n> ${esc(noShowSecondText(n.name), 400)}\nAfter this the Sales Assistant leaves them to the nurture sequence.`;
}

export function nudgeText(n: Nudge): string {
  const who = first(n.contact);
  if (n.stage === "d2") return `Hi ${who}, did you get a chance to look at the plan for ${n.business}? Happy to answer anything.`;
  if (n.stage === "d5") return `Hi ${who}, one quick thought on the plan for ${n.business}${n.audit_first ? `: "${n.audit_first}" is the quickest fix to start with` : ""}. Would a 15-minute call this week help? ${BOOKING_LINK}`;
  return `Hi ${who}, a last check on the plan for ${n.business}. If the timing is not right, no problem; just let me know and I will not follow up again.`;
}

export function renderNudge(n: Nudge): string {
  const day = n.stage === "d2" ? "Day 2" : n.stage === "d5" ? "Day 5" : "Day 10, last";
  const opens = n.opens ? `opened ${n.opens} time${n.opens === 1 ? "" : "s"}${n.last_opened_at ? `, last ${istTime(n.last_opened_at)}` : ""}` : "not opened yet";
  const hot = (n.opens || 0) > 2 ? "\nOpened more than twice with no reply: a call from you may land better than a message." : "";
  return `*Proposal follow-up, ${day}: ${esc(n.business, 80)}* · ${opens}${hot}\nSuggested message, send it yourself:\n> ${esc(nudgeText(n), 500)}\nProposal: https://falkanmedia.com/proposal?id=${esc(n.token, 40)}${n.stage === "d10" ? "\nAfter today it is marked no response unless they reply." : ""}`;
}

export function renderPipeline(p: Pipeline): string {
  const bits = [
    `${p.calls_tomorrow} call${p.calls_tomorrow === 1 ? "" : "s"} tomorrow (${p.calls_upcoming} booked ahead)`,
    `${p.proposals_waiting} proposal${p.proposals_waiting === 1 ? "" : "s"} waiting for a reply`,
    `${p.proposal_drafts} draft${p.proposal_drafts === 1 ? "" : "s"} to approve`,
    `${p.won_this_month} won this month`,
  ];
  const overdue = p.awaiting_outcome ? `\n${p.awaiting_outcome} past call${p.awaiting_outcome === 1 ? "" : "s"} without an outcome. Tap it on the call check, or tell me in chat.` : "";
  return `*Sales today:* ${bits.join(" · ")}${overdue}`;
}
