// services/tgl-ops/src/agents/falkan-sales/live.ts
// Falkan Media Sales Assistant, live wiring (9 Dec 2026). Reads the Falkan database through server-only
// functions (falkan_sales_due, falkan_sales_mark, falkan_sales_outcome, falkan_sales_pipeline) and posts to
// FALKAN_SALES_CHANNEL_ID (#falkanmedia-sales). Every item is marked once posted, so a rerun never repeats it.
// It never messages a prospect: no-show and proposal follow-ups are drafts Tejinder sends from his own WhatsApp.
import { isOutcome, outcomeLine, renderBrief, renderCheck, renderNoShowSecond, renderNudge, renderPipeline, type BriefBooking, type CheckBooking, type Nudge, type Pipeline } from "./messages.js";

export function channel(env: NodeJS.ProcessEnv = process.env): string {
  return (env.FALKAN_SALES_CHANNEL_ID || "").trim();
}

async function db() {
  const { getSupabase } = await import("../prospect-researcher/db.js");
  const sb = getSupabase();
  if (!sb) throw new Error("the Falkan database is not connected");
  return sb;
}

async function postText(text: string): Promise<boolean> {
  const ch = channel();
  if (!ch) { console.warn("[Falkan sales] FALKAN_SALES_CHANNEL_ID is not set; not posted:", text.slice(0, 120)); return false; }
  const { postLine } = await import("../../lib/post.js");
  await postLine({ channel: ch, text, unfurl_links: false });
  return true;
}

async function postBlocks(text: string, blocks: any[]): Promise<boolean> {
  const ch = channel();
  if (!ch) { console.warn("[Falkan sales] FALKAN_SALES_CHANNEL_ID is not set; not posted:", text.slice(0, 120)); return false; }
  const { slackClient } = await import("../../lib/slack-client.js");
  await slackClient.chat.postMessage({ channel: ch, text, blocks, unfurl_links: false });
  return true;
}

async function mark(kind: string, ref: string): Promise<void> {
  const sb = await db();
  const { error } = await sb.rpc("falkan_sales_mark", { p_kind: kind, p_ref: ref });
  if (error) throw new Error(`could not record ${kind} ${ref}: ${error.message}`);
}

/** Every 5 minutes: briefs an hour before calls, checks after them, the second no-show draft, proposal nudges. */
export async function runSalesTick(): Promise<string> {
  if (!channel()) return "FALKAN_SALES_CHANNEL_ID is not set; nothing posted";
  const sb = await db();
  const { data, error } = await sb.rpc("falkan_sales_due");
  if (error) throw new Error(`Sales Assistant could not read what is due: ${error.message}`);
  const due = (data || {}) as { briefs?: BriefBooking[]; checks?: CheckBooking[]; noshow2?: { id: number; name?: string; phone?: string }[]; nudges?: Nudge[] };
  let n = 0;
  for (const b of due.briefs || []) { if (await postText(renderBrief(b))) { await mark("brief", String(b.id)); n++; } }
  for (const b of due.checks || []) { const c = renderCheck(b); if (await postBlocks(c.text, c.blocks)) { await mark("check", String(b.id)); n++; } }
  for (const b of due.noshow2 || []) { if (await postText(renderNoShowSecond(b))) { await mark("noshow2", String(b.id)); n++; } }
  // Proposal nudges are posted during working hours only.
  const hourIST = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hour12: false }).format(new Date()));
  if (hourIST >= 10 && hourIST < 19) {
    for (const p of due.nudges || []) { if (await postText(renderNudge(p))) { await mark(`nudge_${p.stage}`, p.token); n++; } }
  }
  return `${n} item${n === 1 ? "" : "s"} posted`;
}

/** Evening line, Monday to Saturday. */
export async function postSalesDaily(): Promise<string> {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const sb = await db();
  const { data: first } = await sb.rpc("falkan_sales_mark", { p_kind: "daily", p_ref: day });
  if (!first) return "already posted today";
  const { data, error } = await sb.rpc("falkan_sales_pipeline");
  if (error) throw new Error(`Sales Assistant could not read the pipeline: ${error.message}`);
  await postText(renderPipeline(data as Pipeline));
  return "posted";
}

export const isSalesAction = (actionId: unknown): boolean => typeof actionId === "string" && actionId.startsWith("fsales_");

/** A tap on the call check: record the outcome, replace the buttons with the result, post what comes next. */
export async function handleSalesAction(payload: any, action: any): Promise<void> {
  const outcome = String(action.action_id).slice("fsales_".length);
  const bookingId = Number(action.value);
  if (!isOutcome(outcome) || !Number.isInteger(bookingId) || bookingId <= 0) return;
  const { getActorDisplayName, slackClient } = await import("../../lib/slack-client.js");
  const by = await getActorDisplayName(payload.user).catch(() => payload.user?.name || "someone");
  const sb = await db();
  const { data, error } = await sb.rpc("falkan_sales_outcome", { p_booking: bookingId, p_outcome: outcome, p_by: by });
  if (error || !data?.ok) { console.error("[Falkan sales] outcome not recorded", error?.message || data); return; }
  const text = outcomeLine(outcome, data.name, by, data.phone);
  const ch = payload.channel?.id, ts = payload.message?.ts;
  if (ch && ts) {
    await slackClient.chat.update({ channel: ch, ts, text, blocks: [{ type: "section", text: { type: "mrkdwn", text } }] });
  } else {
    await postText(text);
  }
}
