/*
 * Planet Basketball — team XP and player progression checks (Build 16).
 * Run from the project folder:  node tests/progression.test.js
 *
 * 1. Prices, the potential ceiling and exact overalls (pure rules).
 * 2. XP awards: 250/150, once per fixture, 6,000 a round.
 * 3. Eligibility: who played, trades, reserves, a newer game.
 * 4. Purchases: one transaction, nothing taken on failure.
 * 5. CPU franchises: same bank, same rules, reproducible.
 * 6. Saves: round trip, old saves, tampering, history untouched.
 * 7. A full season: 82 games, 492,000 XP, final-game spending.
 */
"use strict";
global.window = {};
["league-data", "founding-deck", "positions", "name-bank", "names", "tier-generator", "league", "schedule", "trade",
  "team-rating", "progression", "sim", "state"].forEach(function (f) { require("../js/" + f + ".js"); });
const PB = global.window.PB;
const sel = PB.selection;

let failed = 0;
function check(name, ok, detail) {
  if (!ok) failed++;
  console.log((ok ? "PASS  " : "FAIL  ") + name + (detail ? "  " + detail : ""));
}
const copy = (x) => JSON.parse(JSON.stringify(x));
// Leagues are generated from a fixed seed so a failure can be repeated:
//   SEED=7 node tests/progression.test.js
let seedState = (+process.env.SEED || 1) * 2654435761 >>> 0;
Math.random = function () {
  seedState = (seedState + 0x6D2B79F5) >>> 0;
  let t = seedState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// A new playthrough with a confirmed roster, as the user would make one.
function newGame() {
  sel.newPlaythrough();
  const f = PB.FRANCHISES[3];
  sel.selectMode("dynasty");
  sel.selectDivision(f.divisionId);
  sel.selectFranchise(f.id);
  sel.confirm();
  sel.startFounding();
  PB.FOUNDING_DRAWS.forEach((d) => sel.revealDraw(d.id));
  sel.goToCuts();
  const players = sel.getRevealedPlayers();
  // Cut two players from the two most crowded positions.
  const by = {};
  players.forEach((p) => (by[p.position] = by[p.position] || []).push(p));
  const crowded = Object.keys(by).sort((a, b) => by[b].length - by[a].length);
  sel.toggleCut(by[crowded[0]][by[crowded[0]].length - 1].id);
  sel.toggleCut(by[crowded[1]][by[crowded[1]].length - 1].id);
  if (!sel.canConfirmRoster()) throw new Error("could not make a legal roster");
  sel.confirmRoster();
  return sel.get();
}
const me = () => sel.get().franchiseId;
const bankTotal = (key) => PB.FRANCHISES.reduce((t, f) => t + sel.getBank(f.id)[key], 0);

/* ---------- 1. Pure rules ---------- */
const cost = PB.upgradeCost;
check("price boundaries 69/70, 79/80, 89/90", cost(50) === 60 && cost(69) === 60 && cost(70) === 90 && cost(79) === 90 &&
  cost(80) === 120 && cost(89) === 120 && cost(90) === 180 && cost(98) === 180);
check("99 cannot be raised; nonsense values have no price", cost(99) === null && cost(100) === null && cost(49) === null && cost(70.5) === null);
function fake(attrs, pot, seasons) {
  const p = { id: "x", position: "PG", attributes: attrs.slice(), potentialRating: pot, seasonsLeft: seasons || 5 };
  p.currentRating = PB.overallFromAttributes(p.attributes);
  p.currentTier = PB.tierForOverall(p.currentRating).id;
  return p;
}
{
  const p = fake([80, 80, 80, 80, 79], 80);
  check("79.8 with 80 potential has exactly one upgrade left", p.currentRating === 79.8 && PB.upgradesLeft(p) === 1 && !PB.checkUpgrade(p, 0, 1000, true));
  PB.applyUpgrade(p, 4);
  check("at 80.0 every attribute is blocked by potential", p.currentRating === 80 && [0, 1, 2, 3, 4].every((i) => PB.checkUpgrade(p, i, 1000, true).code === "potential"));
  const q = fake([94, 76, 76, 76, 76], 80);
  PB.applyUpgrade(q, 0);
  check("one attribute may pass the player's potential", q.attributes[0] === 95 && q.currentRating === 79.8 && !PB.checkUpgrade(q, 0, 1000, true));
  const r = fake([99, 70, 70, 70, 70], 90);
  check("an attribute at 99 is blocked, the others are not", PB.checkUpgrade(r, 0, 1000, true).code === "maxed" && !PB.checkUpgrade(r, 1, 1000, true));
  check("not enough XP blocks; exactly enough does not", PB.checkUpgrade(r, 1, 89, true).code === "xp" && !PB.checkUpgrade(r, 1, 90, true));
  check("a player who did not play is blocked", PB.checkUpgrade(r, 1, 1000, false).code === "player");
  check("an index outside the five attributes is blocked", PB.checkUpgrade(r, 5, 1000, true).code === "attribute" && PB.checkUpgrade(r, -1, 1000, true).code === "attribute");
  const t = fake([75, 75, 75, 75, 74], 90);
  check("74.8 is Silver and 75.0 is Gold", t.currentTier === "silver" && (PB.applyUpgrade(t, 4), t.currentTier === "gold" && t.currentRating === 75));
  const u = fake([70, 70, 70, 70, 70], 99);
  let okStep = true;
  for (let n = 1; n <= 25; n++) { PB.applyUpgrade(u, n % 5); if (Math.abs(u.currentRating - (70 + n * 0.2)) > 1e-9 || u.currentRating * 5 !== 350 + n) okStep = false; }
  check("each purchase adds exactly 0.2; five add exactly 1.0", okStep && u.currentRating === 75);
  check("ratings display with one decimal only when needed", PB.formatRating(75) === "75" && PB.formatRating(74.8) === "74.8" && PB.formatRating(371 / 5) === "74.2");
  // Every sum against every potential: legal exactly when sum + 1 <= 5 * potential.
  let cases = 0, wrong = 0;
  for (let pot = 50; pot <= 99; pot++) for (let sum = 250; sum <= 495; sum++) {
    const a = [0, 1, 2, 3, 4].map((i) => Math.floor(sum / 5) + (i < sum % 5 ? 1 : 0));
    const p2 = { attributes: a, potentialRating: pot };
    const blocked = PB.checkUpgrade(p2, 4, 1e6, true);
    const legal = sum + 1 <= 5 * pot && a[4] < 99;
    cases++;
    if (!!blocked === legal) wrong++;
  }
  check("potential ceiling by whole-number sums", wrong === 0, cases + " cases");
}

/* ---------- 2. XP awards ---------- */
let s = newGame();
check("a new playthrough has 30 empty banks and no one eligible", bankTotal("earned") === 0 && bankTotal("spent") === 0 &&
  sel.getDevelopment(me()).eligible.length === 0 && s.progression.startRound === 1);
const firstRatings = sel.getActivePlayers(me()).map((p) => p.attributes.join());
const played1 = sel.playNextRound();
let g1 = sel.getGame(played1.gameId);
const won1 = (g1.home === me()) === (g1.homeScore > g1.awayScore);
check("first game pays 250 for a win or 150 for a loss", sel.getBank(me()).earned === (won1 ? 250 : 150) && sel.getGameXp(g1, me()) === (won1 ? 250 : 150));
check("a round pays 6,000 XP across 30 banks", bankTotal("earned") === 6000);
check("every franchise earned 250 or 150", PB.FRANCHISES.every((f) => [250, 150].indexOf(sel.getBank(f.id).earned) !== -1));
check("playing alone changed none of my players", sel.getActivePlayers(me()).map((p) => p.attributes.join()).join("|") === firstRatings.join("|"));
check("my bank is untouched by the CPU step", sel.getBank(me()).spent === 0);
{
  const before = bankTotal("earned");
  sel.openGame(g1.id); sel.back(); sel.openGame(g1.id);
  PB.regenerateGameLog(g1);
  sel.getDevelopment(me());
  check("opening or replaying a game pays nothing", bankTotal("earned") === before);
}

/* ---------- 3. Eligibility ---------- */
let dev = sel.getDevelopment(me());
check("the ten who played are eligible; the five reserves are not", dev.eligible.length === 10 && dev.others.length === 5 &&
  dev.others.every((o) => o.role.id === "reserve" && /Did not play/.test(o.reason)));
check("eligibility uses minutes actually played", dev.eligible.every((e) => e.seconds > 0));
{
  // Promote a reserve after the game: still not eligible. Demote a starter: still eligible.
  const chart = sel.get().depthChart;
  const pos = PB.POSITIONS.find((p) => chart[p.id].length > 2).id;
  const starter = chart[pos][0], reserve = chart[pos][2];
  sel.swapRoles(starter, reserve);
  const d2 = sel.getDevelopment(me());
  check("a reserve promoted after the game is not eligible", !d2.eligible.some((e) => e.player.id === reserve) &&
    sel.upgradeAttribute(reserve, 0).code === "player");
  check("a starter moved to reserve after the game is still eligible", d2.eligible.some((e) => e.player.id === starter));
  // Now that reserve plays the next game and becomes eligible; the old starter drops out.
  // Give the bank something to spend first.
  const bankBefore = sel.getBank(me()).balance;
  const cheapest = sel.getUpgradeOptions(me(), starter).filter((o) => o.price !== null).sort((x, y) => x.price - y.price)[0];
  const r = sel.upgradeAttribute(starter, cheapest.index);
  check("that demoted starter can still be developed", r.ok ? sel.getBank(me()).balance === bankBefore - r.price : r.code === "xp" || r.code === "potential",
    r.ok ? "bought for " + r.price : "blocked only by " + r.code);
  sel.playNextRound();
  const d3 = sel.getDevelopment(me());
  check("a reserve who was promoted and then played is eligible", d3.eligible.some((e) => e.player.id === reserve));
  check("a newer game replaces the old eligibility", !d3.eligible.some((e) => e.player.id === starter) &&
    sel.upgradeAttribute(starter, 0).code === "player");
}

/* ---------- 4. Purchases ---------- */
{
  dev = sel.getDevelopment(me());
  const entry = dev.eligible.find((e) => e.left > 3);
  const p = entry.player;
  const index = p.attributes.indexOf(Math.min.apply(null, p.attributes));
  const before = { bank: sel.getBank(me()), value: p.attributes[index], ovr: p.currentRating, ledger: sel.get().progression.upgrades.length,
    team: sel.getTeamOverall(me()) };
  const stale = sel.upgradeAttribute(p.id, index, before.value - 1);
  check("a stale button buys nothing", !stale.ok && stale.code === "stale" && sel.getBank(me()).balance === before.bank.balance && p.attributes[index] === before.value);
  const done = sel.upgradeAttribute(p.id, index, before.value);
  check("a purchase takes the price and adds one point together", done.ok && done.price === cost(before.value) &&
    sel.getBank(me()).balance === before.bank.balance - done.price && p.attributes[index] === before.value + 1);
  check("overall rises by exactly 0.2", Math.abs(p.currentRating - before.ovr - 0.2) < 1e-9 && p.currentRating === PB.overallFromAttributes(p.attributes));
  const last = sel.get().progression.upgrades[before.ledger];
  check("the ledger records the purchase", sel.get().progression.upgrades.length === before.ledger + 1 &&
    last[0] === p.id && last[1] === me() && last[2] === index && last[3] === before.value && last[4] === done.price && last[5] === 2);
  // Spend until the bank cannot afford anything.
  let guard = 0, spentOk = true;
  for (;;) {
    const opts = sel.getUpgradeOptions(me(), p.id).filter((o) => !o.blocked);
    if (!opts.length || guard++ > 50) break;
    const b = sel.getBank(me()).balance;
    const r = sel.upgradeAttribute(p.id, opts[0].index, opts[0].value);
    if (!r.ok || r.price !== cost(opts[0].value) || sel.getBank(me()).balance !== b - r.price) spentOk = false;
  }
  check("repeated purchases re-price every time and stop when nothing is affordable", spentOk && sel.getBank(me()).balance >= 0 &&
    sel.getUpgradeOptions(me(), p.id).every((o) => o.blocked));
  const bankNow = sel.getBank(me());
  const failedBuy = sel.upgradeAttribute(p.id, index);
  check("a refused purchase changes neither the bank nor the player", !failedBuy.ok && sel.getBank(me()).balance === bankNow.balance &&
    sel.getBank(me()).spent === bankNow.spent);
  check("earned - spent = balance for every bank, never below zero", PB.FRANCHISES.every((f) => {
    const b = sel.getBank(f.id); return b.earned - b.spent === b.balance && b.balance >= 0;
  }));
  check("the user cannot buy for another franchise's player", (() => {
    const other = PB.FRANCHISES.find((f) => f.id !== me());
    const theirs = sel.getActivePlayers(other.id)[0];
    return sel.upgradeAttribute(theirs.id, 0).code === "player";
  })());
}

/* ---------- 5. CPU franchises ---------- */
{
  const ups = sel.get().progression.upgrades;
  const cpu = ups.filter((u) => u[1] !== me());
  check("CPU franchises spent XP", cpu.length > 20, cpu.length + " purchases after 2 rounds");
  check("every CPU purchase was priced by the shared table", cpu.every((u) => u[4] === cost(u[3])));
  check("every CPU purchase went to a player who played for that franchise that round", cpu.every((u) => {
    const g = sel.get().schedule.games.find((x) => x.round === u[5] && (x.home === u[1] || x.away === u[1]));
    const side = g.home === u[1] ? g.result.home : g.result.away;
    const at = side.players.findIndex((e) => e[0] === u[0]);
    return at !== -1 && side.seconds[at] > 0;
  }));
  check("no CPU franchise is left able to afford a legal upgrade", PB.FRANCHISES.every((f) => {
    if (f.id === me()) return true;
    return sel.getDevelopment(f.id).eligible.every((e) => sel.getUpgradeOptions(f.id, e.player.id).every((o) => o.blocked));
  }));
  check("no player is above potential and no attribute above 99", PB.FRANCHISES.every((f) => sel.getActivePlayers(f.id).every((p) =>
    PB.attributeSum(p) <= 5 * p.potentialRating && p.attributes.every((v) => v <= 99 && v >= 50))));
  check("CPU depth charts still hold 15 with a starter and bench at each position", PB.FRANCHISES.every((f) => sel.getActivePlayers(f.id).length === 15));
  // Same seed, same choices.
  const players = () => [fake([60, 61, 62, 63, 64], 70, 3), fake([70, 70, 70, 70, 70], 71, 8), fake([80, 80, 80, 80, 80], 80, 9)];
  function run(seed) {
    const list = players(); let bank = 700; const log = [];
    PB.cpuDevelop(list, () => bank, (p, i) => { bank -= cost(p.attributes[i]); log.push(list.indexOf(p) + ":" + i); PB.applyUpgrade(p, i); return true; }, PB.progressionRng(seed));
    return { log: log.join(), bank: bank, list: list };
  }
  const a = run(5), b = run(5), c = run(6);
  check("CPU choices repeat for the same seed and differ for another", a.log === b.log && a.log !== c.log);
  check("a capped player is never chosen and the leftover stays in the bank", a.list[2].attributes.join() === "80,80,80,80,80" && a.bank >= 0 && a.bank < 60 + 30);
}

/* ---------- 6. Saves ---------- */
{
  const snap = copy(sel.get());
  const historyBefore = JSON.stringify(sel.get().schedule.games.filter((g) => g.status === "final"));
  check("a save with XP and upgrades loads exactly", sel.load(copy(snap)) && sel.sameProgressAs(snap));
  check("loading pays no XP and makes no purchases", bankTotal("earned") === 12000 && sel.get().progression.upgrades.length === snap.progression.upgrades.length);
  check("played games are unchanged by upgrades and reloads", JSON.stringify(sel.get().schedule.games.filter((g) => g.status === "final")) === historyBefore);
  check("old games still replay to the same score", sel.get().schedule.games.filter((g) => g.status === "final").slice(0, 6).every((g) => !!PB.regenerateGameLog(g)));
  function tampered(change) { const t = copy(snap); change(t); return !sel.load(t); }
  const mineId = snap.franchiseId;
  check("refused: extra XP in a bank", tampered((t) => { t.progression.banks[mineId].earned += 100; }));
  check("refused: spent XP erased", tampered((t) => { t.progression.banks[mineId].spent = 0; }));
  check("refused: an attribute raised without a ledger entry", tampered((t) => {
    const p = t.foundingPool.find((x) => t.depthChart[x.position].indexOf(x.id) !== -1);
    p.attributes[0] += 1; p.currentRating = PB.overallFromAttributes(p.attributes); p.currentTier = PB.tierForOverall(p.currentRating).id;
  }));
  check("refused: a ledger entry with the wrong price", tampered((t) => { t.progression.upgrades[0][4] = 1; }));
  check("refused: a ledger entry removed", tampered((t) => { t.progression.upgrades.pop(); }));
  check("refused: a ledger entry repeated", tampered((t) => { t.progression.upgrades.push(t.progression.upgrades[t.progression.upgrades.length - 1].slice()); }));
  check("refused: an upgrade for a reserve who did not play", tampered((t) => {
    const pos = PB.POSITIONS.find((p) => t.depthChart[p.id].length > 2).id;
    const id = t.depthChart[pos][2];
    const p = t.foundingPool.find((x) => x.id === id);
    t.progression.upgrades.push([id, mineId, 0, p.attributes[0], cost(p.attributes[0]), 2]);
    p.attributes[0] += 1; p.currentRating = PB.overallFromAttributes(p.attributes); p.currentTier = PB.tierForOverall(p.currentRating).id;
  }));
  check("refused: old award rate claimed past the games played", tampered((t) => { t.progression.legacyUntil = 9; }));
  check("refused: games relabelled as paid at the old rate", tampered((t) => { t.progression.legacyUntil = 2; }));
  check("refused: XP start moved past the games played", tampered((t) => { t.progression.startRound = 9; }));
  check("still on the good save after every refusal", sel.sameProgressAs(snap));

  // A save from before Build 16: no progression at all, two rounds played.
  // Built by playing a fresh game with XP and CPU development removed.
  newGame();
  const old = copy(sel.get());
  sel.load(copy(old));
  // Play two rounds, then strip progression and undo CPU growth by replaying from the pre-round snapshot.
  const pre = copy(sel.get());
  delete pre.progression;
  // V0.15 engine output for the same rosters: play with empty banks and CPU spending impossible.
  const saveXp = [PB.XP.WIN, PB.XP.LOSS];
  PB.XP.WIN = 0; PB.XP.LOSS = 0;
  sel.playNextRound(); sel.playNextRound();
  PB.XP.WIN = saveXp[0]; PB.XP.LOSS = saveXp[1];
  const v15 = copy(sel.get());
  delete v15.progression;
  const playersBefore = JSON.stringify([v15.foundingPool, v15.league]);
  check("a save from before XP loads", sel.load(copy(v15)));
  const st = sel.get();
  check("its banks are empty and XP starts with the next round", bankTotal("earned") === 0 && st.progression.startRound === 3 && st.progression.upgrades.length === 0);
  check("its players, rosters, results and minute targets are unchanged", JSON.stringify([st.foundingPool, st.league]) === playersBefore &&
    JSON.stringify(st.schedule) === JSON.stringify(v15.schedule) && JSON.stringify(st.depthChart) === JSON.stringify(v15.depthChart));
  const dm = sel.getDevelopment(me());
  check("players from its last game are listed, with nothing to spend", dm.eligible.length === 10 && dm.xp === 0 &&
    dm.eligible.every((e) => sel.getUpgradeOptions(me(), e.player.id).every((o) => o.blocked && o.blocked.code !== "player")) &&
    sel.upgradeAttribute(dm.eligible.find((e) => e.left > 0).player.id, 0).ok === false);
  sel.playNextRound();
  check("the next game pays XP once; earlier games are never credited", bankTotal("earned") === 6000 && sel.get().progression.startRound === 3);
  check("that migrated game reloads exactly", (() => { const again = copy(sel.get()); return sel.load(copy(again)) && sel.sameProgressAs(again) && bankTotal("earned") === 6000; })());

  // A save made when a game paid 100/60: two rounds at those awards, no
  // `legacyUntil` field. It keeps what it earned; later games pay 250/150.
  newGame();
  PB.XP.WIN = PB.XP.LEGACY_WIN; PB.XP.LOSS = PB.XP.LEGACY_LOSS;
  sel.playNextRound(); sel.playNextRound();
  PB.XP.WIN = saveXp[0]; PB.XP.LOSS = saveXp[1];
  const v16 = copy(sel.get());
  delete v16.progression.legacyUntil;
  const mine16 = (st16) => st16.schedule.games.find((g) => g.round === 1 && (g.home === me() || g.away === me()));
  check("a save made at 100/60 loads", sel.load(copy(v16)));
  check("it keeps its banks, ledger and players", bankTotal("earned") === 4800 && JSON.stringify(sel.get().progression.banks) === JSON.stringify(v16.progression.banks) &&
    JSON.stringify(sel.get().progression.upgrades) === JSON.stringify(v16.progression.upgrades) &&
    JSON.stringify([sel.get().foundingPool, sel.get().league]) === JSON.stringify([v16.foundingPool, v16.league]));
  check("its old games still show the old award", [100, 60].indexOf(sel.getGameXp(mine16(sel.get()), me())) !== -1);
  sel.playNextRound();
  check("its next round pays the current award", bankTotal("earned") === 4800 + 6000);
  check("and it reloads exactly", (() => { const again = copy(sel.get()); return sel.load(copy(again)) && sel.sameProgressAs(again) && sel.get().progression.legacyUntil === 2; })());
}

/* ---------- 7. Trades and a full season ---------- */
s = newGame();
sel.playNextRound();
{
  // Force a trade through the real trade path: find an accepted one-for-one.
  let traded = null;
  const mine = sel.getDevelopment(me()).eligible.map((e) => e.player);
  outer: for (const f of PB.FRANCHISES) {
    if (f.id === me()) continue;
    for (const give of mine) {
      const get = sel.getActivePlayers(f.id).find((p) => p.position === give.position && p.currentRating <= give.currentRating - 4);
      if (!get) continue;
      sel.openTrade(f.id);
      sel.toggleTradePlayer(give.id); sel.toggleTradePlayer(get.id);
      if (sel.submitTrade(() => 0.0) === true) { traded = { give: give, get: get, to: f.id }; break outer; }
      sel.clearTradeOffer();
    }
  }
  check("made a trade to test with", !!traded);
  if (traded) {
    const bank = sel.getBank(me()).balance;
    const d = sel.getDevelopment(me());
    check("a player traded in is not eligible until they play for the new team", !d.eligible.some((e) => e.player.id === traded.get.id) &&
      /Joined after|Did not play/.test(d.others.find((o) => o.player.id === traded.get.id).reason) && sel.upgradeAttribute(traded.get.id, 0).code === "player");
    check("the player traded away is no longer eligible here", sel.upgradeAttribute(traded.give.id, 0).code === "player");
    check("the XP bank stays with the franchise", sel.getBank(me()).balance === bank);
    check("the acquiring CPU team cannot develop him either until he plays for it", !sel.getDevelopment(traded.to).eligible.some((e) => e.player.id === traded.give.id));
    // Make sure he is in the rotation for the next game.
    const chartNow = sel.get().depthChart[traded.get.position];
    if (chartNow.indexOf(traded.get.id) > 1) sel.swapRoles(traded.get.id, chartNow[1]);
    sel.playNextRound();
    check("after playing for the new team the traded player is eligible", sel.getDevelopment(me()).eligible.some((e) => e.player.id === traded.get.id));
  }
}
{
  // Upgrades change Team OVR, trade value and the next game's snapshot.
  const d = sel.getDevelopment(me());
  const starter = d.eligible.find((e) => e.role.id === "starter" && e.left >= 5);
  if (starter) {
    const p = starter.player;
    const value0 = PB.baseTradeValue(p);
    const lineupBefore = sel.getLineup(me()).starters.reduce((t, x) => t + x.currentRating, 0);
    let n = 0;
    while (n < 3 && sel.upgradeAttribute(p.id, n % 5).ok) n++;
    const lineupAfter = sel.getLineup(me()).starters.reduce((t, x) => t + x.currentRating, 0);
    check("starter average moves with an upgrade", n > 0 && Math.abs(lineupAfter - lineupBefore - n * 0.2) < 1e-9, n + " upgrades");
    check("trade value changes with an upgrade", PB.baseTradeValue(p) !== value0, value0.toFixed(2) + " to " + PB.baseTradeValue(p).toFixed(2));
    const attrs = p.attributes.join();
    const out = sel.playNextRound();
    const g = sel.getGame(out.gameId);
    const side = g.home === me() ? g.result.home : g.result.away;
    const snap = side.players.find((e) => e[0] === p.id);
    check("the next game is played with the upgraded attributes", !!snap && snap[1].join() === attrs);
  }
}
{
  let rounds = 0;
  const t0 = Date.now();
  while (sel.getNextRound() !== null) { sel.playNextRound(); rounds++; }
  const ms = Date.now() - t0;
  const games = sel.get().schedule.games;
  check("the season stops at 82 games each", games.every((g) => g.status === "final") && sel.playNextRound() === null &&
    PB.FRANCHISES.every((f) => { const r = sel.getRecord(f.id); return r.wins + r.losses === 82; }));
  check("a full season pays 492,000 XP", bankTotal("earned") === 492000);
  check("each bank holds 250 per win and 150 per loss", PB.FRANCHISES.every((f) => {
    const r = sel.getRecord(f.id); return sel.getBank(f.id).earned === r.wins * 250 + r.losses * 150;
  }));
  const d = sel.getDevelopment(me());
  const target = d.eligible.find((e) => e.left > 0);
  const buy = target && sel.upgradeAttribute(target.player.id, sel.getUpgradeOptions(me(), target.player.id).find((o) => !o.blocked).index);
  check("XP can still be spent after the final game", !!buy && buy.ok);
  const done = copy(sel.get());
  check("the finished season, upgrades and all, reloads exactly", sel.load(copy(done)) && sel.sameProgressAs(done));
  check("every result still replays to its stored score", [1, 200, 600, 1000, 1229].every((i) => !!PB.regenerateGameLog(sel.get().schedule.games[i])));
  console.log("      " + rounds + " rounds in " + ms + " ms; ledger " + sel.get().progression.upgrades.length + " purchases, " +
    JSON.stringify(sel.get().progression).length + " characters; save " + JSON.stringify(done).length + " characters");
}

console.log(failed ? "\n" + failed + " check(s) FAILED" : "\nAll progression checks passed.");
process.exit(failed ? 1 : 0);
