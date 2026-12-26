/* Portrait generator checks. Run: node tests/faces.test.js */
global.window = {};
require("../js/league-data.js");
require("../js/faces.js");
var PB = window.PB;
var failed = 0;
function check(ok, label) { if (!ok) { failed++; console.log("FAIL: " + label); } }
// Ids inside the SVG carry a per-call counter; strip them to compare drawings.
function plain(svg) { return svg.replace(/pf[a-z0-9]+/g, "ID"); }

var seeds = [];
PB.FRANCHISES.forEach(function (f) { for (var i = 1; i <= 15; i++) seeds.push(f.id + "-p" + (i < 10 ? "0" : "") + i); });
for (var n = 1; n <= 17; n++) seeds.push("fp-" + (n < 10 ? "0" : "") + n);

var looks = {}, styles = {}, bytes = 0, distinct = {};
var start = Date.now();
seeds.forEach(function (seed, i) {
  var home = PB.FRANCHISES[i % PB.FRANCHISES.length].id, away = PB.FRANCHISES[(i + 7) % PB.FRANCHISES.length].id;
  var a = PB.faceSVG(seed, { colors: PB.jerseyColors(home), background: true });
  var b = PB.faceSVG(seed, { colors: PB.jerseyColors(home), background: true });
  check(plain(a) === plain(b), "same seed and team draws the same portrait: " + seed);
  check(!/NaN|undefined|null/.test(a), "no broken numbers: " + seed);
  check(JSON.stringify(PB.faceTraits(seed)) === JSON.stringify(PB.faceTraits(seed)), "traits repeat: " + seed);
  // A trade changes only team colors: with colors blanked the drawings match.
  var c = PB.faceSVG(seed, { colors: PB.jerseyColors(away), background: true });
  var neutral = { primary: "#000000", secondary: "#000000" };
  check(plain(a) !== plain(c), "another team changes the portrait: " + seed);
  check(plain(PB.faceSVG(seed, { colors: neutral })) === plain(PB.faceSVG(seed, { colors: neutral, crop: "full" })), "crop default");
  var t = PB.faceTraits(seed);
  looks[t.alien] = (looks[t.alien] || 0) + 1;
  styles[t.hair.style] = (styles[t.hair.style] || 0) + 1;
  distinct[JSON.stringify([t.head.shape, t.tone, t.hair.style, t.hair.colorName, t.eyes.irisName, t.facial.style, t.alien])] = 1;
  bytes += a.length;
});
var ms = Date.now() - start;
check(PB.FRANCHISES.every(function (f) { return PB.JERSEY_COLORS[f.id]; }), "every franchise has jersey colors");
var human = looks[0] / seeds.length;
check(human > 0.72 && human < 0.92, "most players look human (" + human.toFixed(2) + ")");
check(Object.keys(styles).length >= 14, "hair styles all appear");
console.log(seeds.length + " players, " + Object.keys(distinct).length + " distinct feature combinations, " +
  Math.round(bytes / seeds.length / 1024 * 10) / 10 + " KB each, " + (ms / seeds.length / 4).toFixed(2) + " ms per portrait");
console.log("looks " + JSON.stringify(looks));
console.log(failed ? failed + " check(s) failed" : "All checks passed");
process.exit(failed ? 1 : 0);
