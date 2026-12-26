/*
 * Planet Basketball — playing and viewing games (Build 14).
 *
 *   - Sim Next Game: plays the next round and opens the user's game with
 *     its final score.
 *   - Watch Game: plays the next round in exactly the same way, then
 *     reveals the user's game one event at a time. The result exists
 *     before the first event is shown; skipping, leaving or watching again
 *     cannot change it.
 *   - The game screen: score, scoring by period, who played and for how
 *     long, and the play-by-play with substitutions, for any finished
 *     game opened from a schedule. A game played before Build 15 shows
 *     its starting fives; its minutes were not recorded.
 *
 * A round is saved as soon as it is played, so a refresh can neither lose
 * a result nor replay a game. Saving over a different playthrough asks
 * first, as the Save button does.
 *
 * Not implemented, by design: box scores, player statistics,
 * substitutions, standings, playoffs.
 */
(function () {
  "use strict";
  var PB = window.PB;
  var ui = PB.ui;
  var sel = PB.selection;
  var esc = ui.esc;

  var SPEEDS = [{ id: "slow", label: "Slow", ms: 900 }, { id: "normal", label: "Normal", ms: 350 }, { id: "fast", label: "Fast", ms: 70 }];
  var speedId = "normal";
  var FEED_LENGTH = 14;       // events on screen while watching

  // The game being revealed, if any: { gameId, shown }. View state only.
  var watch = null;
  var timer = null;
  // The log of the game on screen: { gameId, events } or { gameId, missing }.
  var loaded = null;

  function stopTimer() {
    if (timer) clearInterval(timer);
    timer = null;
  }
  function stopWatch() {
    stopTimer();
    watch = null;
  }
  function startTimer() {
    stopTimer();
    var speed = SPEEDS.find(function (x) { return x.id === speedId; });
    timer = setInterval(function () {
      if (!watch || !loaded || !loaded.events) return;
      watch.shown++;
      if (watch.shown >= loaded.events.length) stopWatch();
      ui.render();
    }, speed.ms);
  }

  // Leaving the game screen ends a viewing; the result is unaffected.
  sel.subscribe(function (s) {
    if (s.screen !== "game" || (watch && watch.gameId !== s.gameId)) stopWatch();
    if (s.screen !== "game") loaded = null;
  });

  /* ---------- Playing the next round ---------- */

  var WHY = {
    blocked: "The round was played, but this browser is not letting the page store data, so it is not saved. If you are in a private window or an embedded preview, open the game at its own web address.",
    full: "The round was played, but this browser's storage for the site is full, so it is not saved. Free up site data, then use Save.",
    nothing: "There is nothing to save yet."
  };

  function playNow(watchIt) {
    var s = sel.get();
    var mine = sel.getNextGame(s.franchiseId);
    if (!mine) return;
    var playthroughId = s.playthroughId;
    stopWatch();
    loaded = null;
    if (watchIt) watch = { gameId: mine.id, shown: 0 };
    var played = sel.playNextRound(function (round, logs) {
      // Kept for this session at once; written to the device in the background.
      PB.gameLogs.store(playthroughId, round, logs);
    });
    if (!played) return stopWatch();
    var result = PB.save.write();
    if (!result.ok) ui.toast(WHY[result.reason] || WHY.blocked, true);
    if (watchIt) startTimer();
  }

  // Plays the next round, asking first if saving it would replace a
  // different playthrough's save.
  function play(watchIt) {
    var slot = PB.save.peek();
    var mine = sel.get().playthroughId;
    if (slot.status === "ok" && slot.summary.playthroughId !== mine) {
      var other = PB.getFranchise(slot.summary.franchiseId).name + ", " + PB.getMode(slot.summary.modeId).name;
      ui.ask("Replace saved game?", "Games are saved as they are played. Your saved game (" + other + ") will be replaced by this one. There is only one save slot.",
        "Replace and play", function () { playNow(watchIt); });
    } else if (slot.status === "invalid") {
      ui.ask("Replace saved game?", "Games are saved as they are played. There is a saved game here that this version cannot read; playing will replace it.",
        "Replace and play", function () { playNow(watchIt); });
    } else {
      playNow(watchIt);
    }
  }

  ui.actions["sim-next"] = function () { play(false); };
  ui.actions["watch-next"] = function () { play(true); };
  ui.actions["watch-skip"] = function () { stopWatch(); ui.render(); };
  ui.actions["watch-again"] = function () {
    var s = sel.get();
    watch = { gameId: s.gameId, shown: 0 };
    startTimer();
    ui.render();
  };
  ui.actions["watch-speed"] = function (id, el) {
    speedId = el.getAttribute("data-speed");
    if (watch) startTimer();
    ui.render();
  };

  /* ---------- The game screen ---------- */

  function eventsOf(game) {
    if (loaded && loaded.gameId === game.id) return loaded;
    var playthroughId = sel.get().playthroughId;
    var have = PB.gameLogs.peek(playthroughId, game);
    if (have) {
      var events = PB.decodeGameLog(have, game.result);
      loaded = events ? { gameId: game.id, events: events } : { gameId: game.id, missing: true };
      return loaded;
    }
    loaded = { gameId: game.id, loading: true };
    PB.gameLogs.find(playthroughId, game).then(function (found) {
      if (!loaded || loaded.gameId !== game.id) return;
      var decoded = found.log ? PB.decodeGameLog(found.log, game.result) : null;
      loaded = decoded ? { gameId: game.id, events: decoded } : { gameId: game.id, missing: true };
      if (sel.get().screen === "game" && sel.get().gameId === game.id) ui.render();
    });
    return loaded;
  }

  function periodLabel(n) {
    return n <= PB.SIM.QUARTERS ? "Q" + n : "OT" + (n - PB.SIM.QUARTERS > 1 ? n - PB.SIM.QUARTERS : "");
  }
  function periodName(n) {
    var ot = n - PB.SIM.QUARTERS;
    return ot <= 0 ? ["First", "Second", "Third", "Fourth"][n - 1] + " quarter" : ot === 1 ? "Overtime" : "Overtime " + ot;
  }

  var SHOT_WORDS = { three: "three-pointer", mid: "midrange jumper", inside: "shot inside" };

  function nameOf(id) {
    var player = PB.getPlayer(id);
    return player ? player.name : "Player";
  }

  // "7:32" left in the period, from simulated minutes gone.
  function clockLeft(e) {
    if (typeof e.clock !== "number") return "";
    var seconds = Math.max(0, Math.round(((e.period <= PB.SIM.QUARTERS ? PB.SIM.QUARTER_MINUTES : PB.SIM.OT_MINUTES) - e.clock) * 60));
    var s = seconds % 60;
    return Math.floor(seconds / 60) + ":" + (s < 10 ? "0" : "") + s;
  }

  // "34.2" minutes from whole seconds.
  function minutesText(seconds) { return (seconds / 60).toFixed(1); }

  function describe(e) {
    var who = "<b>" + esc(nameOf(e.playerId)) + "</b>";
    if (e.type === "sub") return '<span class="pbp-sub">' + e.position + "</span> " + who + " in for " + esc(nameOf(e.outId));
    if (e.type === "turnover") return who + " turns the ball over";
    if (e.type === "rebound") return who + " " + e.reboundType + " rebound";
    if (e.type === "foul") {
      var made = e.points, count = e.freeThrows.length;
      return who + " is fouled on a " + SHOT_WORDS[e.shotType] + " and makes " + made + " of " + count + " free throws";
    }
    return who + (e.made ? " makes a " : " misses a ") + SHOT_WORDS[e.shotType] +
      (e.assistId ? ' <span class="pbp-assist">assist ' + esc(nameOf(e.assistId)) + "</span>" : "");
  }

  function eventLine(e, game) {
    var teamId = e.type === "rebound" && e.reboundType === "defensive" ? (e.offense === "home" ? game.away : game.home) : game[e.offense];
    var team = PB.getFranchise(teamId);
    var left = clockLeft(e);
    return '<li class="pbp' + (e.points ? " is-score" : "") + (e.type === "sub" ? " is-sub" : "") + (teamId === game.home ? " is-home" : " is-away") + '">' +
      '<span class="pbp-team">' + ui.franchiseArt(team) + "</span>" +
      '<span class="pbp-text">' + (left ? '<span class="pbp-clock">' + left + "</span> " : "") + describe(e) + "</span>" +
      '<span class="pbp-score">' + (e.points ? "<small>+" + e.points + "</small> " + e.awayScore + "&ndash;" + e.homeScore : "") + "</span></li>";
  }

  function teamBlock(franchise, score, won, live, side) {
    return '<div class="gs-team ' + side + (won ? " is-winner" : "") + '">' +
      '<span class="gs-art">' + ui.franchiseArt(franchise) + "</span>" +
      '<span class="gs-name"><small>' + (side === "is-home" ? "Home" : "Away") + "</small>" + esc(franchise.name) + "</span>" +
      '<b class="gs-score"' + (live ? ' aria-live="off"' : "") + ">" + score + "</b></div>";
  }

  function periodTable(game, home, away) {
    var periods = game.result.periods;
    var head = periods.map(function (p, i) { return "<th>" + periodLabel(i + 1) + "</th>"; }).join("");
    function row(franchise, index, total) {
      return "<tr><th>" + esc(franchise.name) + "</th>" + periods.map(function (p) { return "<td>" + p[index] + "</td>"; }).join("") +
        '<td class="gs-total">' + total + "</td></tr>";
    }
    return '<div class="gs-table-wrap"><table class="gs-table"><caption class="sr-only">Scoring by period</caption>' +
      "<thead><tr><th></th>" + head + "<th>T</th></tr></thead><tbody>" +
      row(away, 1, game.awayScore) + row(home, 0, game.homeScore) + "</tbody></table></div>";
  }

  // Who played. A Build 15 game lists both players at each position with
  // the minutes they played; an earlier game lists its starting five.
  function fives(game, home, away) {
    var timed = PB.hasGameMinutes(game);
    function list(franchise, side) {
      var rows;
      if (timed) {
        rows = PB.POSITIONS.map(function (position, i) {
          return [i, i + 5].map(function (k) {
            return '<li class="' + (k < 5 ? "is-starter" : "is-bench") + '"><span>' + (k < 5 ? position.id : "") + "</span>" +
              '<span class="gs-who">' + esc(nameOf(side.players[k][0])) + "</span><b>" + minutesText(side.seconds[k]) + "</b></li>";
          }).join("");
        }).join("");
      } else {
        rows = side.map(function (entry, i) {
          return "<li><span>" + PB.POSITIONS[i].id + '</span><span class="gs-who">' + esc(nameOf(entry[0])) + "</span></li>";
        }).join("");
      }
      return '<div class="gs-five"><h3>' + esc(franchise.name) + (timed ? "<small>Min</small>" : "") + "</h3><ul>" + rows + "</ul></div>";
    }
    return '<div class="gs-fives">' + list(away, game.result.away) + list(home, game.result.home) + "</div>" +
      (timed ? "" : '<p class="sched-key">This game was played before rotations were added: the five starters played throughout, and minutes were not recorded.</p>');
  }

  // Build 16: what this game paid the user's franchise, and for their
  // latest game the bank and the way into Development.
  function xpPanel(game, franchiseId) {
    if (!PB.hasGameMinutes(game) && !sel.getGameXp(game, franchiseId)) return "";
    var xp = sel.getGameXp(game, franchiseId);
    var won = (game.home === franchiseId) === (game.homeScore > game.awayScore);
    var dev = sel.getDevelopment(franchiseId);
    var latest = dev.game && dev.game.id === game.id;
    var earned = xp ? "<b>+" + xp + " XP</b> for the " + (won ? "win" : "loss")
      : "No XP: this game was played before XP was added";
    if (!latest) return '<div class="xp-panel"><p class="xp-line">' + earned + "</p></div>";
    return '<div class="xp-panel is-latest"><div><p class="xp-line">' + earned + "</p>" +
      '<p class="xp-bank">Team bank <b>' + dev.bank.balance + " XP</b> &middot; " + dev.eligible.length + " players can develop</p></div>" +
      '<button type="button" class="hub-btn" data-action="open-develop" data-id="open-develop"><b>Develop Players</b><small>Optional</small></button></div>';
  }

  function speedButtons() {
    return '<span class="seg" role="group" aria-label="Speed">' + SPEEDS.map(function (x) {
      return '<button type="button" class="seg-btn" data-action="watch-speed" data-id="speed-' + x.id + '" data-speed="' + x.id +
        '" aria-pressed="' + (x.id === speedId) + '">' + x.label + "</button>";
    }).join("") + "</span>";
  }

  function gameScreen(s) {
    var game = sel.getGame(s.gameId);
    var home = PB.getFranchise(game.home), away = PB.getFranchise(game.away);
    var mine = game.home === s.franchiseId || game.away === s.franchiseId;
    var division = PB.getDivision(PB.getFranchise(mine ? s.franchiseId : game.home).divisionId);
    var data = eventsOf(game);
    var watching = !!(watch && watch.gameId === game.id && data.events);
    var body, status, homeScore = game.homeScore, awayScore = game.awayScore;

    if (watching) {
      var shown = data.events.slice(0, watch.shown);
      var last = shown[shown.length - 1];
      homeScore = last ? last.homeScore : 0;
      awayScore = last ? last.awayScore : 0;
      status = last ? periodName(last.period) + (clockLeft(last) ? " &middot; " + clockLeft(last) : "") : "Tip-off";
      var feed = shown.slice(-FEED_LENGTH).reverse();
      body = '<div class="watch-tools"><span class="seg-group"><span class="seg-label">Speed</span>' + speedButtons() + "</span>" +
        '<button type="button" class="hub-btn" data-action="watch-skip" data-id="watch-skip"><b>Skip to end</b><small>Same result</small></button></div>' +
        '<ol class="pbp-list is-live" aria-label="Play-by-play, latest first">' +
        (feed.length ? feed.map(function (e) { return eventLine(e, game); }).join("") : '<li class="pbp-wait">The game is about to start.</li>') + "</ol>";
    } else {
      var ot = ui.overtimeLabel(game);
      status = "Final" + (ot ? " &middot; " + ot : "");
      var log;
      if (data.events) {
        var byPeriod = [];
        data.events.forEach(function (e) { (byPeriod[e.period - 1] = byPeriod[e.period - 1] || []).push(e); });
        log = byPeriod.map(function (list, i) {
          return '<details class="pbp-period"><summary>' + periodName(i + 1) + " <small>" + game.result.periods[i][1] + "&ndash;" + game.result.periods[i][0] +
            " &middot; " + list.length + " events</small></summary><ol class=\"pbp-list\">" +
            list.map(function (e) { return eventLine(e, game); }).join("") + "</ol></details>";
        }).join("");
        log = '<div class="watch-tools"><button type="button" class="hub-btn" data-action="watch-again" data-id="watch-again"><b>Watch from the start</b><small>Same game, same result</small></button></div>' + log;
      } else if (data.loading) {
        log = '<p class="sched-key">Loading the play-by-play&hellip;</p>';
      } else {
        log = '<p class="sched-key">The play-by-play for this game is not stored on this device. The result is unaffected.</p>';
      }
      body = periodTable(game, home, away) + (mine ? xpPanel(game, s.franchiseId) : "") + '<h2 class="section-label">' + (PB.hasGameMinutes(game) ? "Minutes played" : "Starting fives") + "</h2>" + fives(game, home, away) +
        '<h2 class="section-label">Play-by-play</h2>' + log;
    }

    var decided = !watching;
    return '<section class="screen screen-game"' + ui.accentStyle(division) + ">" + ui.topBar("Schedule") +
      '<p class="summary-kicker">Game ' + game.round + " of " + PB.GAMES_PER_SEASON + " &middot; Regular season</p>" +
      '<h1 class="screen-title gs-title" tabindex="-1">' + esc(away.name) + ' <span class="thin">at</span> ' + esc(home.name) + "</h1>" +
      '<div class="gs-board">' +
      teamBlock(away, awayScore, decided && game.awayScore > game.homeScore, watching, "is-away") +
      '<span class="gs-status" role="status">' + status + "</span>" +
      teamBlock(home, homeScore, decided && game.homeScore > game.awayScore, watching, "is-home") +
      "</div>" + body +
      (mine && !watching ? ui.nextGamePanel() : "") +
      "</section>";
  }

  ui.screens.game = gameScreen;
})();
