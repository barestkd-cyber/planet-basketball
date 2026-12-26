/*
 * Planet Basketball — tiers and founding roster draws (Builds 2–5).
 *
 * Defines the five draws and the 17 player slots they hold. Each slot has a
 * stable id. Player names are generated with the record (names.js).
 *
 * Ordinary pack slots carry no ratings: tier-generator.js generates them
 * when a playthrough's pool is allocated, using the pack's `pool`.
 *
 * The two Star Card slots carry only an id.
 * Since V0.8.1 everything else about a Star Card (current overall,
 * potential, position, attributes, seasons left) is generated in
 * tier-generator.js from the approved Star Card odds.
 *
 * Every ordinary slot has a fixed primary position: one PG, SG, SF, PF and
 * C per pack. Star Card slots have none: their position is rolled.
 *
 * Not implemented, by design: secondary positions, career length.
 */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});

  // Rating range of each tier, inclusive. The same ranges apply to current
  // ability and to potential.
  PB.TIERS = [
    { id: "bronze",   name: "Bronze",   rank: 1, min: 50, max: 64 },
    { id: "silver",   name: "Silver",   rank: 2, min: 65, max: 74 },
    { id: "gold",     name: "Gold",     rank: 3, min: 75, max: 84 },
    { id: "platinum", name: "Platinum", rank: 4, min: 85, max: 94 },
    { id: "diamond",  name: "Diamond",  rank: 5, min: 95, max: 99 }
  ];
  PB.RATING_MIN = 50;
  PB.RATING_MAX = 99;

  // The one shared lookup from a rating to its tier, used for both current
  // and potential ratings. Returns null for anything that is not a whole
  // number from 50 to 99.
  PB.tierForRating = function (rating) {
    if (typeof rating !== "number" || Math.floor(rating) !== rating) return null;
    return PB.TIERS.find(function (t) { return rating >= t.min && rating <= t.max; }) || null;
  };

  // kind: "pack" (five generated players) or "star" (one generated player).
  // pool: which odds in PB.TIER_ODDS the pack's players are sampled from;
  // null for Star Cards, which use PB.STAR_ODDS.
  // Pack names describe the allocation pool, not a permanent lineup role.
  PB.FOUNDING_DRAWS = [
    {
      id: "starters-pack", name: "Starters Pack", kind: "pack", pool: "starters",
      slots: [
        { id: "fp-01", position: "PG" },
        { id: "fp-02", position: "SG" },
        { id: "fp-03", position: "SF" },
        { id: "fp-04", position: "PF" },
        { id: "fp-05", position: "C" }
      ]
    },
    {
      id: "bench-pack", name: "Bench Pack", kind: "pack", pool: "bench",
      slots: [
        { id: "fp-06", position: "PG" },
        { id: "fp-07", position: "SG" },
        { id: "fp-08", position: "SF" },
        { id: "fp-09", position: "PF" },
        { id: "fp-10", position: "C" }
      ]
    },
    {
      id: "reserves-pack", name: "Reserves Pack", kind: "pack", pool: "reserves",
      slots: [
        { id: "fp-11", position: "PG" },
        { id: "fp-12", position: "SG" },
        { id: "fp-13", position: "SF" },
        { id: "fp-14", position: "PF" },
        { id: "fp-15", position: "C" }
      ]
    },
    {
      id: "star-card-1", name: "Star Card 1", kind: "star", pool: null,
      slots: [{ id: "fp-16" }]
    },
    {
      id: "star-card-2", name: "Star Card 2", kind: "star", pool: null,
      slots: [{ id: "fp-17" }]
    }
  ];

  PB.FOUNDING_DRAWS.forEach(function (draw) {
    draw.playerIds = draw.slots.map(function (slot) { return slot.id; });
  });

  PB.FOUNDING_POOL_SIZE = 17;
  PB.FOUNDING_CUTS = 2;

  PB.getTier = function (id) {
    return PB.TIERS.find(function (t) { return t.id === id; }) || null;
  };
  PB.getDraw = function (id) {
    return PB.FOUNDING_DRAWS.find(function (d) { return d.id === id; }) || null;
  };
  PB.getDrawOfPlayer = function (playerId) {
    return PB.FOUNDING_DRAWS.find(function (d) { return d.playerIds.indexOf(playerId) !== -1; }) || null;
  };
})();
