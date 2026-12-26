/*
 * Planet Basketball — team overall (Build 12).
 *
 * One number for a franchise, worked out from the current overall of the
 * players in each role of its depth chart:
 *
 *   Team OVR = round(starter average x 0.60
 *                  + bench average   x 0.30
 *                  + reserve average x 0.10)
 *
 * The reserve average is over the five reserves, whatever positions they
 * play. It is a display figure only. It is never stored, so a role swap or a
 * trade changes it the next time it is read, and it plays no part in
 * trade values. The same sum is used for the user and every CPU franchise.
 * The weights are provisional and decide nothing about game results.
 *
 * Pure logic, no UI and no state. See tests/team-rating.test.js.
 */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});

  PB.TEAM_OVR_WEIGHTS = [0.60, 0.30, 0.10];  // in PB.ROLES order: starter, bench, reserve

  // The average current overall of the five starters, the five bench
  // players and the five reserves, in that order, or null if the depth
  // chart is not a complete roster. Which positions the reserves play
  // makes no difference.
  PB.roleAverages = function (chart, getPlayer) {
    if (!PB.isRosterChart(chart)) return null;
    var totals = [0, 0, 0];
    var complete = PB.POSITIONS.every(function (position) {
      return chart[position.id].every(function (id, i) {
        var player = getPlayer(id);
        if (!player) return false;
        totals[Math.min(i, 2)] += player.currentRating;
        return true;
      });
    });
    var sizes = [PB.POSITIONS.length, PB.POSITIONS.length, PB.RESERVE_COUNT];
    return complete ? totals.map(function (t, i) { return t / sizes[i]; }) : null;
  };

  // A franchise's Team OVR from its depth chart, or null without a
  // complete one.
  PB.teamOverall = function (chart, getPlayer) {
    var averages = PB.roleAverages(chart, getPlayer);
    if (!averages) return null;
    var total = 0;
    averages.forEach(function (average, role) { total += average * PB.TEAM_OVR_WEIGHTS[role]; });
    // Guard against 75.49999999 style float noise before rounding.
    return Math.round(Math.round(total * 1e6) / 1e6);
  };
})();
