// services/tgl-ops/src/agents/outreach-sequencer/execute.ts
// Per-touch executor for the 5-touch sequence (SKILL.md Playbooks A and C). It implements TickPorts.execute
// from worker.ts: load the prospect's sequence state, build the audit and one-pager when the touch needs
// them, render the message, send when live (this service's own email, or GHL), and persist the new state.
//
// Everything that touches the outside world (Supabase, GHL, the audit engine, PDF storage) is injected
// through ExecutorPorts, so these rules can be exercised offline. The composition root adapts the real
// store, GHL client and one-pager builder to ExecutorPorts.
//
// Rules enforced here:
//   1. Stale or non-active sequences are skipped, never sent (reply, opt-out, pause, completed).
//   2. The one-pager touch (ONE_PAGER_TOUCH, touch 3) is held, never sent bare: if the audit, the PDF or its signed URL is missing, the touch is held.
//   3. The audit and PDF are cached in the sequence state, so a retry never pays for a second audit.
//   4. Dry run builds and renders everything but contacts no sender and does not advance the sequence.
//   5. Three consecutive failures on a touch pause the sequence (worker.ts posts the single #alerts line).
//   6. With ports.auditEveryTouch (the file templates quote the prospect's own audit from touch 1), every touch
//      builds the audit first; without it only touches 3 and 4 do, as before.
import { creditOut } from "../../lib/provider-credit.js";
import { checkMessage } from "./guard.js";
import { ONE_PAGER_TOUCH, SEQUENCE, TOTAL_TOUCHES, dueAtForTouch, renderTouch, resolveChannel, type MessageContext } from "./sequence.js";
import type { AuditSummary, OutreachState, RenderedMessage, TouchChannel, TouchRecord } from "./types.js";
import { MAX_HOLD_ATTEMPTS, type DueTouch, type ExecuteResult, type SendMode } from "./worker.js";

export interface ProspectView {
  id: string;
  company: string;
  category: string;
  city: string;
  email?: string;
  phone?: string;
  decisionMakerName?: string;
  /** Sequence state from prospects.signals.outreach. Absent means the prospect is not enrolled. */
  outreach?: OutreachState;
  /** The prospect's status. A rejected business is never sent anything, whatever its sequence says. */
  status?: string;
}

export interface OutboundMessage {
  contactId: string;
  channel: TouchChannel;
  message: RenderedMessage;
  /** Signed URL of the prospect's one-pager. Present on the one-pager touch only. */
  attachmentUrl?: string;
  /** The prospect, for a sender that addresses the person directly instead of through a GHL contact. */
  prospectId: string;
  company: string;
  toEmail?: string;
}

export type RenderPort = (touch: number, channel: TouchChannel, ctx: MessageContext & { email?: string }) => RenderedMessage;

export interface ExecutorPorts {
  now: () => Date;
  senderName: string;
  /** True when WhatsApp is enabled on the GHL location. */
  whatsappEnabled: boolean;
  /** Message renderer. Defaults to the code templates in sequence.ts; the composition root supplies the file templates. */
  render?: RenderPort;
  /** Build the audit and one-pager before every touch, not only touches 3 and 4. */
  auditEveryTouch?: boolean;
  loadProspect: (prospectId: string) => Promise<ProspectView | null>;
  /** Persist the full sequence state to prospects.signals.outreach. */
  saveState: (prospectId: string, state: OutreachState) => Promise<void>;
  /** Run the short-form audit, render the one-page PDF and upload it. Returns the audit summary and storage path. */
  buildOnePager: (prospect: ProspectView) => Promise<{ audit: AuditSummary; path: string }>;
  /**
   * Optional split of buildOnePager: the paid audit, then the PDF upload. When both are given, the audit is saved
   * before the upload, so a storage failure never makes the next attempt pay for the same audit again.
   */
  runAudit?: (prospect: ProspectView) => Promise<AuditSummary>;
  storeOnePager?: (prospect: ProspectView, audit: AuditSummary) => Promise<string>;
  /** Called after a live send, with exactly what was sent (posted to #revenue so every email can be read). */
  onSent?: (info: { prospect: ProspectView; touch: number; channel: TouchChannel; message: RenderedMessage }) => Promise<void>;
  /** Called when the last check holds a message (posted to #alerts). */
  onGuard?: (info: { prospect: ProspectView; touch: number; problems: string[] }) => Promise<void>;
  /** Signed URL (7 days) for a stored one-pager. */
  signOnePagerUrl: (path: string) => Promise<string>;
  /** Create or update the GHL contact and return its id. Returns "" when no GHL contact is needed for this send. */
  upsertContact: (prospect: ProspectView, channel: TouchChannel) => Promise<string>;
  /** Send one message. Only called in live mode. `via` says what carried it. */
  sendMessage: (msg: OutboundMessage) => Promise<{ messageId?: string; via?: "gmail" | "resend" | "ghl"; inbox?: string }>;
  /** Before a first email: why the address cannot receive mail (no mail server for its domain), or null. */
  checkAddress?: (email: string) => Promise<{ hold?: string; status?: string } | null>;
}

function errMessage(err: unknown): string {
  const e = err as { message?: string } | undefined;
  return (e && e.message) || String(err);
}

/**
 * Records the failure on the state. Pauses the sequence once the hold limit is reached. An empty provider account
 * is not this business's fault (3 Dec 2026): it is held without counting, so it goes out once the account is topped
 * up instead of being paused and needing a manual resume.
 */
function withFailure(state: OutreachState, kind: "audit_attempts" | "send_failures", reason: string): { state: OutreachState; attempts: number } {
  if (creditOut(reason)) return { state, attempts: state[kind] || 0 };
  const attempts = (state[kind] || 0) + 1;
  const next: OutreachState = { ...state, [kind]: attempts };
  if (attempts >= MAX_HOLD_ATTEMPTS) {
    next.state = "paused";
    next.pause_reason = `touch ${state.next_touch}: ${reason}`;
  }
  return { state: next, attempts };
}

export function makeExecute(ports: ExecutorPorts): (item: DueTouch, mode: SendMode) => Promise<ExecuteResult> {
  const render: RenderPort = ports.render || ((n, channel, ctx) => renderTouch(n, channel, ctx));

  return async function execute(item: DueTouch, mode: SendMode): Promise<ExecuteResult> {
    const prospect = await ports.loadProspect(item.prospectId);
    if (!prospect) return { status: "skipped", reason: "prospect not found" };
    // The Architect's rejection wins over any sequence state (26 Nov 2026: a rejected business was resumed by hand).
    if (prospect.status === "rejected") return { status: "skipped", reason: "rejected by the Architect" };

    let state = prospect.outreach;
    if (!state) return { status: "skipped", reason: "prospect is not enrolled" };
    if (state.state !== "active") return { status: "skipped", reason: `sequence is ${state.state}` };
    if (state.next_touch !== item.touch) return { status: "skipped", reason: `stale: next touch is ${state.next_touch}` };

    const def = SEQUENCE.find((t) => t.n === item.touch);
    if (!def) return { status: "skipped", reason: `unknown touch ${item.touch}` };

    // Touch 3 attaches the PDF and touch 4 quotes it; both need the prospect's own audit. Touch 2 uses it only if already built.
    // With file templates every touch quotes the audit, so it is built before the first touch.
    const needsAudit = Boolean(ports.auditEveryTouch) || item.touch === ONE_PAGER_TOUCH || item.touch === ONE_PAGER_TOUCH + 1;
    let attachmentUrl: string | undefined;

    if (needsAudit) {
      try {
        if (ports.runAudit && ports.storeOnePager) {
          if (!state.audit) {
            state = { ...state, audit: await ports.runAudit(prospect) };
            // Persist at once so a failure further down never repeats the paid audit.
            await ports.saveState(prospect.id, state);
          }
          if (!state.onepager_path) {
            state = { ...state, onepager_path: await ports.storeOnePager(prospect, state.audit as AuditSummary) };
            await ports.saveState(prospect.id, state);
          }
        } else if (!state.audit || !state.onepager_path) {
          const built = await ports.buildOnePager(prospect);
          state = { ...state, audit: built.audit, onepager_path: built.path };
          // Persist at once so a failure further down never repeats the paid audit.
          await ports.saveState(prospect.id, state);
        }
        if (def.attachOnePager) {
          attachmentUrl = await ports.signOnePagerUrl(state.onepager_path as string);
          if (!attachmentUrl) throw new Error("one-pager signed URL was empty");
        }
      } catch (err) {
        const reason = `audit or one-pager failed: ${errMessage(err)}`;
        const failed = withFailure(state, "audit_attempts", reason);
        await ports.saveState(prospect.id, failed.state);
        return { status: "held", reason, attempts: failed.attempts };
      }
    }

    const channel = resolveChannel(def.channel, { hasPhone: Boolean(prospect.phone), whatsappEnabled: ports.whatsappEnabled });

    // A WhatsApp-only touch is passed over when WhatsApp is unavailable: nothing is sent and no message is recorded.
    // Live, the sequence moves on to the next touch on its own schedule; a dry run never advances.
    if (def.whatsappOnly && channel !== "WhatsApp") {
      const reason = `touch ${item.touch} is WhatsApp-only and WhatsApp is unavailable for this prospect`;
      if (mode !== "dry_run") {
        const last = item.touch >= TOTAL_TOUCHES;
        await ports.saveState(prospect.id, {
          ...state,
          next_touch: last ? TOTAL_TOUCHES + 1 : item.touch + 1,
          next_due_at: last ? state.next_due_at : dueAtForTouch(new Date(state.enrolled_at), item.touch + 1).toISOString(),
          state: last ? "completed" : "active",
        });
      }
      return { status: "skipped", reason };
    }

    let message: RenderedMessage;
    try {
      const ctx: MessageContext & { email?: string } = {
        company: prospect.company,
        category: prospect.category,
        city: prospect.city,
        decisionMakerName: prospect.decisionMakerName,
        audit: state.audit,
        senderName: ports.senderName,
        email: prospect.email,
      };
      message = render(item.touch, channel, ctx);
    } catch (err) {
      const reason = `render failed: ${errMessage(err)}`;
      const failed = withFailure(state, "audit_attempts", reason);
      await ports.saveState(prospect.id, failed.state);
      return { status: "held", reason, attempts: failed.attempts };
    }

    const nowIso = ports.now().toISOString();

    if (mode === "dry_run") {
      // Record the dry run (one record per touch number) but do not advance: the sequence has not really moved.
      const record: TouchRecord = { n: item.touch, channel, sent_at: nowIso, dry_run: true, attachment_url: attachmentUrl };
      const touches = state.touches.filter((t) => !(t.dry_run && t.n === item.touch)).concat(record);
      await ports.saveState(prospect.id, { ...state, touches });
      return { status: "dry_run", attachmentUrl };
    }

    // Live send. The one-pager touch never goes out without the attachment.
    if (def.attachOnePager && !attachmentUrl) {
      return { status: "held", reason: `touch ${ONE_PAGER_TOUCH} has no one-pager attachment`, attempts: state.audit_attempts };
    }

    // Last check: every claim about who was named, and every count, must match the prospect's own audit.
    const problems = checkMessage(`${message.subject ? message.subject + "\n" : ""}${message.text}`, { company: prospect.company, city: prospect.city, audit: state.audit });
    if (problems.length > 0) {
      const reason = `held by the last check: ${problems.join("; ")}`;
      await ports.saveState(prospect.id, { ...state, state: "paused", pause_reason: `touch ${item.touch}: ${reason}` });
      if (ports.onGuard) await ports.onGuard({ prospect, touch: item.touch, problems }).catch(() => {});
      return { status: "held", reason };
    }

    // A first email only goes to an address whose domain can receive mail; a bounce costs every inbox reputation.
    if (item.touch === 1 && channel === "Email" && prospect.email && ports.checkAddress) {
      const check = await ports.checkAddress(prospect.email).catch(() => null);
      if (check?.status) state = { ...state, email_check: check.status };
      if (check?.hold) {
        await ports.saveState(prospect.id, { ...state, state: "paused", pause_reason: `touch 1: ${check.hold}` });
        return { status: "skipped", reason: check.hold };
      }
    }

    try {
      let contactId = state.ghl_contact_id || "";
      if (!contactId) {
        contactId = await ports.upsertContact(prospect, channel);
        if (contactId) state = { ...state, ghl_contact_id: contactId };
      }
      const sent = await ports.sendMessage({
        contactId,
        channel,
        message,
        attachmentUrl,
        prospectId: prospect.id,
        company: prospect.company,
        toEmail: prospect.email,
      });

      const record: TouchRecord = {
        n: item.touch,
        channel,
        sent_at: nowIso,
        message_id: sent.messageId,
        dry_run: false,
        attachment_url: attachmentUrl,
        ...(sent.via ? { via: sent.via } : {}),
        ...(message.variant ? { variant: message.variant } : {}),
        ...(sent.inbox ? { inbox: sent.inbox } : {}),
      };
      const touches = state.touches.filter((t) => !(t.dry_run && t.n === item.touch)).concat(record);
      const done = item.touch >= TOTAL_TOUCHES;
      const next: OutreachState = {
        ...state,
        touches,
        audit_attempts: 0,
        send_failures: 0,
        pause_reason: undefined,
        next_touch: done ? TOTAL_TOUCHES + 1 : item.touch + 1,
        next_due_at: done ? state.next_due_at : dueAtForTouch(new Date(state.enrolled_at), item.touch + 1).toISOString(),
        state: done ? "completed" : "active",
      };
      await ports.saveState(prospect.id, next);
      if (ports.onSent) await ports.onSent({ prospect, touch: item.touch, channel, message }).catch(() => {});
      return { status: "sent", attachmentUrl };
    } catch (err) {
      const reason = `send failed: ${errMessage(err)}`;
      const failed = withFailure(state, "send_failures", reason);
      await ports.saveState(prospect.id, failed.state);
      return { status: "held", reason, attempts: failed.attempts };
    }
  };
}
