/*
 * Planet Basketball — tier generator checks.
 * Run from the project folder:  node tests/tier-generator.test.js
 *
 * 1. Configuration matches the approved odds table and each pool totals 100%.
 * 2. Deterministic boundary checks: exact rolls map to the expected tier.
 * 3. Exhaustive check: all 1,000 tickets per pool give exactly the table.
 * 4. Simulation: many independent players per pool land close to the odds,
 *    and zero-probability tiers never appear.
 * 5. Pool allocation: 17 records, correct pools, fresh each time.
 * 6. Build 4 ratings: shared tier lookup boundaries, current ratings inside
 *    their tier and uniform, tier odds unchanged by the rating step,
 *    potential never below current, Star Card potential 75+.
 * 7. Build 5 positions and attributes: exact approved lists, temporary
 *    placement, five attributes averaging exactly the current rating,
 *    inside the bounds, varied, and tier odds still unchanged.
 * 8. Build 6 potential: approved raw odds per pack (config, boundaries,
 *    exhaustive tickets, simulation), the floor at current overall, and the
 *    final distribution after the floor, tested separately from the raw one.
 * 9. Build 7 career length: approved band odds per current tier, band
 *    boundaries, uniform seasons within a band, and independence from
 *    potential and pack once the current tier is known.
 * 10. V0.8.1 Star Cards: approved current and raw potential odds, the 75
 *    floor and minimum growth, equal position odds, independence of the two
 *    cards, career column by current tier, and a valid cut always existing.
 */
"use strict";
global.window = {};
require("../js/founding-deck.js");
require("../js/positions.js");
require("../js/name-bank.js");
require("../js/names.js");
require("../js/tier-generator.js");
const PB = global.window.PB;

let failed = 0;
function check(name, ok, detail) {
  if (!ok) failed++;
  console.log((ok ? "PASS  " : "FAIL  ") + name + (detail ? "  " + detail : ""));
}

const TIERS = ["bronze", "silver", "gold", "platinum", "diamond"];
const EXPECTED = {
  starters: [20, 50, 22, 7.5, 0.5],
  bench: [70, 22, 7.5, 0.5, 0],
  reserves: [92, 7.5, 0.5, 0, 0]
};

// 1. Configuration
for (const pool of Object.keys(EXPECTED)) {
  const configured = TIERS.map(t => PB.TIER_ODDS[pool][t]);
  check(`${pool}: odds match the table`, configured.join() === EXPECTED[pool].join(), configured.join(" / "));
  const total = PB.getTierTickets(pool).reduce((n, t) => n + t.count, 0);
  check(`${pool}: totals 100%`, total === 1000);
}
check("only three pools configured", Object.keys(PB.TIER_ODDS).sort().join() === "bench,reserves,starters");

// 2. Boundaries: [roll, expected tier]. Each tier's first and last roll.
const BOUNDARIES = {
  starters: [[0, "bronze"], [0.1999, "bronze"], [0.2, "silver"], [0.6999, "silver"], [0.7, "gold"],
             [0.9199, "gold"], [0.92, "platinum"], [0.9949, "platinum"], [0.995, "diamond"], [0.999999, "diamond"]],
  bench: [[0, "bronze"], [0.6999, "bronze"], [0.7, "silver"], [0.9199, "silver"], [0.92, "gold"],
          [0.9949, "gold"], [0.995, "platinum"], [0.999999, "platinum"]],
  reserves: [[0, "bronze"], [0.9199, "bronze"], [0.92, "silver"], [0.9949, "silver"], [0.995, "gold"], [0.999999, "gold"]]
};
for (const pool of Object.keys(BOUNDARIES)) {
  const wrong = BOUNDARIES[pool].filter(([roll, tier]) => PB.tierForRoll(pool, roll) !== tier);
  check(`${pool}: boundary rolls`, wrong.length === 0, wrong.map(w => w.join("->")).join(" "));
}

// 3. Exhaustive: one roll in the middle of each of the 1,000 tickets.
for (const pool of Object.keys(EXPECTED)) {
  const counts = Object.fromEntries(TIERS.map(t => [t, 0]));
  for (let i = 0; i < 1000; i++) counts[PB.tierForRoll(pool, (i + 0.5) / 1000)]++;
  const got = TIERS.map(t => counts[t] / 10);
  check(`${pool}: 1,000 tickets give exactly the table`, got.join() === EXPECTED[pool].join(), got.join(" / "));
}

// 4. Simulation with the real random source, one player at a time.
const N = 2000000;
for (const pool of Object.keys(EXPECTED)) {
  const counts = Object.fromEntries(TIERS.map(t => [t, 0]));
  for (let i = 0; i < N; i++) counts[PB.sampleTier(pool)]++;
  const pct = TIERS.map(t => counts[t] / N * 100);
  // Allow 5 standard errors of sampling noise per tier.
  const ok = pct.every((p, i) => {
    const e = EXPECTED[pool][i];
    if (e === 0) return counts[TIERS[i]] === 0;
    return Math.abs(p - e) <= 5 * Math.sqrt(e * (100 - e) / N);
  });
  check(`${pool}: ${N.toLocaleString()} simulated players`, ok, pct.map(p => p.toFixed(3) + "%").join(" / "));
}

// 5. Pool allocation
const pool = PB.generateFoundingPool();
check("pool has 17 distinct ids", pool.length === 17 && new Set(pool.map(p => p.id)).size === 17);
check("records carry id, names, drawId, position, attributes, current tier+rating, potential tier+rating, seasonsLeft",
  pool.every(p => Object.keys(p).sort().join() === "attributes,currentRating,currentTier,drawId,firstName,id,lastName,name,position,potentialRating,potentialTier,seasonsLeft"));
check("Star Card slots carry no fixed stats",
  PB.FOUNDING_DRAWS.filter(d => d.kind === "star").every(d => Object.keys(d.slots[0]).sort().join() === "id") &&
  PB.DEMO_STAR_POTENTIAL === undefined && PB.demoStarPotentialRating === undefined);

// Each player uses its own pack's pool, and one roll per ordinary player.
let calls = 0;
const fixed = PB.generateFoundingPool(() => { calls++; return 0.93; });
// For all 17: tier roll + rating roll, 24 attribute transfers of 3 rolls
// each, potential tier + potential rating, career band + seasons. Each
// Star Card also gets one position roll. Then the names: two rolls for
// the first player, and for each of the other 16 (who, with a constant
// roll, land on a taken name every time) the first try plus every retry.
const STAT_ROLLS = 17 * 4 + 2 + 17 * 72 + 17 * 2;
check("rolls: tier, rating, attributes, potential tier, potential rating, career for all 17; one position roll per Star Card; names last",
  calls === STAT_ROLLS + 2 + 16 * 2 * (1 + PB.NAME_RETRIES), calls + " (" + STAT_ROLLS + " before names)");
check("Star Cards roll from the Star odds (roll 0.93: platinum current, C, platinum raw potential)",
  fixed.slice(15).every(p => p.currentTier === "platinum" && p.position === "C" && p.potentialTier === "platinum"));
check("each pack samples its own pool (roll 0.93: platinum / gold / silver)",
  fixed.slice(0, 5).every(p => p.currentTier === "platinum") &&
  fixed.slice(5, 10).every(p => p.currentTier === "gold") &&
  fixed.slice(10, 15).every(p => p.currentTier === "silver"));
check("same tier may repeat within a pack", new Set(fixed.slice(0, 5).map(p => p.currentTier)).size === 1);

const signatures = new Set();
for (let i = 0; i < 50; i++) signatures.add(PB.generateFoundingPool().map(p => p.currentTier).join());
check("new pools differ from one another", signatures.size > 1, signatures.size + " distinct of 50");

let badTier = 0;
for (let i = 0; i < 20000; i++) {
  const g = PB.generateFoundingPool();
  if (g.slice(5, 10).some(p => p.currentTier === "diamond")) badTier++;
  if (g.slice(10, 15).some(p => p.currentTier === "platinum" || p.currentTier === "diamond")) badTier++;
}
check("no Diamond bench, no Platinum/Diamond reserves in 20,000 pools", badTier === 0);

// 6. Build 4 ratings
const LOOKUP = [[49, null], [50, "bronze"], [64, "bronze"], [65, "silver"], [74, "silver"], [75, "gold"],
                [84, "gold"], [85, "platinum"], [94, "platinum"], [95, "diamond"], [99, "diamond"],
                [100, null], [74.5, null]];
const lookupWrong = LOOKUP.filter(([r, t]) => (PB.tierForRating(r) || { id: null }).id !== t);
check("shared lookup: every tier boundary", lookupWrong.length === 0, lookupWrong.map(w => w.join("->")).join(" "));
const covered = [];
for (let r = 50; r <= 99; r++) if (PB.tierForRating(r)) covered.push(r);
check("shared lookup: every rating 50-99 has exactly one tier", covered.length === 50);

const RANGES = { bronze: [50, 64], silver: [65, 74], gold: [75, 84], platinum: [85, 94], diamond: [95, 99] };
for (const tier of TIERS) {
  const [min, max] = RANGES[tier];
  const size = max - min + 1;
  const ends = PB.ratingForRoll(tier, 0) === min && PB.ratingForRoll(tier, 0.999999) === max;
  // One roll in the middle of each equal slice must give each rating once.
  const seen = [];
  for (let i = 0; i < size; i++) seen.push(PB.ratingForRoll(tier, (i + 0.5) / size));
  const exact = seen.join() === Array.from({ length: size }, (_, i) => min + i).join();
  check(`${tier}: rating rolls cover ${min}-${max} evenly`, ends && exact);
}

// Many real pools: tally everything the acceptance criteria ask about.
const POOLS = 200000;
const tierCounts = { starters: {}, bench: {}, reserves: {} };
const bronzeRatings = new Array(15).fill(0);
let belowMin = 0, lowTierNoGrowth = 0, seasonsBad = 0;
// Seasons tallies: by current tier, and for Bronze players split by pack and by potential.
const seasonsByTier = Object.fromEntries(TIERS.map(t => [t, new Array(16).fill(0)]));
const stat = () => ({ n: 0, sum: 0 });
const bronzeByPack = { starters: stat(), bench: stat(), reserves: stat() };
const bronzeByPot = { low: stat(), high: stat() };
const starSeasons = Object.fromEntries(TIERS.map(t => [t, stat()]));
const starTier = [{}, {}], starPos = [{}, {}], starFinal = {}, starSigs = new Set();
let starSamePos = 0, starSameTier = 0, starPairs = {};
const potEqualHigh = { starters: 0, bench: 0, reserves: 0 };
let outOfTier = 0, potBelow = 0, starPotLow = 0, notInt = 0, potTierWrong = 0;
const finalPot = { starters: {}, bench: {}, reserves: {} };
const potEqual = { starters: 0, bench: 0, reserves: 0 };
let attrBad = 0, attrMeanBad = 0, posBad = 0, varied = 0, flatAtEdge = 0, edgeCount = 0, spreadSum = 0;
const attrSeen = { min: 99, max: 50 };
const PACK_POSITIONS = ["PG", "SG", "SF", "PF", "C"];
const poolOf = i => (i < 5 ? "starters" : i < 10 ? "bench" : "reserves");
for (let n = 0; n < POOLS; n++) {
  const g = PB.generateFoundingPool();
  if (g[15].position === g[16].position) starSamePos++;
  if (g[15].currentTier === g[16].currentTier) starSameTier++;
  const pairKey = g[15].position + g[16].position;
  starPairs[pairKey] = (starPairs[pairKey] || 0) + 1;
  if (n < 2000) starSigs.add(g.slice(15).map(p => [p.currentRating, p.potentialRating, p.position, p.seasonsLeft, p.attributes.join("-")].join("/")).join("|"));
  g.forEach((p, i) => {
    const t = PB.tierForRating(p.currentRating);
    if (!t || t.id !== p.currentTier) outOfTier++;
    if (!Number.isInteger(p.currentRating) || !Number.isInteger(p.potentialRating) ||
        p.currentRating < 50 || p.potentialRating > 99) notInt++;
    if (p.potentialRating < p.currentRating) potBelow++;
    if (p.potentialRating < PB.minimumPotential(p.currentRating)) belowMin++;
    const sl = p.seasonsLeft;
    if (!Number.isInteger(sl) || sl < 1 || sl > 15) seasonsBad++;
    else {
      seasonsByTier[p.currentTier][sl]++;
      if (i >= 15) { starSeasons[p.currentTier].n++; starSeasons[p.currentTier].sum += sl; }
      else if (p.currentTier === "bronze") {
        const a = bronzeByPack[poolOf(i)]; a.n++; a.sum += sl;
        const b = bronzeByPot[p.potentialRating >= 75 ? "high" : "low"]; b.n++; b.sum += sl;
      }
    }
    if ((p.currentTier === "bronze" || p.currentTier === "silver") && p.potentialRating - p.currentRating < 3) lowTierNoGrowth++;
    if (PB.tierForRating(p.potentialRating).id !== p.potentialTier) potTierWrong++;
    if (i >= 15 && p.potentialRating < 75) starPotLow++;
    const a = p.attributes;
    if (!Array.isArray(a) || a.length !== 5 || a.some(v => !Number.isInteger(v) || v < 50 || v > 99)) attrBad++;
    else {
      const sum = a[0] + a[1] + a[2] + a[3] + a[4];
      if (sum !== 5 * p.currentRating || PB.overallFromAttributes(a) !== p.currentRating) attrMeanBad++;
      const lo = Math.min(...a), hi = Math.max(...a);
      if (lo < attrSeen.min) attrSeen.min = lo;
      if (hi > attrSeen.max) attrSeen.max = hi;
      if (hi > lo) varied++;
      spreadSum += hi - lo;
      if (p.currentRating === 50 || p.currentRating === 99) { edgeCount++; if (hi === lo) flatAtEdge++; }
    }
    if (i < 15 ? p.position !== PACK_POSITIONS[i % 5] : !PB.getPosition(p.position)) posBad++;
    if (i < 15) {
      const c = tierCounts[poolOf(i)];
      c[p.currentTier] = (c[p.currentTier] || 0) + 1;
      if (p.currentTier === "bronze") bronzeRatings[p.currentRating - 50]++;
      const f = finalPot[poolOf(i)];
      f[p.potentialTier] = (f[p.potentialTier] || 0) + 1;
      if (p.potentialRating === p.currentRating) potEqual[poolOf(i)]++;
      if (p.potentialRating - p.currentRating === 3 && (p.currentTier === "bronze" || p.currentTier === "silver")) potEqualHigh[poolOf(i)]++;
    } else {
      const k = i - 15;
      starTier[k][p.currentTier] = (starTier[k][p.currentTier] || 0) + 1;
      starPos[k][p.position] = (starPos[k][p.position] || 0) + 1;
      starFinal[p.potentialTier] = (starFinal[p.potentialTier] || 0) + 1;
    }
  });
}
check("ratings are whole numbers from 50 to 99", notInt === 0);
check("every current rating is inside its assigned tier", outOfTier === 0);
check("potential is never below current", potBelow === 0);
check("potential is never below the player's minimum (all 17, Star Cards included)", belowMin === 0);
check("every Bronze and Silver player has at least 3 points of growth", lowTierNoGrowth === 0);
check("potential tier always comes from the shared lookup", potTierWrong === 0);
check("both Star Cards always have potential 75+", starPotLow === 0);
for (const poolId of Object.keys(EXPECTED)) {
  const total = POOLS * 5;
  const pct = TIERS.map(t => (tierCounts[poolId][t] || 0) / total * 100);
  const ok = pct.every((p, i) => {
    const e = EXPECTED[poolId][i];
    if (e === 0) return p === 0;
    return Math.abs(p - e) <= 5 * Math.sqrt(e * (100 - e) / total);
  });
  check(`${poolId}: tier odds unchanged with ratings (${total.toLocaleString()} players)`, ok, pct.map(p => p.toFixed(3) + "%").join(" / "));
}
const bronzeTotal = bronzeRatings.reduce((a, b) => a + b, 0);
const share = bronzeRatings.map(c => c / bronzeTotal * 100);
const flat = share.every(p => Math.abs(p - 100 / 15) <= 5 * Math.sqrt((100 / 15) * (100 - 100 / 15) / bronzeTotal));
check("Bronze ratings 50-64 are equally likely", flat,
  "min " + Math.min(...share).toFixed(3) + "% max " + Math.max(...share).toFixed(3) + "% (expected 6.667%)");

// 7. Build 5 positions and attributes
const APPROVED = {
  PG: ["Handles", "Passing", "Shooting", "Perimeter Defense", "Floor General"],
  SG: ["Three-Point Shooting", "Midrange Shooting", "Slashing", "Playmaking", "Perimeter Defense"],
  SF: ["Slashing", "Shooting", "Perimeter Defense", "Rebounding", "Playmaking"],
  PF: ["Interior Defense", "Inside Scoring", "Offensive Rebounding", "Defensive Rebounding", "Midrange Shooting"],
  C: ["Interior Defense", "Inside Scoring", "Offensive Rebounding", "Defensive Rebounding", "Dominance"]
};
check("exactly five positions in order PG, SG, SF, PF, C", PB.POSITIONS.map(p => p.id).join() === "PG,SG,SF,PF,C");
check("each position has the exact approved five attributes, in order",
  PB.POSITIONS.every(p => p.attributes.join("|") === APPROVED[p.id].join("|")));
const allNames = new Set([].concat(...PB.POSITIONS.map(p => p.attributes)));
check("15 distinct attributes, each with a meaning",
  allNames.size === 15 && [...allNames].every(n => PB.ATTRIBUTE_MEANINGS[n]) && Object.keys(PB.ATTRIBUTE_MEANINGS).length === 15);
check("document example: 88, 92, 76, 70, 74 is an 80 overall", PB.overallFromAttributes([88, 92, 76, 70, 74]) === 80);
check("unequal weighting is impossible: overall is the plain mean",
  PB.overallFromAttributes([99, 50, 50, 50, 50]) === PB.overallFromAttributes([50, 50, 50, 50, 99]));
const totalPlayers = POOLS * 17;
check("every player has five whole-number attributes from 50 to 99", attrBad === 0, totalPlayers.toLocaleString() + " players");
check("attributes always sum to 5 x current rating (mean is exactly the overall)", attrMeanBad === 0);
check("positions: PG/SG/SF/PF/C in each pack, a real position on each Star Card", posBad === 0);
check("attributes vary between players of a position", varied / totalPlayers > 0.9,
  (varied / totalPlayers * 100).toFixed(1) + "% have unequal attributes; average high-low gap " + (spreadSum / totalPlayers).toFixed(1));
check("attributes are all equal at an overall of 50 or 99", edgeCount > 0 && flatAtEdge === edgeCount, edgeCount + " cases");
check("attribute values seen stay inside 50-99", attrSeen.min >= 50 && attrSeen.max <= 99, attrSeen.min + " to " + attrSeen.max);
let direct = 0;
for (let o = 50; o <= 99; o++) for (let k = 0; k < 2000; k++) {
  const a = PB.generateAttributes(o);
  if (a.length !== 5 || a.reduce((x, y) => x + y, 0) !== 5 * o || a.some(v => v < 50 || v > 99 || !Number.isInteger(v))) direct++;
}
check("generateAttributes holds for every overall 50-99 (2,000 each)", direct === 0);
const sameOverall = new Set();
for (let k = 0; k < 200; k++) sameOverall.add(PB.generateAttributes(80).join());
check("two 80-overall players can have different profiles", sameOverall.size > 100, sameOverall.size + " distinct of 200");
const before = JSON.stringify(pool);
PB.generateFoundingPool();
check("generating another pool leaves earlier records untouched", JSON.stringify(pool) === before);

// 8. Build 6 potential generation
const POT_EXPECTED = {
  starters: [15, 45, 30, 9, 1],
  bench: [55, 30, 12, 2.5, 0.5],
  reserves: [80, 15, 4, 0.9, 0.1]
};
for (const poolId of Object.keys(POT_EXPECTED)) {
  const configured = TIERS.map(t => PB.POTENTIAL_ODDS[poolId][t]);
  check(`${poolId} potential: odds match the table`, configured.join() === POT_EXPECTED[poolId].join(), configured.join(" / "));
  check(`${poolId} potential: totals 100%`, PB.getPotentialTickets(poolId).reduce((n, t) => n + t.count, 0) === 1000);
  const counts = Object.fromEntries(TIERS.map(t => [t, 0]));
  for (let i = 0; i < 1000; i++) counts[PB.potentialTierForRoll(poolId, (i + 0.5) / 1000)]++;
  const got = TIERS.map(t => counts[t] / 10);
  check(`${poolId} potential: 1,000 tickets give exactly the table`, got.join() === POT_EXPECTED[poolId].join(), got.join(" / "));
}
check("potential odds: three separate pack tables, not one shared table",
  Object.keys(PB.POTENTIAL_ODDS).sort().join() === "bench,reserves,starters" &&
  new Set(Object.values(PB.POTENTIAL_ODDS).map(o => JSON.stringify(o))).size === 3);
check("current ability odds untouched by the potential tables",
  Object.keys(EXPECTED).every(k => TIERS.map(t => PB.TIER_ODDS[k][t]).join() === EXPECTED[k].join()));

const POT_BOUNDARIES = {
  starters: [[0, "bronze"], [0.1499, "bronze"], [0.15, "silver"], [0.5999, "silver"], [0.6, "gold"],
             [0.8999, "gold"], [0.9, "platinum"], [0.9899, "platinum"], [0.99, "diamond"], [0.999999, "diamond"]],
  bench: [[0, "bronze"], [0.5499, "bronze"], [0.55, "silver"], [0.8499, "silver"], [0.85, "gold"],
          [0.9699, "gold"], [0.97, "platinum"], [0.9949, "platinum"], [0.995, "diamond"], [0.999999, "diamond"]],
  reserves: [[0, "bronze"], [0.7999, "bronze"], [0.8, "silver"], [0.9499, "silver"], [0.95, "gold"],
             [0.9899, "gold"], [0.99, "platinum"], [0.9989, "platinum"], [0.999, "diamond"], [0.999999, "diamond"]]
};
for (const poolId of Object.keys(POT_BOUNDARIES)) {
  const wrong = POT_BOUNDARIES[poolId].filter(([roll, tier]) => PB.potentialTierForRoll(poolId, roll) !== tier);
  check(`${poolId} potential: boundary rolls`, wrong.length === 0, wrong.map(w => w.join("->")).join(" "));
}

// The floor, with fixed rolls. Roll 0 = Bronze 50; roll 0.999999 = Diamond 99.
const seq = (...rolls) => { let i = 0; return () => rolls[i++]; };
const MINS = [[50, 53], [64, 67], [65, 68], [74, 77], [75, 75], [84, 84], [85, 85], [94, 94], [95, 95], [99, 99]];
check("minimum potential: OVR + 3 for Bronze and Silver, OVR for Gold and above (every boundary)",
  MINS.every(([c, m]) => PB.minimumPotential(c) === m), MINS.map(m => m.join("->")).join(" "));
let minAll = true;
for (let c = 50; c <= 99; c++) if (PB.minimumPotential(c) !== (c <= 74 ? c + 3 : c)) minAll = false;
check("minimum potential holds for every overall 50-99", minAll);
check("a low roll is raised to exactly the minimum, not higher",
  PB.finalPotential(60, 50) === 63 && PB.finalPotential(60, 62) === 63 && PB.finalPotential(70, 70) === 73 &&
  PB.finalPotential(64, 50) === 67 && PB.finalPotential(74, 60) === 77);
check("a roll at or above the minimum is kept unchanged",
  PB.finalPotential(60, 63) === 63 && PB.finalPotential(60, 64) === 64 && PB.finalPotential(70, 96) === 96);
check("the minimum can lift the potential tier (Bronze 64 -> Silver 67, Silver 74 -> Gold 77)",
  PB.tierForRating(PB.finalPotential(64, 50)).id === "silver" && PB.tierForRating(PB.finalPotential(74, 50)).id === "gold");
const low = PB.generatePotential("starters", 81, seq(0, 0.8));      // Bronze, 12th of 15 -> 62
check("document example: Gold 81 rolling Bronze 62 keeps potential 81 (Gold)",
  low.rawTier === "bronze" && low.rawRating === 62 && low.rating === 81 && PB.tierForRating(low.rating).id === "gold");
const high = PB.generatePotential("reserves", 55, seq(0.9995, 0.3));  // Diamond, 2nd of 5 -> 96
check("a Bronze reserve can roll Diamond potential", high.rawTier === "diamond" && high.rawRating === 96 && high.rating === 96);
check("Gold and above: potential may equal current overall",
  PB.finalPotential(75, 50) === 75 && PB.finalPotential(90, 90) === 90 && PB.finalPotential(99, 50) === 99);
check("Gold and above: a raw roll above current is kept as is (no boost)", PB.finalPotential(80, 81) === 81);
let potCalls = 0;
PB.generatePotential("bench", 99, () => { potCalls++; return 0; });
check("exactly two potential rolls even when the roll is low (no reroll)", potCalls === 2);

// Raw distribution, sampled on its own: one player at a time, current
// rating irrelevant.
const RAW_N = 2000000;
for (const poolId of Object.keys(POT_EXPECTED)) {
  const counts = Object.fromEntries(TIERS.map(t => [t, 0]));
  let rawOut = 0;
  for (let i = 0; i < RAW_N; i++) {
    const g = PB.generatePotential(poolId, 50);
    counts[g.rawTier]++;
    if (PB.tierForRating(g.rawRating).id !== g.rawTier || g.rating !== Math.max(g.rawRating, 53)) rawOut++;
  }
  const pct = TIERS.map(t => counts[t] / RAW_N * 100);
  const ok = rawOut === 0 && pct.every((p, i) => {
    const e = POT_EXPECTED[poolId][i];
    return Math.abs(p - e) <= 5 * Math.sqrt(e * (100 - e) / RAW_N);
  });
  check(`${poolId} raw potential: ${RAW_N.toLocaleString()} simulated rolls`, ok, pct.map(p => p.toFixed(3) + "%").join(" / "));
}

// Final distribution after the floor, from the real pools generated above.
// Expected value = exact enumeration of every current rating against every
// raw potential rating, using the two approved tables and the minimum rule.
const SIZES = [15, 10, 10, 10, 5], MINS_T = [50, 65, 75, 85, 95];
function exactFinal(poolId) {
  const out = [0, 0, 0, 0, 0];
  let equalShare = 0;
  for (let ct = 0; ct < 5; ct++) for (let c = MINS_T[ct]; c < MINS_T[ct] + SIZES[ct]; c++) {
    const pc = EXPECTED[poolId][ct] / 100 / SIZES[ct];
    if (!pc) continue;
    const floor = c <= 74 ? c + 3 : c;
    for (let rt = 0; rt < 5; rt++) for (let r = MINS_T[rt]; r < MINS_T[rt] + SIZES[rt]; r++) {
      const pr = POT_EXPECTED[poolId][rt] / 100 / SIZES[rt];
      const f = Math.max(floor, r);
      out[TIERS.indexOf(PB.tierForRating(f).id)] += pc * pr * 100;
      if (f === c) equalShare += pc * pr * 100;
    }
  }
  return { tiers: out, equal: equalShare };
}
for (const poolId of Object.keys(POT_EXPECTED)) {
  const total = POOLS * 5;
  const ex = exactFinal(poolId), exact = ex.tiers;
  const pct = TIERS.map(t => (finalPot[poolId][t] || 0) / total * 100);
  const ok = pct.every((p, i) => Math.abs(p - exact[i]) <= 5 * Math.sqrt(Math.max(exact[i], 0.0001) * (100 - exact[i]) / total));
  check(`${poolId} final potential tiers after the minimum (${total.toLocaleString()} players)`, ok,
    pct.map(p => p.toFixed(3) + "%").join(" / ") + "  expected " + exact.map(p => p.toFixed(3) + "%").join(" / "));
  const eq = potEqual[poolId] / total * 100;
  check(`${poolId}: potential equal to current only for Gold and above`,
    Math.abs(eq - ex.equal) <= 5 * Math.sqrt(Math.max(ex.equal, 0.0001) * (100 - ex.equal) / total) + 1e-9,
    eq.toFixed(2) + "% of players (expected " + ex.equal.toFixed(2) + "%); exactly +3: " + (potEqualHigh[poolId] / total * 100).toFixed(1) + "%");
}
check("high-potential bench and reserve players occur (Platinum or Diamond)",
  (finalPot.bench.platinum || 0) > 0 && (finalPot.bench.diamond || 0) > 0 &&
  (finalPot.reserves.platinum || 0) > 0 && (finalPot.reserves.diamond || 0) > 0,
  `bench Diamond ${finalPot.bench.diamond}, reserves Diamond ${finalPot.reserves.diamond} of ${(POOLS * 5).toLocaleString()} each`);

// 9. Build 7 career length
const CAREER_EXPECTED = {
  bronze: [5, 15, 25, 30, 25], silver: [10, 20, 30, 25, 15], gold: [15, 25, 30, 20, 10],
  platinum: [25, 30, 25, 15, 5], diamond: [35, 30, 20, 10, 5]
};
const CAREER_MEAN = { bronze: 9.65, silver: 8.45, gold: 7.55, platinum: 6.35, diamond: 5.60 };
check("career bands are 1-3, 4-6, 7-9, 10-12, 13-15",
  PB.CAREER_BANDS.map(b => b.min + "-" + b.max).join() === "1-3,4-6,7-9,10-12,13-15");
for (const tier of TIERS) {
  const e = CAREER_EXPECTED[tier];
  check(`${tier} career: odds match the table and total 100%`,
    PB.CAREER_ODDS[tier].join() === e.join() && e.reduce((a, b) => a + b, 0) === 100, PB.CAREER_ODDS[tier].join(" / "));
  // Exhaustive: 1,000 tickets give exactly the table.
  const counts = [0, 0, 0, 0, 0];
  for (let i = 0; i < 1000; i++) counts[PB.CAREER_BANDS.indexOf(PB.careerBandForRoll(tier, (i + 0.5) / 1000))]++;
  check(`${tier} career: 1,000 tickets give exactly the table`, counts.map(c => c / 10).join() === e.join());
  // Boundaries: first and last roll of each band.
  let cum = 0, edgeOk = true;
  e.forEach((pct, bi) => {
    const lo = cum / 100, hi = (cum + pct) / 100 - 0.0001;
    if (PB.careerBandForRoll(tier, lo) !== PB.CAREER_BANDS[bi] || PB.careerBandForRoll(tier, hi) !== PB.CAREER_BANDS[bi]) edgeOk = false;
    cum += pct;
  });
  check(`${tier} career: band boundary rolls`, edgeOk && PB.careerBandForRoll(tier, 0.999999) === PB.CAREER_BANDS[4]);
  // Exact expected value from the configured odds.
  const mean = e.reduce((sum, pct, bi) => sum + pct / 100 * (PB.CAREER_BANDS[bi].min + 1), 0);
  check(`${tier} career: expected seasons is ${CAREER_MEAN[tier].toFixed(2)}`, Math.abs(mean - CAREER_MEAN[tier]) < 1e-9);
}
check("seasons inside a band: each of the three values on an equal third of rolls",
  PB.CAREER_BANDS.every(b => [0, 0.3333, 0.3334, 0.6666, 0.6667, 0.999999].map(r => PB.seasonsForRoll(b, r)).join() ===
    [b.min, b.min, b.min + 1, b.min + 1, b.max, b.max].join()));
check("extremes are reachable: 1 season and 15 seasons for every tier",
  TIERS.every(t => PB.generateSeasons(t, seq(0, 0)) === 1 && PB.generateSeasons(t, seq(0.999999, 0.999999)) === 15));
let careerCalls = 0;
PB.generateSeasons("gold", () => { careerCalls++; return 0.5; });
check("exactly two career rolls per player", careerCalls === 2);

const CAREER_N = 1500000;
for (const tier of TIERS) {
  const bySeason = new Array(16).fill(0);
  for (let i = 0; i < CAREER_N; i++) bySeason[PB.generateSeasons(tier)]++;
  const e = CAREER_EXPECTED[tier];
  let ok = bySeason[0] === 0, sum = 0;
  const bandPct = e.map((pct, bi) => {
    let c = 0;
    for (let v = PB.CAREER_BANDS[bi].min; v <= PB.CAREER_BANDS[bi].max; v++) {
      c += bySeason[v]; sum += v * bySeason[v];
      const each = pct / 3, got = bySeason[v] / CAREER_N * 100;
      if (Math.abs(got - each) > 5 * Math.sqrt(each * (100 - each) / CAREER_N)) ok = false;
    }
    return c / CAREER_N * 100;
  });
  check(`${tier} career: ${CAREER_N.toLocaleString()} simulated players, every season count 1-15 on target`, ok,
    bandPct.map(p => p.toFixed(2) + "%").join(" / ") + "  mean " + (sum / CAREER_N).toFixed(3));
}

// From the real pools generated above.
check("all 17 founding players have whole seasons from 1 to 15", seasonsBad === 0);
const SD = 3.8;  // upper bound on the spread of seasons within any tier
const near = (st, mean) => st.n > 0 && Math.abs(st.sum / st.n - mean) <= 5 * SD / Math.sqrt(st.n);
for (const tier of TIERS) {
  const arr = seasonsByTier[tier], n = arr.reduce((a, b) => a + b, 0);
  if (!n) { check(`${tier}: seasons in real pools`, false, "no players"); continue; }
  const e = CAREER_EXPECTED[tier];
  const bandPct = PB.CAREER_BANDS.map(b => (arr[b.min] + arr[b.min + 1] + arr[b.max]) / n * 100);
  const ok = bandPct.every((p, i) => Math.abs(p - e[i]) <= 5 * Math.sqrt(e[i] * (100 - e[i]) / n));
  check(`${tier}: seasons in real pools follow the ${tier} column (${n.toLocaleString()} players)`, ok,
    bandPct.map(p => p.toFixed(2) + "%").join(" / "));
}
check("Star Cards use the career column of their own current tier",
  TIERS.every(t => near(starSeasons[t], CAREER_MEAN[t])),
  TIERS.map(t => t + " " + (starSeasons[t].sum / starSeasons[t].n).toFixed(2) + " (" + starSeasons[t].n.toLocaleString() + ")").join(", "));
check("pack does not matter: Bronze players from each pack average 9.65",
  Object.values(bronzeByPack).every(st => near(st, CAREER_MEAN.bronze)),
  Object.entries(bronzeByPack).map(([k, st]) => k + " " + (st.sum / st.n).toFixed(3)).join(", "));
check("potential does not matter: Bronze players with Gold+ potential and with lower potential both average 9.65",
  near(bronzeByPot.low, CAREER_MEAN.bronze) && near(bronzeByPot.high, CAREER_MEAN.bronze),
  "lower " + (bronzeByPot.low.sum / bronzeByPot.low.n).toFixed(3) + ", Gold+ " + (bronzeByPot.high.sum / bronzeByPot.high.n).toFixed(3) +
  " (" + bronzeByPot.high.n.toLocaleString() + " players)");

// 10. V0.8.1 Star Cards
const STAR_CURRENT = [20, 50, 22, 7.5, 0.5], STAR_POTENTIAL = [0, 0, 70, 25, 5];
check("Star odds match the approved table and each column totals 100%",
  TIERS.every((t, i) => PB.STAR_ODDS.current[t] === STAR_CURRENT[i] && PB.STAR_ODDS.potential[t] === STAR_POTENTIAL[i]) &&
  Object.keys(PB.STAR_ODDS).join() === "current,potential" &&
  PB.getStarTierTickets().reduce((a, t) => a + t.count, 0) === 1000 &&
  PB.getStarPotentialTickets().reduce((a, t) => a + t.count, 0) === 1000);
check("Star current odds are identical to the Starters Pack", TIERS.every(t => PB.STAR_ODDS.current[t] === PB.TIER_ODDS.starters[t]));
const starBound = [[0, "bronze"], [0.1999, "bronze"], [0.2, "silver"], [0.6999, "silver"], [0.7, "gold"],
  [0.9199, "gold"], [0.92, "platinum"], [0.9949, "platinum"], [0.995, "diamond"], [0.999999, "diamond"]]
  .filter(([r, t]) => PB.starTierForRoll(r) !== t);
check("Star current tier boundaries", starBound.length === 0, starBound.join(" "));
const starPotBound = [[0, "gold"], [0.6999, "gold"], [0.7, "platinum"], [0.9499, "platinum"], [0.95, "diamond"], [0.999999, "diamond"]]
  .filter(([r, t]) => PB.starPotentialTierForRoll(r) !== t);
check("Star raw potential tier boundaries", starPotBound.length === 0, starPotBound.join(" "));
const starTicketC = {}, starTicketP = {};
for (let k = 0; k < 1000; k++) {
  const c = PB.starTierForRoll((k + 0.5) / 1000), p = PB.starPotentialTierForRoll((k + 0.5) / 1000);
  starTicketC[c] = (starTicketC[c] || 0) + 1; starTicketP[p] = (starTicketP[p] || 0) + 1;
}
check("Star tickets: all 1,000 give exactly the table (Bronze and Silver potential impossible)",
  TIERS.every((t, i) => (starTicketC[t] || 0) === STAR_CURRENT[i] * 10 && (starTicketP[t] || 0) === STAR_POTENTIAL[i] * 10));

const star_FLOORS = [[50, 75, 75], [60, 75, 75], [64, 75, 75], [72, 75, 75], [73, 75, 76], [74, 75, 77], [74, 99, 99],
  [75, 75, 75], [84, 76, 84], [84, 90, 90], [94, 80, 94], [95, 75, 95], [99, 84, 99], [65, 97, 97]];
const star_floorWrong = star_FLOORS.filter(([c, r, f]) => PB.finalStarPotential(c, r) !== f);
check("Star final potential = max(raw, 75, minimum for current), capped at 99", star_floorWrong.length === 0, star_floorWrong.join(" "));
const seqS = (...v) => { let i = 0; return () => v[i++]; };
const star_sp = PB.generateStarPotential(90, seqS(0, 0));   // Gold 75 raw, Platinum 90 current
check("Star potential keeps the raw roll apart from the final value", star_sp.rawTier === "gold" && star_sp.rawRating === 75 && star_sp.rating === 90);

const star_RAW_N = 1000000, rawStar = {};
let rawOut = 0;
for (let k = 0; k < star_RAW_N; k++) {
  const r = PB.generateStarPotential(75);
  rawStar[r.rawTier] = (rawStar[r.rawTier] || 0) + 1;
  if (PB.tierForRating(r.rawRating).id !== r.rawTier) rawOut++;
}
const star_within = (got, e, n) => e === 0 ? got === 0 : Math.abs(got - e) <= 5 * Math.sqrt(e * (100 - e) / n);
const star_rawPct = TIERS.map(t => (rawStar[t] || 0) / star_RAW_N * 100);
check(`Star raw potential: ${star_RAW_N.toLocaleString()} rolls match 0 / 0 / 70 / 25 / 5`,
  rawOut === 0 && star_rawPct.every((p, i) => star_within(p, STAR_POTENTIAL[i], star_RAW_N)), star_rawPct.map(p => p.toFixed(3) + "%").join(" / "));

const posWrong = [[0, "PG"], [0.1999, "PG"], [0.2, "SG"], [0.3999, "SG"], [0.4, "SF"], [0.5999, "SF"], [0.6, "PF"],
  [0.7999, "PF"], [0.8, "C"], [0.999999, "C"]].filter(([r, p]) => PB.positionForRoll(r) !== p);
check("position roll: five equal 20% slices", posWrong.length === 0, posWrong.join(" "));

// From the real pools generated above (two Star Cards per pool).
for (const k of [0, 1]) {
  const pct = TIERS.map(t => (starTier[k][t] || 0) / POOLS * 100);
  check(`Star Card ${k + 1}: current tiers match 20 / 50 / 22 / 7.5 / 0.5 (${POOLS.toLocaleString()} cards)`,
    pct.every((p, i) => star_within(p, STAR_CURRENT[i], POOLS)), pct.map(p => p.toFixed(3) + "%").join(" / "));
  const pp = PACK_POSITIONS.map(id => (starPos[k][id] || 0) / POOLS * 100);
  check(`Star Card ${k + 1}: each position 20%`, pp.every(p => star_within(p, 20, POOLS)), pp.map(p => p.toFixed(2) + "%").join(" / "));
}
check("the two Star Cards are independent: all 25 position pairs near 4%, same position near 20%",
  Object.keys(starPairs).length === 25 && Object.values(starPairs).every(c => star_within(c / POOLS * 100, 4, POOLS)) &&
  star_within(starSamePos / POOLS * 100, 20, POOLS), "same position " + (starSamePos / POOLS * 100).toFixed(2) + "%");
const sameTierExpected = STAR_CURRENT.reduce((a, p) => a + p * p / 100, 0);
check("the two Star Cards may share a current tier, at the independent rate",
  star_within(starSameTier / POOLS * 100, sameTierExpected, POOLS),
  (starSameTier / POOLS * 100).toFixed(2) + "% (expected " + sameTierExpected.toFixed(2) + "%)");
check("Star Cards are fresh rolls, not templates", starSigs.size === 2000, starSigs.size + " distinct pairs in 2,000 pools");

// Exact final potential tiers for a Star Card, by enumerating every roll.
const starExact = Object.fromEntries(TIERS.map(t => [t, 0]));
TIERS.forEach((ct, ci) => {
  const [cmin, cmax] = RANGES[ct];
  for (let c = cmin; c <= cmax; c++) TIERS.forEach((pt, pi) => {
    const [pmin, pmax] = RANGES[pt];
    for (let r = pmin; r <= pmax; r++) {
      starExact[PB.tierForRating(PB.finalStarPotential(c, r)).id] +=
        STAR_CURRENT[ci] / (cmax - cmin + 1) * STAR_POTENTIAL[pi] / 100 / (pmax - pmin + 1);
    }
  });
});
const starFinalPct = TIERS.map(t => (starFinal[t] || 0) / (POOLS * 2) * 100);
check("Star final potential tiers match the exact enumeration; never Bronze or Silver",
  starExact.bronze === 0 && starExact.silver === 0 &&
  starFinalPct.every((p, i) => star_within(p, starExact[TIERS[i]], POOLS * 2)),
  starFinalPct.map(p => p.toFixed(2) + "%").join(" / ") + "  exact " + TIERS.map(t => starExact[t].toFixed(2) + "%").join(" / "));

// Whatever the two Star Cards' positions, cutting two can leave three at each.
let cutProblems = 0; const validCounts = new Set();
for (const a of PACK_POSITIONS) for (const b of PACK_POSITIONS) {
  const pos = [...PACK_POSITIONS, ...PACK_POSITIONS, ...PACK_POSITIONS, a, b];
  let valid = 0;
  for (let i = 0; i < 17; i++) for (let j = i + 1; j < 17; j++) {
    const kept = pos.filter((_, k) => k !== i && k !== j);
    if (PACK_POSITIONS.every(p => kept.filter(x => x === p).length === 3)) valid++;
  }
  validCounts.add(valid);
  if (valid !== (a === b ? 10 : 16)) cutProblems++;
}
check("a valid pair of cuts exists for all 25 Star position combinations", cutProblems === 0, "valid pairs: " + [...validCounts].sort().join(" or "));

console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
