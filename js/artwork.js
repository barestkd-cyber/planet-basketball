/*
 * Planet Basketball — artwork manifest.
 *
 * The one place that maps a division or franchise id to its logo file.
 * Each logo is one of Race's supplied designs, cut from the logo sheets
 * into its own image with soft edges (assets/logos/divisions and
 * assets/logos/teams, 420 x 420 WebP). To replace one, swap the file or
 * point `src` at another.
 *
 * If a `src` is ever set to null the UI falls back to a neutral drawn
 * badge: a line motif for a division, the `mark` letters for a franchise.
 * `mark` is fallback lettering only, not an official abbreviation.
 */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});

  PB.ARTWORK = {
    divisions: {
      "planetary": { src: "assets/logos/divisions/planetary.webp", motif: "planet" },
      "galactic":  { src: "assets/logos/divisions/galactic.webp", motif: "galaxy" },
      "star":      { src: "assets/logos/divisions/star.webp", motif: "burst" },
      "milky-way": { src: "assets/logos/divisions/milky-way.webp", motif: "trail" },
      "celestial": { src: "assets/logos/divisions/celestial.webp", motif: "sunmoon" },
      "astral":    { src: "assets/logos/divisions/astral.webp", motif: "constellation" }
    },
    franchises: {
      "pioneers":       { src: "assets/logos/teams/pioneers.webp", mark: "PIO" },
      "astronauts":     { src: "assets/logos/teams/astronauts.webp", mark: "ASN" },
      "bandits":        { src: "assets/logos/teams/bandits.webp", mark: "BAN" },
      "nomads":         { src: "assets/logos/teams/nomads.webp", mark: "NOM" },
      "raiders":        { src: "assets/logos/teams/raiders.webp", mark: "RAI" },

      "aliens":         { src: "assets/logos/teams/aliens.webp", mark: "ALI" },
      "titans":         { src: "assets/logos/teams/titans.webp", mark: "TIT" },
      "invaders":       { src: "assets/logos/teams/invaders.webp", mark: "INV" },
      "guardians":      { src: "assets/logos/teams/guardians.webp", mark: "GUA" },
      "sentinels":      { src: "assets/logos/teams/sentinels.webp", mark: "SEN" },

      "suns":           { src: "assets/logos/teams/suns.webp", mark: "SUN" },
      "eclipse":        { src: "assets/logos/teams/eclipse.webp", mark: "ECL" },
      "supernova":      { src: "assets/logos/teams/supernova.webp", mark: "SNV" },
      "inferno":        { src: "assets/logos/teams/inferno.webp", mark: "INF" },
      "firebirds":      { src: "assets/logos/teams/firebirds.webp", mark: "FIR" },

      "humanoids":      { src: "assets/logos/teams/humanoids.webp", mark: "HUM" },
      "martians":       { src: "assets/logos/teams/martians.webp", mark: "MAR" },
      "little-dippers": { src: "assets/logos/teams/little-dippers.webp", mark: "LD" },
      "cowboys":        { src: "assets/logos/teams/cowboys.webp", mark: "COW" },
      "area-51":        { src: "assets/logos/teams/area-51.webp", mark: "51" },

      "half-moon":      { src: "assets/logos/teams/half-moon.webp", mark: "HM" },
      "burning-sun":    { src: "assets/logos/teams/burning-sun.webp", mark: "BS" },
      "stardust":       { src: "assets/logos/teams/stardust.webp", mark: "STD" },
      "angels":         { src: "assets/logos/teams/angels.webp", mark: "ANG" },
      "fallen":         { src: "assets/logos/teams/fallen.webp", mark: "FAL" },

      "comets":         { src: "assets/logos/teams/comets.webp", mark: "COM" },
      "meteors":        { src: "assets/logos/teams/meteors.webp", mark: "MET" },
      "asteroids":      { src: "assets/logos/teams/asteroids.webp", mark: "AST" },
      "time-travelers": { src: "assets/logos/teams/time-travelers.webp", mark: "TT" },
      "phantoms":       { src: "assets/logos/teams/phantoms.webp", mark: "PHA" }
    }
  };
})();
