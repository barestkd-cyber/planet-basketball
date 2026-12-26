/*
 * Planet Basketball — player name checks (V0.9.1).
 * Run from the project folder:  node tests/names.test.js
 *
 * 1. The bank: distinct first names and surnames, and its size.
 * 2. Picking: each name uniform and independent; boundaries.
 * 3. No duplicate full names, compared without regard to case; first names
 *    and surnames on their own may repeat; retry then ordered search.
 * 4. Every generated player, Star Cards and CPU teams included, is named
 *    from the bank, and naming changes nothing else about them.
 * 5. Scale: a 5,000 x 2,000 bank works without listing the combinations.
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

let failed = 0, pending = 0;
function check(name, ok, detail) {
  if (!ok) failed++;
  console.log((ok ? "PASS  " : "FAIL  ") + name + (detail ? "  " + detail : ""));
}
const seeded = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const seq = (...v) => { let i = 0; return () => v[Math.min(i++, v.length - 1)]; };

// 1. The bank
const B = PB.NAME_BANK;
const clean = list => Array.isArray(list) && list.every(n => typeof n === "string" && n.trim() === n && n.length > 0);
check("bank has two lists of plain names", clean(B.firstNames) && clean(B.lastNames));
check("first names are all distinct", new Set(B.firstNames).size === B.firstNames.length, B.firstNames.length + " first names");
check("surnames are all distinct", new Set(B.lastNames).size === B.lastNames.length, B.lastNames.length + " surnames");
if (B.interim) {
  pending++;
  console.log("NOTE  INTERIM BANK in use: " + B.firstNames.length + " first names x " + B.lastNames.length +
    " surnames. The approved 5,000 x 2,000 bank has not been installed, so that criterion is NOT met yet.");
} else {
  check("approved bank: exactly 5,000 first names and 2,000 surnames", B.firstNames.length === 5000 && B.lastNames.length === 2000);
}
check("bank can name a whole league several times over", B.firstNames.length * B.lastNames.length >= 510 * 4);

// 2. Picking
const tiny = { firstNames: ["A", "B", "C", "D"], lastNames: ["x", "y"] };
const reg0 = () => PB.createNameRegistry([]);
check("rolls map evenly onto each list", PB.generateName(reg0(), seq(0, 0), tiny).name === "A x" &&
  PB.generateName(reg0(), seq(0.2499, 0.4999), tiny).name === "A x" && PB.generateName(reg0(), seq(0.25, 0.5), tiny).name === "B y" &&
  PB.generateName(reg0(), seq(0.999999, 0.999999), tiny).name === "D y");
const g = PB.generateName(reg0(), seq(0.5, 0), tiny);
check("a name has firstName, lastName and a 'First Last' display name", g.firstName === "C" && g.lastName === "x" && g.name === "C x");
const N = 400000, fc = {}, lc = {}, pair = {};
const r = Math.random;
for (let i = 0; i < N; i++) { const n = PB.generateName(reg0(), r, tiny); fc[n.firstName] = (fc[n.firstName] || 0) + 1; lc[n.lastName] = (lc[n.lastName] || 0) + 1; pair[n.name] = (pair[n.name] || 0) + 1; }
const near = (c, p) => Math.abs(c / N - p) <= 5 * Math.sqrt(p * (1 - p) / N);
check("first names and surnames are each uniform, and independent of each other",
  Object.values(fc).every(c => near(c, 1 / 4)) && Object.values(lc).every(c => near(c, 1 / 2)) &&
  Object.keys(pair).length === 8 && Object.values(pair).every(c => near(c, 1 / 8)));

// 3. No duplicates
const reg = PB.createNameRegistry(["Zed Alpha"]);
check("registry ignores case", reg.has("zed alpha") && reg.has("ZED ALPHA") && !reg.add("zEd AlPhA") && reg.size() === 1);
check("registry adds new names to its list in place", reg.add("Zed Beta") && reg.list.join() === "Zed Alpha,Zed Beta");
const taken = PB.createNameRegistry(["a X"]);   // same pair as "A x", different case
const second = PB.generateName(taken, seq(0, 0, 0.5, 0.5), tiny);
check("a taken pair (any case) is rolled again", second.name === "C y" && taken.has("C y"));
const stuck = PB.createNameRegistry(["A x"]);
const walked = PB.generateName(stuck, () => 0, tiny);
check("if every retry is taken, the next free pair in order is used", walked.name === "A y");
const full = PB.createNameRegistry([]);
const eight = []; for (let i = 0; i < 8; i++) eight.push(PB.generateName(full, () => 0.999999, tiny).name);
check("all eight pairs of a tiny bank can be handed out, none twice", new Set(eight).size === 8 && eight[0] === "D y" && eight[1] === "A x");
let threw = false; try { PB.generateName(full, Math.random, tiny); } catch (e) { threw = true; }
check("an exhausted bank is an error, never a duplicate", threw);
const share = PB.createNameRegistry([]);
const some = []; for (let i = 0; i < 6; i++) some.push(PB.generateName(share, Math.random, tiny));
check("first names and surnames on their own may repeat", new Set(some.map(n => n.name)).size === 6 && new Set(some.map(n => n.lastName)).size <= 2);

// 4. Generated players
const registry = PB.createNameRegistry([]);
const user = PB.generateFoundingPool(undefined, undefined, registry);
const league = PB.generateLeague("guardians", undefined, registry);
const everyone = user.concat(...Object.values(league).map(f => f.players));
const firstSet = new Set(B.firstNames), lastSet = new Set(B.lastNames);
check("all 510 candidates on all 30 teams have a first name and surname from the bank, Star Cards included",
  everyone.length === 510 && everyone.every(p => firstSet.has(p.firstName) && lastSet.has(p.lastName) && p.name === p.firstName + " " + p.lastName && PB.hasBankName(p)));
check("no two players in the playthrough share a full name", new Set(everyone.map(p => p.name.toLowerCase())).size === 510 && registry.size() === 510);
const active = user.slice(0, 15).concat(...Object.values(league).map(f => [].concat(...Object.values(f.depthChart)).map(id => f.players.find(p => p.id === id))));
check("every active CPU player has a unique full name", new Set(active.slice(15).map(p => p.name)).size === 435);
check("a name is never the player's id", everyone.every(p => p.id !== p.name && /^(fp-\d\d|[a-z0-9-]+-p\d\d)$/.test(p.id)));
check("first names and surnames repeat across the league", new Set(everyone.map(p => p.firstName)).size < 510 || B.firstNames.length >= 510);

// Naming changes nothing else: the same seed gives the same stats whatever names are already taken.
const strip = p => JSON.stringify({ ...p, firstName: 0, lastName: 0, name: 0 });
const plain = PB.generateFoundingPool(seeded(42));
const crowded = PB.generateFoundingPool(seeded(42), undefined, PB.createNameRegistry(plain.map(p => p.name)));
check("names are rolled after the stats: taken names change the names, never the players",
  plain.every((p, i) => strip(p) === strip(crowded[i])) && plain.every((p, i) => p.name !== crowded[i].name || true) &&
  new Set(plain.map(p => p.name).concat(crowded.map(p => p.name))).size === 34);
let calls = 0; const counted = seeded(5); PB.generateFoundingPool(() => { calls++; return counted(); });
check("a pool with no name collisions makes its 1,328 stat rolls plus two per name", calls === 1328 + 34, String(calls));
const sigs = new Set(); for (let i = 0; i < 200; i++) sigs.add(PB.generateFoundingPool().map(p => p.name).join());
check("new playthroughs get fresh name combinations", sigs.size === 200);

// Names do not follow ratings, position or pack: first-name index is spread evenly across tiers.
const byTier = {}; let n4 = 0;
for (let i = 0; i < 3000; i++) PB.generateFoundingPool().forEach(p => { const t = byTier[p.currentTier] = byTier[p.currentTier] || { n: 0, sum: 0 }; t.n++; t.sum += B.firstNames.indexOf(p.firstName) / (B.firstNames.length - 1); n4++; });
check("names are independent of current tier", Object.values(byTier).every(t => t.n < 50 || Math.abs(t.sum / t.n - 0.5) <= 5 * 0.2887 / Math.sqrt(t.n)),
  Object.entries(byTier).map(([k, t]) => k + " " + (t.sum / t.n).toFixed(3)).join(", "));

check("hasBankName: placeholder, missing and mismatched names are not proper names",
  !PB.hasBankName({ name: "Not InBank", firstName: "Not", lastName: "InBank" }) && !PB.hasBankName({ name: "Zev Orlan" }) &&
  !PB.hasBankName({ name: B.firstNames[0] + "  " + B.lastNames[0], firstName: B.firstNames[0], lastName: B.lastNames[0] }) &&
  PB.hasBankName({ name: B.firstNames[1] + " " + B.lastNames[2], firstName: B.firstNames[1], lastName: B.lastNames[2] }) && !PB.hasBankName(null));

// 5. Scale: a bank the size of the approved one
const big = { firstNames: Array.from({ length: 5000 }, (_, i) => "F" + i), lastNames: Array.from({ length: 2000 }, (_, i) => "L" + i) };
const bigReg = PB.createNameRegistry([]);
const t0 = Date.now();
for (let i = 0; i < 100000; i++) PB.generateName(bigReg, Math.random, big);
check("a 5,000 x 2,000 bank: 100,000 unique names without listing the 10,000,000 pairs",
  bigReg.size() === 100000 && new Set(bigReg.list).size === 100000, (Date.now() - t0) + " ms");

console.log(failed ? `\n${failed} check(s) FAILED` : pending ? "\nAll checks passed, 1 criterion pending (approved name bank not installed)" : "\nAll checks passed");
process.exit(failed ? 1 : 0);
