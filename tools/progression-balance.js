/*
 * Planet Basketball — progression balance report (Build 16).
 *   node tools/progression-balance.js [seasons]
 *
 * Generates leagues and plays each one's full 82-game season twice from
 * the same starting point and the same game seeds: once with team XP and
 * development, once with XP switched off. Every franchise, the user's
 * included, spends through the CPU coach, so no team is steered.
 * Reports only; changes nothing in the game.
 */
"use strict";
global.window = {};
["league-data", "founding-deck", "positions", "name-bank", "names", "tier-generator", "league", "schedule", "trade",
  "team-rating", "progression", "sim", "state"].forEach(function (f) { require("../js/" + f + ".js"); });
const PB = global.window.PB;
const sel = PB.selection;
const SEASONS = Math.max(1, +process.argv[2] || 6);

// Seeded Math.random so a run can be repeated.
let seed = 20261226;
Math.random = function () { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const copy = (x) => JSON.parse(JSON.stringify(x));
const mean = (a) => a.length ? a.reduce((t, v) => t + v, 0) / a.length : 0;
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((v) => (v - m) * (v - m)))); };
const maxOf = (a) => a.reduce((m, v) => (v > m ? v : m), -Infinity);
const minOf = (a) => a.reduce((m, v) => (v < m ? v : m), Infinity);
function corr(x, y) { const mx = mean(x), my = mean(y); let a = 0, b = 0, c = 0; x.forEach((v, i) => { a += (v - mx) * (y[i] - my); b += (v - mx) ** 2; c += (y[i] - my) ** 2; }); return a / Math.sqrt(b * c); }
const f1 = (n) => n.toFixed(1), f2 = (n) => n.toFixed(2), pct = (n) => (100 * n).toFixed(1) + "%";

function newGame(i) {
  sel.newPlaythrough();
  const f = PB.FRANCHISES[(i * 7) % PB.FRANCHISES.length];
  sel.selectMode("dynasty"); sel.selectDivision(f.divisionId); sel.selectFranchise(f.id); sel.confirm(); sel.startFounding();
  PB.FOUNDING_DRAWS.forEach((d) => sel.revealDraw(d.id));
  sel.goToCuts();
  const by = {};
  sel.getRevealedPlayers().forEach((p) => (by[p.position] = by[p.position] || []).push(p));
  // Cut as a CPU would: the weakest two beyond three at a position.
  const keep = PB.buildCpuRoster(sel.getRevealedPlayers());
  keep.cutPlayerIds.forEach((id) => sel.toggleCut(id));
  sel.confirmRoster();
}
// The user's franchise spends exactly as a CPU franchise does.
function developUser(round) {
  const s = sel.get(), id = s.franchiseId;
  const players = sel.getDevelopment(id).eligible.map((e) => e.player);
  PB.cpuDevelop(players, () => sel.getBank(id).balance, (p, i) => sel.upgradeAttribute(p.id, i).ok,
    PB.progressionRng(PB.gameSeed(s.playthroughId, "develop:" + round + ":" + id)));
}
function playSeason(withXp) {
  const keep = [PB.XP.WIN, PB.XP.LOSS];
  if (!withXp) { PB.XP.WIN = 0; PB.XP.LOSS = 0; }
  let r;
  while ((r = sel.getNextRound()) !== null) { sel.playNextRound(); if (withXp) developUser(r); }
  PB.XP.WIN = keep[0]; PB.XP.LOSS = keep[1];
}
function seasonStats() {
  const games = sel.get().schedule.games;
  const margins = games.map((g) => Math.abs(g.homeScore - g.awayScore));
  const wins = PB.FRANCHISES.map((f) => sel.getRecord(f.id).wins);
  return { wins: wins, margin: mean(margins), big: margins.filter((m) => m >= 20).length / margins.length,
    close: margins.filter((m) => m <= 5).length / margins.length, points: mean(games.map((g) => (g.homeScore + g.awayScore) / 2)) };
}

const A = { wins: [], margin: [], big: [], close: [], points: [], best: [], worst: [], sixty: [] };
const B = { wins: [], margin: [], big: [], close: [], points: [], best: [], worst: [], sixty: [] };
const teams = [];      // per team-season with progression
const players = [];    // per rotation player with progression
let same = 0, fixtures = 0, overtaken = 0, positions = 0, ledgerChars = 0, purchases = 0;
const priceCount = { 60: 0, 90: 0, 120: 0, 180: 0 };

for (let n = 0; n < SEASONS; n++) {
  newGame(n);
  const start = copy(sel.get());
  const before = {};
  PB.FRANCHISES.forEach((f) => sel.getActivePlayers(f.id).forEach((p) => { before[p.id] = { ovr: p.currentRating, tier: p.currentTier, left: PB.upgradesLeft(p) }; }));
  const startTeam = {};
  PB.FRANCHISES.forEach((f) => { startTeam[f.id] = sel.getTeamOverall(f.id); });

  playSeason(false);
  const off = seasonStats();
  const offScores = sel.get().schedule.games.map((g) => g.homeScore > g.awayScore);

  if (!sel.load(copy(start))) throw new Error("could not reload the starting point");
  playSeason(true);
  const on = seasonStats();
  sel.get().schedule.games.forEach((g, i) => { fixtures++; if ((g.homeScore > g.awayScore) === offScores[i]) same++; });

  [[A, on], [B, off]].forEach(([T, st]) => {
    T.wins = T.wins.concat(st.wins); T.margin.push(st.margin); T.big.push(st.big); T.close.push(st.close); T.points.push(st.points);
    T.best.push(maxOf(st.wins)); T.worst.push(minOf(st.wins)); T.sixty.push(st.wins.filter((w) => w >= 60).length);
  });
  const prog = sel.get().progression;
  ledgerChars += JSON.stringify(prog).length; purchases += prog.upgrades.length;
  prog.upgrades.forEach((u) => { priceCount[u[4]]++; });
  const bought = {};
  prog.upgrades.forEach((u) => { bought[u[0]] = (bought[u[0]] || 0) + 1; });
  PB.FRANCHISES.forEach((f, i) => {
    const bank = sel.getBank(f.id);
    const rows = sel.getRotation(f.id);
    let count = 0;
    sel.getActivePlayers(f.id).forEach((p) => { count += bought[p.id] || 0; });
    teams.push({ name: f.name || f.id, league: n + 1, wins: on.wins[i], offWins: off.wins[i], earned: bank.earned, spent: bank.spent, balance: bank.balance, upgrades: count,
      startOvr: startTeam[f.id], endOvr: sel.getTeamOverall(f.id) });
    rows.forEach((r) => { positions++; if (r.bench.currentRating > r.starter.currentRating) overtaken++; });
    sel.getFranchiseChart(f.id).forEach((row) => row.slots.forEach((slot, k) => {
      const p = slot.player, was = before[p.id];
      if (!was) return;
      players.push({ name: p.name, pos: p.position, team: f.name || f.id, from: was.ovr, to: p.currentRating, pot: p.potentialRating, role: k === 0 ? "starter" : k === 1 ? "bench" : "reserve", tier: was.tier, seasons: p.seasonsLeft, gain: p.currentRating - was.ovr,
        room: was.left, capped: PB.upgradesLeft(p) === 0, wasCapped: was.left === 0, tierUp: p.currentTier !== was.tier });
    }));
  });
  process.stderr.write("season " + (n + 1) + " of " + SEASONS + "\n");
}

function line(label, a, b) { console.log((label + "                                        ").slice(0, 40) + (a + "            ").slice(0, 14) + b); }
console.log("\nPROGRESSION BALANCE — " + SEASONS + " leagues, " + SEASONS * 1230 + " games per column, " + SEASONS * 30 + " team-seasons\n");
line("", "With XP", "Without XP");
line("Points per team", f1(mean(A.points)), f1(mean(B.points)));
line("Average margin", f1(mean(A.margin)), f1(mean(B.margin)));
line("Decided by 5 or fewer", pct(mean(A.close)), pct(mean(B.close)));
line("Decided by 20+", pct(mean(A.big)), pct(mean(B.big)));
line("Best record, average season", f1(mean(A.best)) + " wins", f1(mean(B.best)) + " wins");
line("Best record, any season", maxOf(A.best) + " wins", maxOf(B.best) + " wins");
line("Worst record, average season", f1(mean(A.worst)) + " wins", f1(mean(B.worst)) + " wins");
line("Worst record, any season", minOf(A.worst) + " wins", minOf(B.worst) + " wins");
line("Spread of wins (sd)", f1(sd(A.wins)), f1(sd(B.wins)));
line("Teams with 60+ wins per season", f1(mean(A.sixty)), f1(mean(B.sixty)));
console.log("Same winner in both versions of a fixture: " + pct(same / fixtures));
console.log("Wins with XP against wins without, same team: correlation " + f2(corr(teams.map((t) => t.wins), teams.map((t) => t.offWins))) +
  "; average change " + f1(mean(teams.map((t) => Math.abs(t.wins - t.offWins)))) + " wins either way, largest " + maxOf(teams.map((t) => Math.abs(t.wins - t.offWins))));

console.log("\nXP ECONOMY (per franchise, one season)");
console.log("Earned    mean " + f1(mean(teams.map((t) => t.earned))) + "   min " + minOf(teams.map((t) => t.earned)) + "   max " + maxOf(teams.map((t) => t.earned)));
console.log("Spent     mean " + f1(mean(teams.map((t) => t.spent))) + "   min " + minOf(teams.map((t) => t.spent)) + "   max " + maxOf(teams.map((t) => t.spent)));
console.log("Unspent   mean " + f1(mean(teams.map((t) => t.balance))) + "   max " + maxOf(teams.map((t) => t.balance)));
console.log("Upgrades  mean " + f1(mean(teams.map((t) => t.upgrades))) + "   min " + minOf(teams.map((t) => t.upgrades)) + "   max " + maxOf(teams.map((t) => t.upgrades)) +
  "   (average price " + f1(mean(teams.map((t) => t.spent)) / mean(teams.map((t) => t.upgrades))) + " XP)");
console.log("By price: " + Object.keys(priceCount).map((k) => k + " XP " + pct(priceCount[k] / purchases)).join(", "));
console.log("Team OVR  start " + f1(mean(teams.map((t) => t.startOvr))) + "   end " + f1(mean(teams.map((t) => t.endOvr))) +
  "   largest rise " + maxOf(teams.map((t) => t.endOvr - t.startOvr)));
console.log("Ledger    " + Math.round(purchases / SEASONS) + " purchases a season, " + Math.round(ledgerChars / SEASONS) + " characters in the save");

console.log("\nFAIRNESS BETWEEN FRANCHISES");
const thirds = teams.slice().sort((a, b) => a.wins - b.wins);
const third = Math.floor(thirds.length / 3);
[["Bottom third by wins", thirds.slice(0, third)], ["Middle third", thirds.slice(third, 2 * third)], ["Top third", thirds.slice(2 * third)]].forEach(([label, list]) => {
  console.log((label + "                    ").slice(0, 24) + "wins " + f1(mean(list.map((t) => t.wins))) + "   earned " + f1(mean(list.map((t) => t.earned))) +
    "   upgrades " + f1(mean(list.map((t) => t.upgrades))) + "   unspent " + f1(mean(list.map((t) => t.balance))) + "   Team OVR +" + f2(mean(list.map((t) => t.endOvr - t.startOvr))));
});
console.log("Correlation, wins and upgrades bought: " + f2(corr(teams.map((t) => t.wins), teams.map((t) => t.upgrades))));

console.log("\nPLAYER GROWTH IN ONE SEASON (players on final rosters)");
function group(label, list) {
  if (!list.length) return;
  console.log((label + "                         ").slice(0, 26) + (list.length + "      ").slice(0, 7) + "gain +" + f2(mean(list.map((p) => p.gain))) + " OVR   most +" + f1(maxOf(list.map((p) => p.gain))) +
    "   reached potential " + pct(list.filter((p) => p.capped && !p.wasCapped).length / list.length) +
    "   started at potential " + pct(list.filter((p) => p.wasCapped).length / list.length) + "   changed tier " + pct(list.filter((p) => p.tierUp).length / list.length));
}
["starter", "bench", "reserve"].forEach((r) => group("Role: " + r, players.filter((p) => p.role === r)));
const rot = players.filter((p) => p.role !== "reserve");
["bronze", "silver", "gold", "platinum", "diamond"].forEach((t) => group("Rotation, " + t, rot.filter((p) => p.tier === t)));
[[1, 2], [3, 5], [6, 9], [10, 99]].forEach(([lo, hi]) => group("Rotation, " + lo + (hi > 20 ? "+" : "-" + hi) + " seasons left", rot.filter((p) => p.seasons >= lo && p.seasons <= hi)));
console.log("Positions where the bench player ended the season rated above the starter: " + overtaken + " of " + positions + " (" + pct(overtaken / positions) + ")");

console.log("\nTEAM OVR GROWTH IN ONE SEASON");
const rise = teams.map((t) => t.endOvr - t.startOvr);
console.log("Average +" + f2(mean(rise)) + "   smallest +" + f2(minOf(rise)) + "   largest +" + f2(maxOf(rise)));
[[70, 82, "70+ wins"], [55, 69, "55-69 wins"], [36, 54, "36-54 wins"], [0, 35, "35 or fewer"]].forEach(([lo, hi, label]) => {
  const list = teams.filter((t) => t.wins >= lo && t.wins <= hi);
  if (list.length) console.log((label + "              ").slice(0, 14) + (list.length + "    ").slice(0, 5) + "earned " + f1(mean(list.map((t) => t.earned))) + "   upgrades " + f1(mean(list.map((t) => t.upgrades))) +
    "   Team OVR " + f1(mean(list.map((t) => t.startOvr))) + " -> " + f1(mean(list.map((t) => t.endOvr))) + "  (+" + f2(mean(list.map((t) => t.endOvr - t.startOvr))) + ")");
});
console.log("\nHIGHEST-RATED TEAMS AT SEASON'S END");
teams.slice().sort((a, b) => b.endOvr - a.endOvr).slice(0, 10).forEach((t) => {
  console.log("League " + t.league + "  " + (t.name + "                          ").slice(0, 26) + f1(t.startOvr) + " -> " + f1(t.endOvr) + "   " + t.wins + " wins (" + t.offWins + " without XP)   " + t.upgrades + " upgrades");
});
console.log("Best team each league, start -> end: " + Array.from({ length: SEASONS }, (_, n) => {
  const l = teams.filter((t) => t.league === n + 1);
  return f1(maxOf(l.map((t) => t.startOvr))) + " -> " + f1(maxOf(l.map((t) => t.endOvr)));
}).join(", "));
console.log("\nBIGGEST INDIVIDUAL GAINS");
players.slice().sort((a, b) => b.gain - a.gain).slice(0, 10).forEach((p) => {
  console.log((p.name + "                          ").slice(0, 24) + (p.pos + "   ").slice(0, 4) + (p.role + "        ").slice(0, 9) + f1(p.from) + " -> " + f1(p.to) + "  (+" + f1(p.gain) + ")   potential " + p.pot);
});
const gains = rot.map((p) => p.gain);
console.log("Rotation players: gained 5+ OVR " + pct(gains.filter((g) => g >= 5).length / gains.length) + ", 3+ " + pct(gains.filter((g) => g >= 3).length / gains.length) +
  ", 1+ " + pct(gains.filter((g) => g >= 1).length / gains.length) + ", none " + pct(gains.filter((g) => g === 0).length / gains.length));
const open = rot.filter((p) => !p.wasCapped);
console.log("Rotation players with room at the start: " + open.length + ", gain +" + f2(mean(open.map((p) => p.gain))) + ", reached potential " + pct(open.filter((p) => p.capped).length / open.length));

