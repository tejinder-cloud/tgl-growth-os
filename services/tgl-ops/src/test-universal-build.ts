// Offline checks for the universal build page (30 Nov 2026): every area on one page, honest progress for each.
import assert from "node:assert/strict";
import { renderBuildMain, renderBuildPage } from "./agents/pipeline/build-view.js";
import { OTHER_AREAS, TRUELEAD, TRUEVISIBLE, areaProgress } from "./agents/pipeline/products.js";

function main() {
  // 1. Progress counts done milestones; every done milestone carries the date it shipped.
  const tv = areaProgress(TRUEVISIBLE);
  assert.equal(tv.done, TRUEVISIBLE.milestones.filter((m) => m.status === "done").length);
  assert.ok(tv.total > tv.done, "TrueVisible still has steps left before customers");
  for (const a of OTHER_AREAS) for (const m of a.milestones) if (m.status === "done") assert.match(String(m.date), /^\d{4}-\d{2}-\d{2}$/, `${a.name}: ${m.title} has a date`);

  // 2. The page: one card per area at the top, a section for each below, anchors that match.
  const html = renderBuildMain(null, new Date("2026-11-30T11:00:00Z"));
  for (const name of ["Outreach machine", "TrueVisible", "TrueVisible: your AI AEO team", "TrueVisible Pro", "TrueLead (Falkan Media)"]) assert.ok(html.includes(`<b>${name}</b>`), `${name} card`);
  for (const id of ["outreach", "truevisible", "truevisible-team", "truevisible-pro", "truelead"]) {
    assert.ok(html.includes(`href="#${id}"`), `link to ${id}`);
    assert.ok(html.includes(`id="${id}"`), `section ${id}`);
  }
  assert.ok(html.includes("Target: 5 paying clients"), "the revenue target heads the page");

  // 3. A parked area with only decisions made shows nothing built, not a percentage.
  assert.equal(TRUELEAD.status, "Parked");
  assert.ok(html.includes("<b>Nothing built yet.</b> 3 decisions made."));
  assert.ok(!/TrueLead[\s\S]{0,400}milestones done/.test(html.split('id="outreach"')[0]), "no milestone count on the TrueLead card");

  // 4. The page title.
  assert.ok(renderBuildPage(null, "a@b.c", new Date()).includes("Everything we are building"));

  console.log("test-universal-build: all checks passed");
}

main();
