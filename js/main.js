/*
 * Planet Basketball — boot. Loaded last, after every screen is registered.
 */
(function () {
  "use strict";
  var sel = window.PB.selection;

  // When hosted as a Claude artifact, keep the current playthrough across
  // page republishes. Elsewhere this is a no-op and state is session-only.
  var hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(function () { return sel.get(); });
  if (hot && hot.ready) hot.ready(function (saved) { sel.restore(saved); });
  else sel.restore(hot && hot.data);
})();
