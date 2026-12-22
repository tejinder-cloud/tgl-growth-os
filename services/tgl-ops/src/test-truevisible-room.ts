// Offline checks for the TrueVisible build room (22 Dec 2026): one build, day by day, honest numbers everywhere.
import assert from "node:assert/strict";
import { ROOM, allDays, phaseProgress, roomProgress } from "./agents/pipeline/truevisible-room.js";
import { renderTrueVisibleRoomMain, renderTrueVisibleRoomPage } from "./agents/pipeline/truevisible-room-view.js";
import { OTHER_AREAS, TRUEVISIBLE, areaProgress } from "./agents/pipeline/products.js";
import { renderBuildMain } from "./agents/pipeline/build-view.js";

function main() {
  // 1. Days: unique, in order from 16 to 59, every done day dated, no day both done and undated.
  const days = allDays();
  assert.equal(new Set(days.map((d) => d.n)).size, days.length, "day numbers are unique");
  const nums = days.map((d) => parseInt(d.n, 10));
  assert.deepEqual(nums, [...nums].sort((a, b) => a - b), "days are in order");
  assert.equal(nums[0], 16); assert.equal(nums[nums.length - 1], 59);
  for (let n = 16; n <= 59; n++) assert.ok(nums.includes(n), `Day ${n} is listed`);
  for (const d of days) {
    if (d.status === "done") assert.match(String(d.date), /^\d{4}-\d{2}-\d{2}$/, `Day ${d.n} has the date it shipped`);
    else assert.equal(d.date, undefined, `Day ${d.n} is not done, so it has no ship date`);
  }

  // 2. Progress: a moved day is not counted; the next day is the first one not done.
  const p = roomProgress();
  assert.equal(p.total, days.filter((d) => d.status !== "moved").length);
  assert.equal(p.done, days.filter((d) => d.status === "done").length);
  assert.equal(p.next?.n, "34");
  assert.equal(phaseProgress(ROOM.phases[2]).total, 2, "Day 25 moved to Day 42, so the phase counts two days");

  // 3. One TrueVisible on the Build page and HQ, with the same numbers as the room.
  assert.deepEqual(OTHER_AREAS.map((a) => a.key), ["truevisible", "truelead"]);
  const a = areaProgress(TRUEVISIBLE);
  assert.equal(a.done, p.done); assert.equal(a.total, p.total + 2, "the two customer milestones are extra");
  const build = renderBuildMain(null, new Date("2026-12-22T12:00:00Z"));
  assert.ok(build.includes(`href="/pipeline/truevisible"`) && !build.includes("truevisible-pro") && !build.includes("truevisible-team"));

  // 4. The page: every day, every agent, the numbers, and no emoji.
  const html = renderTrueVisibleRoomMain();
  for (const d of days) assert.ok(html.includes(`id="day-${d.n}"`), `Day ${d.n} on the page`);
  for (const ag of ROOM.agents) assert.ok(html.includes(`<b>${ag.name}</b>`), `${ag.name} in the roster`);
  assert.ok(html.includes(`${p.done} of ${p.total} build days done`) && html.includes("Not scheduled yet"));
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(html), "no emojis");
  const page = renderTrueVisibleRoomPage("a@b.c");
  assert.ok(page.includes(`href="/pipeline/truevisible" aria-current="page"`) && page.includes("build room"));

  console.log("test-truevisible-room: all checks passed");
}

main();
