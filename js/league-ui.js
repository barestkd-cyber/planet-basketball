/*
 * Planet Basketball — League (Build 9): browse all 30 franchises and look
 * at any opposing roster.
 *
 * The League screen lists the six divisions and their five franchises.
 * Choosing an opposing franchise opens its depth chart, read-only, drawn
 * with the same markup as My Team (ui.depthChart in team-ui.js) and the
 * same player profile. Choosing the user's own franchise opens My Team.
 *
 * It only reads the league from state.js. Nothing here generates, rerolls
 * or changes a player.
 *
 * Not implemented, by design: standings, drafts.
 */
(function () {
  "use strict";
  var PB = window.PB;
  var ui = PB.ui;
  var sel = PB.selection;
  var esc = ui.esc;

  function leagueScreen(s) {
    var mine = PB.getDivision(s.divisionId);
    var divisions = PB.DIVISIONS.map(function (division) {
      var teams = PB.getFranchisesIn(division.id).map(function (franchise) {
        var isMine = franchise.id === s.franchiseId;
        return '<button type="button" class="league-team' + (isMine ? " is-mine" : "") + '" data-action="view-franchise" data-id="' + franchise.id +
          '" aria-label="' + esc(franchise.name) + (isMine ? ", your team" : "") + ", overall " + sel.getTeamOverall(franchise.id) + '">' +
          '<span class="league-team-art">' + ui.franchiseArt(franchise) + "</span>" +
          '<span class="league-team-name">' + esc(franchise.name) +
          (isMine ? '<span class="league-team-tag">Your team</span>' : "") + '<span class="league-team-ovr">' + ui.ovrTag(franchise.id) + "</span></span></button>";
      }).join("");
      return '<section class="league-div"' + ui.accentStyle(division) + ' aria-label="' + esc(division.name) + ' Division">' +
        '<h2 class="league-div-head"><span class="league-div-art">' + ui.divisionArt(division) + "</span>" +
        "<span>" + esc(division.name) + ' <span class="thin">Division</span></span></h2>' +
        '<div class="league-teams">' + teams + "</div></section>";
    }).join("");

    return '<section class="screen screen-league"' + ui.accentStyle(mine) + ">" + ui.topBar("My Team") +
      '<h1 class="screen-title" tabindex="-1">The <span class="thin">League</span></h1>' +
      '<p class="screen-sub">' + PB.FRANCHISES.length + " franchises, " + PB.DIVISIONS.length +
      " divisions. Choose a franchise to see its roster.</p>" +
      '<div class="league-divs">' + divisions + "</div>" +
      "</section>";
  }

  function franchiseScreen(s) {
    var franchise = PB.getFranchise(s.viewFranchiseId);
    var division = PB.getDivision(franchise.divisionId);
    return '<section class="screen screen-franchise"' + ui.accentStyle(division) + ">" + ui.topBar("League") +
      '<div class="roster-head">' +
      '<span class="roster-art">' + ui.franchiseArt(franchise) + "</span>" +
      "<div>" +
      '<p class="summary-kicker">' + esc(division.name) + " Division</p>" +
      '<h1 class="screen-title" tabindex="-1">' + esc(franchise.name) + " " + ui.ovrTag(franchise.id) + "</h1>" +
      '<p class="roster-meta">' + sel.getActivePlayers(franchise.id).length + ' active players <span class="view-only">View only</span></p>' +
      "</div>" +
      '<div class="hub-btns"><button type="button" class="hub-btn" data-action="open-trade" data-id="open-trade" data-franchise="' + franchise.id + '">' +
      "<b>Trade</b><small>Make an offer</small></button>" +
      '<button type="button" class="hub-btn" data-action="open-schedule" data-id="open-schedule">' +
      "<b>Schedule</b><small>" + PB.GAMES_PER_SEASON + " games</small></button></div>" +
      "</div>" +
      '<p class="depth-hint">Tap a player for details.</p>' +
      ui.depthChart(sel.getFranchiseChart(franchise.id)) +
      '<p class="restart"><button type="button" class="text-btn" data-action="open-team">Back to My Team</button></p>' +
      "</section>";
  }

  ui.screens.league = leagueScreen;
  ui.screens.franchise = franchiseScreen;

  ui.actions["open-league"] = function () { sel.openLeague(); };
  ui.actions["open-team"] = function () { sel.openTeam(); };
  ui.actions["view-franchise"] = function (id) { sel.viewFranchise(id); };
})();
