/*
 * Planet Basketball — UI core and Build 1 screens: home, divisions, teams,
 * franchise summary.
 * Reads the catalog (league-data.js), artwork manifest (artwork.js) and
 * state (state.js). Contains no league data of its own.
 *
 * Later builds add screens by registering on PB.ui (see founding-ui.js).
 * main.js boots the app once every screen is registered.
 */
(function () {
  "use strict";
  var PB = window.PB;
  var sel = PB.selection;
  var root = document.getElementById("app");

  function esc(text) {
    return String(text).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function seasonLimitLabel(limit) {
    return limit === null ? "Unlimited" : limit + " seasons";
  }

  /* ---------- Artwork ---------- */

  // Placeholder division motifs, drawn from the master document's
  // "suggested visual identity" descriptions. p = primary, s = secondary.
  var MOTIFS = {
    planet: function (p, s) {
      return '<ellipse cx="50" cy="50" rx="40" ry="11" transform="rotate(-20 50 50)" fill="none" stroke="' + s + '" stroke-width="3" opacity=".55"/>' +
        '<circle cx="50" cy="50" r="22" fill="' + p + '"/>' +
        '<path d="M12.4 63.7 A40 11 -20 0 0 87.6 36.3" fill="none" stroke="' + s + '" stroke-width="3" stroke-linecap="round"/>';
    },
    galaxy: function (p, s) {
      return '<g fill="none" stroke-linecap="round">' +
        '<path d="M50 50 C50 34 72 30 80 46 C88 64 70 84 48 82" stroke="' + p + '" stroke-width="5"/>' +
        '<path d="M50 50 C50 66 28 70 20 54 C12 36 30 16 52 18" stroke="' + p + '" stroke-width="5"/>' +
        '<path d="M50 50 C40 44 44 28 58 30" stroke="' + s + '" stroke-width="3"/>' +
        '<path d="M50 50 C60 56 56 72 42 70" stroke="' + s + '" stroke-width="3"/>' +
        '</g><circle cx="50" cy="50" r="7" fill="' + s + '"/>';
    },
    burst: function (p, s) {
      var rays = "";
      for (var i = 0; i < 8; i++) {
        rays += '<path d="M50 6 L55 38 L50 44 L45 38 Z" fill="' + (i % 2 ? s : p) + '" transform="rotate(' + i * 45 + ' 50 50)"/>';
      }
      return rays + '<circle cx="50" cy="50" r="13" fill="' + s + '"/><circle cx="50" cy="50" r="7" fill="' + p + '"/>';
    },
    trail: function (p, s) {
      return '<path d="M10 74 C30 30 62 22 90 26" fill="none" stroke="' + s + '" stroke-width="12" stroke-linecap="round" opacity=".55"/>' +
        '<path d="M10 74 C30 30 62 22 90 26" fill="none" stroke="' + p + '" stroke-width="4" stroke-linecap="round"/>' +
        '<circle cx="28" cy="48" r="3.5" fill="#fff"/><circle cx="52" cy="31" r="2.5" fill="#fff"/><circle cx="74" cy="26" r="3" fill="#fff"/>' +
        '<circle cx="66" cy="62" r="2.5" fill="' + p + '"/><circle cx="82" cy="50" r="2" fill="' + p + '"/><circle cx="26" cy="22" r="2" fill="' + p + '"/>';
    },
    sunmoon: function (p, s) {
      var rays = "";
      for (var i = 0; i < 12; i++) {
        rays += '<path d="M50 8 L50 18" stroke="' + p + '" stroke-width="4" stroke-linecap="round" transform="rotate(' + i * 30 + ' 50 50)"/>';
      }
      return rays + '<circle cx="50" cy="50" r="25" fill="' + p + '"/>' +
        '<path d="M58 30 A22 22 0 1 0 58 70 A16 20 0 1 1 58 30 Z" fill="' + s + '"/>';
    },
    constellation: function (p, s) {
      var pts = [[16, 70], [34, 44], [52, 58], [70, 30], [86, 46], [60, 82]];
      var line = "M" + pts.slice(0, 5).map(function (q) { return q.join(" "); }).join(" L") + " M52 58 L60 82";
      return '<path d="' + line + '" fill="none" stroke="' + s + '" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" opacity=".8"/>' +
        pts.map(function (q, i) {
          return '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="' + (i === 3 ? 6.5 : 4.5) + '" fill="' + (i % 2 ? p : "#fff") + '"/>';
        }).join("");
    }
  };

  function divisionArt(division) {
    var art = PB.ARTWORK.divisions[division.id] || {};
    if (art.src) {
      return '<img class="art-img" src="' + esc(art.src) + '" alt="" decoding="async" draggable="false">';
    }
    var draw = MOTIFS[art.motif];
    var c = division.colors;
    return '<svg class="art-svg" viewBox="0 0 100 100" aria-hidden="true">' +
      '<circle cx="50" cy="50" r="47" fill="' + c.primary + '" opacity=".1"/>' +
      '<circle cx="50" cy="50" r="47" fill="none" stroke="' + c.primary + '" stroke-width="1.5" opacity=".5"/>' +
      (draw ? draw(c.primary, c.secondary) : "") + "</svg>";
  }

  function franchiseArt(franchise) {
    var art = PB.ARTWORK.franchises[franchise.id] || {};
    if (art.src) {
      return '<img class="art-img" src="' + esc(art.src) + '" alt="" decoding="async" draggable="false">';
    }
    var c = PB.getDivision(franchise.divisionId).colors;
    var mark = art.mark || franchise.name.slice(0, 3).toUpperCase();
    var gid = "g-" + franchise.id;
    return '<svg class="art-svg" viewBox="0 0 100 100" aria-hidden="true">' +
      '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="' + c.primary + '" stop-opacity=".38"/>' +
      '<stop offset="1" stop-color="' + c.secondary + '" stop-opacity=".1"/></linearGradient></defs>' +
      '<path d="M50 4 L90 18 V52 C90 74 73 90 50 97 C27 90 10 74 10 52 V18 Z" fill="url(#' + gid + ')" stroke="' + c.primary + '" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M10 40 C36 50 64 50 90 40 M50 4 V97" fill="none" stroke="' + c.primary + '" stroke-width="1" opacity=".3"/>' +
      '<text x="50" y="' + (mark.length > 2 ? 61 : 63) + '" text-anchor="middle" font-size="' + (mark.length > 2 ? 30 : 38) + '" class="mark-text">' + esc(mark) + "</text></svg>";
  }

  /* ---------- Shared pieces ---------- */

  // Speaker toggle for the background music (music.js). The icon swaps via
  // the body's music-on class, so it stays right without a re-render.
  function musicButton() {
    return '<button type="button" class="music-btn" data-action="music" aria-pressed="' + PB.music.isOn() + '" aria-label="Music" title="Music">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/>' +
      '<path class="music-waves" d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
      '<path class="music-off" d="M15.5 9.5l5 5M20.5 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>';
  }

  // backLabel: text for the back button, or null for a screen with no way back.
  function topBar(backLabel) {
    var s = sel.get();
    var mode = PB.getMode(s.modeId);
    return '<header class="topbar">' +
      (backLabel ? '<button class="back-btn" type="button" data-action="back">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      "<span>" + esc(backLabel) + "</span></button>" : "<span></span>") +
      '<div class="topbar-right">' +
      (mode ? '<div class="mode-chip"><span class="mode-chip-label">Mode</span> ' + esc(mode.name) +
        ' <span class="mode-chip-limit">' + esc(seasonLimitLabel(mode.seasonLimit)) + "</span></div>" : "") +
      (s.foundingPool ? '<button type="button" class="save-btn" data-action="save-game" data-id="save-game">Save</button>' : "") +
      musicButton() + "</div>" +
      "</header>";
  }

  // A franchise's Team OVR as a small tag, or nothing while it has no
  // confirmed roster.
  function ovrTag(franchiseId) {
    var ovr = sel.getTeamOverall(franchiseId);
    return ovr === null ? "" : '<span class="ovr-tag"><small>OVR</small><b>' + ovr + "</b></span>";
  }

  function accentStyle(division) {
    return ' style="--accent:' + division.colors.primary + ";--accent-2:" + division.colors.secondary + '"';
  }

  /* ---------- Screens ---------- */

  function homeScreen(s) {
    var cards = PB.GAME_MODES.map(function (mode) {
      var chosen = s.modeId === mode.id;
      return '<button type="button" class="mode-card' + (chosen ? " is-chosen" : "") + '" data-action="mode" data-id="' + mode.id + '">' +
        '<span class="mode-num" aria-hidden="true">' + (mode.seasonLimit === null ? "&infin;" : mode.seasonLimit) + "</span>" +
        '<span class="mode-body">' +
        '<span class="mode-name">' + esc(mode.name) + "</span>" +
        '<span class="mode-limit">' + (mode.seasonLimit === null ? "No season limit" : mode.seasonLimit + " seasons") + "</span>" +
        '<span class="mode-desc">' + esc(mode.description) + "</span>" +
        "</span></button>";
    }).join("");

    return '<section class="screen screen-home">' + musicButton() +
      '<div class="hero">' +
      '<svg class="hero-ball" viewBox="0 0 240 200" aria-hidden="true">' +
      '<defs><radialGradient id="ball" cx=".35" cy=".3" r=".8">' +
      '<stop offset="0" stop-color="#ffb15c"/><stop offset=".55" stop-color="#f2681d"/><stop offset="1" stop-color="#7a2408"/></radialGradient>' +
      '<linearGradient id="ring" x1="0" x2="1"><stop offset="0" stop-color="#35d6ff"/><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#ff4fd8"/></linearGradient>' +
      '<clipPath id="ballclip"><circle cx="120" cy="100" r="62"/></clipPath></defs>' +
      '<g transform="rotate(-16 120 100)">' +
      '<ellipse cx="120" cy="100" rx="112" ry="26" fill="none" stroke="url(#ring)" stroke-width="5" opacity=".45"/>' +
      '<circle cx="120" cy="100" r="62" fill="url(#ball)"/>' +
      '<g clip-path="url(#ballclip)" fill="none" stroke="#3a1204" stroke-width="3.5" opacity=".8">' +
      '<path d="M120 38 V162 M58 100 H182"/><path d="M76 50 C104 78 104 122 76 150"/><path d="M164 50 C136 78 136 122 164 150"/></g>' +
      '<path d="M8 100 A112 26 0 0 0 232 100" fill="none" stroke="url(#ring)" stroke-width="6" stroke-linecap="round"/>' +
      "</g></svg>" +
      '<h1 class="title" tabindex="-1"><span class="title-top">Planet</span> <span class="title-main">Basketball</span></h1>' +
      '<p class="tagline">Intergalactic franchise simulation</p>' +
      "</div>" +
      (PB.ui.continuePanel ? PB.ui.continuePanel() : "") +
      '<h2 class="section-label">' + (PB.save && PB.save.peek().status !== "none" ? "Or start a new game" : "Choose your game mode") + "</h2>" +
      '<div class="mode-grid">' + cards + "</div>" +
      "</section>";
  }

  function divisionsScreen(s) {
    var cards = PB.DIVISIONS.map(function (division) {
      var chosen = s.divisionId === division.id;
      return '<button type="button" class="div-card' + (chosen ? " is-chosen" : "") + '" data-action="division" data-id="' + division.id + '"' + accentStyle(division) + ">" +
        '<span class="div-art">' + divisionArt(division) + "</span>" +
        '<span class="div-name">' + esc(division.name) + "</span>" +
        '<span class="div-sub">Division</span>' +
        "</button>";
    }).join("");

    return '<section class="screen screen-divisions">' + topBar("Modes") +
      '<h1 class="screen-title" tabindex="-1">Choose a division</h1>' +
      '<p class="screen-sub">Six divisions. Five franchises in each.</p>' +
      '<div class="div-grid">' + cards + "</div>" +
      "</section>";
  }

  function teamsScreen(s) {
    var division = PB.getDivision(s.divisionId);
    var chosen = PB.getFranchise(s.franchiseId);
    var cards = PB.getFranchisesIn(division.id).map(function (franchise) {
      var on = s.franchiseId === franchise.id;
      return '<button type="button" role="radio" aria-checked="' + on + '" class="team-card' + (on ? " is-selected" : "") + '" data-action="franchise" data-id="' + franchise.id + '">' +
        '<span class="team-art">' + franchiseArt(franchise) + "</span>" +
        '<span class="team-name">' + esc(franchise.name) + "</span>" +
        '<span class="team-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></span>' +
        "</button>";
    }).join("");

    return '<section class="screen screen-teams"' + accentStyle(division) + ">" + topBar("Divisions") +
      '<div class="division-head">' +
      '<span class="division-head-art">' + divisionArt(division) + "</span>" +
      '<div><h1 class="screen-title" tabindex="-1">' + esc(division.name) + ' <span class="thin">Division</span></h1>' +
      '<p class="screen-sub">Choose your franchise</p></div>' +
      "</div>" +
      '<div class="team-grid" role="radiogroup" aria-label="' + esc(division.name) + ' Division franchises">' + cards + "</div>" +
      '<div class="confirm-bar">' +
      '<p class="confirm-status" aria-live="polite">' +
      (chosen ? '<span class="confirm-label">Selected</span><strong>' + esc(chosen.name) + "</strong>"
              : '<span class="confirm-label">No franchise selected</span>') +
      "</p>" +
      '<button type="button" class="confirm-btn" data-action="confirm"' + (sel.canConfirm() ? "" : " disabled") + ">Confirm Team</button>" +
      "</div>" +
      "</section>";
  }

  function summaryScreen(s) {
    var franchise = PB.getFranchise(s.franchiseId);
    var division = PB.getDivision(s.divisionId);
    var mode = PB.getMode(s.modeId);
    return '<section class="screen screen-summary"' + accentStyle(division) + ">" + topBar("Change team") +
      '<div class="summary-card">' +
      '<p class="summary-kicker">Franchise confirmed</p>' +
      '<div class="summary-art">' + franchiseArt(franchise) + "</div>" +
      '<h1 class="summary-name" tabindex="-1">' + esc(franchise.name) + "</h1>" +
      '<dl class="summary-list">' +
      '<div><dt>Division</dt><dd><span class="summary-div-art">' + divisionArt(division) + "</span>" + esc(division.name) + "</dd></div>" +
      "<div><dt>Game mode</dt><dd>" + esc(mode.name) + "</dd></div>" +
      "<div><dt>Season limit</dt><dd>" + esc(seasonLimitLabel(s.seasonLimit)) + "</dd></div>" +
      "</dl>" +
      '<button type="button" class="confirm-btn summary-continue" data-action="continue">Continue</button>' +
      "</div>" +
      "</section>";
  }

  var SCREENS = {
    home: homeScreen,
    divisions: divisionsScreen,
    teams: teamsScreen,
    summary: summaryScreen
  };

  // Per-action click handlers. Each receives (id, element).
  var ACTIONS = {
    mode: function (id) { sel.selectMode(id); },
    division: function (id) { sel.selectDivision(id); },
    franchise: function (id) { sel.selectFranchise(id); },
    confirm: function () { sel.confirm(); },
    "continue": function () { sel.startFounding(); },
    back: function () { sel.back(); },
    music: function () { PB.music.toggle(); }
  };

  /* ---------- Render + events ---------- */

  var lastScreen = null;

  function render() {
    var s = sel.get();
    var screenChanged = s.screen !== lastScreen;
    var focusedId = document.activeElement && document.activeElement.getAttribute("data-id");

    root.innerHTML = SCREENS[s.screen](s);

    // The fade-in is for arriving at a screen, not for every update to it.
    if (!screenChanged && root.firstElementChild) root.firstElementChild.classList.add("is-static");

    if (screenChanged) {
      window.scrollTo(0, 0);
      var heading = root.querySelector("h1");
      if (heading && lastScreen !== null) heading.focus({ preventScroll: true });
      lastScreen = s.screen;
    } else if (focusedId) {
      var again = root.querySelector('[data-id="' + focusedId + '"]');
      if (again) again.focus({ preventScroll: true });
    }
  }

  root.addEventListener("click", function (event) {
    var target = event.target.closest("[data-action]");
    if (!target || target.disabled) return;
    var action = ACTIONS[target.getAttribute("data-action")];
    if (action) action(target.getAttribute("data-id"), target);
  });

  sel.subscribe(render);

  /* ---------- Starfield ---------- */

  (function starfield() {
    var canvas = document.getElementById("stars");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    function draw() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = window.innerWidth, h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.scale(dpr, dpr);
      var count = Math.round((w * h) / 2600);
      var tints = ["#ffffff", "#ffffff", "#cfe6ff", "#ffe2c4", "#e6d4ff"];
      for (var i = 0; i < count; i++) {
        var big = Math.random() < 0.06;
        ctx.globalAlpha = big ? 0.9 : 0.25 + Math.random() * 0.55;
        ctx.fillStyle = tints[(Math.random() * tints.length) | 0];
        ctx.beginPath();
        ctx.arc(Math.random() * w, Math.random() * h, big ? 1.4 : 0.4 + Math.random() * 0.7, 0, 6.3);
        ctx.fill();
      }
    }
    var timer;
    window.addEventListener("resize", function () {
      clearTimeout(timer);
      timer = setTimeout(draw, 150);
    });
    draw();
  })();

  /* ---------- Shared with later builds ---------- */

  PB.ui = {
    root: root,
    render: render,
    esc: esc,
    seasonLimitLabel: seasonLimitLabel,
    divisionArt: divisionArt,
    franchiseArt: franchiseArt,
    topBar: topBar,
    ovrTag: ovrTag,
    accentStyle: accentStyle,
    screens: SCREENS,
    actions: ACTIONS
  };
})();
