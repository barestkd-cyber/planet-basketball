/*
 * Planet Basketball — trade rules and valuation (Build 11).
 *
 * Everything the Trade Block needs to judge an offer between the user and
 * one CPU franchise. It reads player records and depth charts and returns
 * new values; it never changes a record or a roster. state.js applies an
 * accepted trade.
 *
 * A depth chart here is { PG: [starterId, benchId, reserveId], ... } and
 * `getPlayer(id)` returns a player record.
 *
 * Approved rules:
 *   Legality   Both teams keep 15 players, three at each position. Both
 *              rosters are full, so an offer must send and receive the
 *              same number of players at every position.
 *   Base value (OVR - 50)
 *              + max(0, POT - OVR) x 0.6 x min(seasons / 10, 1)
 *              + seasons x 1.2
 *   Team fit   x 1.15 starter, x 1.00 bench, x 0.90 reserve, judged from
 *              the CPU franchise's side: its outgoing players by the roles
 *              they hold now, incoming players by the roles they would
 *              hold on its roster after the whole package.
 *   Decision   One multiplier, uniform from 0.85 to 1.15, for the whole
 *              package. The CPU accepts when
 *              incoming x multiplier >= outgoing.
 *
 * Not here, by design: salaries, draft picks, counteroffers, CPU-to-CPU
 * trades, uneven trades, multi-team trades.
 *
 * Pure logic, no UI and no state. See tests/trade.test.js.
 */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});

  PB.TRADE = {
    fit: [1.15, 1.00, 0.90],  // in PB.ROLES order: starter, bench, reserve
    factorMin: 0.85,
    factorMax: 1.15,
    potentialWeight: 0.6,
    potentialSeasons: 10,
    seasonWeight: 1.2,
    baseline: 50
  };

  // What the user is told before submitting, from the chance of acceptance.
  // Each entry applies up to and including its `upTo`.
  PB.TRADE_OUTLOOKS = [
    { id: "very-unlikely", name: "Very unlikely", upTo: 0.15 },
    { id: "unlikely", name: "Unlikely", upTo: 0.40 },
    { id: "fair", name: "Fair offer", upTo: 0.60 },
    { id: "likely", name: "Likely to accept", upTo: 0.85 },
    { id: "very-likely", name: "Very likely", upTo: 1 }
  ];

  // A player's trade value before team fit. Full precision, never rounded.
  PB.baseTradeValue = function (player) {
    var T = PB.TRADE;
    var growth = Math.max(0, player.potentialRating - player.currentRating);
    return (player.currentRating - T.baseline) +
      growth * T.potentialWeight * Math.min(player.seasonsLeft / T.potentialSeasons, 1) +
      player.seasonsLeft * T.seasonWeight;
  };

  // Every player id in a depth chart, in position then role order.
  PB.chartIds = function (chart) {
    var ids = [];
    PB.POSITIONS.forEach(function (position) { ids = ids.concat(chart[position.id]); });
    return ids;
  };

  // Checks an offer: `give` are the user's players offered, `get` the CPU
  // franchise's players asked for. Returns
  //   { valid, problems: [text], positions: [{ position, give, get }] }.
  // A problem is a sentence the user can act on.
  PB.checkTrade = function (userChart, cpuChart, give, get, getPlayer) {
    var problems = [];
    var userIds = PB.chartIds(userChart);
    var cpuIds = PB.chartIds(cpuChart);
    function owned(ids, roster) {
      return ids.every(function (id, i) { return roster.indexOf(id) !== -1 && ids.indexOf(id) === i && !!getPlayer(id); });
    }
    if (!owned(give, userIds) || !owned(get, cpuIds)) {
      return { valid: false, problems: ["A selected player is no longer on that roster."], positions: [] };
    }
    var positions = PB.POSITIONS.map(function (position) {
      function count(ids) {
        return ids.filter(function (id) { return getPlayer(id).position === position.id; }).length;
      }
      return { position: position, give: count(give), get: count(get) };
    });
    if (!give.length && !get.length) {
      problems.push("Choose players from both rosters to build an offer.");
    } else if (!give.length) {
      problems.push("Choose who you are sending in return.");
    } else if (!get.length) {
      problems.push("Choose who you want in return.");
    } else {
      positions.forEach(function (p) {
        if (p.give === p.get) return;
        problems.push("You are sending " + p.give + " " + p.position.id + " and getting " + p.get +
          ". Each position must stay at three players on both teams.");
      });
    }
    return { valid: problems.length === 0, problems: problems, positions: positions };
  };

  // The roles a set of players would hold on a team that ranks purely by
  // strength, as every CPU franchise does: { playerId: roleIndex }.
  PB.rolesByStrength = function (players) {
    var roles = {};
    PB.POSITIONS.forEach(function (position) {
      players.filter(function (p) { return p.position === position.id; })
        .sort(PB.compareStrength)
        .forEach(function (p, i) { roles[p.id] = i; });
    });
    return roles;
  };

  // The CPU franchise's view of a legal offer:
  //   { incoming, outgoing, probability, outlook }.
  // incoming: fit-adjusted value of the user's players on its projected
  //   roster. outgoing: fit-adjusted value of its own players in the roles
  //   they hold now. probability: its chance of accepting. outlook: the
  //   entry of PB.TRADE_OUTLOOKS shown to the user. No randomness.
  PB.evaluateTrade = function (cpuChart, give, get, getPlayer) {
    var fit = PB.TRADE.fit;
    var outgoing = 0;
    get.forEach(function (id) {
      var player = getPlayer(id);
      outgoing += PB.baseTradeValue(player) * fit[cpuChart[player.position].indexOf(id)];
    });

    var projected = PB.chartIds(cpuChart)
      .filter(function (id) { return get.indexOf(id) === -1; })
      .concat(give)
      .map(getPlayer);
    var roles = PB.rolesByStrength(projected);
    var incoming = 0;
    give.forEach(function (id) {
      incoming += PB.baseTradeValue(getPlayer(id)) * fit[roles[id]];
    });

    var T = PB.TRADE;
    var probability = Math.min(1, Math.max(0, (T.factorMax - outgoing / incoming) / (T.factorMax - T.factorMin)));
    return { incoming: incoming, outgoing: outgoing, probability: probability, outlook: PB.tradeOutlook(probability) };
  };

  PB.tradeOutlook = function (probability) {
    for (var i = 0; i < PB.TRADE_OUTLOOKS.length; i++) {
      if (probability <= PB.TRADE_OUTLOOKS[i].upTo) return PB.TRADE_OUTLOOKS[i];
    }
    return PB.TRADE_OUTLOOKS[PB.TRADE_OUTLOOKS.length - 1];
  };

  // The CPU's answer to an offer. One roll of `rng` for the whole package.
  // Returns { factor, accepted }.
  PB.decideTrade = function (incoming, outgoing, rng) {
    var T = PB.TRADE;
    var factor = T.factorMin + (rng || Math.random)() * (T.factorMax - T.factorMin);
    return { factor: factor, accepted: incoming * factor >= outgoing };
  };

  // Identifies an offer for the purpose of not rolling it twice: the two
  // franchises, the players on each side, and the CPU roster it would be
  // judged against. Any change to those is a different offer.
  PB.tradeKey = function (userFranchiseId, cpuFranchiseId, cpuChart, give, get) {
    return [userFranchiseId, cpuFranchiseId, give.slice().sort().join(","), get.slice().sort().join(","),
      PB.chartIds(cpuChart).sort().join(",")].join("|");
  };

  // The CPU franchise's depth chart after a trade: at each position it
  // traded at, the three players are put back in strength order. Other
  // positions are returned as they were.
  PB.cpuChartAfterTrade = function (cpuChart, give, get, getPlayer) {
    var chart = {};
    PB.POSITIONS.forEach(function (position) {
      var staying = cpuChart[position.id].filter(function (id) { return get.indexOf(id) === -1; });
      var arriving = give.filter(function (id) { return getPlayer(id).position === position.id; });
      chart[position.id] = arriving.length
        ? staying.concat(arriving).map(getPlayer).sort(PB.compareStrength).map(function (p) { return p.id; })
        : cpuChart[position.id].slice();
    });
    return chart;
  };

  // The user's depth chart after a trade: every player who stays keeps the
  // role the user gave them, and the roles left empty are filled by the
  // new players, strongest first.
  PB.userChartAfterTrade = function (userChart, give, get, getPlayer) {
    var chart = {};
    PB.POSITIONS.forEach(function (position) {
      var arriving = get.map(getPlayer)
        .filter(function (p) { return p.position === position.id; })
        .sort(PB.compareStrength);
      chart[position.id] = userChart[position.id].map(function (id) {
        return give.indexOf(id) === -1 ? id : arriving.shift().id;
      });
    });
    return chart;
  };
})();
