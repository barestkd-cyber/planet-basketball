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
 * It is a display figure only. It is never stored, so a role swap or a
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

  // The average current overall of each role, in PB.ROLES order, or null
  // if the depth chart is not complete.
  PB.roleAverages = function (chart, getPlayer) {
    if (!chart) return null;
    var totals = PB.ROLES.map(function () { return 0; });
    var complete = PB.POSITIONS.every(function (position) {
      var ids = chart[position.id];
      return Array.isArray(ids) && ids.length === PB.ROLES.length && ids.every(function (id, role) {
        var player = getPlayer(id);
        if (!player) return false;
        totals[role] += player.currentRating;
        return true;
      });
    });
    return complete ? totals.map(function (t) { return t / PB.POSITIONS.length; }) : null;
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
