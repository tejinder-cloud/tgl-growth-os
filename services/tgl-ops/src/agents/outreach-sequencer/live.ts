// services/tgl-ops/src/agents/outreach-sequencer/live.ts
// Composition root for the Outreach Sequencer (PLAN-D10b). The modules from PR #104 (worker, execute, reply,
// templates, ghl, store, onepager) are ports-and-rules code with no I/O of their own. This file connects them to
// the real world: Supabase prospects, email (this service's own provider when OUTREACH_EMAIL_VIA=resend, otherwise
// GHL), WhatsApp through GHL only when GHL_WA_PHONE_ID is set, the short-form audit
// engine, Supabase Storage for the one-pager, Slack, and the templates in agents/outreach-sequencer/templates.
//
// Safety: everything stays dry-run until OUTREACH_LIVE=1 (enforced in worker.ts runTick). A dry run never contacts
// a sender and never advances a sequence. This file adds no send path of its own.
//
// Environment read here:
//   OUTREACH_LIVE                 "1" sends for real; anything else is a dry run (worker.ts)
//   GHL_WA_PHONE_ID               when set, WhatsApp touches go out on WhatsApp; unset, they fall back to email
//   GHL_API_KEY, GHL_LOCATION_ID  GHL access (ghl.ts); required only when live and GHL carries a channel
//   OUTREACH_EMAIL_VIA            "resend": email touches leave from this service (email.ts lists its variables)
//   OUTREACH_BOOKING_LINK         fills {{booking_link}} when a template uses it
//   OUTREACH_SENDER_NAME          sender sign-off passed to the renderer (default "The Growth Lab")
//   OUTREACH_TEMPLATES_DIR        override for agents/outreach-sequencer/templates (templates.ts)
//   OUTREACH_TEST_PROSPECT_ID     dry-run only: the first in-window tick of each IST day renders all five touches
//                                 for this prospect into logs/<date>/outreach-sequencer.md, with no sends and no writes
//   OUTREACH_LOG_DIR              override for the logs directory
//   OUTREACH_TICK_CRON            override for the tick schedule (default "30 9-16 * * *", IST, every day)
import fs from "node:fs";
import path from "node:path";
import { postLine } from "../../lib/post.js";
import { getSupabase } from "../prospect-researcher/db.js";
import { makeExecute, type ExecutorPorts, type ProspectView } from "./execute.js";
import { createResendSender, emailConfigIssues, fetchReceivedEmail, loadEmailConfig, type EmailSender } from "./email.js";
import { gmailFrom, liveGmailSender } from "../gmail/live.js";
import { createGmailSender } from "../gmail/gmail.js";
import { checkMailbox } from "./verify.js";
import { createPoolSender, fromFor, healthByInbox, inboxTokenProvider, lastInbox, loadInboxes, addressProblem, pauseInbox, poolCapacity, rampFrom, sentTodayByInbox, shouldPause } from "../gmail/pool.js";
import { createGhlClient, loadGhlConfig, type GhlClient } from "./ghl.js";
import { cleanBusinessName } from "./names.js";
import type { InboundDeps } from "./inbound.js";
import { domainOf, renderOnePagerPdf, runProspectAudit, uploadOnePager, type OnePagerProspect } from "./onepager.js";
import type { ReplyDeps } from "./reply.js";
import { SEQUENCE, TOTAL_TOUCHES, istDateKey, resolveChannel } from "./sequence.js";
import { createSupabaseStore, getOutreachState, type OutreachProspect, type ProspectStore } from "./store.js";
import { loadTemplates, makeTemplateRenderer, resolveTemplatesDir, type TemplateSet } from "./templates.js";
import type { AuditSummary, OutreachState, RenderedMessage } from "./types.js";
import { dailyCap, emailHealth, enrolRoom, firstEmailSlots, guardedCap, isLive, isSendWindow, runTick, type DueTouch, type TickPorts, type TickSummary, type TouchNumber } from "./worker.js";

export const DEFAULT_TICK_CRON = "30 9-16 * * *";
export const DEFAULT_SENDER_NAME = "The Growth Lab";

export function tickCron(env: NodeJS.ProcessEnv = process.env): string {
  return (env.OUTREACH_TICK_CRON || "").trim() || DEFAULT_TICK_CRON;
}

export function whatsappEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env.GHL_WA_PHONE_ID || "").trim() !== "";
}

// ---------------------------------------------------------------------------
// Prospect row -> executor view
// ---------------------------------------------------------------------------

type ViewWithWebsite = ProspectView & { website: string };

function categoryOf(p: OutreachProspect): string {
  const direct = (p as unknown as { category?: string }).category;
  if (typeof direct === "string" && direct.trim()) return direct;
  const fromSignals = (p.signals as unknown as { category?: unknown } | undefined)?.category;
  return typeof fromSignals === "string" ? fromSignals : "";
}

export function toView(p: OutreachProspect): ViewWithWebsite {
  const dm = p.decision_maker;
  return {
    id: p.id,
    // The name a message and the one-pager use: listing keywords removed (names.ts). The stored row is unchanged.
    company: cleanBusinessName(p.company),
    category: categoryOf(p),
    city: p.city,
    email: dm?.email || undefined,
    phone: dm?.phone || undefined,
    decisionMakerName: dm?.name || undefined,
    outreach: getOutreachState(p),
    website: p.website,
    status: p.status,
  };
}

function toOnePagerProspect(v: ViewWithWebsite): OnePagerProspect {
  return { company: v.company, website: v.website, category: v.category, city: v.city };
}

// ---------------------------------------------------------------------------
// Template preflight and the five-touch preview
// ---------------------------------------------------------------------------

/** Names of every {{placeholder}} used by any touch (body or subject). */
export function templatePlaceholders(set: TemplateSet): Set<string> {
  const found = new Set<string>();
  const re = /\{\{\s*([a-z_]+)\s*\}\}/g;
  for (const t of set.values()) {
    for (const text of [t.body, t.subject || ""]) {
      let m: RegExpExecArray | null;
      while ((m = re.exec(text)) !== null) found.add(m[1]);
    }
  }
  return found;
}

export interface PreviewResult {
  markdown: string;
  rendered: number;
  failures: number;
}

/**
 * Renders all five touches for one prospect exactly as the executor would (same channel resolution, same
 * template renderer) and formats them for the log. Pure: no I/O, no state change.
 */
export function renderSequencePreview(
  set: TemplateSet,
  view: ProspectView,
  audit: AuditSummary | undefined,
  opts: { senderName: string; bookingLink?: string; whatsappEnabled: boolean }
): PreviewResult {
  const render = makeTemplateRenderer(set, { bookingLink: opts.bookingLink });
  const lines: string[] = [];
  let rendered = 0;
  let failures = 0;

  for (const def of SEQUENCE) {
    const channel = resolveChannel(def.channel, { hasPhone: Boolean(view.phone), whatsappEnabled: opts.whatsappEnabled });
    if (def.whatsappOnly && channel !== "WhatsApp") {
      lines.push(`#### Touch ${def.n} of ${TOTAL_TOUCHES}: skipped (WhatsApp only; WhatsApp is unavailable)`, "");
      continue;
    }
    lines.push(`#### Touch ${def.n} of ${TOTAL_TOUCHES}: ${channel}, day ${def.offsetBusinessDays}`);
    try {
      const msg: RenderedMessage = render(def.n, channel, {
        company: view.company,
        category: view.category,
        city: view.city,
        decisionMakerName: view.decisionMakerName,
        audit,
        senderName: opts.senderName,
        email: view.email,
      });
      if (msg.subject) lines.push(`Subject: ${msg.subject}`);
      if (def.attachOnePager) lines.push("Attachment: prospect one-pager PDF (built and signed at send time, not uploaded in a preview)");
      lines.push("```", msg.text, "```");
      rendered++;
    } catch (err) {
      failures++;
      lines.push(`RENDER FAILED: ${(err as { message?: string })?.message || String(err)}`);
    }
    lines.push("");
  }

  return { markdown: lines.join("\n"), rendered, failures };
}

export function formatTickLog(now: Date, summary: TickSummary): string {
  const lines = [
    `### Tick ${now.toISOString()} (${summary.mode === "live" ? "LIVE" : "dry run"})`,
    `ran: ${summary.ran}${summary.reason ? ` (${summary.reason})` : ""} | due: ${summary.due} | sent today before tick: ${summary.sentToday} | cap: ${summary.cap} | deferred by cap: ${summary.deferredByCap}`,
  ];
  for (const o of summary.outcomes) {
    lines.push(
      `- ${o.item.company} (${o.item.prospectId}) touch ${o.item.touch} via ${o.item.channel}: ${o.result.status}${o.result.reason ? ` - ${o.result.reason}` : ""}${o.result.attachmentUrl ? " - one-pager attached" : ""}`
    );
  }
  lines.push("");
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Log sink: logs/<IST date>/outreach-sequencer.md
// ---------------------------------------------------------------------------

function findLogsRoot(env: NodeJS.ProcessEnv, cwd: string = process.cwd()): string {
  const override = (env.OUTREACH_LOG_DIR || "").trim();
  if (override) return path.resolve(cwd, override);
  for (const base of [cwd, path.resolve(cwd, ".."), path.resolve(cwd, "..", "..")]) {
    const candidate = path.join(base, "logs");
    if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) return candidate;
  }
  return path.join(cwd, "logs");
}

export function fileLogWriter(env: NodeJS.ProcessEnv = process.env): (dateKey: string, markdown: string) => Promise<void> {
  return async (dateKey, markdown) => {
    const dir = path.join(findLogsRoot(env), dateKey);
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, "outreach-sequencer.md");
    const header = fs.existsSync(file) ? "" : `# Outreach Sequencer ${dateKey}\n\n`;
    fs.appendFileSync(file, `${header}${markdown}\n`, "utf8");
  };
}

// ---------------------------------------------------------------------------
// Real-world adapters (defaults; every one is injectable for tests)
// ---------------------------------------------------------------------------

async function defaultAudit(p: OnePagerProspect): Promise<AuditSummary> {
  // Competitors, their counts and the weakest question come from the same run, filtered to names that read as a
  // business (competitors.ts). Nothing is estimated.
  const { summary } = await runProspectAudit(p);
  return summary;
}

async function defaultStoreOnePager(p: OnePagerProspect, summary: AuditSummary, env: NodeJS.ProcessEnv): Promise<string> {
  const pdf = renderOnePagerPdf(p, summary);
  const stored = await uploadOnePager(p.company || domainOf(p.website), pdf, env);
  return stored.path;
}

/** A 7-day signed link to a stored one-pager PDF. */
export async function signOnePagerPath(storagePath: string, env: NodeJS.ProcessEnv = process.env): Promise<string> {
  return defaultSignUrl(storagePath, env);
}

async function defaultSignUrl(storagePath: string, env: NodeJS.ProcessEnv): Promise<string> {
  const sb = getSupabase();
  if (!sb) throw new Error("Supabase is not configured; cannot sign one-pager URL");
  const bucket = (env.OUTREACH_ONEPAGER_BUCKET || "audit-onepagers").trim();
  const signed = await sb.storage.from(bucket).createSignedUrl(storagePath, 7 * 24 * 60 * 60);
  if (signed.error || !signed.data?.signedUrl) {
    throw new Error(`One-pager signed URL failed: ${signed.error?.message || "no url"}`);
  }
  return signed.data.signedUrl;
}

async function defaultAlert(text: string): Promise<unknown> {
  const { getAlertsChannel } = await import("../../lib/cron-wrapper.js");
  return postLine({ channel: getAlertsChannel(), text });
}

// ---------------------------------------------------------------------------
// Reply webhook dependencies
// ---------------------------------------------------------------------------

export interface WiringOptions {
  env?: NodeJS.ProcessEnv;
  now?: () => Date;
  store?: ProspectStore;
  /** Pass a client to use it. Omit to build one from GHL_API_KEY / GHL_LOCATION_ID on first use. */
  ghl?: GhlClient;
  /** Pass a sender to use it. Omit to build the Resend sender from the environment on first use. */
  emailSender?: EmailSender;
  /** fetch used by the default sender and the received-email reader. */
  fetchImpl?: typeof fetch;
}

/**
 * Dependencies for POST /outreach/ghl-reply. The store is always present. GHL annotation (tags, notes) is optional
 * in handleReply, so a missing GHL config logs a warning and the reply is still routed to the Sales Desk.
 */
export function buildReplyDeps(opts: WiringOptions = {}): ReplyDeps {
  const env = opts.env || process.env;
  let ghl: GhlClient | undefined = opts.ghl;
  if (!ghl) {
    try {
      ghl = createGhlClient(loadGhlConfig(env));
    } catch (err) {
      console.warn(`[Outreach] Reply handler running without GHL annotation: ${(err as Error).message}`);
    }
  }
  return { store: opts.store || createSupabaseStore(), ghl, now: opts.now, suggest: opts.store ? undefined : liveSuggest };
}

/**
 * Dependencies for POST /outreach/resend-events and the unsubscribe link. No GHL client is built when email runs
 * through this service: a reply must be handled even if GHL is not configured at all.
 */
export function buildInboundDeps(opts: WiringOptions = {}): InboundDeps {
  const env = opts.env || process.env;
  const cfg = loadEmailConfig(env);
  const fetchImpl = opts.fetchImpl || fetch;
  return {
    store: opts.store || createSupabaseStore(),
    ghl: opts.ghl,
    now: opts.now,
    fetchReceived: (id) => fetchReceivedEmail(id, cfg, fetchImpl),
    sender: opts.emailSender || (cfg.apiKey && cfg.from ? createResendSender(cfg, fetchImpl) : undefined),
    forwardTo: cfg.forwardTo,
    // Tests pass their own store; only the live wiring drafts replies in Slack.
    suggest: opts.store ? undefined : liveSuggest,
  };
}

// ---------------------------------------------------------------------------
// Runtime: the daily tick, the preview and the preflight
// ---------------------------------------------------------------------------

export interface RuntimeOptions extends WiringOptions {
  /** Loaded templates. Omit to read agents/outreach-sequencer/templates (throws if missing). */
  templates?: TemplateSet;
  alert?: (text: string) => Promise<unknown>;
  writeLog?: (dateKey: string, markdown: string) => Promise<void>;
  audit?: (p: OnePagerProspect) => Promise<AuditSummary>;
  /** Render and store the one-pager PDF; returns the storage path. */
  storeOnePager?: (p: OnePagerProspect, summary: AuditSummary) => Promise<string>;
  signUrl?: (storagePath: string) => Promise<string>;
}

export interface TickResult {
  /** Null when the tick did not run because of a preflight problem. */
  summary: TickSummary | null;
  issues: string[];
  previewed?: PreviewResult;
  /** Prospects whose sequence this tick started. */
  enrolled?: OutreachProspect[];
}

export interface OutreachRuntime {
  tick(): Promise<TickResult>;
  /** Render all five touches for one prospect without sending or saving anything. */
  preview(prospectId: string): Promise<PreviewResult>;
  /** Problems that would make a live send fail or render badly. Empty when clean. */
  preflight(): string[];
}

/**
 * Starts the sequence for prospects the Architect approved (status reviewed, door aeo, fit 65+, an email address).
 * At most `perDay` new prospects a day, counted by enrolled_at in IST, so new starts never crowd out follow-ups.
 * Touch 1 is due at once; the status moves to handed_to_outreach.
 */
export async function enrolNewProspects(store: ProspectStore, at: Date, perDay: number, roomIsFinal = false): Promise<OutreachProspect[]> {
  const today = istDateKey(at);
  const already = roomIsFinal ? 0 : (await store.loadSequenced()).filter((p) => {
    const s = getOutreachState(p);
    return s?.enrolled_at && istDateKey(new Date(s.enrolled_at)) === today;
  }).length;
  const room = Math.max(0, perDay - already);
  if (room === 0) return [];
  const picks = await store.loadEnrollable(room);
  const iso = at.toISOString();
  for (const p of picks) {
    const state: OutreachState = { state: "active", enrolled_at: iso, next_touch: 1, next_due_at: iso, touches: [] };
    await store.saveState(p.id, state, "handed_to_outreach");
  }
  return picks;
}

export function createOutreachRuntime(opts: RuntimeOptions = {}): OutreachRuntime {
  const env = opts.env || process.env;
  const now = opts.now || (() => new Date());
  const store = opts.store || createSupabaseStore();
  const templates = opts.templates || loadTemplates(resolveTemplatesDir(env));
  const alert = opts.alert || defaultAlert;
  const writeLog = opts.writeLog || fileLogWriter(env);
  const audit = opts.audit || defaultAudit;
  const storeOnePager = opts.storeOnePager || ((p, s) => defaultStoreOnePager(p, s, env));
  const signUrl = opts.signUrl || ((p) => defaultSignUrl(p, env));
  const senderName = (env.OUTREACH_SENDER_NAME || "").trim() || DEFAULT_SENDER_NAME;
  const bookingLink = (env.OUTREACH_BOOKING_LINK || "").trim() || undefined;
  const waOn = whatsappEnabled(env);
  const emailCfg = loadEmailConfig(env);
  const ownEmail = emailCfg.via !== "ghl";

  let senderCache: EmailSender | undefined = opts.emailSender;
  const emailSender = (): EmailSender => {
    if (!senderCache) senderCache = emailCfg.via === "gmail" || emailCfg.via === "pool" ? liveGmailSender(env, opts.fetchImpl || fetch) : createResendSender(emailCfg, opts.fetchImpl || fetch);
    return senderCache;
  };

  // The Gmail inbox pool (26 Nov 2026): rotation, warm-up limits, same inbox for a business's follow-ups.
  const pool = emailCfg.via === "pool";
  let heldAlerted = "";
  const poolSender = pool
    ? createPoolSender({
        inboxes: () => loadInboxes(),
        sentToday: async () => sentTodayByInbox(await store.loadSequenced(), istDateKey(now())),
        today: () => istDateKey(now()),
        previousFor: (id) => lastInbox(rows.get(id)),
        ramp: rampFrom(env),
        sendVia: (inbox, input) =>
          createGmailSender({ from: fromFor(inbox, env), publicUrl: emailCfg.publicUrl, unsubscribeSecret: emailCfg.unsubscribeSecret }, inboxTokenProvider(inbox, env, opts.fetchImpl || fetch), opts.fetchImpl || fetch).send(input),
      })
    : undefined;

  let ghlCache: GhlClient | undefined = opts.ghl;
  const ghl = (): GhlClient => {
    if (!ghlCache) ghlCache = createGhlClient(loadGhlConfig(env));
    return ghlCache;
  };

  // Rows read at the start of each tick, so the executor sees exactly what listDue saw.
  const rows = new Map<string, OutreachProspect>();
  const previewedToday = new Set<string>();

  async function refresh(): Promise<OutreachProspect[]> {
    const list = await store.loadSequenced();
    rows.clear();
    for (const r of list) rows.set(r.id, r);
    return list;
  }

  const executorPorts: ExecutorPorts = {
    now,
    senderName,
    // Real mail-server lookup only on the real network; tests that pass their own fetch never touch DNS.
    ...(ownEmail && !opts.emailSender && !opts.fetchImpl
      ? {
          // Domain first (free, instant), then the mailbox itself (Reoon, 26 Nov 2026).
          checkAddress: async (email: string) => {
            const domain = await addressProblem(email);
            if (domain) return { hold: domain, status: "no_mail_server" };
            const box = await checkMailbox(email, env);
            if (box.note) console.warn(`[Outreach] mailbox check for ${email}: ${box.note}`);
            return { hold: box.hold, status: box.status };
          },
        }
      : {}),
    whatsappEnabled: waOn,
    render: makeTemplateRenderer(templates, { bookingLink }),
    // The file templates quote the prospect's own audit from touch 1, so the audit is built first.
    auditEveryTouch: true,
    async loadProspect(id) {
      const row = rows.get(id) || (await refresh(), rows.get(id));
      return row ? toView(row) : null;
    },
    async saveState(id, state) {
      await store.saveState(id, state);
    },
    async buildOnePager(prospect) {
      const op = toOnePagerProspect(prospect as ViewWithWebsite);
      const summary = await audit(op);
      const storagePath = await storeOnePager(op, summary);
      return { audit: summary, path: storagePath };
    },
    async onSent({ prospect, touch, channel, message }) {
      const v = prospect as ViewWithWebsite;
      const lines = [`Outreach ${channel.toLowerCase()} sent: ${v.company}${v.email ? ` (${v.email})` : ""}, touch ${touch}.`];
      if (message.subject) lines.push(`Subject: ${message.subject}`);
      lines.push("", message.text);
      await postLine({ channel: (env.SALES_DESK_CHANNEL_ID || "#revenue").trim(), text: lines.join("\n"), unfurl_links: false, unfurl_media: false });
    },
    async onGuard({ prospect, touch, problems }) {
      await alert(`*Outreach email held: ${prospect.company}, touch ${touch}.* The last check found: ${problems.join("; ")}. Nothing was sent; the sequence is paused.`);
    },
    async runAudit(prospect) {
      return audit(toOnePagerProspect(prospect as ViewWithWebsite));
    },
    async storeOnePager(prospect, summary) {
      return storeOnePager(toOnePagerProspect(prospect as ViewWithWebsite), summary);
    },
    signOnePagerUrl: signUrl,
    async upsertContact(prospect, channel) {
      // Email from this service addresses the person directly; no GHL contact is created for it.
      if (ownEmail && channel === "Email") return "";
      const v = prospect as ViewWithWebsite;
      const res = await ghl().upsertContact({
        name: v.decisionMakerName,
        email: v.email,
        phone: v.phone,
        companyName: v.company,
        website: v.website,
        tags: ["tgl-outreach"],
      });
      return res.contactId;
    },
    async sendMessage(msg) {
      if (ownEmail && msg.channel === "Email") {
        if (!msg.toEmail) throw new Error("prospect has no work email");
        if (poolSender && !opts.emailSender) {
          const sent = await poolSender.send({
            prospectId: msg.prospectId,
            to: msg.toEmail,
            subject: msg.message.subject || "",
            text: msg.message.text,
            html: msg.message.html,
            attachmentUrl: msg.attachmentUrl,
            attachmentFilename: `${msg.company.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "your"}-ai-visibility-report.pdf`,
          });
          return { messageId: sent.messageId, via: "gmail" as const, inbox: sent.inbox };
        }
        const sent = await emailSender().send({
          prospectId: msg.prospectId,
          to: msg.toEmail,
          subject: msg.message.subject || "",
          text: msg.message.text,
          html: msg.message.html,
          attachmentUrl: msg.attachmentUrl,
          attachmentFilename: `${msg.company.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "your"}-ai-visibility-report.pdf`,
        });
        return { messageId: sent.messageId, via: emailCfg.via === "gmail" ? ("gmail" as const) : ("resend" as const) };
      }
      const res = await ghl().sendMessage({
        contactId: msg.contactId,
        channel: msg.channel,
        subject: msg.message.subject,
        html: msg.message.html,
        text: msg.message.text,
        attachmentUrls: msg.attachmentUrl ? [msg.attachmentUrl] : undefined,
      });
      return { messageId: res.messageId, via: "ghl" as const };
    },
  };

  const tickPorts: TickPorts = {
    now,
    env,
    async listDue(at) {
      const list = await refresh();
      const due: DueTouch[] = [];
      for (const r of list) {
        const s = getOutreachState(r);
        if (!s || s.state !== "active") continue;
        // Never due for a business the Architect rejected (replies from it are still routed).
        if (r.status === "rejected") continue;
        const def = SEQUENCE.find((t) => t.n === s.next_touch);
        if (!def) continue;
        if (new Date(s.next_due_at).getTime() > at.getTime()) continue;
        const channel = resolveChannel(def.channel, { hasPhone: Boolean(r.decision_maker?.phone), whatsappEnabled: waOn });
        due.push({
          prospectId: r.id,
          company: r.company,
          touch: def.n as TouchNumber,
          channel: channel === "WhatsApp" ? "whatsapp" : "email",
          dueAt: s.next_due_at,
        });
      }
      return due;
    },
    async countToday(at) {
      const today = istDateKey(at);
      const list = await store.loadSequenced();
      let count = 0;
      for (const r of list) {
        for (const t of getOutreachState(r)?.touches || []) {
          if (!t.dry_run && istDateKey(new Date(t.sent_at)) === today) count++;
        }
      }
      return count;
    },
    async countFirstToday(at) {
      const today = istDateKey(at);
      let count = 0;
      for (const r of await store.loadSequenced()) {
        for (const t of getOutreachState(r)?.touches || []) {
          if (!t.dry_run && t.n === 1 && istDateKey(new Date(t.sent_at)) === today) count++;
        }
      }
      return count;
    },
    execute: makeExecute(executorPorts),
    alert,
    ...(pool
      ? {
          // The pool's warm-up limits replace OUTREACH_DAILY_SEND_CAP; an inbox whose bounces climb pauses first.
          capFor: async (at: Date) => {
            const list = await store.loadSequenced();
            const health = healthByInbox(list, at);
            for (const i of await loadInboxes()) {
              if (i.status === "active" && health[i.email] && shouldPause(health[i.email])) {
                const why = `${health[i.email].bounced} bounces in ${health[i.email].sent} sends over 7 days`;
                await pauseInbox(i.email, why);
                await alert(`*Sending inbox paused: ${i.email}* ${why}. Its businesses wait; ask Claude to check the addresses before resuming it.`).catch(() => {});
              }
            }
            return poolCapacity(await loadInboxes(), istDateKey(at), rampFrom(env));
          },
        }
      : (env.OUTREACH_CAP_SCHEDULE || "").trim()
        ? {
            // The warm-up schedule with its safety rule: a step up waits until the last 7 days were clean.
            capFor: async (at: Date) => {
              const g = guardedCap(env, at, emailHealth(await store.loadSequenced(), at));
              const day = istDateKey(at);
              if (g.held && heldAlerted !== day) {
                heldAlerted = day;
                await alert(`*Daily email limit held at ${g.cap}* ${g.held}. The next step waits until the last 7 days are clean; check the bounced addresses on the board.`).catch(() => {});
              }
              return g.cap;
            },
          }
        : {}),
  };

  function preflight(): string[] {
    const issues: string[] = [];
    if (templatePlaceholders(templates).has("booking_link") && !bookingLink) {
      issues.push("a template uses {{booking_link}} but OUTREACH_BOOKING_LINK is not set");
    }
    if (isLive(env)) {
      if (ownEmail && !opts.emailSender) issues.push(...emailConfigIssues(emailCfg));
      if (emailCfg.via === "gmail" && !opts.emailSender && !gmailFrom(env)) issues.push("OUTREACH_EMAIL_VIA=gmail but BOOKING_CALENDAR_EMAIL is not set");
      // GHL is needed only for what it still carries: email when not moved, and WhatsApp when switched on.
      if (!ownEmail || waOn) {
        const cfg = loadGhlConfig(env);
        if (!cfg.apiKey || !cfg.locationId) issues.push("OUTREACH_LIVE=1 but GHL_API_KEY or GHL_LOCATION_ID is not set");
      }
    }
    return issues;
  }

  async function preview(prospectId: string): Promise<PreviewResult> {
    const pool = [...(await store.loadSequenced()), ...(await store.loadEnrollable(500))];
    const row = pool.find((r) => r.id === prospectId);
    if (!row) throw new Error(`Preview prospect ${prospectId} not found among sequenced or enrollable prospects`);
    const view = toView(row);
    // Use the stored audit when there is one; otherwise run the short-form audit once. Nothing is saved.
    const summary = view.outreach?.audit || (await audit(toOnePagerProspect(view)));
    const result = renderSequencePreview(templates, view, summary, { senderName, bookingLink, whatsappEnabled: waOn });
    const at = now();
    await writeLog(
      istDateKey(at),
      [
        `### Preview ${at.toISOString()} (dry run): ${view.company} (${view.id})`,
        `preview:${view.id} | audit run ${summary.audited_at.slice(0, 10)} | ${summary.mentions} of ${summary.total_queries} answers named the brand`,
        "",
        result.markdown,
      ].join("\n")
    );
    return result;
  }

  async function tick(): Promise<TickResult> {
    const issues = preflight();
    const at = now();
    const live = isLive(env);

    if (issues.length > 0) {
      console.warn(`[Outreach] Tick skipped, preflight failed: ${issues.join("; ")}`);
      if (live) await alert(`*Outreach tick skipped.* ${issues.join("; ")}. Nothing was sent.`);
    }

    const result: TickResult = { summary: null, issues };

    const testId = (env.OUTREACH_TEST_PROSPECT_ID || "").trim();
    const previewKey = `${istDateKey(at)}:${testId}`;
    if (testId && !live && isSendWindow(at) && !previewedToday.has(previewKey)) {
      previewedToday.add(previewKey);
      try {
        result.previewed = await preview(testId);
        console.log(`[Outreach] Preview for ${testId}: ${result.previewed.rendered} of ${TOTAL_TOUCHES} touches rendered, ${result.previewed.failures} failed`);
      } catch (err) {
        previewedToday.delete(previewKey);
        console.warn(`[Outreach] Preview failed: ${(err as Error).message}`);
      }
    }

    if (issues.length > 0) return result;

    // Enrol approved prospects first, so their touch 1 is due in this same tick. Live only: a dry run never
    // changes a prospect's status.
    if (live && isSendWindow(at)) {
      try {
        // Add only enough businesses to keep the first-email queue at its daily slots (30 Nov 2026), so nobody
        // waits a week behind follow-ups; the queue is the businesses enrolled whose first email has not gone.
        const waitingFirst = (await store.loadSequenced()).filter((p) => {
          const s = getOutreachState(p);
          return s?.state === "active" && s.next_touch === 1;
        }).length;
        const cap = tickPorts.capFor ? await tickPorts.capFor(at) : dailyCap(env, at);
        const slots = firstEmailSlots(env);
        const enrolled = await enrolNewProspects(store, at, slots > 0 ? enrolRoom(slots, waitingFirst, cap) : cap, slots > 0);
        for (const p of enrolled) {
          const { safely } = await import("../pipeline/live.js");
          await safely("in outreach", (pl) => pl.outreachStarted({ company: cleanBusinessName(p.company), name: p.decision_maker?.name, email: p.decision_maker?.email, city: p.city }, p.id));
        }
        if (enrolled.length > 0) {
          result.enrolled = enrolled;
          await writeLog(istDateKey(at), `### Enrolled ${at.toISOString()}\n${enrolled.map((p) => `- ${p.company} (${p.id})`).join("\n")}\n`);
        }
      } catch (err) {
        console.warn(`[Outreach] Enrolment failed: ${(err as Error).message}`);
        await alert(`*Outreach enrolment failed.* ${(err as Error).message}. Prospects already in a sequence are unaffected.`);
      }
    }

    const summary = await runTick(tickPorts);
    result.summary = summary;
    console.log(`[Outreach] Tick ${summary.mode}: ran=${summary.ran} reason=${summary.reason || "-"} due=${summary.due} outcomes=${summary.outcomes.length}`);
    if (summary.outcomes.length > 0 || summary.reason === "cap_reached") {
      await writeLog(istDateKey(at), formatTickLog(at, summary));
    }
    return result;
  }

  return { tick, preview, preflight };
}

/** Drafts a suggested reply in #revenue (suggested-reply.ts). Sends nothing. */
async function liveSuggest(input: import("./suggested-reply.js").SuggestInput): Promise<unknown> {
  const { suggestReply, liveSuggestPorts } = await import("./suggested-reply.js");
  return suggestReply(input, await liveSuggestPorts());
}
