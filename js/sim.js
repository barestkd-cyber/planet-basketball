/*
 * Planet Basketball — possession-by-possession game simulation
 * (Build 14; rotations, minutes and fatigue from Build 15).
 *
 * A game is played one possession at a time. Every point comes from a
 * recorded made field goal or free throw; nothing here looks at Team OVR,
 * potential or seasons left, and no final score is ever invented.
 *
 * Build 15: each team plays its ten-player rotation, the starter and the
 * bench player at each position. A simulated clock is attached to the
 * possessions, each position follows a substitution plan built from its
 * minute target, and a player's skills drop while they are tired. Only
 * the five players on the court take part in a possession.
 *
 *   PB.SIM                    every tunable weight and coefficient
 *   PB.autoStarterMinutes(starterOVR, benchOVR)
 *   PB.simRoster(chart, get, targets)   a team's rotation as a snapshot:
 *                             { players: [[playerId, [5 attributes]] x 10],
 *                               minutes: [5 starter targets] }
 *                             players are the starters in PG, SG, SF, PF,
 *                             C order, then the bench in the same order
 *   PB.simulateGame(setup)    plays one game; returns scores, period
 *                             totals, seconds played and the event log
 *   PB.decodeGameLog(log, sides)   the log as ordered, structured events
 *   PB.gameSeed(playthroughId, gameId)
 *
 * Two engine versions live here. Version 1 (Build 14) plays five starters
 * for the whole game; it is kept unchanged so that games already played
 * can still be replayed exactly, and for comparison. Version 2 is used for
 * every new game. PB.simLineup(chart, get) makes a version 1 lineup.
 *
 * The numbers in PB.SIM are the documents' INITIAL TUNING DEFAULTS, not
 * approved competitive balance. Change them there and nowhere else. If a
 * change alters what a seed produces, raise PB.SIM.VERSION and keep the
 * old behaviour reachable: stored games keep the version that made them.
 *
 * Pure logic: no UI, no state, no storage. The same setup always produces
 * the same game. See tests/sim.test.js, tests/rotation.test.js and
 * tools/sim-balance.js.
 */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});

  PB.SIM = {
    VERSION: 2,

    // Possessions per team: regulation and each overtime period.
    PACE_MIN: 90, PACE_MAX: 110,
    OT_PACE_MIN: 8, OT_PACE_MAX: 10,
    QUARTERS: 4,

    // Natural tendencies by position. `initiator` and `shooter` are
    // relative weights; three/mid/inside are the shares of that
    // position's shots.
    TENDENCIES: {
      PG: { initiator: 38, shooter: 22, three: 35, mid: 40, inside: 25 },
      SG: { initiator: 26, shooter: 24, three: 50, mid: 25, inside: 25 },
      SF: { initiator: 20, shooter: 22, three: 35, mid: 25, inside: 40 },
      PF: { initiator: 9,  shooter: 17, three: 5,  mid: 35, inside: 60 },
      C:  { initiator: 7,  shooter: 15, three: 0,  mid: 8,  inside: 92 }
    },

    // A weight is multiplied by BASE + skill / DIVISOR, so a better
    // scorer shoots more, a better rebounder rebounds more and a better
    // passer is likelier to be the one passing.
    SKILL_FACTOR_BASE: 0.5, SKILL_FACTOR_DIVISOR: 140,

    // Stand-ins where a position has no attribute for something.
    NEUTRAL: 65,
    PF_THREE_PENALTY: 8,        // PF three = Midrange Shooting - 8
    C_MID_PENALTY: 10,          // C midrange = Inside Scoring - 10
    C_DOMINANCE_SHARE: 0.2,     // C inside, interior defense, rebounds: 80% skill, 20% Dominance
    PROXY_MIN: 50, PROXY_MAX: 99,

    // Turnover: base + slope * (defense perimeter - offense control).
    TURNOVER_BASE: 0.13, TURNOVER_SLOPE: 0.0018, TURNOVER_MIN: 0.07, TURNOVER_MAX: 0.24,

    // Share of shot attempts that become a shooting foul instead.
    SHOOTING_FOUL: 0.10,

    // Free throw: base + slope * (skill - pivot).
    FT_BASE: 0.75, FT_SLOPE: 0.003, FT_MIN: 0.55, FT_MAX: 0.90,

    // Field goal: base[type] + skill slope * (skill - pivot)
    //                        - defense slope * (defense - pivot).
    MAKE_BASE: { three: 0.34, mid: 0.43, inside: 0.56 },
    MAKE_SKILL_SLOPE: 0.0035, MAKE_DEFENSE_SLOPE: 0.0025, MAKE_MIN: 0.12, MAKE_MAX: 0.82,
    PIVOT: 70,

    // Offensive rebound: base + slope * (offense strength - defense strength).
    OREB_BASE: 0.24, OREB_SLOPE: 0.003, OREB_MIN: 0.12, OREB_MAX: 0.38,
    REBOUND_WEIGHTS: { PG: 7, SG: 9, SF: 19, PF: 30, C: 35 },

    // Assist on a made field goal: who is considered, then whether it counts.
    ASSIST_WEIGHTS: { PG: 40, SG: 25, SF: 20, PF: 8, C: 7 },
    ASSIST_BASE: 0.55, ASSIST_SLOPE: 0.003, ASSIST_MIN: 0.35, ASSIST_MAX: 0.75,

    /* ----- Build 15: the simulated clock, minutes and fatigue ----- */

    QUARTER_MINUTES: 12, OT_MINUTES: 5,

    // Regulation minute targets. The starter's target is set; the bench
    // player at that position gets the rest of the 48.
    MINUTES_MIN: 12, MINUTES_MAX: 36,
    // Automatic target: BASE + SLOPE * (starter OVR - bench OVR), rounded.
    MINUTES_BASE: 32, MINUTES_OVR_SLOPE: 0.5,

    // In each half the starter plays this share of their half-game
    // minutes, then the bench player plays theirs, then the starter
    // finishes. Different shares stop all five changing at once.
    STAGGER: { PG: 0.35, SG: 0.42, SF: 0.50, PF: 0.58, C: 0.65 },

    // Fatigue, in simulated minutes. Load rises by GAIN a minute on the
    // court and falls by RECOVERY a minute off it, between 0 and LOAD_MAX.
    // penalty = LOAD_SLOPE * (load - FREE_LOAD) + MINUTES_SLOPE *
    // (minutes played - FREE_MINUTES), each part never below zero, capped
    // at PENALTY_MAX. It is taken off the player's skills for that
    // possession, which never drop below SKILL_MIN.
    FATIGUE_GAIN: 1, FATIGUE_RECOVERY: 1.75, FATIGUE_LOAD_MAX: 30,
    FATIGUE_FREE_LOAD: 5, FATIGUE_LOAD_SLOPE: 0.4,
    FATIGUE_FREE_MINUTES: 30, FATIGUE_MINUTES_SLOPE: 0.25,
    FATIGUE_PENALTY_MAX: 10, FATIGUE_HALFTIME_REST: 5, FATIGUE_SKILL_MIN: 50
  };

  PB.SHOT_TYPES = ["three", "mid", "inside"];
  PB.SHOT_POINTS = { three: 3, mid: 2, inside: 2 };
  var ORDER = ["PG", "SG", "SF", "PF", "C"];

  function clamp(x, lo, hi) { return x < lo ? lo : x > hi ? hi : x; }
  function mean() {
    var sum = 0;
    for (var i = 0; i < arguments.length; i++) sum += arguments[i];
    return sum / arguments.length;
  }

  /* ---------- Random numbers ---------- */

  // A seed for one fixture. The same fixture of the same playthrough
  // always gets the same seed, so a game cannot be rerolled by replaying.
  PB.gameSeed = function (playthroughId, gameId) {
    var text = String(playthroughId) + ":" + String(gameId);
    var h = 2166136261;
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };

  function seeded(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- Lineups ---------- */

  // The five starters of a depth chart as they are right now. The copy is
  // what the game is played with and what is stored with its result, so
  // later trades or development cannot change a game already played.
  PB.simLineup = function (chart, getPlayer) {
    return ORDER.map(function (position) {
      var player = getPlayer(chart[position][0]);
      return [player.id, player.attributes.slice()];
    });
  };

  PB.isSimLineup = function (lineup) {
    return Array.isArray(lineup) && lineup.length === 5 && lineup.every(function (entry) {
      return Array.isArray(entry) && entry.length === 2 && typeof entry[0] === "string" && Array.isArray(entry[1]) &&
        entry[1].length === 5 && entry[1].every(function (v) { return typeof v === "number" && v >= 0 && v <= 100; });
    });
  };

  // The starter's regulation minutes at a position when nobody has set
  // them: more for a starter who is better than their backup. Uses
  // current OVR only.
  PB.autoStarterMinutes = function (starterOVR, benchOVR) {
    var S = PB.SIM;
    return clamp(Math.round(S.MINUTES_BASE + S.MINUTES_OVR_SLOPE * (starterOVR - benchOVR)), S.MINUTES_MIN, S.MINUTES_MAX);
  };

  // A whole number of minutes inside the allowed range, or null.
  PB.validStarterMinutes = function (n) {
    return typeof n === "number" && Math.floor(n) === n && n >= PB.SIM.MINUTES_MIN && n <= PB.SIM.MINUTES_MAX ? n : null;
  };

  // A team's ten-player rotation as it is right now: the starter and the
  // bench player at each position, with the starter's minute target.
  // `targets` (optional) is { PG: minutes or null, ... }; a position
  // without a valid target gets the automatic one. Reserves are not part
  // of it: they do not play.
  PB.simRoster = function (chart, getPlayer, targets) {
    var starters = [], bench = [], minutes = [];
    ORDER.forEach(function (position) {
      var a = getPlayer(chart[position][0]);
      var b = getPlayer(chart[position][1]);
      starters.push([a.id, a.attributes.slice()]);
      bench.push([b.id, b.attributes.slice()]);
      var set = targets ? PB.validStarterMinutes(targets[position]) : null;
      minutes.push(set === null ? PB.autoStarterMinutes(a.currentRating, b.currentRating) : set);
    });
    return { players: starters.concat(bench), minutes: minutes };
  };

  function isEntry(entry) {
    return Array.isArray(entry) && entry.length === 2 && typeof entry[0] === "string" && Array.isArray(entry[1]) &&
      entry[1].length === 5 && entry[1].every(function (v) { return typeof v === "number" && v >= 0 && v <= 100; });
  }

  PB.isSimRoster = function (roster) {
    return !!roster && !Array.isArray(roster) && Array.isArray(roster.players) && roster.players.length === 10 &&
      roster.players.every(isEntry) && Array.isArray(roster.minutes) && roster.minutes.length === 5 &&
      roster.minutes.every(function (m) { return PB.validStarterMinutes(m) !== null; });
  };

  // Simulation-only values for one player, worked out from their five
  // stored attributes. Nothing here is saved on the player.
  PB.simProfile = function (position, a) {
    var S = PB.SIM;
    function proxy(v) { return clamp(v, S.PROXY_MIN, S.PROXY_MAX); }
    var dom = S.C_DOMINANCE_SHARE;
    var p;
    if (position === "PG") {
      // Handles, Passing, Shooting, Perimeter Defense, Floor General
      p = { three: a[2], mid: a[2], inside: mean(a[0], a[2]), control: mean(a[0], a[1], a[4]), pass: mean(a[1], a[4]),
        ft: a[2], perimeter: a[3], oreb: S.NEUTRAL, dreb: S.NEUTRAL };
    } else if (position === "SG") {
      // Three-Point Shooting, Midrange Shooting, Slashing, Playmaking, Perimeter Defense
      p = { three: a[0], mid: a[1], inside: a[2], control: a[3], pass: a[3],
        ft: a[1], perimeter: a[4], oreb: S.NEUTRAL, dreb: S.NEUTRAL };
    } else if (position === "SF") {
      // Slashing, Shooting, Perimeter Defense, Rebounding, Playmaking
      p = { three: a[1], mid: a[1], inside: a[0], control: a[4], pass: a[4],
        ft: a[1], perimeter: a[2], oreb: a[3], dreb: a[3] };
    } else if (position === "PF") {
      // Interior Defense, Inside Scoring, Offensive Rebounding, Defensive Rebounding, Midrange Shooting
      p = { three: proxy(a[4] - S.PF_THREE_PENALTY), mid: a[4], inside: a[1], control: S.NEUTRAL, pass: S.NEUTRAL,
        ft: a[4], interior: a[0], oreb: a[2], dreb: a[3] };
    } else {
      // Interior Defense, Inside Scoring, Offensive Rebounding, Defensive Rebounding, Dominance
      p = { three: S.PROXY_MIN, mid: proxy(a[1] - S.C_MID_PENALTY), inside: (1 - dom) * a[1] + dom * a[4],
        control: S.NEUTRAL, pass: S.NEUTRAL, ft: a[1], interior: (1 - dom) * a[0] + dom * a[4],
        oreb: (1 - dom) * a[2] + dom * a[4], dreb: (1 - dom) * a[3] + dom * a[4] };
    }
    var t = S.TENDENCIES[position];
    p.scoring = (t.three * p.three + t.mid * p.mid + t.inside * p.inside) / (t.three + t.mid + t.inside);
    return p;
  };

  function factor(skill) { return PB.SIM.SKILL_FACTOR_BASE + skill / PB.SIM.SKILL_FACTOR_DIVISOR; }

  /* ---------- Fatigue (Build 15) ---------- */

  // How many rating points a player is down right now.
  PB.simFatiguePenalty = function (load, minutesPlayed) {
    var S = PB.SIM;
    return clamp(S.FATIGUE_LOAD_SLOPE * Math.max(0, load - S.FATIGUE_FREE_LOAD) +
      S.FATIGUE_MINUTES_SLOPE * Math.max(0, minutesPlayed - S.FATIGUE_FREE_MINUTES), 0, S.FATIGUE_PENALTY_MAX);
  };

  // The skills a tired player loses. The neutral stand-ins (a guard's
  // rebounding, a big man's ball control and passing) stay neutral.
  var FATIGUED = {
    PG: ["three", "mid", "inside", "control", "pass", "ft", "perimeter"],
    SG: ["three", "mid", "inside", "control", "pass", "ft", "perimeter"],
    SF: ["three", "mid", "inside", "control", "pass", "ft", "perimeter", "oreb", "dreb"],
    PF: ["three", "mid", "inside", "ft", "interior", "oreb", "dreb"],
    C: ["mid", "inside", "ft", "interior", "oreb", "dreb"]
  };

  // A player's profile for one possession: the stored one with the
  // penalty taken off each real skill, once. Never raises a skill and
  // never takes one below FATIGUE_SKILL_MIN. The stored profile and the
  // player's attributes are not touched.
  PB.simEffective = function (position, base, penalty) {
    var S = PB.SIM;
    var p = {};
    for (var key in base) p[key] = base[key];
    if (penalty > 0) {
      FATIGUED[position].forEach(function (k) {
        p[k] = Math.min(base[k], Math.max(S.FATIGUE_SKILL_MIN, base[k] - penalty));
      });
      var t = S.TENDENCIES[position];
      p.scoring = (t.three * p.three + t.mid * p.mid + t.inside * p.inside) / (t.three + t.mid + t.inside);
    }
    return p;
  };

  // Everything about one side that the possession loop reads.
  function buildTeam(lineup, offset) {
    return teamOf(lineup.map(function (entry, i) {
      var profile = PB.simProfile(ORDER[i], entry[1]);
      profile.index = offset + i;
      profile.position = ORDER[i];
      return profile;
    }));
  }

  // The same, from five profiles in position order, each with its
  // `index` (the digit it is logged as) and `position`.
  function teamOf(players) {
    var S = PB.SIM;
    function weights(fn) { return players.map(fn); }
    function strength(key) {
      var total = 0, sum = 0;
      players.forEach(function (p) {
        var w = S.REBOUND_WEIGHTS[p.position];
        total += w;
        sum += w * p[key];
      });
      return sum / total;
    }
    return {
      players: players,
      initiatorWeights: weights(function (p) { return S.TENDENCIES[p.position].initiator; }),
      shooterWeights: weights(function (p) { return S.TENDENCIES[p.position].shooter * factor(p.scoring); }),
      orebWeights: weights(function (p) { return S.REBOUND_WEIGHTS[p.position] * factor(p.oreb); }),
      drebWeights: weights(function (p) { return S.REBOUND_WEIGHTS[p.position] * factor(p.dreb); }),
      assistWeights: weights(function (p) { return S.ASSIST_WEIGHTS[p.position] * factor(p.pass); }),
      control: mean(players[0].control, players[1].control, players[2].control),
      perimeter: mean(players[0].perimeter, players[1].perimeter, players[2].perimeter),
      interior: mean(players[3].interior, players[4].interior),
      orebStrength: strength("oreb"),
      drebStrength: strength("dreb")
    };
  }

  // The team-level ratings the formulas compare, for tests and tuning.
  PB.simTeamRatings = function (lineup) {
    var t = buildTeam(Array.isArray(lineup) ? lineup : lineup.players.slice(0, 5), 0);
    return { control: t.control, perimeter: t.perimeter, interior: t.interior, orebStrength: t.orebStrength, drebStrength: t.drebStrength };
  };

  /* ---------- The probability formulas ---------- */

  PB.simOdds = {
    turnover: function (offenseControl, defensePerimeter) {
      var S = PB.SIM;
      return clamp(S.TURNOVER_BASE + S.TURNOVER_SLOPE * (defensePerimeter - offenseControl), S.TURNOVER_MIN, S.TURNOVER_MAX);
    },
    freeThrow: function (ftSkill) {
      var S = PB.SIM;
      return clamp(S.FT_BASE + S.FT_SLOPE * (ftSkill - S.PIVOT), S.FT_MIN, S.FT_MAX);
    },
    make: function (shotType, shotSkill, defense) {
      var S = PB.SIM;
      return clamp(S.MAKE_BASE[shotType] + S.MAKE_SKILL_SLOPE * (shotSkill - S.PIVOT) - S.MAKE_DEFENSE_SLOPE * (defense - S.PIVOT),
        S.MAKE_MIN, S.MAKE_MAX);
    },
    offensiveRebound: function (offenseStrength, defenseStrength) {
      var S = PB.SIM;
      return clamp(S.OREB_BASE + S.OREB_SLOPE * (offenseStrength - defenseStrength), S.OREB_MIN, S.OREB_MAX);
    },
    assist: function (passSkill) {
      var S = PB.SIM;
      return clamp(S.ASSIST_BASE + S.ASSIST_SLOPE * (passSkill - S.PIVOT), S.ASSIST_MIN, S.ASSIST_MAX);
    }
  };

  /* ---------- The compact event log ----------
   *
   * One string per game. Players are a single digit: 0-4 are the home
   * team's PG, SG, SF, PF and C, 5-9 the away team's. In a version 1 game
   * those are always the starters. In a version 2 game the digit is the
   * position, and the player is whoever is on the court there: the
   * starter until a substitution, then the bench player, and so on.
   * Periods are separated by "|". Within a period the events simply
   * follow one another:
   *
   *   S<p>              (version 2) substitution at position p: the other
   *                     of that position's two players comes on. Only
   *                     ever between possessions
   *   T<p>              turnover by player p; ends the possession
   *   <s><p>x           missed field goal; s is a (three), b (mid), c (inside)
   *   <s><p>m           made field goal, unassisted; ends the possession
   *   <s><p><q>         made field goal assisted by player q; ends it
   *   f<s><p><r...>     shooting foul on an s attempt by p, then one
   *                     character per free throw: 1 made, 0 missed. A trip
   *                     whose last free throw is made ends the possession
   *   o<p> / d<p>       offensive / defensive rebound by player p; a
   *                     defensive rebound ends the possession
   *
   * The team on offense is the team of the shooter or ball handler, a
   * possession's number is its place in the game, and the simulated clock
   * follows from how many possessions the period has, so none of those is
   * stored. The opening lineup is the starters; every later lineup follows
   * from the substitutions.
   */

  var SHOT_CODE = { three: "a", mid: "b", inside: "c" };
  var CODE_SHOT = { a: "three", b: "mid", c: "inside" };

  // Turns a stored log back into ordered events. `sides` is
  // { home, away } as stored with the result: two version 1 lineups or
  // two version 2 rosters. Each event:
  //   { period, possession, offense: "home" | "away", type, playerId,
  //     shotType, made, assistId, freeThrows: [true/false], reboundType,
  //     points, homeScore, awayScore }
  // type is "turnover", "shot", "foul", "rebound" or, in a version 2
  // game, "sub": { position, playerId (coming on), outId (going off) },
  // where `offense` is the team making the change and `possession` the
  // one about to start. points is what the event added; homeScore and
  // awayScore are the totals after it. Version 2 events also carry
  // `clock`: simulated minutes gone in the period when their possession
  // began. Returns null if the log is not well formed.
  PB.decodeGameLog = function (log, sides) {
    if (typeof log !== "string" || !sides || !sides.home || !sides.away) return null;
    var rotations = !Array.isArray(sides.home);
    if (rotations !== !Array.isArray(sides.away)) return null;
    var S = PB.SIM;
    var homeList = rotations ? sides.home.players : sides.home;
    var awayList = rotations ? sides.away.players : sides.away;
    function idsOf(from) {
      return homeList.slice(from, from + 5).concat(awayList.slice(from, from + 5)).map(function (entry) { return entry[0]; });
    }
    var ids = idsOf(0);                       // who is on the court, by digit
    var resting = rotations ? idsOf(5) : null;
    var events = [];
    var score = { home: 0, away: 0 };
    var possession = 0;
    var open = false;       // inside a possession that an offensive rebound kept alive
    var bad = false;
    function side(index) { return index < 5 ? "home" : "away"; }
    function digit(ch) {
      var n = ch >= "0" && ch <= "9" ? +ch : -1;
      if (n < 0) bad = true;
      return n;
    }
    function add(period, offense, event, ends) {
      if (!open) possession++;
      open = !ends;
      score[offense] += event.points || 0;
      event.period = period;
      event.possession = possession;
      event.offense = offense;
      event.points = event.points || 0;
      event.homeScore = score.home;
      event.awayScore = score.away;
      events.push(event);
    }
    log.split("|").forEach(function (text, p) {
      var period = p + 1;
      var i = 0;
      var offense = null;
      var firstEvent = events.length;
      var firstPossession = possession + 1;
      while (i < text.length && !bad) {
        var ch = text[i];
        if (ch === "S") {
          var slot = digit(text[i + 1]);
          if (!rotations || open || slot < 0) { bad = true; break; }
          var off = ids[slot];
          ids[slot] = resting[slot];
          resting[slot] = off;
          events.push({ type: "sub", period: period, possession: possession + 1, offense: side(slot), position: ORDER[slot % 5],
            playerId: ids[slot], outId: off, points: 0, homeScore: score.home, awayScore: score.away });
          i += 2;
        } else if (ch === "T") {
          var who = digit(text[i + 1]);
          offense = side(who);
          add(period, offense, { type: "turnover", playerId: ids[who] }, true);
          i += 2;
        } else if (CODE_SHOT[ch]) {
          var shooter = digit(text[i + 1]);
          var outcome = text[i + 2];
          var type = CODE_SHOT[ch];
          offense = side(shooter);
          if (outcome === "x") {
            add(period, offense, { type: "shot", playerId: ids[shooter], shotType: type, made: false }, false);
          } else {
            var assist = outcome === "m" ? -1 : digit(outcome);
            if (assist >= 0 && (side(assist) !== offense || assist === shooter)) bad = true;
            add(period, offense, { type: "shot", playerId: ids[shooter], shotType: type, made: true,
              assistId: assist >= 0 ? ids[assist] : null, points: PB.SHOT_POINTS[type] }, true);
          }
          i += 3;
        } else if (ch === "f") {
          var foulType = CODE_SHOT[text[i + 1]];
          var fouled = digit(text[i + 2]);
          var count = foulType === "three" ? 3 : 2;
          if (!foulType) { bad = true; break; }
          var throws = [];
          for (var k = 0; k < count; k++) {
            var r = text[i + 3 + k];
            if (r !== "0" && r !== "1") bad = true;
            throws.push(r === "1");
          }
          offense = side(fouled);
          add(period, offense, { type: "foul", playerId: ids[fouled], shotType: foulType, freeThrows: throws,
            points: throws.filter(Boolean).length }, throws[count - 1]);
          i += 3 + count;
        } else if (ch === "o" || ch === "d") {
          var rebounder = digit(text[i + 1]);
          // An offensive rebound goes to the team that shot; a defensive one to the other.
          if (offense === null || (ch === "o") !== (side(rebounder) === offense) || !open) bad = true;
          add(period, offense, { type: "rebound", playerId: ids[rebounder], reboundType: ch === "o" ? "offensive" : "defensive" }, ch === "d");
          i += 2;
        } else {
          bad = true;
        }
      }
      if (open) bad = true;    // a period cannot end mid-possession
      if (rotations && !bad) {
        // The simulated clock: a period's minutes shared equally among its possessions.
        var inPeriod = possession - firstPossession + 1;
        var each = (period <= S.QUARTERS ? S.QUARTER_MINUTES : S.OT_MINUTES) / inPeriod;
        for (var e = firstEvent; e < events.length; e++) events[e].clock = (events[e].possession - firstPossession) * each;
      }
    });
    return bad ? null : events;
  };

  /* ---------- Playing a game ---------- */

  function pickIndex(weights, rng, skip) {
    var total = 0, i;
    for (i = 0; i < weights.length; i++) if (i !== skip) total += weights[i];
    var roll = rng() * total;
    for (i = 0; i < weights.length; i++) {
      if (i === skip) continue;
      roll -= weights[i];
      if (roll < 0) return i;
    }
    return skip === weights.length - 1 ? weights.length - 2 : weights.length - 1;
  }

  // One whole possession for `offense` against `defense` (two teams from
  // teamOf), offensive rebounds included. Returns its log text and the
  // points it scored. Both engine versions resolve a possession this way.
  function runPossession(offense, defense, rng) {
    var S = PB.SIM;
    var text = "", points = 0;
    for (;;) {
      var initiator = offense.players[pickIndex(offense.initiatorWeights, rng)];
      if (rng() < PB.simOdds.turnover(offense.control, defense.perimeter)) {
        return { text: text + "T" + initiator.index, points: points };
      }
      var s = pickIndex(offense.shooterWeights, rng);
      var shooter = offense.players[s];
      var t = S.TENDENCIES[shooter.position];
      var roll = rng() * (t.three + t.mid + t.inside);
      var type = roll < t.three ? "three" : roll < t.three + t.mid ? "mid" : "inside";
      var missed;
      if (rng() < S.SHOOTING_FOUL) {
        var count = type === "three" ? 3 : 2;
        var pFT = PB.simOdds.freeThrow(shooter.ft);
        text += "f" + SHOT_CODE[type] + shooter.index;
        for (var k = 0; k < count; k++) {
          var good = rng() < pFT;
          if (good) points++;
          text += good ? "1" : "0";
          missed = !good;
        }
      } else {
        var defenseRating = type === "inside" ? defense.interior : defense.perimeter;
        if (rng() < PB.simOdds.make(type, shooter[type], defenseRating)) {
          points += PB.SHOT_POINTS[type];
          var a = pickIndex(offense.assistWeights, rng, s);
          var assisted = rng() < PB.simOdds.assist(offense.players[a].pass);
          return { text: text + SHOT_CODE[type] + shooter.index + (assisted ? offense.players[a].index : "m"), points: points };
        }
        text += SHOT_CODE[type] + shooter.index + "x";
        missed = true;
      }
      if (!missed) return { text: text, points: points };
      if (rng() < PB.simOdds.offensiveRebound(offense.orebStrength, defense.drebStrength)) {
        text += "o" + offense.players[pickIndex(offense.orebWeights, rng)].index;
        // Same possession: the offense goes again.
      } else {
        return { text: text + "d" + defense.players[pickIndex(defense.drebWeights, rng)].index, points: points };
      }
    }
  }

  // Version 1 (Build 14): the five starters play every possession.
  //   setup: { seed, home: lineup, away: lineup }
  function simulateStartersOnly(setup) {
    var S = PB.SIM;
    var rng = seeded(setup.seed);
    var teams = { home: buildTeam(setup.home, 0), away: buildTeam(setup.away, 5) };
    var score = { home: 0, away: 0 };
    var periods = [];
    var logs = [];

    function period(perTeam, first) {
      var before = { home: score.home, away: score.away };
      var second = first === "home" ? "away" : "home";
      var current = "";
      for (var i = 0; i < perTeam * 2; i++) {
        var side = i % 2 === 0 ? first : second;
        var played = runPossession(teams[side], teams[side === "home" ? "away" : "home"], rng);
        score[side] += played.points;
        current += played.text;
      }
      periods.push([score.home - before.home, score.away - before.away]);
      logs.push(current);
    }

    var pace = S.PACE_MIN + Math.floor(rng() * (S.PACE_MAX - S.PACE_MIN + 1));
    var first = rng() < 0.5 ? "home" : "away";
    var base = Math.floor(pace / S.QUARTERS);
    var extra = pace - base * S.QUARTERS;
    for (var q = 0; q < S.QUARTERS; q++) {
      period(base + (q < extra ? 1 : 0), first);
      first = first === "home" ? "away" : "home";
    }
    var overtimes = 0;
    while (score.home === score.away) {
      period(S.OT_PACE_MIN + Math.floor(rng() * (S.OT_PACE_MAX - S.OT_PACE_MIN + 1)), first);
      first = first === "home" ? "away" : "home";
      overtimes++;
    }
    return { homeScore: score.home, awayScore: score.away, periods: periods, pace: pace, overtimes: overtimes,
      log: logs.join("|"), version: 1 };
  }

  // Whether the starter should be on the court at a position at game
  // minute `t` of regulation, for a starter target of `target` minutes.
  // Each 24-minute half: starter, then bench, then starter.
  PB.simStarterOn = function (position, target, t) {
    var S = PB.SIM;
    var halfLength = S.QUARTER_MINUTES * S.QUARTERS / 2;
    var half = target / 2;
    var opening = S.STAGGER[position] * half;
    var at = t % halfLength;
    return at < opening || at >= opening + (halfLength - half);
  };

  // Version 2 (Build 15): ten-player rotations, a simulated clock,
  // substitutions and fatigue.
  //   setup: { seed, home: roster, away: roster }
  function simulateRotations(setup) {
    var S = PB.SIM;
    var rng = seeded(setup.seed);
    function makeSide(roster, offset) {
      return {
        offset: offset,
        targets: roster.minutes,
        on: [0, 1, 2, 3, 4],          // index into players of who is on the court at each position
        team: null,
        players: roster.players.map(function (entry, i) {
          return { position: ORDER[i % 5], base: PB.simProfile(ORDER[i % 5], entry[1]),
            ovr: mean.apply(null, entry[1]), load: 0, minutes: 0 };
        })
      };
    }
    var sides = { home: makeSide(setup.home, 0), away: makeSide(setup.away, 5) };
    var both = [sides.home, sides.away];
    var score = { home: 0, away: 0 };
    var periods = [];
    var logs = [];

    function penaltyOf(player) { return PB.simFatiguePenalty(player.load, player.minutes); }

    // Works out the five on the court as they are for this possession.
    function refresh(side) {
      side.team = teamOf(side.on.map(function (index, position) {
        var player = side.players[index];
        var profile = PB.simEffective(player.position, player.base, penaltyOf(player));
        profile.index = side.offset + position;
        profile.position = player.position;
        return profile;
      }));
    }

    function put(side, position, index) {
      if (side.on[position] === index) return "";
      side.on[position] = index;
      return "S" + (side.offset + position);
    }

    // Regulation: follow each position's plan. `t` is the middle of the
    // possession about to be played, which moves each planned change to
    // the nearest possession boundary.
    function planned(t) {
      var text = "";
      both.forEach(function (side) {
        for (var position = 0; position < 5; position++) {
          text += put(side, position, PB.simStarterOn(ORDER[position], side.targets[position], t) ? position : position + 5);
        }
      });
      return text;
    }

    // Overtime: at each position, whichever of the two is better right
    // now, tiredness included; the starter if they are level.
    function bestFive() {
      var text = "";
      both.forEach(function (side) {
        for (var position = 0; position < 5; position++) {
          var starter = side.players[position], bench = side.players[position + 5];
          text += put(side, position, bench.ovr - penaltyOf(bench) > starter.ovr - penaltyOf(starter) ? position + 5 : position);
        }
      });
      return text;
    }

    function tick(dt) {
      both.forEach(function (side) {
        side.players.forEach(function (player, i) {
          if (side.on[i % 5] === i) {
            player.load = Math.min(S.FATIGUE_LOAD_MAX, player.load + S.FATIGUE_GAIN * dt);
            player.minutes += dt;
          } else {
            player.load = Math.max(0, player.load - S.FATIGUE_RECOVERY * dt);
          }
        });
      });
    }

    // `start` is the game minute the period begins at; null in overtime.
    function period(perTeam, first, minutes, start) {
      var before = { home: score.home, away: score.away };
      var second = first === "home" ? "away" : "home";
      var count = perTeam * 2;
      var each = minutes / count;
      var current = "";
      for (var i = 0; i < count; i++) {
        if (start !== null) current += planned(start + (i + 0.5) * each);
        else if (i === 0) current += bestFive();
        refresh(sides.home);
        refresh(sides.away);
        var side = i % 2 === 0 ? first : second;
        var played = runPossession(sides[side].team, sides[side === "home" ? "away" : "home"].team, rng);
        score[side] += played.points;
        current += played.text;
        tick(each);
      }
      periods.push([score.home - before.home, score.away - before.away]);
      logs.push(current);
    }

    var pace = S.PACE_MIN + Math.floor(rng() * (S.PACE_MAX - S.PACE_MIN + 1));
    var first = rng() < 0.5 ? "home" : "away";
    var base = Math.floor(pace / S.QUARTERS);
    var extra = pace - base * S.QUARTERS;
    for (var q = 0; q < S.QUARTERS; q++) {
      period(base + (q < extra ? 1 : 0), first, S.QUARTER_MINUTES, q * S.QUARTER_MINUTES);
      first = first === "home" ? "away" : "home";
      if (q === S.QUARTERS / 2 - 1) {
        both.forEach(function (side) {
          side.players.forEach(function (player) { player.load = Math.max(0, player.load - S.FATIGUE_HALFTIME_REST); });
        });
      }
    }
    var overtimes = 0;
    while (score.home === score.away) {
      period(S.OT_PACE_MIN + Math.floor(rng() * (S.OT_PACE_MAX - S.OT_PACE_MIN + 1)), first, S.OT_MINUTES, null);
      first = first === "home" ? "away" : "home";
      overtimes++;
    }

    // Whole seconds played. The two players at a position share exactly
    // the game's length between them.
    var length = PB.gameSeconds(S.QUARTERS + overtimes);
    function secondsOf(side) {
      var seconds = [];
      for (var position = 0; position < 5; position++) {
        seconds[position] = clamp(Math.round(side.players[position].minutes * 60), 0, length);
        seconds[position + 5] = length - seconds[position];
      }
      return seconds;
    }
    return { homeScore: score.home, awayScore: score.away, periods: periods, pace: pace, overtimes: overtimes,
      log: logs.join("|"), version: 2, seconds: { home: secondsOf(sides.home), away: secondsOf(sides.away) } };
  }

  // The length of a game of `periodCount` periods, in seconds.
  PB.gameSeconds = function (periodCount) {
    var S = PB.SIM;
    return 60 * (S.QUARTERS * S.QUARTER_MINUTES + Math.max(0, periodCount - S.QUARTERS) * S.OT_MINUTES);
  };

  // Plays one game.
  //   setup: { seed, home, away }. Two rosters (PB.simRoster) play a
  //   version 2 game; two five-player lineups (PB.simLineup) a version 1.
  // Returns { homeScore, awayScore, periods: [[home, away], ...], pace,
  //   overtimes, log, version }, and for version 2 also
  //   seconds: { home: [10], away: [10] }, whole seconds played by each
  //   player in roster order. periods has four quarters, then one entry
  //   per overtime. `log` is the compact event log described above.
  PB.simulateGame = function (setup) {
    return Array.isArray(setup.home) ? simulateStartersOnly(setup) : simulateRotations(setup);
  };

  /* ---------- Results on a fixture ---------- */

  PB.GAME_FINAL = "final";

  // What is stored on a fixture once it is played:
  //   game.status = "final", game.homeScore, game.awayScore, and
  //   game.result = { periods, pace, seed, version, home, away }
  // In a version 2 result, home and away are the rosters that played,
  // each with `seconds`: [10] whole seconds played, in roster order.
  // In a version 1 result (played before Build 15) they are the two
  // five-player lineups, and minutes were not recorded.
  // The event log is stored separately (game-logs.js); with the seed and
  // the snapshots here it can also be reproduced exactly.
  PB.isGameResult = function (game) {
    var r = game && game.result;
    if (!r || game.status !== PB.GAME_FINAL) return false;
    var whole = function (n) { return typeof n === "number" && n >= 0 && Math.floor(n) === n; };
    if (!whole(game.homeScore) || !whole(game.awayScore) || game.homeScore === game.awayScore) return false;
    if (!Array.isArray(r.periods) || r.periods.length < PB.SIM.QUARTERS) return false;
    var home = 0, away = 0;
    var ok = r.periods.every(function (p) {
      if (!Array.isArray(p) || p.length !== 2 || !whole(p[0]) || !whole(p[1])) return false;
      home += p[0];
      away += p[1];
      return true;
    });
    if (!ok || home !== game.homeScore || away !== game.awayScore || !whole(r.pace) || !whole(r.seed)) return false;
    if (r.version === 1) return PB.isSimLineup(r.home) && PB.isSimLineup(r.away);
    if (r.version !== 2) return false;
    var length = PB.gameSeconds(r.periods.length);
    return [r.home, r.away].every(function (side) {
      if (!PB.isSimRoster(side) || !Array.isArray(side.seconds) || side.seconds.length !== 10 || !side.seconds.every(whole)) return false;
      for (var position = 0; position < 5; position++) {
        if (side.seconds[position] + side.seconds[position + 5] !== length) return false;
      }
      return true;
    });
  };

  // True if the result records who played how long (Build 15 onward).
  PB.hasGameMinutes = function (game) {
    return !!(game && game.result && game.result.version >= 2);
  };

  // Replays a finished fixture from its stored seed and snapshots, with
  // the engine version that played it. Returns the log only if that
  // reproduces the stored score exactly.
  PB.regenerateGameLog = function (game) {
    var r = game && game.result;
    if (!r || (r.version !== 1 && r.version !== 2)) return null;
    var again = PB.simulateGame({ seed: r.seed,
      home: r.version === 1 ? r.home : { players: r.home.players, minutes: r.home.minutes },
      away: r.version === 1 ? r.away : { players: r.away.players, minutes: r.away.minutes } });
    return again.version === r.version && again.homeScore === game.homeScore && again.awayScore === game.awayScore &&
      JSON.stringify(again.periods) === JSON.stringify(r.periods) ? again.log : null;
  };
})();
