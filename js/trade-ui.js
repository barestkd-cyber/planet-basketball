/*
 * Planet Basketball — Trade Block (Build 11).
 *
 * Two views on one screen: a list of the 29 other franchises, then, with
 * one chosen, both rosters side by side as compact rows. Tapping a row adds
 * that player to the offer or takes them out; Info opens the usual player
 * profile. Players may be of any positions, as long as both teams end with
 * 15 players and at least two at each position. The panel
 * above the rosters says whether the offer is legal and how the other team
 * is likely to answer, and the bar at the bottom submits it.
 *
 * All rules, values and the decision itself live in trade.js and state.js.
 * This file only shows them. Nothing is rolled by drawing the screen: the
 * outlook is worked out from the formula, and the CPU's answer is rolled
 * only when the offer is submitted.
 *
 * Also adds the trade result notice to My Team (ui.tradeNotice).
 *
 * Not implemented, by design: salaries, draft picks, counteroffers, trade
 * listings, CPU-to-CPU trades.
 */
(function () {
  "use strict";
  var PB = window.PB;
  var ui = PB.ui;
  var sel = PB.selection;
  var esc = ui.esc;

  function names(ids) {
    return ids.map(function (id) { return esc(PB.getPlayer(id).name); }).join(", ");
  }

  /* ---------- Choosing a franchise ---------- */

  function partnerList(s) {
    var divisions = PB.DIVISIONS.map(function (division) {
      var teams = PB.getFranchisesIn(division.id).filter(function (f) { return f.id !== s.franchiseId; }).map(function (franchise) {
        return '<button type="button" class="league-team" data-action="trade-partner" data-id="' + franchise.id + '">' +
          '<span class="league-team-art">' + ui.franchiseArt(franchise) + "</span>" +
          '<span class="league-team-name">' + esc(franchise.name) + "</span>" + ui.ovrTag(franchise.id) + "</button>";
      }).join("");
      return '<section class="league-div"' + ui.accentStyle(division) + ' aria-label="' + esc(division.name) + ' Division">' +
        '<h2 class="league-div-head"><span class="league-div-art">' + ui.divisionArt(division) + "</span>" +
        "<span>" + esc(division.name) + ' <span class="thin">Division</span></span></h2>' +
        '<div class="league-teams">' + teams + "</div></section>";
    }).join("");

    return '<section class="screen screen-trade"' + ui.accentStyle(PB.getDivision(s.divisionId)) + ">" + ui.topBar("My Team") +
      '<h1 class="screen-title" tabindex="-1">Trade <span class="thin">Block</span></h1>' +
      '<p class="screen-sub">Choose a franchise to make an offer to.</p>' +
      '<div class="league-divs">' + divisions + "</div></section>";
  }

  /* ---------- Building an offer ---------- */

  function side(title, franchise, rows, pickedIds, verb) {
    var list = "";
    rows.forEach(function (group) {
      group.slots.forEach(function (entry) {
        var picked = pickedIds.indexOf(entry.player.id) !== -1;
        list += ui.playerRow(entry.player, { action: "trade-toggle", id: entry.player.id, pressed: picked,
          cls: picked ? "is-picked" : "", note: picked ? verb : entry.role.name, noteCls: picked ? "prow-flag" : "",
          side: ui.infoButton(entry.player) });
      });
    });
    return '<section class="trade-side" aria-label="' + esc(franchise.name) + ' roster">' +
      '<h2 class="trade-side-head"><span class="trade-side-art">' + ui.franchiseArt(franchise) + "</span>" +
      "<span><small>" + title + "</small>" + esc(franchise.name) + "</span>" + ui.ovrTag(franchise.id) +
      '<span class="trade-count">' + pickedIds.length + "</span></h2>" +
      ui.rowHead(true) + list + "</section>";
  }

  // The offer panel: each team's players by position after the trade, what
  // is wrong with the offer, or the likely answer.
  function offerPanel(s, partner, preview) {
    var check = preview.check;
    function counts(key) {
      return ui.countChips(check.positions.map(function (p) { return { position: p.position, count: p[key] }; }),
        check.positions.map(function (p) { return p[key + "Was"]; }));
    }

    var cls = "";
    var message;
    if (s.tradeResult && !s.tradeResult.accepted) {
      cls = " is-blocked";
      message = "<b>Offer rejected.</b> The " + esc(partner.name) + " turned it down. No player has moved. Change the offer to try again.";
    } else if (!check.valid) {
      cls = s.tradeGive.length && s.tradeGet.length ? " is-blocked" : "";
      message = check.problems.map(esc).join(" ");
    } else if (preview.previous && !preview.previous.accepted) {
      cls = " is-blocked";
      message = "The " + esc(partner.name) + " already turned this exact offer down. Change it to ask again.";
    } else {
      cls = " is-ready";
      message = "Both teams keep 15 players with at least two at every position. Likely answer from the " + esc(partner.name) + ": <b>" +
        esc(preview.outlook.name) + "</b>. This is an estimate, not a promise.";
    }

    return '<div class="pos-strip trade-panel' + cls + '">' +
      (check.positions.length ? '<div class="count-row"><span class="count-label">You after</span><div class="pos-chips">' + counts("user") + "</div></div>" +
        '<div class="count-row"><span class="count-label">' + esc(partner.name) + ' after</span><div class="pos-chips">' + counts("cpu") + "</div></div>" : "") +
      '<p class="pos-msg" role="status">' + message + "</p>" +
      (s.tradeGive.length || s.tradeGet.length ? '<p class="trade-offer"><span><b>You send</b> ' + (names(s.tradeGive) || "nobody yet") +
        "</span><span><b>You get</b> " + (names(s.tradeGet) || "nobody yet") + "</span>" +
        '<button type="button" class="text-btn" data-action="trade-clear" data-id="trade-clear">Clear offer</button></p>' : "") +
      "</div>";
  }

  function offerBar(s, preview) {
    var blocked = preview.previous && !preview.previous.accepted;
    var ready = preview.check.valid && !blocked;
    var label = s.tradeGive.length || s.tradeGet.length ? s.tradeGive.length + " for " + s.tradeGet.length : "No offer yet";
    var value = !preview.check.valid ? (s.tradeGive.length && s.tradeGet.length ? "Not a legal offer" : "Choose players")
      : blocked ? "Already rejected" : preview.outlook.name;
    return '<div class="confirm-bar">' +
      '<p class="confirm-status" aria-live="polite"><span class="confirm-label">' + esc(label) + "</span><strong>" + esc(value) + "</strong></p>" +
      '<button type="button" class="confirm-btn" data-action="trade-submit" data-id="trade-submit"' + (ready ? "" : " disabled") + ">Propose trade</button></div>";
  }

  function offerScreen(s) {
    var partner = PB.getFranchise(s.tradeFranchiseId);
    var mine = PB.getFranchise(s.franchiseId);
    var preview = sel.getTradePreview();
    return '<section class="screen screen-trade has-bar"' + ui.accentStyle(PB.getDivision(s.divisionId)) + ">" + ui.topBar("Trade Block") +
      '<h1 class="screen-title" tabindex="-1">Trade <span class="thin">Block</span></h1>' +
      '<p class="screen-sub">Offer to the <b>' + esc(partner.name) + "</b>. Tap players on both rosters to build it.</p>" +
      offerPanel(s, partner, preview) +
      '<div class="trade-cols">' +
      side("You send", mine, sel.getFranchiseChart(mine.id), s.tradeGive, "Sending") +
      side("You get", partner, sel.getFranchiseChart(partner.id), s.tradeGet, "Getting") +
      "</div>" + offerBar(s, preview) + "</section>";
  }

  ui.screens.trade = function (s) {
    return s.tradeFranchiseId ? offerScreen(s) : partnerList(s);
  };

  // Shown at the top of My Team after a trade goes through.
  ui.tradeNotice = function (s) {
    var r = s.tradeResult;
    if (!r || !r.accepted) return "";
    return '<div class="trade-note" role="status"><p><b>Trade accepted.</b> The ' + esc(PB.getFranchise(r.franchiseId).name) +
      " sent you " + names(r.get) + ". You sent " + names(r.give) +
      ". Open starter and bench places went to the strongest player available; everyone else is a reserve. Use Swap to rearrange.</p>" +
      '<button type="button" class="text-btn" data-action="trade-dismiss" data-id="trade-dismiss">Dismiss</button></div>';
  };

  ui.actions["open-trade"] = function (id, el) { sel.openTrade(el.getAttribute("data-franchise")); };
  ui.actions["trade-partner"] = function (id) { sel.openTrade(id); };
  ui.actions["trade-toggle"] = function (id) { sel.toggleTradePlayer(id); };
  ui.actions["trade-clear"] = function () { sel.clearTradeOffer(); };
  ui.actions["trade-submit"] = function () { sel.submitTrade(); };
  ui.actions["trade-dismiss"] = function () { sel.dismissTradeResult(); };
})();
