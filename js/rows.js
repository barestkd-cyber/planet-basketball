/*
 * Planet Basketball — the player row (V0.12.1).
 *
 * The one compact row used wherever players are listed: the revealed
 * candidates, the cut screen, My Team, opposing rosters and the Trade
 * Block. It shows a portrait, position, name, current overall, potential and seasons
 * left, with the two ratings in their tier colors. The full player card
 * is kept for the pack reveal and the player profile.
 *
 * A row is one button. What tapping it does is up to the screen: it opens
 * the profile on rosters, marks a cut on the cut screen and adds to the
 * offer on the Trade Block. A screen can put one small button beside the
 * row for a second action.
 *
 * Display only: reads player records, changes nothing.
 */
(function () {
  "use strict";
  var PB = window.PB;
  var ui = PB.ui;
  var esc = ui.esc;

  // The column labels above a list of rows. `side` is true when the rows
  // below have a button beside them, so the columns line up.
  ui.rowHead = function (side) {
    return '<div class="prow-line prow-head' + (side ? " has-side" : "") + '" aria-hidden="true">' +
      '<div class="prow-cols"><span></span><span>Pos</span><span>Player</span><span>OVR</span><span>POT</span><span>YRS</span></div>' +
      (side ? "<span></span>" : "") + "</div>";
  };

  // One player row.
  //   action   data-action of the row itself (default "profile")
  //   id       data-id of the row (default "row-<player id>")
  //   pressed  true/false for a row that selects; leave out otherwise
  //   cls      extra class names for the row
  //   note     short plain text under the name
  //   noteCls  class for that note
  //   side     HTML of a button to sit beside the row
  ui.playerRow = function (player, opts) {
    opts = opts || {};
    var tier = PB.getTier(player.currentTier);
    var potential = PB.getTier(player.potentialTier);
    var selects = typeof opts.pressed === "boolean";
    var label = player.name + ", " + PB.getPosition(player.position).name + ", overall " + PB.formatRating(player.currentRating) +
      ", potential " + player.potentialRating + ", " + player.seasonsLeft + (player.seasonsLeft === 1 ? " season left" : " seasons left") +
      (opts.note ? ", " + opts.note : "") + (selects ? "" : ", view details");
    return '<div class="prow-line' + (opts.side ? " has-side" : "") + '">' +
      '<button type="button" class="prow prow-cols' + (opts.cls ? " " + opts.cls : "") + '" data-action="' + (opts.action || "profile") +
      '" data-id="' + (opts.id || "row-" + player.id) + '" data-player="' + player.id + '"' +
      (selects ? ' aria-pressed="' + opts.pressed + '"' : "") + ' aria-label="' + esc(label) + '">' +
      '<span class="prow-face">' + PB.playerPortrait(player, "head") + "</span>" +
      '<span class="prow-pos">' + esc(player.position) + "</span>" +
      '<span class="prow-name"><b>' + esc(player.name) + "</b>" +
      (opts.note ? '<small' + (opts.noteCls ? ' class="' + opts.noteCls + '"' : "") + ">" + esc(opts.note) + "</small>" : "") + "</span>" +
      '<span class="prow-num tier-' + tier.id + '" title="' + esc(tier.name) + '">' + PB.formatRating(player.currentRating) + "</span>" +
      '<span class="prow-num prow-pot tier-' + potential.id + '" title="' + esc(potential.name) + ' potential">' + player.potentialRating + "</span>" +
      '<span class="prow-num prow-yrs">' + player.seasonsLeft + "</span>" +
      "</button>" + (opts.side || "") + "</div>";
  };

  // The small button beside a row that opens the player's profile, for
  // lists where tapping the row itself selects the player.
  ui.infoButton = function (player) {
    return '<button type="button" class="prow-side" data-action="profile" data-id="info-' + player.id +
      '" data-player="' + player.id + '" aria-label="' + esc(player.name) + ', view details">Info</button>';
  };

  // How many players a team has at each position, as five chips. `counts`
  // is [{ position, count }]. A position below the minimum is marked as a
  // problem, one at the minimum as thin, and one with five or more as
  // crowded. `was` (optional, same order) adds an arrow from an old count.
  ui.countChips = function (counts, was) {
    return counts.map(function (c, i) {
      var cls = c.count < PB.MIN_PER_POSITION ? " is-under" : c.count === PB.MIN_PER_POSITION ? " is-thin" : c.count >= 5 ? " is-crowded" : "";
      var before = was && was[i] !== c.count ? '<s>' + was[i] + "</s>" : "";
      return '<span class="pos-chip' + cls + (before ? " is-changed" : "") + '"><b>' + esc(c.position.id) + "</b> " + before + c.count + "</span>";
    }).join("");
  };
})();
