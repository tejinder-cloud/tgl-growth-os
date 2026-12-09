// services/tgl-ops/src/agents/falkan-outreach/plan.ts
// What Falkan's sender does next, decided without touching Gmail or the database (pure, tested offline).
// One email per run. Follow-ups that are due go first, then new businesses in the Scout's score order.
// Sends only Monday to Saturday, 10:30 to 17:30 India time, and never past the inbox's warm-up cap for the day.
import { inboxCap, type InboxRow } from "../gmail/pool.js";
import { GAP_DAYS, TOUCHES, type FalkanProspect } from "./messages.js";

export interface OutreachRow {
  state: "active" | "done" | "replied" | "bounced" | "stopped";
  step: number;
  inbox?: string | null;
  thread_id?: string | null;
  rfc_message_id?: string | null;
  next_due?: string | null;
}

export interface StateProspect extends FalkanProspect {
  blocked: boolean;
  outreach: OutreachRow | null;
}

export interface FalkanState {
  prospects: StateProspect[];
  sent_today: Record<string, number>;
  /** When each inbox last sent (ISO time). */
  last_sent?: Record<string, string>;
}

/** Minutes to leave between two emails from one inbox, so a day's emails spread over the window. */
export function spacingMinutes(cap: number): number {
  if (cap <= 0) return Infinity;
  return Math.min(90, Math.floor((WINDOW.to - WINDOW.from) / cap));
}

export type Decision =
  | { kind: "send"; prospect: StateProspect; touch: number; inbox: string; nextDue: string | null }
  | { kind: "wait"; reason: string };

/** IST date (YYYY-MM-DD) and minutes past midnight, plus the IST weekday (0 Sunday). */
export function istClock(now: Date): { date: string; minutes: number; weekday: number } {
  const t = new Date(now.getTime() + 330 * 60_000);
  return { date: t.toISOString().slice(0, 10), minutes: t.getUTCHours() * 60 + t.getUTCMinutes(), weekday: t.getUTCDay() };
}

export const WINDOW = { from: 10 * 60 + 30, to: 17 * 60 + 30 };

export function inWindow(now: Date): boolean {
  const c = istClock(now);
  return c.weekday !== 0 && c.minutes >= WINDOW.from && c.minutes < WINDOW.to;
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function decide(state: FalkanState, inboxes: InboxRow[], now: Date): Decision {
  if (!inWindow(now)) return { kind: "wait", reason: "outside the sending window (Mon to Sat, 10:30 to 17:30 IST)" };
  const today = istClock(now).date;
  const rested = (i: InboxRow) => {
    const last = state.last_sent?.[i.email];
    return !last || now.getTime() - Date.parse(last) >= spacingMinutes(inboxCap(i, today)) * 60_000;
  };
  const room = (i: InboxRow) => i.status === "active" && inboxCap(i, today) - (state.sent_today[i.email] || 0) > 0;
  if (inboxes.some(room) && !inboxes.some((i) => room(i) && rested(i))) return { kind: "wait", reason: "spacing emails out across the day" };
  const inbox = inboxes.find((i) => room(i) && rested(i));
  if (!inbox) {
    const live = inboxes.filter((i) => i.status === "active");
    return { kind: "wait", reason: live.length ? "today's warm-up limit is reached" : "no sending inbox is connected" };
  }
  const usable = state.prospects.filter((p) => !p.blocked && EMAIL.test(p.email));
  // 1. Follow-ups due today or earlier, oldest first, from the inbox that started the thread.
  const due = usable
    .filter((p) => p.outreach?.state === "active" && p.outreach.step >= 1 && p.outreach.step < TOUCHES && p.outreach.next_due && p.outreach.next_due <= today)
    .sort((a, b) => String(a.outreach!.next_due).localeCompare(String(b.outreach!.next_due)));
  for (const p of due) {
    const same = p.outreach!.inbox ? inboxes.find((i) => i.email === p.outreach!.inbox) : inbox;
    if (!same || !room(same) || !rested(same)) continue;
    const touch = p.outreach!.step + 1;
    const gap = GAP_DAYS[touch - 1];
    return { kind: "send", prospect: p, touch, inbox: same.email, nextDue: gap === null ? null : addDays(today, gap) };
  }
  // 2. A business not yet written to. One email address is written to once, even if two pages share it.
  const used = new Set(usable.filter((p) => p.outreach).map((p) => p.email));
  const fresh = usable.find((p) => !p.outreach && !used.has(p.email));
  if (fresh) return { kind: "send", prospect: fresh, touch: 1, inbox: inbox.email, nextDue: addDays(today, GAP_DAYS[0] as number) };
  return { kind: "wait", reason: "nothing is due: every business has been written to and no follow-up is due today" };
}
