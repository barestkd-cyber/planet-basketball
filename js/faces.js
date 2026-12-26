/*
 * Planet Basketball — procedural player portraits (prototype).
 *
 * Draws a head-and-shoulders portrait as one inline SVG, from nothing but
 * a seed string and the colors of the team the player is on.
 *
 *   PB.faceTraits(seed)        the player's permanent appearance, as plain
 *                              data: head shape, skin, hair, eyes, brows,
 *                              nose, mouth, facial hair and so on.
 *   PB.faceSVG(seed, options)  the portrait, as an SVG string.
 *       colors      { primary, secondary } of the current team's jersey
 *       crop        "full" (head and shoulders, 5:6), "bust" (square),
 *                   "card" (square, a little closer) or "head" (square, for small thumbnails)
 *       background  true to paint a team-colored backdrop
 *       title       text for screen readers (the player's name)
 *
 * The same seed always gives the same face. Each feature draws from its
 * own random stream, named after the feature, so adding a feature later
 * does not change anyone's existing features. The jersey, headband and
 * backdrop are the only parts that come from `colors`, so they are the
 * only parts that change when a player changes teams.
 *
 * About one player in six has a subtly extraterrestrial look: an unusual
 * skin tone, eyes, ears or markings. These are appearances only. Nothing
 * here defines species, origins or any game effect.
 *
 * No images, no network, no canvas, no filters: a portrait is a few
 * kilobytes of SVG text and takes well under a millisecond to build.
 * portraits.js connects this to the game.
 */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});

  /* ---------- Seeded randomness ---------- */

  function hash(str) {
    var h = 1779033703 ^ str.length;
    for (var i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^ (h >>> 16)) >>> 0;
  }

  // A random stream that belongs to one feature of one player.
  function stream(seed, name) {
    var a = hash(seed + "/" + name);
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function roller(seed) {
    return {
      num: function (name, lo, hi) { return lo + stream(seed, name)() * (hi - lo); },
      chance: function (name, p) { return stream(seed, name)() < p; },
      pick: function (name, list) { return list[Math.floor(stream(seed, name)() * list.length)]; },
      // pairs: [[value, weight], ...]
      weighted: function (name, pairs) {
        var total = 0;
        pairs.forEach(function (p) { total += p[1]; });
        var r = stream(seed, name)() * total;
        for (var i = 0; i < pairs.length; i++) {
          r -= pairs[i][1];
          if (r < 0) return pairs[i][0];
        }
        return pairs[pairs.length - 1][0];
      }
    };
  }

  /* ---------- Color ---------- */

  function rgb(hex) {
    var n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mix(a, b, t) {
    var x = rgb(a), y = rgb(b);
    return "#" + [0, 1, 2].map(function (i) {
      var v = Math.round(x[i] + (y[i] - x[i]) * t);
      return (v < 16 ? "0" : "") + v.toString(16);
    }).join("");
  }
  function luminance(hex) {
    var c = rgb(hex);
    return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
  }

  /* ---------- Palettes ---------- */

  // Human skin, light to deep.
  var SKIN = ["#f3d3bd", "#ecc4a6", "#e2b08c", "#d39c76", "#c48a62", "#b0764f", "#99623f", "#825032", "#6b4028", "#55321f", "#432718"];
  // Extraterrestrial skin, by look (see ALIEN_LOOKS).
  var ALIEN_SKIN = {
    2: ["#8aa9b8", "#7d9bb0", "#8fb3b0", "#7590a6"],
    3: ["#a3b196", "#92a48c", "#aab396", "#8a9c8e"],
    4: ["#aea6c2", "#a2a6b4", "#b8adc6", "#979cac"]
  };
  var HAIR = {
    black: "#17120f", darkBrown: "#2c1c13", brown: "#4b2f1e", lightBrown: "#76502f", dirtyBlonde: "#a07c4c",
    blonde: "#cfae6a", auburn: "#6f2f18", red: "#a2441e", grey: "#8b8c92", white: "#dcdde2",
    blue: "#2f6fd0", teal: "#1f9c95", violet: "#7a4fc4", pink: "#d2559b"
  };
  var IRIS = { darkBrown: "#3a2314", brown: "#5b3a1f", hazel: "#7b5d2c", green: "#5d8259", blue: "#5a82aa", grey: "#7f8c97",
    gold: "#f2b632", cyan: "#3fd6e6", violet: "#a36bff", magenta: "#ff5fb3", lime: "#a4e04a", silver: "#d6e2ee" };

  var HEAD_SHAPES = {
    //         forehead cheek jaw  chin  chinY top
    oval:     [39.5, 42.5, 35, 15.5, 169, 38],
    square:   [41, 43.5, 40, 19.5, 167, 39],
    round:    [40.5, 45, 38, 16.5, 165, 40],
    long:     [38, 40.5, 34.5, 15.5, 173, 35],
    heart:    [41.5, 42.5, 33, 13, 168, 38],
    diamond:  [37.5, 44, 34, 14, 169, 37],
    strong:   [40, 43.5, 39.5, 18.5, 171, 37]
  };

  var HAIR_STYLES = [["bald", 7], ["buzz", 12], ["fade", 16], ["crop", 10], ["flattop", 5], ["afro", 6], ["curls", 9],
    ["locs", 7], ["cornrows", 6], ["topknot", 4], ["mohawk", 3], ["swept", 6], ["long", 4], ["ponytail", 3], ["braids", 4]];
  var CAN_WEAR_HEADBAND = ["bald", "buzz", "fade", "crop", "afro", "curls", "locs", "cornrows", "braids", "topknot"];
  var FACIAL = [["none", 50], ["stubble", 13], ["goatee", 10], ["beard", 10], ["longBeard", 3], ["mustache", 4], ["chinstrap", 5], ["soulPatch", 5]];

  // Extraterrestrial looks, 1 to 4. Numbers only: they are not species.
  //   1  human skin; vivid eyes, often pointed ears or faint cheek lights
  //   2  blue or teal skin; large or dark eyes, slit nose, temple spots
  //   3  green skin; brow ridges instead of eyebrows, pointed ears
  //   4  grey or lavender skin; pale hair, forehead dots, vivid eyes
  var ALIEN_RATE = 0.17;

  /* ---------- Jersey colors ---------- */

  // Provisional kit colors, taken from each franchise's logo: the jersey
  // color first, then the trim. Not approved team branding; change freely.
  PB.JERSEY_COLORS = {
    "pioneers": ["#2b853a", "#e7ebe2"], "astronauts": ["#dee5e4", "#3a7c64"], "bandits": ["#23292b", "#c9743f"],
    "nomads": ["#dbbd91", "#8a5333"], "raiders": ["#3b4250", "#6fbf7d"],
    "aliens": ["#983bd2", "#d5d3dd"], "titans": ["#3a2d5c", "#cecada"], "invaders": ["#863aa3", "#1c1436"],
    "guardians": ["#d6d4db", "#4e3084"], "sentinels": ["#2f4176", "#9d7be0"],
    "suns": ["#f2b723", "#c6390c"], "eclipse": ["#1c080d", "#c84828"], "supernova": ["#c94a21", "#ecbb46"],
    "inferno": ["#c85028", "#1a0f14"], "firebirds": ["#9e0d1e", "#e3ad44"],
    "humanoids": ["#2eaabb", "#d9dee6"], "martians": ["#ba4a37", "#3bcad0"], "little-dippers": ["#243e70", "#51a1be"],
    "cowboys": ["#35537b", "#c98660"], "area-51": ["#16303c", "#a4d920"],
    "half-moon": ["#17161f", "#d0a65c"], "burning-sun": ["#eab93c", "#89090f"], "stardust": ["#3a4574", "#d4b063"],
    "angels": ["#eee4d5", "#b08d4f"], "fallen": ["#8c1838", "#c8a560"],
    "comets": ["#9528a9", "#f3a5ea"], "meteors": ["#c226ba", "#d5d0e0"], "asteroids": ["#5e5285", "#d58ad0"],
    "time-travelers": ["#563d8c", "#e07bd2"], "phantoms": ["#d9d4eb", "#5e4b97"]
  };

  // { primary, secondary } for a franchise's jersey. Falls back to the
  // division colors, then to a neutral kit.
  PB.jerseyColors = function (franchiseId) {
    var kit = PB.JERSEY_COLORS[franchiseId];
    if (kit) return { primary: kit[0], secondary: kit[1] };
    var franchise = PB.getFranchise && PB.getFranchise(franchiseId);
    var division = franchise && PB.getDivision && PB.getDivision(franchise.divisionId);
    return division ? division.colors : { primary: "#3b4a6b", secondary: "#e8ecf5" };
  };

  /* ---------- Traits ---------- */

  PB.faceTraits = function (seedValue) {
    var seed = String(seedValue);
    var r = roller(seed);
    var alien = r.chance("alien", ALIEN_RATE) ? r.weighted("alien.look", [[1, 44], [2, 16], [3, 16], [4, 24]]) : 0;

    var tone = Math.floor(r.num("skin", 0, SKIN.length));
    var skin = alien > 1 ? r.pick("skin.alien", ALIEN_SKIN[alien]) : SKIN[tone];
    var dark = alien > 1 ? 0.5 : tone / (SKIN.length - 1);   // 0 light, 1 deep

    // Head
    var shapeId = r.pick("head", Object.keys(HEAD_SHAPES));
    var s = HEAD_SHAPES[shapeId];
    var head = {
      shape: shapeId,
      fw: s[0] + r.num("head.fw", -1.2, 1.2),
      w: s[1] + r.num("head.w", -1.2, 1.2),
      jw: s[2] + r.num("head.jw", -1.5, 1.5),
      cw: s[3] + r.num("head.cw", -1.5, 1.5),
      chinY: s[4] + r.num("head.chin", -1.5, 1.5),
      top: s[5] + r.num("head.top", -1.5, 1.5) - (alien === 2 || alien === 3 ? 3 : 0)
    };

    // Hair
    var style = r.weighted("hair", HAIR_STYLES);
    if (alien === 3 || (alien === 2 && r.chance("hair.alienBald", 0.6))) style = "bald";
    var hairColor;
    if (alien === 4) hairColor = r.weighted("hair.color", [["white", 5], ["grey", 2], ["violet", 2], ["teal", 1]]);
    else if (alien === 2) hairColor = r.weighted("hair.color", [["black", 3], ["white", 3], ["teal", 3], ["blue", 2]]);
    else if (dark > 0.55) hairColor = r.weighted("hair.color", [["black", 62], ["darkBrown", 24], ["brown", 4], ["blonde", 3], ["grey", 3], ["red", 1.5], ["blue", 1], ["pink", 0.7], ["white", 1]]);
    else if (dark > 0.3) hairColor = r.weighted("hair.color", [["black", 40], ["darkBrown", 30], ["brown", 15], ["lightBrown", 4], ["blonde", 3], ["grey", 3], ["auburn", 2], ["blue", 1], ["white", 1], ["violet", 0.7]]);
    else hairColor = r.weighted("hair.color", [["black", 12], ["darkBrown", 22], ["brown", 24], ["lightBrown", 13], ["dirtyBlonde", 9], ["blonde", 8], ["auburn", 4], ["red", 4], ["grey", 3], ["teal", 0.7], ["pink", 0.7]]);
    var hair = {
      style: style,
      color: HAIR[hairColor],
      colorName: hairColor,
      hairline: r.weighted("hair.line", [["round", 5], ["lineup", 4], ["widow", 2], ["receding", 2]]),
      hl: r.num("hair.hl", 60, 67),
      volume: r.num("hair.vol", 0, 1),
      side: r.chance("hair.side", 0.5) ? 1 : -1,
      headband: CAN_WEAR_HEADBAND.indexOf(style) !== -1 && r.chance("hair.band", 0.16)
    };

    // Eyes
    var irisName;
    if (alien) irisName = r.pick("eyes.alien", ["gold", "cyan", "violet", "magenta", "lime", "silver"]);
    else if (dark > 0.5) irisName = r.weighted("eyes.color", [["darkBrown", 60], ["brown", 30], ["hazel", 8], ["green", 1], ["grey", 1]]);
    else if (dark > 0.25) irisName = r.weighted("eyes.color", [["darkBrown", 30], ["brown", 36], ["hazel", 18], ["green", 8], ["blue", 5], ["grey", 3]]);
    else irisName = r.weighted("eyes.color", [["darkBrown", 10], ["brown", 26], ["hazel", 20], ["green", 14], ["blue", 22], ["grey", 8]]);
    var eyes = {
      ex: r.num("eyes.gap", 19.5, 22.5),
      ey: r.num("eyes.y", 102, 106),
      ew: r.num("eyes.w", 8.6, 10.4),
      eh: r.num("eyes.h", 3.3, 4.7) + (alien === 2 ? 1 : 0),
      tilt: r.num("eyes.tilt", -3, 7),
      lid: r.num("eyes.lid", 0, 1),            // how heavy the upper lid is
      lashes: r.chance("eyes.lash", 0.3),
      iris: IRIS[irisName],
      irisName: irisName,
      irisR: alien === 2 ? 5.6 : r.num("eyes.iris", 4.7, 5.3),
      darkSclera: alien === 2 && r.chance("eyes.dark", 0.55),
      glow: alien > 0
    };

    var brows = {
      none: alien === 3,
      thick: r.num("brows.thick", 3.3, 5.8),
      arch: r.num("brows.arch", 0.2, 2.5),
      tilt: r.num("brows.tilt", -4, 8),
      lift: r.num("brows.lift", 9.5, 12.5),
      length: r.num("brows.len", 0.9, 1.15)
    };

    var nose = {
      nw: r.num("nose.w", 7, 9.8) + dark * 2.2,
      ny: r.num("nose.y", 126, 131),
      bridge: r.num("nose.bridge", 0.3, 1),
      tip: r.num("nose.tip", 0, 1),
      slit: alien === 2
    };

    var mouth = {
      my: nose.ny + r.num("mouth.y", 15.5, 18.5),
      mw: r.num("mouth.w", 14, 18.5),
      ul: r.num("mouth.upper", 2.2, 3.8) + dark * 0.9,
      ll: r.num("mouth.lower", 3.4, 5.4) + dark * 1.2,
      smile: r.num("mouth.smile", -0.8, 2.2)
    };

    var facial = { style: alien === 2 || alien === 3 ? "none" : r.weighted("facial", FACIAL), length: r.num("facial.len", 0, 1) };

    var body = { neck: r.num("neck", 25.5, 30), shoulder: r.num("shoulder", 76, 83) };

    var ears = {
      size: r.num("ears", 0.85, 1.15),
      pointed: alien === 3 || (alien === 1 && r.chance("ears.point", 0.6)) || (alien === 4 && r.chance("ears.point", 0.5)),
      fin: alien === 2
    };

    var marks = "none";
    if (alien === 1) marks = r.chance("marks", 0.55) ? "cheekLights" : "none";
    else if (alien === 2) marks = r.pick("marks", ["templeSpots", "templeSpots", "cheekStripes"]);
    else if (alien === 3) marks = "ridges";
    else if (alien === 4) marks = r.pick("marks", ["foreheadDots", "foreheadDots", "cheekStripes"]);
    else if (dark < 0.35 && r.chance("freckles", 0.12)) marks = "freckles";

    return { version: 1, seed: seed, alien: alien, skin: skin, tone: tone, head: head, hair: hair, eyes: eyes, brows: brows,
      nose: nose, mouth: mouth, facial: facial, body: body, ears: ears, marks: marks, markSide: r.num("marks.jitter", 0, 1) };
  };

  /* ---------- Drawing helpers ---------- */

  function f(n) { return Math.round(n * 10) / 10; }
  // "x y" for a point mirrored about the centre line when side is -1.
  function pt(side, dx, y) { return f(100 + side * dx) + " " + f(y); }

  var counter = 0;

  /* ---------- The portrait ---------- */

  PB.faceSVG = function (seedValue, options) {
    options = options || {};
    var t = PB.faceTraits(seedValue);
    var colors = options.colors || { primary: "#3b4a6b", secondary: "#e8ecf5" };
    var uid = "pf" + hash(t.seed).toString(36) + (counter++).toString(36);
    var H = t.head, E = t.eyes, B = t.brows, N = t.nose, M = t.mouth, hair = t.hair;

    // Skin colors. Human skin shades toward a warm dark; other skin toward
    // a cool one.
    var skin = t.skin;
    var deep = t.alien > 1 ? "#0f2233" : "#3a1508";
    var shade = mix(skin, deep, 0.34);
    var shadeDeep = mix(skin, deep, 0.58);
    var light = mix(skin, t.alien > 1 ? "#e8fbff" : "#fff1e2", 0.38);
    var line = mix(skin, deep, 0.78);
    var lip = t.alien > 1 ? mix(skin, deep, 0.3) : mix(skin, luminance(skin) > 0.55 ? "#b4474a" : "#3e1410", 0.42);

    var hc = hair.color;
    var hairDark = mix(hc, "#05060a", 0.45);
    var hairLight = mix(hc, "#ffffff", luminance(hc) > 0.5 ? 0.35 : 0.2);
    var browColor = luminance(hc) > 0.62 ? mix(hc, "#4a3a2c", 0.55) : mix(hc, "#000000", 0.15);

    var out = [];
    var defs = [];
    function grad(id, attrs, stops) {
      defs.push("<" + attrs.split(" ")[0] + ' id="' + uid + id + '" ' + attrs.split(" ").slice(1).join(" ") + ">" +
        stops.map(function (s) {
          return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] === undefined ? "" : ' stop-opacity="' + s[2] + '"') + "/>";
        }).join("") + "</" + attrs.split(" ")[0] + ">");
      return "url(#" + uid + id + ")";
    }
    var gSkin = grad("s", 'radialGradient cx="0.42" cy="0.34" r="0.8"', [[0, light], [0.5, skin], [1, shade]]);
    var gShadow = grad("d", "radialGradient", [[0, shadeDeep, 0.55], [0.6, shadeDeep, 0.2], [1, shadeDeep, 0]]);
    var gLight = grad("l", "radialGradient", [[0, light, 0.75], [1, light, 0]]);
    var gNeck = grad("n", 'linearGradient x1="0" x2="1" y1="0" y2="0"', [[0, shade], [0.3, skin], [0.62, skin], [1, shadeDeep]]);
    var gBody = grad("b", 'linearGradient x1="0" x2="0" y1="0" y2="1"', [[0, mix(skin, light, 0.3)], [1, shade]]);
    var jerseyDark = mix(colors.primary, "#05060f", 0.42);
    var gJersey = grad("j", 'linearGradient x1="0" x2="1" y1="0" y2="1"', [[0, mix(colors.primary, "#ffffff", 0.16)], [0.45, colors.primary], [1, jerseyDark]]);
    var gHair = grad("h", 'linearGradient x1="0.2" x2="0.8" y1="0" y2="1"', [[0, hairLight], [0.35, hc], [1, hairDark]]);

    function blob(cx, cy, rx, ry, fill, opacity) {
      return '<ellipse cx="' + f(cx) + '" cy="' + f(cy) + '" rx="' + f(rx) + '" ry="' + f(ry) + '" fill="' + fill + '"' +
        (opacity === undefined ? "" : ' opacity="' + opacity + '"') + "/>";
    }
    function path(d, attrs) { return '<path d="' + d + '" ' + attrs + "/>"; }

    /* ----- Geometry shared by several layers ----- */

    // Half-width of the head at height y.
    function halfWidth(y) {
      if (y <= 76) return H.fw;
      if (y <= 108) return H.fw + (H.w - H.fw) * (y - 76) / 32;
      if (y <= 144) return H.w + (H.jw - H.w) * Math.pow((y - 108) / 36, 1.5);
      return H.jw;
    }

    // One side of the head outline, top to chin, as path commands.
    function headSide(side, fromJaw) {
      var top = fromJaw ? "" :
        "C" + pt(side, H.fw * 0.6, H.top) + " " + pt(side, H.fw, H.top + 12) + " " + pt(side, H.fw, 76) +
        "C" + pt(side, H.fw + 0.5, 88) + " " + pt(side, H.w, 94) + " " + pt(side, H.w, 108);
      return top +
        "C" + pt(side, H.w, 122) + " " + pt(side, H.jw + 4, 134) + " " + pt(side, H.jw, 144) +
        "C" + pt(side, H.jw - 5, 156) + " " + pt(side, H.cw + 8, H.chinY - 1.5) + " " + pt(side, H.cw * 0.55, H.chinY) +
        "C" + pt(side, H.cw * 0.3, H.chinY + 0.7) + " " + pt(side, 2, H.chinY + 0.9) + " " + pt(side, 0, H.chinY + 0.9);
    }
    // The same side travelled chin to top, for closing the outline.
    function headSideUp(side) {
      return "C" + pt(side, 2, H.chinY + 0.9) + " " + pt(side, H.cw * 0.3, H.chinY + 0.7) + " " + pt(side, H.cw * 0.55, H.chinY) +
        "C" + pt(side, H.cw + 8, H.chinY - 1.5) + " " + pt(side, H.jw - 5, 156) + " " + pt(side, H.jw, 144) +
        "C" + pt(side, H.jw + 4, 134) + " " + pt(side, H.w, 122) + " " + pt(side, H.w, 108) +
        "C" + pt(side, H.w, 94) + " " + pt(side, H.fw + 0.5, 88) + " " + pt(side, H.fw, 76) +
        "C" + pt(side, H.fw, H.top + 12) + " " + pt(side, H.fw * 0.6, H.top) + " " + pt(side, 0, H.top);
    }
    var headPath = "M100 " + f(H.top) + headSide(1) + headSideUp(-1) + "Z";

    // The skull from one side over the top to the other, pushed out by e.
    // Starts at the left at height sideY and ends at the right.
    function skullOver(e, sideY, topExtra) {
      var X = H.fw + e, T = H.top - e - (topExtra || 0);
      return "M" + pt(-1, halfWidth(sideY) + e, sideY) + "L" + pt(-1, X, 76) +
        "C" + pt(-1, X, T + 12) + " " + pt(-1, X * 0.6, T) + " 100 " + f(T) +
        "C" + pt(1, X * 0.6, T) + " " + pt(1, X, T + 12) + " " + pt(1, X, 76) +
        "L" + pt(1, halfWidth(sideY) + e, sideY);
    }
    // The hairline, right to left, ending at the left at height sideY.
    // sb is how wide the sideburn is.
    function hairlineBack(sideY, sb, kind, hl) {
      var k = kind || hair.hairline;
      var y = hl || hair.hl;
      var inX = H.fw - 5.5;
      var mid;
      if (k === "lineup") {
        mid = "L" + pt(1, inX - 1, y + 2) + "Q" + pt(1, inX - 1.5, y) + " " + pt(1, inX - 5, y) +
          "L" + pt(-1, inX - 5, y) + "Q" + pt(-1, inX - 1.5, y) + " " + pt(-1, inX - 1, y + 2);
      } else if (k === "widow") {
        mid = "C" + pt(1, inX - 1, y + 1) + " " + pt(1, 15, y - 3) + " " + pt(1, 0, y + 5) +
          "C" + pt(-1, 15, y - 3) + " " + pt(-1, inX - 1, y + 1) + " " + pt(-1, inX, 82);
      } else if (k === "receding") {
        mid = "C" + pt(1, inX - 3, y - 9) + " " + pt(1, 17, y - 7) + " " + pt(1, 0, y + 2) +
          "C" + pt(-1, 17, y - 7) + " " + pt(-1, inX - 3, y - 9) + " " + pt(-1, inX, 82);
      } else {
        mid = "C" + pt(1, inX - 0.5, y + 5) + " " + pt(1, H.fw * 0.55, y) + " " + pt(1, 0, y) +
          "C" + pt(-1, H.fw * 0.55, y) + " " + pt(-1, inX - 0.5, y + 5) + " " + pt(-1, inX, 82);
      }
      return "L" + pt(1, halfWidth(sideY) - sb, sideY) + "L" + pt(1, inX, 82) + mid +
        (k === "lineup" ? "L" + pt(-1, inX, 82) : "") + "L" + pt(-1, halfWidth(sideY) - sb, sideY) + "Z";
    }
    function cap(e, sideY, sb, kind, topExtra) { return skullOver(e, sideY, topExtra) + hairlineBack(sideY, sb, kind); }

    // A lumpy closed outline around an ellipse, for curls and afros.
    function scallop(cx, cy, rx, ry, bumps, amp, name) {
      var rnd = stream(t.seed, "hair.shape." + name);
      var d = "";
      for (var i = 0; i <= bumps; i++) {
        var a = (i / bumps) * Math.PI * 2 - Math.PI / 2;
        var x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry;
        if (i === 0) { d = "M" + f(x) + " " + f(y); continue; }
        var am = ((i - 0.5) / bumps) * Math.PI * 2 - Math.PI / 2;
        var push = amp * (0.75 + rnd() * 0.5);
        d += "Q" + f(cx + Math.cos(am) * (rx + push)) + " " + f(cy + Math.sin(am) * (ry + push)) + " " + f(x) + " " + f(y);
      }
      return d + "Z";
    }

    /* ----- Backdrop ----- */

    if (options.background) {
      var bgTop = mix(colors.primary, "#0b0e1e", 0.5), bgBottom = mix(colors.primary, "#05060f", 0.86);
      var gBg = grad("g", 'radialGradient cx="0.5" cy="0.36" r="0.85"', [[0, bgTop], [1, bgBottom]]);
      out.push('<rect x="0" y="0" width="200" height="240" fill="' + gBg + '"/>');
      out.push(path("M-20 240L120 -10L170 -10L30 240Z", 'fill="' + colors.secondary + '" opacity="0.07"'));
      out.push(path("M70 240L210 -10L226 -10L86 240Z", 'fill="' + colors.secondary + '" opacity="0.05"'));
    }

    /* ----- Hair behind the head ----- */

    // The head is drawn at full size and set a little smaller on the
    // body, so players read as athletes rather than avatars.
    var HEAD_GROUP = '<g transform="translate(100 174) scale(0.9) translate(-100 -174)">';
    out.push(HEAD_GROUP);
    var style = hair.style;
    var vol = hair.volume;
    if (style === "afro") {
      out.push(path(scallop(100, H.top + 30, H.fw + 17 + vol * 8, 40 + vol * 7, 22, 4.5, "afro"), 'fill="' + gHair + '"'));
    } else if (style === "long") {
      out.push(path("M" + pt(-1, H.fw + 8, 70) + "C" + pt(-1, H.fw + 15, 112) + " " + pt(-1, H.w + 17, 160) + " " + pt(-1, H.w + 11, 206) +
        "L" + pt(1, H.w + 11, 206) + "C" + pt(1, H.w + 17, 160) + " " + pt(1, H.fw + 15, 112) + " " + pt(1, H.fw + 8, 70) +
        "C" + pt(1, H.fw, H.top - 10) + " " + pt(-1, H.fw, H.top - 10) + " " + pt(-1, H.fw + 8, 70) + "Z", 'fill="' + hairDark + '"'));
    } else if (style === "locs" || style === "braids") {
      var strands = style === "locs" ? 11 : 15;
      var sw = style === "locs" ? 6.6 : 3.6;
      var rs = stream(t.seed, "hair.strands");
      for (var i = 0; i < strands; i++) {
        var u = i / (strands - 1);                 // 0 left, 1 right
        var sx = 100 + (u - 0.5) * 2 * (H.fw + 1);
        var ex2 = 100 + (u - 0.5) * 2 * (H.w + 13 + rs() * 5);
        var ey2 = 168 + rs() * 30 + vol * 12;
        out.push(path("M" + f(sx) + " " + f(H.top + 18) + "Q" + f(ex2 + (u - 0.5) * 14) + " " + f(100 + rs() * 10) + " " + f(ex2) + " " + f(ey2),
          'fill="none" stroke="' + (i % 2 ? hc : mix(hc, hairDark, 0.6)) + '" stroke-width="' + sw + '" stroke-linecap="round"'));
      }
    } else if (style === "ponytail") {
      var ps = hair.side;
      out.push(path("M" + pt(ps, 14, 96) + "C" + pt(ps, H.w + 18, 106) + " " + pt(ps, H.w + 21, 160) + " " + pt(ps, H.w + 3, 200) +
        "C" + pt(ps, H.w - 6, 172) + " " + pt(ps, H.w - 8, 140) + " " + pt(ps, 8, 122) + "Z", 'fill="' + gHair + '"'));
    } else if (style === "topknot") {
      out.push(blob(100, H.top - 7 - vol * 3, 10.5 + vol * 2, 10 + vol * 2, gHair));
      out.push(path("M" + f(92) + " " + f(H.top - 9) + "Q100 " + f(H.top - 16) + " 108 " + f(H.top - 9), 'fill="none" stroke="' + hairLight + '" stroke-width="1.2" opacity="0.5" stroke-linecap="round"'));
    }

    out.push("</g>");

    /* ----- Shoulders, neck and jersey ----- */

    var nk = t.body.neck, sh = t.body.shoulder;
    function shoulder(side) {
      return "L" + pt(side, nk, 176) + "C" + pt(side, nk + 2, 188) + " " + pt(side, sh - 20, 191) + " " + pt(side, sh - 2, 204) +
        "C" + pt(side, sh + 12, 212) + " " + pt(side, sh + 17, 226) + " " + pt(side, sh + 18, 244);
    }
    out.push(path("M" + pt(-1, nk, 146) + shoulder(-1) + "L" + pt(1, sh + 18, 244) +
      "C" + pt(1, sh + 17, 226) + " " + pt(1, sh + 12, 212) + " " + pt(1, sh - 2, 204) +
      "C" + pt(1, sh - 20, 191) + " " + pt(1, nk + 2, 188) + " " + pt(1, nk, 176) + "L" + pt(1, nk, 146) + "Z", 'fill="' + gBody + '"'));
    // The neck, lit from the left, with the shadow the jaw throws on it.
    out.push(path("M" + pt(-1, nk, 146) + "L" + pt(-1, nk, 178) + "Q100 " + f(196) + " " + pt(1, nk, 178) + "L" + pt(1, nk, 146) + "Z", 'fill="' + gNeck + '"'));
    out.push(blob(100, H.chinY + 5, nk + 1, 15, gShadow));
    // The jaw's own shadow: the head outline dropped onto the neck.
    defs.push('<clipPath id="' + uid + 'c"><rect x="' + f(100 - nk) + '" y="120" width="' + f(nk * 2) + '" height="80"/></clipPath>');
    out.push('<g clip-path="url(#' + uid + 'c)">' + HEAD_GROUP +
      path(headPath, 'fill="' + shadeDeep + '" opacity="0.4" transform="translate(0 7)"') +
      path(headPath, 'fill="' + shadeDeep + '" opacity="0.45" transform="translate(0 3)"') + "</g></g>");
    // Collarbones
    out.push(path("M" + pt(-1, 9, 199) + "Q" + pt(-1, 26, 196) + " " + pt(-1, 44, 200), 'fill="none" stroke="' + shade + '" stroke-width="1.6" opacity="0.5" stroke-linecap="round"'));
    out.push(path("M" + pt(1, 9, 199) + "Q" + pt(1, 26, 196) + " " + pt(1, 44, 200), 'fill="none" stroke="' + shade + '" stroke-width="1.6" opacity="0.5" stroke-linecap="round"'));
    out.push(blob(100 - sh + 14, 214, 16, 12, gLight, 0.55));

    // Jersey: a tank top with a ribbed collar and armholes in the trim color.
    var sIn = nk + 10, sOut = nk + 33;
    var neckDepth = 214;
    function strapTop(side) {     // the top edge of a strap, lying on the shoulder
      return "M" + pt(side, sIn, 187.5) + "Q" + pt(side, (sIn + sOut) / 2, 189.5) + " " + pt(side, sOut, 196.5);
    }
    var armhole = function (side) { return "C" + pt(side, sOut + 2, 214) + " " + pt(side, sOut - 6, 230) + " " + pt(side, sOut - 5, 244); };
    var collar = "M" + pt(-1, sIn, 187.5) + "C" + pt(-1, sIn - 1, 203) + " " + pt(-1, 13, neckDepth) + " 100 " + neckDepth +
      "C" + pt(1, 13, neckDepth) + " " + pt(1, sIn - 1, 203) + " " + pt(1, sIn, 187.5);
    out.push(path(collar + "Q" + pt(1, (sIn + sOut) / 2, 189.5) + " " + pt(1, sOut, 196.5) + armhole(1) + "L" + pt(-1, sOut - 5, 244) +
      "C" + pt(-1, sOut - 6, 230) + " " + pt(-1, sOut + 2, 214) + " " + pt(-1, sOut, 196.5) + "Q" + pt(-1, (sIn + sOut) / 2, 189.5) + " " + pt(-1, sIn, 187.5) + "Z",
      'fill="' + gJersey + '"'));
    // A soft fold of light down the chest
    out.push(path("M" + pt(-1, 20, 216) + "Q" + pt(-1, 26, 230) + " " + pt(-1, 22, 244) + "L" + pt(-1, 6, 244) + "Q" + pt(-1, 10, 230) + " " + pt(-1, 20, 216) + "Z", 'fill="#ffffff" opacity="0.08"'));
    var trim = colors.secondary, piping = mix(colors.secondary, "#05060f", 0.55);
    out.push(path(collar, 'fill="none" stroke="' + trim + '" stroke-width="5.2" stroke-linejoin="round"'));
    out.push(path(collar, 'fill="none" stroke="' + piping + '" stroke-width="0.9" opacity="0.55"'));
    [-1, 1].forEach(function (side) {
      var edge = "M" + pt(side, sOut, 196.5) + armhole(side);
      out.push(path(edge, 'fill="none" stroke="' + trim + '" stroke-width="5" stroke-linecap="butt"'));
      out.push(path(edge, 'fill="none" stroke="' + piping + '" stroke-width="0.9" opacity="0.55"'));
      out.push(path(strapTop(side), 'fill="none" stroke="' + jerseyDark + '" stroke-width="1.2" opacity="0.6"'));
    });

    /* ----- Ears ----- */

    out.push(HEAD_GROUP);

    [-1, 1].forEach(function (side) {
      var x = H.w + 0.5, sz = t.ears.size;
      var earFill = side === 1 ? shade : mix(skin, shade, 0.45);
      if (t.ears.fin) {
        out.push(path("M" + pt(side, x - 3, 102) + "L" + pt(side, x + 6 * sz, 97) + "L" + pt(side, x + 3.5 * sz, 106) + "L" + pt(side, x + 6.5 * sz, 109) +
          "L" + pt(side, x + 3 * sz, 114) + "L" + pt(side, x + 4.5 * sz, 121) + "L" + pt(side, x - 3, 122) + "Z", 'fill="' + earFill + '"'));
      } else if (t.ears.pointed) {
        out.push(path("M" + pt(side, x - 4, 104) + "C" + pt(side, x + 3, 98) + " " + pt(side, x + 7.5 * sz, 93) + " " + pt(side, x + 10 * sz, 87) +
          "C" + pt(side, x + 9 * sz, 102) + " " + pt(side, x + 8 * sz, 118) + " " + pt(side, x - 2, 126) + "Z", 'fill="' + earFill + '"'));
        out.push(path("M" + pt(side, x + 1, 106) + "Q" + pt(side, x + 5 * sz, 99) + " " + pt(side, x + 7.6 * sz, 93), 'fill="none" stroke="' + shadeDeep + '" stroke-width="1.1" opacity="0.6" stroke-linecap="round"'));
      } else {
        out.push('<ellipse cx="' + f(100 + side * (x + 1.5)) + '" cy="113" rx="' + f(6.2 * sz) + '" ry="' + f(12 * sz) + '" fill="' + earFill + '"/>');
        out.push(path("M" + pt(side, x + 4.5 * sz, 105) + "C" + pt(side, x + 1, 108) + " " + pt(side, x + 1.5, 116) + " " + pt(side, x + 3.5 * sz, 120),
          'fill="none" stroke="' + shadeDeep + '" stroke-width="1.3" opacity="0.6" stroke-linecap="round"'));
      }
    });

    /* ----- Head and its shading ----- */

    out.push(path(headPath, 'fill="' + gSkin + '"'));
    // Cheeks and jaw fall into shadow, more on the right
    out.push(blob(100 + H.w - 8, 128, 13, 26, gShadow, 0.85));
    out.push(blob(100 - H.w + 7, 132, 10, 22, gShadow, 0.5));
    out.push(blob(100, H.chinY - 3, H.cw + 12, 6, gShadow, 0.35));
    // Temples
    out.push(blob(100 + H.fw - 3, 84, 8, 16, gShadow, 0.5));
    // Light on the forehead, cheekbone and chin
    out.push(blob(93, H.top + 36, 21, 12, gLight, 0.6));
    out.push(blob(100 - E.ex - 3, E.ey + 15, 10, 6.5, gLight, 0.5));
    out.push(blob(100 + E.ex + 1, E.ey + 15, 8, 5.5, gLight, 0.28));
    out.push(blob(99, H.chinY - 9, 8, 5, gLight, 0.4));
    // Eye sockets
    out.push(blob(100 - E.ex, E.ey - 2.5, 13.5, 8.5, gShadow, 0.55));
    out.push(blob(100 + E.ex, E.ey - 2.5, 13.5, 8.5, gShadow, 0.7));

    // A thin cool rim of light along the shaded cheek
    out.push(path("M" + pt(1, H.w, 104) + headSide(1, true).split("C").slice(0, 2).join("C"),
      'fill="none" stroke="' + mix(colors.secondary, "#ffffff", 0.5) + '" stroke-width="1.5" opacity="0.2" stroke-linecap="round"'));

    /* ----- Markings under the features ----- */

    var accent = E.iris;
    if (t.marks === "freckles") {
      var rf = stream(t.seed, "marks.dots");
      for (var k = 0; k < 16; k++) {
        var fx = 100 + (rf() - 0.5) * 2 * (E.ex + 10), fy = E.ey + 10 + rf() * 9;
        out.push('<circle cx="' + f(fx) + '" cy="' + f(fy) + '" r="' + f(0.5 + rf() * 0.45) + '" fill="' + shadeDeep + '" opacity="0.45"/>');
      }
    } else if (t.marks === "cheekLights") {
      [-1, 1].forEach(function (side) {
        for (var k = 0; k < 3; k++) {
          out.push('<circle cx="' + f(100 + side * (E.ex + 5 + k * 3.6)) + '" cy="' + f(E.ey + 11 + k * 1.5) + '" r="' + f(1.15 - k * 0.2) + '" fill="' + accent + '" opacity="' + f(0.85 - k * 0.15) + '"/>');
        }
      });
    } else if (t.marks === "cheekStripes") {
      [-1, 1].forEach(function (side) {
        for (var k = 0; k < 2; k++) {
          out.push(path("M" + pt(side, E.ex + 2 + k * 2, E.ey + 11 + k * 5) + "Q" + pt(side, E.ex + 9, E.ey + 12 + k * 5) + " " + pt(side, E.ex + 15 - k * 2, E.ey + 9 + k * 5),
            'fill="none" stroke="' + mix(skin, deep, 0.5) + '" stroke-width="1.7" opacity="0.6" stroke-linecap="round"'));
        }
      });
    } else if (t.marks === "templeSpots") {
      var rsp = stream(t.seed, "marks.dots");
      [-1, 1].forEach(function (side) {
        for (var k = 0; k < 7; k++) {
          var yy = 74 + k * 11.5;
          var xx = (yy < 150 ? halfWidth(yy) - 4.5 : nk - 4) - rsp() * 1.5;
          out.push('<ellipse cx="' + f(100 + side * xx) + '" cy="' + f(yy) + '" rx="' + f(1.6 + rsp() * 0.8) + '" ry="' + f(2.3 + rsp()) + '" fill="' + mix(skin, deep, 0.5) + '" opacity="0.6"/>');
        }
      });
    } else if (t.marks === "foreheadDots") {
      for (var d2 = -2; d2 <= 2; d2++) {
        out.push('<circle cx="' + f(100 + d2 * 7) + '" cy="' + f(E.ey - 22 - Math.abs(d2) * -1.6 - 4) + '" r="' + f(1.5 - Math.abs(d2) * 0.22) + '" fill="' + accent + '" opacity="0.8"/>');
      }
    } else if (t.marks === "ridges") {
      for (var q = 0; q < 3; q++) {
        var ry2 = E.ey - 19 - q * 6.5, rw = 15 - q * 3.5;
        out.push(path("M" + pt(-1, rw, ry2 + 2) + "Q100 " + f(ry2 - 3) + " " + pt(1, rw, ry2 + 2), 'fill="none" stroke="' + shadeDeep + '" stroke-width="1.7" opacity="0.5" stroke-linecap="round"'));
        out.push(path("M" + pt(-1, rw, ry2 + 3.6) + "Q100 " + f(ry2 - 1.4) + " " + pt(1, rw, ry2 + 3.6), 'fill="none" stroke="' + light + '" stroke-width="1.2" opacity="0.45" stroke-linecap="round"'));
      }
    }

    /* ----- Facial hair ----- */

    var fs = t.facial.style, bl = t.facial.length * 9;
    var my = M.my, mw = M.mw, ny = N.ny;
    function mustache() {
      var mt = my - M.ul - 3.6;      // top of the mustache, just under the nose
      return "M" + pt(-1, mw + 3.5, my - 0.5) + "C" + pt(-1, mw, mt - 0.5) + " " + pt(-1, 5.5, mt - 1.8) + " 100 " + f(mt) +
        "C" + pt(1, 5.5, mt - 1.8) + " " + pt(1, mw, mt - 0.5) + " " + pt(1, mw + 3.5, my - 0.5) +
        "C" + pt(1, mw - 2, my - 3.4) + " " + pt(1, 5, my - 4.6) + " 100 " + f(my - 3.4) +
        "C" + pt(-1, 5, my - 4.6) + " " + pt(-1, mw - 2, my - 3.4) + " " + pt(-1, mw + 3.5, my - 0.5) + "Z";
    }
    function fullBeard(extra) {
      function outer(side) {
        return "C" + pt(side, H.w + 0.2, 124) + " " + pt(side, H.jw + 3.6, 138) + " " + pt(side, H.jw + 0.6, 148 + extra * 0.3) +
          "C" + pt(side, H.jw - 5, 160 + extra * 0.7) + " " + pt(side, H.cw + 8, H.chinY + 1.5 + extra) + " " + pt(side, 0, H.chinY + 2.5 + extra);
      }
      function outerUp(side) {
        return "C" + pt(side, H.cw + 8, H.chinY + 1.5 + extra) + " " + pt(side, H.jw - 5, 160 + extra * 0.7) + " " + pt(side, H.jw + 0.6, 148 + extra * 0.3) +
          "C" + pt(side, H.jw + 3.6, 138) + " " + pt(side, H.w + 0.2, 124) + " " + pt(side, H.w - 0.3, 104);
      }
      return "M" + pt(-1, H.w - 0.3, 104) + outer(-1) + outerUp(1) + "L" + pt(1, H.w - 7, 106) +
        "C" + pt(1, H.w - 9, 126) + " " + pt(1, mw + 11, my - 7) + " " + pt(1, mw + 4, my - 2.5) +
        "C" + pt(1, mw, my - 9.5) + " " + pt(1, 6, ny + 4.4) + " 100 " + f(ny + 6.2) +
        "C" + pt(-1, 6, ny + 4.4) + " " + pt(-1, mw, my - 9.5) + " " + pt(-1, mw + 4, my - 2.5) +
        "C" + pt(-1, mw + 11, my - 7) + " " + pt(-1, H.w - 9, 126) + " " + pt(-1, H.w - 7, 106) + "Z";
    }
    function chinPiece() {
      return "M" + pt(-1, mw + 3.5, my - 0.5) + "C" + pt(-1, mw + 5.5, my + 13) + " " + pt(-1, H.cw + 1, H.chinY + 0.6) + " 100 " + f(H.chinY + 1.2) +
        "C" + pt(1, H.cw + 1, H.chinY + 0.6) + " " + pt(1, mw + 5.5, my + 13) + " " + pt(1, mw + 3.5, my - 0.5) +
        "C" + pt(1, mw + 0.5, my + 6.5) + " " + pt(1, 6, my + M.ll + 4.5) + " 100 " + f(my + M.ll + 4.5) +
        "C" + pt(-1, 6, my + M.ll + 4.5) + " " + pt(-1, mw + 0.5, my + 6.5) + " " + pt(-1, mw + 3.5, my - 0.5) + "Z";
    }
    var beardFill = 'fill="' + mix(hc, hairDark, 0.35) + '"';
    if (fs === "stubble") {
      out.push(path(fullBeard(0), 'fill="' + hairDark + '" opacity="' + (luminance(skin) < 0.4 ? 0.2 : 0.13) + '"'));
    } else if (fs === "beard" || fs === "longBeard") {
      var ext = fs === "longBeard" ? 8 + bl : bl * 0.45;
      out.push(path(fullBeard(ext), beardFill + ' opacity="0.96"'));
      out.push(path("M" + pt(-1, H.jw - 6, 150) + "Q100 " + f(H.chinY + ext - 2) + " " + pt(1, H.jw - 6, 150), 'fill="none" stroke="' + hairLight + '" stroke-width="1.4" opacity="0.18" stroke-linecap="round"'));
    } else if (fs === "goatee") {
      out.push(path(mustache(), beardFill));
      out.push(path(chinPiece(), beardFill));
    } else if (fs === "mustache") {
      out.push(path(mustache(), beardFill));
    } else if (fs === "soulPatch") {
      out.push(path("M" + pt(-1, 4.5, my + M.ll + 2.6) + "Q100 " + f(my + M.ll + 1.6) + " " + pt(1, 4.5, my + M.ll + 2.6) + "Q" + pt(1, 3, my + M.ll + 10) + " 100 " + f(my + M.ll + 11) +
        "Q" + pt(-1, 3, my + M.ll + 10) + " " + pt(-1, 4.5, my + M.ll + 2.6) + "Z", beardFill));
      out.push(path(fullBeard(0), 'fill="' + hairDark + '" opacity="0.1"'));
    } else if (fs === "chinstrap") {
      out.push('<g transform="translate(100 108) scale(0.955 0.972) translate(-100 -108)">' +
        path("M" + pt(-1, H.w, 106) + headSide(-1, true) + headSideUp(1).split("C").slice(0, 4).join("C") + "L" + pt(1, H.w, 106),
          'fill="none" stroke="' + mix(hc, hairDark, 0.35) + '" stroke-width="5.4" stroke-linecap="butt"') + "</g>");
    }

    /* ----- Mouth ----- */

    var lipUpper = mix(lip, deep, 0.22), lipLower = mix(lip, light, 0.12);
    var corner = -M.smile * 0.55;
    out.push(blob(100, my + M.ll + 4.5, mw * 0.72, 3.4, gShadow, 0.75));
    out.push(path("M" + pt(-1, mw, my + corner) + "C" + pt(-1, mw * 0.5, my - M.ul) + " " + pt(-1, 3.2, my - M.ul - 0.9) + " 100 " + f(my - M.ul + 0.9) +
      "C" + pt(1, 3.2, my - M.ul - 0.9) + " " + pt(1, mw * 0.5, my - M.ul) + " " + pt(1, mw, my + corner) +
      "Q100 " + f(my + 2.4 + M.smile * 0.5) + " " + pt(-1, mw, my + corner) + "Z", 'fill="' + lipUpper + '"'));
    out.push(path("M" + pt(-1, mw - 0.8, my + corner + 0.3) + "Q100 " + f(my + 2.4 + M.smile * 0.5) + " " + pt(1, mw - 0.8, my + corner + 0.3) +
      "C" + pt(1, mw * 0.55, my + M.ll + 1.2) + " " + pt(-1, mw * 0.55, my + M.ll + 1.2) + " " + pt(-1, mw - 0.8, my + corner + 0.3) + "Z", 'fill="' + lipLower + '"'));
    out.push(blob(98.5, my + M.ll * 0.55 + 1, mw * 0.36, M.ll * 0.26, gLight, 0.7));
    out.push(path("M" + pt(-1, mw + 0.6, my + corner) + "Q100 " + f(my + 2.5 + M.smile * 0.5) + " " + pt(1, mw + 0.6, my + corner),
      'fill="none" stroke="' + mix(line, "#000000", 0.25) + '" stroke-width="1.15" stroke-linecap="round" opacity="0.85"'));
    // The corners tuck into the cheeks
    [-1, 1].forEach(function (side) {
      out.push(path("M" + pt(side, mw + 0.4, my + corner - 1.4) + "Q" + pt(side, mw + 1.9, my + corner) + " " + pt(side, mw + 0.6, my + corner + 1.6),
        'fill="none" stroke="' + shadeDeep + '" stroke-width="1" opacity="0.45" stroke-linecap="round"'));
    });
    // The groove above the lip
    out.push(blob(100, (ny + my - M.ul) / 2 + 2, 2.6, 3.2, gShadow, 0.5));

    /* ----- Nose ----- */

    var nw = N.nw;
    if (N.slit) {
      [-1, 1].forEach(function (side) {
        out.push(path("M" + pt(side, 2.2, ny - 6) + "Q" + pt(side, 4.6, ny - 1) + " " + pt(side, 3.4, ny + 2.4),
          'fill="none" stroke="' + line + '" stroke-width="1.8" opacity="0.75" stroke-linecap="round"'));
      });
      out.push(blob(100, ny - 8, 4, 12, gLight, 0.35));
    } else {
      // The shaded side of the bridge and the lit ridge
      out.push(path("M" + f(100 + 2.6) + " " + f(E.ey + 2) + "C" + f(100 + 4.4) + " " + f(E.ey + 12) + " " + f(100 + nw * 0.72) + " " + f(ny - 11) + " " + f(100 + nw * 0.95) + " " + f(ny - 2) +
        "L" + f(100 + nw * 0.3) + " " + f(ny - 1) + "C" + f(100 + 2.6) + " " + f(ny - 10) + " " + f(101.2) + " " + f(E.ey + 12) + " " + f(100.6) + " " + f(E.ey + 2) + "Z",
        'fill="' + shadeDeep + '" opacity="' + f(0.16 + N.bridge * 0.16) + '"'));
      out.push(blob(98.6, (E.ey + ny) / 2 + 1, 2.3, (ny - E.ey) / 2 - 3, gLight, 0.55));
      out.push(blob(99, ny - 4.5, 4.6 + N.tip, 3.8, gLight, 0.8));
      // Wings and nostrils
      [-1, 1].forEach(function (side) {
        out.push(path("M" + pt(side, nw * 0.9, ny - 6) + "C" + pt(side, nw + 1.6, ny - 4) + " " + pt(side, nw + 1.4, ny + 2.6) + " " + pt(side, nw * 0.5, ny + 2.4),
          'fill="none" stroke="' + line + '" stroke-width="1.25" opacity="' + (side === 1 ? 0.6 : 0.42) + '" stroke-linecap="round"'));
        out.push('<ellipse cx="' + f(100 + side * nw * 0.5) + '" cy="' + f(ny + 1) + '" rx="' + f(nw * 0.27) + '" ry="1.45" fill="' + mix(line, "#000000", 0.35) + '" opacity="0.72" transform="rotate(' + (side * -14) + " " + f(100 + side * nw * 0.5) + " " + f(ny + 1) + ')"/>');
      });
      out.push(path("M" + pt(-1, nw * 0.42, ny + 2.6) + "Q100 " + f(ny + 5 + N.tip) + " " + pt(1, nw * 0.42, ny + 2.6),
        'fill="none" stroke="' + line + '" stroke-width="1.15" opacity="0.5" stroke-linecap="round"'));
      out.push(blob(100.5, ny + 5.6, nw * 0.8, 2.6, gShadow, 0.7));
    }

    /* ----- Eyes ----- */

    var ew = E.ew, eh = E.eh;
    // Local shape with the inner corner at -ew.
    var upper = "M" + f(-ew) + " 0.9C" + f(-ew * 0.55) + " " + f(-eh * 1.25) + " " + f(ew * 0.35) + " " + f(-eh * 1.3) + " " + f(ew) + " " + f(-0.4);
    var eyeShape = upper + "C" + f(ew * 0.45) + " " + f(eh * 0.95) + " " + f(-ew * 0.45) + " " + f(eh * 0.9) + " " + f(-ew) + " 0.9Z";
    var sclera = E.darkSclera ? "#141821" : (t.alien > 1 ? "#eef6f8" : "#f3eee8");
    var gIris = grad("i", "radialGradient", [[0, mix(E.iris, "#ffffff", E.glow ? 0.45 : 0.18)], [0.55, E.iris], [0.86, mix(E.iris, "#000000", 0.35)], [1, mix(E.iris, "#000000", 0.7)]]);
    var gLid = grad("u", 'linearGradient x1="0" x2="0" y1="0" y2="1"', [[0, "#000000", 0.42], [0.55, "#000000", 0]]);
    defs.push('<clipPath id="' + uid + 'e"><path d="' + eyeShape + '"/></clipPath>');
    var irisY = -0.2 - E.lid * 0.9;
    [-1, 1].forEach(function (side) {
      var cx = 100 + side * E.ex;
      var place = 'transform="translate(' + f(cx) + " " + f(E.ey) + ")" + (side === -1 ? " scale(-1 1)" : "") + " rotate(" + f(-E.tilt) + ')"';
      out.push("<g " + place + ">" +
        '<g clip-path="url(#' + uid + 'e)">' +
        '<rect x="' + f(-ew - 1) + '" y="' + f(-eh * 1.4) + '" width="' + f(ew * 2 + 2) + '" height="' + f(eh * 2.6) + '" fill="' + sclera + '"/>' +
        '<circle cx="0.4" cy="' + f(irisY) + '" r="' + f(E.irisR) + '" fill="' + gIris + '"/>' +
        '<circle cx="0.4" cy="' + f(irisY) + '" r="' + f(E.darkSclera ? 1.5 : E.irisR * 0.42) + '" fill="#07080c"/>' +
        '<rect x="' + f(-ew - 1) + '" y="' + f(-eh * 1.4) + '" width="' + f(ew * 2 + 2) + '" height="' + f(eh * 2.6) + '" fill="' + gLid + '"/>' +
        "</g>" +
        // Upper lid line, heavier toward the outer corner; lower lid; crease
        path(upper, 'fill="none" stroke="' + mix(line, "#000000", 0.45) + '" stroke-width="' + (E.lashes ? 1.9 : 1.45) + '" stroke-linecap="round"') +
        (E.lashes ? path("M" + f(ew * 0.55) + " " + f(-eh * 0.95) + "L" + f(ew + 2.6) + " " + f(-eh * 0.9 - 1.4) + "M" + f(ew * 0.8) + " " + f(-eh * 0.6) + "L" + f(ew + 3.2) + " " + f(-1.6),
          'fill="none" stroke="' + mix(line, "#000000", 0.5) + '" stroke-width="1.1" stroke-linecap="round"') : "") +
        path("M" + f(-ew * 0.8) + " " + f(eh * 0.62) + "Q0 " + f(eh * 1.12) + " " + f(ew * 0.9) + " " + f(eh * 0.2),
          'fill="none" stroke="' + line + '" stroke-width="0.8" opacity="0.45" stroke-linecap="round"') +
        path("M" + f(-ew * 0.75) + " " + f(-eh * 0.95 - 1.4 - E.lid) + "Q" + f(ew * 0.1) + " " + f(-eh * 1.55 - 2.2 - E.lid) + " " + f(ew * 1.02) + " " + f(-eh * 0.5 - 1.6),
          'fill="none" stroke="' + line + '" stroke-width="0.95" opacity="' + f(0.5 - E.lid * 0.22) + '" stroke-linecap="round"') +
        "</g>");
      // Catchlight, on the same side in both eyes
      out.push('<circle cx="' + f(cx - 1.5 + side * 0.4) + '" cy="' + f(E.ey + irisY - 1.5) + '" r="1.15" fill="#ffffff" opacity="0.92"/>');
      if (E.glow) out.push(blob(cx + side * 0.4, E.ey + irisY, E.irisR + 3.5, E.irisR + 2.5, grad("w" + (side + 1), "radialGradient", [[0.4, E.iris, 0.32], [1, E.iris, 0]])));
      // Soft shadow under the eye
      out.push(blob(cx, E.ey + eh + 3.2, ew * 0.9, 2.4, gShadow, 0.45));
    });

    /* ----- Eyebrows ----- */

    if (!B.none) {
      [-1, 1].forEach(function (side) {
        var cx = 100 + side * E.ex;
        var inner = -ew - 2.2, outerX = (ew + 3.2) * B.length, th = B.thick;
        var d = "M" + f(inner) + " " + f(th * 0.5) +
          "C" + f(inner + 4) + " " + f(-B.arch - th * 0.1) + " " + f(outerX * 0.45) + " " + f(-B.arch - 1.6) + " " + f(outerX) + " " + f(0.8) +
          "C" + f(outerX * 0.5) + " " + f(-B.arch - 1.6 - th * 0.55) + " " + f(inner + 5) + " " + f(-B.arch - th * 0.95) + " " + f(inner + 0.4) + " " + f(-th * 0.55) + "Z";
        out.push("<g " + 'transform="translate(' + f(cx) + " " + f(E.ey - B.lift - E.eh * 0.6) + ")" + (side === -1 ? " scale(-1 1)" : "") + " rotate(" + f(-B.tilt) + ')">' +
          path(d, 'fill="' + browColor + '" opacity="0.93"') + "</g>");
      });
    } else {
      [-1, 1].forEach(function (side) {
        out.push(path("M" + pt(side, E.ex - ew - 2, E.ey - 9) + "Q" + pt(side, E.ex, E.ey - 14.5) + " " + pt(side, E.ex + ew + 3, E.ey - 8.5),
          'fill="none" stroke="' + shadeDeep + '" stroke-width="3" opacity="0.5" stroke-linecap="round"'));
        out.push(path("M" + pt(side, E.ex - ew - 1, E.ey - 11.5) + "Q" + pt(side, E.ex, E.ey - 16.6) + " " + pt(side, E.ex + ew + 2, E.ey - 11),
          'fill="none" stroke="' + light + '" stroke-width="1.5" opacity="0.5" stroke-linecap="round"'));
      });
    }

    /* ----- Hair in front ----- */

    var stubbleHair = mix(hc, skin, 0.3);
    var gFadeHair = grad("f", 'linearGradient gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="' + f(hair.hl) + '" y2="106"', [[0, stubbleHair, 0.85], [0.45, stubbleHair, 0.5], [1, stubbleHair, 0]]);
    var hairFill = 'fill="' + gHair + '"';
    function sheen(y, w, o) {
      return path("M" + pt(-1, w, y + 5) + "Q" + pt(-1, w * 0.3, y - 4) + " " + pt(1, w * 0.45, y - 1),
        'fill="none" stroke="' + hairLight + '" stroke-width="2.6" opacity="' + (o || 0.3) + '" stroke-linecap="round"');
    }
    function topPiece(e, lift, lowY) {
      // Hair standing on top of the head, down to lowY at the sides.
      var X = H.fw + e, T = H.top - lift;
      return "M" + pt(-1, H.fw + 1, lowY) + "C" + pt(-1, X + 2, 58) + " " + pt(-1, X * 0.62, T) + " 100 " + f(T) +
        "C" + pt(1, X * 0.62, T) + " " + pt(1, X + 2, 58) + " " + pt(1, H.fw + 1, lowY) + hairlineBack(lowY, 5.5);
    }

    if (style === "bald") {
      out.push(blob(90, H.top + 13, 16, 8, gLight, 0.75));
      if (t.alien === 2) {
        out.push(path("M100 " + f(H.top + 2) + "L100 " + f(hair.hl - 6), 'fill="none" stroke="' + shadeDeep + '" stroke-width="2.4" opacity="0.4" stroke-linecap="round"'));
        out.push(path("M98.4 " + f(H.top + 2) + "L98.4 " + f(hair.hl - 6), 'fill="none" stroke="' + light + '" stroke-width="1.1" opacity="0.5" stroke-linecap="round"'));
      }
    } else if (style === "buzz") {
      out.push(path(cap(0.6, 102, 4.5), 'fill="' + stubbleHair + '" opacity="0.82"'));
      out.push(blob(88, H.top + 12, 15, 7, gLight, 0.35));
    } else if (style === "fade" || style === "crop") {
      out.push(path(cap(0.5, 104, 4.5), style === "fade" ? 'fill="' + gFadeHair + '"' : 'fill="' + stubbleHair + '" opacity="0.8"'));
      out.push(path(topPiece(2 + vol * 2, 3 + vol * (style === "crop" ? 7 : 4), style === "fade" ? 70 : 80), hairFill));
      out.push(sheen(H.top + 4, 20));
    } else if (style === "flattop") {
      var ft = H.top - 13 - vol * 9;
      out.push(path(cap(0.5, 104, 4.5), 'fill="' + gFadeHair + '"'));
      out.push(path("M" + pt(-1, H.fw + 1, 72) + "L" + pt(-1, H.fw + 3, ft + 5) + "Q" + pt(-1, H.fw + 3, ft) + " " + pt(-1, H.fw - 2, ft) +
        "L" + pt(1, H.fw - 2, ft) + "Q" + pt(1, H.fw + 3, ft) + " " + pt(1, H.fw + 3, ft + 5) + "L" + pt(1, H.fw + 1, 72) + hairlineBack(72, 5.5, "lineup"), hairFill));
      out.push(path("M" + pt(-1, H.fw - 4, ft + 3.5) + "L" + pt(1, H.fw - 12, ft + 3.5), 'fill="none" stroke="' + hairLight + '" stroke-width="2" opacity="0.28" stroke-linecap="round"'));
    } else if (style === "afro") {
      out.push(path(cap(3, 92, 5.5, hair.hairline === "receding" ? "round" : hair.hairline), 'fill="' + hc + '"'));
      out.push(blob(84, H.top + 2, 22, 13, grad("a", "radialGradient", [[0, hairLight, 0.5], [1, hairLight, 0]])));
    } else if (style === "curls") {
      out.push(path(cap(0.5, 100, 4.5), 'fill="' + stubbleHair + '" opacity="0.55"'));
      out.push(path(scallop(100, H.top + 17, H.fw + 3 + vol * 3, 22 + vol * 4, 15, 3.6, "curls"), hairFill));
      out.push(path(cap(1.5, 80, 5.5, "round"), 'fill="' + hc + '"'));
      var rc = stream(t.seed, "hair.curls");
      for (var c = 0; c < 9; c++) {
        var ccx = 100 + (rc() - 0.5) * 2 * (H.fw - 6), ccy = H.top + 4 + rc() * 16;
        out.push(path("M" + f(ccx - 3) + " " + f(ccy) + "q3 -3.6 6 0", 'fill="none" stroke="' + hairLight + '" stroke-width="1.2" opacity="0.35" stroke-linecap="round"'));
      }
    } else if (style === "locs" || style === "braids" || style === "cornrows") {
      out.push(path(cap(style === "cornrows" ? 1.4 : 2.6, style === "cornrows" ? 98 : 90, 5, hair.hairline === "receding" ? "round" : hair.hairline), 'fill="' + hc + '"'));
      var rows = style === "locs" ? 3 : 4;
      var partColor = style === "locs" ? hairDark : mix(skin, hc, 0.35);
      for (var g2 = -rows; g2 <= rows; g2++) {
        var bx = g2 * (H.fw - 7) / rows;
        var by = hair.hl + (hair.hairline === "round" ? Math.abs(g2) * 1.6 : 0.5);
        out.push(path("M" + f(100 + bx) + " " + f(by) + "Q" + f(100 + bx * 1.22) + " " + f((by + H.top) / 2) + " " + f(100 + bx * 0.86) + " " + f(H.top - 0.5),
          'fill="none" stroke="' + partColor + '" stroke-width="' + (style === "locs" ? 1.5 : 1.1) + '" opacity="' + (style === "locs" ? 0.6 : 0.75) + '" stroke-linecap="round"'));
      }
      if (style !== "cornrows") {
        [-1, 1].forEach(function (side) {
          out.push(path("M" + pt(side, H.fw - 1, 72) + "Q" + pt(side, H.w + 6, 100) + " " + pt(side, H.w + 2.5, 138 + vol * 14),
            'fill="none" stroke="' + hc + '" stroke-width="' + (style === "locs" ? 6.2 : 3.6) + '" stroke-linecap="round"'));
          if (style === "braids") out.push(path("M" + pt(side, H.fw - 6, 70) + "Q" + pt(side, H.w + 1, 104) + " " + pt(side, H.w - 2.5, 146 + vol * 10),
            'fill="none" stroke="' + mix(hc, hairDark, 0.5) + '" stroke-width="3.4" stroke-linecap="round"'));
        });
      }
    } else if (style === "topknot") {
      out.push(path(cap(0.5, 102, 4.5), 'fill="' + gFadeHair + '"'));
      out.push(path(topPiece(1.5, 2.5, 72), hairFill));
      for (var l2 = -2; l2 <= 2; l2++) {
        out.push(path("M" + f(100 + l2 * 9) + " " + f(hair.hl + 1) + "Q" + f(100 + l2 * 7) + " " + f(H.top + 8) + " " + f(100 + l2 * 2.5) + " " + f(H.top - 2),
          'fill="none" stroke="' + hairDark + '" stroke-width="1" opacity="0.5" stroke-linecap="round"'));
      }
    } else if (style === "mohawk") {
      out.push(path(cap(0.5, 100, 4.5), 'fill="' + gFadeHair + '"'));
      var mh = 10 + vol * 10, mwid = 11 + vol * 3;
      out.push(path("M" + pt(-1, mwid, hair.hl + 1) + "C" + pt(-1, mwid + 3, 52) + " " + pt(-1, mwid + 1, H.top - mh) + " 100 " + f(H.top - mh - 2) +
        "C" + pt(1, mwid + 1, H.top - mh) + " " + pt(1, mwid + 3, 52) + " " + pt(1, mwid, hair.hl + 1) + "Q100 " + f(hair.hl + 5) + " " + pt(-1, mwid, hair.hl + 1) + "Z", hairFill));
      out.push(path("M" + f(96) + " " + f(hair.hl - 3) + "Q" + f(94) + " " + f(H.top) + " " + f(98) + " " + f(H.top - mh + 3), 'fill="none" stroke="' + hairLight + '" stroke-width="2" opacity="0.3" stroke-linecap="round"'));
    } else if (style === "swept") {
      var sd = hair.side;
      out.push(path(cap(0.5, 104, 4.5), 'fill="' + stubbleHair + '" opacity="0.75"'));
      out.push(path("M" + pt(-sd, H.fw + 2.5, 90) + "C" + pt(-sd, H.fw + 9, 60) + " " + pt(-sd, H.fw * 0.5, H.top - 11 - vol * 5) + " " + pt(sd, 4, H.top - 9 - vol * 5) +
        "C" + pt(sd, H.fw * 0.72, H.top - 8) + " " + pt(sd, H.fw + 8, 58) + " " + pt(sd, H.fw + 2.5, 88) +
        "L" + pt(sd, H.fw - 5, 84) + "C" + pt(sd, H.fw - 7, 72) + " " + pt(sd, 22, hair.hl - 2) + " " + pt(sd, 6, hair.hl - 5) +
        "C" + pt(-sd, 10, hair.hl + 7) + " " + pt(-sd, H.fw - 10, hair.hl + 9) + " " + pt(-sd, H.fw - 4.5, 88) + "Z", hairFill));
      out.push(path("M" + pt(sd, 4, hair.hl - 8) + "C" + pt(-sd, 8, hair.hl - 6) + " " + pt(-sd, H.fw - 10, hair.hl - 2) + " " + pt(-sd, H.fw - 2, 80),
        'fill="none" stroke="' + hairLight + '" stroke-width="2.2" opacity="0.3" stroke-linecap="round"'));
      out.push(path("M" + pt(sd, 10, H.top - 2) + "C" + pt(-sd, 4, H.top - 4) + " " + pt(-sd, H.fw - 6, H.top + 8) + " " + pt(-sd, H.fw + 1, 70),
        'fill="none" stroke="' + hairDark + '" stroke-width="1.4" opacity="0.4" stroke-linecap="round"'));
    } else if (style === "long") {
      var part = hair.side * 5;
      out.push(path("M" + pt(-1, H.w + 6.5, 132) + "C" + pt(-1, H.w + 10, 92) + " " + pt(-1, H.fw + 5, H.top - 7) + " 100 " + f(H.top - 7) +
        "C" + pt(1, H.fw + 5, H.top - 7) + " " + pt(1, H.w + 10, 92) + " " + pt(1, H.w + 6.5, 132) +
        "L" + pt(1, H.w - 3.5, 126) + "C" + pt(1, H.w - 4, 100) + " " + pt(1, H.fw - 4, 76) + " " + f(100 + part) + " " + f(hair.hl - 3) +
        "C" + pt(-1, H.fw - 4, 76) + " " + pt(-1, H.w - 4, 100) + " " + pt(-1, H.w - 3.5, 126) + "Z", hairFill));
      out.push(path("M" + f(100 + part) + " " + f(hair.hl - 3) + "L" + f(100 + part * 0.6) + " " + f(H.top - 5), 'fill="none" stroke="' + hairDark + '" stroke-width="1.2" opacity="0.55" stroke-linecap="round"'));
      out.push(sheen(H.top + 6, 24, 0.26));
    } else if (style === "ponytail") {
      out.push(path(cap(1.8, 100, 3.5, hair.hairline === "lineup" ? "round" : hair.hairline), hairFill));
      for (var l3 = -3; l3 <= 3; l3++) {
        out.push(path("M" + f(100 + l3 * 9) + " " + f(hair.hl + Math.abs(l3)) + "Q" + f(100 + l3 * 9.5) + " " + f(H.top + 10) + " " + f(100 + l3 * 5) + " " + f(H.top - 1),
          'fill="none" stroke="' + hairDark + '" stroke-width="0.9" opacity="0.4" stroke-linecap="round"'));
      }
      out.push(sheen(H.top + 6, 22, 0.24));
    }

    // Headband, in the team's trim color
    if (hair.headband) {
      var hy = hair.hl + 2, hx = halfWidth(hy + 4) + (style === "afro" || style === "locs" || style === "braids" ? 3.5 : 1.2);
      var band = "M" + pt(-1, hx, hy + 3) + "Q100 " + f(hy - 4) + " " + pt(1, hx, hy + 3) + "L" + pt(1, hx, hy + 11) + "Q100 " + f(hy + 4) + " " + pt(-1, hx, hy + 11) + "Z";
      out.push(path(band, 'fill="' + colors.secondary + '"'));
      out.push(path(band, 'fill="' + grad("k", 'linearGradient x1="0" x2="1" y1="0" y2="0"', [[0, "#000000", 0.28], [0.3, "#000000", 0], [0.7, "#000000", 0.05], [1, "#000000", 0.4]]) + '"'));
      out.push(path("M" + pt(-1, hx, hy + 9.4) + "Q100 " + f(hy + 2.4) + " " + pt(1, hx, hy + 9.4), 'fill="none" stroke="' + colors.primary + '" stroke-width="1.3" opacity="0.9"'));
    }

    /* ----- Wrap up ----- */

    out.push("</g>");

    var crop = options.crop === "head" ? "38 34 124 124" : options.crop === "bust" ? "4 14 192 192" : options.crop === "card" ? "8 22 184 184" : "0 0 200 240";
    // An empty title marks the portrait as decoration: the name is beside it.
    var label = options.title === "" ? 'aria-hidden="true"' :
      'role="img" aria-label="' + String(options.title || "Player portrait").replace(/[&<>"]/g, "") + '"';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + crop + '" class="pface" ' + label + ' preserveAspectRatio="xMidYMid slice">' +
      "<defs>" + defs.join("") + "</defs>" + out.join("") + "</svg>";
  };
})();
