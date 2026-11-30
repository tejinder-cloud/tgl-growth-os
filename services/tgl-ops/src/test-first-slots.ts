// Offline checks for the first-email slots (30 Nov 2026): follow-ups no longer take every slot, and businesses
// join the sequence only as fast as their first email can go. Nothing is sent.
import assert from "node:assert/strict";
import { enrolRoom, firstEmailSlots, runTick, splitBatch } from "./agents/outreach-sequencer/worker.js";

const f = (id: string, touch: number) => ({ id, touch });

async function main() {
  // 1. The setting.
  assert.equal(firstEmailSlots({} as any), 2);
  assert.equal(firstEmailSlots({ OUTREACH_FIRST_EMAIL_SLOTS: "3" } as any), 3);
  assert.equal(firstEmailSlots({ OUTREACH_FIRST_EMAIL_SLOTS: "0" } as any), 0);
  assert.equal(firstEmailSlots({ OUTREACH_FIRST_EMAIL_SLOTS: "x" } as any), 2);

  // 2. The split, from a list already sorted follow-ups first.
  const many = [f("a", 4), f("b", 4), f("c", 3), f("d", 4), f("e", 5), f("f", 4), f("x", 1), f("y", 1), f("z", 1)];
  assert.deepEqual(splitBatch(many, 5, 2, 0).map((d) => d.id), ["a", "b", "c", "x", "y"], "3 follow-ups and 2 first emails");
  assert.deepEqual(splitBatch(many, 10, 2, 0).map((d) => d.id), ["a", "b", "c", "d", "e", "f", "x", "y", "z"], "spare room goes to first emails");
  assert.deepEqual(splitBatch([f("a", 4), f("x", 1), f("y", 1), f("z", 1)], 5, 2, 0).map((d) => d.id), ["a", "x", "y", "z"], "few follow-ups: first emails fill the day");
  assert.deepEqual(splitBatch([f("a", 4), f("b", 4), f("c", 4)], 5, 2, 0).map((d) => d.id), ["a", "b", "c"], "no first emails waiting: follow-ups use the day");
  assert.deepEqual(splitBatch(many, 2, 2, 1).map((d) => d.id), ["a", "x"], "one first email already sent today leaves one slot");
  assert.deepEqual(splitBatch(many, 5, 0, 0).map((d) => d.id), ["a", "b", "c", "d", "e"], "slots off: follow-ups first, as before");
  assert.deepEqual(splitBatch(many, 0, 2, 0), []);

  // 3. Enrolment keeps the first-email queue at the day's slots.
  assert.equal(enrolRoom(2, 26, 5), 0, "26 waiting: add nobody");
  assert.equal(enrolRoom(2, 1, 5), 1);
  assert.equal(enrolRoom(2, 0, 5), 2);
  assert.equal(enrolRoom(2, 0, 1), 1, "never more than the day's limit");

  // 4. In the tick: 5 slots, 6 follow-ups and 3 first emails due, 2 of them go.
  const due = [...["a", "b", "c", "d", "e", "f"].map((id, i) => ({ prospectId: id, company: id, touch: 4, channel: "email", dueAt: `2026-11-28T04:0${i}:00Z` })),
    ...["x", "y", "z"].map((id, i) => ({ prospectId: id, company: id, touch: 1, channel: "email", dueAt: `2026-11-25T04:0${i}:00Z` }))];
  const sent: string[] = [];
  const summary = await runTick({
    now: () => new Date("2026-12-01T04:00:00Z"),
    env: { OUTREACH_LIVE: "1", OUTREACH_DAILY_SEND_CAP: "5" } as any,
    countToday: async () => 0,
    countFirstToday: async () => 0,
    listDue: async () => due as any,
    execute: async (item: any) => { sent.push(item.prospectId); return { status: "sent" } as any; },
    alert: async () => {},
  });
  assert.equal(summary.cap, 5);
  assert.deepEqual(sent, ["a", "b", "c", "x", "y"]);

  console.log("test-first-slots: all checks passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
