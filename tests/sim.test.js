/*
 * Planet Basketball — possession simulation checks (Build 14).
 * Run from the project folder:  node tests/sim.test.js
 *
 * 1. Formulas: the documented neutral rates, slopes and clamps.
 * 2. One game: quarters, possession counts, overtime, scores that equal
 *    the recorded events, actors on the right teams.
 * 3. Tendencies: who handles, shoots, rebounds and assists, and from where.
 * 4. Reproducibility: the same seed and lineups give the same game.
 * 5. A whole season on the real schedule: every fixture once, no ties.
 * 6. Strength: equal teams split; better attributes win more, not always.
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
let seed = 2026;
function rng() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
const near = (a, b, tol) => Math.abs(a - b) <= tol;
function flat(v, tag) { return POS.map((p, i) => [(tag || "t") + i, [v, v, v, v, v]]); }

/* ---------- 1. Formulas ---------- */
const O = PB.simOdds;
check("turnover is 13% when control equals perimeter defense", near(O.turnover(70, 70), 0.13, 1e-9));
check("turnover moves 0.18 points per rating point", near(O.turnover(60, 70), 0.148, 1e-9) && near(O.turnover(80, 70), 0.112, 1e-9));
check("turnover is clamped to 7%-24%", O.turnover(99, 0) === 0.07 && O.turnover(0, 99) === 0.24);
check("free throw is 75% at skill 70, clamped to 55%-90%", near(O.freeThrow(70), 0.75, 1e-9) && O.freeThrow(0) === 0.55 && O.freeThrow(200) === 0.90 && near(O.freeThrow(80), 0.78, 1e-9));
check("neutral make chances are 34%, 43% and 56%", near(O.make("three", 70, 70), 0.34, 1e-9) && near(O.make("mid", 70, 70), 0.43, 1e-9) && near(O.make("inside", 70, 70), 0.56, 1e-9));
check("skill adds 0.35 points and defense removes 0.25 per rating point", near(O.make("mid", 80, 70), 0.465, 1e-9) && near(O.make("mid", 70, 80), 0.405, 1e-9));
check("make chance is clamped to 12%-82%", O.make("three", 0, 200) === 0.12 && O.make("inside", 200, 0) === 0.82);
check("offensive rebound is 24% when even, clamped to 12%-38%", near(O.offensiveRebound(70, 70), 0.24, 1e-9) && O.offensiveRebound(0, 99) === 0.12 && O.offensiveRebound(99, 0) === 0.38);
check("assist is 55% at passing 70, clamped to 35%-75%", near(O.assist(70), 0.55, 1e-9) && O.assist(0) === 0.35 && O.assist(200) === 0.75);

// Attribute mapping, with distinct values so a wrong index shows.
const pg = PB.simProfile("PG", [80, 70, 60, 55, 90]);
check("PG: shooting for threes and midrange, handles+shooting inside, three-skill control", pg.three === 60 && pg.mid === 60 && pg.inside === 70 && pg.control === 80 && pg.perimeter === 55 && pg.ft === 60 && pg.pass === 80);
const sg = PB.simProfile("SG", [90, 80, 70, 60, 50]);
check("SG: its own three, midrange, slashing, playmaking, perimeter defense", sg.three === 90 && sg.mid === 80 && sg.inside === 70 && sg.control === 60 && sg.perimeter === 50 && sg.ft === 80);
const sf = PB.simProfile("SF", [90, 80, 70, 60, 50]);
check("SF: slashing inside, shooting outside, rebounding both ways", sf.inside === 90 && sf.three === 80 && sf.mid === 80 && sf.perimeter === 70 && sf.oreb === 60 && sf.dreb === 60 && sf.control === 50);
const pf = PB.simProfile("PF", [90, 80, 70, 60, 55]);
check("PF: three is midrange minus 8 (not below 50), neutral 65 control", pf.three === 50 && pf.mid === 55 && pf.inside === 80 && pf.interior === 90 && pf.oreb === 70 && pf.dreb === 60 && pf.control === 65 && PB.simProfile("PF", [70, 70, 70, 70, 80]).three === 72);
const c = PB.simProfile("C", [90, 80, 70, 60, 50]);
check("C: 80/20 blends with Dominance, midrange is inside minus 10", near(c.inside, 74, 1e-9) && near(c.interior, 82, 1e-9) && near(c.oreb, 66, 1e-9) && near(c.dreb, 58, 1e-9) && c.mid === 70 && c.ft === 80);
const ratings = PB.simTeamRatings([["a", [80, 70, 60, 55, 90]], ["b", [90, 80, 70, 60, 50]], ["c", [90, 80, 70, 60, 50]], ["d", [90, 80, 70, 60, 55]], ["e", [90, 80, 70, 60, 50]]]);
check("team ratings: perimeter from PG/SG/SF, interior from PF/C, control from PG/SG/SF",
  near(ratings.perimeter, (55 + 50 + 70) / 3, 1e-9) && near(ratings.interior, (90 + 82) / 2, 1e-9) && near(ratings.control, (80 + 60 + 50) / 3, 1e-9));

/* ---------- 2 and 3. Many games between generated teams ---------- */
const league = PB.generateLeague("suns", rng, PB.createNameRegistry([]));
const teams = Object.keys(league).map(function (id) {
  const byId = {};
  league[id].players.forEach((p) => { byId[p.id] = p; });
  return { id: id, lineup: PB.simLineup(league[id].depthChart, (pid) => byId[pid]), chart: league[id].depthChart, byId: byId };
});
const t0 = teams[0];
check("a lineup is the five starters, in position order, with their attributes",
  t0.lineup.length === 5 && t0.lineup.every((e, i) => e[0] === t0.chart[POS[i]][0] && t0.byId[e[0]].position === POS[i] &&
    JSON.stringify(e[1]) === JSON.stringify(t0.byId[e[0]].attributes)));
const copyCheck = t0.lineup[0][1][0];
t0.byId[t0.lineup[0][0]].attributes[0] = 1;
check("the lineup is a snapshot: a later attribute change does not reach it", t0.lineup[0][1][0] === copyCheck);
t0.byId[t0.lineup[0][0]].attributes[0] = copyCheck;

const bad = [];
function fail(text) { if (bad.length < 8) bad.push(text); }
const tally = { games: 0, ot: 0, multiOt: 0, paces: {}, shots: {}, threes: {}, init: {}, reb: {}, ast: {}, fouls: 0, attempts: 0, ft3: 0, cThrees: 0, orebKept: 0 };
POS.forEach((p) => { tally.shots[p] = 0; tally.threes[p] = 0; tally.init[p] = 0; tally.reb[p] = 0; tally.ast[p] = 0; });
const GAMES = 3000;
for (let n = 0; n < GAMES; n++) {
  const a = teams[Math.floor(rng() * teams.length)];
  let b = a;
  while (b === a) b = teams[Math.floor(rng() * teams.length)];
  const setup = { seed: Math.floor(rng() * 4294967296), home: a.lineup, away: b.lineup };
  const g = PB.simulateGame(setup);
  const events = PB.decodeGameLog(g.log, setup);
  if (!events) { fail("log does not decode"); continue; }
  const homeIds = a.lineup.map((e) => e[0]), awayIds = b.lineup.map((e) => e[0]);
  const posOf = {};
  homeIds.concat(awayIds).forEach((id, i) => { posOf[id] = POS[i % 5]; });
  tally.games++;
  tally.paces[g.pace] = 1;
  if (g.pace < 90 || g.pace > 110) fail("pace " + g.pace);
  if (g.homeScore === g.awayScore) fail("tie");
  if (g.periods.length !== 4 + g.overtimes) fail("periods and overtimes disagree");
  if (g.overtimes) tally.ot++;
  if (g.overtimes > 1) tally.multiOt++;
  // Scores must be exactly the recorded scoring events.
  const sums = g.periods.map(() => [0, 0]);
  const poss = g.periods.map(() => ({ home: {}, away: {} }));
  let prev = null, total = { home: 0, away: 0 };
  events.forEach(function (e) {
    const side = e.offense;
    const own = side === "home" ? homeIds : awayIds, other = side === "home" ? awayIds : homeIds;
    if (e.points < 0) fail("negative points");
    sums[e.period - 1][side === "home" ? 0 : 1] += e.points;
    total[side] += e.points;
    if (e.homeScore !== total.home || e.awayScore !== total.away) fail("running score wrong");
    poss[e.period - 1][side][e.possession] = 1;
    if (prev && prev.possession === e.possession && prev.offense !== e.offense) fail("possession changed sides");
    if (prev && prev.possession > e.possession) fail("possessions out of order");
    if (e.type === "turnover") { if (own.indexOf(e.playerId) < 0) fail("turnover by wrong team"); tally.init[posOf[e.playerId]]++; }
    if (e.type === "shot") {
      if (own.indexOf(e.playerId) < 0) fail("shot by wrong team");
      if (e.made && e.points !== (e.shotType === "three" ? 3 : 2)) fail("wrong points for a make");
      if (!e.made && e.points !== 0) fail("points on a miss");
      if (e.assistId && (own.indexOf(e.assistId) < 0 || e.assistId === e.playerId || !e.made)) fail("bad assist");
      if (e.assistId) tally.ast[posOf[e.assistId]]++;
      tally.attempts++; tally.shots[posOf[e.playerId]]++;
      if (e.shotType === "three") { tally.threes[posOf[e.playerId]]++; if (posOf[e.playerId] === "C") tally.cThrees++; }
    }
    if (e.type === "foul") {
      if (own.indexOf(e.playerId) < 0) fail("foul drawn by wrong team");
      if (e.freeThrows.length !== (e.shotType === "three" ? 3 : 2)) fail("wrong number of free throws");
      if (e.points !== e.freeThrows.filter(Boolean).length) fail("free throw points wrong");
      tally.attempts++; tally.fouls++;
      if (e.shotType === "three") tally.ft3++;
    }
    if (e.type === "rebound") {
      const mine = e.reboundType === "offensive" ? own : other;
      if (mine.indexOf(e.playerId) < 0) fail("rebound by wrong team");
      const missed = prev && ((prev.type === "shot" && !prev.made) || (prev.type === "foul" && !prev.freeThrows[prev.freeThrows.length - 1]));
      if (!missed || prev.possession !== e.possession) fail("rebound without a miss");
      tally.reb[posOf[e.playerId]]++;
    }
    // What may follow what, inside one possession.
    if (prev && prev.possession === e.possession) {
      if (!(prev.type === "rebound" && prev.reboundType === "offensive") && e.type !== "rebound") fail("possession continued without an offensive rebound");
      if (prev.type === "rebound" && prev.reboundType === "offensive") tally.orebKept++;
    } else if (prev) {
      const ended = prev.type === "turnover" || (prev.type === "shot" && prev.made) || (prev.type === "rebound" && prev.reboundType === "defensive") ||
        (prev.type === "foul" && prev.freeThrows[prev.freeThrows.length - 1]);
      if (!ended) fail("possession ended early after " + prev.type);
    }
    prev = e;
  });
  if (total.home !== g.homeScore || total.away !== g.awayScore) fail("final score is not the sum of events");
  if (JSON.stringify(sums) !== JSON.stringify(g.periods)) fail("period totals are not the sum of events");
  // Possessions: equal for both teams, regulation split over four quarters.
  let regulation = 0;
  poss.forEach(function (p, i) {
    const h = Object.keys(p.home).length, w = Object.keys(p.away).length;
    if (h !== w) fail("uneven possessions in a period");
    if (i < 4) { regulation += h; if (Math.abs(h - g.pace / 4) >= 1) fail("quarter of " + h + " possessions at pace " + g.pace); }
    else if (h < 8 || h > 10) fail("overtime of " + h + " possessions");
  });
  if (regulation !== g.pace) fail("regulation possessions " + regulation + " at pace " + g.pace);
  // A tie after any period but the last means another was played.
  let hs = 0, as = 0;
  g.periods.forEach(function (p, i) {
    hs += p[0]; as += p[1];
    if (i >= 3 && i < g.periods.length - 1 && hs !== as) fail("overtime played without a tie");
  });
}
check(GAMES + " games: scores, periods, possessions and actors all consistent", bad.length === 0, bad.join("; "));
check("every pace from 90 to 110 occurs", Object.keys(tally.paces).length === 21);
check("overtime happens and is resolved by play", tally.ot > 0, tally.ot + " overtime games, " + tally.multiOt + " with more than one");
check("offensive rebounds continue the same possession", tally.orebKept > 1000);
check("centers never attempt a three", tally.cThrees === 0);
const share = (o, k) => o[k] / POS.reduce((s, p) => s + o[p], 0);
check("ball handlers follow 38/26/20/9/7", near(share(tally.init, "PG"), 0.38, 0.02) && near(share(tally.init, "SG"), 0.26, 0.02) && near(share(tally.init, "C"), 0.07, 0.015),
  POS.map((p) => p + " " + (100 * share(tally.init, p)).toFixed(1) + "%").join(", "));
check("shooters broadly follow 22/24/22/17/15", POS.every((p) => near(share(tally.shots, p), S.TENDENCIES[p].shooter / 100, 0.03)),
  POS.map((p) => p + " " + (100 * share(tally.shots, p)).toFixed(1) + "%").join(", "));
check("three-point share of own shots: SG about 50%, PG and SF about 35%, PF about 5%",
  near(tally.threes.SG / tally.shots.SG, 0.5, 0.02) && near(tally.threes.PG / tally.shots.PG, 0.35, 0.02) && near(tally.threes.SF / tally.shots.SF, 0.35, 0.02) && near(tally.threes.PF / tally.shots.PF, 0.05, 0.01));
check("big men rebound most: C > PF > SF > SG > PG", tally.reb.C > tally.reb.PF && tally.reb.PF > tally.reb.SF && tally.reb.SF > tally.reb.SG && tally.reb.SG > tally.reb.PG);
check("point guards assist most", POS.every((p) => p === "PG" || tally.ast.PG > tally.ast[p]));
check("shooting fouls are about 10% of attempts", near(tally.fouls / tally.attempts, 0.10, 0.006), (100 * tally.fouls / tally.attempts).toFixed(2) + "%");

/* ---------- 4. Reproducibility ---------- */
const setupA = { seed: PB.gameSeed("pt-abc", "s1-g0001"), home: teams[1].lineup, away: teams[2].lineup };
const one = PB.simulateGame(setupA), two = PB.simulateGame(JSON.parse(JSON.stringify(setupA)));
check("the same seed and lineups give the same game, event for event", JSON.stringify(one) === JSON.stringify(two));
check("a fixture's seed depends on the playthrough and the game", PB.gameSeed("pt-abc", "s1-g0001") === PB.gameSeed("pt-abc", "s1-g0001") &&
  PB.gameSeed("pt-abc", "s1-g0001") !== PB.gameSeed("pt-abc", "s1-g0002") && PB.gameSeed("pt-abc", "s1-g0001") !== PB.gameSeed("pt-abd", "s1-g0001"));
const fixture = { id: "s1-g0001", status: PB.GAME_FINAL, homeScore: one.homeScore, awayScore: one.awayScore,
  result: { periods: one.periods, pace: one.pace, seed: setupA.seed, version: one.version, home: setupA.home, away: setupA.away } };
check("a stored result is recognised as whole", PB.isGameResult(fixture));
check("a result whose periods do not add up is refused", !PB.isGameResult(Object.assign({}, fixture, { homeScore: fixture.homeScore + 1 })));
check("a tied result is refused", !PB.isGameResult(Object.assign({}, fixture, { homeScore: fixture.awayScore })));
check("the log can be replayed from the stored seed and lineups", PB.regenerateGameLog(fixture) === one.log);
check("a replay that would not match the stored score is not used",
  PB.regenerateGameLog(Object.assign({}, fixture, { result: Object.assign({}, fixture.result, { seed: fixture.result.seed + 1 }) })) === null);
check("a damaged log is refused", PB.decodeGameLog(one.log.slice(0, 40) + "Z" + one.log.slice(41), setupA) === null && PB.decodeGameLog("o3", setupA) === null);

/* ---------- 5. A whole season on the real schedule ---------- */
const all = {};
teams.forEach((t) => { all[t.id] = t.lineup; });
all.suns = flat(74, "suns");
const schedule = PB.generateSchedule(1, rng);
const seen = {}, record = {};
let ties = 0, played = 0, roundsOk = true;
for (let round = 1; round <= PB.GAMES_PER_SEASON; round++) {
  const games = schedule.games.filter((g) => g.round === round);
  if (games.length !== 15) roundsOk = false;
  games.forEach(function (g) {
    if (seen[g.id]) roundsOk = false;
    seen[g.id] = true;
    const out = PB.simulateGame({ seed: PB.gameSeed("pt-test", g.id), home: all[g.home], away: all[g.away] });
    if (out.homeScore === out.awayScore) ties++;
    const w = out.homeScore > out.awayScore ? g.home : g.away, l = w === g.home ? g.away : g.home;
    record[w] = record[w] || [0, 0]; record[l] = record[l] || [0, 0];
    record[w][0]++; record[l][1]++;
    played++;
  });
}
check("a season plays all 1,230 fixtures once, 15 a round, with no ties", roundsOk && played === 1230 && ties === 0 && Object.keys(seen).length === 1230);
check("every team finishes with 82 results", Object.keys(record).length === 30 && Object.keys(record).every((id) => record[id][0] + record[id][1] === 82));

/* ---------- 6. Strength ---------- */
function series(a, b, n) {
  let wins = 0;
  for (let i = 0; i < n; i++) {
    const swap = i % 2 === 1;
    const g = PB.simulateGame({ seed: Math.floor(rng() * 4294967296), home: swap ? b : a, away: swap ? a : b });
    if ((g.homeScore > g.awayScore) !== swap) wins++;
  }
  return wins / n;
}
const even = series(flat(70, "a"), flat(70, "b"), 4000);
check("identical teams split their games", near(even, 0.5, 0.03), (100 * even).toFixed(1) + "%");
const better = series(flat(75, "a"), flat(70, "b"), 4000);
check("a team five points better everywhere wins clearly more, but not always", better > 0.62 && better < 0.9, (100 * better).toFixed(1) + "%");
// Better shooters only (offense), and better defenders only.
function tuned(base, changes) { return POS.map((p, i) => ["x" + i, [0, 1, 2, 3, 4].map((k) => base + ((changes[p] || {})[k] || 0))]); }
const shooters = tuned(70, { PG: { 2: 10 }, SG: { 0: 10, 1: 10, 2: 10 }, SF: { 0: 10, 1: 10 }, PF: { 1: 10, 4: 10 }, C: { 1: 10 } });
const defenders = tuned(70, { PG: { 3: 10 }, SG: { 4: 10 }, SF: { 2: 10 }, PF: { 0: 10 }, C: { 0: 10 } });
const offense = series(shooters, flat(70, "b"), 4000), defense = series(defenders, flat(70, "b"), 4000);
check("better scoring attributes alone give an advantage", offense > 0.58 && offense < 0.95, (100 * offense).toFixed(1) + "%");
check("better defensive attributes alone give an advantage", defense > 0.55 && defense < 0.95, (100 * defense).toFixed(1) + "%");

console.log(failed ? "\n" + failed + " check(s) failed" : "\nAll checks passed");
process.exit(failed ? 1 : 0);
