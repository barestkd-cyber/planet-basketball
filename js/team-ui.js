/*
 * Planet Basketball — My Team: the lineup (Build 8, list view V0.12.1).
 *
 * The team-management screen the game returns to. It lists the 15 active
 * players in three groups: five starters and five bench players, one per
 * position, and five reserves at whatever positions they play. A reserve
 * can swap with the starter or bench player at their own position, and a
 * starter with the bench player.
 *
 * The same 15 players can also be listed by position: all the point
 * guards together, then the shooting guards, and so on, each in depth
 * order with their role. Swap works the same way in either view.
 *
 * It reads the lineup and the player records from state.js and opens the
 * player profile (founding-ui.js) when a row is tapped. It never changes a
 * player's ratings, attributes, position or seasons left, and it keeps no
 * copy of the player data.
 *
 * The same lists, without the Swap buttons, show opposing rosters in
 * league-ui.js (ui.lineup).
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

  // How a roster is grouped on screen: "role" (starters, bench, reserves)
  // or "position". A display preference only, shared by My Team and
  // opposing rosters.
  var lineupView = "role";
  var VIEWS = [["role", "By role"], ["position", "By position"]];

  function viewToggle() {
    return '<div class="seg-group lineup-view"><span class="seg-label">View</span>' +
      '<div class="seg" role="group" aria-label="View">' + VIEWS.map(function (v) {
        return '<button type="button" class="seg-btn" aria-pressed="' + (v[0] === lineupView) + '" data-action="lineup-view" data-id="lineup-view-' +
          v[0] + '" data-value="' + v[0] + '">' + v[1] + "</button>";
      }).join("") + "</div></div>";
  }

  var GROUPS = [["starters", "Starters", "starter"], ["bench", "Bench", "bench"], ["reserves", "Reserves", "reserve"]];

  function average(players) {
    var total = 0;
    players.forEach(function (p) { total += p.currentRating; });
    return (total / players.length).toFixed(1);
  }

  // The Swap button beside a row. `picked` is the player being swapped
  // and `pickedRole` their role id, if any.
  function swapButton(player, role, picked, pickedRole) {
    var isPicked = picked && picked.id === player.id;
    var isTarget = picked && !isPicked && picked.position === player.position &&
      !(role === "reserve" && pickedRole === "reserve");
    var label = isPicked ? "Cancel" : (isTarget ? "Here" : "Swap");
    var aria = isPicked ? "Cancel swapping " + player.name
      : isTarget ? "Swap " + picked.name + " with " + player.name
      : "Swap " + player.name + " with another " + player.position;
    return { isPicked: isPicked, isTarget: isTarget,
      html: '<button type="button" class="prow-side' + (isTarget ? " is-go" : "") + '" data-action="swap" data-id="swap-' + player.id +
        '" data-player="' + player.id + '" aria-label="' + esc(aria) + '"' + (picked && !isPicked && !isTarget ? " disabled" : "") + ">" + label + "</button>" };
  }

  // One row of a roster list. `role` is the player's role id; `note` is
  // shown under the name (the role, in the position view).
  function lineupRow(p, role, canSwap, picked, pickedRole, note) {
    if (!canSwap) return ui.playerRow(p, { note: note });
    var swap = swapButton(p, role, picked, pickedRole);
    return ui.playerRow(p, { note: note, side: swap.html,
      cls: swap.isPicked ? "is-picked" : (swap.isTarget ? "is-target" : (picked ? "is-dim" : "")) });
  }

  // A franchise's roster as lists, plus how many it has at each position:
  // three lists by role, or five by position, as the view is set. With
  // `canSwap`, each row gets a Swap button.
  function lineup(franchiseId, canSwap, picked) {
    var data = sel.getLineup(franchiseId);
    var pickedRole = picked ? sel.getRole(picked.id).id : null;
    var groups;
    if (lineupView === "position") {
      groups = sel.getFranchiseChart(franchiseId).map(function (row) {
        return '<section class="lineup-group" aria-label="' + esc(row.position.name) + '">' +
          '<h2 class="lineup-head">' + esc(row.position.name) + "<small>" + row.slots.length + " players</small></h2>" +
          ui.rowHead(canSwap) + row.slots.map(function (entry) {
            return lineupRow(entry.player, entry.role.id, canSwap, picked, pickedRole, entry.role.name);
          }).join("") + "</section>";
      }).join("");
    } else {
      groups = GROUPS.map(function (g) {
        var players = data[g[0]];
        return '<section class="lineup-group" aria-label="' + g[1] + '">' +
          '<h2 class="lineup-head">' + g[1] + "<small>Avg " + average(players) + "</small></h2>" +
          ui.rowHead(canSwap) + players.map(function (p) {
            return lineupRow(p, g[2], canSwap, picked, pickedRole, "");
          }).join("") + "</section>";
      }).join("");
    }
    return '<div class="count-row"><span class="count-label">Players by position</span>' +
      '<div class="pos-chips">' + ui.countChips(data.counts) + "</div></div>" + viewToggle() +
      '<div class="lineup">' + groups + "</div>";
  }
  ui.lineup = function (franchiseId) { return lineup(franchiseId, false, null); };

  function teamScreen(s) {
    var franchise = PB.getFranchise(s.franchiseId);
    var division = PB.getDivision(s.divisionId);
    var mode = PB.getMode(s.modeId);
    var picked = swapFrom ? PB.getPlayer(swapFrom) : null;
    if (!picked || s.retainedPlayerIds.indexOf(picked.id) === -1) picked = swapFrom = null;
    var released = s.cutPlayerIds.map(PB.getFoundingPlayer);

    var hint = picked
      ? "Choose who <b>" + esc(picked.name) + "</b> swaps with at " + esc(picked.position) + ", or cancel."
      : "Tap a player for details. Swap moves a player between starter, bench and reserve at their own position.";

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
      lineup(franchise.id, true, picked) +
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

  ui.actions["lineup-view"] = function (id, el) {
    lineupView = el.getAttribute("data-value") === "position" ? "position" : "role";
    ui.render();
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
