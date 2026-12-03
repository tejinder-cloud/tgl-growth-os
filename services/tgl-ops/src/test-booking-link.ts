// Offline checks for personal booking links (3 Dec 2026): the rehearsal booking could not be tied to the business
// that replied, because the form took whatever was typed. The link now carries a signed prospect id.
import assert from "node:assert/strict";
import { prospectBookingLink, signProspect, verifyProspect } from "./agents/booking/link.js";
import { createBookingService, type CalendarPort } from "./agents/booking/service.js";
import { createMemoryBookingStore } from "./agents/booking/store.js";
import { suggestReply } from "./agents/outreach-sequencer/suggested-reply.js";

const ID = "7a1ee970-fa3c-4a8f-9a1c-9b7d49cfe8ca";
const SECRET = "test-secret";

async function main() {
  // 1. Sign and verify; tampering, other secrets and junk are refused.
  const tok = signProspect(ID, SECRET) as string;
  assert.match(tok, new RegExp(`^${ID}\\.[A-Za-z0-9_-]{16}$`));
  assert.equal(verifyProspect(tok, SECRET), ID);
  assert.equal(verifyProspect(tok, "other"), null);
  assert.equal(verifyProspect(tok.replace(ID, "00000000-0000-0000-0000-000000000000"), SECRET), null);
  assert.equal(verifyProspect(`${ID}.short`, SECRET), null);
  assert.equal(verifyProspect("", SECRET), null);
  assert.equal(signProspect(ID, ""), null, "no secret, no token");

  // 2. The link: token appended; the plain link when no secret is set.
  const env = { OUTREACH_WEBHOOK_SECRET: SECRET } as any;
  assert.equal(prospectBookingLink("https://ops.test/book", ID, env), `https://ops.test/book?p=${encodeURIComponent(tok)}`);
  assert.equal(prospectBookingLink("https://cal.test/x?a=1", ID, env), `https://cal.test/x?a=1&p=${encodeURIComponent(tok)}`);
  assert.equal(prospectBookingLink("https://ops.test/book", ID, {} as any), "https://ops.test/book");
  assert.equal(prospectBookingLink(undefined, ID, env), undefined);

  // 3. The suggested reply, through the same path the live reply takes, carries this prospect's link.
  const link = prospectBookingLink("https://ops.test/book", ID, env) as string;
  const posted: string[] = [];
  await suggestReply(
    {
      prospect: { id: ID, company: "TGL Rehearsal Clinic", decision_maker: { name: "Tejinder Singh" }, signals: {} } as any,
      state: { state: "replied", next_touch: 2, touches: [] } as any,
      intent: "positive_interest",
      from: "manpreettejinder709@gmail.com",
    },
    {
      now: () => new Date("2026-12-03T07:39:00Z"),
      slots: async () => [],
      save: async () => {},
      post: async (text, blocks) => { posted.push(text + JSON.stringify(blocks)); return { channel: "C1", ts: "1" }; },
      senderName: "Tejinder Singh",
      bookingLink: "https://ops.test/book",
      bookingLinkFor: (id) => prospectBookingLink("https://ops.test/book", id, env),
    }
  );
  assert.equal(posted.length, 1);
  assert.ok(posted[0].includes(link.replace(/&/g, "&amp;")) || posted[0].includes(link), "the personal link, not the plain one");

  // 4. A booking through the link attaches to the prospect even when other details were typed (the rehearsal case).
  const store = createMemoryBookingStore();
  const events: any[] = [];
  const cal: CalendarPort = {
    async read() { return { busy: [], present: [], declined: [] }; },
    async createEvent(ev) { events.push(ev); return { eventId: "ev1", htmlLink: "", meetUrl: "https://meet.google.com/x" }; },
  };
  const booked: any[] = [];
  const svc = createBookingService({
    now: () => new Date("2026-12-03T07:30:00Z"),
    store,
    calendar: async () => cal,
    holidays: new Set(),
    hostName: "Tejinder Singh",
    linkSecret: SECRET,
    notify: async () => {},
    outreach: {
      async find() { return null; },
      async findById(id) { return id === ID ? { id: ID, company: "TGL Rehearsal Clinic" } : null; },
      async stop() {},
    },
    onBooked: async (b) => { booked.push(b); },
  });
  const slot = (await svc.slots()).days[0].slots[0];
  const typed = { start: slot, name: "Manpreet Kaur", email: "someone-else@example.test", company: "Falkan Media" };
  assert.equal((await svc.book({ ...typed, p: tok })).ok, true);
  assert.equal(store.rows[0].prospect_id, ID, "attached by the link");
  assert.equal(booked[0].prospectId, ID);

  // 5. A forged or missing token falls back to the email match, which here finds nobody.
  const slot2 = (await svc.slots()).days[0].slots[1];
  assert.equal((await svc.book({ ...typed, start: slot2, p: `${ID}.forgedforgedforg` })).ok, true);
  assert.equal(store.rows[1].prospect_id, null);

  console.log("test-booking-link: all checks passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
