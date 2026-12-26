/*
 * Planet Basketball — stored game event logs (Build 14).
 *
 * Every game's play-by-play is kept as one compact string (see sim.js).
 * A full season is about a megabyte of them, too much to carry inside the
 * localStorage save, so they live in this browser's IndexedDB: one record
 * per round, holding that round's 15 logs.
 *
 * The save itself (save.js) is still the one logical save slot and holds
 * every result: scores, period totals, lineups and seed. Logs belong to
 * the playthrough in that slot; logs of any other playthrough are removed
 * when a round is stored.
 *
 * If a log cannot be stored or found (private window, embedded preview,
 * cleared site data), it is replayed from the game's stored seed and
 * lineups, and used only if that reproduces the stored score exactly.
 * Results never depend on this store.
 *
 * Reports failure by return value and never throws.
 */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});
  var DB_NAME = "planet-basketball";
  var STORE = "rounds";

  var memory = {};        // gameId -> log, for the playthrough in play
  var memoryOf = null;    // the playthrough those belong to
  var opening = null;

  function open() {
    if (opening) return opening;
    opening = new Promise(function (resolve) {
      try {
        if (!window.indexedDB) return resolve(null);
        var request = window.indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = function () {
          var store = request.result.createObjectStore(STORE, { keyPath: "key" });
          store.createIndex("playthroughId", "playthroughId", { unique: false });
        };
        request.onsuccess = function () { resolve(request.result); };
        request.onerror = function () { resolve(null); };
        request.onblocked = function () { resolve(null); };
      } catch (e) {
        resolve(null);
      }
    });
    return opening;
  }

  function useMemoryOf(playthroughId) {
    if (memoryOf !== playthroughId) {
      memory = {};
      memoryOf = playthroughId;
    }
  }

  PB.gameLogs = {
    // Keeps a round's logs to hand for this session.
    remember: function (playthroughId, logs) {
      useMemoryOf(playthroughId);
      for (var id in logs) memory[id] = logs[id];
    },

    // Stores a round's logs on this device, and removes the logs of any
    // other playthrough. Resolves true if they were stored.
    store: function (playthroughId, round, logs) {
      PB.gameLogs.remember(playthroughId, logs);
      return open().then(function (db) {
        if (!db) return false;
        return new Promise(function (resolve) {
          try {
            var tx = db.transaction(STORE, "readwrite");
            var store = tx.objectStore(STORE);
            store.put({ key: playthroughId + ":" + round, playthroughId: playthroughId, round: round, logs: logs });
            var cursor = store.openCursor();
            cursor.onsuccess = function () {
              var at = cursor.result;
              if (!at) return;
              if (at.value.playthroughId !== playthroughId) at.delete();
              at.continue();
            };
            tx.oncomplete = function () { resolve(true); };
            tx.onerror = tx.onabort = function () { resolve(false); };
          } catch (e) {
            resolve(false);
          }
        });
      });
    },

    // The log of a finished game, if it is to hand right now.
    peek: function (playthroughId, game) {
      useMemoryOf(playthroughId);
      return memory[game.id] || null;
    },

    // Finds a finished game's log: this session's copy, then the stored
    // round, then a replay from the game's seed and lineups. Resolves
    // { log, source: "memory" | "stored" | "replayed" } or { log: null }.
    find: function (playthroughId, game) {
      var have = PB.gameLogs.peek(playthroughId, game);
      if (have) return Promise.resolve({ log: have, source: "memory" });
      function replay() {
        var log = PB.regenerateGameLog(game);
        if (log && memoryOf === playthroughId) memory[game.id] = log;
        return log ? { log: log, source: "replayed" } : { log: null };
      }
      return open().then(function (db) {
        if (!db) return replay();
        return new Promise(function (resolve) {
          try {
            var request = db.transaction(STORE, "readonly").objectStore(STORE).get(playthroughId + ":" + game.round);
            request.onsuccess = function () {
              var record = request.result;
              var log = record && record.logs && typeof record.logs[game.id] === "string" ? record.logs[game.id] : null;
              // A stored log is trusted only if it adds up to the stored score.
              var events = log && PB.decodeGameLog(log, game.result);
              var last = events && events[events.length - 1];
              if (last && last.homeScore === game.homeScore && last.awayScore === game.awayScore) {
                if (memoryOf === playthroughId) for (var id in record.logs) memory[id] = record.logs[id];
                resolve({ log: log, source: "stored" });
              } else {
                resolve(replay());
              }
            };
            request.onerror = function () { resolve(replay()); };
          } catch (e) {
            resolve(replay());
          }
        });
      });
    }
  };
})();
