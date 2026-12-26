/*
 * Planet Basketball — regular-season schedule (Build 10).
 *
 * Builds ONE league-wide schedule for a season: 1,230 games in 82 rounds
 * of 15, every franchise playing exactly once per round. A team's schedule
 * is that same list filtered by franchise; there are no per-team copies.
 *
 * Approved format, per team:
 *   4 division opponents x 4 games                      = 16
 *   25 non-division opponents x 2 games                 = 50
 *   8 of those non-division opponents x 2 more games    = 16
 *                                                         82, 41 home, 41 away
 *
 * Construction (the document's recommended method):
 *   1. A 30-team round robin: 29 rounds, every pair meets once.
 *   2. Twelve more rounds. The six divisions are paired off two ways for
 *      the season, a primary and a secondary pairing with no pair in common.
 *        - Primary: the ten teams of each paired pair of divisions play a
 *          round robin (9 rounds). That is one more game against each of
 *          the 4 division rivals and 5 teams of the paired division.
 *        - Secondary: three rounds in which team i of one division plays
 *          team (i + offset) of the other, for three different offsets.
 *          That is one more game against 3 more non-division teams.
 *   3. Those 41 rounds get home teams, then are played again with home
 *      and away swapped, giving 82 rounds.
 * Which divisions are paired, and the offsets, depend on the season
 * number, so the eight extra opponents rotate from season to season.
 *
 * Rounds are league round numbers, not dates. Every game is created
 * unplayed, with empty result fields. Nothing here plays a game, keeps a
 * record or advances a season.
 *
 * Pure logic, no UI and no state. Every function takes an optional `rng`.
 * See tests/schedule.test.js.
 */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});

  PB.GAMES_PER_SEASON = 82;
  PB.GAME_UNPLAYED = "unplayed";

  // Circle-method round robin for an even number of items: n - 1 rounds,
  // each pairing everyone once, every pair meeting exactly once overall.
  PB.roundRobin = function (items) {
    var n = items.length;
    if (n % 2 !== 0) throw new Error("Round robin needs an even number of entries");
    var ring = items.slice();
    var rounds = [];
    for (var r = 0; r < n - 1; r++) {
      var pairs = [];
      for (var i = 0; i < n / 2; i++) pairs.push([ring[i], ring[n - 1 - i]]);
      rounds.push(pairs);
      ring.splice(1, 0, ring.pop());  // keep the first entry fixed, rotate the rest
    }
    return rounds;
  };

  function shuffled(list, rng) {
    var out = list.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.min(i, Math.floor(rng() * (i + 1)));
      var t = out[i]; out[i] = out[j]; out[j] = t;
    }
    return out;
  }

  // The order the construction works in: the six divisions, each with its
  // five franchise ids. Shuffled once per playthrough so different
  // playthroughs get different calendars. Later seasons should reuse the
  // same layout so that the season number alone rotates the extra games.
  PB.scheduleLayout = function (rng) {
    rng = rng || Math.random;
    return shuffled(PB.DIVISIONS, rng).map(function (division) {
      return shuffled(PB.getFranchisesIn(division.id).map(function (f) { return f.id; }), rng);
    });
  };

  // The 41 distinct rounds of pairings for a season, before home teams.
  // Each round is 15 pairs [franchiseId, franchiseId].
  PB.seasonPairings = function (layout, seasonNumber) {
    var s = seasonNumber;
    var all = [].concat.apply([], layout);
    var rounds = PB.roundRobin(all);  // 29 rounds: everyone once

    var divisionIndexes = layout.map(function (d, i) { return i; });
    var pairingSets = PB.roundRobin(divisionIndexes);  // 5 ways to pair the 6 divisions
    var primary = pairingSets[(s - 1) % 5];
    var secondary = pairingSets[s % 5];

    // Primary: three ten-team round robins side by side, 9 rounds.
    var minis = primary.map(function (pair) {
      return PB.roundRobin(layout[pair[0]].concat(layout[pair[1]]));
    });
    for (var r = 0; r < 9; r++) {
      rounds.push([].concat(minis[0][r], minis[1][r], minis[2][r]));
    }

    // Secondary: three cross-division matchings, 3 rounds.
    for (var k = 0; k < 3; k++) {
      var offset = (s - 1 + k) % 5;
      var round = [];
      secondary.forEach(function (pair) {
        for (var i = 0; i < 5; i++) round.push([layout[pair[0]][i], layout[pair[1]][(i + offset) % 5]]);
      });
      rounds.push(round);
    }
    return rounds;
  };

  function gameId(seasonNumber, number) {
    var digits = String(number);
    while (digits.length < 4) digits = "0" + digits;
    return "s" + seasonNumber + "-g" + digits;
  }

  // Generates the whole league's schedule for one season.
  // Returns { season, layout, games }, games in round order:
  //   { id, season, round (1-82), home, away, status, homeScore, awayScore }
  // `layout` (optional) is a PB.scheduleLayout to reuse; without one a new
  // one is drawn.
  PB.generateSchedule = function (seasonNumber, rng, layout) {
    rng = rng || Math.random;
    if (typeof seasonNumber !== "number" || seasonNumber < 1 || Math.floor(seasonNumber) !== seasonNumber) {
      throw new Error("Invalid season number: " + seasonNumber);
    }
    layout = layout || PB.scheduleLayout(rng);

    // First half: the 41 rounds in a shuffled order, with home teams. A
    // pair meeting for the second time in this half swaps home and away;
    // otherwise the team with fewer home games so far hosts.
    var homeCount = {};
    var lastHost = {};
    var firstHalf = shuffled(PB.seasonPairings(layout, seasonNumber), rng).map(function (pairs) {
      return pairs.map(function (pair) {
        var a = pair[0], b = pair[1];
        var key = a < b ? a + "|" + b : b + "|" + a;
        var home;
        if (lastHost[key]) home = lastHost[key] === a ? b : a;
        else if ((homeCount[a] || 0) !== (homeCount[b] || 0)) home = (homeCount[a] || 0) < (homeCount[b] || 0) ? a : b;
        else home = rng() < 0.5 ? a : b;
        lastHost[key] = home;
        homeCount[home] = (homeCount[home] || 0) + 1;
        return { home: home, away: home === a ? b : a };
      });
    });

    // Second half: the same rounds with home and away swapped, in their
    // own shuffled order. Whole rounds stay together.
    var secondHalf = shuffled(firstHalf, rng).map(function (round) {
      return round.map(function (g) { return { home: g.away, away: g.home }; });
    });

    var games = [];
    firstHalf.concat(secondHalf).forEach(function (round, r) {
      round.forEach(function (g) {
        games.push({
          id: gameId(seasonNumber, games.length + 1),
          season: seasonNumber,
          round: r + 1,
          home: g.home,
          away: g.away,
          status: PB.GAME_UNPLAYED,
          homeScore: null,
          awayScore: null
        });
      });
    });
    return { season: seasonNumber, layout: layout, games: games };
  };

  // One franchise's games from the shared schedule, in round order. These
  // are the same game records every other view uses.
  PB.gamesFor = function (schedule, franchiseId) {
    return schedule.games.filter(function (g) { return g.home === franchiseId || g.away === franchiseId; });
  };

  // Checks a schedule against every approved rule. Returns a list of
  // problems; an empty list means the schedule is valid.
  PB.checkSchedule = function (schedule) {
    var problems = [];
    function bad(text) { if (problems.length < 20) problems.push(text); }
    if (!schedule || !Array.isArray(schedule.games)) return ["No games"];
    var games = schedule.games;
    var teams = PB.FRANCHISES.map(function (f) { return f.id; });
    var rounds = PB.GAMES_PER_SEASON;
    if (games.length !== teams.length * rounds / 2) bad("Expected 1,230 games, found " + games.length);

    var ids = {}, perRound = {}, home = {}, away = {}, meet = {};
    games.forEach(function (g, i) {
      if (!g || typeof g.id !== "string" || ids[g.id]) return bad("Game " + i + " has a missing or repeated id");
      ids[g.id] = true;
      if (!PB.getFranchise(g.home) || !PB.getFranchise(g.away) || g.home === g.away) return bad(g.id + " has invalid teams");
      if (g.season !== schedule.season) bad(g.id + " is in the wrong season");
      if (typeof g.round !== "number" || g.round < 1 || g.round > rounds || Math.floor(g.round) !== g.round) return bad(g.id + " has an invalid round");
      if (i > 0 && games[i - 1].round > g.round) bad(g.id + " is out of round order");
      var seen = perRound[g.round] = perRound[g.round] || {};
      if (seen[g.home] || seen[g.away]) bad("A team plays twice in round " + g.round);
      seen[g.home] = seen[g.away] = true;
      home[g.home] = (home[g.home] || 0) + 1;
      away[g.away] = (away[g.away] || 0) + 1;
      var key = g.home + ">" + g.away;
      meet[key] = (meet[key] || 0) + 1;
    });
    for (var r = 1; r <= rounds; r++) {
      if (!perRound[r] || Object.keys(perRound[r]).length !== teams.length) bad("Round " + r + " does not have all 30 teams");
    }
    teams.forEach(function (a) {
      if (home[a] !== rounds / 2 || away[a] !== rounds / 2) bad(a + " has " + (home[a] || 0) + " home and " + (away[a] || 0) + " away");
      var fours = 0;
      teams.forEach(function (b) {
        if (a === b) return;
        var h = meet[a + ">" + b] || 0, w = meet[b + ">" + a] || 0;
        var sameDivision = PB.getFranchise(a).divisionId === PB.getFranchise(b).divisionId;
        if (h !== w) bad(a + " v " + b + " is not split evenly home and away");
        if (sameDivision && h + w !== 4) bad(a + " v " + b + " (division) meet " + (h + w) + " times");
        if (!sameDivision && h + w !== 2 && h + w !== 4) bad(a + " v " + b + " meet " + (h + w) + " times");
        if (!sameDivision && h + w === 4) fours++;
      });
      if (fours !== 8) bad(a + " has " + fours + " four-game non-division opponents");
    });
    return problems;
  };
})();
