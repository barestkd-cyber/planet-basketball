/*
 * Planet Basketball — team XP and player progression rules (Build 16).
 *
 * Every franchise has one shared XP bank. A completed game pays the
 * winner and the loser; the bank is spent on single attribute points for
 * players who took part in the franchise's latest game. A player's
 * current overall is the exact mean of their five attributes and may
 * never pass their potential.
 *
 * Every number lives in PB.XP. The same checks and the same prices apply
 * to the user and to every CPU franchise; a CPU franchise only differs in
 * who chooses (PB.cpuDevelop).
 *
 * Pure rules: no UI and no playthrough state. state.js holds the banks,
 * the ledger and who is eligible. See tests/progression.test.js.
 *
 * Not implemented, by design: player-owned XP, training, automatic
 * growth, refunds, aging or decline.
 */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});

  PB.XP = {
    WIN: 250,
    LOSS: 150,
    // What a game paid before the awards were raised. A save made then
    // keeps those earnings; only later games pay the current awards.
    LEGACY_WIN: 100,
    LEGACY_LOSS: 60,
    // Price of +1, by the attribute's value before the purchase.
    COSTS: [{ upTo: 69, cost: 60 }, { upTo: 79, cost: 90 }, { upTo: 89, cost: 120 }, { upTo: 98, cost: 180 }],
    // CPU choice of player (provisional): 1 + 0.25 per point of room (to
    // 10) + 0.10 per season left (to 10). Chooses who; never a multiplier
    // on XP or on play.
    CPU_BASE: 1,
    CPU_ROOM: 0.25,
    CPU_ROOM_CAP: 10,
    CPU_SEASONS: 0.10,
    CPU_SEASONS_CAP: 10
  };

  // XP for +1 on an attribute now at `value`, or null if it cannot rise.
  PB.upgradeCost = function (value) {
    if (typeof value !== "number" || Math.floor(value) !== value || value < PB.ATTRIBUTE_MIN || value >= PB.ATTRIBUTE_MAX) return null;
    for (var i = 0; i < PB.XP.COSTS.length; i++) if (value <= PB.XP.COSTS[i].upTo) return PB.XP.COSTS[i].cost;
    return null;
  };

  PB.attributeSum = function (player) {
    return player.attributes.reduce(function (sum, v) { return sum + v; }, 0);
  };

  // How many more single points a player may gain before their overall
  // reaches their potential. Whole numbers only, so there is no rounding
  // at the boundary.
  PB.upgradesLeft = function (player) {
    return Math.max(0, PB.ATTRIBUTES_PER_POSITION * player.potentialRating - PB.attributeSum(player));
  };

  // The tier of a current overall, which may now carry a decimal: the
  // highest tier whose lower bound it has reached. 74.8 is Silver.
  PB.tierForOverall = function (rating) {
    if (typeof rating !== "number" || !(rating >= PB.RATING_MIN && rating <= PB.RATING_MAX)) return null;
    var found = null;
    PB.TIERS.forEach(function (t) { if (rating >= t.min) found = t; });
    return found;
  };

  // A rating for display: whole numbers as they are, others to one decimal.
  PB.formatRating = function (rating) {
    return Math.floor(rating) === rating ? String(rating) : rating.toFixed(1);
  };

  // Why this purchase cannot be made, or null if it can.
  //   balance   the franchise's XP now
  //   eligible  true if the player took part in the franchise's latest
  //             game and is still on its roster
  // Returns { code, text }: code is "player", "attribute", "maxed",
  // "potential" or "xp".
  PB.checkUpgrade = function (player, index, balance, eligible) {
    if (!player || !eligible) return { code: "player", text: "Did not play in the latest game" };
    if (Math.floor(index) !== index || index < 0 || index >= PB.ATTRIBUTES_PER_POSITION) return { code: "attribute", text: "Not one of this player's attributes" };
    var price = PB.upgradeCost(player.attributes[index]);
    if (price === null) return { code: "maxed", text: "At " + PB.ATTRIBUTE_MAX + ", the highest value" };
    if (PB.attributeSum(player) + 1 > PB.ATTRIBUTES_PER_POSITION * player.potentialRating) return { code: "potential", text: "At potential" };
    if (!(balance >= price)) return { code: "xp", text: "Needs " + price + " XP" };
    return null;
  };

  // Raises one attribute by one and brings the overall and tier up to
  // date. The caller has already checked the purchase and takes the XP.
  PB.applyUpgrade = function (player, index) {
    player.attributes[index] += 1;
    player.currentRating = PB.overallFromAttributes(player.attributes);
    player.currentTier = PB.tierForOverall(player.currentRating).id;
  };

  PB.cpuDevelopmentWeight = function (player) {
    var X = PB.XP;
    return X.CPU_BASE + X.CPU_ROOM * Math.min(player.potentialRating - player.currentRating, X.CPU_ROOM_CAP) +
      X.CPU_SEASONS * Math.min(player.seasonsLeft, X.CPU_SEASONS_CAP);
  };

  // A small seeded generator, so CPU choices can be reproduced.
  PB.progressionRng = function (seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // A CPU coach spending its bank. `players` are the eligible ones;
  // `balance()` reads the bank; `buy(player, index)` makes one purchase
  // through the same transaction the user's purchases use and returns
  // true if it went through. Picks a player by weight among those with a
  // legal affordable attribute, then one of that player's legal
  // affordable attributes evenly, and repeats until nothing can be
  // bought. Returns the number of purchases.
  PB.cpuDevelop = function (players, balance, buy, rng) {
    var bought = 0;
    for (;;) {
      var bank = balance();
      var choices = [];
      var total = 0;
      players.forEach(function (player) {
        var open = [];
        for (var i = 0; i < PB.ATTRIBUTES_PER_POSITION; i++) if (!PB.checkUpgrade(player, i, bank, true)) open.push(i);
        if (!open.length) return;
        var weight = PB.cpuDevelopmentWeight(player);
        choices.push({ player: player, open: open, weight: weight });
        total += weight;
      });
      if (!choices.length) return bought;
      var roll = rng() * total;
      var pick = choices[choices.length - 1];
      for (var c = 0; c < choices.length; c++) {
        roll -= choices[c].weight;
        if (roll < 0) { pick = choices[c]; break; }
      }
      var index = pick.open[Math.min(pick.open.length - 1, Math.floor(rng() * pick.open.length))];
      if (!buy(pick.player, index)) return bought;
      bought++;
    }
  };
})();
