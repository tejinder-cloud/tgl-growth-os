// services/tgl-ops/src/agents/prospect-researcher/hunter-limit.ts
// Notices when Hunter refuses every lookup because the plan's monthly allowance is used up (3 Dec 2026). The free
// plan gives 50 credits a month and one morning run uses them all; from 1 Dec every lookup came back 429 and nobody
// knew for three days. The researcher's behaviour does not change: it still saves owner-run businesses with a
// phone. This only makes the limit visible: one line on the dashboard each day it happens, one Slack alert a month.

export interface HunterTally {
  ok: number;
  limited: number;
}

let tally: HunterTally = { ok: 0, limited: 0 };

/** Called after every Hunter request with its HTTP status. */
export function noteHunterStatus(status: number): void {
  if (status === 429) tally.limited++;
  else if (status >= 200 && status < 300) tally.ok++;
}

export function hunterTally(): HunterTally {
  return { ...tally };
}

/** Called before the morning runs, so each day is judged on its own lookups. */
export function resetHunterTally(): void {
  tally = { ok: 0, limited: 0 };
}

/** Limited only when Hunter refused and never answered: one stray refusal on a working day is not a used-up plan. */
export function hunterUsedUp(t: HunterTally): boolean {
  return t.limited > 0 && t.ok === 0;
}

/** The dashboard line. It starts with "Hunter" so the dashboard can find it among the day's events. */
export const HUNTER_EVENT_SUMMARY =
  "Hunter refused every lookup today: its monthly allowance is used up, so no work emails could be found. Owner-run businesses with a phone are still saved.";

export function isHunterLimitSummary(summary: string): boolean {
  return /^Hunter refused every lookup/.test(summary || "");
}

/** The Slack alert, sent once a month. */
export function hunterAlertText(t: HunterTally): string {
  return `*Hunter has used up its monthly allowance.* It refused all ${t.limited} lookups this morning, so the researcher can only save owner-run businesses with a phone, not businesses with a work email. Nothing is broken. To get emails again before the allowance resets, upgrade the plan at hunter.io (Starter, 2,000 credits a month). This alert comes once a month.`;
}

/** The first day of the current month in India, as an ISO time. */
export function istMonthStart(now: Date): string {
  const ist = new Date(now.getTime() + 330 * 60_000);
  const startIst = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1);
  return new Date(startIst - 330 * 60_000).toISOString();
}

export interface HunterReportDeps {
  /** Whether a Hunter-limit event was already recorded since the given time. */
  recordedSince(sinceIso: string): Promise<boolean>;
  record(summary: string): Promise<void>;
  alert(text: string): Promise<void>;
}

/**
 * After the morning runs: when Hunter refused everything, record the dashboard line and, the first time this month,
 * alert Slack. Returns what it did, for the log and the tests.
 */
export async function reportHunterLimit(t: HunterTally, now: Date, deps: HunterReportDeps): Promise<"none" | "recorded" | "alerted"> {
  if (!hunterUsedUp(t)) return "none";
  let alreadyThisMonth = true;
  try {
    alreadyThisMonth = await deps.recordedSince(istMonthStart(now));
  } catch {
    alreadyThisMonth = true;
  }
  await deps.record(HUNTER_EVENT_SUMMARY).catch(() => {});
  if (alreadyThisMonth) return "recorded";
  await deps.alert(hunterAlertText(t)).catch(() => {});
  return "alerted";
}
