/*
 * Planet Basketball — league generation checks (Build 9).
 * Run from the project folder:  node tests/league.test.js
 *
 * 1. Shape: 29 franchises, 17 candidates each, unique ids and names.
 * 2. Same rules as the user's team: one shared generator, same roll count,
 *    every record valid, and the same odds over many leagues.
 * 3. CPU cuts: two cut, three kept per position, the strongest kept.
 * 4. CPU depth chart: starter, bench, reserve by strength, with tie-breaks.
 * 5. Counts: 450 active players, each on one franchise at one position.
 */
"use strict";
global.window = {};
require("../js/league-data.js");
require("../js/founding-deck.js");
require("../js/positions.js");
require("../js/name-bank.js");
require("../js/names.js");
require("../js/tier-generator.js");
require("../js/league.js");
const PB = global.window.PB;

let failed = 0;
function check(name, ok, detail) {
  if (!ok) failed++;
  console.log((ok ? "PASS  " : "FAIL  ") + name + (detail ? "  " + detail : ""));
}
const TIERS = ["bronze", "silver", "gold", "platinum", "diamond"];
const POS = ["PG", "SG", "SF", "PF", "C"];
const within = (got, e, n) => e === 0 ? got === 0 : Math.abs(got - e) <= 5 * Math.sqrt(e * (100 - e) / n);
// Small seeded generator so a league can be reproduced.
const seeded = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// 1. Shape
const USER = "guardians";
const registry = PB.createNameRegistry([]);
const userPool = PB.generateFoundingPool(undefined, undefined, registry);
const league = PB.generateLeague(USER, undefined, registry);
const ids = Object.keys(league);
check("29 franchises, every one except the user's", ids.length === 29 && !league[USER] &&
  PB.FRANCHISES.every(f => f.id === USER || league[f.id]));
check("each franchise has 17 candidates, 2 cut", ids.every(id => league[id].players.length === 17 && league[id].cutPlayerIds.length === 2));
const all = [].concat(...ids.map(id => league[id].players));
check("493 candidates with league-wide unique ids, none clashing with the user's", all.length === 493 &&
  new Set(all.map(p => p.id)).size === 493 && all.every(p => !userPool.some(u => u.id === p.id)));
check("ids name their franchise", ids.every(id => league[id].players.every((p, i) => p.id === PB.leaguePlayerId(id, i))) &&
  PB.leaguePlayerId("titans", 0) === "titans-p01" && PB.leaguePlayerId("titans", 16) === "titans-p17");
const names = all.map(p => p.name).concat(userPool.map(p => p.name));
check("510 candidate names, all different, all in the registry", new Set(names.map(n => n.toLowerCase())).size === 510 &&
  registry.size() === 510 && names.every(n => registry.has(n)));

// 2. Same rules as the user
check("records have the same fields as the user's", all.every(p => Object.keys(p).sort().join() === Object.keys(userPool[0]).sort().join()));
const a1 = PB.generateFoundingPool(seeded(7));
const a2 = PB.generateFoundingPool(seeded(7), slot => "x-" + slot.id);
check("a CPU pool is the user's pool with different ids: same rolls give the same players and names",
  a1.every((p, i) => JSON.stringify({ ...p, id: 0 }) === JSON.stringify({ ...a2[i], id: 0 })) && a2[0].id === "x-fp-01");
const c1 = PB.generateCpuFranchise("titans", seeded(7));
check("generateCpuFranchise uses that same generator", c1.players.every((p, i) => JSON.stringify({ ...p, id: 0 }) === JSON.stringify({ ...a1[i], id: 0 })));
check("same seed gives the same league; different seed a different one",
  JSON.stringify(PB.generateLeague(USER, seeded(11))) === JSON.stringify(PB.generateLeague(USER, seeded(11))) &&
  JSON.stringify(PB.generateLeague(USER, seeded(11))) !== JSON.stringify(PB.generateLeague(USER, seeded(12))));
check("franchises differ from one another", new Set(ids.map(id => league[id].players.map(p => p.currentRating).join())).size === 29);

const LEAGUES = 400;
const tierCount = { starters: {}, bench: {}, reserves: {}, star: {} }, potCount = { starters: {}, bench: {}, reserves: {} };
const starPos = {}, byFranchise = {};
let bad = 0, cutBad = 0, chartBad = 0, orderBad = 0, starCut = 0, packCut = 0, dupe = 0, total = 0;
const poolOf = i => (i < 5 ? "starters" : i < 10 ? "bench" : i < 15 ? "reserves" : "star");
for (let n = 0; n < LEAGUES; n++) {
  const lg = PB.generateLeague(PB.FRANCHISES[n % 30].id);
  const active = new Set();
  for (const fid of Object.keys(lg)) {
    const { players, cutPlayerIds, depthChart } = lg[fid];
    const byId = Object.fromEntries(players.map(p => [p.id, p]));
    players.forEach((p, i) => {
      total++;
      const star = i >= 15;
      if (!PB.tierForRating(p.currentRating) || PB.tierForRating(p.currentRating).id !== p.currentTier ||
          p.potentialRating < PB.minimumPotential(p.currentRating) || p.potentialRating > 99 ||
          PB.tierForRating(p.potentialRating).id !== p.potentialTier || (star && p.potentialRating < 75) ||
          !PB.attributesMatchOverall(p.attributes, p.currentRating) ||
          !Number.isInteger(p.seasonsLeft) || p.seasonsLeft < 1 || p.seasonsLeft > 15 ||
          (star ? !POS.includes(p.position) : p.position !== POS[i % 5]) ||
          p.drawId !== ["starters-pack", "bench-pack", "reserves-pack", "star-card-1", "star-card-2"][i < 15 ? Math.floor(i / 5) : i - 12]) bad++;
      const c = tierCount[poolOf(i)]; c[p.currentTier] = (c[p.currentTier] || 0) + 1;
      if (star) starPos[p.position] = (starPos[p.position] || 0) + 1;
    });
    const fr = byFranchise[fid] = byFranchise[fid] || { n: 0, sum: 0 };
    // cuts
    const kept = players.filter(p => !cutPlayerIds.includes(p.id));
    if (cutPlayerIds.length !== 2 || new Set(cutPlayerIds).size !== 2 || kept.length !== 15 ||
        !POS.every(pos => kept.filter(p => p.position === pos).length === 3)) cutBad++;
    cutPlayerIds.forEach(id => { if (+id.slice(-2) > 15) starCut++; else packCut++; });
    // no cut player is stronger than a kept one at their position
    cutPlayerIds.forEach(id => { if (kept.some(k => k.position === byId[id].position && PB.compareStrength(byId[id], k) < 0)) cutBad++; });
    // depth chart
    const flat = [].concat(...POS.map(pos => depthChart[pos] || []));
    if (flat.length !== 15 || new Set(flat).size !== 15 || flat.slice().sort().join() !== kept.map(p => p.id).sort().join() ||
        !POS.every(pos => depthChart[pos].length === 3 && depthChart[pos].every(id => byId[id].position === pos))) chartBad++;
    POS.forEach(pos => { const g = depthChart[pos].map(id => byId[id]);
      if (PB.compareStrength(g[0], g[1]) > 0 || PB.compareStrength(g[1], g[2]) > 0 ||
          g[0].currentRating < g[1].currentRating || g[1].currentRating < g[2].currentRating) orderBad++; });
    flat.forEach(id => { if (active.has(id)) dupe++; active.add(id); fr.n++; fr.sum += byId[id].currentRating; });
  }
  if (active.size !== 435) dupe++;
}
check(`every CPU candidate obeys every generation rule (${total.toLocaleString()} players)`, bad === 0);
const ODDS = { starters: [20, 50, 22, 7.5, 0.5], bench: [70, 22, 7.5, 0.5, 0], reserves: [92, 7.5, 0.5, 0, 0], star: [20, 50, 22, 7.5, 0.5] };
for (const pool of Object.keys(ODDS)) {
  const n = LEAGUES * 29 * (pool === "star" ? 2 : 5);
  const pct = TIERS.map(t => (tierCount[pool][t] || 0) / n * 100);
  check(`CPU ${pool}: current tiers match the user's odds (${n.toLocaleString()} players)`,
    pct.every((p, i) => within(p, ODDS[pool][i], n)), pct.map(p => p.toFixed(2) + "%").join(" / "));
}
const sn = LEAGUES * 29 * 2, sp = POS.map(p => (starPos[p] || 0) / sn * 100);
check("CPU Star Cards: each position 20%", sp.every(p => within(p, 20, sn)), sp.map(p => p.toFixed(2) + "%").join(" / "));
const means = Object.values(byFranchise).map(f => f.sum / f.n);
check("no franchise is favoured: average active overall is level across all 30",
  Object.keys(byFranchise).length === 30 && Math.max(...means) - Math.min(...means) < 0.9,  // chance alone spreads 30 such means about 0.5 apart
  "lowest " + Math.min(...means).toFixed(2) + ", highest " + Math.max(...means).toFixed(2));

// 3 + 4. Cuts and depth chart
check("every CPU franchise cuts two and keeps three per position, never a stronger player than one it keeps", cutBad === 0,
  (LEAGUES * 29).toLocaleString() + " franchises; Star Cards cut " + (starCut / (starCut + packCut) * 100).toFixed(1) + "% of the time");
check("every depth chart holds its 15 kept players once each, in their own positions", chartBad === 0);
check("starter, bench, reserve are in descending current overall", orderBad === 0);
const mk = (id, position, cur, pot, sl) => ({ id, position, currentRating: cur, potentialRating: pot, seasonsLeft: sl });
const base = [];
POS.forEach((pos, k) => { for (let j = 0; j < 3; j++) base.push(mk("b-" + pos + j, pos, 60 + j, 70, 5)); });
const tie = PB.buildCpuRoster(base.filter(p => p.position !== "PG").concat([
  mk("t-5", "PG", 70, 80, 9), mk("t-4", "PG", 70, 80, 9), mk("t-3", "PG", 70, 80, 12), mk("t-2", "PG", 70, 85, 2), mk("t-1", "PG", 71, 71, 1)
]));
check("tie-breaks: overall, then potential, then seasons left, then id",
  tie.depthChart.PG.join() === "t-1,t-2,t-3" && tie.cutPlayerIds.join() === "t-4,t-5", tie.depthChart.PG.join() + " | cut " + tie.cutPlayerIds.join());
const before = JSON.stringify(league);
ids.forEach(id => PB.buildCpuRoster(league[id].players));
check("building a roster never changes a player record", JSON.stringify(league) === before);
let threw = false;
try { PB.buildCpuRoster(base.filter(p => p.id !== "b-C0")); } catch (e) { threw = true; }
check("a pool short at a position is refused, not patched", threw);

// 5. Counts
check("435 CPU players are active once each, across all checked leagues", dupe === 0);
const activeIds = [].concat(...ids.map(id => [].concat(...POS.map(pos => league[id].depthChart[pos]))));
check("league total: 29 x 15 + the user's 15 = 450 active players", activeIds.length === 435 && new Set(activeIds).size === 435 && activeIds.length + 15 === 450);

console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
