/*
 * Planet Basketball — league roster generation (Build 9).
 *
 * Gives each of the 29 franchises the user did not pick a founding roster
 * built exactly like the user's: 17 candidates from the same generator
 * (PB.generateFoundingPool in tier-generator.js: three five-player packs
 * with one player per position, plus two Star Cards), then two cuts that
 * leave three players at each position, then starter, bench and reserve.
 * Three per position is only where a CPU franchise starts: trades can
 * move it anywhere inside the roster rules (positions.js).
 *
 * No franchise gets different odds, bonuses or difficulty adjustments.
 *
 * The only things a CPU franchise does differently are the two things a
 * person does by hand for their own team:
 *   - the cut: keep the three strongest at each position, and
 *   - the depth chart: the same order, strongest first.
 * "Strongest" is current overall, then potential, then seasons left, then
 * player id. This is a provisional rule, not a final CPU strategy.
 *
 * Cut candidates are simply inactive. There is no free-agent pool, draft
 * pool or trade inventory.
 *
 * Pure logic, no UI and no state. Every function takes an optional `rng`.
 * See tests/league.test.js.
 */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});

  // A league-wide unique player id: the franchise id plus the candidate's
  // place in its founding pool, for example "titans-p07". The user's own
  // players keep their "fp-" ids, so the two can never collide.
  PB.leaguePlayerId = function (franchiseId, index) {
    return franchiseId + "-p" + (index < 9 ? "0" : "") + (index + 1);
  };

  // Orders two players strongest first: current overall, then potential,
  // then seasons left, then id.
  PB.compareStrength = function (a, b) {
    return b.currentRating - a.currentRating ||
      b.potentialRating - a.potentialRating ||
      b.seasonsLeft - a.seasonsLeft ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  };

  // The CPU's cut and depth chart for a pool of candidates. At each
  // position the three strongest are kept, in order, as starter, bench and
  // reserve; everyone else is cut. Never changes a player record.
  // Returns { cutPlayerIds, depthChart: { PG: [id, id, id], ... } }.
  PB.buildCpuRoster = function (candidates) {
    var depthChart = {};
    var cutPlayerIds = [];
    PB.POSITIONS.forEach(function (position) {
      var ranked = candidates.filter(function (p) { return p.position === position.id; })
        .sort(PB.compareStrength);
      if (ranked.length < PB.FOUNDING_PER_POSITION) {
        throw new Error("Not enough " + position.id + " candidates for a roster");
      }
      depthChart[position.id] = ranked.slice(0, PB.FOUNDING_PER_POSITION).map(function (p) { return p.id; });
      ranked.slice(PB.FOUNDING_PER_POSITION).forEach(function (p) { cutPlayerIds.push(p.id); });
    });
    return { cutPlayerIds: cutPlayerIds, depthChart: depthChart };
  };

  // Generates one CPU franchise: 17 candidates from the shared generator,
  // then its cut and depth chart. `registry` is the playthrough's name
  // registry, shared by every franchise so no full name repeats.
  PB.generateCpuFranchise = function (franchiseId, rng, registry) {
    var index = 0;
    var players = PB.generateFoundingPool(rng, function () {
      return PB.leaguePlayerId(franchiseId, index++);
    }, registry);
    var roster = PB.buildCpuRoster(players);
    return { players: players, cutPlayerIds: roster.cutPlayerIds, depthChart: roster.depthChart };
  };

  // Generates every franchise except the user's, each independently.
  // Returns { franchiseId: { players, cutPlayerIds, depthChart } }.
  PB.generateLeague = function (userFranchiseId, rng, registry) {
    registry = registry || PB.createNameRegistry([]);
    var league = {};
    PB.FRANCHISES.forEach(function (franchise) {
      if (franchise.id === userFranchiseId) return;
      league[franchise.id] = PB.generateCpuFranchise(franchise.id, rng, registry);
    });
    return league;
  };
})();
