/*
 * Planet Basketball — save game (Build 12).
 *
 * One save slot, kept in this browser's localStorage under a key of the
 * game's own. A save is the whole playthrough state as it stands: mode
 * and franchise, the 17 founding candidates and which cards were opened,
 * cuts, every franchise's players and depth chart, the name registry, the
 * 1,230-game schedule, and the record of trade decisions. Nothing in a
 * save is rebuilt by the generators when it is loaded; PB.selection.load
 * accepts it only if everything comes back exactly as saved.
 *
 * A save lives on the device and browser that made it. It is not synced
 * anywhere, and clearing the site's data removes it.
 *
 * No UI here; see save-ui.js. Every function reports failure by return
 * value and never throws.
 */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});
  var KEY = "planet-basketball.save";
  // Schema 2 (V0.12.1) allows two to seven players at a position. A
  // schema 1 save, with three at every position, is a valid schema 2 save
  // as it stands, so it is read without being changed.
  // Schema 3 (Build 14) adds game results to the schedule. Saves from
  // schemas 1 and 2 have none and are read without being changed.
  // Schema 4 (Build 15) adds the user's minute targets, and results that
  // hold ten-player rotations and seconds played. Older saves have
  // neither; their games keep the results they have.
  // Schema 5 (Build 16) adds team XP banks and the ledger of attribute
  // upgrades. Older saves have neither: their banks start empty and XP
  // begins with the next game played.
  var SCHEMA = 6;
  var READABLE = [1, 2, 3, 4, 5, 6];

  // What the game is doing, in words, from the screen it is on.
  function phaseOf(state) {
    if (state.rosterConfirmed) {
      var games = state.schedule && Array.isArray(state.schedule.games) ? state.schedule.games : [];
      var played = 0;
      games.forEach(function (g) { if (g && g.status === "final" && g.round > played) played = g.round; });
      if (!played) return "Preseason";
      return played >= PB.GAMES_PER_SEASON ? "Regular season complete" : "Regular season, " + played + " of " + PB.GAMES_PER_SEASON + " games played";
    }
    if (state.screen === "cuts") return "Roster cuts";
    return "Founding draw";
  }

  function storage() {
    try { return window.localStorage || null; } catch (e) { return null; }
  }

  function readRaw() {
    var store = storage();
    if (!store) return { raw: null, blocked: true };
    try { return { raw: store.getItem(KEY), blocked: false }; } catch (e) { return { raw: null, blocked: true }; }
  }

  // Parses the stored save without loading it. Returns null if there is
  // none, or { ok: false } if it cannot be understood.
  function parse(raw) {
    if (raw === null || raw === undefined) return null;
    try {
      var data = JSON.parse(raw);
      var st = data && data.state;
      if (!data || data.app !== "planet-basketball" || READABLE.indexOf(data.schema) === -1 || !st || typeof st !== "object" ||
          !PB.getFranchise(st.franchiseId) || !PB.getMode(st.modeId) || !Array.isArray(st.foundingPool)) {
        return { ok: false };
      }
      return { ok: true, data: data };
    } catch (e) {
      return { ok: false };
    }
  }

  PB.save = {
    KEY: KEY,
    SCHEMA: SCHEMA,

    // True if this browser will let the page keep a save at all.
    available: function () {
      return !readRaw().blocked;
    },

    // What is in the slot, without loading it:
    //   { status: "none" | "ok" | "invalid", summary, state }
    // summary: { franchiseId, modeId, season, phase, savedAt, playthroughId }.
    peek: function () {
      var parsed = parse(readRaw().raw);
      if (!parsed) return { status: "none" };
      if (!parsed.ok) return { status: "invalid" };
      var st = parsed.data.state;
      return {
        status: "ok",
        state: st,
        summary: {
          franchiseId: st.franchiseId,
          modeId: st.modeId,
          season: st.schedule && st.schedule.season ? st.schedule.season : 1,
          phase: phaseOf(st),
          savedAt: typeof parsed.data.savedAt === "string" ? parsed.data.savedAt : null,
          playthroughId: st.playthroughId || null
        }
      };
    },

    // Writes the game in play to the slot, replacing what was there.
    // Reports success only after reading the save back and finding it
    // identical. Returns { ok } or { ok: false, reason: "blocked" | "full"
    // | "nothing" }. A failed write leaves the earlier save in place.
    write: function () {
      var state = PB.selection.get();
      if (!state.foundingPool) return { ok: false, reason: "nothing" };
      var store = storage();
      if (!store) return { ok: false, reason: "blocked" };
      var copy = JSON.parse(JSON.stringify(state));
      copy.tradeResult = null;  // a passing notice, not progress
      if (copy.screen === "game") { copy.screen = "schedule"; copy.gameId = null; }
      var text = JSON.stringify({ app: "planet-basketball", schema: SCHEMA, savedAt: new Date().toISOString(), state: copy });
      var earlier = null;
      try {
        earlier = store.getItem(KEY);
        store.setItem(KEY, text);
        if (store.getItem(KEY) !== text) throw new Error("not stored");
        return { ok: true };
      } catch (e) {
        // Put back whatever was there, if the browser took it away.
        try { if (earlier !== null && store.getItem(KEY) !== earlier) store.setItem(KEY, earlier); } catch (e2) { /* nothing more to do */ }
        var full = e && (e.name === "QuotaExceededError" || e.name === "NS_ERROR_DOM_QUOTA_REACHED" || e.code === 22);
        return { ok: false, reason: full ? "full" : "blocked" };
      }
    },

    // Loads the saved game in place of the one in play. The stored save is
    // never changed or removed by loading, whether it works or not.
    // Returns { ok } or { ok: false, reason: "none" | "invalid" }.
    load: function () {
      var slot = PB.save.peek();
      if (slot.status === "none") return { ok: false, reason: "none" };
      if (slot.status !== "ok" || !PB.selection.load(slot.state)) return { ok: false, reason: "invalid" };
      return { ok: true };
    },

    // True if the game in play has nothing the save does not.
    isSaved: function () {
      var slot = PB.save.peek();
      return slot.status === "ok" && PB.selection.sameProgressAs(slot.state);
    }
  };
})();
