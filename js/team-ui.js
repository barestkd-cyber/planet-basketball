/*
 * Planet Basketball — My Team (Build 8): the depth chart.
 *
 * The team-management screen the game returns to. It shows the 15 retained
 * players as starter, bench and reserve at each of the five positions and
 * lets two players at the same position exchange roles.
 *
 * It reads the depth chart and the player records from state.js and opens
 * the existing player profile (founding-ui.js) for details. It never
 * changes a player's ratings, attributes, position or seasons left, and it
 * keeps no copy of the player data.
 *
 * The same depth chart markup, without the Swap controls, shows opposing
 * rosters in league-ui.js (ui.depthChart).
 *
 * Not implemented, by design: drafts, playing games, multi-position
 * players.
 */
(function () {
  "use strict";
  var PB = window.PB;
  var ui = PB.ui;
  var sel = PB.selection;
  var esc = ui.esc;

  // The player picked to swap, while the user chooses who they swap with.
  // Display state only; the depth chart itself lives in state.js.
  var swapFrom = null;

  function seasonsText(n) {
    return n + (n === 1 ? " season left" : " seasons left");
  }

  // One role at one position. `picked` is the player being swapped, if any.
  // A read-only slot has no Swap control.
  function slot(role, player, picked, readOnly) {
    var tier = PB.getTier(player.currentTier);
    var potential = PB.getTier(player.potentialTier);
    var isPicked = picked && picked.id === player.id;
    var isTarget = picked && !isPicked && picked.position === player.position;
    var locked = picked && !isPicked && !isTarget;
    var label = isPicked ? "Cancel" : (isTarget ? "Swap here" : "Swap");
    var swapAria = isPicked ? "Cancel swapping " + player.name
      : isTarget ? "Swap " + picked.name + " with " + player.name
      : "Swap " + player.name + " with another " + player.position;

    return '<div class="slot role-' + role.id + " frame-" + tier.id + (isPicked ? " is-picked" : "") + (isTarget ? " is-target" : "") + '">' +
      '<div class="slot-head"><span class="slot-role">' + esc(role.name) + "</span>" +
      (readOnly ? "" : '<button type="button" class="slot-swap" data-action="swap" data-id="swap-' + player.id + '" data-player="' + player.id +
      '" aria-label="' + esc(swapAria) + '"' + (locked ? " disabled" : "") + ">" + label + "</button>") + "</div>" +
      '<button type="button" class="slot-body" data-action="profile" data-id="slot-' + player.id + '" data-player="' + player.id +
      '" aria-label="' + esc(player.name) + ', view details">' +
      '<span class="row-ovr"><b>' + player.currentRating + "</b><small>" + esc(tier.name) + "</small></span>" +
      '<span class="row-name"><b>' + esc(player.name) + "</b><small>" + seasonsText(player.seasonsLeft) + "</small></span>" +
      '<span class="row-pot tier-' + potential.id + '"><b>' + player.potentialRating + "</b><small>Pot &middot; " + esc(potential.name) + "</small></span>" +
      "</button></div>";
  }

  // A whole depth chart: five position groups of three roles. `rows` comes
  // from sel.getDepthChart() or sel.getFranchiseChart().
  function depthChart(rows, picked, readOnly) {
    return '<div class="depth-chart' + (readOnly ? " is-readonly" : "") + '">' + rows.map(function (group) {
      var dim = picked && picked.position !== group.position.id;
      return '<section class="depth-pos' + (dim ? " is-dim" : "") + '" aria-label="' + esc(group.position.name) + '">' +
        '<h2 class="depth-pos-head"><span class="depth-pos-id">' + esc(group.position.id) + "</span>" + esc(group.position.name) + "</h2>" +
        '<div class="depth-slots">' + group.slots.map(function (entry) {
          return slot(entry.role, entry.player, picked, readOnly);
        }).join("") + "</div></section>";
    }).join("") + "</div>";
  }
  ui.depthChart = function (rows) { return depthChart(rows, null, true); };

  function teamScreen(s) {
    var franchise = PB.getFranchise(s.franchiseId);
    var division = PB.getDivision(s.divisionId);
    var mode = PB.getMode(s.modeId);
    var chart = sel.getDepthChart();
    var picked = swapFrom ? PB.getPlayer(swapFrom) : null;
    if (!picked || s.retainedPlayerIds.indexOf(picked.id) === -1) picked = swapFrom = null;
    var released = s.cutPlayerIds.map(PB.getFoundingPlayer);

    var hint = picked
      ? "Choose who <b>" + esc(picked.name) + "</b> swaps with at " + esc(picked.position) + ", or cancel."
      : "Tap a player for details. Use Swap to change roles within a position.";

    return '<section class="screen screen-team"' + ui.accentStyle(division) + ">" + ui.topBar(null) +
      '<div class="roster-head">' +
      '<span class="roster-art">' + ui.franchiseArt(franchise) + "</span>" +
      "<div>" +
      '<p class="summary-kicker">' + esc(franchise.name) + "</p>" +
      '<h1 class="screen-title" tabindex="-1">My <span class="thin">Team</span> ' + ui.ovrTag(franchise.id) + "</h1>" +
      '<p class="roster-meta">' + esc(division.name) + " Division &middot; " + esc(mode.name) + " &middot; " + esc(ui.seasonLimitLabel(s.seasonLimit)) + "</p>" +
      "</div>" +
      '<div class="hub-btns">' +
      '<button type="button" class="hub-btn" data-action="open-trade" data-id="open-trade">' +
      "<b>Trade Block</b><small>" + (PB.FRANCHISES.length - 1) + " franchises</small></button>" +
      '<button type="button" class="hub-btn" data-action="open-schedule" data-id="open-schedule">' +
      "<b>Schedule</b><small>" + PB.GAMES_PER_SEASON + " games</small></button>" +
      '<button type="button" class="hub-btn" data-action="open-league" data-id="open-league">' +
      "<b>League</b><small>All 30 franchises</small></button>" +
      "</div>" +
      "</div>" +
      (ui.tradeNotice ? ui.tradeNotice(s) : "") +
      '<p class="depth-hint' + (picked ? " is-swapping" : "") + '" role="status">' + hint + "</p>" +
      depthChart(chart, picked, false) +
      '<p class="released"><span>Released</span> ' + released.map(function (p) { return esc(p.name); }).join(", ") + "</p>" +
      '<p class="restart"><button type="button" class="hub-btn exit-btn" data-action="save-exit" data-id="save-exit"><b>Save &amp; Exit</b><small>Back to the home screen</small></button>' +
      '<button type="button" class="text-btn" data-action="new-playthrough" data-id="new-playthrough">Start a new playthrough</button></p>' +
      "</section>";
  }

  ui.screens.team = teamScreen;

  // First tap picks a player; a second tap on a teammate at the same
  // position swaps the two; tapping the picked player again cancels.
  ui.actions.swap = function (id, el) {
    var playerId = el.getAttribute("data-player");
    if (!swapFrom) {
      swapFrom = playerId;
      ui.render();
    } else if (swapFrom === playerId) {
      swapFrom = null;
      ui.render();
    } else {
      var from = swapFrom;
      swapFrom = null;
      if (!sel.swapRoles(from, playerId)) ui.render();  // a refused swap still clears the pick
    }
  };

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape" || !swapFrom) return;
    if (document.querySelector(".profile, .reveal")) return;
    swapFrom = null;
    ui.render();
  });

  sel.subscribe(function (s) {
    if (s.screen !== "team") swapFrom = null;
  });
})();
