/*
 * Planet Basketball — simulation balance report (Build 14).
 * Run from the project folder:  node tools/sim-balance.js [leagues]
 *
 * Generates real leagues with the game's own generators, plays many games
 * between their starting fives and prints what the engine produces:
 * scoring, action rates, who shoots what, and how often the stronger
 * team wins. Nothing here is a pass/fail check; it is for tuning PB.SIM.
 */
"use strict";
global.window = {};
["league-data", "founding-deck", "positions", "name-bank", "names", "tier-generator", "league", "sim"].forEach(function (f) {
  require("../js/" + f + ".js");
});
const PB = global.window.PB;
const LEAGUES = +process.argv[2] || 12;
const POS = ["PG", "SG", "SF", "PF", "C"];

let seed = 12345;
function rng() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
const pct = (a, b) => (b ? (100 * a / b).toFixed(1) + "%" : "-");
const avg = (list) => list.reduce((s, v) => s + v, 0) / list.length;
const sd = (list) => { const m = avg(list); return Math.sqrt(avg(list.map((v) => (v - m) * (v - m)))); };

function makeLeague() {
  const league = PB.generateLeague("suns", rng, PB.createNameRegistry([]));
  return Object.keys(league).map(function (id) {
    const players = {};
    league[id].players.forEach((p) => { players[p.id] = p; });
    const lineup = PB.simLineup(league[id].depthChart, (pid) => players[pid]);
    const ovr = avg(POS.map((pos) => players[league[id].depthChart[pos][0]].currentRating));
    return { id: id, lineup: lineup, ovr: ovr, w: 0, l: 0 };
  });
}

const T = { games: 0, points: [], margins: [], pace: 0, ot: 0, fga: 0, fgm: 0, tpa: 0, tpm: 0, fta: 0, ftm: 0, to: 0, oreb: 0, dreb: 0, ast: 0,
  poss: 0, byPos: {}, shots: { three: [0, 0], mid: [0, 0], inside: [0, 0] }, logChars: 0 };
POS.forEach((p) => { T.byPos[p] = { pts: 0, fga: 0, three: 0, reb: 0, ast: 0, to: 0 }; });
const buckets = [[0, 1], [1, 2], [2, 4], [4, 6], [6, 9], [9, 99]].map((b) => ({ lo: b[0], hi: b[1], n: 0, w: 0 }));
let homeWins = 0;

function play(a, b) {
  const g = PB.simulateGame({ seed: Math.floor(rng() * 4294967296), home: a.lineup, away: b.lineup });
  const events = PB.decodeGameLog(g.log, { home: a.lineup, away: b.lineup });
  const posOf = {};
  a.lineup.concat(b.lineup).forEach((e, i) => { posOf[e[0]] = POS[i % 5]; });
  T.games++; T.pace += g.pace; T.ot += g.overtimes ? 1 : 0; T.logChars += g.log.length;
  T.points.push(g.homeScore, g.awayScore); T.margins.push(Math.abs(g.homeScore - g.awayScore));
  T.poss += events[events.length - 1].possession;
  events.forEach(function (e) {
    const P = T.byPos[posOf[e.playerId]];
    if (e.type === "turnover") { T.to++; P.to++; }
    else if (e.type === "shot") {
      T.fga++; P.fga++; T.shots[e.shotType][0]++;
      if (e.shotType === "three") { T.tpa++; P.three++; }
      if (e.made) { T.fgm++; T.shots[e.shotType][1]++; P.pts += e.points; if (e.shotType === "three") T.tpm++; if (e.assistId) { T.ast++; T.byPos[posOf[e.assistId]].ast++; } }
    } else if (e.type === "foul") { T.fta += e.freeThrows.length; T.ftm += e.points; P.pts += e.points; }
    else { if (e.reboundType === "offensive") T.oreb++; else T.dreb++; P.reb++; }
  });
  const homeWon = g.homeScore > g.awayScore;
  if (homeWon) { homeWins++; a.w++; b.l++; } else { b.w++; a.l++; }
  const diff = Math.abs(a.ovr - b.ovr);
  const strongerWon = (a.ovr > b.ovr) === homeWon;
  if (a.ovr !== b.ovr) { const bk = buckets.find((x) => diff >= x.lo && diff < x.hi); bk.n++; if (strongerWon) bk.w++; }
}

const corr = [], bestPct = [], worstPct = [], ovrs = [];
for (let L = 0; L < LEAGUES; L++) {
  const teams = makeLeague();
  // A double round robin: every pair twice, once at each home.
  for (let i = 0; i < teams.length; i++) for (let j = 0; j < teams.length; j++) if (i !== j) play(teams[i], teams[j]);
  const xs = teams.map((t) => t.ovr), ys = teams.map((t) => t.w / (t.w + t.l));
  const mx = avg(xs), my = avg(ys);
  corr.push(avg(xs.map((x, i) => (x - mx) * (ys[i] - my))) / (sd(xs) * sd(ys)));
  bestPct.push(Math.max.apply(null, ys)); worstPct.push(Math.min.apply(null, ys));
  xs.forEach((x) => ovrs.push(x));
}

const G = T.games, TG = G * 2;
console.log("Games played: " + G + " (" + LEAGUES + " generated leagues, 29 teams each, double round robin)");
console.log("Starting-five average OVR: mean " + avg(ovrs).toFixed(1) + ", sd " + sd(ovrs).toFixed(1) + ", range " + Math.min.apply(null, ovrs).toFixed(1) + " to " + Math.max.apply(null, ovrs).toFixed(1));
console.log("\nSCORING (per team per game)");
console.log("  points: mean " + avg(T.points).toFixed(1) + ", sd " + sd(T.points).toFixed(1) + ", low " + Math.min.apply(null, T.points) + ", high " + Math.max.apply(null, T.points));
const sorted = T.points.slice().sort((a, b) => a - b);
console.log("  5th / 50th / 95th percentile: " + sorted[Math.floor(sorted.length * 0.05)] + " / " + sorted[Math.floor(sorted.length * 0.5)] + " / " + sorted[Math.floor(sorted.length * 0.95)]);
console.log("  margin: mean " + avg(T.margins).toFixed(1) + "; decided by 5 or fewer " + pct(T.margins.filter((m) => m <= 5).length, G) + "; by 20 or more " + pct(T.margins.filter((m) => m >= 20).length, G));
console.log("  regulation possessions per team: " + (T.pace / G).toFixed(1) + "; overtime games " + pct(T.ot, G) + "; home team wins " + pct(homeWins, G));
console.log("\nACTIONS (per team per game)");
console.log("  FG " + (T.fgm / TG).toFixed(1) + "/" + (T.fga / TG).toFixed(1) + " (" + pct(T.fgm, T.fga) + ")   3PT " + (T.tpm / TG).toFixed(1) + "/" + (T.tpa / TG).toFixed(1) + " (" + pct(T.tpm, T.tpa) + ")   FT " + (T.ftm / TG).toFixed(1) + "/" + (T.fta / TG).toFixed(1) + " (" + pct(T.ftm, T.fta) + ")");
console.log("  midrange " + pct(T.shots.mid[1], T.shots.mid[0]) + " on " + pct(T.shots.mid[0], T.fga) + " of shots; inside " + pct(T.shots.inside[1], T.shots.inside[0]) + " on " + pct(T.shots.inside[0], T.fga) + "; threes are " + pct(T.tpa, T.fga) + " of shots");
console.log("  turnovers " + (T.to / TG).toFixed(1) + "   rebounds " + ((T.oreb + T.dreb) / TG).toFixed(1) + " (offensive " + (T.oreb / TG).toFixed(1) + ", " + pct(T.oreb, T.oreb + T.dreb) + " of misses)   assists " + (T.ast / TG).toFixed(1) + " (" + pct(T.ast, T.fgm) + " of makes)");
console.log("  stored log: " + Math.round(T.logChars / G) + " characters per game, about " + (T.logChars / G * 1230 / 1e6).toFixed(2) + " MB for a 1,230-game season");
console.log("\nBY POSITION (per game)        PTS    FGA   3PA   REB   AST   TO");
POS.forEach(function (p) { const P = T.byPos[p]; console.log("  " + p.padEnd(26) + [P.pts, P.fga, P.three, P.reb, P.ast, P.to].map((v) => (v / TG).toFixed(1).padStart(6)).join("")); });
console.log("\nSTRONGER STARTING FIVE WINS (by gap in average starter OVR)");
buckets.forEach((b) => { if (b.n) console.log("  gap " + (b.hi > 50 ? b.lo + "+" : b.lo + " to " + b.hi).padEnd(8) + pct(b.w, b.n).padStart(7) + "   of " + b.n + " games"); });
console.log("\nSEASON SHAPE (double round robin within a league)");
console.log("  correlation of starter OVR with win share: " + avg(corr).toFixed(2));
console.log("  best team wins " + pct(avg(bestPct), 1) + " of its games on average, worst team " + pct(avg(worstPct), 1));

console.log("\nCONTROLLED MATCHUPS (every attribute set to one value; 4,000 games each)");
function flat(v) { return POS.map((p, i) => ["x" + i + v, [v, v, v, v, v]]); }
[[70, 70], [72, 70], [75, 70], [80, 70], [90, 70], [99, 50]].forEach(function (pair) {
  let w = 0, pa = 0, pb = 0; const N = 4000;
  for (let i = 0; i < N; i++) {
    const swap = i % 2 === 1;   // alternate home and away
    const g = PB.simulateGame({ seed: Math.floor(rng() * 4294967296), home: flat(swap ? pair[1] : pair[0]), away: flat(swap ? pair[0] : pair[1]) });
    const a = swap ? g.awayScore : g.homeScore, b = swap ? g.homeScore : g.awayScore;
    if (a > b) w++; pa += a; pb += b;
  }
  console.log("  all " + pair[0] + " v all " + pair[1] + ": wins " + pct(w, N).padStart(6) + ", average score " + (pa / N).toFixed(1) + " to " + (pb / N).toFixed(1));
});
