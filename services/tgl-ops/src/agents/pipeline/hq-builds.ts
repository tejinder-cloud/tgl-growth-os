// services/tgl-ops/src/agents/pipeline/hq-builds.ts
// Build progress for HQ (9 Dec 2026): for every build board, the same percentage that board shows, and whether the
// build is on time, behind or ahead.
//
// One schedule rule for every build: compare build days finished with build days the plan put before today.
//   - Plans with a date on every day (My LabOS, BrandIn30): the days dated before today.
//   - Plans with a start and a target date (Growth OS outreach, Falkan Media): the share of the time gone, times
//     the number of days. Falkan's board has no dates; its plan is read as one build day a day from 30 Nov 2026.
//   - Plans with no dates (TrueVisible): percentage only.
// Every source is read on its own with a time limit, so one that fails shows "could not be read" and nothing else.
import { BUILD_PLAN, type BuildPlan } from "./build-plan.js";
import { summarize } from "./build-view.js";
import { istDate } from "./live-view.js";
import { TRUEVISIBLE, areaProgress, type ProductArea } from "./products.js";

export type BuildKey = "tgl" | "truevisible" | "falkan" | "mylabos_outreach" | "mylabos_onboarding" | "brandin30";

export interface BuildStatus {
  key: BuildKey;
  /** The headline percentage the build board itself shows. */
  percent: number | null;
  /** What the percentage counts, e.g. "43 of 44 tasks". */
  basis?: string;
  daysDone?: number;
  totalDays?: number;
  /** Build days the plan put before today; null when the plan has no dates. */
  planned?: number | null;
  /** Shown under the status when the rule needed an assumption. */
  note?: string;
  error?: string;
}

/** Day totals as returned by the database functions hq_build_status (My LabOS) and hq_falkan_build (Falkan). */
export interface DayTotals {
  days: number;
  done_days: number;
  /** Days dated before today (dated plans only). */
  due_days?: number;
  tasks: number;
  tasks_done: number;
}

const DAY = 86_400_000;
const dayNum = (d: string) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAY);
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

/** Build days a plan running from start to end (inclusive) puts before today. */
export function plannedByToday(start: string, end: string, totalDays: number, today: string): number {
  const span = dayNum(end) - dayNum(start) + 1;
  const gone = dayNum(today) - dayNum(start);
  if (span <= 0) return totalDays;
  return Math.max(0, Math.min(totalDays, Math.floor((totalDays * gone) / span)));
}

export type Tone = "good" | "warn" | "bad" | "";

/** "On time", "Behind by 2 build days", "Ahead by 1 build day", "Finished" or "No dates in the plan". */
export function scheduleLabel(s: BuildStatus): { label: string; tone: Tone } {
  if (s.error) return { label: "Could not be read just now", tone: "" };
  if (s.totalDays && s.daysDone !== undefined && s.daysDone >= s.totalDays) return { label: "Finished", tone: "good" };
  if (s.percent === 100) return { label: "Finished", tone: "good" };
  if (s.planned === null || s.planned === undefined || s.daysDone === undefined) return { label: "No dates in the plan", tone: "" };
  const diff = s.daysDone - s.planned;
  const n = (k: number) => `${k} build day${k === 1 ? "" : "s"}`;
  if (diff === 0) return { label: "On time", tone: "good" };
  if (diff > 0) return { label: `Ahead by ${n(diff)}`, tone: "good" };
  return { label: `Behind by ${n(-diff)}`, tone: -diff >= 3 ? "bad" : "warn" };
}

/** Growth OS's own outreach build (build-plan.ts), the same numbers /pipeline/build shows. Pure. */
export function tglStatus(plan: BuildPlan, now: Date): BuildStatus {
  const s = summarize(plan, now);
  return {
    key: "tgl",
    percent: s.percent,
    basis: `${s.done} of ${s.total} tasks`,
    daysDone: s.daysDone,
    totalDays: s.totalDays,
    planned: plannedByToday(plan.start, plan.goLive, plan.totalDays, istDate(now)),
  };
}

/** TrueVisible's milestones (products.ts): no dates, so percentage only. Pure. */
export function areaStatus(key: BuildKey, a: ProductArea): BuildStatus {
  const p = areaProgress(a);
  return { key, percent: p.percent, basis: `${p.done} of ${p.total} milestones`, planned: null };
}

/** Falkan's plan: 30 build days, read as one a day from this date (the board itself carries no dates). */
export const FALKAN_START = "2026-11-30";

/** Falkan's board shows tasks done out of all tasks. Pure. */
export function falkanStatus(t: DayTotals, today: string): BuildStatus {
  const end = new Date((dayNum(FALKAN_START) + t.days - 1) * DAY).toISOString().slice(0, 10);
  return {
    key: "falkan",
    percent: pct(t.tasks_done, t.tasks),
    basis: `${t.tasks_done} of ${t.tasks} tasks`,
    daysDone: t.done_days,
    totalDays: t.days,
    planned: plannedByToday(FALKAN_START, end, t.days, today),
    note: "The board has no dates: read as one build day a day from 30 Nov",
  };
}

/** My LabOS builds show tasks done; BrandIn30's board shows build days done. Pure. */
export function datedStatus(key: BuildKey, t: DayTotals): BuildStatus {
  const byDays = key === "brandin30";
  return {
    key,
    percent: byDays ? pct(t.done_days, t.days) : pct(t.tasks_done, t.tasks),
    basis: byDays ? `${t.done_days} of ${t.days} build days` : `${t.tasks_done} of ${t.tasks} tasks`,
    daysDone: t.done_days,
    totalDays: t.days,
    planned: t.due_days ?? null,
  };
}

// --- Reading the sources -------------------------------------------------------------------------------

const LIMIT_MS = 5000;

function withLimit<T>(p: Promise<T>, ms = LIMIT_MS): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timed out")), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

function isTotals(x: any): x is DayTotals {
  return x && typeof x === "object" && Number.isFinite(Number(x.days)) && Number.isFinite(Number(x.tasks));
}

function num(x: any): DayTotals {
  return { days: Number(x.days) || 0, done_days: Number(x.done_days) || 0, due_days: x.due_days === undefined || x.due_days === null ? undefined : Number(x.due_days), tasks: Number(x.tasks) || 0, tasks_done: Number(x.tasks_done) || 0 };
}

export interface HqSources {
  falkan: () => Promise<unknown>;
  mylabos: () => Promise<unknown>;
}

const defaultSources: HqSources = {
  falkan: async () => {
    const { getSupabase } = await import("../prospect-researcher/db.js");
    const sb = getSupabase();
    if (!sb) throw new Error("database not connected");
    const { data, error } = await sb.rpc("hq_falkan_build");
    if (error) throw new Error(error.message);
    return data;
  },
  mylabos: async () => {
    const url = process.env.MYLABOS_SUPABASE_URL || "https://dvuhgeiedujgrzytjtli.supabase.co";
    const key = process.env.MYLABOS_SUPABASE_KEY || "";
    if (!key) throw new Error("MYLABOS_SUPABASE_KEY is not set");
    const res = await fetch(`${url}/rest/v1/rpc/hq_build_status`, { method: "POST", headers: { apikey: key, "content-type": "application/json" }, body: "{}" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  },
};
let sources: HqSources = defaultSources;
export function setHqSourcesForTests(s: HqSources | null): void {
  sources = s || defaultSources;
}

/** Every build's status. Never throws: a source that fails gives its builds an error. */
export async function loadBuilds(now = new Date()): Promise<Record<BuildKey, BuildStatus>> {
  const today = istDate(now);
  const failed = (key: BuildKey, e: unknown): BuildStatus => ({ key, percent: null, error: (e as Error)?.message || "failed" });
  const [falkan, mylabos] = await Promise.allSettled([withLimit(sources.falkan()), withLimit(sources.mylabos())]);

  let f: BuildStatus;
  if (falkan.status === "fulfilled" && isTotals(falkan.value)) f = falkanStatus(num(falkan.value), today);
  else f = failed("falkan", falkan.status === "rejected" ? falkan.reason : new Error("no data"));
  if (f.error) console.warn("[HQ] Falkan build could not be read:", f.error);

  const m = mylabos.status === "fulfilled" ? (mylabos.value as any) : null;
  const pick = (key: "mylabos_outreach" | "mylabos_onboarding" | "brandin30"): BuildStatus => {
    if (m && isTotals(m[key])) return datedStatus(key, num(m[key]));
    const err = mylabos.status === "rejected" ? mylabos.reason : new Error("no data");
    return failed(key, err);
  };
  const lab = { mylabos_outreach: pick("mylabos_outreach"), mylabos_onboarding: pick("mylabos_onboarding"), brandin30: pick("brandin30") };
  if (lab.brandin30.error) console.warn("[HQ] My LabOS and BrandIn30 builds could not be read:", lab.brandin30.error);

  return { tgl: tglStatus(BUILD_PLAN, now), truevisible: areaStatus("truevisible", TRUEVISIBLE), falkan: f, ...lab };
}
