// Offline checks for Falkan Media's cold email (9 Dec 2026). No network, no database, no Gmail.
import assert from "node:assert/strict";
import { observation, possessive, renderTouch, subjectFor, toHtml, TOUCHES } from "./agents/falkan-outreach/messages.js";
import { decide, inWindow, spacingMinutes, type FalkanState, type StateProspect } from "./agents/falkan-outreach/plan.js";
import { gmailLink, mode, replyExcerpt, runFalkanSend } from "./agents/falkan-outreach/live.js";
import type { InboxRow } from "./agents/gmail/pool.js";

const EMOJI = /(?:\p{Extended_Pictographic}|[\u{2600}-\u{27BF}])/u;
const BANNED = /₹|rs\.?\s?\d|price|fee|guarantee|guaranteed|\d+\s?%|clients? like|case study/i;

function prospect(over: Partial<StateProspect> = {}): StateProspect {
  return { id: "p1", name: "Visa Times", email: "info@visatimes.example", opening: "Running Malta and Europe study ads; new ones started this week", ask: "WhatsApp chat", blocked: false, outreach: null, ...over };
}

async function main() {
  // Wording: the approved first email, the Scout's observation word for word, nothing forbidden.
  const p = prospect();
  const t1 = renderTouch(1, p);
  assert.equal(t1.subject, "Visa Times ads on Instagram");
  assert.ok(t1.text.startsWith("Hi there,\n\nI came across Visa Times' ads in Meta's Ad Library. Running Malta and Europe study ads; new ones started this week."));
  assert.ok(t1.text.includes("falkanmedia.com/roadmap") && t1.text.includes(`reply "no"`));
  const noObs = renderTouch(1, prospect({ opening: null }));
  assert.ok(noObs.text.includes("Ad Library.\n\nAds usually bring enquiries"), "without an observation, nothing is invented");
  assert.equal(possessive("Canvas Visa"), "Canvas Visa's");
  assert.equal(possessive("Visa Times"), "Visa Times'");
  assert.equal(observation(prospect({ opening: "  ends without a stop " })), "Ends without a stop.");
  for (let n = 1; n <= TOUCHES; n++) {
    const t = renderTouch(n, p);
    assert.ok(!EMOJI.test(t.text) && !EMOJI.test(t.subject), `no emojis in touch ${n}`);
    assert.ok(!BANNED.test(t.text), `no price, promise or client claim in touch ${n}: ${t.text.match(BANNED)?.[0]}`);
    if (n > 1) assert.equal(t.subject, `Re: ${subjectFor(p)}`, "follow-ups stay in the thread");
  }
  assert.throws(() => renderTouch(4, p));
  assert.ok(toHtml("a <b>\n\nc").includes("a &lt;b&gt;"));

  // Window: Monday to Saturday, 10:30 to 17:30 IST.
  assert.equal(inWindow(new Date("2026-12-09T05:30:00Z")), true, "Wed 11:00 IST");
  assert.equal(inWindow(new Date("2026-12-09T04:30:00Z")), false, "Wed 10:00 IST");
  assert.equal(inWindow(new Date("2026-12-13T06:00:00Z")), false, "Sunday");
  assert.equal(spacingMinutes(5), 84);
  assert.equal(spacingMinutes(25), 16);

  const now = new Date("2026-12-14T06:00:00Z"); // Mon 14 Dec, 11:30 IST
  const inbox: InboxRow = { email: "mediafalkan@gmail.com", status: "active", warm_start: "2026-12-14" };
  const st = (prospects: StateProspect[], extra: Partial<FalkanState> = {}): FalkanState => ({ prospects, sent_today: {}, last_sent: {}, ...extra });

  // Nothing without an inbox; nothing past the cap; spacing between emails.
  assert.match(JSON.stringify(decide(st([p]), [], now)), /no sending inbox/);
  assert.match(JSON.stringify(decide(st([p], { sent_today: { [inbox.email]: 5 } }), [inbox], now)), /warm-up limit/);
  assert.match(JSON.stringify(decide(st([p], { last_sent: { [inbox.email]: "2026-12-14T05:30:00Z" } }), [inbox], now)), /spacing/);

  // A new business gets email 1, follow-up due in 4 days.
  const d1 = decide(st([p]), [inbox], now);
  assert.equal(d1.kind, "send");
  if (d1.kind === "send") {
    assert.equal(d1.touch, 1);
    assert.equal(d1.nextDue, "2026-12-18");
  }
  // Blocked (do-not-contact) and malformed addresses are never written to.
  assert.equal(decide(st([prospect({ blocked: true })]), [inbox], now).kind, "wait");
  assert.equal(decide(st([prospect({ email: "not-an-email" })]), [inbox], now).kind, "wait");
  // Two pages sharing one address: written to once.
  const sent = prospect({ id: "a", outreach: { state: "active", step: 1, inbox: inbox.email, next_due: "2026-12-20" } });
  assert.equal(decide(st([sent, prospect({ id: "b" })]), [inbox], now).kind, "wait");
  // A due follow-up goes before a new business, in the same thread's inbox; the last one ends the sequence.
  const due = prospect({ id: "d", name: "Canvas Visa", email: "c@x.example", outreach: { state: "active", step: 2, inbox: inbox.email, thread_id: "t1", next_due: "2026-12-14" } });
  const d2 = decide(st([prospect({ id: "n", email: "new@x.example" }), due]), [inbox], now);
  assert.equal(d2.kind === "send" && d2.prospect.id, "d");
  assert.equal(d2.kind === "send" && d2.touch, 3);
  assert.equal(d2.kind === "send" && d2.nextDue, null);
  // Replied, bounced and finished sequences get nothing more.
  for (const s of ["replied", "bounced", "done", "stopped"] as const) {
    assert.equal(decide(st([prospect({ outreach: { state: s, step: 1, next_due: "2026-12-01" } })]), [inbox], now).kind, "wait", s);
  }

  // Replies: only the reply's own words; links open the right inbox.
  assert.equal(replyExcerpt("Yes, call me tomorrow.\n\nOn Mon, 14 Dec 2026, Tejinder wrote:\n> Hi there"), "Yes, call me tomorrow.");
  assert.ok(gmailLink("mediafalkan@gmail.com", "t1").endsWith("#all/t1"));

  // Off by default: nothing is read or sent.
  assert.equal(mode({}), "off");
  assert.equal(mode({ FALKAN_OUTREACH_MODE: "LIVE" }), "live");
  assert.match(await runFalkanSend(now, {}), /^off/);

  console.log("test-falkan-outreach: all checks passed");
}
main().catch((e) => { console.error(e); process.exit(1); });
