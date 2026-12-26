/*
 * Planet Basketball — player names (V0.9.1).
 *
 * Every player record gets a first name and a surname from the name bank
 * (name-bank.js) when the record is created, and keeps them for good.
 * Each is picked uniformly at random, independently of the other and of
 * everything else about the player.
 *
 * No two players in a playthrough share a full name. A registry of the
 * full names already given out (compared without regard to case) is
 * checked before a name is assigned. First names and surnames on their own
 * repeat freely. The registry is a plain list kept in playthrough state,
 * so later builds can keep adding to it for drafted players and it still
 * remembers players who have left.
 *
 * A player's name is never their id.
 *
 * Pure logic, no UI and no state. See tests/names.test.js.
 */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});

  // How many fresh random pairs to try when a pair is already taken,
  // before searching in order for the next free one.
  PB.NAME_RETRIES = 8;

  function key(fullName) { return String(fullName).toLowerCase(); }

  PB.fullName = function (firstName, lastName) { return firstName + " " + lastName; };

  // A registry over `list`, an array of full names already in use. The
  // list itself is what gets stored; the registry adds to it in place.
  PB.createNameRegistry = function (list) {
    list = list || [];
    var taken = {};
    list.forEach(function (name) { taken[key(name)] = true; });
    return {
      list: list,
      has: function (fullName) { return taken[key(fullName)] === true; },
      add: function (fullName) {
        if (taken[key(fullName)]) return false;
        taken[key(fullName)] = true;
        list.push(fullName);
        return true;
      },
      size: function () { return list.length; }
    };
  };

  function pick(list, roll) {
    return Math.min(list.length - 1, Math.max(0, Math.floor(roll * list.length)));
  }

  // Picks an unused full name and records it in `registry`.
  // Returns { firstName, lastName, name }.
  // Two rolls choose the first name and the surname. If that pair is
  // taken, up to PB.NAME_RETRIES new pairs are rolled; if every one of
  // those is taken too, the pairs are walked in order from the last one
  // until a free pair turns up. The pairs are never listed out in memory.
  PB.generateName = function (registry, rng, bank) {
    rng = rng || Math.random;
    bank = bank || PB.NAME_BANK;
    var firsts = bank.firstNames;
    var lasts = bank.lastNames;
    var f, l, name;
    for (var attempt = 0; attempt <= PB.NAME_RETRIES; attempt++) {
      f = pick(firsts, rng());
      l = pick(lasts, rng());
      name = PB.fullName(firsts[f], lasts[l]);
      if (!registry.has(name)) return take(f, l);
    }
    var total = firsts.length * lasts.length;
    var at = f * lasts.length + l;
    // At most one step more than the names in use can be needed.
    var limit = Math.min(total, registry.size() + 1);
    for (var step = 0; step < limit; step++) {
      at = (at + 1) % total;
      f = Math.floor(at / lasts.length);
      l = at % lasts.length;
      name = PB.fullName(firsts[f], lasts[l]);
      if (!registry.has(name)) return take(f, l);
    }
    throw new Error("Every name in the bank is in use");

    function take(fi, li) {
      var full = PB.fullName(firsts[fi], lasts[li]);
      registry.add(full);
      return { firstName: firsts[fi], lastName: lasts[li], name: full };
    }
  };

  var bankSets = null;
  function sets() {
    if (!bankSets || bankSets.bank !== PB.NAME_BANK) {
      bankSets = { bank: PB.NAME_BANK, first: {}, last: {} };
      PB.NAME_BANK.firstNames.forEach(function (n) { bankSets.first[n] = true; });
      PB.NAME_BANK.lastNames.forEach(function (n) { bankSets.last[n] = true; });
    }
    return bankSets;
  }

  // True if a record already carries a proper generated name: a first name
  // and a surname from the bank, shown as "First Last". Anything else (no
  // name, or a placeholder from an earlier build) still needs one.
  PB.hasBankName = function (record) {
    var s = sets();
    return !!record && typeof record.firstName === "string" && typeof record.lastName === "string" &&
      s.first[record.firstName] === true && s.last[record.lastName] === true &&
      record.name === PB.fullName(record.firstName, record.lastName);
  };
})();
