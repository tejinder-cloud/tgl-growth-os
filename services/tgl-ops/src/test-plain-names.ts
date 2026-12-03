// Offline checks (3 Dec 2026): scraped business names with ®, ™, emoji or styled letters render as plain text
// instead of tripping the no-emoji guard (SmileWide® Dental Clinic was held that day). Nothing is sent.
import assert from "node:assert/strict";
import path from "node:path";
import { loadTemplates, plainText, renderFromTemplates } from "./agents/outreach-sequencer/templates.js";

const AUDIT: any = { visibility_percent: 0, mentions: 0, total_queries: 15, mentions_by_engine: { gemini: 0, chatgpt: 0, perplexity: 0 }, top_competitors: ["Invisalign™ Studio 🦷"], top_cited_domains: ["justdial.com"], audited_at: "2026-12-03T05:30:00Z", competitor_mentions: { "Invisalign™ Studio 🦷": 4 }, weakest_query: "Best dental clinic in Zirakpur", weakest_competitor: "Invisalign™ Studio 🦷" };

function main() {
  // 1. The cleaning itself, on names seen in this week's queue.
  assert.equal(plainText("SmileWide® Dental Clinic"), "SmileWide Dental Clinic");
  assert.equal(plainText("Invisalign™ Aligners"), "Invisalign Aligners", "™ is removed, not turned into TM");
  assert.equal(plainText("𝗗𝗿. 𝗚𝗮𝗿𝗲𝘄𝗮𝗹𝘀 𝗗𝗲𝗻𝘁𝗮𝗹 𝗦𝗼𝗹𝘂𝘁𝗶𝗼𝗻𝘀"), "Dr. Garewals Dental Solutions");
  assert.equal(plainText("𝐑&𝐑 𝐇𝐨𝐦𝐞 𝐎𝐟 𝐓𝐞𝐞𝐭𝐡"), "R&R Home Of Teeth");
  assert.equal(plainText("🦷 Smile Care ✨"), "Smile Care");
  assert.equal(plainText("Café Dental"), "Café Dental", "accents stay");

  // 2. The real templates render for such a business, with no marks left anywhere.
  const set = loadTemplates(path.resolve(__dirname, "assets/outreach-templates"));
  const ctx: any = { company: "SmileWide® Dental Clinic Zirakpur(VIP Road) | Invisalign™ Aligners", city: "Zirakpur", category: "cosmetic_dental", decisionMakerName: "Dr. Test", senderName: "Tejinder Singh", audit: AUDIT, bookingLink: "https://ops.test/book" };
  for (const n of [1, 3, 4, 5]) {
    const m = renderFromTemplates(set, n, "Email", ctx);
    assert.ok(!/[©®™]|\p{Extended_Pictographic}/u.test(`${m.subject} ${m.text}`), `touch ${n} is clean`);
  }
  assert.match(renderFromTemplates(set, 1, "Email", ctx).text, /SmileWide Dental Clinic/);

  console.log("test-plain-names: all checks passed");
}

main();
