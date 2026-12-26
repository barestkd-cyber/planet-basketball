/*
 * Planet Basketball — player portraits in the game.
 *
 * Connects the portrait generator (faces.js) to the playthrough: which
 * team's jersey a player wears, and one cached drawing per player, team
 * and size.
 *
 * A portrait is never stored. The face comes from the player's permanent
 * id and name, so it is the same after every save, load and trade; the jersey
 * comes from the team whose roster the player is on right now.
 *
 * Display only: reads the playthrough, changes nothing, saves nothing.
 */
(function () {
  "use strict";
  var PB = window.PB;
  var sel = PB.selection;

  var owners = null;      // player id -> franchise id, rebuilt after each change
  var drawings = {};      // "id|team|crop" -> SVG text

  // Loaded before the screens, so this runs before they redraw.
  sel.subscribe(function () { owners = null; });

  function buildOwners() {
    var s = sel.get();
    var map = {};
    function take(chart, franchiseId) {
      if (!chart) return;
      for (var position in chart) chart[position].forEach(function (id) { map[id] = franchiseId; });
    }
    take(s.depthChart, s.franchiseId);
    for (var franchiseId in s.league || {}) take(s.league[franchiseId].depthChart, franchiseId);
    return map;
  }

  // The franchise whose jersey a player wears: the team whose roster they
  // are on. A player on no roster (a candidate not yet kept, or one who
  // was cut) wears the jersey of the team that drew them.
  PB.playerTeamId = function (playerId) {
    if (!owners) owners = buildOwners();
    if (owners[playerId]) return owners[playerId];
    var s = sel.get();
    if (PB.getFoundingPlayer(playerId)) return s.franchiseId;
    for (var franchiseId in s.league || {}) {
      if (s.league[franchiseId].players.some(function (p) { return p.id === playerId; })) return franchiseId;
    }
    return s.franchiseId;
  };

  // The permanent seed of a player's face. Player ids repeat from one
  // playthrough to the next ("fp-01", "titans-p07"), so the id alone would
  // give every new game the same faces. The name is generated once, saved
  // with the player and never changes, so id plus name is unique to this
  // player in this playthrough and identical after every save and load.
  // If names ever become editable, store this seed on the record instead.
  PB.faceSeed = function (player) { return player.id + ":" + player.name; };

  // The player's portrait as SVG text. crop: "head" for list rows,
  // "bust" for profiles and cards, "full" for a whole portrait.
  PB.playerPortrait = function (player, crop) {
    var teamId = PB.playerTeamId(player.id);
    var seed = PB.faceSeed(player);
    var key = seed + "|" + teamId + "|" + crop;
    if (!drawings[key]) {
      drawings[key] = PB.faceSVG(seed, { colors: PB.jerseyColors(teamId), crop: crop, background: true, title: "" });
    }
    return drawings[key];
  };
})();
