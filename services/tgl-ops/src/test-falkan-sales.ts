// Falkan Media Sales Assistant: message and decision tests (pure functions, no Slack or database).
import assert from "node:assert/strict";
import { answerLines, isOutcome, nudgeText, outcomeLine, renderBrief, renderCheck, renderNoShowSecond, renderNudge, renderPipeline, unknowns, waDraftLink } from "./agents/falkan-sales/messages.js";

let passed = 0;
const t = (name: string, fn: () => void) => { fn(); passed++; console.log(`ok - ${name}`); };
const noEmoji = (s: string) => assert.ok(!/:[a-z_]+:/.test(s.replace(/https?:\/\/\S+/g, "")) && !/\p{Extended_Pictographic}/u.test(s), `emoji found in: ${s.slice(0, 80)}`);

t("wa.me draft link adds 91 to a 10-digit number and encodes the text", () => {
  assert.equal(waDraftLink("98720 09997", "Hi there"), "https://wa.me/919872009997?text=Hi%20there");
  assert.equal(waDraftLink("+91 98720-09997", "x"), "https://wa.me/919872009997?text=x");
  assert.equal(waDraftLink("123", "x"), null);
  assert.equal(waDraftLink(null, "x"), null);
});

t("answers drop contact details and keep what helps the call", () => {
  const l = answerLines({ full_name: "A", email: "a@b.c", phone_number: "9", city: "X", "what_is_your_monthly_ad_budget?": "50k-1.5L", business_name: "Visa Guru" });
  assert.equal(l.length, 2);
  assert.ok(l.some((x) => x.includes("Visa Guru")));
  assert.ok(!l.some((x) => x.includes("a@b.c")));
});

t("unknowns lists what the records do not answer and always gives three questions", () => {
  const u = unknowns({ lead: { answers: { "what_is_your_monthly_ad_budget?": "50k", "what_type_of_business_do_you_run?": "Coaching" } } });
  assert.ok(!u.missing.includes("ad budget"));
  assert.ok(!u.missing.includes("what they sell"));
  assert.ok(u.missing.includes("biggest lead problem"));
  assert.equal(u.questions.length, 3);
  assert.equal(unknowns(null).questions.length, 3);
});

t("brief names the person, time, source, answers and questions, and never a fee", () => {
  const s = renderBrief({ id: 2, starts_at: "2026-12-24T05:30:00Z", name: "Jamsu Darothiya", confirmed: true, context: { lead: { source: "meta_lead_form", campaign: "Qualified", score: 82, band: "hot", reason: "Runs ads, budget set", answers: { business_name: "Darothiya Academy", "what_is_your_monthly_ad_budget?": "₹50,000 to ₹1.5 lakh" } } } });
  assert.ok(s.includes("Call in 1 hour: Jamsu Darothiya"));
  assert.ok(s.includes("Darothiya Academy"));
  assert.ok(s.includes("24 Dec") && s.includes("11:00"));
  assert.ok(s.includes("Meta instant form"));
  assert.ok(s.includes("Score:* 82 (hot)"));
  assert.ok(s.includes("Worth asking"));
  assert.ok(s.includes("confirmed on WhatsApp"));
  noEmoji(s);
});

t("brief from a roadmap links the roadmap", () => {
  const s = renderBrief({ id: 5, starts_at: "2026-12-24T05:30:00Z", name: "R", context: { roadmap: { token: "a".repeat(32), business: "Biz", inputs: { problem: "Slow replies", budget: "₹30,000" } } } });
  assert.ok(s.includes("https://falkanmedia.com/roadmap?id=" + "a".repeat(32)));
  assert.ok(s.includes("Free 90-day roadmap"));
});

t("call check has one button per outcome carrying the booking id", () => {
  const c = renderCheck({ id: 7, starts_at: "2026-12-24T05:30:00Z", name: "N" });
  const els = c.blocks[1].elements;
  assert.equal(els.length, 6);
  assert.ok(els.every((e: any) => e.value === "7" && e.action_id.startsWith("fsales_")));
  assert.ok(els.every((e: any) => isOutcome(e.action_id.slice(7))));
  noEmoji(JSON.stringify(c.blocks));
});

t("no-show outcome gives a ready WhatsApp draft for Tejinder", () => {
  const s = outcomeLine("no_show", "Nitish Nair", "Tejinder", "9876543210");
  assert.ok(s.includes("https://wa.me/919876543210?text="));
  assert.ok(s.includes("Hi Nitish"));
  assert.ok(renderNoShowSecond({ name: "Nitish", phone: "9876543210" }).includes("wa.me/919876543210"));
  noEmoji(s);
});

t("proposal nudges change by day, never quote a price, and flag repeat opens", () => {
  const base = { token: "b".repeat(32), business: "Visa Guru", contact: "Gurpreet Singh", days: 2, opens: 3, audit_first: "Ads open a bare WhatsApp chat" };
  assert.ok(nudgeText({ ...base, stage: "d2" }).startsWith("Hi Gurpreet"));
  assert.ok(nudgeText({ ...base, stage: "d5" }).includes("Ads open a bare WhatsApp chat"));
  assert.ok(nudgeText({ ...base, stage: "d10" }).includes("will not follow up again"));
  for (const st of ["d2", "d5", "d10"] as const) assert.ok(!/₹|\bRs\b|fee/i.test(nudgeText({ ...base, stage: st })));
  assert.ok(renderNudge({ ...base, stage: "d2" }).includes("Opened more than twice"));
  noEmoji(renderNudge({ ...base, stage: "d10" }));
});

t("pipeline line counts and flags calls without an outcome", () => {
  const s = renderPipeline({ calls_tomorrow: 1, calls_upcoming: 2, awaiting_outcome: 2, proposals_waiting: 0, proposal_drafts: 1, won_this_month: 0 });
  assert.ok(s.includes("1 call tomorrow"));
  assert.ok(s.includes("2 past calls without an outcome"));
  noEmoji(s);
});

import("./agents/falkan-sales/messages.js").then(({ fitLine, outcomeLine: ol }) => {
  const core = fitLine({ lead: { answers: { "what_is_your_monthly_ad_budget?": "₹50,000 to ₹1.5 lakh", "what_type_of_business_do_you_run?": "Coaching institute" } } });
  assert.ok(core.includes("core plan") && !core.includes("Watch"));
  const small = fitLine({ roadmap: { inputs: { budget: "Under ₹20,000", offer: "Study visa" } } });
  assert.ok(small.includes("small budget"));
  const agency = fitLine({ lead: { answers: { "what_type_of_business_do_you_run?": "Digital marketing agency", "what_is_your_monthly_ad_budget?": "Not yet" } } });
  assert.ok(agency.includes("competitor or reseller") && agency.includes("small budget"));
  assert.ok(fitLine({ lead: { answers: { budget: "Above ₹1.5 lakh" } } }).includes("higher plan"));
  assert.ok(fitLine(null).includes("budget not known"));
  for (const x of [core, small, agency]) assert.ok(!/₹\s?(20|25|40),?000/.test(x), "no fee in a fit line");
  assert.ok(ol("interested", "Harpreet Kaur", "T").includes("a proposal for Harpreet Kaur") && !ol("interested", "H", "T").includes("<business>"));
  console.log("ok - fit line and interested note");
  console.log(`\n${passed + 1} Falkan sales tests passed`);
});
