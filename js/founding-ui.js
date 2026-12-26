/*
 * Planet Basketball — founding roster UI (Builds 2–8): card draw, the
 * two-player cut, and the player profile. The confirmed roster opens
 * My Team (team-ui.js).
 *
 * Reads the draws (founding-deck.js) and the generated player records held
 * in state (state.js) and registers its screens on PB.ui. It only displays
 * players: it never generates or changes a rating, position or attribute.
 */
(function () {
  "use strict";
  var PB = window.PB;
  var ui = PB.ui;
  var sel = PB.selection;
  var esc = ui.esc;

  /* ---------- Small pieces ---------- */

  function ballIcon() {
    return '<svg class="mini-ball" viewBox="0 0 60 40" aria-hidden="true"><g transform="rotate(-16 30 20)">' +
      '<ellipse cx="30" cy="20" rx="27" ry="6.5" fill="none" stroke="currentColor" stroke-width="1.6" opacity=".5"/>' +
      '<circle cx="30" cy="20" r="13" fill="currentColor"/>' +
      '<path d="M30 7 V33 M17 20 H43 M21 10 C27 16 27 24 21 30 M39 10 C33 16 33 24 39 30" fill="none" stroke="#05060f" stroke-width="1.3" opacity=".55"/>' +
      '<path d="M3 20 A27 6.5 0 0 0 57 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
      "</g></svg>";
  }

  function starIcon() {
    return '<svg class="star-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.8l2.9 6.6 7.1.7-5.4 4.8 1.6 7-6.2-3.7-6.2 3.7 1.6-7L2 9.1l7.1-.7z" fill="currentColor"/></svg>';
  }

  // Original placeholder silhouette. Three neutral variants so a grid of
  // cards doesn't look stamped; the variant carries no meaning.
  function portrait(index) {
    var v = index % 3;
    var head = v === 1
      ? '<ellipse cx="60" cy="35" rx="15" ry="19" fill="currentColor" opacity=".85"/>'
      : '<circle cx="60" cy="36" r="17" fill="currentColor" opacity=".85"/>';
    var shoulders = v === 2
      ? "M14 92 C16 66 38 58 60 58 C82 58 104 66 106 92 Z"
      : "M22 92 C22 68 40 59 60 59 C80 59 98 68 98 92 Z";
    return '<svg viewBox="0 0 120 90" aria-hidden="true">' +
      '<ellipse cx="60" cy="50" rx="56" ry="15" transform="rotate(-14 60 50)" fill="none" stroke="currentColor" stroke-width="1.5" opacity=".35"/>' +
      '<path d="' + shoulders + '" fill="currentColor" opacity=".5"/>' + head +
      (v === 2 ? '<path d="M44 30 H76" stroke="#05060f" stroke-width="4" opacity=".45"/>' : "") +
      "</svg>";
  }

  // The one player card used everywhere: reveal, collection and cuts.
  // Current ability sets the card's look: frame, portrait and the large
  // rating all use the current tier's color. Potential is a separate dashed
  // badge in its own tier's color, so a Bronze player with Diamond potential
  // still reads as a Bronze card. The position badge sits on the portrait.
  // The five attributes live in the player profile, not on the thumbnail.
  function playerCard(player) {
    var draw = PB.getDraw(player.drawId);
    var index = sel.get().foundingPool.indexOf(player);
    var tier = PB.getTier(player.currentTier);
    var potential = PB.getTier(player.potentialTier);
    return '<span class="pcard frame-' + tier.id + (draw.kind === "star" ? " is-star" : "") + '">' +
      '<span class="pcard-top"><span class="pcard-rating">' + player.currentRating + "</span>" +
      '<span class="pcard-now"><span class="tier-label">Current</span>' +
      '<span class="pcard-tier">' + esc(tier.name) + "</span></span></span>" +
      '<span class="pcard-portrait">' + portrait(index) +
      '<span class="pcard-pos" title="' + esc(PB.getPosition(player.position).name) + '">' + esc(player.position) + "</span></span>" +
      '<span class="pcard-name">' + esc(player.name) + "</span>" +
      '<span class="tier-row tier-pot tier-' + potential.id + '">' +
      '<span class="tier-label"><span class="label-long">Potential</span><span class="label-short" aria-hidden="true">Pot</span></span>' +
      '<span class="tier-val"><b>' + player.potentialRating + "</b> " + esc(potential.name) + "</span></span>" +
      '<span class="pcard-seasons"><span class="tier-label">Seasons left</span><b>' + player.seasonsLeft + "</b></span>" +
      '<span class="pcard-src">' + (draw.kind === "star" ? starIcon() : "") + esc(draw.name) + "</span>" +
      "</span>";
  }

  // A card that opens the player's profile when tapped.
  function cardButton(player) {
    return '<button type="button" class="card-btn" data-action="profile" data-id="card-' + player.id +
      '" data-player="' + player.id + '" aria-label="' + esc(player.name) + ', view attributes">' +
      playerCard(player) + "</button>";
  }

  function packArt(draw) {
    if (draw.kind === "star") {
      return '<span class="starback">' + starIcon() +
        '<span class="starback-title">Star Card</span>' +
        '<span class="starback-sub">Gold+ potential</span></span>';
    }
    return '<span class="pack pack-' + draw.id + '">' +
      '<span class="pack-count">5 players</span>' + ballIcon() +
      '<span class="pack-title">' + esc(draw.name.replace(" Pack", "")) + "</span>" +
      '<span class="pack-sub">Pack</span></span>';
  }

  function contextStrip() {
    var s = sel.get();
    var franchise = PB.getFranchise(s.franchiseId);
    var division = PB.getDivision(s.divisionId);
    return '<div class="context"><span class="context-art">' + ui.franchiseArt(franchise) + "</span>" +
      '<span class="context-text"><b>' + esc(franchise.name) + "</b><small>" + esc(division.name) + " Division</small></span></div>";
  }

  function bottomBar(label, value, buttonText, action, enabled) {
    return '<div class="confirm-bar">' +
      '<p class="confirm-status" aria-live="polite"><span class="confirm-label">' + esc(label) + "</span><strong>" + esc(value) + "</strong></p>" +
      '<button type="button" class="confirm-btn" data-action="' + action + '"' + (enabled ? "" : " disabled") + ">" + esc(buttonText) + "</button>" +
      "</div>";
  }

  /* ---------- Screen: card draw ---------- */

  function drawScreen(s) {
    var division = PB.getDivision(s.divisionId);
    var revealed = sel.getRevealedPlayers();
    var total = PB.FOUNDING_POOL_SIZE;
    var allDone = sel.allDrawsRevealed();

    var tiles = PB.FOUNDING_DRAWS.map(function (draw) {
      var opened = sel.isRevealed(draw.id);
      var cta = opened ? "Opened &middot; view" : (draw.kind === "star" ? "Reveal" : "Open pack");
      return '<button type="button" class="draw-tile kind-' + draw.kind + (opened ? " is-opened" : "") + '" data-action="draw" data-id="' + draw.id + '">' +
        '<span class="draw-art">' + packArt(draw) + "</span>" +
        '<span class="draw-name">' + esc(draw.name) + "</span>" +
        '<span class="draw-cta">' + cta + "</span></button>";
    }).join("");

    var groups = PB.FOUNDING_DRAWS.filter(function (d) { return sel.isRevealed(d.id); }).map(function (draw) {
      return '<h3 class="group-label">' + esc(draw.name) + "</h3>" +
        '<div class="card-grid">' + draw.playerIds.map(function (id) {
          return cardButton(PB.getFoundingPlayer(id));
        }).join("") + "</div>";
    }).join("");

    return '<section class="screen screen-draw has-bar"' + ui.accentStyle(division) + ">" + ui.topBar("Franchise") +
      contextStrip() +
      '<h1 class="screen-title" tabindex="-1">Founding <span class="thin">Roster</span></h1>' +
      '<p class="screen-sub">Open three packs and two Star Cards to meet your first ' + total + " players.</p>" +
      '<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="' + total + '" aria-valuenow="' + revealed.length + '" aria-label="Players revealed">' +
      '<span class="progress-fill" style="width:' + (revealed.length / total * 100) + '%"></span></div>' +
      '<div class="draw-row">' + tiles + "</div>" +
      (groups ? '<h2 class="section-label left">Your players</h2><p class="tap-hint">Tap a card to see attributes.</p>' + groups : "") +
      bottomBar("Players revealed", revealed.length + "/" + total, "Finalize Roster", "to-cuts", allDone) +
      "</section>";
  }

  /* ---------- Reveal overlay ---------- */

  var overlay = null;
  var lastFocus = null;

  function closeReveal() {
    if (!overlay) return;
    overlay.remove();
    overlay = null;
    document.body.classList.remove("reveal-open");
    var back = lastFocus && ui.root.querySelector('[data-id="' + lastFocus + '"]');
    if (back) back.focus({ preventScroll: true });
  }

  // animate=true plays the opening and flips; false just shows the cards.
  function showReveal(draw, animate) {
    closeReveal();
    var s = sel.get();
    var c = PB.getDivision(s.divisionId).colors;
    var players = draw.playerIds.map(PB.getFoundingPlayer);
    var isStar = draw.kind === "star";

    overlay = document.createElement("div");
    overlay.className = "reveal kind-" + draw.kind + (animate ? " animate" : "");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", draw.name);
    overlay.style.setProperty("--accent", c.primary);
    overlay.style.setProperty("--accent-2", c.secondary);
    overlay.style.setProperty("--n", players.length);

    overlay.innerHTML =
      (animate ? '<div class="reveal-flash" aria-hidden="true"></div><div class="reveal-burst" aria-hidden="true">' + packArt(draw) + "</div>" : "") +
      '<div class="reveal-inner">' +
      '<p class="reveal-kicker">' + (isStar ? starIcon() : "") + esc(draw.name) + "</p>" +
      '<h2 class="reveal-title" tabindex="-1">' + (isStar ? "A star joins your pool" : players.length + " players join your pool") + "</h2>" +
      '<div class="reveal-cards">' + players.map(function (p, i) {
        return '<div class="flip" style="--i:' + i + '"><div class="flip-inner">' +
          '<div class="flip-back" aria-hidden="true">' + ballIcon() + "</div>" +
          '<div class="flip-front">' + cardButton(p) + "</div></div></div>";
      }).join("") + "</div>" +
      '<p class="tap-hint reveal-hint">Tap a card to see attributes.</p>' +
      '<button type="button" class="confirm-btn reveal-close">Continue</button>' +
      "</div>";

    overlay.addEventListener("click", function (event) {
      var card = event.target.closest("[data-player]");
      if (card) showProfile(card.getAttribute("data-player"), card);
      else if (event.target.closest(".reveal-close")) closeReveal();
    });
    document.body.appendChild(overlay);
    document.body.classList.add("reveal-open");
    overlay.querySelector(".reveal-close").focus({ preventScroll: true });
  }

  /* ---------- Player profile (Build 5) ---------- */

  var profile = null;
  var profileReturn = null;

  function closeProfile() {
    if (!profile) return;
    profile.remove();
    profile = null;
    document.body.classList.remove("profile-open");
    if (profileReturn && profileReturn.isConnected) profileReturn.focus({ preventScroll: true });
    profileReturn = null;
  }

  // Shows one player's position, current overall, potential and their five
  // attributes. Read-only: it displays the stored record and nothing else.
  function showProfile(playerId, returnEl) {
    var player = PB.getPlayer(playerId);
    if (!player) return;
    closeProfile();
    var draw = PB.getDraw(player.drawId);
    var position = PB.getPosition(player.position);
    var tier = PB.getTier(player.currentTier);
    var potential = PB.getTier(player.potentialTier);
    var span = PB.ATTRIBUTE_MAX - PB.ATTRIBUTE_MIN;

    var rows = position.attributes.map(function (name, i) {
      var value = player.attributes[i];
      var width = 8 + (value - PB.ATTRIBUTE_MIN) / span * 92;
      return '<li class="attr"><span class="attr-name">' + esc(name) + "</span>" +
        '<span class="attr-bar" aria-hidden="true"><i style="width:' + width.toFixed(1) + '%"></i></span>' +
        '<b class="attr-val">' + value + "</b></li>";
    }).join("");

    profileReturn = returnEl || null;
    profile = document.createElement("div");
    profile.className = "profile frame-" + tier.id;
    profile.setAttribute("role", "dialog");
    profile.setAttribute("aria-modal", "true");
    profile.setAttribute("aria-label", player.name);
    profile.innerHTML =
      '<div class="profile-card">' +
      '<div class="profile-head"><span class="profile-pos">' + esc(position.id) + "</span>" +
      '<div class="profile-id"><h2 class="profile-name">' + esc(player.name) + "</h2>" +
      '<p class="profile-sub">' + esc(position.name) + " &middot; " + esc(draw.name) + "</p></div></div>" +
      '<div class="profile-ratings">' +
      '<div class="profile-rating profile-ovr"><span class="tier-label">Current overall</span>' +
      "<b>" + player.currentRating + "</b><span>" + esc(tier.name) + "</span></div>" +
      '<div class="profile-rating profile-pot tier-' + potential.id + '"><span class="tier-label">Potential</span>' +
      "<b>" + player.potentialRating + "</b><span>" + esc(potential.name) + "</span></div>" +
      "</div>" +
      '<div class="profile-seasons"><span class="tier-label">Seasons left</span><b>' + player.seasonsLeft + "</b></div>" +
      '<h3 class="profile-label">Attributes</h3>' +
      '<ul class="attr-list">' + rows + "</ul>" +
      '<p class="profile-note">Current overall is the average of the five attributes.</p>' +
      '<button type="button" class="confirm-btn profile-close">Close</button>' +
      "</div>";

    profile.addEventListener("click", function (event) {
      // The Close button, or anywhere outside the card.
      if (event.target.closest(".profile-close") || !event.target.closest(".profile-card")) closeProfile();
    });
    document.body.appendChild(profile);
    document.body.classList.add("profile-open");
    profile.querySelector(".profile-close").focus({ preventScroll: true });
  }

  // Each dialog has a single control, so Tab stays on it. The profile can
  // sit on top of the reveal, so it is handled first.
  document.addEventListener("keydown", function (event) {
    var top = profile || overlay;
    if (!top) return;
    if (event.key === "Escape") {
      if (profile) closeProfile(); else closeReveal();
    } else if (event.key === "Tab") {
      event.preventDefault();
      top.querySelector(profile ? ".profile-close" : ".reveal-close").focus();
    }
  });

  // Any change of game state closes the profile; leaving the draw screen by
  // any route closes the reveal.
  sel.subscribe(function (s) {
    closeProfile();
    if (s.screen !== "draw") closeReveal();
  });

  /* ---------- Screen: choose two cuts ---------- */

  // How the cut screen is laid out and ordered. Display preference only:
  // it never touches the player records or the cut choices.
  var cutView = "cards";   // "cards" | "list"
  var cutSort = "draw";    // "draw" | "overall" | "potential"

  var CUT_VIEWS = [["cards", "Cards"], ["list", "List"]];
  var CUT_SORTS = [["draw", "Draw order"], ["overall", "Overall"], ["potential", "Potential"]];

  // Highest first. Ties fall back to the other rating, then draw order.
  function sortForCuts(players) {
    if (cutSort === "draw") return players;
    var first = cutSort === "potential" ? "potentialRating" : "currentRating";
    var second = cutSort === "potential" ? "currentRating" : "potentialRating";
    return players.map(function (p, i) { return { p: p, i: i }; }).sort(function (a, b) {
      return b.p[first] - a.p[first] || b.p[second] - a.p[second] || a.i - b.i;
    }).map(function (x) { return x.p; });
  }

  function segmented(label, action, options, current) {
    return '<div class="seg-group"><span class="seg-label">' + label + "</span>" +
      '<div class="seg" role="group" aria-label="' + label + '">' + options.map(function (o) {
        return '<button type="button" class="seg-btn" aria-pressed="' + (o[0] === current) + '" data-action="' + action +
          '" data-id="' + action + "-" + o[0] + '" data-value="' + o[0] + '">' + o[1] + "</button>";
      }).join("") + "</div></div>";
  }

  // Opens the profile from the cut screen, where tapping the card itself
  // toggles the cut.
  function statsButton(p, label) {
    return '<button type="button" class="stats-btn" data-action="profile" data-id="stats-' + p.id +
      '" data-player="' + p.id + '" aria-label="' + esc(p.name) + ', view attributes">' + label + "</button>";
  }

  function cutRow(p) {
    var cut = sel.isCut(p.id);
    var draw = PB.getDraw(p.drawId);
    var tier = PB.getTier(p.currentTier);
    var potential = PB.getTier(p.potentialTier);
    return '<div class="cut-line"><button type="button" class="cut-row frame-' + tier.id + (cut ? " is-cut" : "") + '" aria-pressed="' + cut +
      '" data-action="cut" data-id="' + p.id + '">' +
      '<span class="row-ovr"><b>' + p.currentRating + "</b><small>" + esc(tier.name) + "</small></span>" +
      '<span class="row-name"><b>' + esc(p.name) + "</b>" +
      (cut ? '<small class="row-cut">Cut</small>'
        : '<small><span class="row-pos">' + esc(p.position) + "</span>" +
          '<span class="row-seasons">' + p.seasonsLeft + (p.seasonsLeft === 1 ? " season left" : " seasons left") + "</span>" +
          '<span class="row-src">' + (draw.kind === "star" ? starIcon() : "") + esc(draw.name) + "</span></small>") +
      "</span>" +
      '<span class="row-pot tier-' + potential.id + '"><b>' + p.potentialRating + "</b><small>" + esc(potential.name) + "</small></span>" +
      "</button>" + statsButton(p, "Stats") + "</div>";
  }

  // Players kept at each position with the current cut marks, and what to
  // change if a position does not have exactly three. Nothing is cut or
  // moved automatically.
  function positionStrip(cuts) {
    var counts = sel.getPositionCounts();
    var chips = counts.map(function (c) {
      var state = c.kept === c.needed ? "is-ok" : (c.kept > c.needed ? "is-over" : "is-under");
      return '<span class="pos-chip ' + state + '"><b>' + esc(c.position.id) + "</b> " + c.kept + "/" + c.needed + "</span>";
    }).join("");

    var fixes = [];
    counts.forEach(function (c) {
      if (c.kept > c.needed) fixes.push("cut " + (c.kept - c.needed) + " " + c.position.id);
    });
    counts.forEach(function (c) {
      if (c.kept < c.needed) fixes.push(c.position.id + " is down to " + c.kept + ", so undo a " + c.position.id + " cut");
    });
    var blocked = fixes.length > 0 && cuts >= PB.FOUNDING_CUTS;
    var message = fixes.length
      ? "Each position needs exactly " + PB.PLAYERS_PER_POSITION + ": " + fixes.join("; ") + "."
      : "Three players at every position. Ready to confirm.";

    return '<div class="pos-strip' + (blocked ? " is-blocked" : "") + (fixes.length ? "" : " is-ready") + '">' +
      '<div class="pos-chips" aria-label="Players kept at each position">' + chips + "</div>" +
      '<p class="pos-msg" role="status">' + message + "</p></div>";
  }

  function cutsScreen(s) {
    var division = PB.getDivision(s.divisionId);
    var players = sel.getRevealedPlayers();
    var cuts = s.cutPlayerIds.length;
    var ordered = sortForCuts(players);
    var body;

    if (cutView === "list") {
      body = '<div class="cut-list">' +
        '<div class="cut-line" aria-hidden="true"><div class="cut-list-head"><span>Overall</span><span>Player</span><span>Potential</span></div><span class="stats-gap"></span></div>' +
        ordered.map(cutRow).join("") + "</div>";
    } else {
      body = '<div class="card-grid cut-grid">' + ordered.map(function (p) {
        var cut = sel.isCut(p.id);
        return '<div class="cut-cell"><button type="button" class="cut-card' + (cut ? " is-cut" : "") + '" aria-pressed="' + cut + '" data-action="cut" data-id="' + p.id + '">' +
          playerCard(p) + '<span class="cut-stamp" aria-hidden="true">Cut</span></button>' + statsButton(p, "Attributes") + "</div>";
      }).join("") + "</div>";
    }

    return '<section class="screen screen-cuts has-bar"' + ui.accentStyle(division) + ">" + ui.topBar("Cards") +
      contextStrip() +
      '<h1 class="screen-title" tabindex="-1">Finalize your <span class="thin">founding roster</span></h1>' +
      '<p class="screen-sub">Tap two players to cut, leaving three at every position. Tap a cut player again to keep them.</p>' +
      positionStrip(cuts) +
      '<div class="cut-tools">' + segmented("View", "cut-view", CUT_VIEWS, cutView) +
      segmented("Sort", "cut-sort", CUT_SORTS, cutSort) + "</div>" +
      body +
      bottomBar((players.length - cuts) + " players remaining", "Cuts " + cuts + "/" + PB.FOUNDING_CUTS,
        "Confirm Roster", "confirm-roster", sel.canConfirmRoster()) +
      "</section>";
  }

  /* ---------- Register ---------- */

  ui.screens.draw = drawScreen;
  ui.screens.cuts = cutsScreen;

  ui.actions.draw = function (id) {
    var draw = PB.getDraw(id);
    if (!draw) return;
    lastFocus = id;
    var firstTime = sel.revealDraw(id);
    if (sel.isRevealed(id)) showReveal(draw, firstTime);
  };
  ui.actions.profile = function (id, el) { showProfile(el.getAttribute("data-player"), el); };
  ui.actions["to-cuts"] = function () { sel.goToCuts(); };
  ui.actions.cut = function (id) {
    if (sel.toggleCut(id)) return;
    // Third cut attempted: point at the two already chosen.
    ui.root.querySelectorAll('.is-cut[data-action="cut"]').forEach(function (el) {
      el.classList.remove("nudge");
      void el.offsetWidth;
      el.classList.add("nudge");
    });
  };
  ui.actions["cut-view"] = function (id, el) {
    cutView = el.getAttribute("data-value") === "list" ? "list" : "cards";
    ui.render();
  };
  ui.actions["cut-sort"] = function (id, el) {
    var value = el.getAttribute("data-value");
    cutSort = value === "overall" || value === "potential" ? value : "draw";
    ui.render();
  };
  ui.actions["confirm-roster"] = function () { sel.confirmRoster(); };
  ui.actions["new-playthrough"] = function () {
    if (ui.leaveGame) ui.leaveGame(); else sel.newPlaythrough();
  };
})();
