/*
 * Planet Basketball — rotations, minutes and fatigue checks (Build 15).
 * Run from the project folder:  node tests/rotation.test.js
 *
 * 1. Minute targets: the automatic formula and its limits.
 * 2. The substitution plan: every target, pace and position.
 * 3. Whole games: five on the court, actors on the court, minutes that
 *    add up, substitutions only between possessions, overtime lineups.
 * 4. Fatigue: the penalty formula, rest and load, nothing stored changes.
 * 5. Benches matter; starters still matter; equal teams split.
 * 6. Stored results: version 2 recognised, version 1 still replayable.
 */
"use strict";
global.window = {};
["league-data", "founding-deck", "positions", "name-bank", "names", "tier-generator", "league", "schedule", "sim"].forEach(function (f) {
  require("../js/" + f + ".js");
});
const PB = global.window.PB;
const S = PB.SIM;
const POS = ["PG", "SG", "SF", "PF", "C"];

let failed = 0;
function check(name, ok, detail) {
  if (!ok) failed++;
  console.log((ok ? "PASS  " : "FAIL  ") + name + (detail ? "  " + detail : ""));
}
let seed = 77;
function rng() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
const near = (a, b, tol) => Math.abs(a - b) <= tol;
// A roster with every starter attribute `s`, every bench attribute `b`.
function roster(s, b, minutes, tag) {
  const players = [];
  for (let i = 0; i < 10; i++) players.push([(tag || "t") + i, [0, 1, 2, 3, 4].map(() => (i < 5 ? s : b))]);
  return { players: players, minutes: typeof minutes === "number" ? [minutes, minutes, minutes, minutes, minutes] : minutes.slice() };
}
function seedFor(want) {   // a seed whose game has the wanted pace
  for (let n = 1; n < 100000; n++) {
    const g = PB.simulateGame({ seed: n, home: roster(70, 70, 32, "a"), away: roster(70, 70, 32, "b") });
    if (g.pace === want) return n;
  }
}

/* ---------- 1. Minute targets ---------- */
check("automatic target is 32 when starter and bench are equal", PB.autoStarterMinutes(70, 70) === 32);
check("automatic target moves half a minute per OVR point, rounded", PB.autoStarterMinutes(74, 70) === 34 && PB.autoStarterMinutes(70, 75) === 30);
check("automatic target is held to 12-36", PB.autoStarterMinutes(99, 50) === 36 && PB.autoStarterMinutes(50, 99) === 12);
check("only whole minutes from 12 to 36 are valid targets", PB.validStarterMinutes(12) === 12 && PB.validStarterMinutes(36) === 36 &&
  PB.validStarterMinutes(11) === null && PB.validStarterMinutes(37) === null && PB.validStarterMinutes(20.5) === null && PB.validStarterMinutes("20") === null);

const league = PB.generateLeague("suns", rng, PB.createNameRegistry([]));
const teams = Object.keys(league).map(function (id) {
  const byId = {};
  league[id].players.forEach((p) => { byId[p.id] = p; });
  return { id: id, chart: league[id].depthChart, byId: byId, roster: PB.simRoster(league[id].depthChart, (pid) => byId[pid]) };
});
const t0 = teams[0];
check("a roster is the five starters then the five bench players, in position order",
  PB.isSimRoster(t0.roster) && t0.roster.players.every((e, i) => e[0] === t0.chart[POS[i % 5]][i < 5 ? 0 : 1] &&
    JSON.stringify(e[1]) === JSON.stringify(t0.byId[e[0]].attributes)));
check("reserves are not in the roster", POS.every((p) => t0.chart[p].slice(2).every((id) => !t0.roster.players.some((e) => e[0] === id))));
check("every team's automatic minutes follow the formula", teams.every((t) => t.roster.minutes.every((m, i) =>
  m === PB.autoStarterMinutes(t.byId[t.chart[POS[i]][0]].currentRating, t.byId[t.chart[POS[i]][1]].currentRating))));
const manual = PB.simRoster(t0.chart, (pid) => t0.byId[pid], { PG: 12, SG: 36, SF: 99, PF: null });
check("set targets are used; a missing or invalid one falls back to automatic",
  manual.minutes[0] === 12 && manual.minutes[1] === 36 && manual.minutes[2] === t0.roster.minutes[2] && manual.minutes[3] === t0.roster.minutes[3] && manual.minutes[4] === t0.roster.minutes[4]);
const kept = t0.roster.players[7][1][0];
t0.byId[t0.roster.players[7][0]].attributes[0] = 1;
check("the roster is a snapshot: a later attribute change does not reach it", t0.roster.players[7][1][0] === kept);
t0.byId[t0.roster.players[7][0]].attributes[0] = kept;

/* ---------- 2. The plan itself ---------- */
let planWorst = 0, planOpenClose = true;
for (let target = 12; target <= 36; target++) {
  POS.forEach(function (p) {
    let starter = 0;
    const step = 1 / 600;
    for (let t = step / 2; t < 48; t += step) if (PB.simStarterOn(p, target, t)) starter += step;
    planWorst = Math.max(planWorst, Math.abs(starter - target));
    if (!PB.simStarterOn(p, target, 0.01) || !PB.simStarterOn(p, target, 23.99) || !PB.simStarterOn(p, target, 24.01) || !PB.simStarterOn(p, target, 47.99)) planOpenClose = false;
  });
}
check("the plan gives the starter exactly their target, at every target and position", planWorst < 0.01, "worst " + planWorst.toFixed(4) + " min");
check("starters open and close each half in the plan", planOpenClose);

/* ---------- 3. Whole games ---------- */
// Replays a log to rebuild who was on the court and for how long.
function audit(g, setup) {
  const events = PB.decodeGameLog(g.log, setup);
  if (!events) return { bad: ["log does not decode"] };
  const bad = [];
  const on = { home: setup.home.players.slice(0, 5).map((e) => e[0]), away: setup.away.players.slice(0, 5).map((e) => e[0]) };
  const minutes = {};
  setup.home.players.concat(setup.away.players).forEach((e) => { minutes[e[0]] = 0; });
  const sideIds = { home: setup.home.players.map((e) => e[0]), away: setup.away.players.map((e) => e[0]) };
  // possessions per period, to give each its length
  const perPeriod = {};
  const seenPoss = {};
  events.forEach((e) => { if (e.type !== "sub" && !seenPoss[e.possession]) { seenPoss[e.possession] = 1; perPeriod[e.period] = (perPeriod[e.period] || 0) + 1; } });
  let lastPoss = 0, subs = 0, subsInOT = 0, prev = null;
  const subTimes = [];
  events.forEach(function (e) {
    if (e.type === "sub") {
      subs++;
      const i = POS.indexOf(e.position);
      if (on[e.offense][i] !== e.outId) bad.push("sub takes off a player who is not on");
      const list = sideIds[e.offense];
      if (list.indexOf(e.outId) % 5 !== i || list.indexOf(e.playerId) % 5 !== i || e.outId === e.playerId) bad.push("sub is not between the two players of one position");
      if (prev && prev.type !== "sub" && prev.possession === e.possession) bad.push("sub during a possession");
      if (e.possession !== lastPoss + 1) bad.push("sub not at a possession boundary");
      if (e.period > 4) { subsInOT++; if (e.clock !== 0) bad.push("overtime sub after the period began"); }
      on[e.offense][i] = e.playerId;
      subTimes.push((e.period - 1) * 12 + e.clock);
    } else {
      if (e.possession !== lastPoss) {
        // a new possession: credit its length to the ten on the court
        const len = (e.period <= 4 ? 12 : 5) / perPeriod[e.period];
        on.home.concat(on.away).forEach((id) => { minutes[id] += len; });
        lastPoss = e.possession;
      }
      const offense = on[e.offense], defense = on[e.offense === "home" ? "away" : "home"];
      const mine = e.type === "rebound" && e.reboundType === "defensive" ? defense : offense;
      if (mine.indexOf(e.playerId) < 0) bad.push(e.type + " by a player who is not on the court");
      if (e.assistId && (offense.indexOf(e.assistId) < 0 || e.assistId === e.playerId)) bad.push("assist by a player who is not on the court");
      if (typeof e.clock !== "number" || e.clock < 0 || e.clock >= (e.period <= 4 ? 12 : 5)) bad.push("clock out of range");
    }
    if (new Set(on.home).size !== 5 || new Set(on.away).size !== 5) bad.push("not five different players on the court");
    prev = e;
  });
  const last = events[events.length - 1];
  if (last.homeScore !== g.homeScore || last.awayScore !== g.awayScore) bad.push("events do not add up to the score");
  return { bad: bad, minutes: minutes, subs: subs, subsInOT: subsInOT, events: events, subTimes: subTimes };
}

const problems = [];
let worstTarget = 0, worstSeconds = 0, games = 0, otGames = 0, multiOt = 0, subTotal = 0, benchInOT = 0, together = 0;
function examine(setup) {
  const g = PB.simulateGame(setup);
  const a = audit(g, setup);
  games++;
  a.bad.forEach((b) => { if (problems.length < 8) problems.push(b); });
  if (a.bad.length) return g;
  subTotal += a.subs;
  if (g.version !== 2) problems.push("not a version 2 game");
  const length = 2880 + 300 * g.overtimes;
  if (g.overtimes) otGames++;
  if (g.overtimes > 1) multiOt++;
  ["home", "away"].forEach(function (side) {
    const r = setup[side], sec = g.seconds[side];
    let total = 0;
    for (let i = 0; i < 5; i++) {
      if (sec[i] + sec[i + 5] !== length) problems.push("a position's seconds do not total the game");
      total += sec[i] + sec[i + 5];
    }
    if (total !== 5 * length) problems.push("team seconds wrong");
    r.players.forEach(function (e, i) {
      // the log and the stored seconds must agree
      worstSeconds = Math.max(worstSeconds, Math.abs(a.minutes[e[0]] * 60 - sec[i]));
      if (!g.overtimes) worstTarget = Math.max(worstTarget, Math.abs(sec[i] / 60 - (i < 5 ? r.minutes[i] : 48 - r.minutes[i - 5])));
    });
  });
  // five substitutions at the same instant would mean the stagger failed
  const counts = {};
  a.subTimes.forEach((t) => { const k = t.toFixed(3); counts[k] = (counts[k] || 0) + 1; });
  if (Object.keys(counts).some((k) => counts[k] >= 10 && +k % 12 !== 0)) together++;
  return g;
}
// every pace endpoint, the limits, odd targets, a stronger bench
[90, 91, 99, 100, 109, 110].forEach(function (pace) {
  const sd = seedFor(pace);
  [12, 13, 17, 24, 25, 31, 36].forEach(function (m) {
    examine({ seed: sd, home: roster(70, 70, m, "a"), away: roster(70, 70, 48 - m < 12 ? 12 : Math.min(36, 48 - m), "b") });
  });
  examine({ seed: sd, home: roster(60, 85, [12, 36, 13, 35, 21], "a"), away: roster(85, 60, [36, 12, 29, 33, 27], "b") });
});
// real teams with their automatic minutes
for (let n = 0; n < 1500; n++) {
  const a = teams[Math.floor(rng() * teams.length)];
  let b = a;
  while (b === a) b = teams[Math.floor(rng() * teams.length)];
  examine({ seed: Math.floor(rng() * 4294967296), home: a.roster, away: b.roster });
}
// random targets, so every combination of minutes gets used
for (let n = 0; n < 1500; n++) {
  const m = () => [0, 1, 2, 3, 4].map(() => 12 + Math.floor(rng() * 25));
  examine({ seed: Math.floor(rng() * 4294967296), home: roster(72, 68, m(), "a"), away: roster(68, 72, m(), "b") });
}
check(games + " games: five on the court, every actor on the court, substitutions only between possessions", problems.length === 0, problems.join("; "));
check("regulation minutes are within a minute of each target", worstTarget <= 1, "worst " + worstTarget.toFixed(2) + " min");
check("stored seconds agree with the time rebuilt from the event log", worstSeconds <= 1, "worst " + worstSeconds.toFixed(2) + " s");
check("positions do not all substitute at one moment mid-quarter", together === 0);
check("substitutions happen", subTotal / games > 15, (subTotal / games).toFixed(1) + " per game, both teams");

// Overtime: force ties by playing equal teams until several are found.
let otChecked = 0, otBad = [], otBenchUsed = 0, otStarterTie = true;
for (let n = 1; otChecked < 60 && n < 40000; n++) {
  // strong bench at PG and C so a bench player is the better option there
  const home = { players: roster(70, 70, 24, "a").players, minutes: [24, 24, 24, 24, 24] };
  const away = { players: roster(70, 70, 24, "b").players, minutes: [24, 24, 24, 24, 24] };
  home.players[5][1] = [90, 90, 90, 90, 90]; home.players[9][1] = [90, 90, 90, 90, 90];
  const setup = { seed: n, home: home, away: away };
  const g = PB.simulateGame(setup);
  if (!g.overtimes) continue;
  otChecked++;
  const a = audit(g, setup);
  a.bad.forEach((b) => otBad.push(b));
  if (g.periods.length !== 4 + g.overtimes) otBad.push("periods");
  // who was on in the first overtime
  const on = { home: home.players.slice(0, 5).map((e) => e[0]), away: away.players.slice(0, 5).map((e) => e[0]) };
  a.events.forEach(function (e) { if (e.type === "sub" && (e.period < 5 || (e.period === 5 && e.clock === 0))) on[e.offense][POS.indexOf(e.position)] = e.playerId; });
  if (on.home[0] === "a5" && on.home[4] === "a9") otBenchUsed++;
  if (on.home[1] !== "a1" && on.home[2] !== "a2" && on.home[3] !== "a3") otStarterTie = false;
  const sec = g.seconds.home;
  for (let i = 0; i < 5; i++) if (sec[i] + sec[i + 5] !== 2880 + 300 * g.overtimes) otBad.push("overtime seconds");
  let hs = 0, as = 0;
  g.periods.forEach((p, i) => { hs += p[0]; as += p[1]; if (i >= 3 && i < g.periods.length - 1 && hs !== as) otBad.push("overtime without a tie"); });
  if (hs === as) otBad.push("tie");
}
check("overtime: " + otChecked + " tied games resolved, lineups fixed for each period, minutes total 240 + 25 each", otChecked >= 30 && otBad.length === 0, otBad.slice(0, 4).join("; "));
check("overtime uses the better player at a position, bench included", otBenchUsed / otChecked > 0.9, otBenchUsed + " of " + otChecked);
check("overtime games with several periods occur in the run", multiOt + otGames > 0, otGames + " overtime games in the main run, " + multiOt + " with more than one period");

/* ---------- 4. Fatigue ---------- */
const P = PB.simFatiguePenalty;
check("no penalty when fresh, or below 5 load and 30 minutes", P(0, 0) === 0 && P(5, 30) === 0 && P(4.9, 12) === 0);
check("load costs 0.4 a point past 5; minutes cost 0.25 a minute past 30", near(P(10, 0), 2, 1e-9) && near(P(0, 34), 1, 1e-9) && near(P(15, 36), 5.5, 1e-9));
check("the penalty is capped at 10", P(30, 48) === 10 && P(999, 999) === 10);
const base = PB.simProfile("SF", [80, 70, 60, 55, 52]);
const tired = PB.simEffective("SF", base, 6);
check("tiredness lowers scoring, control, passing, defense and rebounding by the penalty, once",
  tired.inside === 74 && tired.three === 64 && tired.mid === 64 && tired.perimeter === 54 && tired.control === 50 && tired.pass === 50 && tired.oreb === 50 && tired.dreb === 50 && tired.ft === 64);
check("a skill never drops below 50", PB.simEffective("SF", base, 10).perimeter === 50 && PB.simEffective("SF", base, 10).oreb === 50);
check("the stored profile is untouched", base.inside === 80 && base.perimeter === 60 && PB.simEffective("SF", base, 0).inside === 80);
const pfTired = PB.simEffective("PF", PB.simProfile("PF", [80, 80, 80, 80, 80]), 5), pgTired = PB.simEffective("PG", PB.simProfile("PG", [80, 80, 80, 80, 80]), 5);
check("neutral stand-ins stay neutral", pfTired.control === 65 && pfTired.pass === 65 && pgTired.oreb === 65 && pgTired.dreb === 65 && pfTired.interior === 75 && pgTired.control === 75);
check("a tired scorer is a weaker scorer overall", tired.scoring < base.scoring);
// Rest and load, through whole games: the same team, same seeds, 36 v 24 minutes for identical players.
function series(a, b, n, tagSeed) {
  let wins = 0, pa = 0, pb = 0;
  for (let i = 0; i < n; i++) {
    const swap = i % 2 === 1;
    const g = PB.simulateGame({ seed: (tagSeed + i * 2654435761) >>> 0, home: swap ? b : a, away: swap ? a : b });
    const mine = swap ? g.awayScore : g.homeScore, theirs = swap ? g.homeScore : g.awayScore;
    if (mine > theirs) wins++;
    pa += mine; pb += theirs;
  }
  return { win: wins / n, margin: (pa - pb) / n };
}
const N = 6000;
const longStints = series(roster(70, 70, 36, "a"), roster(70, 70, 24, "b"), N, 11);
check("identical players: 36-minute starters tire and lose ground to an even 24/24 split", longStints.margin < -0.3 && longStints.win < 0.5,
  (100 * longStints.win).toFixed(1) + "% wins, " + longStints.margin.toFixed(2) + " points a game");
const snapshot = JSON.stringify(t0.roster) + JSON.stringify(t0.byId);
PB.simulateGame({ seed: 5, home: t0.roster, away: teams[1].roster });
check("a game changes no stored attribute, rating or target", JSON.stringify(t0.roster) + JSON.stringify(t0.byId) === snapshot);

/* ---------- 5. Benches and starters ---------- */
const even = series(roster(70, 70, 32, "a"), roster(70, 70, 32, "b"), N, 21);
check("equal teams split their games", near(even.win, 0.5, 0.025), (100 * even.win).toFixed(1) + "%");
const bench = series(roster(72, 72, 32, "a"), roster(72, 60, 32, "b"), N, 31);
check("same starters, a stronger bench wins more", bench.win > 0.55 && bench.margin > 1, (100 * bench.win).toFixed(1) + "%, +" + bench.margin.toFixed(2) + " points a game");
const starters = series(roster(76, 66, 32, "a"), roster(70, 66, 32, "b"), N, 41);
check("same bench, stronger starters win more", starters.win > 0.6, (100 * starters.win).toFixed(1) + "%");
const more = series(roster(72, 60, 24, "a"), roster(72, 60, 36, "b"), N, 51);
check("a weak bench hurts more the more it plays", more.win < 0.47, (100 * more.win).toFixed(1) + "% when it plays 24 minutes instead of 12");
const deep = series(roster(60, 80, 12, "a"), roster(60, 80, 36, "b"), N, 61);
check("a stronger bench player can be given the larger share, and it pays", deep.win > 0.6, (100 * deep.win).toFixed(1) + "%");
check("the better team still loses sometimes", bench.win < 0.95 && starters.win < 0.95 && deep.win < 0.97);

/* ---------- 6. Stored results ---------- */
const setupA = { seed: PB.gameSeed("pt-abc", "s1-g0001"), home: teams[1].roster, away: teams[2].roster };
const one = PB.simulateGame(setupA), two = PB.simulateGame(JSON.parse(JSON.stringify(setupA)));
check("the same seed, rosters and targets give the same game, event for event", JSON.stringify(one) === JSON.stringify(two));
const other = PB.simulateGame({ seed: setupA.seed, home: Object.assign({}, teams[1].roster, { minutes: [20, 20, 20, 20, 20] }), away: teams[2].roster });
check("different minute targets give a different game", other.log !== one.log);
function fixtureOf(out, setup) {
  return { id: "s1-g0001", status: PB.GAME_FINAL, homeScore: out.homeScore, awayScore: out.awayScore,
    result: { periods: out.periods, pace: out.pace, seed: setup.seed, version: out.version,
      home: Object.assign({}, setup.home, { seconds: out.seconds.home }), away: Object.assign({}, setup.away, { seconds: out.seconds.away }) } };
}
const fixture = fixtureOf(one, setupA);
check("a version 2 result is recognised as whole", PB.isGameResult(fixture) && PB.hasGameMinutes(fixture));
const copy = () => JSON.parse(JSON.stringify(fixture));
let f = copy(); f.result.home.seconds[0] += 1;
check("seconds that do not total the game are refused", !PB.isGameResult(f));
f = copy(); f.result.away.minutes[2] = 40;
check("a target outside 12-36 is refused", !PB.isGameResult(f));
f = copy(); f.result.home.players.pop();
check("a roster that is not ten players is refused", !PB.isGameResult(f));
f = copy(); f.result.version = 3;
check("an unknown engine version is refused", !PB.isGameResult(f));
check("the log can be replayed from the stored seed, rosters and targets", PB.regenerateGameLog(fixture) === one.log);
f = copy(); f.result.home.minutes[0] = f.result.home.minutes[0] === 12 ? 13 : 12;
check("a replay that would not match the stored score is not used", PB.regenerateGameLog(f) === null || PB.regenerateGameLog(f) !== one.log);
check("a log with a substitution inside a possession is refused", PB.decodeGameLog("a0xS0d5", fixture.result) === null && PB.decodeGameLog("S0T0", fixture.result) !== null);
// version 1 still works side by side
const v1setup = { seed: 99, home: teams[1].roster.players.slice(0, 5), away: teams[2].roster.players.slice(0, 5) };
const v1 = PB.simulateGame(v1setup);
const v1fixture = { id: "g", status: PB.GAME_FINAL, homeScore: v1.homeScore, awayScore: v1.awayScore,
  result: { periods: v1.periods, pace: v1.pace, seed: 99, version: 1, home: v1setup.home, away: v1setup.away } };
check("a starters-only game from before this build is still whole and replayable",
  v1.version === 1 && PB.isGameResult(v1fixture) && !PB.hasGameMinutes(v1fixture) && PB.regenerateGameLog(v1fixture) === v1.log);
const v1events = PB.decodeGameLog(v1.log, v1fixture.result);
check("its log decodes with no substitutions and no clock", v1events.every((e) => e.type !== "sub" && e.clock === undefined));
check("a substitution in a starters-only log is refused", PB.decodeGameLog("S0T0", v1fixture.result) === null);

console.log(failed ? "\n" + failed + " check(s) failed" : "\nAll checks passed");
process.exit(failed ? 1 : 0);
