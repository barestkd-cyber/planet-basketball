/*
 * Planet Basketball — Save Game and Continue Game (Build 12).
 *
 *   - Save, in the top bar of every screen once a playthrough has started.
 *   - Save & Exit, on My Team: saves, then returns to the home screen.
 *   - Continue Game, on the home screen when there is a save.
 *
 * Saving over a different playthrough, and leaving a game with unsaved
 * progress, both ask first. Starting a new game never touches the save;
 * only saving does. All storage work is in save.js.
 */
(function () {
  "use strict";
  var PB = window.PB;
  var ui = PB.ui;
  var sel = PB.selection;
  var esc = ui.esc;

  /* ---------- Small pieces: a passing message and a yes/no question ---------- */

  var toastTimer = null;
  function toast(message, isError) {
    var el = document.querySelector(".toast");
    if (!el) {
      el = document.createElement("div");
      document.body.appendChild(el);
    }
    el.className = "toast" + (isError ? " is-error" : "");
    el.setAttribute("role", isError ? "alert" : "status");
    el.textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.remove(); }, isError ? 9000 : 3500);
  }
  ui.toast = toast;

  function closeDialog() {
    var open = document.querySelector(".dialog");
    if (open) open.remove();
  }

  // Asks a question the game cannot answer for the user.
  function ask(title, body, yesLabel, onYes) {
    closeDialog();
    var returnTo = document.activeElement;
    var el = document.createElement("div");
    el.className = "dialog";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", title);
    el.innerHTML = '<div class="dialog-box"><h2>' + esc(title) + "</h2><p>" + esc(body) + "</p>" +
      '<div class="dialog-actions"><button type="button" class="dialog-no">Cancel</button>' +
      '<button type="button" class="dialog-yes">' + esc(yesLabel) + "</button></div></div>";
    function close() {
      el.remove();
      if (returnTo && document.contains(returnTo)) returnTo.focus({ preventScroll: true });
    }
    el.addEventListener("click", function (event) {
      if (event.target.closest(".dialog-yes")) { close(); onYes(); }
      else if (event.target.closest(".dialog-no") || event.target === el) close();
    });
    el.addEventListener("keydown", function (event) { if (event.key === "Escape") close(); });
    document.body.appendChild(el);
    el.querySelector(".dialog-no").focus({ preventScroll: true });
  }

  ui.ask = ask;

  function savedWhen(iso) {
    var when = iso ? new Date(iso) : null;
    if (!when || isNaN(when.getTime())) return "";
    return when.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
  }

  function describe(summary) {
    return PB.getFranchise(summary.franchiseId).name + ", " + PB.getMode(summary.modeId).name;
  }

  /* ---------- Saving ---------- */

  var WHY = {
    blocked: "Could not save. This browser is not letting the page store data here. If you are in a private window or an embedded preview, open the game at its own web address and try again.",
    full: "Could not save. This browser's storage for the site is full. Free up site data and try again. Your earlier save is untouched.",
    nothing: "There is nothing to save yet."
  };

  function writeNow(then) {
    var result = PB.save.write();
    if (!result.ok) return toast(WHY[result.reason] || WHY.blocked, true);
    toast("Game saved on this device.");
    if (then) then();
  }

  // Saves, asking first if the slot holds a different playthrough.
  function save(then) {
    var slot = PB.save.peek();
    var mine = sel.get().playthroughId;
    if (slot.status === "ok" && slot.summary.playthroughId !== mine) {
      ask("Replace saved game?", "Your saved game (" + describe(slot.summary) + ") will be replaced by this one. There is only one save slot.",
        "Replace save", function () { writeNow(then); });
    } else if (slot.status === "invalid") {
      ask("Replace saved game?", "There is a saved game here that this version cannot read. Saving now will replace it.",
        "Replace save", function () { writeNow(then); });
    } else {
      writeNow(then);
    }
  }

  ui.actions["save-game"] = function () { save(null); };
  ui.actions["save-exit"] = function () { save(function () { sel.newPlaythrough(); }); };

  // Leaving for the home screen without saving.
  ui.leaveGame = function () {
    if (!sel.get().foundingPool || PB.save.isSaved()) return sel.newPlaythrough();
    ask("Leave without saving?", "Progress since your last save will be lost. Use Save first to keep it.",
      "Leave game", function () { sel.newPlaythrough(); });
  };

  /* ---------- Continue Game, on the home screen ---------- */

  ui.continuePanel = function () {
    var slot = PB.save.peek();
    if (slot.status === "none") return "";
    if (slot.status === "invalid") {
      return '<div class="continue is-bad"><div class="continue-info"><h2>Saved game unreadable</h2>' +
        "<p>A saved game was found on this device but this version cannot read it. It has been left as it is. " +
        "Saving a new game will replace it.</p></div></div>";
    }
    var m = slot.summary;
    var franchise = PB.getFranchise(m.franchiseId);
    var mode = PB.getMode(m.modeId);
    var when = savedWhen(m.savedAt);
    return '<div class="continue"' + ui.accentStyle(PB.getDivision(franchise.divisionId)) + '><div class="continue-row">' +
      '<span class="continue-art">' + ui.franchiseArt(franchise) + "</span>" +
      '<div class="continue-info"><h2>' + esc(franchise.name) + "</h2>" +
      "<p><b>" + esc(mode.name) + "</b> &middot; Season " + m.season + (mode.seasonLimit === null ? "" : " of " + mode.seasonLimit) +
      " &middot; " + esc(m.phase) + (when ? "<br>Saved " + esc(when) : "") + "</p></div>" +
      '<button type="button" class="confirm-btn" data-action="continue-game" data-id="continue-game">Continue Game</button></div>' +
      '<p class="continue-note">Saved in this browser on this device only. Clearing the site&rsquo;s data removes it. ' +
      "Starting a new game keeps this save until you save the new one.</p></div>";
  };

  ui.actions["continue-game"] = function () {
    var result = PB.save.load();
    if (!result.ok) {
      toast("This saved game could not be loaded. It has been left untouched.", true);
      ui.render();
    }
  };
})();
