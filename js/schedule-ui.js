/*
 * Planet Basketball — Schedule (Build 10): one franchise's 82 games.
 *
 * Opened from My Team for the user's franchise, or from an opposing
 * franchise's roster screen for theirs. Both read the same league-wide
 * schedule held in state.js; this file keeps no schedule of its own and
 * never generates or changes one.
 *
 * Every game is unplayed in this build. The status column is where a
 * result will go once games can be played.
 *
 * Not implemented, by design: playing or simulating games, scores,
 * records, standings, playoffs, advancing the season.
 */
(function () {
  "use strict";
  var PB = window.PB;
  var ui = PB.ui;
  var sel = PB.selection;
  var esc = ui.esc;

  // "Season 1 of 5", "Season 1 of 20", or "Season 1" with no limit.
  function seasonLabel(season, limit) {
    return "Season " + season + (limit === null ? "" : " of " + limit);
  }

  function statusLabel(game) {
    return game.status === PB.GAME_UNPLAYED ? "Upcoming" : "";
  }

  function gameRow(game, franchiseId) {
    var isHome = game.home === franchiseId;
    var opponent = PB.getFranchise(isHome ? game.away : game.home);
    var division = PB.getDivision(opponent.divisionId);
    return '<li class="game ' + (isHome ? "is-home" : "is-away") + '" data-game="' + game.id + '">' +
      '<span class="game-num"><small>Game</small><b>' + game.round + "</b></span>" +
      '<span class="game-venue">' + (isHome ? "Home" : "Away") + "</span>" +
      '<span class="game-art">' + ui.franchiseArt(opponent) + "</span>" +
      '<span class="game-opp"><small>' + (isHome ? "vs" : "at") + " &middot; " + esc(division.name) + ' &middot; <b class="game-ovr">OVR ' + sel.getTeamOverall(opponent.id) + "</b></small><b>" + esc(opponent.name) + "</b></span>" +
      '<span class="game-status">' + statusLabel(game) + "</span></li>";
  }

  function scheduleScreen(s) {
    var franchiseId = sel.getViewedFranchiseId();
    var franchise = PB.getFranchise(franchiseId);
    var division = PB.getDivision(franchise.divisionId);
    var isMine = franchiseId === s.franchiseId;
    var games = sel.getGames(franchiseId);
    var home = games.filter(function (g) { return g.home === franchiseId; }).length;

    return '<section class="screen screen-schedule"' + ui.accentStyle(division) + ">" + ui.topBar(isMine ? "My Team" : franchise.name) +
      '<div class="roster-head">' +
      '<span class="roster-art">' + ui.franchiseArt(franchise) + "</span>" +
      "<div>" +
      '<p class="summary-kicker">' + esc(franchise.name) + "</p>" +
      '<h1 class="screen-title" tabindex="-1">Schedule ' + ui.ovrTag(franchiseId) + "</h1>" +
      '<p class="roster-meta"><span class="sched-season">' + esc(seasonLabel(sel.getSeason(), s.seasonLimit)) + "</span> &middot; " +
      games.length + " games &middot; " + home + " home, " + (games.length - home) + " away" +
      (isMine ? "" : ' <span class="view-only">View only</span>') + "</p>" +
      "</div></div>" +
      '<p class="sched-key">Regular season. No games have been played yet.</p>' +
      '<ol class="sched-list" aria-label="' + esc(franchise.name) + ' regular season games">' +
      games.map(function (game) { return gameRow(game, franchiseId); }).join("") + "</ol>" +
      (isMine ? "" : '<p class="restart"><button type="button" class="text-btn" data-action="open-team">Back to My Team</button></p>') +
      "</section>";
  }

  ui.screens.schedule = scheduleScreen;
  ui.actions["open-schedule"] = function () { sel.openSchedule(); };
})();
