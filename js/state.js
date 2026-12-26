/*
 * Planet Basketball — playthrough state (Builds 1–8).
 *
 * Build 1: mode, division and franchise selection.
 * Build 2: founding roster — which draws are opened, which players are
 *          marked to cut, and the retained 15 once confirmed.
 * Build 3: the founding pool itself — 17 player records, generated once
 *          per playthrough by tier-generator.js and then never changed.
 * Build 4: those records now carry a current rating and a potential rating.
 * Build 5–7: and a position, five attributes and seasons left.
 * Build 8: the confirmed roster must keep exactly three players at each
 *          position, and gets a depth chart: who is starter, bench and
 *          reserve at each position. Swapping roles only reorders ids.
 *
 * Build 9: the other 29 franchises' rosters, generated once when the
 *          user's roster is confirmed, and which one is being viewed.
 *
 * V0.9.1: every record carries a generated first name and surname, and
 *          the full names in use are kept in a registry for the playthrough.
 *
 * V0.12.1: a roster is 15 players with at least two at every position:
 *          one starter and one bench player per position and five
 *          reserves at any positions. Trades may cross positions.
 *
 * Build 16: every franchise's XP bank and the ledger of attribute upgrades.
 *          An upgrade is the one thing that changes a player record.
 *
 * Nothing here simulates drafts or seasons.
 */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});

  function blank() {
    return {
      // home | divisions | teams | summary | draw | cuts | team | league |
      // franchise | schedule | trade | game
      screen: "home",

      // Build 1
      modeId: null,         // dynasty | legacy | unlimited
      seasonLimit: null,    // 5 | 20 | null (no limit)
      divisionId: null,
      franchiseId: null,
      confirmed: false,

      // Build 3 — the 17 generated player records for this playthrough:
      // [{ id, name, drawId, currentTier, currentRating, potentialRating,
      // potentialTier }]. null until the player continues
      // into the founding roster. Opening cards only reads this; nothing
      // rerolls it.
      foundingPool: null,

      // Build 2 — tracked independently of each other
      revealedDrawIds: [],    // draws already opened this playthrough
      cutPlayerIds: [],       // players currently marked to cut (max 2)
      rosterConfirmed: false,
      // The user's 15 active players; filled when the roster is confirmed
      // and kept in step with the depth chart when a trade is made.
      retainedPlayerIds: [],

      // Build 8 — roles by position, as player ids:
      // { PG: [starterId, benchId, reserveId, ...], SG: [...], ... }.
      // Two to seven ids at a position, 15 in all (positions.js).
      // null until the roster is confirmed.
      depthChart: null,

      // Build 9 — the 29 other franchises, generated once when the roster
      // is confirmed: { franchiseId: { players: [17 records],
      // cutPlayerIds: [2], depthChart: { PG: [3 ids], ... } } }.
      league: null,
      viewFranchiseId: null,  // the opposing franchise open on the franchise screen

      // V0.9.1 — every full name given to a player in this playthrough.
      // Only ever added to, so a name is never handed out twice.
      usedNames: [],

      // Build 10 — the one league-wide schedule for the current season,
      // generated once when the roster is confirmed:
      // { season: 1, layout: [6 divisions of 5 franchise ids],
      //   games: [1,230 x { id, season, round, home, away, status,
      //   homeScore, awayScore }] }. Every team's schedule is read from it.
      // Build 14 — a played game has status "final", its scores, and
      // result: { periods, pace, seed, version, home, away } (see sim.js).
      // Games are played a whole round at a time, in round order.
      // Build 15 — a played game's result also holds the two ten-player
      // rotations, their minute targets and the seconds each played.
      schedule: null,
      gameId: null,           // the finished game open on the game screen

      // Build 15 — the user's regulation minute target for the starter at
      // each position: { PG: minutes or null, ... }. null means automatic
      // (PB.autoStarterMinutes, from whoever holds the two slots now). The
      // bench player gets the rest of the 48. A target belongs to the
      // slot, not to a player, so swaps and trades never invalidate it.
      rotation: blankRotation(),

      // Build 16 — team XP and player development, from the confirmed
      // roster on:
      // { startRound, banks: { franchiseId: { earned, spent } },
      //   upgrades: [[playerId, franchiseId, attributeIndex, valueBefore,
      //   price, round], ...] }.
      // A bank's balance is earned - spent. `startRound` is the first
      // round that pays XP: 1 in a new playthrough, the next unplayed
      // round in a save from before Build 16. XP for a round is added in
      // the same step that records its results, so a result and its XP
      // are saved together or not at all. `upgrades` is the ledger of
      // every purchase, in order; an entry's place in it is its
      // transaction number. `round` is the franchise's latest game when
      // it was bought.
      progression: null,

      // Build 11 — the Trade Block. A team's roster is the 15 ids in its
      // depth chart; a trade moves ids between two depth charts. Player
      // records themselves are never copied, moved or changed.
      tradeFranchiseId: null,  // the CPU franchise being dealt with
      tradeGive: [],           // the user's player ids in the offer
      tradeGet: [],            // that franchise's player ids in the offer
      // The CPU's answer to every offer submitted, by PB.tradeKey, so the
      // same unchanged offer is never rolled twice:
      // { key: { accepted, factor } }.
      tradeDecisions: {},
      // The answer to the last offer submitted, for display:
      // { franchiseId, accepted, give: [ids], get: [ids] }.
      tradeResult: null,

      // Build 12 — identifies this playthrough, so a save can tell whether
      // it is being asked to overwrite the same game or a different one.
      // Set when the founding candidates are generated.
      playthroughId: null
    };
  }

  function blankRotation() {
    var rotation = {};
    PB.POSITIONS.forEach(function (position) { rotation[position.id] = null; });
    return rotation;
  }

  // Saved minute targets, keeping only whole minutes inside the limits.
  function restoreRotation(saved) {
    var rotation = blankRotation();
    if (saved && typeof saved === "object") {
      PB.POSITIONS.forEach(function (position) { rotation[position.id] = PB.validStarterMinutes(saved[position.id]); });
    }
    return rotation;
  }

  function lastPlayedRound(schedule) {
    var last = 0;
    if (schedule && Array.isArray(schedule.games)) {
      schedule.games.forEach(function (g) { if (g && g.status === PB.GAME_FINAL && g.round > last) last = g.round; });
    }
    return last;
  }

  function freshProgression(startRound) {
    var banks = {};
    PB.FRANCHISES.forEach(function (f) { banks[f.id] = { earned: 0, spent: 0 }; });
    return { startRound: startRound, legacyUntil: 0, banks: banks, upgrades: [] };
  }

  // How many points each player has bought, by attribute, according to a
  // saved ledger: { playerId: [n, n, n, n, n] }. Used to read a saved
  // player's attributes as they were generated.
  function upgradeCounts(saved) {
    var counts = {};
    if (saved && Array.isArray(saved.upgrades)) {
      saved.upgrades.forEach(function (u) {
        if (!Array.isArray(u) || typeof u[0] !== "string" || !(u[2] >= 0 && u[2] < PB.ATTRIBUTES_PER_POSITION) || Math.floor(u[2]) !== u[2]) return;
        (counts[u[0]] = counts[u[0]] || [0, 0, 0, 0, 0])[u[2]]++;
      });
    }
    return counts;
  }

  function wholeNumber(n) { return typeof n === "number" && Math.floor(n) === n && n >= 0; }

  // The XP a franchise earned from one finished game.
  // Games up to round `legacyUntil` were played before the awards were
  // raised and keep what they paid then.
  function xpFor(game, franchiseId, legacyUntil) {
    var old = game.round <= (legacyUntil || 0);
    return (game.home === franchiseId) === (game.homeScore > game.awayScore) ? (old ? PB.XP.LEGACY_WIN : PB.XP.WIN) : (old ? PB.XP.LEGACY_LOSS : PB.XP.LOSS);
  }

  // A franchise's side of a finished game as { playerId: seconds }, or
  // null if the game did not record minutes (before Build 15).
  function secondsIn(game, franchiseId) {
    if (!game || !PB.hasGameMinutes(game)) return null;
    var side = game.home === franchiseId ? game.result.home : game.result.away;
    var out = {};
    side.players.forEach(function (entry, i) { out[entry[0]] = side.seconds[i]; });
    return out;
  }

  // Saved progression, kept only if every part of it can be accounted
  // for: each bank's earnings match the results from `startRound` on, and
  // the ledger replays from the generated attributes to the saved ones
  // with the right price each time, bought by a franchise that could
  // afford it for a player who had just played for it. Otherwise null.
  // `next` is the playthrough being restored, players and schedule in.
  function restoreProgression(saved, next, counts) {
    if (!saved || typeof saved !== "object" || !saved.banks || typeof saved.banks !== "object" || !Array.isArray(saved.upgrades)) return null;
    var last = lastPlayedRound(next.schedule);
    var start = saved.startRound;
    if (!wholeNumber(start) || start < 1 || start > last + 1) return null;
    var legacy = saved.legacyUntil === undefined ? last : saved.legacyUntil;
    if (!wholeNumber(legacy) || legacy > last) return null;
    var gameOf = {}, earnedBy = {}, spent = {};
    PB.FRANCHISES.forEach(function (f) { gameOf[f.id] = []; earnedBy[f.id] = [0]; spent[f.id] = 0; });
    next.schedule.games.forEach(function (g) {
      if (g.status !== PB.GAME_FINAL) return;
      gameOf[g.home][g.round] = g;
      gameOf[g.away][g.round] = g;
    });
    PB.FRANCHISES.forEach(function (f) {
      for (var r = 1; r <= last; r++) earnedBy[f.id][r] = earnedBy[f.id][r - 1] + (r >= start ? xpFor(gameOf[f.id][r], f.id, legacy) : 0);
    });
    var running = {};
    var round = start;
    var upgrades = [];
    var ledgerOk = saved.upgrades.every(function (u) {
      if (!Array.isArray(u) || u.length !== 6) return false;
      var player = PB.getPlayer(u[0]);
      if (!player || !gameOf[u[1]] || !wholeNumber(u[2]) || u[2] >= PB.ATTRIBUTES_PER_POSITION) return false;
      if (!wholeNumber(u[5]) || u[5] < round || u[5] > last) return false;
      round = u[5];
      if (!running[u[0]]) {
        var bought = counts[u[0]] || [0, 0, 0, 0, 0];
        running[u[0]] = player.attributes.map(function (v, i) { return v - bought[i]; });
      }
      if (u[3] !== running[u[0]][u[2]] || u[4] !== PB.upgradeCost(u[3])) return false;
      running[u[0]][u[2]]++;
      spent[u[1]] += u[4];
      if (spent[u[1]] > earnedBy[u[1]][round]) return false;
      var seconds = secondsIn(gameOf[u[1]][round], u[1]);
      if (!seconds || !(seconds[u[0]] > 0)) return false;
      upgrades.push(u.slice());
      return true;
    });
    if (!ledgerOk) return null;
    var banks = {};
    var banksOk = PB.FRANCHISES.every(function (f) {
      var bank = saved.banks[f.id];
      if (!bank || bank.earned !== earnedBy[f.id][last] || bank.spent !== spent[f.id]) return false;
      banks[f.id] = { earned: bank.earned, spent: bank.spent };
      return true;
    });
    return banksOk ? { startRound: start, legacyUntil: legacy, banks: banks, upgrades: upgrades } : null;
  }

  function newPlaythroughId() {
    return "pt-" + Date.now().toString(36) + "-" + Math.floor(Math.random() * 1e9).toString(36);
  }

  // JSON with object keys in a fixed order, for comparing two states.
  function canonical(value) {
    return JSON.stringify(value, function (key, v) {
      if (!v || typeof v !== "object" || Array.isArray(v)) return v;
      var sorted = {};
      Object.keys(v).sort().forEach(function (k) { sorted[k] = v[k]; });
      return sorted;
    });
  }

  // The parts of a playthrough that must come back from a save exactly.
  var SAVED_EXACTLY = ["modeId", "seasonLimit", "divisionId", "franchiseId", "confirmed", "foundingPool",
    "revealedDrawIds", "cutPlayerIds", "rosterConfirmed", "depthChart", "league", "usedNames", "schedule",
    "tradeDecisions", "playthroughId", "rotation", "progression"];
  // A save from before Build 15 has no minute targets: all automatic.
  // One from before Build 16 has no XP: empty banks, and XP begins with
  // the next round played. Games already played are never credited.
  function savedPart(saved, key) {
    if (key === "rotation" && saved[key] === undefined) return blankRotation();
    if (key === "progression" && saved[key] === undefined) {
      return saved.rosterConfirmed ? freshProgression(lastPlayedRound(saved.schedule) + 1) : null;
    }
    if (key === "progression" && saved[key] && saved[key].legacyUntil === undefined) {
      // Saved before the awards were raised: every game so far is legacy.
      var withLegacy = {};
      Object.keys(saved[key]).forEach(function (k) { withLegacy[k] = saved[key][k]; });
      withLegacy.legacyUntil = lastPlayedRound(saved.schedule);
      return withLegacy;
    }
    return saved[key];
  }
  var silent = false;

  var state = blank();
  var listeners = [];

  function emit() {
    if (silent) return;
    listeners.forEach(function (fn) { fn(state); });
  }

  // A different mode or franchise is a different playthrough: the founding
  // roster starts over.
  function resetFounding() {
    state.foundingPool = null;
    state.revealedDrawIds = [];
    state.cutPlayerIds = [];
    state.rosterConfirmed = false;
    state.retainedPlayerIds = [];
    state.depthChart = null;
    state.league = null;
    state.viewFranchiseId = null;
    state.usedNames = [];
    state.schedule = null;
    state.gameId = null;
    state.rotation = blankRotation();
    state.progression = null;
    state.tradeFranchiseId = null;
    state.tradeGive = [];
    state.tradeGet = [];
    state.tradeDecisions = {};
    state.tradeResult = null;
    state.playthroughId = null;
  }

  function clearOffer() {
    state.tradeGive = [];
    state.tradeGet = [];
  }

  // Rosters as saved, for a playthrough whose league is intact: the user's
  // depth chart and every CPU franchise's, trades included. They are kept
  // only if together they place every active player in the league exactly
  // once, each at their own position, in a legal roster shape, and no
  // cut player. A roster saved with three at every position is one such
  // shape, so saves from before V0.12.1 come back unchanged. Otherwise returns null and each team falls back to the roster
  // it was founded with. Uses `next` as the playthrough being restored.
  function restoreRosters(saved, next) {
    var cut = {};
    next.cutPlayerIds.forEach(function (id) { cut[id] = true; });
    PB.FRANCHISES.forEach(function (f) {
      if (next.league[f.id]) next.league[f.id].cutPlayerIds.forEach(function (id) { cut[id] = true; });
    });
    var seen = {};
    function copyChart(chart) {
      if (!PB.isRosterChart(chart)) return null;
      var out = {};
      var ok = PB.POSITIONS.every(function (position) {
        var ids = chart[position.id];
        out[position.id] = ids.slice();
        return ids.every(function (id) {
          var player = PB.getPlayer(id);
          if (!player || player.position !== position.id || cut[id] || seen[id]) return false;
          seen[id] = true;
          return true;
        });
      });
      return ok ? out : null;
    }
    var user = copyChart(saved.depthChart);
    if (!user) return null;
    var cpu = {};
    var ok = PB.FRANCHISES.every(function (f) {
      if (f.id === next.franchiseId) return true;
      var chart = copyChart(saved.league && saved.league[f.id] && saved.league[f.id].depthChart);
      if (!chart) return false;
      // Kept in the saved order. A CPU franchise lines up strongest
      // first when it is generated and when a trade brings a player in;
      // development (Build 16) does not reshuffle it.
      cpu[f.id] = chart;
      return true;
    });
    return ok ? { user: user, cpu: cpu } : null;
  }

  // Carries a saved schedule over untouched if it is whole and obeys every
  // scheduling rule; otherwise returns null. Build 14: results come back
  // exactly as saved. Games are played a round at a time and in order, so
  // the played games must be every game of rounds 1 to some round, each
  // with a whole, self-consistent result, and every later game unplayed.
  // A save from before games could be played has no results at all.
  function restoreSchedule(saved) {
    if (!saved || typeof saved !== "object" || saved.season !== 1) return null;
    var layout = saved.layout;
    var seen = {};
    var layoutOk = Array.isArray(layout) && layout.length === PB.DIVISIONS.length && layout.every(function (ids) {
      return Array.isArray(ids) && ids.length === 5 && ids.every(function (id) {
        var f = PB.getFranchise(id);
        if (!f || seen[id] || f.divisionId !== PB.getFranchise(ids[0]).divisionId) return false;
        seen[id] = true;
        return true;
      });
    });
    if (!layoutOk || PB.checkSchedule(saved).length) return null;
    var lastPlayed = 0;
    saved.games.forEach(function (g) { if (g.status === PB.GAME_FINAL) lastPlayed = Math.max(lastPlayed, g.round); });
    var resultsOk = saved.games.every(function (g) {
      if (g.round <= lastPlayed) return PB.isGameResult(g);
      return g.status === PB.GAME_UNPLAYED && g.homeScore === null && g.awayScore === null && g.result === undefined;
    });
    if (!resultsOk) return null;
    return {
      season: saved.season,
      layout: layout.map(function (ids) { return ids.slice(); }),
      games: saved.games.map(function (g) {
        var game = { id: g.id, season: g.season, round: g.round, home: g.home, away: g.away,
          status: g.status, homeScore: g.homeScore, awayScore: g.awayScore };
        if (g.status === PB.GAME_FINAL) game.result = JSON.parse(JSON.stringify(g.result));
        return game;
      })
    };
  }

  function allDrawsRevealed() {
    return PB.FOUNDING_DRAWS.every(function (d) {
      return state.revealedDrawIds.indexOf(d.id) !== -1;
    });
  }

  function revealedPlayerIds() {
    var ids = [];
    PB.FOUNDING_DRAWS.forEach(function (d) {
      if (state.revealedDrawIds.indexOf(d.id) !== -1) ids = ids.concat(d.playerIds);
    });
    return ids;
  }

  // True if `pool` is a complete, well-formed founding pool. `idAt(i)`
  // (optional) gives the id expected of candidate i; by default the slot's
  // own id, which is the user's team.
  // The attributes a saved player was generated with: what they have now
  // less the points the ledger says were bought.
  function baseAttributes(p, counts) {
    var bought = (counts && counts[p.id]) || [0, 0, 0, 0, 0];
    return p.attributes.map(function (v, i) { return v - bought[i]; });
  }

  // Build 16: a player's attributes may have grown. As generated they
  // must still obey every generation rule; as they stand they must be
  // whole numbers up to the limit, average exactly the stored overall,
  // sit in the stored tier, and not pass the player's potential.
  function isValidPool(pool, idAt, counts) {
    var slots = [];
    PB.FOUNDING_DRAWS.forEach(function (d) { slots = slots.concat(d.slots); });
    return Array.isArray(pool) && pool.length === slots.length && pool.every(function (p, i) {
      if (!p || !Array.isArray(p.attributes) || p.attributes.length !== PB.ATTRIBUTES_PER_POSITION) return false;
      var base = baseAttributes(p, counts);
      var baseRating = PB.overallFromAttributes(base);
      var grown = PB.tierForOverall(p.currentRating);
      var grownOk = p.currentRating === PB.overallFromAttributes(p.attributes) && grown && grown.id === p.currentTier &&
        p.attributes.every(function (v) { return v <= PB.ATTRIBUTE_MAX; }) &&
        PB.attributeSum(p) <= PB.ATTRIBUTES_PER_POSITION * p.potentialRating;
      if (!grownOk) return false;
      var current = PB.tierForRating(baseRating);
      var potential = p && PB.tierForRating(p.potentialRating);
      var isStar = PB.getDrawOfPlayer(slots[i].id).kind === "star";
      // Ordinary players sit at their slot's position; a Star Card's
      // position was rolled, so any real position is valid.
      var positionOk = p && (isStar ? !!PB.getPosition(p.position) : p.position === slots[i].position);
      var starOk = p && (!isStar || p.potentialRating >= PB.STAR_POTENTIAL_MIN);
      return p && p.id === (idAt ? idAt(i) : slots[i].id) && current && potential && positionOk && starOk &&
        p.potentialRating >= PB.minimumPotential(baseRating) &&
        PB.attributesMatchOverall(base, baseRating) &&
        typeof p.seasonsLeft === "number" && Math.floor(p.seasonsLeft) === p.seasonsLeft &&
        p.seasonsLeft >= PB.SEASONS_MIN && p.seasonsLeft <= PB.SEASONS_MAX;
    });
  }

  // Looks a player up in the current playthrough's generated pool.
  PB.getFoundingPlayer = function (id) {
    return (state.foundingPool || []).find(function (p) { return p.id === id; }) || null;
  };

  // Looks any player in the league up by id: the user's candidates first,
  // then every other franchise's. One record per player, never a copy.
  PB.getPlayer = function (id) {
    var found = PB.getFoundingPlayer(id);
    if (found || !state.league) return found;
    for (var franchiseId in state.league) {
      var players = state.league[franchiseId].players;
      for (var i = 0; i < players.length; i++) if (players[i].id === id) return players[i];
    }
    return null;
  };

  // A saved record carried over untouched. Its name is kept as saved; a
  // missing or placeholder name is dealt with afterwards by nameUnnamed().
  function copyRecord(was, drawId) {
    return {
      id: was.id,
      firstName: typeof was.firstName === "string" ? was.firstName : null,
      lastName: typeof was.lastName === "string" ? was.lastName : null,
      name: typeof was.name === "string" ? was.name : null,
      drawId: drawId,
      position: was.position, attributes: was.attributes.slice(),
      currentTier: was.currentTier, currentRating: was.currentRating,
      potentialRating: was.potentialRating, potentialTier: PB.tierForRating(was.potentialRating).id,
      seasonsLeft: was.seasonsLeft
    };
  }

  function slotDrawIds() {
    var ids = [];
    PB.FOUNDING_DRAWS.forEach(function (d) { d.slots.forEach(function () { ids.push(d.id); }); });
    return ids;
  }

  // Carries a saved league over untouched if every franchise in it is
  // complete and well formed; otherwise returns null. Each franchise's cut
  // and depth chart are re-derived from its records, since CPU teams have
  // no manual changes to keep.
  function restoreLeague(saved, userFranchiseId, counts) {
    if (!saved || typeof saved !== "object") return null;
    var league = {};
    var drawIds = slotDrawIds();
    var ok = PB.FRANCHISES.every(function (franchise) {
      if (franchise.id === userFranchiseId) return !saved[franchise.id];
      var entry = saved[franchise.id];
      if (!entry || !isValidPool(entry.players, function (i) { return PB.leaguePlayerId(franchise.id, i); }, counts)) return false;
      var players = entry.players.map(function (was, i) { return copyRecord(was, drawIds[i]); });
      // The cut was made on the players as generated, before any growth.
      var roster = PB.buildCpuRoster(players.map(function (p) {
        return { id: p.id, position: p.position, currentRating: PB.overallFromAttributes(baseAttributes(p, counts)),
          potentialRating: p.potentialRating, seasonsLeft: p.seasonsLeft };
      }));
      league[franchise.id] = { players: players, cutPlayerIds: roster.cutPlayerIds, depthChart: roster.depthChart };
      return true;
    });
    return ok ? league : null;
  }

  // Every player record in a playthrough state: the user's candidates,
  // then each other franchise's.
  function allRecords(s) {
    var records = (s.foundingPool || []).slice();
    if (s.league) {
      PB.FRANCHISES.forEach(function (franchise) {
        if (s.league[franchise.id]) records = records.concat(s.league[franchise.id].players);
      });
    }
    return records;
  }

  // The one-time, non-destructive name migration, run when a playthrough
  // is restored. Records that already have a proper bank name keep it.
  // Records with no name, a placeholder name from an earlier build, or a
  // full name another record already holds, are given a new one. Nothing
  // but the three name fields is touched. Returns the registry list.
  function nameUnnamed(s, savedNames) {
    var registry = PB.createNameRegistry([]);
    var pending = [];
    allRecords(s).forEach(function (record) {
      if (PB.hasBankName(record) && registry.add(record.name)) return;
      pending.push(record);
    });
    // Names this playthrough has used before stay reserved, even if the
    // player who had one is no longer in the saved data.
    (Array.isArray(savedNames) ? savedNames : []).forEach(function (name) {
      if (typeof name === "string" && name) registry.add(name);
    });
    pending.forEach(function (record) {
      var named = PB.generateName(registry);
      record.firstName = named.firstName;
      record.lastName = named.lastName;
      record.name = named.name;
    });
    return registry.list;
  }

  // A stored depth chart as rows for display: one entry per position, each
  // with its players in depth order and the role each one holds.
  function chartRows(depthChart) {
    return PB.POSITIONS.map(function (position) {
      return {
        position: position,
        slots: depthChart[position.id].map(function (id, i) {
          return { role: PB.roleAt(i), player: PB.getPlayer(id) };
        })
      };
    });
  }

  function unique(list) {
    return list.filter(function (x, i) { return list.indexOf(x) === i; });
  }

  // How many revealed players would be kept at each position with the
  // current cut marks: [{ position, kept, needed }], in position order.
  // `needed` is the fewest a position may have.
  function positionCounts() {
    var kept = revealedPlayerIds().filter(function (id) {
      return state.cutPlayerIds.indexOf(id) === -1;
    }).map(PB.getFoundingPlayer);
    return PB.POSITIONS.map(function (position) {
      return {
        position: position,
        kept: kept.filter(function (p) { return p.position === position.id; }).length,
        needed: PB.MIN_PER_POSITION
      };
    });
  }

  function rosterIsBalanced() {
    return positionCounts().every(function (c) { return c.kept >= c.needed; });
  }

  // The starting arrangement: at each position, highest current overall is
  // the starter, then bench, then any reserves. Ties go to the lower player id.
  function defaultDepthChart(playerIds) {
    var chart = {};
    PB.POSITIONS.forEach(function (position) {
      chart[position.id] = playerIds.map(PB.getFoundingPlayer)
        .filter(function (p) { return p.position === position.id; })
        .sort(function (a, b) {
          return b.currentRating - a.currentRating || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
        })
        .map(function (p) { return p.id; });
    });
    return chart;
  }

  // True if `chart` places exactly the given players, each once, each at
  // their own position, in a legal roster shape.
  function isValidDepthChart(chart, playerIds) {
    if (!PB.isRosterChart(chart)) return false;
    var seen = [];
    var ok = PB.POSITIONS.every(function (position) {
      var ids = chart[position.id];
      return ids.every(function (id) {
        var player = PB.getFoundingPlayer(id);
        if (!player || player.position !== position.id) return false;
        if (playerIds.indexOf(id) === -1 || seen.indexOf(id) !== -1) return false;
        seen.push(id);
        return true;
      });
    });
    return ok && seen.length === playerIds.length;
  }

  // A franchise's most recent finished game, or null.
  function latestGame(franchiseId) {
    var round = lastPlayedRound(state.schedule);
    if (!round) return null;
    return state.schedule.games.find(function (g) {
      return g.round === round && (g.home === franchiseId || g.away === franchiseId);
    }) || null;
  }

  function chartOf(franchiseId) {
    return franchiseId === state.franchiseId ? state.depthChart
      : state.league && state.league[franchiseId] && state.league[franchiseId].depthChart;
  }

  // True if the player is on the franchise's roster now and played for
  // it, for more than no time, in its most recent finished game. Their
  // current role does not come into it.
  function isEligible(franchiseId, playerId, seconds) {
    var chart = chartOf(franchiseId);
    if (!chart || PB.chartIds(chart).indexOf(playerId) === -1) return false;
    if (seconds === undefined) seconds = secondsIn(latestGame(franchiseId), franchiseId);
    return !!seconds && seconds[playerId] > 0;
  }

  // The one transaction behind every purchase, the user's and the CPU's.
  // Reads the state as it is now, checks every rule, and only then takes
  // the price and raises the attribute, in one step with nothing in
  // between that can fail. Returns { ok: true, price, value } or
  // { ok: false, code, text }.
  function commitUpgrade(franchiseId, playerId, index, expected, seconds) {
    var bank = state.progression && state.progression.banks[franchiseId];
    var player = PB.getPlayer(playerId);
    if (!bank || !player) return { ok: false, code: "player", text: "No such player" };
    var blocked = PB.checkUpgrade(player, index, bank.earned - bank.spent, isEligible(franchiseId, playerId, seconds));
    if (blocked) return { ok: false, code: blocked.code, text: blocked.text };
    var before = player.attributes[index];
    if (expected !== undefined && expected !== before) return { ok: false, code: "stale", text: "Already changed" };
    var price = PB.upgradeCost(before);
    bank.spent += price;
    state.progression.upgrades.push([playerId, franchiseId, index, before, price, lastPlayedRound(state.schedule)]);
    PB.applyUpgrade(player, index);
    return { ok: true, price: price, value: before + 1 };
  }

  // Identifies an offer so it is not rolled twice. Build 16: an offer is
  // judged on the players' ratings, so once any player in it, or on the
  // CPU roster it is judged against, has developed since, it counts as a
  // new offer. With no development the key is the one earlier builds
  // stored.
  function offerKey(partnerId, partnerChart, give, get) {
    var key = PB.tradeKey(state.franchiseId, partnerId, partnerChart, give, get);
    var involved = {};
    give.concat(PB.chartIds(partnerChart)).forEach(function (id) { involved[id] = true; });
    var grown = 0;
    if (state.progression) state.progression.upgrades.forEach(function (u) { if (involved[u[0]]) grown++; });
    return grown ? key + "|+" + grown : key;
  }

  // A CPU franchise spends its bank after a round. Its choices come from
  // a generator seeded by the playthrough, round and franchise, and the
  // outcome is saved with the round, so it is made once.
  function developCpu(franchiseId, round) {
    var seconds = secondsIn(latestGame(franchiseId), franchiseId);
    if (!seconds) return 0;
    var players = PB.chartIds(chartOf(franchiseId)).filter(function (id) { return seconds[id] > 0; }).map(PB.getPlayer);
    var bank = state.progression.banks[franchiseId];
    return PB.cpuDevelop(players, function () { return bank.earned - bank.spent; }, function (player, index) {
      return commitUpgrade(franchiseId, player.id, index, undefined, seconds).ok;
    }, PB.progressionRng(PB.gameSeed(state.playthroughId, "develop:" + round + ":" + franchiseId)));
  }

  PB.selection = {
    get: function () { return state; },

    subscribe: function (fn) { listeners.push(fn); },

    // Restore a previously snapshotted state, dropping anything invalid.
    restore: function (saved) {
      var next = blank();
      if (saved && typeof saved === "object") {
        var mode = PB.getMode(saved.modeId);
        if (mode) {
          next.modeId = mode.id;
          next.seasonLimit = mode.seasonLimit;
        }
        var division = PB.getDivision(saved.divisionId);
        if (division) next.divisionId = division.id;
        var franchise = PB.getFranchise(saved.franchiseId);
        if (franchise && franchise.divisionId === next.divisionId) {
          next.franchiseId = franchise.id;
        }
        next.confirmed = !!(saved.confirmed && next.modeId && next.franchiseId);
        if (typeof saved.playthroughId === "string" && saved.playthroughId) next.playthroughId = saved.playthroughId;

        var counts = upgradeCounts(saved.progression);
        if (next.modeId && next.franchiseId && isValidPool(saved.foundingPool, null, counts)) {
          // Carry the generated records over untouched: restoring never rerolls.
          var drawIds = slotDrawIds();
          next.foundingPool = saved.foundingPool.map(function (was, i) { return copyRecord(was, drawIds[i]); });
          next.revealedDrawIds = unique(Array.isArray(saved.revealedDrawIds) ? saved.revealedDrawIds : [])
            .filter(function (id) { return !!PB.getDraw(id); });
        }
        state = next;
        if (allDrawsRevealed()) {
          next.cutPlayerIds = unique(Array.isArray(saved.cutPlayerIds) ? saved.cutPlayerIds : [])
            .filter(function (id) { return !!PB.getFoundingPlayer(id); })
            .slice(0, PB.FOUNDING_CUTS);
        }
        if (saved.rosterConfirmed && next.confirmed && next.cutPlayerIds.length === PB.FOUNDING_CUTS && rosterIsBalanced()) {
          next.rosterConfirmed = true;
          next.retainedPlayerIds = revealedPlayerIds().filter(function (id) {
            return next.cutPlayerIds.indexOf(id) === -1;
          });
          // The league is restored as it was. Only a missing or damaged
          // one is generated again.
          next.league = restoreLeague(saved.league, next.franchiseId, counts);
          var leagueWasLost = !next.league;
          // Build 11: rosters are restored as saved, trades and all, when
          // they still add up across the whole league.
          var rosters = leagueWasLost ? null : restoreRosters(saved, next);
          if (rosters) {
            next.depthChart = rosters.user;
            next.retainedPlayerIds = PB.chartIds(rosters.user);
            for (var cpuId in rosters.cpu) next.league[cpuId].depthChart = rosters.cpu[cpuId];
            if (saved.tradeDecisions && typeof saved.tradeDecisions === "object") {
              Object.keys(saved.tradeDecisions).forEach(function (key) {
                var d = saved.tradeDecisions[key];
                if (d && typeof d.accepted === "boolean" && typeof d.factor === "number") {
                  next.tradeDecisions[key] = { accepted: d.accepted, factor: d.factor };
                }
              });
            }
            if (next.league[saved.tradeFranchiseId]) {
              next.tradeFranchiseId = saved.tradeFranchiseId;
              var theirs = PB.chartIds(next.league[saved.tradeFranchiseId].depthChart);
              next.tradeGive = unique(Array.isArray(saved.tradeGive) ? saved.tradeGive : [])
                .filter(function (id) { return next.retainedPlayerIds.indexOf(id) !== -1; });
              next.tradeGet = unique(Array.isArray(saved.tradeGet) ? saved.tradeGet : [])
                .filter(function (id) { return theirs.indexOf(id) !== -1; });
            }
          } else if (isValidDepthChart(saved.depthChart, next.retainedPlayerIds)) {
            // Keep the saved roles if they are still a legal arrangement.
            next.depthChart = {};
            PB.POSITIONS.forEach(function (position) {
              next.depthChart[position.id] = saved.depthChart[position.id].slice();
            });
          } else {
            next.depthChart = defaultDepthChart(next.retainedPlayerIds);
          }
          // Build 10: the schedule is restored as it was. A playthrough
          // saved before schedules existed, or with a damaged one, gets
          // its schedule made once here.
          next.schedule = restoreSchedule(saved.schedule) || PB.generateSchedule(1);
          next.rotation = restoreRotation(saved.rotation);
          // Build 16: XP and the upgrade ledger come back only if they
          // add up. A save from before Build 16 starts with empty banks.
          next.progression = (leagueWasLost ? null : restoreProgression(saved.progression, next, counts)) ||
            freshProgression(lastPlayedRound(next.schedule) + 1);
          var viewing = saved.viewFranchiseId !== next.franchiseId && PB.getFranchise(saved.viewFranchiseId);
          if ((saved.screen === "franchise" || saved.screen === "schedule") && viewing) {
            next.viewFranchiseId = saved.viewFranchiseId;
            next.screen = saved.screen;
          } else {
            next.screen = ["league", "schedule", "trade"].indexOf(saved.screen) !== -1 ? saved.screen : "team";
          }
        }

        // V0.9.1: give a name to any restored player that lacks a proper
        // one. Their ratings, positions and roles are left exactly as saved.
        next.usedNames = nameUnnamed(next, saved.usedNames);
        if (leagueWasLost) {
          next.league = PB.generateLeague(next.franchiseId, undefined, PB.createNameRegistry(next.usedNames));
        }
        if (next.rosterConfirmed) { /* screen already chosen above */ }
        else if (next.confirmed && next.foundingPool && saved.screen === "cuts" && allDrawsRevealed()) next.screen = "cuts";
        else if (next.confirmed && next.foundingPool && (saved.screen === "draw" || saved.screen === "cuts")) next.screen = "draw";
        else if (next.confirmed) next.screen = "summary";
        else if (next.modeId && next.divisionId && saved.screen === "teams") next.screen = "teams";
        else if (next.modeId && saved.screen !== "home") next.screen = "divisions";
      }
      if (next.foundingPool && !next.playthroughId) next.playthroughId = newPlaythroughId();
      if (!next.foundingPool) next.playthroughId = null;
      state = next;
      emit();
    },

    // Build 12: loads a saved game. Unlike restore(), which repairs what
    // it can, this accepts the save only if every player, roster, trade
    // record and scheduled game comes back exactly as saved. Nothing is
    // generated to fill a gap. On any difference the game in progress is
    // left as it was and false is returned.
    load: function (saved) {
      var before = state;
      var ok = false;
      silent = true;
      try {
        PB.selection.restore(saved);
        ok = !!state.foundingPool && SAVED_EXACTLY.every(function (key) {
          return canonical(state[key]) === canonical(savedPart(saved, key));
        });
      } catch (e) {
        ok = false;
      }
      silent = false;
      if (!ok) {
        state = before;
        return false;
      }
      emit();
      return true;
    },

    // True if `other` (a saved state) holds the same progress as the game
    // in play. Which screen is open, and a trade offer not yet submitted,
    // do not count as progress.
    sameProgressAs: function (other) {
      return !!other && SAVED_EXACTLY.every(function (key) {
        return canonical(state[key]) === canonical(savedPart(other, key));
      });
    },

    // A franchise's Team OVR from its current depth chart, the user's
    // included; null until that franchise has a confirmed roster.
    getTeamOverall: function (franchiseId) {
      var chart = franchiseId === state.franchiseId ? state.depthChart
        : state.league && state.league[franchiseId] && state.league[franchiseId].depthChart;
      return PB.teamOverall(chart, PB.getPlayer);
    },

    /* ----- Build 1: selection ----- */

    selectMode: function (modeId) {
      var mode = PB.getMode(modeId);
      if (!mode || state.rosterConfirmed) return;
      if (state.modeId !== mode.id) resetFounding();
      state.modeId = mode.id;
      state.seasonLimit = mode.seasonLimit;
      state.confirmed = false;
      state.screen = "divisions";
      emit();
    },

    // Opening a division clears a franchise that doesn't belong to it.
    selectDivision: function (divisionId) {
      var division = PB.getDivision(divisionId);
      if (!division || !state.modeId || state.rosterConfirmed) return;
      if (state.divisionId !== division.id) {
        state.franchiseId = null;
        resetFounding();
      }
      state.divisionId = division.id;
      state.confirmed = false;
      state.screen = "teams";
      emit();
    },

    selectFranchise: function (franchiseId) {
      var franchise = PB.getFranchise(franchiseId);
      if (!franchise || franchise.divisionId !== state.divisionId || state.rosterConfirmed) return;
      if (state.franchiseId !== franchise.id) resetFounding();
      state.franchiseId = franchise.id;
      state.confirmed = false;
      emit();
    },

    canConfirm: function () {
      var franchise = PB.getFranchise(state.franchiseId);
      return !!(state.modeId && franchise && franchise.divisionId === state.divisionId);
    },

    confirm: function () {
      if (!PB.selection.canConfirm()) return;
      state.confirmed = true;
      state.screen = "summary";
      emit();
    },

    /* ----- Build 2: founding roster ----- */

    // Continue from the confirmed franchise into the card draw. The first
    // time in a playthrough this allocates the founding pool, before any
    // card is opened. Coming back later reuses the same pool.
    startFounding: function () {
      if (!state.confirmed) return;
      if (!state.foundingPool) {
        state.usedNames = [];
        state.playthroughId = newPlaythroughId();
        state.foundingPool = PB.generateFoundingPool(undefined, undefined, PB.createNameRegistry(state.usedNames));
      }
      state.screen = "draw";
      emit();
    },

    isRevealed: function (drawId) {
      return state.revealedDrawIds.indexOf(drawId) !== -1;
    },

    // Opens a draw once. Returns true only the first time; opening it again
    // changes nothing and can never add cards.
    revealDraw: function (drawId) {
      if (state.screen !== "draw" || !state.confirmed || !state.foundingPool || state.rosterConfirmed) return false;
      if (!PB.getDraw(drawId) || PB.selection.isRevealed(drawId)) return false;
      state.revealedDrawIds.push(drawId);
      emit();
      return true;
    },

    allDrawsRevealed: allDrawsRevealed,

    // Players from opened draws, in draw order. No duplicates by construction.
    getRevealedPlayers: function () {
      return revealedPlayerIds().map(PB.getFoundingPlayer);
    },

    goToCuts: function () {
      if (!state.confirmed || !allDrawsRevealed() || state.rosterConfirmed) return;
      state.screen = "cuts";
      emit();
    },

    isCut: function (playerId) {
      return state.cutPlayerIds.indexOf(playerId) !== -1;
    },

    // Mark or unmark a player to cut. Returns false if a third cut was
    // attempted (the player must undo one first).
    toggleCut: function (playerId) {
      if (state.screen !== "cuts" || state.rosterConfirmed) return false;
      if (revealedPlayerIds().indexOf(playerId) === -1) return false;
      var at = state.cutPlayerIds.indexOf(playerId);
      if (at !== -1) {
        state.cutPlayerIds.splice(at, 1);
      } else {
        if (state.cutPlayerIds.length >= PB.FOUNDING_CUTS) return false;
        state.cutPlayerIds.push(playerId);
      }
      emit();
      return true;
    },

    // Players kept at each position with the current cut marks.
    getPositionCounts: positionCounts,

    // Exactly two cuts, leaving 15 players with at least two at every
    // position.
    canConfirmRoster: function () {
      return state.confirmed && allDrawsRevealed() &&
        unique(state.cutPlayerIds).length === PB.FOUNDING_CUTS && rosterIsBalanced();
    },

    confirmRoster: function () {
      if (!PB.selection.canConfirmRoster()) return;
      state.retainedPlayerIds = revealedPlayerIds().filter(function (id) {
        return state.cutPlayerIds.indexOf(id) === -1;
      });
      state.depthChart = defaultDepthChart(state.retainedPlayerIds);
      // Build 9: the rest of the league is generated here, once. It never
      // reads or changes the user's players.
      state.league = PB.generateLeague(state.franchiseId, undefined, PB.createNameRegistry(state.usedNames));
      // Build 10: with all 30 rosters in place, the season's schedule is
      // made here, once. It is never remade by navigation or rendering.
      state.schedule = PB.generateSchedule(1);
      state.progression = freshProgression(1);
      state.rosterConfirmed = true;
      state.screen = "team";
      emit();
    },

    /* ----- Build 8: depth chart ----- */

    // The depth chart for display: one entry per position, in order, each
    // with its players in depth order and their roles.
    getDepthChart: function () {
      return state.depthChart ? chartRows(state.depthChart) : [];
    },

    // The role a player currently holds, or null.
    getRole: function (playerId) {
      var player = PB.getPlayer(playerId);
      if (!state.depthChart || !player) return null;
      var at = state.depthChart[player.position].indexOf(playerId);
      return at === -1 ? null : PB.roleAt(at);
    },

    // Two players at the same position exchange roles: starter and bench,
    // or a reserve with the starter or bench player. Nothing else moves
    // and no player record is touched. Returns false, changing nothing, if
    // the players are the same, are not both on the roster, play different
    // positions, or are both reserves.
    swapRoles: function (playerIdA, playerIdB) {
      if (!state.rosterConfirmed || !state.depthChart || playerIdA === playerIdB) return false;
      var a = PB.getPlayer(playerIdA);
      var b = PB.getPlayer(playerIdB);
      if (!a || !b || a.position !== b.position) return false;
      var ids = state.depthChart[a.position];
      var ia = ids.indexOf(playerIdA);
      var ib = ids.indexOf(playerIdB);
      if (ia === -1 || ib === -1) return false;
      if (ia >= PB.MIN_PER_POSITION && ib >= PB.MIN_PER_POSITION) return false;
      ids[ia] = playerIdB;
      ids[ib] = playerIdA;
      emit();
      return true;
    },

    // The user's 15 active players, with their ratings, for later builds.
    getRetainedPlayers: function () {
      return state.retainedPlayerIds.map(PB.getPlayer);
    },

    /* ----- Build 9: league ----- */

    openLeague: function () {
      if (!state.rosterConfirmed || !state.league) return;
      state.tradeResult = null;
      state.viewFranchiseId = null;
      state.screen = "league";
      emit();
    },

    // Opens a franchise's roster. The user's own franchise opens My Team,
    // the one place their roster is shown and edited.
    viewFranchise: function (franchiseId) {
      if (!state.rosterConfirmed || !state.league) return;
      if (franchiseId === state.franchiseId) {
        state.viewFranchiseId = null;
        state.screen = "team";
      } else if (state.league[franchiseId]) {
        state.viewFranchiseId = franchiseId;
        state.screen = "franchise";
      } else {
        return;
      }
      emit();
    },

    openTeam: function () {
      if (!state.rosterConfirmed) return;
      state.tradeResult = null;
      state.viewFranchiseId = null;
      state.screen = "team";
      emit();
    },

    // Any franchise's depth chart as rows for display, the user's included.
    getFranchiseChart: function (franchiseId) {
      if (franchiseId === state.franchiseId) return PB.selection.getDepthChart();
      var entry = state.league && state.league[franchiseId];
      return entry ? chartRows(entry.depthChart) : [];
    },

    // Any franchise's roster as the three groups it is shown in:
    //   { starters: [5], bench: [5], reserves: [5], counts: [{ position, count }] }
    // Starters and bench are in position order, one per position. Reserves
    // are in position order too, with however many each position has.
    getLineup: function (franchiseId) {
      var rows = PB.selection.getFranchiseChart(franchiseId);
      var lineup = { starters: [], bench: [], reserves: [], counts: [] };
      rows.forEach(function (row) {
        lineup.counts.push({ position: row.position, count: row.slots.length });
        row.slots.forEach(function (entry, i) {
          (i === 0 ? lineup.starters : i === 1 ? lineup.bench : lineup.reserves).push(entry.player);
        });
      });
      return lineup;
    },

    // The 15 active players of any franchise, in depth-chart order.
    getActivePlayers: function (franchiseId) {
      var players = [];
      PB.selection.getFranchiseChart(franchiseId).forEach(function (row) {
        row.slots.forEach(function (entry) { players.push(entry.player); });
      });
      return players;
    },

    /* ----- Build 10: schedule ----- */

    // Opens the schedule of the franchise being looked at: the user's own
    // from My Team, an opposing one from its roster screen.
    openSchedule: function () {
      if (!state.rosterConfirmed || !state.schedule) return;
      state.tradeResult = null;
      if (state.screen !== "franchise") state.viewFranchiseId = null;
      state.screen = "schedule";
      emit();
    },

    // The franchise whose schedule or roster is on screen.
    getViewedFranchiseId: function () {
      return state.viewFranchiseId || state.franchiseId;
    },

    getSeason: function () {
      return state.schedule ? state.schedule.season : null;
    },

    // A franchise's 82 games, in order, read from the shared schedule.
    getGames: function (franchiseId) {
      return state.schedule ? PB.gamesFor(state.schedule, franchiseId) : [];
    },

    /* ----- Build 14: playing games ----- */

    // The next round to be played (1 to 82), or null once the regular
    // season is complete.
    getNextRound: function () {
      if (!state.schedule) return null;
      var games = state.schedule.games;
      for (var i = 0; i < games.length; i++) if (games[i].status !== PB.GAME_FINAL) return games[i].round;
      return null;
    },

    // A franchise's next unplayed game, or null.
    getNextGame: function (franchiseId) {
      var round = PB.selection.getNextRound();
      if (round === null) return null;
      return state.schedule.games.find(function (g) {
        return g.round === round && (g.home === franchiseId || g.away === franchiseId);
      }) || null;
    },

    getGame: function (gameId) {
      return state.schedule ? state.schedule.games.find(function (g) { return g.id === gameId; }) || null : null;
    },

    // A franchise's wins and losses so far.
    getRecord: function (franchiseId) {
      var record = { wins: 0, losses: 0 };
      PB.selection.getGames(franchiseId).forEach(function (g) {
        if (g.status !== PB.GAME_FINAL) return;
        var won = (g.home === franchiseId) === (g.homeScore > g.awayScore);
        if (won) record.wins++; else record.losses++;
      });
      return record;
    },

    /* ----- Build 15: rotation and minutes ----- */

    // A franchise's ten-player rotation for display, one entry per
    // position: { position, starter, bench, starterMinutes, benchMinutes,
    // autoMinutes, isAuto }. The user's targets are their own where set;
    // every other franchise's are always automatic.
    getRotation: function (franchiseId) {
      var mine = franchiseId === state.franchiseId;
      return PB.selection.getFranchiseChart(franchiseId).map(function (row) {
        var starter = row.slots[0].player, bench = row.slots[1].player;
        var auto = PB.autoStarterMinutes(starter.currentRating, bench.currentRating);
        var set = mine ? PB.validStarterMinutes(state.rotation[row.position.id]) : null;
        var minutes = set === null ? auto : set;
        return { position: row.position, starter: starter, bench: bench, starterMinutes: minutes,
          benchMinutes: PB.SIM.QUARTER_MINUTES * PB.SIM.QUARTERS - minutes, autoMinutes: auto, isAuto: set === null };
      });
    },

    // Sets the user's starter target at one position; the bench player
    // gets the rest. Held to the allowed range. Returns the target set,
    // or null if nothing changed.
    setStarterMinutes: function (positionId, minutes) {
      if (!state.rosterConfirmed || !PB.getPosition(positionId) || typeof minutes !== "number" || isNaN(minutes)) return null;
      var target = Math.max(PB.SIM.MINUTES_MIN, Math.min(PB.SIM.MINUTES_MAX, Math.round(minutes)));
      if (state.rotation[positionId] === target) return null;
      state.rotation[positionId] = target;
      emit();
      return target;
    },

    // Back to automatic minutes at every position.
    resetRotation: function () {
      if (!state.rosterConfirmed) return;
      state.rotation = blankRotation();
      emit();
    },

    // True if any position has a target the user set.
    hasManualMinutes: function () {
      return PB.POSITIONS.some(function (position) { return state.rotation[position.id] !== null; });
    },

    // Plays the next round: the user's game and the other 14, each once,
    // with every team's ten-player rotation and minute targets as they
    // are right now: the user's own targets, automatic ones for every
    // other franchise. Results go
    // on the shared fixtures. `onLogs(round, { gameId: log })` (optional)
    // receives the event logs before any screen is redrawn. Opens the
    // user's game. Returns { round, gameId } or null if nothing was played.
    playNextRound: function (onLogs) {
      var round = PB.selection.getNextRound();
      if (!state.rosterConfirmed || round === null) return null;
      function rosterOf(franchiseId) {
        var mine = franchiseId === state.franchiseId;
        return PB.simRoster(mine ? state.depthChart : state.league[franchiseId].depthChart, PB.getPlayer, mine ? state.rotation : null);
      }
      var games = state.schedule.games.filter(function (g) { return g.round === round; });
      // Work everything out first, so a round is stored whole or not at all.
      var played = games.map(function (g) {
        var setup = { seed: PB.gameSeed(state.playthroughId, g.id), home: rosterOf(g.home), away: rosterOf(g.away) };
        return { game: g, setup: setup, out: PB.simulateGame(setup) };
      });
      var logs = {};
      played.forEach(function (p) {
        p.game.status = PB.GAME_FINAL;
        p.game.homeScore = p.out.homeScore;
        p.game.awayScore = p.out.awayScore;
        p.game.result = { periods: p.out.periods, pace: p.out.pace, seed: p.setup.seed, version: p.out.version,
          home: { players: p.setup.home.players, minutes: p.setup.home.minutes, seconds: p.out.seconds.home },
          away: { players: p.setup.away.players, minutes: p.setup.away.minutes, seconds: p.out.seconds.away } };
        logs[p.game.id] = p.out.log;
      });
      // Build 16: each game's XP is credited in this same step, once, and
      // then every CPU franchise spends what it has on the players who
      // just played for it. The user's bank is left for the user.
      if (round >= state.progression.startRound) {
        games.forEach(function (g) {
          state.progression.banks[g.home].earned += xpFor(g, g.home, state.progression.legacyUntil);
          state.progression.banks[g.away].earned += xpFor(g, g.away, state.progression.legacyUntil);
        });
      }
      PB.FRANCHISES.forEach(function (f) {
        if (f.id !== state.franchiseId) developCpu(f.id, round);
      });
      if (onLogs) onLogs(round, logs);
      var mine = games.find(function (g) { return g.home === state.franchiseId || g.away === state.franchiseId; });
      state.tradeResult = null;
      state.viewFranchiseId = null;
      state.gameId = mine.id;
      state.screen = "game";
      emit();
      return { round: round, gameId: mine.id };
    },

    /* ----- Build 16: team XP and player development ----- */

    // A franchise's XP: { earned, spent, balance }.
    getBank: function (franchiseId) {
      var bank = state.progression && state.progression.banks[franchiseId];
      return bank ? { earned: bank.earned, spent: bank.spent, balance: bank.earned - bank.spent } : { earned: 0, spent: 0, balance: 0 };
    },

    // The XP a finished game paid a franchise; 0 for a game played before
    // XP began in this save.
    getGameXp: function (game, franchiseId) {
      if (!game || game.status !== PB.GAME_FINAL || !state.progression || game.round < state.progression.startRound) return 0;
      return game.home === franchiseId || game.away === franchiseId ? xpFor(game, franchiseId, state.progression && state.progression.legacyUntil) : 0;
    },

    // Everything the Development list shows for a franchise:
    //   { bank, startRound, game, xp, known,
    //     eligible: [{ player, role, seconds, left }],
    //     others:   [{ player, role, reason }] }
    // `game` is its latest finished game (or null), `xp` what that game
    // paid, `known` whether that game recorded who played. `left` is how
    // many more points the player can gain before reaching potential.
    getDevelopment: function (franchiseId) {
      var game = latestGame(franchiseId);
      var seconds = secondsIn(game, franchiseId);
      var elsewhere = {};
      if (game && !PB.hasGameMinutes(game)) seconds = null;
      if (game) {
        state.schedule.games.forEach(function (g) {
          if (g.round !== game.round || g === game || !PB.hasGameMinutes(g)) return;
          [g.result.home, g.result.away].forEach(function (side) {
            side.players.forEach(function (entry) { elsewhere[entry[0]] = true; });
          });
        });
      }
      var out = { bank: PB.selection.getBank(franchiseId), startRound: state.progression ? state.progression.startRound : 1,
        game: game, xp: PB.selection.getGameXp(game, franchiseId), known: !!seconds, eligible: [], others: [] };
      PB.selection.getFranchiseChart(franchiseId).forEach(function (row) {
        row.slots.forEach(function (entry) {
          var p = entry.player;
          if (seconds && seconds[p.id] > 0) {
            out.eligible.push({ player: p, role: entry.role, seconds: seconds[p.id], left: PB.upgradesLeft(p) });
          } else {
            out.others.push({ player: p, role: entry.role,
              reason: !game ? "No game played yet" : !seconds ? "Minutes were not recorded for the last game"
                : elsewhere[p.id] ? "Joined after the last game" : "Did not play in the last game" });
          }
        });
      });
      return out;
    },

    // A player's five attributes as upgrade choices for the franchise
    // they are on: [{ index, name, value, price, blocked }]. `price` is
    // null at the highest value; `blocked` is null when the purchase can
    // be made now, otherwise { code, text }.
    getUpgradeOptions: function (franchiseId, playerId) {
      var player = PB.getPlayer(playerId);
      if (!player) return [];
      var eligible = isEligible(franchiseId, playerId);
      var balance = PB.selection.getBank(franchiseId).balance;
      return PB.getPosition(player.position).attributes.map(function (name, index) {
        return { index: index, name: name, value: player.attributes[index], price: PB.upgradeCost(player.attributes[index]),
          blocked: PB.checkUpgrade(player, index, balance, eligible) };
      });
    },

    // The user buys +1 on one attribute of one of their players.
    // `expected` (optional) is the value the button showed; if the
    // attribute has moved on since, nothing is bought. Returns
    // { ok: true, price, value } or { ok: false, code, text }.
    upgradeAttribute: function (playerId, index, expected) {
      if (!state.rosterConfirmed) return { ok: false, code: "player", text: "No roster yet" };
      var done = commitUpgrade(state.franchiseId, playerId, index, expected);
      if (done.ok) emit();
      return done;
    },

    // Opens a finished game from a schedule.
    openGame: function (gameId) {
      var game = PB.selection.getGame(gameId);
      if (!game || game.status !== PB.GAME_FINAL) return;
      state.gameId = game.id;
      state.screen = "game";
      emit();
    },

    /* ----- Build 11: Trade Block ----- */

    // Opens the Trade Block: on the list of franchises, or straight onto
    // one franchise if given.
    openTrade: function (franchiseId) {
      if (!state.rosterConfirmed || !state.league) return;
      var partner = state.league[franchiseId] ? franchiseId : null;
      if (partner !== state.tradeFranchiseId) clearOffer();
      state.tradeFranchiseId = partner;
      state.tradeResult = null;
      state.viewFranchiseId = null;
      state.screen = "trade";
      emit();
    },

    // Adds a player to the offer or takes them out. Which side they go on
    // follows from whose roster they are on.
    toggleTradePlayer: function (playerId) {
      var partner = state.league && state.league[state.tradeFranchiseId];
      if (state.screen !== "trade" || !partner) return false;
      var side = state.retainedPlayerIds.indexOf(playerId) !== -1 ? state.tradeGive
        : PB.chartIds(partner.depthChart).indexOf(playerId) !== -1 ? state.tradeGet : null;
      if (!side) return false;
      var at = side.indexOf(playerId);
      if (at === -1) side.push(playerId); else side.splice(at, 1);
      state.tradeResult = null;
      emit();
      return true;
    },

    clearTradeOffer: function () {
      clearOffer();
      state.tradeResult = null;
      emit();
    },

    dismissTradeResult: function () {
      state.tradeResult = null;
      emit();
    },

    // The current offer as the user should see it, without rolling anything:
    //   { check, outlook, previous }
    // check: PB.checkTrade's verdict. outlook: the CPU's likely answer, for
    // a legal offer. previous: its recorded answer if this exact offer has
    // been submitted before. Returns null with no franchise chosen.
    getTradePreview: function () {
      var partner = state.league && state.league[state.tradeFranchiseId];
      if (!partner || !state.depthChart) return null;
      var check = PB.checkTrade(state.depthChart, partner.depthChart, state.tradeGive, state.tradeGet, PB.getPlayer,
        "The " + PB.getFranchise(state.tradeFranchiseId).name);
      if (!check.valid) return { check: check, outlook: null, previous: null };
      var key = offerKey(state.tradeFranchiseId, partner.depthChart, state.tradeGive, state.tradeGet);
      return {
        check: check,
        outlook: PB.evaluateTrade(partner.depthChart, state.tradeGive, state.tradeGet, PB.getPlayer).outlook,
        previous: state.tradeDecisions[key] || null
      };
    },

    // Submits the current offer. The CPU's answer is rolled once, here, and
    // recorded before anything else happens; the same unchanged offer gets
    // the same answer again. A rejected offer changes nothing. An accepted
    // one swaps the players between the two depth charts in one step and
    // returns to My Team. Returns true, false, or null if the offer is not
    // legal against the rosters as they stand now.
    submitTrade: function (rng) {
      var partnerId = state.tradeFranchiseId;
      var partner = state.league && state.league[partnerId];
      if (state.screen !== "trade" || !partner) return null;
      var give = state.tradeGive.slice();
      var get = state.tradeGet.slice();
      if (!PB.checkTrade(state.depthChart, partner.depthChart, give, get, PB.getPlayer).valid) return null;

      var key = offerKey(partnerId, partner.depthChart, give, get);
      var decision = state.tradeDecisions[key];
      if (!decision) {
        var value = PB.evaluateTrade(partner.depthChart, give, get, PB.getPlayer);
        decision = PB.decideTrade(value.incoming, value.outgoing, rng);
        state.tradeDecisions[key] = decision;
      }

      if (decision.accepted) {
        // Both new charts are worked out before either is stored.
        var userChart = PB.userChartAfterTrade(state.depthChart, give, get, PB.getPlayer);
        var cpuChart = PB.cpuChartAfterTrade(partner.depthChart, give, get, PB.getPlayer);
        state.depthChart = userChart;
        partner.depthChart = cpuChart;
        state.retainedPlayerIds = PB.chartIds(userChart);
        clearOffer();
        state.screen = "team";
      }
      state.tradeResult = { franchiseId: partnerId, accepted: decision.accepted, give: give, get: get };
      emit();
      return decision.accepted;
    },

    // Wipes everything and returns to the home screen.
    newPlaythrough: function () {
      state = blank();
      emit();
    },

    /* ----- Navigation ----- */

    // Back navigation. Choices are kept so the player can adjust them.
    // A confirmed roster is final: there is no way back from it.
    back: function () {
      if (state.screen === "trade") {
        state.tradeResult = null;
        if (state.tradeFranchiseId) {
          state.tradeFranchiseId = null;
          clearOffer();
        } else {
          state.screen = "team";
        }
      } else if (state.screen === "game") {
        state.gameId = null;
        state.screen = "schedule";
      } else if (state.screen === "schedule") {
        state.screen = state.viewFranchiseId ? "franchise" : "team";
      } else if (state.screen === "franchise") {
        state.viewFranchiseId = null;
        state.screen = "league";
      } else if (state.screen === "league") {
        state.screen = "team";
      } else if (state.screen === "cuts") {
        state.screen = "draw";
      } else if (state.screen === "draw") {
        state.screen = "summary";
      } else if (state.screen === "summary") {
        state.confirmed = false;
        state.screen = "teams";
      } else if (state.screen === "teams") {
        state.screen = "divisions";
      } else if (state.screen === "divisions") {
        state.screen = "home";
      }
      emit();
    }
  };
})();
