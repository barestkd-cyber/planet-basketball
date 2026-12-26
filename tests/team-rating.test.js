/*
 * Planet Basketball — team overall checks (Build 12).
 * Run from the project folder:  node tests/team-rating.test.js
 */
"use strict";
global.window = {};
["league-data", "founding-deck", "positions", "name-bank", "names", "tier-generator", "league", "trade", "team-rating"]
  .forEach(f => require("../js/" + f + ".js"));
const PB = global.window.PB;
let failed = 0;
function check(name, ok, detail) { if (!ok) failed++; console.log((ok ? "PASS  " : "FAIL  ") + name + (detail ? "  " + detail : "")); }

const players = {};
const mk = rows => { const chart = {}; PB.POSITIONS.forEach((pos, i) => { chart[pos.id] = rows[i].map((r, j) => { const id = pos.id + j + Math.random(); players[id] = { id, position: pos.id, currentRating: r, potentialRating: 99 }; return id; }); }); return chart; };
const g = id => players[id];
const flat = (s, b, r) => mk([[s, b, r], [s, b, r], [s, b, r], [s, b, r], [s, b, r]]);

check("weights are 60 / 30 / 10", PB.TEAM_OVR_WEIGHTS.join() === "0.6,0.3,0.1");
check("document example: 80 / 72 / 60 gives 76", PB.teamOverall(flat(80, 72, 60), g) === 76);
check("role averages are plain means of the five players in each role", PB.roleAverages(mk([[90, 70, 50], [80, 72, 60], [85, 71, 55], [75, 73, 65], [70, 74, 70]]), g).join() === "80,72,60");
check("uneven roster: same averages, same 76", PB.teamOverall(mk([[90, 70, 50], [80, 72, 60], [85, 71, 55], [75, 73, 65], [70, 74, 70]]), g) === 76);
check("rounds to the nearest whole number", PB.teamOverall(flat(75, 75, 80), g) === 76 && PB.teamOverall(flat(75, 76, 75), g) === 75 && PB.teamOverall(flat(70, 71, 72), g) === 71);
check("an exact half rounds up, without float noise", PB.teamOverall(flat(75, 75, 80), g) === 76 && PB.teamOverall(flat(77, 71, 60), g) === 74 && PB.teamOverall(flat(65, 60, 55), g) === 63);
check("potential plays no part", (() => { const c = flat(80, 72, 60); Object.values(players).forEach(p => { p.potentialRating = 50; }); return PB.teamOverall(c, g) === 76; })());
const c = mk([[90, 60, 50], [80, 72, 60], [80, 72, 60], [80, 72, 60], [80, 72, 60]]);
const before = PB.teamOverall(c, g); [c.PG[0], c.PG[2]] = [c.PG[2], c.PG[0]]; const after = PB.teamOverall(c, g);
check("a role swap changes the rating: the roles count, not who was drawn where", before === 76 && after === 72, before + " -> " + after);
check("no chart, a short chart or a missing player gives no rating", PB.teamOverall(null, g) === null && PB.teamOverall({ PG: [] }, g) === null && PB.teamOverall({ ...c, C: [c.C[0], c.C[1], "nobody"] }, g) === null);

// flexible reserves (V0.12.1): starters 80, bench 72, and five reserves at uneven positions
const flex = flat(80, 72, 0); const pg = id => { const idn = "r" + Math.random(); players[idn] = { id: idn, position: id, currentRating: 0 }; return idn; };
PB.POSITIONS.forEach(pos => { flex[pos.id] = flex[pos.id].slice(0, 2); });
[["PG", 70], ["PG", 65], ["PG", 60], ["SF", 55], ["C", 50]].forEach(([pos, r]) => { const id = pg(pos); players[id].currentRating = r; flex[pos].push(id); });
check("flexible reserves: the reserve average is over the five reserves whatever their positions", PB.roleAverages(flex, g).join() === "80,72,60" && PB.teamOverall(flex, g) === 76);
check("PG 5, SG 2, SF 3, PF 2, C 3 is a rated roster", PB.POSITIONS.map(p => flex[p.id].length).join() === "5,2,3,2,3");
const short = { ...flex, SG: flex.SG.slice(0, 1) };
check("a roster with one player at a position, or not 15 players, has no rating", PB.teamOverall(short, g) === null && PB.teamOverall({ ...flex, PG: flex.PG.slice(0, 4) }, g) === null);

const seeded = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const league = PB.generateLeague("none", seeded(3)); const all = {}; Object.values(league).forEach(f => f.players.forEach(p => { all[p.id] = p; }));
const ovrs = Object.values(league).map(f => PB.teamOverall(f.depthChart, id => all[id]));
const byHand = Object.values(league).map(f => { const avg = r => PB.POSITIONS.reduce((s, p) => s + all[f.depthChart[p.id][r]].currentRating, 0) / 5; return Math.round(Math.round((avg(0) * 0.6 + avg(1) * 0.3 + avg(2) * 0.1) * 1e6) / 1e6); });
check("all 30 generated franchises get a rating from the same sum", ovrs.length === 30 && ovrs.every((o, i) => Number.isInteger(o) && o === byHand[i]), "range " + Math.min(...ovrs) + " to " + Math.max(...ovrs));
const frozen = JSON.stringify(all); Object.values(league).forEach(f => PB.teamOverall(f.depthChart, id => all[id]));
check("reading a rating changes nothing", JSON.stringify(all) === frozen);

console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
