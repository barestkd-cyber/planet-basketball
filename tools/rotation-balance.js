/*
 * Planet Basketball — rotation balance report (Build 15).
 * Run from the project folder:  node tools/rotation-balance.js [seasons]
 *
 * Generates whole 30-team leagues with the game's own generators and
 * plays each one's real 82-game schedule three times with the same
 * rosters and the same seed for every fixture:
 *
 *   V0.14   five starters play the whole game (engine version 1)
 *   V0.15   ten-player rotations, automatic minutes, fatigue (version 2)
 *   V0.15 without fatigue   the same rotations with the fatigue penalty
 *           switched off, to show what the bench alone changes
 *
 * Then some controlled matchups. Nothing here is a pass/fail check and
 * nothing is tuned: it reports what the engines produce.
 */
"use strict";
global.window = {};
["league-data", "founding-deck", "positions", "name-bank", "names", "tier-generator", "league", "schedule", "team-rating", "sim"].forEach(function (f) {
  require("../js/" + f + ".js");
});
const PB = global.window.PB;
const S = PB.SIM;
const SEASONS = +process.argv[2] || 20;
const POS = ["PG", "SG", "SF", "PF", "C"];

let seed = 20261225;
function rng() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
const avg = (list) => list.reduce((s, v) => s + v, 0) / list.length;
const sd = (list) => { const m = avg(list); return Math.sqrt(avg(list.map((v) => (v - m) * (v - m)))); };
const maxOf = (list) => list.reduce((m, v) => (v > m ? v : m), -Infinity);
const minOf = (list) => list.reduce((m, v) => (v < m ? v : m), Infinity);
const pct = (a, b) => (b ? (100 * a / b).toFixed(1) + "%" : "-");
const corr = (xs, ys) => { const mx = avg(xs), my = avg(ys); return avg(xs.map((x, i) => (x - mx) * (ys[i] - my))) / (sd(xs) * sd(ys)); };
const pad = (v, n) => String(v).padStart(n);

function makeLeague() {
  const league = PB.generateLeague("suns", rng, PB.createNameRegistry([]));
  // The 30th franchise: the one a second generated league has in that place.
  league.suns = PB.generateLeague("titans", rng, PB.createNameRegistry([])).suns;
  const teams = {};
  Object.keys(league).forEach(function (id) {
    const players = {};
    league[id].players.forEach((p) => { players[p.id + "@" + id] = p; });
    const chart = {};
    POS.forEach((pos) => { chart[pos] = league[id].depthChart[pos].map((pid) => pid + "@" + id); });
    const get = (pid) => Object.assign({}, players[pid], { id: pid });
    const rating = (slot) => avg(POS.map((pos) => players[chart[pos][slot]].currentRating));
    teams[id] = { id: id, lineup: PB.simLineup(chart, get), roster: PB.simRoster(chart, get),
      starters: rating(0), bench: rating(1), teamOvr: PB.teamOverall ? PB.teamOverall(chart, get) : null };
  });
  return teams;
}

const NO_FATIGUE = { FATIGUE_LOAD_SLOPE: 0, FATIGUE_MINUTES_SLOPE: 0 };
function withSettings(changes, fn) {
  const old = {};
  Object.keys(changes || {}).forEach((k) => { old[k] = S[k]; S[k] = changes[k]; });
  try { return fn(); } finally { Object.keys(old).forEach((k) => { S[k] = old[k]; }); }
}

const ENGINES = [
  { key: "v14", name: "V0.14 starters only", setup: (h, a) => ({ home: h.lineup, away: a.lineup }) },
  { key: "v15", name: "V0.15 rotations + fatigue", setup: (h, a) => ({ home: h.roster, away: a.roster }) },
  { key: "nofat", name: "V0.15, fatigue off", setup: (h, a) => ({ home: h.roster, away: a.roster }), settings: NO_FATIGUE }
];
const R = {};
ENGINES.forEach(function (e) {
  R[e.key] = { games: 0, points: [], margins: [], pace: 0, ot: 0, homeWins: 0, ms: 0, logChars: 0, resultChars: 0,
    best: [], worst: [], winSd: [], over60: 0, over65: 0, under20: 0, under15: 0, teamSeasons: 0,
    wins: [], starters: [], bench: [], diffs: [], sameWinner: 0 };
});
const minutes = { starter: [], bench: [], dev: [], capped: 0, floor: 0, positions: 0, benchOver: 0 };

for (let s = 0; s < SEASONS; s++) {
  const teams = makeLeague();
  const schedule = PB.generateSchedule(1, rng);
  const seeds = schedule.games.map(() => Math.floor(rng() * 4294967296));
  const winners = {};
  ENGINES.forEach(function (engine) {
    const T = R[engine.key];
    const rec = {};
    Object.keys(teams).forEach((id) => { rec[id] = { w: 0, pf: 0, pa: 0 }; });
    const t0 = process.hrtime.bigint();
    withSettings(engine.settings, function () {
      schedule.games.forEach(function (g, i) {
        const setup = engine.setup(teams[g.home], teams[g.away]);
        setup.seed = seeds[i];
        const out = PB.simulateGame(setup);
        T.games++; T.pace += out.pace; if (out.overtimes) T.ot++;
        T.points.push(out.homeScore, out.awayScore);
        T.margins.push(Math.abs(out.homeScore - out.awayScore));
        T.logChars += out.log.length;
        const homeWon = out.homeScore > out.awayScore;
        if (homeWon) T.homeWins++;
        rec[homeWon ? g.home : g.away].w++;
        rec[g.home].pf += out.homeScore; rec[g.home].pa += out.awayScore;
        rec[g.away].pf += out.awayScore; rec[g.away].pa += out.homeScore;
        if (engine.key === "v14") winners[g.id] = homeWon; else if (engine.key === "v15" && winners[g.id] === homeWon) T.sameWinner++;
        if (i < 15) {
          T.resultChars += JSON.stringify(out.seconds
            ? { periods: out.periods, pace: out.pace, seed: setup.seed, version: 2, home: Object.assign({}, setup.home, { seconds: out.seconds.home }), away: Object.assign({}, setup.away, { seconds: out.seconds.away }) }
            : { periods: out.periods, pace: out.pace, seed: setup.seed, version: 1, home: setup.home, away: setup.away }).length / 15;
        }
        if (engine.key === "v15" && !out.overtimes) {
          ["home", "away"].forEach(function (side) {
            const r = setup[side], sec = out.seconds[side];
            for (let p = 0; p < 5; p++) {
              minutes.starter.push(sec[p] / 60); minutes.bench.push(sec[p + 5] / 60);
              minutes.dev.push(Math.abs(sec[p] / 60 - r.minutes[p]));
            }
          });
        }
      });
    });
    T.ms += Number(process.hrtime.bigint() - t0) / 1e6;
    const wins = Object.keys(rec).map((id) => rec[id].w);
    T.best.push(maxOf(wins)); T.worst.push(minOf(wins)); T.winSd.push(sd(wins));
    Object.keys(rec).forEach(function (id) {
      T.teamSeasons++;
      if (rec[id].w >= 60) T.over60++;
      if (rec[id].w >= 65) T.over65++;
      if (rec[id].w <= 20) T.under20++;
      if (rec[id].w <= 15) T.under15++;
      T.wins.push(rec[id].w); T.starters.push(teams[id].starters); T.bench.push(teams[id].bench);
      T.diffs.push((rec[id].pf - rec[id].pa) / 82);
    });
  });
  Object.keys(teams).forEach(function (id) {
    teams[id].roster.minutes.forEach(function (m) {
      minutes.positions++;
      if (m === S.MINUTES_MAX) minutes.capped++;
      if (m === S.MINUTES_MIN) minutes.floor++;
      if (m < 24) minutes.benchOver++;
    });
  });
}

// Wins explained by starter and bench strength together (least squares).
function fit(T) {
  const n = T.wins.length, mx1 = avg(T.starters), mx2 = avg(T.bench), my = avg(T.wins);
  let s11 = 0, s22 = 0, s12 = 0, s1y = 0, s2y = 0;
  for (let i = 0; i < n; i++) {
    const a = T.starters[i] - mx1, b = T.bench[i] - mx2, y = T.wins[i] - my;
    s11 += a * a; s22 += b * b; s12 += a * b; s1y += a * y; s2y += b * y;
  }
  const det = s11 * s22 - s12 * s12;
  return { starter: (s1y * s22 - s2y * s12) / det, bench: (s2y * s11 - s1y * s12) / det };
}

const games = R.v14.games;
console.log("SAMPLE: " + SEASONS + " generated 30-team leagues, each playing its full 82-game schedule (" + (games / SEASONS) + " games) under each engine: " +
  games + " games per engine, " + R.v14.teamSeasons + " team-seasons. Same rosters and same seed per fixture across engines.");
const st = R.v14.starters, be = R.v14.bench;
console.log("Rosters: starting-five OVR mean " + avg(st).toFixed(1) + " (sd " + sd(st).toFixed(1) + ", " + minOf(st).toFixed(1) + " to " + maxOf(st).toFixed(1) +
  "); bench-five OVR mean " + avg(be).toFixed(1) + " (sd " + sd(be).toFixed(1) + ", " + minOf(be).toFixed(1) + " to " + maxOf(be).toFixed(1) +
  "); correlation between a team's starters and bench " + corr(st, be).toFixed(2));

const rows = [
  ["Points per team per game", (T) => avg(T.points).toFixed(1)],
  ["  standard deviation", (T) => sd(T.points).toFixed(1)],
  ["  lowest / highest", (T) => minOf(T.points) + " / " + maxOf(T.points)],
  ["Regulation possessions per team", (T) => (T.pace / T.games).toFixed(1)],
  ["Overtime games", (T) => pct(T.ot, T.games)],
  ["Home team wins", (T) => pct(T.homeWins, T.games)],
  ["Average margin", (T) => avg(T.margins).toFixed(1)],
  ["Decided by 5 or fewer", (T) => pct(T.margins.filter((m) => m <= 5).length, T.games)],
  ["Decided by 10 or fewer", (T) => pct(T.margins.filter((m) => m <= 10).length, T.games)],
  ["Decided by 20 or more", (T) => pct(T.margins.filter((m) => m >= 20).length, T.games)],
  ["Decided by 30 or more", (T) => pct(T.margins.filter((m) => m >= 30).length, T.games)],
  ["Best record, average season", (T) => avg(T.best).toFixed(1) + "-" + (82 - avg(T.best)).toFixed(1)],
  ["Best record, any season", (T) => maxOf(T.best) + "-" + (82 - maxOf(T.best))],
  ["Worst record, average season", (T) => avg(T.worst).toFixed(1) + "-" + (82 - avg(T.worst)).toFixed(1)],
  ["Worst record, any season", (T) => minOf(T.worst) + "-" + (82 - minOf(T.worst))],
  ["Spread of wins (sd, per season)", (T) => avg(T.winSd).toFixed(1)],
  ["Teams with 60+ wins per season", (T) => (T.over60 / SEASONS).toFixed(1)],
  ["Teams with 65+ wins per season", (T) => (T.over65 / SEASONS).toFixed(1)],
  ["Teams with 20 or fewer wins", (T) => (T.under20 / SEASONS).toFixed(1)],
  ["Teams with 15 or fewer wins", (T) => (T.under15 / SEASONS).toFixed(1)],
  ["Point differential per game (sd)", (T) => sd(T.diffs).toFixed(1)],
  ["  best / worst team-season", (T) => "+" + maxOf(T.diffs).toFixed(1) + " / " + minOf(T.diffs).toFixed(1)],
  ["Wins v starting-five OVR (corr.)", (T) => corr(T.starters, T.wins).toFixed(2)],
  ["Wins v bench-five OVR (corr.)", (T) => corr(T.bench, T.wins).toFixed(2)],
  ["Wins per starter OVR point", (T) => fit(T).starter.toFixed(2)],
  ["Wins per bench OVR point", (T) => fit(T).bench.toFixed(2)],
  ["Milliseconds per game", (T) => (T.ms / T.games).toFixed(3)],
  ["Log characters per game", (T) => Math.round(T.logChars / T.games)],
  ["Result characters per game (save)", (T) => Math.round(T.resultChars / SEASONS)]
];
console.log("\n" + "".padEnd(36) + ENGINES.map((e) => pad(e.name, 28)).join(""));
rows.forEach((r) => console.log(r[0].padEnd(36) + ENGINES.map((e) => pad(r[1](R[e.key]), 28)).join("")));
console.log("\nSame fixture, same seed: V0.15 has the same winner as V0.14 in " + pct(R.v15.sameWinner, games) + " of games.");

console.log("\nMINUTES under V0.15 (automatic targets, regulation games)");
console.log("  starter: mean " + avg(minutes.starter).toFixed(1) + ", from " + minOf(minutes.starter).toFixed(1) + " to " + maxOf(minutes.starter).toFixed(1) +
  "; bench: mean " + avg(minutes.bench).toFixed(1) + ", from " + minOf(minutes.bench).toFixed(1) + " to " + maxOf(minutes.bench).toFixed(1));
console.log("  positions at the 36-minute cap: " + pct(minutes.capped, minutes.positions) + "; at the 12-minute floor: " + pct(minutes.floor, minutes.positions) +
  "; bench player given more than the starter: " + pct(minutes.benchOver, minutes.positions));
console.log("  played minutes v target: mean difference " + avg(minutes.dev).toFixed(2) + ", largest " + maxOf(minutes.dev).toFixed(2));

// ---------- Controlled matchups ----------
function flatRoster(s, b, m, tag) {
  const players = [];
  for (let i = 0; i < 10; i++) players.push([tag + i, [0, 1, 2, 3, 4].map(() => (i < 5 ? s : b))]);
  const auto = PB.autoStarterMinutes(s, b);
  return { players: players, minutes: [0, 1, 2, 3, 4].map(() => (m === undefined ? auto : m)) };
}
function series(a, b, n, v1, settings) {
  let w = 0, pa = 0, pb = 0, home = 0;
  withSettings(settings, function () {
    for (let i = 0; i < n; i++) {
      const swap = i % 2 === 1;
      const A = v1 ? a.players.slice(0, 5) : a, B = v1 ? b.players.slice(0, 5) : b;
      const g = PB.simulateGame({ seed: Math.floor(rng() * 4294967296), home: swap ? B : A, away: swap ? A : B });
      const x = swap ? g.awayScore : g.homeScore, y = swap ? g.homeScore : g.awayScore;
      if (x > y) w++;
      if (g.homeScore > g.awayScore) home++;
      pa += x; pb += y;
    }
  });
  return { win: w / n, margin: (pa - pb) / n, home: home / n, for: pa / n };
}
const N = 4000;
const show = (r) => pad(pct(r.win, 1), 7) + " (" + (r.margin >= 0 ? "+" : "") + r.margin.toFixed(1) + ")";
console.log("\nCONTROLLED MATCHUPS (" + N + " games each, home and away alternated; win share of the first team, average margin)");
console.log("  Teams are 'starters/bench': every attribute of the five starters, then of the five bench players. Automatic minutes unless stated.");
console.log("  " + "".padEnd(52) + pad("V0.14", 16) + pad("V0.15", 16) + pad("fatigue off", 16));
[
  ["70/70 v 70/70 (equal teams)", [70, 70], [70, 70]],
  ["75/65 v 75/65 (equal, top-heavy)", [75, 65], [75, 65]],
  ["80/60 v 70/70 (strong five, weak bench v balanced)", [80, 60], [70, 70]],
  ["76/64 v 70/70", [76, 64], [70, 70]],
  ["74/66 v 70/70", [74, 66], [70, 70]],
  ["80/60 v 76/72 (weaker five, much better bench)", [80, 60], [76, 72]],
  ["72/72 v 72/60 (same starters, stronger bench)", [72, 72], [72, 60]],
  ["72/66 v 72/60", [72, 66], [72, 60]],
  ["76/66 v 70/66 (same bench, stronger starters)", [76, 66], [70, 66]],
  ["80/70 v 70/70", [80, 70], [70, 70]]
].forEach(function (m) {
  const a = flatRoster(m[1][0], m[1][1], undefined, "a"), b = flatRoster(m[2][0], m[2][1], undefined, "b");
  console.log("  " + m[0].padEnd(52) + pad(show(series(a, b, N, true)), 16) + pad(show(series(a, b, N, false)), 16) + pad(show(series(a, b, N, false, NO_FATIGUE)), 16) +
    "   minutes " + a.minutes[0] + " v " + b.minutes[0]);
});
const eq = series(flatRoster(70, 70, undefined, "a"), flatRoster(70, 70, undefined, "b"), N, false);
console.log("  Equal teams under V0.15: home side wins " + pct(eq.home, 1) + ".");

console.log("\nMINUTE CHOICES under V0.15 (the same team against itself with different targets; first team's win share and margin)");
[
  ["70/70: starters 36 v starters 24", [70, 70, 36], [70, 70, 24]],
  ["70/70: starters 32 v starters 24", [70, 70, 32], [70, 70, 24]],
  ["76/64: starters 36 v starters 28", [76, 64, 36], [76, 64, 28]],
  ["76/64: starters 36 v starters 32", [76, 64, 36], [76, 64, 32]],
  ["80/60: starters 36 v starters 30", [80, 60, 36], [80, 60, 30]],
  ["72/70: starters 36 v starters 26", [72, 70, 36], [72, 70, 26]],
  ["64/76: starters 12 v starters 30 (better bench plays more)", [64, 76, 12], [64, 76, 30]]
].forEach(function (m) {
  const a = flatRoster(m[1][0], m[1][1], m[1][2], "a"), b = flatRoster(m[2][0], m[2][1], m[2][2], "b");
  console.log("  " + m[0].padEnd(60) + pad(show(series(a, b, N, false)), 16) + "   fatigue off " + show(series(a, b, N, false, NO_FATIGUE)));
});
