/*
 * Planet Basketball — positions and attributes (Build 5).
 *
 * The five positions and their approved five-attribute lists, in the
 * approved order. Every attribute carries equal weight (20%), so a player's
 * overall is the plain average of their five attribute values.
 *
 * Do not add, remove, reorder or combine attributes here without approval.
 *
 * Not implemented, by design: secondary positions, position odds, attribute
 * growth or ceilings, and any effect of attributes on a game.
 */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});

  PB.POSITIONS = [
    { id: "PG", name: "Point Guard",
      attributes: ["Handles", "Passing", "Shooting", "Perimeter Defense", "Floor General"] },
    { id: "SG", name: "Shooting Guard",
      attributes: ["Three-Point Shooting", "Midrange Shooting", "Slashing", "Playmaking", "Perimeter Defense"] },
    { id: "SF", name: "Small Forward",
      attributes: ["Slashing", "Shooting", "Perimeter Defense", "Rebounding", "Playmaking"] },
    { id: "PF", name: "Power Forward",
      attributes: ["Interior Defense", "Inside Scoring", "Offensive Rebounding", "Defensive Rebounding", "Midrange Shooting"] },
    { id: "C", name: "Center",
      attributes: ["Interior Defense", "Inside Scoring", "Offensive Rebounding", "Defensive Rebounding", "Dominance"] }
  ];

  // What each attribute means. Describes player identity only.
  PB.ATTRIBUTE_MEANINGS = {
    "Handles": "Ball control and dribbling.",
    "Passing": "Accuracy and effectiveness of passing.",
    "Shooting": "General jump-shot scoring ability.",
    "Perimeter Defense": "Defending outside the paint.",
    "Floor General": "Leadership, court awareness and organizing the offense.",
    "Three-Point Shooting": "Long-range scoring outside the arc.",
    "Midrange Shooting": "Scoring outside the immediate basket area and inside the three-point arc.",
    "Slashing": "Cutting, receiving passes and finishing at the basket.",
    "Playmaking": "Combined ball handling and passing.",
    "Rebounding": "Overall ability to secure rebounds.",
    "Interior Defense": "Defending inside and around the paint.",
    "Inside Scoring": "Scoring near the basket.",
    "Offensive Rebounding": "Recovering one's team's missed shots.",
    "Defensive Rebounding": "Securing opponents' missed shots.",
    "Dominance": "Physical presence, strength, positioning and control of the paint."
  };

  PB.ATTRIBUTES_PER_POSITION = 5;

  // Roster shape (V0.12.1). Every team has 15 players: one starter and one
  // bench player at each of the five positions, plus five reserves who can
  // play any mix of positions. So a team has at least two players at every
  // position and, because the other four positions need two each, at most
  // seven at one.
  //
  // Roles have nothing to do with which pack a player was drawn from.
  PB.ROLES = [
    { id: "starter", name: "Starter" },
    { id: "bench", name: "Bench" },
    { id: "reserve", name: "Reserve" }
  ];
  PB.ROSTER_SIZE = 15;
  PB.MIN_PER_POSITION = 2;
  PB.MAX_PER_POSITION = PB.ROSTER_SIZE - PB.MIN_PER_POSITION * (PB.POSITIONS.length - 1);  // 7
  PB.RESERVE_COUNT = PB.ROSTER_SIZE - PB.MIN_PER_POSITION * PB.POSITIONS.length;           // 5
  // CPU franchises found their rosters with three at each position.
  PB.FOUNDING_PER_POSITION = 3;

  // A depth chart is { PG: [starterId, benchId, reserveId, ...], SG: ... }:
  // at each position the first id is the starter, the second the bench
  // player, and any others are reserves. The role held at place `index`:
  PB.roleAt = function (index) {
    return PB.ROLES[Math.min(index, PB.ROLES.length - 1)];
  };

  // True if `chart` has the shape of a legal roster: two or more ids at
  // every position, 15 in all, none repeated. Says nothing about whether
  // the ids are real players or play the position they are listed at.
  PB.isRosterChart = function (chart) {
    if (!chart || typeof chart !== "object") return false;
    var seen = {};
    var total = 0;
    var ok = PB.POSITIONS.every(function (position) {
      var ids = chart[position.id];
      if (!Array.isArray(ids) || ids.length < PB.MIN_PER_POSITION) return false;
      total += ids.length;
      return ids.every(function (id) {
        if (typeof id !== "string" || seen[id]) return false;
        seen[id] = true;
        return true;
      });
    });
    return ok && total === PB.ROSTER_SIZE;
  };

  // The five reserve ids of a depth chart, in position order.
  PB.chartReserves = function (chart) {
    var ids = [];
    PB.POSITIONS.forEach(function (position) { ids = ids.concat(chart[position.id].slice(PB.MIN_PER_POSITION)); });
    return ids;
  };

  // Provisional bounds for a single attribute value. Prototype defaults,
  // not final balance.
  PB.ATTRIBUTE_MIN = 50;
  PB.ATTRIBUTE_MAX = 99;

  PB.getPosition = function (id) {
    return PB.POSITIONS.find(function (p) { return p.id === id; }) || null;
  };

  // The overall formula: five attributes, 20% each.
  PB.overallFromAttributes = function (values) {
    if (!Array.isArray(values) || values.length !== PB.ATTRIBUTES_PER_POSITION) return null;
    return values.reduce(function (sum, v) { return sum + v; }, 0) / PB.ATTRIBUTES_PER_POSITION;
  };

  // True when `values` is a valid attribute set for a player whose overall
  // is `overall`: five whole numbers inside the bounds averaging exactly it.
  PB.attributesMatchOverall = function (values, overall) {
    return PB.overallFromAttributes(values) === overall && values.every(function (v) {
      return typeof v === "number" && Math.floor(v) === v && v >= PB.ATTRIBUTE_MIN && v <= PB.ATTRIBUTE_MAX;
    });
  };
})();
