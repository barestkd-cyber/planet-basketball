/*
 * Planet Basketball — Schedule (Build 10, results from Build 14).
 *
 * One franchise's 82 games. Opened from My Team for the user's franchise,
 * or from an opposing franchise's roster screen for theirs. Both read the
 * same league-wide schedule held in state.js; this file keeps no schedule
 * of its own and never generates or changes one.
 *
 * A played game shows its result and opens its play-by-play. The user's
 * next game is marked, and on the user's own schedule (and My Team) a
 * panel offers Sim Next Game and Watch Game; see game-ui.js for those.
 *
 * Not implemented, by design: standings, playoffs, advancing the season.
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

  // "OT", "2OT" for a game that went to overtime; "" otherwise.
  ui.overtimeLabel = function (game) {
    var extra = game.result.periods.length - PB.SIM.QUARTERS;
    return extra <= 0 ? "" : extra === 1 ? "OT" : extra + "OT";
  };

  function statusCell(game, franchiseId, isNext) {
    if (game.status !== PB.GAME_FINAL) {
      return '<span class="game-status' + (isNext ? " is-next" : "") + '">' + (isNext ? "Next" : "Upcoming") + "</span>";
    }
    var isHome = game.home === franchiseId;
    var own = isHome ? game.homeScore : game.awayScore;
    var their = isHome ? game.awayScore : game.homeScore;
    var won = own > their;
    var ot = ui.overtimeLabel(game);
    return '<button type="button" class="game-result ' + (won ? "is-win" : "is-loss") + '" data-action="open-game" data-id="game-' + game.id +
      '" data-game="' + game.id + '" aria-label="' + (won ? "Won " : "Lost ") + own + " to " + their + (ot ? " in overtime" : "") + ', view game">' +
      "<b>" + (won ? "W" : "L") + "</b> " + own + "&ndash;" + their + (ot ? " <small>" + ot + "</small>" : "") + "</button>";
  }

  function gameRow(game, franchiseId, nextId) {
    var isHome = game.home === franchiseId;
    var opponent = PB.getFranchise(isHome ? game.away : game.home);
    var division = PB.getDivision(opponent.divisionId);
    var isNext = game.id === nextId;
    return '<li class="game ' + (isHome ? "is-home" : "is-away") + (isNext ? " is-next" : "") + '" data-game="' + game.id + '">' +
      '<span class="game-num"><small>Game</small><b>' + game.round + "</b></span>" +
      '<span class="game-venue">' + (isHome ? "Home" : "Away") + "</span>" +
      '<span class="game-art">' + ui.franchiseArt(opponent) + "</span>" +
      '<span class="game-opp"><small>' + (isHome ? "vs" : "at") + " &middot; " + esc(division.name) + ' &middot; <b class="game-ovr">OVR ' + sel.getTeamOverall(opponent.id) + "</b></small><b>" + esc(opponent.name) + "</b></span>" +
      statusCell(game, franchiseId, isNext) + "</li>";
  }

  function recordText(franchiseId) {
    var r = sel.getRecord(franchiseId);
    return r.wins + "&ndash;" + r.losses;
  }

  // The user's next game with the buttons that play it, or the season's
  // end. Shown on My Team and on the user's own schedule.
  ui.nextGamePanel = function () {
    var s = sel.get();
    if (!s.rosterConfirmed || !s.schedule) return "";
    var game = sel.getNextGame(s.franchiseId);
    var record = sel.getRecord(s.franchiseId);
    var played = record.wins + record.losses;
    if (!game) {
      return '<div class="next-game is-done"><div class="next-info"><p class="next-kicker">Regular season complete</p>' +
        '<p class="next-opp"><b>Final record ' + recordText(s.franchiseId) + "</b></p>" +
        '<p class="next-sub">All ' + PB.GAMES_PER_SEASON + " games have been played.</p></div></div>";
    }
    var isHome = game.home === s.franchiseId;
    var opponent = PB.getFranchise(isHome ? game.away : game.home);
    return '<div class="next-game"><span class="next-art">' + ui.franchiseArt(opponent) + "</span>" +
      '<div class="next-info"><p class="next-kicker">Next game &middot; ' + game.round + " of " + PB.GAMES_PER_SEASON +
      (played ? " &middot; Record " + recordText(s.franchiseId) : "") + "</p>" +
      '<p class="next-opp">' + (isHome ? "Home vs" : "Away at") + " <b>" + esc(opponent.name) + "</b> " + ui.ovrTag(opponent.id) + "</p>" +
      '<p class="next-sub">Your starters and bench play their minutes. The other 14 games of the round are played too.</p></div>' +
      '<div class="next-actions">' +
      '<button type="button" class="confirm-btn" data-action="sim-next" data-id="sim-next">Sim Next Game</button>' +
      '<button type="button" class="hub-btn" data-action="watch-next" data-id="watch-next"><b>Watch Game</b><small>Play-by-play</small></button>' +
      "</div></div>";
  };

  function scheduleScreen(s) {
    var franchiseId = sel.getViewedFranchiseId();
    var franchise = PB.getFranchise(franchiseId);
    var division = PB.getDivision(franchise.divisionId);
    var isMine = franchiseId === s.franchiseId;
    var games = sel.getGames(franchiseId);
    var home = games.filter(function (g) { return g.home === franchiseId; }).length;
    var next = sel.getNextGame(franchiseId);
    var record = sel.getRecord(franchiseId);
    var played = record.wins + record.losses;
    var key = !played ? "Regular season. No games have been played yet."
      : next ? played + " of " + games.length + " games played. Tap a result to see the game."
      : "Regular season complete. Tap a result to see the game.";

    return '<section class="screen screen-schedule"' + ui.accentStyle(division) + ">" + ui.topBar(isMine ? "My Team" : franchise.name) +
      '<div class="roster-head">' +
      '<span class="roster-art">' + ui.franchiseArt(franchise) + "</span>" +
      "<div>" +
      '<p class="summary-kicker">' + esc(franchise.name) + "</p>" +
      '<h1 class="screen-title" tabindex="-1">Schedule ' + ui.ovrTag(franchiseId) + "</h1>" +
      '<p class="roster-meta"><span class="sched-season">' + esc(seasonLabel(sel.getSeason(), s.seasonLimit)) + "</span> &middot; " +
      (played ? '<span class="sched-record">Record ' + recordText(franchiseId) + "</span> &middot; " : "") +
      games.length + " games &middot; " + home + " home, " + (games.length - home) + " away" +
      (isMine ? "" : ' <span class="view-only">View only</span>') + "</p>" +
      "</div></div>" +
      (isMine ? ui.nextGamePanel() : "") +
      '<p class="sched-key">' + key + "</p>" +
      '<ol class="sched-list" aria-label="' + esc(franchise.name) + ' regular season games">' +
      games.map(function (game) { return gameRow(game, franchiseId, next && next.id); }).join("") + "</ol>" +
      (isMine ? "" : '<p class="restart"><button type="button" class="text-btn" data-action="open-team">Back to My Team</button></p>') +
      "</section>";
  }

  ui.screens.schedule = scheduleScreen;
  ui.actions["open-schedule"] = function () { sel.openSchedule(); };
  ui.actions["open-game"] = function (id, el) { sel.openGame(el.getAttribute("data-game")); };
})();
