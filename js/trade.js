/*
 * Planet Basketball — trade rules and valuation (Build 11).
 *
 * Everything the Trade Block needs to judge an offer between the user and
 * one CPU franchise. It reads player records and depth charts and returns
 * new values; it never changes a record or a roster. state.js applies an
 * accepted trade.
 *
 * A depth chart here is { PG: [starterId, benchId, reserveId, ...], ... }
 * (see positions.js) and `getPlayer(id)` returns a player record.
 *
 * Approved rules:
 *   Legality   Both teams keep 15 players with at least two at every
 *              position (V0.12.1). An offer must send and receive the
 *              same number of players, but they need not play the same
 *              positions: a point guard for a small forward is fine if
 *              both rosters stay legal.
 *   Base value (OVR - 50)
 *              + max(0, POT - OVR) x 0.6 x min(seasons / 10, 1)
 *              + seasons x 1.2
 *   Team fit   x 1.15 starter, x 1.00 bench, x 0.90 reserve, judged from
 *              the CPU franchise's side: its outgoing players by the roles
 *              they hold now, incoming players by their rank at their own
 *              position on its roster after the whole package: best
 *              overall starter, second bench, any others reserve.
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
  //   { valid, problems: [text],
  //     positions: [{ position, give, get, user, cpu, userWas, cpuWas }] }
  // where user and cpu are how many players each team would have at that
  // position after the trade, and userWas and cpuWas how many they have
  // now. A problem is a sentence the user can act on; `cpuName` is what to
  // call the other team in one.
  PB.checkTrade = function (userChart, cpuChart, give, get, getPlayer, cpuName) {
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
      var sent = count(give);
      var got = count(get);
      var userWas = userChart[position.id].length;
      var cpuWas = cpuChart[position.id].length;
      return { position: position, give: sent, get: got, userWas: userWas, cpuWas: cpuWas,
        user: userWas - sent + got, cpu: cpuWas - got + sent };
    });
    if (!give.length && !get.length) {
      problems.push("Choose players from both rosters to build an offer.");
    } else if (!give.length) {
      problems.push("Choose who you are sending in return.");
    } else if (!get.length) {
      problems.push("Choose who you want in return.");
    } else {
      if (give.length !== get.length) {
        problems.push("You are sending " + give.length + " and asking for " + get.length +
          ". Both rosters stay at " + PB.ROSTER_SIZE + ", so a trade must swap the same number of players.");
      }
      var min = PB.MIN_PER_POSITION;
      positions.forEach(function (p) {
        if (p.user < min) problems.push("You would have " + p.user + " " + p.position.id + ". Every team needs at least " + min + " at each position.");
        if (p.cpu < min) problems.push((cpuName || "The other team") + " would have " + p.cpu + " " + p.position.id +
          ". Every team needs at least " + min + " at each position.");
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
        .forEach(function (p, i) { roles[p.id] = Math.min(i, PB.ROLES.length - 1); });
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
      outgoing += PB.baseTradeValue(player) * fit[Math.min(cpuChart[player.position].indexOf(id), fit.length - 1)];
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

  // The CPU franchise's depth chart after a trade. A position that gained
  // a player is put back in strength order. A position that only lost
  // players keeps its order, so the next strongest moves up.
  PB.cpuChartAfterTrade = function (cpuChart, give, get, getPlayer) {
    var chart = {};
    PB.POSITIONS.forEach(function (position) {
      var staying = cpuChart[position.id].filter(function (id) { return get.indexOf(id) === -1; });
      var arriving = give.filter(function (id) { return getPlayer(id).position === position.id; });
      chart[position.id] = arriving.length
        ? staying.concat(arriving).map(getPlayer).sort(PB.compareStrength).map(function (p) { return p.id; })
        : staying;
    });
    return chart;
  };

  // The user's depth chart after a trade. A starter or bench player who
  // stays keeps that role. A starter or bench place left empty goes to the
  // strongest player at that position who is not already starting or on
  // the bench, new arrivals included. Everyone else is a reserve: those
  // who already were, in the order they were in, then the new arrivals.
  PB.userChartAfterTrade = function (userChart, give, get, getPlayer) {
    var chart = {};
    PB.POSITIONS.forEach(function (position) {
      var was = userChart[position.id];
      function stays(id) { return give.indexOf(id) === -1; }
      var lineup = [stays(was[0]) ? was[0] : null, stays(was[1]) ? was[1] : null];
      var spare = was.slice(PB.MIN_PER_POSITION).filter(stays).concat(
        get.map(getPlayer).filter(function (p) { return p.position === position.id; })
          .sort(PB.compareStrength).map(function (p) { return p.id; }));
      lineup = lineup.map(function (id) {
        if (id) return id;
        var best = spare.map(getPlayer).sort(PB.compareStrength)[0];
        if (!best) return null;
        spare.splice(spare.indexOf(best.id), 1);
        return best.id;
      });
      chart[position.id] = lineup.filter(Boolean).concat(spare);
    });
    return chart;
  };
})();
