// services/tgl-ops/src/agents/falkan-outreach/messages.ts
// Falkan Media's cold email (Architect approved the first email on 9 Dec 2026). Three plain-text touches in one
// thread: the first email, a short follow-up four days later, and a last note five days after that.
// Rules (Falkan brief): no price, no promised results, no client names, no invented facts. The only detail about
// the business is the Prospect Scout's observation of its own ads, used word for word, or nothing.

export interface FalkanProspect {
  id: string;
  /** Short business name, e.g. "Visa Times". */
  name: string;
  email: string;
  kind?: string | null;
  city?: string | null;
  /** The Scout's one true observation about their ads, or null. */
  opening?: string | null;
  /** How their ads ask people to enquire, e.g. "WhatsApp chat". */
  ask?: string | null;
}

export interface Touch {
  subject: string;
  text: string;
}

export const ROADMAP_URL = "https://falkanmedia.com/roadmap";
export const SITE_URL = "https://falkanmedia.com";

/** Days to wait after each touch before the next one; null after the last. */
export const GAP_DAYS: (number | null)[] = [4, 5, null];
export const TOUCHES = 3;

function clean(s: string | null | undefined): string {
  return String(s || "").replace(/\s+/g, " ").trim();
}

/** The Scout's observation as a full sentence, or "". */
export function observation(p: FalkanProspect): string {
  const o = clean(p.opening);
  if (!o) return "";
  const first = o.charAt(0).toUpperCase() + o.slice(1);
  return /[.!?]$/.test(first) ? first : `${first}.`;
}

/** "Visa Times'" and "Canvas Visa's". */
export function possessive(name: string): string {
  const n = clean(name);
  return /s$/i.test(n) ? `${n}'` : `${n}'s`;
}

const SIGNATURE = ["Tejinder Singh", "Founder, Falkan Media", "falkanmedia.com"].join("\n");

export function subjectFor(p: FalkanProspect): string {
  return `${clean(p.name)} ads on Instagram`;
}

/** Touch n (1, 2 or 3) for a prospect. Follow-ups reuse the first subject with "Re:", so they stay in one thread. */
export function renderTouch(n: number, p: FalkanProspect): Touch {
  const name = clean(p.name);
  const subject = subjectFor(p);
  if (n === 1) {
    const intro = [`I came across ${possessive(name)} ads in Meta's Ad Library.`, observation(p)].filter(Boolean).join(" ");
    return {
      subject,
      text: [
        "Hi there,",
        intro,
        "Ads usually bring enquiries. The hard part is what happens after: junk leads, slow replies, and no clear picture of which enquiries actually joined.",
        "At Falkan Media we run the ads and everything after them: each enquiry is scored, answered on WhatsApp within a minute, and tracked to its call outcome on a dashboard your team can see.",
        `Would a free 90-day growth roadmap for ${name} be useful? It takes two minutes: falkanmedia.com/roadmap`,
        SIGNATURE,
        `If this isn't relevant, reply "no" and I won't write again.`,
      ].join("\n\n"),
    };
  }
  if (n === 2) {
    return {
      subject: `Re: ${subject}`,
      text: [
        "Hi there,",
        `Following up on my note about ${possessive(name)} ads. When enquiries come in from ads, how fast someone replies, and whether anyone tracks what happened to each one, usually decides how many become clients.`,
        `If that is something you want to improve, the free 90-day roadmap is a quick start: falkanmedia.com/roadmap`,
        "Tejinder",
      ].join("\n\n"),
    };
  }
  if (n === 3) {
    return {
      subject: `Re: ${subject}`,
      text: [
        "Hi there,",
        `Last note from me. If better leads from your ads are on the list for ${name} this year, reply "yes" and I will send a short plan. If not, no problem, and I won't write again.`,
        SIGNATURE,
      ].join("\n\n"),
    };
  }
  throw new Error(`there is no touch ${n}`);
}

/** The same text as simple HTML, so mail apps that prefer HTML show the same words. Links stay plain text. */
export function toHtml(text: string): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;color:#222">${text
    .split("\n\n")
    .map((para) => `<p style="margin:0 0 12px">${esc(para).replace(/\n/g, "<br>")}</p>`)
    .join("")}</div>`;
}
