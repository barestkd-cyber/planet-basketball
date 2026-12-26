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
 * Build 15 adds a third view, Rotation: the starter and bench player at
 * each position with their regulation minutes, a stepper for the
 * starter's share, and the reserves, who do not play.
 *
 * Not implemented, by design: drafts, multi-position players.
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

  // How a roster is shown: by "role" (starters, bench, reserves), by
  // "position", or as the "rotation" (Build 15: who plays how many
  // minutes). A display preference only, shared by My Team and opposing
  // rosters.
  var lineupView = "role";
  var VIEWS = [["role", "By role"], ["position", "By position"], ["rotation", "Rotation"], ["development", "Development"]];
  // Build 16: the player whose attributes are open in Development, and
  // whether the players who cannot develop are listed.
  var devPlayer = null;
  var devOthersOpen = false;
  var devLastBuy = 0;

  // Development is the user's own; an opposing roster has three views.
  function viewToggle(own) {
    return '<div class="seg-group lineup-view"><span class="seg-label">View</span>' +
      '<div class="seg" role="group" aria-label="View">' + VIEWS.filter(function (v) { return own || v[0] !== "development"; }).map(function (v) {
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

  function minutesTag(minutes) {
    return '<span class="rot-min"><b>' + minutes + "</b><small>min</small></span>";
  }

  // Build 15: the rotation. One block per position: the starter's minute
  // target with its stepper, then the starter and the bench player as
  // ordinary rows with their minutes beside them; then the reserves,
  // who do not play. With `canSwap` (My Team) the targets can be changed
  // and reserves can still be swapped in.
  function rotation(franchiseId, canSwap, picked) {
    var S = PB.SIM;
    var rows = sel.getRotation(franchiseId);
    var pickedRole = picked ? sel.getRole(picked.id).id : null;
    var starters = 0;
    rows.forEach(function (r) { starters += r.starterMinutes; });
    var total = rows.length * S.QUARTER_MINUTES * S.QUARTERS;

    // Beside a row: its minutes, or the swap target button while a swap is being chosen.
    function side(player, role, minutes) {
      if (canSwap && picked) return swapButton(player, role, picked, pickedRole);
      return { html: minutesTag(minutes) };
    }
    function row(player, role, minutes, note) {
      var s = side(player, role, minutes);
      return ui.playerRow(player, { note: note, side: s.html,
        cls: s.isPicked ? "is-picked" : (s.isTarget ? "is-target" : (canSwap && picked ? "is-dim" : "")) });
    }

    var blocks = rows.map(function (r) {
      var id = r.position.id;
      var stepper = canSwap
        ? '<div class="rot-step" role="group" aria-label="' + esc(r.position.name) + ' starter minutes">' +
          '<button type="button" class="rot-btn" data-action="minutes-step" data-id="min-down-' + id + '" data-position="' + id + '" data-delta="-1" aria-label="One minute less for the starter"' +
          (r.starterMinutes <= S.MINUTES_MIN ? " disabled" : "") + ">&minus;</button>" +
          '<span class="rot-split" aria-live="polite"><b>' + r.starterMinutes + "</b> / " + r.benchMinutes + "</span>" +
          '<button type="button" class="rot-btn" data-action="minutes-step" data-id="min-up-' + id + '" data-position="' + id + '" data-delta="1" aria-label="One minute more for the starter"' +
          (r.starterMinutes >= S.MINUTES_MAX ? " disabled" : "") + ">+</button></div>"
        : '<span class="rot-split"><b>' + r.starterMinutes + "</b> / " + r.benchMinutes + "</span>";
      return '<section class="lineup-group rot-group" aria-label="' + esc(r.position.name) + ' rotation">' +
        '<div class="rot-head"><h2 class="lineup-head">' + esc(r.position.name) +
        "<small>" + (r.isAuto ? "Auto" : "Set by you &middot; auto " + r.autoMinutes) + "</small></h2>" +
        (canSwap ? '<button type="button" class="rot-flip" data-action="swap-pair" data-id="flip-' + id + '" data-position="' + id +
          '" aria-label="Swap the ' + esc(r.position.name) + ' starter and bench player"' + (picked ? " disabled" : "") + ">Swap roles</button>" : "") +
        stepper + "</div>" +
        row(r.starter, "starter", r.starterMinutes, "Starter") + row(r.bench, "bench", r.benchMinutes, "Bench") + "</section>";
    }).join("");

    var reserves = sel.getLineup(franchiseId).reserves;
    var reserveBlock = '<section class="lineup-group rot-group rot-reserves" aria-label="Reserves">' +
      '<div class="rot-head"><h2 class="lineup-head">Reserves<small>Not in the rotation</small></h2></div>' +
      reserves.map(function (p) {
        if (!canSwap) return ui.playerRow(p, { note: "Reserve", side: minutesTag(0) });
        var swap = swapButton(p, "reserve", picked, pickedRole);
        return ui.playerRow(p, { note: "Reserve \u00b7 0 min", side: swap.html,
          cls: swap.isPicked ? "is-picked" : (picked ? "is-dim" : "") });
      }).join("") + "</section>";

    return '<div class="rot-bar"><p class="rot-total"><b>' + total + "</b> of " + total + " regulation minutes &middot; starters <b>" + starters +
      "</b>, bench <b>" + (total - starters) + "</b></p>" +
      (canSwap ? '<button type="button" class="hub-btn" data-action="minutes-reset" data-id="minutes-reset"' + (sel.hasManualMinutes() ? "" : " disabled") +
        "><b>Reset to Auto</b><small>" + (sel.hasManualMinutes() ? "Clear your targets" : "All automatic") + "</small></button>" : "") + "</div>" +
      '<p class="rot-note">' + (canSwap
        ? "Each position has 48 minutes. Set the starter&rsquo;s share from " + S.MINUTES_MIN + " to " + S.MINUTES_MAX + "; the bench player gets the rest. Changes apply from your next game."
        : "Minutes this franchise would give its rotation in its next game.") + "</p>" +
      '<div class="lineup lineup-rotation">' + blocks + reserveBlock + "</div>";
  }

  // Build 16: Development. The bank and the latest game on top; then the
  // players who took part in that game, as rows. Tapping one opens their
  // five attributes, each with its price and one +1 button. Everyone
  // else is listed below with the reason they cannot develop.
  function development(franchiseId) {
    var dev = sel.getDevelopment(franchiseId);
    var game = dev.game;
    var last;
    if (!game) {
      last = "No game played yet. Each game pays " + PB.XP.WIN + " XP for a win and " + PB.XP.LOSS + " for a loss.";
    } else {
      var home = game.home === franchiseId;
      var won = home === (game.homeScore > game.awayScore);
      var mine = home ? game.homeScore : game.awayScore, theirs = home ? game.awayScore : game.homeScore;
      last = "Last game: " + (won ? "Won " : "Lost ") + mine + "&ndash;" + theirs + (home ? " vs " : " at ") +
        esc(PB.getFranchise(home ? game.away : game.home).name) + " &middot; " +
        (dev.xp ? "<b>+" + dev.xp + " XP</b>" : "no XP (played before XP was added)");
    }
    var migrated = dev.startRound > 1 && (!game || game.round < dev.startRound);
    if (!dev.eligible.some(function (e) { return e.player.id === devPlayer; })) devPlayer = null;

    function attrs(entry) {
      var p = entry.player;
      var options = sel.getUpgradeOptions(franchiseId, p.id);
      var after = (PB.attributeSum(p) + 1) / PB.ATTRIBUTES_PER_POSITION;
      var tierAfter = PB.tierForOverall(Math.min(after, PB.RATING_MAX));
      var head = entry.left
        ? "OVR <b>" + PB.formatRating(p.currentRating) + "</b> &rarr; <b>" + PB.formatRating(after) + "</b> with the next point" +
          (tierAfter.id !== p.currentTier ? " (" + esc(tierAfter.name) + ")" : "") + " &middot; " + entry.left + " left before potential " + p.potentialRating
        : "At potential " + p.potentialRating + ". No further upgrades.";
      return '<div class="dev-attrs" role="group" aria-label="' + esc(p.name) + ' attributes"><p class="dev-preview">' + head + "</p><ul>" +
        options.map(function (o) {
          var label = o.blocked ? (o.blocked.code === "maxed" ? "Max" : o.blocked.code === "potential" ? "Capped" : o.price + " XP")
            : "+1 &middot; " + o.price + " XP";
          return '<li class="dev-attr"><span class="dev-attr-name">' + esc(o.name) + (o.blocked ? "<small>" + esc(o.blocked.text) + "</small>" : "") + "</span>" +
            '<b class="dev-attr-val">' + o.value + "</b>" +
            '<button type="button" class="dev-up" data-action="dev-up" data-id="dev-up-' + p.id + "-" + o.index + '" data-player="' + p.id +
            '" data-index="' + o.index + '" data-value="' + o.value + '" aria-label="' +
            esc(o.blocked ? o.name + " " + o.value + ": " + o.blocked.text : "Raise " + o.name + " from " + o.value + " to " + (o.value + 1) + " for " + o.price + " XP") + '"' +
            (o.blocked ? " disabled" : "") + ">" + label + "</button></li>";
        }).join("") + "</ul></div>";
    }

    var eligible = dev.eligible.map(function (entry) {
      var p = entry.player;
      var open = p.id === devPlayer;
      var note = (entry.seconds / 60).toFixed(1) + " min \u00b7 " + (entry.left ? entry.left + " left" : "At potential");
      return ui.playerRow(p, { action: "dev-pick", id: "dev-pick-" + p.id, pressed: open, note: note,
        cls: open ? "is-picked" : (entry.left ? "" : "is-capped"), side: ui.infoButton(p) }) + (open ? attrs(entry) : "");
    }).join("");

    var others = dev.others.map(function (entry) {
      return ui.playerRow(entry.player, { note: entry.role.name + " \u00b7 " + entry.reason, cls: "is-dim" });
    }).join("");

    return '<div class="rot-bar dev-bar"><p class="rot-total dev-bank" role="status"><b>' + dev.bank.balance + "</b> XP in the team bank</p>" +
      '<p class="dev-ledger">Earned ' + dev.bank.earned + " &middot; spent " + dev.bank.spent + "</p></div>" +
      '<p class="rot-note">' + last + "</p>" +
      (migrated ? '<p class="rot-note dev-migrated">XP starts with your next game. Games played before this update pay none.</p>' : "") +
      '<p class="rot-note">Spend XP on players who played in your latest game, one attribute point at a time. XP you keep carries over. Each row shows minutes played and the points left before potential.</p>' +
      '<div class="lineup lineup-dev">' +
      '<section class="lineup-group" aria-label="Players who can develop"><h2 class="lineup-head">Played last game<small>' + dev.eligible.length + " players</small></h2>" +
      (dev.eligible.length ? ui.rowHead(true) + eligible
        : '<p class="dev-empty">' + (game && !dev.known ? "Minutes were not recorded for your last game, so no one is eligible until you play again." : "No one yet. Play a game first.") + "</p>") + "</section>" +
      '<section class="lineup-group" aria-label="Players who cannot develop now"><div class="rot-head"><h2 class="lineup-head">Not eligible<small>' + dev.others.length + " players</small></h2>" +
      (dev.others.length ? '<button type="button" class="rot-flip" data-action="dev-others" data-id="dev-others" aria-expanded="' + devOthersOpen + '">' + (devOthersOpen ? "Hide" : "Show") + "</button>" : "") + "</div>" +
      (devOthersOpen && dev.others.length ? ui.rowHead(false) + others : "") + "</section></div>";
  }

  // A franchise's roster as lists, plus how many it has at each position:
  // three lists by role, or five by position, as the view is set. With
  // `canSwap`, each row gets a Swap button.
  function lineup(franchiseId, canSwap, picked) {
    var data = sel.getLineup(franchiseId);
    var pickedRole = picked ? sel.getRole(picked.id).id : null;
    var groups;
    var view = lineupView === "development" && !canSwap ? "role" : lineupView;
    if (view === "rotation" || view === "development") {
      groups = "";
    } else if (view === "position") {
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
    var head = '<div class="count-row"><span class="count-label">Players by position</span>' +
      '<div class="pos-chips">' + ui.countChips(data.counts) + "</div></div>" + viewToggle(canSwap);
    if (view === "rotation") return head + rotation(franchiseId, canSwap, picked);
    if (view === "development") return head + development(franchiseId);
    return head + '<div class="lineup">' + groups + "</div>";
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
      : lineupView === "development"
        ? "Tap a player who played in your last game to see their attributes and upgrade prices."
      : lineupView === "rotation"
        ? "Starters and bench players share the minutes. Reserves do not play; swap one in to use them."
        : "Tap a player for details. Swap moves a player between starter, bench and reserve at their own position.";

    return '<section class="screen screen-team"' + ui.accentStyle(division) + ">" + ui.topBar(null) +
      '<div class="roster-head">' +
      '<span class="roster-art">' + ui.franchiseArt(franchise) + "</span>" +
      "<div>" +
      '<p class="summary-kicker">' + esc(franchise.name) + "</p>" +
      '<h1 class="screen-title" tabindex="-1">My <span class="thin">Team</span> ' + ui.ovrTag(franchise.id) + "</h1>" +
      '<p class="roster-meta">' + esc(division.name) + " Division &middot; " + esc(mode.name) + " &middot; " + esc(ui.seasonLimitLabel(s.seasonLimit)) +
      " &middot; " + sel.getBank(franchise.id).balance + " XP</p>" +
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
      (picked ? "" : ui.nextGamePanel()) +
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
    var value = el.getAttribute("data-value");
    lineupView = value === "position" || value === "rotation" || value === "development" ? value : "role";
    if (lineupView === "development") swapFrom = null;
    ui.render();
  };

  /* ----- Build 16: Development ----- */

  // From a finished game: straight to the Development list on My Team.
  ui.actions["open-develop"] = function () {
    lineupView = "development";
    swapFrom = null;
    sel.openTeam();
  };
  ui.actions["dev-pick"] = function (id, el) {
    var playerId = el.getAttribute("data-player");
    devPlayer = devPlayer === playerId ? null : playerId;
    ui.render();
  };
  ui.actions["dev-others"] = function () {
    devOthersOpen = !devOthersOpen;
    ui.render();
  };
  // One purchase per press. The button carries the value it showed, so a
  // press on a stale button buys nothing, and a second press landing
  // within a quarter of a second of a purchase is taken as a double
  // click and ignored. A purchase is saved at once when the save slot
  // already holds this playthrough.
  ui.actions["dev-up"] = function (id, el) {
    var now = Date.now();
    if (now - devLastBuy < 250) return;
    var done = sel.upgradeAttribute(el.getAttribute("data-player"), +el.getAttribute("data-index"), +el.getAttribute("data-value"));
    if (!done.ok) {
      if (done.code !== "stale") ui.toast(done.text, true);
      return ui.render();
    }
    devLastBuy = now;
    var slot = PB.save.peek();
    if (slot.status === "ok" && slot.summary.playthroughId === sel.get().playthroughId) {
      if (!PB.save.write().ok) ui.toast("The upgrade was made, but it could not be saved on this device. Use Save to try again.", true);
    }
  };

  // Build 15: one minute more or less for the starter at a position.
  ui.actions["minutes-step"] = function (id, el) {
    var positionId = el.getAttribute("data-position");
    var row = sel.getRotation(sel.get().franchiseId).find(function (r) { return r.position.id === positionId; });
    if (row) sel.setStarterMinutes(positionId, row.starterMinutes + (+el.getAttribute("data-delta")));
  };
  ui.actions["minutes-reset"] = function () { sel.resetRotation(); };
  // The starter and the bench player at a position change places. The
  // minute target stays with the starter's slot.
  ui.actions["swap-pair"] = function (id, el) {
    var positionId = el.getAttribute("data-position");
    var row = sel.getRotation(sel.get().franchiseId).find(function (r) { return r.position.id === positionId; });
    if (row) sel.swapRoles(row.starter.id, row.bench.id);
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
