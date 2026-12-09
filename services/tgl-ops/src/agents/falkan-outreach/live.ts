// services/tgl-ops/src/agents/falkan-outreach/live.ts
// Falkan Media's cold email, live wiring (9 Dec 2026). Kept apart from The Growth Lab's outreach on purpose:
// its own inboxes (Falkan Media's tenant in outreach_inboxes), its own prospects (falkan.prospects in the Falkan
// database, read through server-only functions), and its own Slack channel for replies.
//
// FALKAN_OUTREACH_MODE decides what happens: "off" (default) sends nothing; "live" sends to prospects.
// A preview of the three emails can always be sent to the signed-in Architect (sendPreview), whatever the mode.
// Every reply and bounce stops that business's sequence and goes to FALKAN_OUTREACH_CHANNEL_ID.
import { buildMime, bouncedAddresses, getMessage, isBounceSender, listMessageIds, sendRaw } from "../gmail/gmail.js";
import { inboxTokenProvider, loadInboxes, type InboxRow } from "../gmail/pool.js";
import { renderTouch, toHtml, TOUCHES, type FalkanProspect } from "./messages.js";
import { decide, istClock, type FalkanState, type StateProspect } from "./plan.js";

// Falkan Media's existing row in public.tenants (created 31 Oct 2026); outreach_inboxes.tenant_id must point at it.
export const TENANT = (process.env.FALKAN_TENANT_ID || "t_92d588369775").trim();
export const SENDER_NAME = "Tejinder Singh, Falkan Media";

export function mode(env: NodeJS.ProcessEnv = process.env): "off" | "live" {
  return (env.FALKAN_OUTREACH_MODE || "").trim().toLowerCase() === "live" ? "live" : "off";
}

export function channel(env: NodeJS.ProcessEnv = process.env): string {
  return (env.FALKAN_OUTREACH_CHANNEL_ID || "").trim();
}

async function db() {
  const { getSupabase } = await import("../prospect-researcher/db.js");
  const sb = getSupabase();
  if (!sb) throw new Error("the Falkan database is not connected");
  return sb;
}

async function post(text: string): Promise<void> {
  const ch = channel();
  if (!ch) {
    console.warn("[Falkan outreach] FALKAN_OUTREACH_CHANNEL_ID is not set; not posted:", text.slice(0, 120));
    return;
  }
  const { postLine } = await import("../../lib/post.js");
  await postLine({ channel: ch, text, unfurl_links: false });
}

export async function loadState(): Promise<FalkanState> {
  const sb = await db();
  const { data, error } = await sb.rpc("falkan_outreach_state");
  if (error) throw new Error(`Falkan outreach state could not be read: ${error.message}`);
  const s = (data || {}) as FalkanState;
  return { prospects: (s.prospects || []) as StateProspect[], sent_today: s.sent_today || {}, last_sent: s.last_sent || {} };
}

export const loadFalkanInboxes = (): Promise<InboxRow[]> => loadInboxes(TENANT);

interface Sent {
  gmailId: string;
  threadId: string;
  rfcMessageId: string;
}

/** Sends one touch through one inbox. Follow-ups go into the first email's thread. */
async function sendTouch(inbox: string, to: string, p: FalkanProspect, n: number, thread?: { threadId?: string | null; rfcMessageId?: string | null }): Promise<Sent & { subject: string; text: string }> {
  const token = await inboxTokenProvider(inbox)();
  if (!token) throw new Error(`${inbox} is not signed in: connect it at /book/inbox/connect?email=${inbox}`);
  const t = renderTouch(n, p);
  const headers: Record<string, string> = { "List-Unsubscribe": `<mailto:${inbox}?subject=unsubscribe>` };
  if (thread?.rfcMessageId) {
    headers["In-Reply-To"] = thread.rfcMessageId;
    headers["References"] = thread.rfcMessageId;
  }
  const raw = buildMime({ from: `${SENDER_NAME} <${inbox}>`, to, subject: t.subject, text: t.text, html: toHtml(t.text), headers });
  const sent = await sendRaw(token, raw, fetch, thread?.threadId || undefined);
  let rfcMessageId = "";
  try {
    rfcMessageId = (await getMessage(token, sent.id)).messageId;
  } catch {
    /* threading still works through threadId */
  }
  return { gmailId: sent.id, threadId: sent.threadId, rfcMessageId, subject: t.subject, text: t.text };
}

async function record(p: StateProspect, n: number, inbox: string, to: string, s: Sent & { subject: string; text: string }, nextDue: string | null, test: boolean): Promise<void> {
  const sb = await db();
  const { error } = await sb.rpc("falkan_outreach_record", {
    p_prospect: p.id, p_step: n, p_inbox: inbox, p_to: to, p_subject: s.subject, p_body: s.text,
    p_gmail_id: s.gmailId, p_thread_id: s.threadId, p_rfc_message_id: s.rfcMessageId || null, p_next_due: nextDue, p_test: test,
  });
  if (error) throw new Error(`the send could not be recorded: ${error.message}`);
}

/** One run of the sender (every 10 minutes): at most one email. Returns what it did, in a line. */
export async function runFalkanSend(now = new Date(), env: NodeJS.ProcessEnv = process.env): Promise<string> {
  if (mode(env) !== "live") return "off (FALKAN_OUTREACH_MODE is not live)";
  const [state, inboxes] = await Promise.all([loadState(), loadFalkanInboxes()]);
  const d = decide(state, inboxes, now);
  if (d.kind === "wait") return `waiting: ${d.reason}`;
  const o = d.prospect.outreach;
  try {
    const sent = await sendTouch(d.inbox, d.prospect.email, d.prospect, d.touch, o ? { threadId: o.thread_id, rfcMessageId: o.rfc_message_id } : undefined);
    await record(d.prospect, d.touch, d.inbox, d.prospect.email, sent, d.nextDue, false);
    return `sent email ${d.touch} of ${TOUCHES} to ${d.prospect.name}`;
  } catch (err) {
    const msg = (err as Error).message;
    await post(`Falkan outreach could not send email ${d.touch} to ${d.prospect.name} (${d.prospect.email}): ${msg}`).catch(() => {});
    throw err;
  }
}

/** Sends all three emails for one prospect to the Architect's own address, marked as a preview. Recorded as tests. */
export async function sendPreview(to: string): Promise<{ inbox: string; prospect: string; sent: number }> {
  const [state, inboxes] = await Promise.all([loadState(), loadFalkanInboxes()]);
  const inbox = inboxes.find((i) => i.status === "active");
  if (!inbox) throw new Error("no Falkan sending inbox is connected yet");
  const p = state.prospects.find((x) => !x.blocked && x.opening) || state.prospects.find((x) => !x.blocked);
  if (!p) throw new Error("there is no prospect with an email to preview");
  let thread: { threadId?: string; rfcMessageId?: string } | undefined;
  for (let n = 1; n <= TOUCHES; n++) {
    const s = await sendTouch(inbox.email, to, p, n, thread);
    await record(p, n, inbox.email, to, s, null, true);
    thread = { threadId: s.threadId, rfcMessageId: s.rfcMessageId };
  }
  return { inbox: inbox.email, prospect: p.name, sent: TOUCHES };
}

// --- Replies and bounces ---------------------------------------------------------------------------------

const seen = new Set<string>();

/** The reply's own words: lines before the quoted original. */
export function replyExcerpt(text: string, max = 400): string {
  const lines: string[] = [];
  for (const line of String(text || "").split(/\r?\n/)) {
    if (/^>/.test(line) || /^On .+wrote:\s*$/.test(line.trim()) || /^-{2,}\s*Original Message/i.test(line)) break;
    lines.push(line);
  }
  const t = lines.join(" ").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

export function gmailLink(inbox: string, threadId: string): string {
  return `https://mail.google.com/mail/u/?authuser=${encodeURIComponent(inbox)}#all/${threadId}`;
}

async function stop(prospectId: string, state: "replied" | "bounced", reason: string, messageId: string): Promise<boolean> {
  const sb = await db();
  const { data, error } = await sb.rpc("falkan_outreach_stop", { p_prospect: prospectId, p_state: state, p_reason: reason, p_message_id: messageId });
  if (error) throw new Error(`the sequence could not be stopped: ${error.message}`);
  return data === true;
}

/** Every 10 minutes: reads the last 7 days of each Falkan inbox for replies and bounces from prospects. */
export async function runFalkanPoll(): Promise<string> {
  const inboxes = (await loadFalkanInboxes()).filter((i) => i.status === "active");
  if (!inboxes.length) return "no Falkan inbox connected";
  const state = await loadState();
  const byEmail = new Map<string, StateProspect>();
  const byThread = new Map<string, StateProspect>();
  for (const p of state.prospects) {
    if (!p.outreach) continue;
    byEmail.set(p.email, p);
    if (p.outreach.thread_id) byThread.set(p.outreach.thread_id, p);
  }
  let replies = 0;
  let bounces = 0;
  for (const inbox of inboxes) {
    const token = await inboxTokenProvider(inbox.email)();
    if (!token) continue;
    for (const id of await listMessageIds(token, "in:inbox newer_than:7d -from:me", fetch, 50)) {
      if (seen.has(id)) continue;
      const m = await getMessage(token, id);
      seen.add(id);
      if (isBounceSender(m.from)) {
        for (const addr of bouncedAddresses(m.text, inbox.email)) {
          const p = byEmail.get(addr);
          if (p && (await stop(p.id, "bounced", "Delivery failed", m.id))) {
            bounces++;
            await post(`Bounced: ${p.name} (${addr}). Their sequence has stopped; this address will not be written to again.`);
          }
        }
        continue;
      }
      const p = byEmail.get(m.from.toLowerCase()) || byThread.get(m.threadId);
      if (!p) continue;
      if (m.automated) {
        await post(`Automatic reply from ${p.name} (${m.from}), for example an out-of-office. The sequence continues. ${gmailLink(inbox.email, m.threadId)}`);
        continue;
      }
      if (await stop(p.id, "replied", "Replied", m.id)) {
        replies++;
        const words = replyExcerpt(m.text);
        await post(`Reply from ${p.name} (${m.from})${p.city ? `, ${p.city}` : ""}:\n> ${words || "(no text)"}\nTheir follow-ups have stopped. Reply from ${inbox.email}: ${gmailLink(inbox.email, m.threadId)}`);
      }
    }
  }
  return `checked ${inboxes.length} inbox(es): ${replies} new replies, ${bounces} bounces`;
}

/** 18:05 IST, Monday to Saturday: one line on the day. */
export async function postFalkanDaily(now = new Date()): Promise<string> {
  const state = await loadState();
  const today = istClock(now).date;
  const sentToday = Object.values(state.sent_today).reduce((a, b) => a + b, 0);
  const rows = state.prospects.filter((p) => !p.blocked);
  const count = (s: string) => rows.filter((p) => p.outreach?.state === s).length;
  const notYet = rows.filter((p) => !p.outreach).length;
  const line = `Falkan outreach, ${today}: ${sentToday} emails sent today. In total: ${count("replied")} replied, ${count("bounced")} bounced, ${count("active")} in follow-up, ${count("done")} finished with no reply, ${notYet} not yet written to.${mode() === "live" ? "" : " Sending is switched off."}`;
  await post(line);
  return line;
}
