// services/tgl-ops/src/agents/booking/link.ts
// A booking link that carries the prospect (3 Dec 2026). The rehearsal showed a booking from a reply could not be
// tied to the business that replied: the form took whatever was typed. The link now carries a signed prospect id,
// so the form opens filled in and the booking attaches to the prospect's record. The id is signed so nobody can
// guess another business's link; without a secret the plain /book link is used, as before.
import crypto from "node:crypto";

export function linkSecret(env: NodeJS.ProcessEnv = process.env): string {
  return (env.BOOKING_LINK_SECRET || env.OUTREACH_WEBHOOK_SECRET || "").trim();
}

function sig(id: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(`book:${id}`).digest("base64url").slice(0, 16);
}

/** "<prospect id>.<signature>", or null without a secret or an id. */
export function signProspect(id: string, secret: string): string | null {
  if (!secret || !id) return null;
  return `${id}.${sig(id, secret)}`;
}

/** The prospect id from a token, or null when it is missing, malformed or not ours. */
export function verifyProspect(token: unknown, secret: string): string | null {
  const t = String(token ?? "").trim();
  const dot = t.lastIndexOf(".");
  if (!secret || dot < 1) return null;
  const id = t.slice(0, dot);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const want = Buffer.from(sig(id, secret));
  const got = Buffer.from(t.slice(dot + 1));
  return want.length === got.length && crypto.timingSafeEqual(want, got) ? id : null;
}

/** The booking link for one prospect; the plain link when no token can be made. */
export function prospectBookingLink(base: string | undefined, prospectId: string | undefined, env: NodeJS.ProcessEnv = process.env): string | undefined {
  if (!base) return undefined;
  const token = prospectId ? signProspect(prospectId, linkSecret(env)) : null;
  if (!token) return base;
  return `${base}${base.includes("?") ? "&" : "?"}p=${encodeURIComponent(token)}`;
}
