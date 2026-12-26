/*
 * Planet Basketball — league catalog.
 *
 * Pure data, no UI. Later builds (rosters, schedules, standings) should read
 * from here. Every division and franchise has a stable unique `id` that must
 * never change once saves exist.
 *
 * Not decided yet, so deliberately absent: conferences, home planets,
 * cities, team ratings.
 */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});

  // seasonLimit: number of seasons, or null for no limit.
  PB.GAME_MODES = [
    {
      id: "dynasty",
      name: "Dynasty",
      seasonLimit: 5,
      description: "Build the best dynasty you can in five seasons."
    },
    {
      id: "legacy",
      name: "Legacy",
      seasonLimit: 20,
      description: "Establish a lasting legacy over twenty seasons."
    },
    {
      id: "unlimited",
      name: "Unlimited",
      seasonLimit: null,
      description: "Manage your franchise for as long as you want."
    }
  ];

  // Fixed display order. `colors` are the division brand accents.
  PB.DIVISIONS = [
    { id: "planetary", name: "Planetary", colors: { primary: "#2ee6a0", secondary: "#ffffff" } },
    { id: "galactic",  name: "Galactic",  colors: { primary: "#a678ff", secondary: "#cfd6e6" } },
    { id: "star",      name: "Star",      colors: { primary: "#ff5a3d", secondary: "#ffa52e" } },
    { id: "milky-way", name: "Milky Way", colors: { primary: "#35d6ff", secondary: "#3f63ff" } },
    { id: "celestial", name: "Celestial", colors: { primary: "#ffcc4d", secondary: "#fff4d6" } },
    { id: "astral",    name: "Astral",    colors: { primary: "#ff4fd8", secondary: "#9a6bff" } }
  ];

  // Listed in display order within each division.
  PB.FRANCHISES = [
    { id: "pioneers",       name: "Pioneers",       divisionId: "planetary" },
    { id: "astronauts",     name: "Astronauts",     divisionId: "planetary" },
    { id: "bandits",        name: "Bandits",        divisionId: "planetary" },
    { id: "nomads",         name: "Nomads",         divisionId: "planetary" },
    { id: "raiders",        name: "Raiders",        divisionId: "planetary" },

    { id: "aliens",         name: "Aliens",         divisionId: "galactic" },
    { id: "titans",         name: "Titans",         divisionId: "galactic" },
    { id: "invaders",       name: "Invaders",       divisionId: "galactic" },
    { id: "guardians",      name: "Guardians",      divisionId: "galactic" },
    { id: "sentinels",      name: "Sentinels",      divisionId: "galactic" },

    { id: "suns",           name: "Suns",           divisionId: "star" },
    { id: "eclipse",        name: "Eclipse",        divisionId: "star" },
    { id: "supernova",      name: "Supernova",      divisionId: "star" },
    { id: "inferno",        name: "Inferno",        divisionId: "star" },
    { id: "firebirds",      name: "Firebirds",      divisionId: "star" },

    { id: "humanoids",      name: "Humanoids",      divisionId: "milky-way" },
    { id: "martians",       name: "Martians",       divisionId: "milky-way" },
    { id: "little-dippers", name: "Little Dippers", divisionId: "milky-way" },
    { id: "cowboys",        name: "Cowboys",        divisionId: "milky-way" },
    { id: "area-51",        name: "Area 51",        divisionId: "milky-way" },

    { id: "half-moon",      name: "Half Moon",      divisionId: "celestial" },
    { id: "burning-sun",    name: "Burning Sun",    divisionId: "celestial" },
    { id: "stardust",       name: "Stardust",       divisionId: "celestial" },
    { id: "angels",         name: "Angels",         divisionId: "celestial" },
    { id: "fallen",         name: "Fallen",         divisionId: "celestial" },

    { id: "comets",         name: "Comets",         divisionId: "astral" },
    { id: "meteors",        name: "Meteors",        divisionId: "astral" },
    { id: "asteroids",      name: "Asteroids",      divisionId: "astral" },
    { id: "time-travelers", name: "Time Travelers", divisionId: "astral" },
    { id: "phantoms",       name: "Phantoms",       divisionId: "astral" }
  ];

  // Lookups
  PB.getMode = function (id) {
    return PB.GAME_MODES.find(function (m) { return m.id === id; }) || null;
  };
  PB.getDivision = function (id) {
    return PB.DIVISIONS.find(function (d) { return d.id === id; }) || null;
  };
  PB.getFranchise = function (id) {
    return PB.FRANCHISES.find(function (f) { return f.id === id; }) || null;
  };
  PB.getFranchisesIn = function (divisionId) {
    return PB.FRANCHISES.filter(function (f) { return f.divisionId === divisionId; });
  };
})();
