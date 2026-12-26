/*
 * Planet Basketball — schedule checks (Build 10).
 * Run from the project folder:  node tests/schedule.test.js
 */
"use strict";
global.window = {};
require("../js/league-data.js");
require("../js/schedule.js");
const PB = global.window.PB;

let failed = 0;
function check(name, ok, detail) {
  if (!ok) failed++;
  console.log((ok ? "PASS  " : "FAIL  ") + name + (detail ? "  " + detail : ""));
}
const seeded = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const TEAMS = PB.FRANCHISES.map(f => f.id);
const div = id => PB.getFranchise(id).divisionId;

// Round robin building block
const rr = PB.roundRobin(["a", "b", "c", "d", "e", "f"]);
const rrPairs = [].concat(...rr).map(p => p.slice().sort().join(""));
check("round robin: n-1 rounds, everyone once a round, every pair exactly once",
  rr.length === 5 && rr.every(r => new Set([].concat(...r)).size === 6) && new Set(rrPairs).size === 15 && rrPairs.length === 15);

// One schedule, checked by hand (independently of PB.checkSchedule)
const S = PB.generateSchedule(1);
const G = S.games;
check("1,230 unique games", G.length === 1230 && new Set(G.map(g => g.id)).size === 1230);
const byRound = {}; G.forEach(g => (byRound[g.round] = byRound[g.round] || []).push(g));
check("82 rounds of 15 games, numbered 1-82 in order",
  Object.keys(byRound).length === 82 && Object.keys(byRound).every(r => +r >= 1 && +r <= 82 && byRound[r].length === 15) &&
  G.every((g, i) => i === 0 || G[i - 1].round <= g.round));
check("every team plays exactly once in every round",
  Object.values(byRound).every(r => new Set([].concat(...r.map(g => [g.home, g.away]))).size === 30));
check("every team: 82 games, 41 home, 41 away", TEAMS.every(t => PB.gamesFor(S, t).length === 82 &&
  G.filter(g => g.home === t).length === 41 && G.filter(g => g.away === t).length === 41));
const meets = (a, b) => ({ h: G.filter(g => g.home === a && g.away === b).length, w: G.filter(g => g.home === b && g.away === a).length });
let divBad = 0, nonBad = 0, splitBad = 0; const extraCounts = new Set();
TEAMS.forEach(a => { let fours = 0; TEAMS.forEach(b => { if (a === b) return; const m = meets(a, b), n = m.h + m.w;
  if (m.h !== m.w) splitBad++;
  if (div(a) === div(b)) { if (n !== 4) divBad++; } else { if (n !== 2 && n !== 4) nonBad++; if (n === 4) fours++; } });
  extraCounts.add(fours); });
check("division opponents meet four times", divBad === 0);
check("every non-division pair meets at least twice (2 or 4)", nonBad === 0);
check("each team has exactly 8 four-game non-division opponents, 17 two-game ones", extraCounts.size === 1 && extraCounts.has(8));
check("two-game pairs are 1 home 1 away; four-game pairs 2 home 2 away", splitBad === 0);
check("per team: 16 division + 50 base + 16 extra = 82", TEAMS.every(t => {
  const g = PB.gamesFor(S, t), opp = x => (x.home === t ? x.away : x.home);
  return g.filter(x => div(opp(x)) === div(t)).length === 16 && g.filter(x => div(opp(x)) !== div(t)).length === 66; }));
check("game records: id, season 1, round, valid distinct teams, unplayed, empty results",
  G.every((g, i) => Object.keys(g).join() === "id,season,round,home,away,status,homeScore,awayScore" &&
    g.id === "s1-g" + String(i + 1).padStart(4, "0") && g.season === 1 && TEAMS.includes(g.home) && TEAMS.includes(g.away) &&
    g.home !== g.away && g.status === "unplayed" && g.homeScore === null && g.awayScore === null));
check("second half mirrors the first: each first-half game has its reverse in rounds 42-82",
  G.filter(g => g.round <= 41).length === 615 && (() => { const second = {}; G.filter(g => g.round > 41).forEach(g => { const k = g.home + ">" + g.away; second[k] = (second[k] || 0) + 1; });
    return G.filter(g => g.round <= 41).every(g => second[g.away + ">" + g.home]-- > 0); })());
check("one shared schedule: a team's view is the same game objects", PB.gamesFor(S, "titans").every(g => G.includes(g)) &&
  PB.gamesFor(S, "titans").filter(g => g.home === "suns" || g.away === "suns").every(g => PB.gamesFor(S, "suns").includes(g)));
check("PB.checkSchedule agrees", PB.checkSchedule(S).length === 0, PB.checkSchedule(S).join("; "));
const half = TEAMS.map(t => G.filter(g => g.round <= 41 && g.home === t).length);
check("home games are spread across both halves", Math.min(...half) >= 18 && Math.max(...half) <= 23, "first-half home games: " + Math.min(...half) + " to " + Math.max(...half));

// Many schedules, many seasons
let problems = 0, first = "";
for (let seed = 1; seed <= 300; seed++) for (const season of [1, 2, 3, 4, 5, 6, 7, 20, 137]) {
  if (seed > 40 && season > 3) continue;
  const p = PB.checkSchedule(PB.generateSchedule(season, seeded(seed * 31 + season)));
  if (p.length) { problems++; first = first || p[0]; }
}
check("every rule holds across 1,000+ random schedules and seasons 1-137", problems === 0, first);

// Validator catches damage
const clone = () => JSON.parse(JSON.stringify(S));
const t1 = clone(); t1.games.pop();
const t2 = clone(); [t2.games[0].home, t2.games[0].away] = [t2.games[0].away, t2.games[0].home];
const t3 = clone(); t3.games[5].id = t3.games[6].id;
const t4 = clone(); t4.games[0].home = t4.games[1].home;
const t5 = clone(); t5.games[0].round = 2;
check("checkSchedule rejects a missing game, a flipped game, a repeated id, a double booking and a moved game",
  [t1, t2, t3, t4, t5].every(t => PB.checkSchedule(t).length > 0) && PB.checkSchedule(null).length > 0);

// Rotation between seasons (same layout, as later seasons will use)
const layout = PB.scheduleLayout(seeded(9));
check("layout is the six divisions of five, every franchise once", layout.length === 6 && layout.every(d => d.length === 5 && new Set(d.map(div)).size === 1) &&
  new Set([].concat(...layout)).size === 30);
const extrasOf = (sch, t) => TEAMS.filter(b => b !== t && div(b) !== div(t) && sch.games.filter(g => (g.home === t && g.away === b) || (g.home === b && g.away === t)).length === 4).sort().join();
const seasons = [1, 2, 3, 4, 5, 6].map(s => PB.generateSchedule(s, seeded(s), layout));
check("every season's schedule is valid on a reused layout", seasons.every(s => PB.checkSchedule(s).length === 0));
check("the eight extra opponents change from each season to the next, for every team",
  TEAMS.every(t => [0, 1, 2, 3, 4].every(i => extrasOf(seasons[i], t) !== extrasOf(seasons[i + 1], t))));
const seen = {}; TEAMS.forEach(t => { seen[t] = new Set(); seasons.slice(0, 5).forEach(s => extrasOf(s, t).split(",").forEach(o => seen[t].add(o))); });
check("over five seasons every team gets extra games against all 25 non-division opponents", TEAMS.every(t => seen[t].size === 25),
  "fewest covered: " + Math.min(...TEAMS.map(t => seen[t].size)));
check("season number is carried on the schedule and every game id", seasons[2].season === 3 && seasons[2].games.every(g => g.season === 3 && g.id.startsWith("s3-g")));
check("the pairings depend only on layout and season, not on chance",
  JSON.stringify(PB.seasonPairings(layout, 2)) === JSON.stringify(PB.seasonPairings(layout, 2)) && PB.seasonPairings(layout, 2).length === 41);

// Stability and variety
check("same seed gives the same schedule", JSON.stringify(PB.generateSchedule(1, seeded(4))) === JSON.stringify(PB.generateSchedule(1, seeded(4))));
check("different playthroughs get different calendars", JSON.stringify(PB.generateSchedule(1).games) !== JSON.stringify(PB.generateSchedule(1).games));
let threw = 0; [0, -1, 1.5, "1", undefined].forEach(s => { try { PB.generateSchedule(s); } catch (e) { threw++; } });
check("an invalid season number is refused", threw === 5);
check("nothing but scheduling: no scores, records or standings in the data", !/score":\d|wins|losses|standing/i.test(JSON.stringify(S)));

console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
