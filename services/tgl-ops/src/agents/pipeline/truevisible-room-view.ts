// services/tgl-ops/src/agents/pipeline/truevisible-room-view.ts
// The TrueVisible build room page (22 Dec 2026): its own tab, TrueVisible only. Laid out like the Falkan Media
// build room: numbers at the top, who does what now, the plan day by day in phases, the agent roster, then
// connections, risks, costs and decisions. Everything comes from truevisible-room.ts.

import { esc, renderShell } from "./shell.js";
import { shortDay } from "./build-view.js";
import { ROOM, phaseProgress, roomProgress, type AgentStage, type RoomDay, type RoomLine } from "./truevisible-room.js";

const STAGES: AgentStage[] = ["Planned", "Built", "Tested", "Live"];

function dayRow(d: RoomDay): string {
  const chip = d.status === "done" ? `<span class="chip done">Done</span>` : d.status === "doing" ? `<span class="chip doing">In progress</span>` : d.status === "moved" ? `<span class="chip moved">Moved</span>` : `<span class="chip">Planned</span>`;
  const sub = [d.date ? shortDay(d.date) : "", d.note || ""].filter(Boolean).join(". ");
  return `<li class="day ${d.status}" id="day-${esc(d.n)}"><span class="dn">D${esc(d.n)}</span><div><b>${esc(d.title)}</b>${sub ? `<span class="sub">${esc(sub)}</span>` : ""}</div>${chip}</li>`;
}

function lines(title: string, rows: RoomLine[]): string {
  return `<section class="panel"><h2>${esc(title)}</h2><ul class="list">${rows.map((r) => `<li><div><b>${esc(r.name)}</b><span class="sub">${esc(r.detail)}</span></div><span class="pill ${r.tone}">${esc(r.state)}</span></li>`).join("")}</ul></section>`;
}

export function renderTrueVisibleRoomMain(): string {
  const p = roomProgress();
  const live = ROOM.agents.filter((a) => a.stage === "Live").length;
  const stats = `<section class="panel stats">
<div><span class="k">Build progress</span><b class="v">${p.percent}%</b><i class="bar"><i style="width:${p.percent}%"></i></i><span class="sub">${p.done} of ${p.total} build days done</span></div>
<div><span class="k">Next day</span><b class="v">${p.next ? esc(p.next.n) : "Done"} <small>/ ${esc(p.last)}</small></b><span class="sub">${p.next ? esc(p.next.title) : "Every day is built"}</span></div>
<div><span class="k">Paying customers</span><b class="v">${ROOM.customers.paying}</b><span class="sub">${esc(ROOM.customers.goal)}</span></div>
<div><span class="k">Monthly revenue</span><b class="v">${esc(ROOM.customers.revenue)}</b><span class="sub">Outside trials running: ${ROOM.customers.trials}</span></div>
<div><span class="k">Agents live</span><b class="v">${live} <small>/ ${ROOM.agents.length}</small></b><span class="sub">Running on our own two brands</span></div>
</section>`;
  const todo = (title: string, items: string[]) => `<section class="panel"><h2>${esc(title)} <span class="count">${items.length}</span></h2><ul class="todo">${items.map((t) => `<li><span class="box" aria-hidden="true"></span>${esc(t)}</li>`).join("")}</ul></section>`;
  const plan = `<section class="panel" id="plan"><h2>Build plan, day by day <span class="count">${p.done} of ${p.total} done</span></h2><p class="lead">Days 1 to 15 belong to the outreach machine. TrueVisible starts at Day 16.</p>${ROOM.phases.map((ph, i) => {
    const pp = phaseProgress(ph);
    return `<div class="phase"><div class="phead"><h3>${i + 1}. ${esc(ph.title)}</h3><span class="range">${esc(pp.range)} · ${pp.done}/${pp.total}</span></div><p class="lead">${esc(ph.goal)}</p><ul class="days">${ph.days.map(dayRow).join("")}</ul></div>`;
  }).join("")}
<div class="phase"><div class="phead"><h3>Not scheduled yet</h3><span class="range">${ROOM.unscheduled.length} items</span></div><p class="lead">Agreed as gaps on 22 Dec. None has a build day; Tejinder decides the order.</p><ul class="days">${ROOM.unscheduled.map((u) => `<li class="day"><span class="dn">Later</span><div><b>${esc(u)}</b></div><span class="chip">No day yet</span></li>`).join("")}</ul></div></section>`;
  const roster = `<section class="panel" id="agents"><h2>Agent roster <span class="count">${ROOM.agents.length}</span></h2><p class="lead">Planned, built, tested, live.</p><table><thead><tr><th>Agent</th><th>Day</th><th>Stage</th></tr></thead><tbody>${ROOM.agents.map((a) => {
    const at = STAGES.indexOf(a.stage);
    return `<tr><td><b>${esc(a.name)}</b><span class="sub">${esc(a.job)}</span></td><td class="dn">${a.day === "Later" ? "Later" : `D${esc(a.day)}`}</td><td><span class="dots" aria-hidden="true">${STAGES.map((_, i) => `<i${i <= at ? ' class="on"' : ""}></i>`).join("")}</span><span class="sub">${esc(a.stage)}</span></td></tr>`;
  }).join("")}</tbody></table></section>`;
  const decisions = `<section class="panel" id="decisions"><h2>Decisions log <span class="count">${ROOM.decisions.length}</span></h2><ul class="dec">${ROOM.decisions.map((d) => `<li><span class="when">${esc(shortDay(d.date))}</span><span>${esc(d.what)}</span></li>`).join("")}</ul></section>`;
  return `<p class="now"><b>Where it stands.</b> ${esc(ROOM.now)}</p>
${stats}
<div class="row two">${todo("Your tasks now", ROOM.yourTasks)}${todo("Claude's tasks now", ROOM.claudeTasks)}</div>
<div class="row split">${plan}${roster}</div>
<div class="row three">${lines("Connections", ROOM.connections)}${lines("Risks and blockers", ROOM.risks)}${lines("Running costs", ROOM.costs)}</div>
<div class="row">${decisions}</div>
<p class="foot">Checked against the code, the build reports and the handover from the sales-system chat on ${esc(shortDay(ROOM.checked))}. Claude updates this page with each change.</p>`;
}

const ROOM_CSS = `.now{background:var(--ink);color:var(--paper);border-radius:14px;padding:12px 18px;margin-bottom:16px;font-size:.92rem}.now b{color:var(--mustard)}
.stats{display:grid;grid-template-columns:1.6fr repeat(4,minmax(0,1fr));gap:20px;margin-bottom:16px}
.stats .k{display:block;font-size:.8rem;color:var(--mute)}.stats .v{display:block;font-size:1.9rem;letter-spacing:-.03em;line-height:1.15}.stats .v small{font-size:1rem;color:var(--mute);font-weight:500}
.bar{display:block;height:8px;border-radius:999px;background:var(--paper-2);margin:6px 0 4px;overflow:hidden}.bar i{display:block;height:100%;background:var(--terra);border-radius:999px}
.todo{list-style:none;margin:0;padding:0}.todo li{display:grid;grid-template-columns:18px 1fr;gap:10px;padding:6px 0;align-items:start}
.box{width:15px;height:15px;border:2px solid var(--ink);border-radius:4px;margin-top:3px;background:var(--white)}
.row.split{grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);align-items:start}
.phase{border-top:1px solid var(--paper-2);padding-top:14px;margin-top:14px}.phase:first-of-type{border-top:0;margin-top:0;padding-top:0}
.phead{display:flex;justify-content:space-between;gap:12px;align-items:baseline;flex-wrap:wrap}.phead h3{font-size:.98rem}.range{font-size:.82rem;color:var(--mute);font-variant-numeric:tabular-nums;white-space:nowrap}
.phase .lead{margin:2px 0 6px}
.days{list-style:none;margin:0;padding:0}.day{display:grid;grid-template-columns:46px 1fr auto;gap:10px;align-items:start;padding:7px 0}
.dn{font-size:.78rem;color:var(--mute);font-variant-numeric:tabular-nums;white-space:nowrap;padding-top:2px}
.day b{font-weight:500}.day.done b{color:var(--ink-2)}
.chip{font-size:.72rem;font-weight:600;border-radius:999px;padding:2px 10px;white-space:nowrap;background:var(--paper-2);color:var(--mute)}
.chip.done{background:#E3EEDC;color:var(--sage-dk)}.chip.doing{background:#F7EBCB;color:#7A5A12}.chip.moved{background:#F6DDD3;color:var(--terra-text)}
.dots{display:flex;gap:4px;margin-top:5px}.dots i{width:16px;height:5px;border-radius:999px;background:var(--grey)}.dots i.on{background:var(--mustard)}
#agents td{padding:7px 10px 7px 0}#agents .sub{margin-top:0}
.dec{list-style:none;margin:0;padding:0}.dec li{display:grid;grid-template-columns:70px 1fr;gap:12px;padding:8px 0;border-bottom:1px solid var(--paper-2)}.dec li:last-child{border-bottom:0}.when{font-size:.8rem;color:var(--mute);white-space:nowrap;padding-top:2px}
@media (max-width:900px){.stats{grid-template-columns:repeat(2,minmax(0,1fr))}.stats>div:first-child{grid-column:1/-1}.row.split{grid-template-columns:1fr}}
@media (max-width:600px){.day{grid-template-columns:40px 1fr}.day .chip{grid-column:2;justify-self:start}#agents table thead{display:none}}`;

export function renderTrueVisibleRoomPage(email: string): string {
  return renderShell({
    title: "TrueVisible build room",
    tab: "truevisible",
    email,
    heading: `TrueVisible <span class="acc">build room.</span>`,
    subline: ROOM.mission,
    main: renderTrueVisibleRoomMain(),
    css: ROOM_CSS,
  });
}
