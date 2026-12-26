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

  // Roster shape (Build 8): three players at each position, one per role.
  // Roles are depth-chart places, in order. They have nothing to do with
  // which pack a player was drawn from.
  PB.ROLES = [
    { id: "starter", name: "Starter" },
    { id: "bench", name: "Bench" },
    { id: "reserve", name: "Reserve" }
  ];
  PB.PLAYERS_PER_POSITION = PB.ROLES.length;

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
