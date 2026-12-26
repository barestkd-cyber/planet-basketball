/*
 * Planet Basketball — trade checks (Build 11, cross-position trades V0.12.1).
 * Run from the project folder:  node tests/trade.test.js
 */
"use strict";
global.window = {};
["league-data", "founding-deck", "positions", "name-bank", "names", "tier-generator", "league", "trade"]
  .forEach(f => require("../js/" + f + ".js"));
const PB = global.window.PB;

let failed = 0;
function check(name, ok, detail) {
  if (!ok) failed++;
  console.log((ok ? "PASS  " : "FAIL  ") + name + (detail ? "  " + detail : ""));
}
const seeded = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const near = (a, b) => Math.abs(a - b) < 1e-9;
const P = (id, position, ovr, pot, y) => ({ id, position, currentRating: ovr, potentialRating: pot, seasonsLeft: y });

// ---- Base value
const v = (o, p, y) => PB.baseTradeValue(P("x", "PG", o, p, y));
check("base value matches the four approved examples",
  near(v(89, 92, 2), 41.76) && near(v(76, 84, 14), 47.6) && near(v(61, 96, 11), 45.2) && near(v(70, 95, 3), 28.1),
  [v(89, 92, 2), v(76, 84, 14), v(61, 96, 11), v(70, 95, 3)].map(x => x.toFixed(2)).join(", "));
check("base value is not rounded", v(89, 92, 2) !== 41.8 && near(v(63, 70, 7), 13 + 7 * 0.6 * 0.7 + 8.4));
check("potential counts in full from 10 seasons up, and never below zero", near(v(60, 80, 10), v(60, 80, 15) - 5 * 1.2) && near(v(80, 80, 5), 36));
let minV = Infinity; for (let o = 50; o <= 99; o++) minV = Math.min(minV, v(o, o, 1));
check("every possible player has a positive value", minV > 0, "lowest " + minV.toFixed(1));

// ---- Fixed rosters for exact fit maths
const players = {};
const mk = (prefix, ratings) => { const chart = {}; PB.POSITIONS.forEach((pos, pi) => { chart[pos.id] = ratings[pi].map((r, i) => {
  const p = P(prefix + "-" + pos.id + (i + 1), pos.id, r, r + 5, 8); players[p.id] = p; return p.id; }); }); return chart; };
const getP = id => players[id];
const U = mk("u", [[80, 70, 60], [81, 71, 61], [82, 72, 62], [83, 73, 63], [84, 74, 64]]);
const C = mk("c", [[75, 65, 55], [76, 66, 56], [77, 67, 57], [78, 68, 58], [79, 69, 59]]);
const snapshot = JSON.stringify([players, U, C]);
const base = id => PB.baseTradeValue(getP(id));

let e = PB.evaluateTrade(C, ["u-PG3"], ["c-PG1"], getP);
check("outgoing uses the CPU player's current role (starter x1.15)", near(e.outgoing, base("c-PG1") * 1.15));
check("incoming uses the projected role: a 60 joins 65 and 55 as bench (x1.00)", near(e.incoming, base("u-PG3") * 1.0));
e = PB.evaluateTrade(C, ["u-PG3"], ["c-PG3"], getP);
check("a 60 joining 75 and 65 projects as reserve (x0.90); a CPU reserve leaves at x0.90", near(e.incoming, base("u-PG3") * 0.9) && near(e.outgoing, base("c-PG3") * 0.9));
e = PB.evaluateTrade(C, ["u-PG3"], ["c-PG2"], getP);
check("fit is the CPU's view: the user's reserve is worth bench value to a team where he would be second", near(e.incoming, base("u-PG3") * 1.0));
e = PB.evaluateTrade(C, ["u-PG1"], ["c-PG2"], getP);
check("an 80 joining 75 and 55 projects as starter (x1.15)", near(e.incoming, base("u-PG1") * 1.15) && near(e.outgoing, base("c-PG2")));
e = PB.evaluateTrade(C, ["u-PG1", "u-PG2", "u-SG3"], ["c-PG1", "c-PG3", "c-SG1"], getP);
// SG after the package is 66, 56 and the incoming 61: the 61 is bench.
check("whole package totals are exact", near(e.incoming, base("u-PG1") * 1.15 + base("u-PG2") * 1.0 + base("u-SG3") * 1.0) &&
  near(e.outgoing, base("c-PG1") * 1.15 + base("c-PG3") * 0.9 + base("c-SG1") * 1.15));
// ties: equal overall, then potential, seasons, id
players["t1"] = P("t1", "C", 69, 80, 8); players["t2"] = P("t2", "C", 69, 74, 12);
const roles = PB.rolesByStrength([players["c-C1"], players["c-C2"], players["t1"], players["t2"]]);
check("projected roles break ties by potential, then seasons, then id; third and later are all reserves", roles["c-C1"] === 0 && roles["t1"] === 1 && roles["t2"] === 2 && roles["c-C2"] === 2,
  JSON.stringify(roles));
// cross-position fit: a PG arriving for an SF is ranked among the CPU's PGs
e = PB.evaluateTrade(C, ["u-PG1"], ["c-SF3"], getP);
check("cross-position: an 80 PG joining 75, 65, 55 projects as starter; the SF reserve leaves at x0.90", near(e.incoming, base("u-PG1") * 1.15) && near(e.outgoing, base("c-SF3") * 0.9));
e = PB.evaluateTrade(C, ["u-PG3"], ["c-SF3"], getP);
check("cross-position: a 60 PG joining 75, 65, 55 is third, a reserve (x0.90)", near(e.incoming, base("u-PG3") * 0.9));
e = PB.evaluateTrade(C, ["u-PG3", "u-PG2"], ["c-SF3", "c-SF2"], getP);
check("cross-position: a 70 and a 60 joining 75, 65, 55 are bench (x1.00) and a reserve (x0.90)", near(e.incoming, base("u-PG2") * 1.0 + base("u-PG3") * 0.9) && near(e.outgoing, base("c-SF3") * 0.9 + base("c-SF2") * 1.0));
const Cdeep = { ...C, PG: ["c-PG1", "c-PG2", "c-PG3", "u-PG3"], SF: ["c-SF1", "c-SF2"] };
check("a CPU fourth-string player leaves at the reserve multiplier", near(PB.evaluateTrade(Cdeep, ["u-SF3"], ["u-PG3"], getP).outgoing, base("u-PG3") * 0.9));
check("evaluating never changes a player or a roster", JSON.stringify([Object.fromEntries(Object.entries(players).filter(([k]) => k[0] !== "t")), U, C]) === snapshot);

// ---- Probability and outlook
const prob = ratio => Math.min(1, Math.max(0, (1.15 - 1 / ratio) / 0.30));
const table = [[0.80, 0], [0.90, 0.13], [0.95, 0.32], [1.00, 0.50], [1.05, 0.66], [1.10, 0.80], [1.15, 0.93], [1.20, 1]];
check("acceptance chance matches the approved table", table.every(([r, p]) => Math.abs(prob(r) - p) < 0.006));
e = PB.evaluateTrade(C, ["u-PG3"], ["c-PG3"], getP);
check("evaluateTrade reports that same chance", near(e.probability, Math.min(1, Math.max(0, (1.15 - e.outgoing / e.incoming) / 0.30))));
check("outlook cutoffs: 0-15, 15-40, 40-60, 60-85, 85-100",
  [0, 0.15, 0.1501, 0.4, 0.4001, 0.6, 0.6001, 0.85, 0.8501, 1].map(p => PB.tradeOutlook(p).id).join() ===
  "very-unlikely,very-unlikely,unlikely,unlikely,fair,fair,likely,likely,very-likely,very-likely");

// ---- Decision
const fixed = x => () => x;
check("factor spans 0.85 to 1.15", near(PB.decideTrade(1, 1, fixed(0)).factor, 0.85) && near(PB.decideTrade(1, 1, fixed(1)).factor, 1.15) && near(PB.decideTrade(1, 1, fixed(0.5)).factor, 1));
check("accepts exactly when incoming x factor >= outgoing", PB.decideTrade(100, 100, fixed(0.5)).accepted && !PB.decideTrade(100, 100.01, fixed(0.5)).accepted &&
  PB.decideTrade(100, 114.99, fixed(1)).accepted && !PB.decideTrade(100, 115.01, fixed(1)).accepted && PB.decideTrade(100, 84.99, fixed(0)).accepted && !PB.decideTrade(100, 85.01, fixed(0)).accepted);
let rolls = 0; PB.decideTrade(100, 100, () => { rolls++; return 0.3; });
check("one roll for the whole package", rolls === 1);
const rng = seeded(11); const N = 200000; const buckets = new Array(10).fill(0); let lo = 9, hi = 0;
for (let i = 0; i < N; i++) { const f = PB.decideTrade(1, 1, rng).factor; lo = Math.min(lo, f); hi = Math.max(hi, f); buckets[Math.min(9, Math.floor((f - 0.85) / 0.03))]++; }
check("factor is uniform across the range", lo >= 0.85 && hi <= 1.15 && buckets.every(b => Math.abs(b / N - 0.1) < 0.004), "min " + lo.toFixed(4) + " max " + hi.toFixed(4));
for (const ratio of [0.9, 1, 1.1]) { let acc = 0; for (let i = 0; i < N; i++) if (PB.decideTrade(ratio * 100, 100, rng).accepted) acc++;
  check("observed acceptance at " + ratio * 100 + "% matches the formula", Math.abs(acc / N - prob(ratio)) < 0.005, (acc / N * 100).toFixed(1) + "% vs " + (prob(ratio) * 100).toFixed(1) + "%"); }
check("a far worse offer can never be accepted, a far better one always is", !PB.decideTrade(84, 100, fixed(1)).accepted && PB.decideTrade(118, 100, fixed(0)).accepted);

// ---- Legality
const ct = (g, t) => PB.checkTrade(U, C, g, t, getP);
check("1-for-1, 2-for-2 and 3-for-3 at matching positions are legal", ct(["u-PG1"], ["c-PG2"]).valid && ct(["u-PG1", "u-C3"], ["c-PG2", "c-C1"]).valid &&
  ct(["u-PG1", "u-PG2", "u-PG3"], ["c-PG1", "c-PG2", "c-PG3"]).valid);
check("a whole 15-for-15 swap is legal", ct(PB.chartIds(U), PB.chartIds(C)).valid);
check("empty and one-sided offers are refused with a reason", !ct([], []).valid && !ct(["u-PG1"], []).valid && !ct([], ["c-PG1"]).valid && ct([], ["c-PG1"]).problems.length === 1);
const cross = ct(["u-PG3"], ["c-SF3"]);
const row = (c, id) => c.positions.find(p => p.position.id === id);
check("a PG for an SF is legal: user ends PG 2, SF 4 and the CPU PG 4, SF 2", cross.valid && row(cross, "PG").user === 2 && row(cross, "SF").user === 4 &&
  row(cross, "PG").cpu === 4 && row(cross, "SF").cpu === 2 && row(cross, "PG").userWas === 3 && row(cross, "C").user === 3);
check("any starter for any other position's player is legal from three-per-position rosters", ct(["u-PG1"], ["c-C1"]).valid && ct(["u-SG2", "u-PF1"], ["c-C3", "c-PG2"]).valid);
const two = ct(["u-PG1", "u-PG2"], ["c-SF1", "c-C1"]);
check("leaving the user one PG is refused, saying so", !two.valid && two.problems.length === 1 && /^You would have 1 PG\. Every team needs at least 2/.test(two.problems[0]));
const cpuShort = PB.checkTrade(U, C, ["u-PG1", "u-SG1"], ["c-SF1", "c-SF2"], getP, "The Titans");
check("leaving the CPU one SF is refused, naming the team", !cpuShort.valid && cpuShort.problems.length === 1 && /^The Titans would have 1 SF\./.test(cpuShort.problems[0]));
const both = ct(["u-PG1", "u-PG2", "u-PG3"], ["c-SF1", "c-SF2", "c-SF3"]);
check("every shortage on both teams is listed", !both.valid && both.problems.length === 2 && /You would have 0 PG/.test(both.problems[0]) && /would have 0 SF/.test(both.problems[1]));
const uneven = ct(["u-PG1", "u-PG2"], ["c-PG1"]);
check("uneven offers are refused, with the numbers", !uneven.valid && /sending 2 and asking for 1/.test(uneven.problems[0]));
check("players not on the right roster, or listed twice, are refused", !ct(["c-PG1"], ["c-PG2"]).valid && !ct(["u-PG1"], ["u-PG2"]).valid && !ct(["u-PG1", "u-PG1"], ["c-PG1", "c-PG2"]).valid && !ct(["nobody"], ["c-PG1"]).valid);
check("position counts are reported", JSON.stringify(ct(["u-PG1", "u-C3"], ["c-PG2", "c-C1"]).positions.map(p => [p.position.id, p.give, p.get, p.user, p.cpu])) ===
  '[["PG",1,1,3,3],["SG",0,0,3,3],["SF",0,0,3,3],["PF",0,0,3,3],["C",1,1,3,3]]');
// the limits: 7 at one position and 2 at the rest is legal; 8 is impossible, 1 is refused
const U7 = { PG: ["u-PG1", "u-PG2", "u-PG3", "c-PG1", "c-PG2", "c-PG3"], SG: ["u-SG1", "u-SG2", "u-SG3"], SF: ["u-SF1", "u-SF2"], PF: ["u-PF1", "u-PF2"], C: ["u-C1", "u-C2"] };
const C7 = { PG: ["x-PG1", "x-PG2"], SG: ["c-SG1", "c-SG2", "c-SG3"], SF: ["c-SF1", "c-SF2", "c-SF3", "u-SF3"], PF: ["c-PF1", "c-PF2", "c-PF3", "u-PF3"], C: ["c-C1", "c-C2"] };
players["x-PG1"] = P("x-PG1", "PG", 70, 75, 5); players["x-PG2"] = P("x-PG2", "PG", 68, 75, 5); players["x-PG3"] = P("x-PG3", "PG", 66, 75, 5);
C7.PG.push("x-PG3"); C7.SF.pop();   // CPU: PG 3, SG 3, SF 3, PF 4, C 2 = 15
check("test rosters are legal shapes", PB.isRosterChart(U7) && PB.isRosterChart(C7) && PB.chartIds(U7).length === 15);
const seven = PB.checkTrade(U7, C7, ["u-SG3"], ["x-PG3"], getP);
check("a team may reach seven at one position with two at each of the others", seven.valid && row(seven, "PG").user === 7 && row(seven, "SG").user === 2 && row(seven, "PG").cpu === 2);
check("isRosterChart: 2-7 per position and 15 in all", PB.MAX_PER_POSITION === 7 && PB.RESERVE_COUNT === 5 &&
  PB.isRosterChart({ PG: ["a", "b", "c", "d", "e", "f", "g"], SG: ["h", "i"], SF: ["j", "k"], PF: ["l", "m"], C: ["n", "o"] }) &&
  !PB.isRosterChart({ PG: ["a", "b", "c", "d", "e", "f", "g", "p"], SG: ["h"], SF: ["j", "k"], PF: ["l", "m"], C: ["n", "o"] }) &&
  !PB.isRosterChart({ PG: ["a", "b", "c"], SG: ["h", "i", "x"], SF: ["j", "k", "y"], PF: ["l", "m", "z"], C: ["n", "o"] }) &&
  !PB.isRosterChart({ PG: ["a", "b", "c"], SG: ["h", "i", "x"], SF: ["j", "k", "y"], PF: ["l", "m", "z"], C: ["n", "o", "a"] }));
delete players["x-PG1"]; delete players["x-PG2"]; delete players["x-PG3"];

// ---- Charts after a trade
const U2 = { ...U, PG: ["u-PG3", "u-PG1", "u-PG2"] };  // user's manual order
let after = PB.userChartAfterTrade(U2, ["u-PG1"], ["c-PG2"], getP);
check("user chart: the starter keeps his manual role; the open bench place goes to the strongest spare PG", after.PG.join() === "u-PG3,u-PG2,c-PG2" && after.SG.join() === U.SG.join());
after = PB.userChartAfterTrade(U2, ["u-PG1"], ["c-PG1"], getP);
check("user chart: an arrival stronger than the existing reserve takes the open bench place", after.PG.join() === "u-PG3,c-PG1,u-PG2");
after = PB.userChartAfterTrade(U2, ["u-PG3", "u-PG2"], ["c-PG3", "c-PG1"], getP);
check("user chart: several open places are filled strongest first", after.PG.join() === "c-PG1,u-PG1,c-PG3");
after = PB.userChartAfterTrade(U2, ["u-PG2"], ["c-SF1"], getP);
check("user chart, cross-position: PG keeps starter and bench; the SF arrival joins the SF reserves", after.PG.join() === "u-PG3,u-PG1" && after.SF.join() === "u-SF1,u-SF2,u-SF3,c-SF1");
after = PB.userChartAfterTrade(U2, ["u-PG3"], ["c-SF1"], getP);
check("user chart, cross-position: a traded starter is replaced by the strongest spare, not by promoting the bench", after.PG.join() === "u-PG2,u-PG1" && PB.isRosterChart(after));
let cafter = PB.cpuChartAfterTrade(C, ["u-PG1", "u-C3"], ["c-PG2", "c-C1"], getP);
check("CPU chart: traded positions re-ranked by strength, others untouched", cafter.PG.join() === "u-PG1,c-PG1,c-PG3" && cafter.C.join() === "c-C2,u-C3,c-C3" && cafter.SG.join() === C.SG.join());
cafter = PB.cpuChartAfterTrade(C, ["u-PG3"], ["c-SF1"], getP);
check("CPU chart, cross-position: SF moves up to fill the starter place; PG gains a fourth in strength order", cafter.SF.join() === "c-SF2,c-SF3" && cafter.PG.join() === "c-PG1,c-PG2,u-PG3,c-PG3" && PB.isRosterChart(cafter));
check("chart functions return new charts and leave the originals alone", JSON.stringify([Object.fromEntries(Object.entries(players).filter(([k]) => k[0] !== "t")), U, C]) === snapshot);
cafter = PB.cpuChartAfterTrade(C, ["u-PG1", "u-C3"], ["c-PG2", "c-C1"], getP);

// ---- Offer identity
const k1 = PB.tradeKey("a", "b", C, ["u-PG1", "u-C3"], ["c-PG2", "c-C1"]);
check("same offer in any selection order is the same offer", k1 === PB.tradeKey("a", "b", C, ["u-C3", "u-PG1"], ["c-C1", "c-PG2"]));
check("a different player, franchise or CPU roster is a different offer", k1 !== PB.tradeKey("a", "b", C, ["u-PG1", "u-C2"], ["c-PG2", "c-C1"]) &&
  k1 !== PB.tradeKey("a", "x", C, ["u-PG1", "u-C3"], ["c-PG2", "c-C1"]) && k1 !== PB.tradeKey("a", "b", cafter, ["u-PG1", "u-C3"], ["c-PG2", "c-C1"]));

// ---- Generated league: random legal trades keep everything consistent
const league = PB.generateLeague("guardians", seeded(5));
const user = PB.generateCpuFranchise("guardians", seeded(6), PB.createNameRegistry([]));
const all = {}; Object.values(league).concat(user).forEach(f => f.players.forEach(p => { all[p.id] = p; }));
const g = id => all[id];
const frozen = JSON.stringify(all);
const charts = { guardians: user.depthChart }; Object.keys(league).forEach(k => { charts[k] = league[k].depthChart; });
const r = seeded(77); let trades = 0, bad = 0;
const cpuIds = Object.keys(league);
const pick = (ids, n) => { const pool = ids.slice(), out = []; while (out.length < n) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]); return out; };
let crossed = 0, refused = 0; const seenCounts = new Set();
for (let i = 0; i < 6000; i++) {
  const partner = cpuIds[Math.floor(r() * 29)];
  const n = 1 + Math.floor(r() * 3);
  const give = pick(PB.chartIds(charts.guardians), n), get = pick(PB.chartIds(charts[partner]), n);
  const verdict = PB.checkTrade(charts.guardians, charts[partner], give, get, g);
  // the verdict must agree with a plain count of the rosters after the swap
  const count = (c, out, inn) => PB.POSITIONS.map(pos => c[pos.id].filter(id => out.indexOf(id) === -1).length + inn.filter(id => g(id).position === pos.id).length);
  const legal = count(charts.guardians, give, get).every(x => x >= 2) && count(charts[partner], get, give).every(x => x >= 2);
  if (verdict.valid !== legal) bad++;
  if (!verdict.valid) { refused++; continue; }
  const ev = PB.evaluateTrade(charts[partner], give, get, g);
  if (!(ev.incoming > 0 && ev.outgoing > 0 && ev.probability >= 0 && ev.probability <= 1)) bad++;
  const keptLineup = PB.POSITIONS.map(pos => charts.guardians[pos.id].slice(0, 2));
  const nu = PB.userChartAfterTrade(charts.guardians, give, get, g), nc = PB.cpuChartAfterTrade(charts[partner], give, get, g);
  // a starter or bench player who was not traded keeps exactly that place
  if (!PB.POSITIONS.every((pos, pi) => keptLineup[pi].every((id, j) => give.indexOf(id) !== -1 || nu[pos.id][j] === id))) bad++;
  charts.guardians = nu; charts[partner] = nc; trades++;
  if (give.map(id => g(id).position).sort().join() !== get.map(id => g(id).position).sort().join()) crossed++;
  const sorted = PB.POSITIONS.every(pos => nc[pos.id].map(g).every((p, j, a) => j === 0 || PB.compareStrength(a[j - 1], p) <= 0));
  const shape = c => PB.isRosterChart(c) && PB.POSITIONS.every(pos => c[pos.id].length <= 7 && c[pos.id].every(id => g(id).position === pos.id)) && PB.chartReserves(c).length === 5;
  if (!sorted || !shape(nu) || !shape(nc)) bad++;
  PB.POSITIONS.forEach(pos => { seenCounts.add(nu[pos.id].length); seenCounts.add(nc[pos.id].length); });
}
check(crossed + " of them crossed positions; " + refused + " illegal offers were refused; position counts seen: " + [...seenCounts].sort().join(" "),
  crossed > 1500 && refused > 50 && Math.min(...seenCounts) === 2 && Math.max(...seenCounts) <= 7 && Math.max(...seenCounts) >= 5);
const active = [].concat(...Object.values(charts).map(PB.chartIds));
check(trades + " random 1- to 3-player trades of any positions: charts stay legal and CPU charts stay strength-ordered", bad === 0 && trades > 2000);
check("the league still has 450 active players, each on exactly one team", active.length === 450 && new Set(active).size === 450);
check("no player record changed in any way", JSON.stringify(all) === frozen);

console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
