/*
 * Planet Basketball — player generation (Builds 3–8.1).
 *
 * Each ordinary founding-roster player gets:
 *   1. a current ability tier, sampled independently from the odds of the
 *      pool they were allocated to (Build 3; odds unchanged), then
 *   2. a current rating: a whole number picked uniformly from that tier's
 *      range (Build 4).
 * Then (Build 5) five attributes for the player's position are generated
 * around that rating so their average is exactly the rating.
 * No guarantees, quotas or pity rules. The rating is never rolled across
 * 50–99 directly, because that would change the approved tier odds.
 *
 * Potential (Build 6) is rolled separately for each ordinary player from
 * their original pack's potential odds: a raw potential tier, then a whole
 * number picked uniformly inside it. The final potential is the greater of
 * that raw number and the player's minimum potential: current overall + 3
 * for a Bronze or Silver player, current overall for Gold and above. A low
 * roll is never rerolled and never changes the current rating.
 *
 * Pure logic, no UI and no state. Every function takes an optional `rng`
 * (a function returning a number in [0, 1), like Math.random) so it can be
 * tested deterministically. See tests/tier-generator.test.js.
 *
 * Seasons remaining (Build 7) is rolled for every player, Star Cards
 * included, from the column of their CURRENT overall tier: a three-season
 * band, then a whole number picked uniformly inside it. It does not depend
 * on potential, position, pack or game mode. Nothing here counts seasons
 * down: that belongs to season progression, which is not built.
 *
 * Star Cards (V0.8.1) are generated too, each independently, from their
 * own odds in PB.STAR_ODDS: a current tier and rating, a raw potential
 * tier and rating (always Gold or better), and a position with an equal
 * chance of each of the five. Their final potential is the greatest of the
 * raw roll, 75, and the minimum every player gets. Attributes and seasons
 * remaining use the same rules as everyone else. There are no fixed Star
 * Card templates.
 */
(function () {
  "use strict";
  var PB = (window.PB = window.PB || {});

  // Chance, in percent, that ONE player from a pool has each current tier.
  // Each pool must total exactly 100. Change odds here and nowhere else.
  PB.TIER_ODDS = {
    starters: { bronze: 20, silver: 50,  gold: 22,  platinum: 7.5, diamond: 0.5 },
    bench:    { bronze: 70, silver: 22,  gold: 7.5, platinum: 0.5, diamond: 0 },
    reserves: { bronze: 92, silver: 7.5, gold: 0.5, platinum: 0,   diamond: 0 }
  };

  // Chance, in percent, that ONE player from a pack rolls each RAW potential
  // tier, before the floor at their current overall is applied. Softer than
  // the current-ability odds on purpose, and different for each pack: do not
  // merge these into one shared table. Each pool must total exactly 100.
  PB.POTENTIAL_ODDS = {
    starters: { bronze: 15, silver: 45, gold: 30, platinum: 9,   diamond: 1 },
    bench:    { bronze: 55, silver: 30, gold: 12, platinum: 2.5, diamond: 0.5 },
    reserves: { bronze: 80, silver: 15, gold: 4,  platinum: 0.9, diamond: 0.1 }
  };

  // Chance, in percent, that ONE Star Card rolls each current tier and each
  // RAW potential tier. Both Star Cards use these, independently. The
  // current odds equal the Starters Pack's; the potential odds guarantee
  // Gold or better. Each column must total exactly 100.
  PB.STAR_ODDS = {
    current:   { bronze: 20, silver: 50, gold: 22, platinum: 7.5, diamond: 0.5 },
    potential: { bronze: 0,  silver: 0,  gold: 70, platinum: 25,  diamond: 5 }
  };

  // A Star Card's potential is never below Gold.
  PB.STAR_POTENTIAL_MIN = 75;

  // Odds are specified to a tenth of a percent, so every pool is treated as
  // 1,000 equally likely tickets. This keeps the arithmetic exact.
  var TICKETS = 1000;

  // Tier ticket counts for a pool, lowest tier first. Throws if the pool is
  // unknown or its odds don't total exactly 100%.
  function ticketsFrom(table, poolId) {
    var odds = table[poolId];
    if (!odds) throw new Error("Unknown tier pool: " + poolId);
    var total = 0;
    var tickets = PB.TIERS.map(function (tier) {
      var count = Math.round((odds[tier.id] || 0) * TICKETS / 100);
      total += count;
      return { tierId: tier.id, count: count };
    });
    if (total !== TICKETS) {
      throw new Error("Tier odds for " + poolId + " total " + (total / 10) + "%, not 100%");
    }
    return tickets;
  }

  function tierFromTickets(tickets, roll) {
    var ticket = Math.min(TICKETS - 1, Math.max(0, Math.floor(roll * TICKETS)));
    var upTo = 0;
    for (var i = 0; i < tickets.length; i++) {
      upTo += tickets[i].count;
      if (ticket < upTo) return tickets[i].tierId;
    }
    throw new Error("Roll " + roll + " matched no tier");  // unreachable when odds total 100%
  }

  // Current-ability tier tickets for a pool.
  PB.getTierTickets = function (poolId) { return ticketsFrom(PB.TIER_ODDS, poolId); };

  // Raw potential tier tickets for a pool.
  PB.getPotentialTickets = function (poolId) { return ticketsFrom(PB.POTENTIAL_ODDS, poolId); };

  // Maps a roll in [0, 1) to a current tier for one player from the given
  // pool. A tier with 0% owns no tickets and can never be returned.
  PB.tierForRoll = function (poolId, roll) {
    return tierFromTickets(PB.getTierTickets(poolId), roll);
  };

  // Maps a roll in [0, 1) to a RAW potential tier for one player from the
  // given pool.
  PB.potentialTierForRoll = function (poolId, roll) {
    return tierFromTickets(PB.getPotentialTickets(poolId), roll);
  };

  // Samples one player's raw potential tier.
  PB.samplePotentialTier = function (poolId, rng) {
    return PB.potentialTierForRoll(poolId, (rng || Math.random)());
  };

  // Guaranteed growth room, in overall points, for a player whose current
  // overall is in each tier. Applies to every player, Star Cards included.
  PB.MIN_GROWTH = { bronze: 3, silver: 3, gold: 0, platinum: 0, diamond: 0 };

  // The lowest potential a player with this current overall may have.
  PB.minimumPotential = function (currentRating) {
    var tier = PB.tierForRating(currentRating);
    if (!tier) throw new Error("Invalid current rating: " + currentRating);
    return Math.min(currentRating + PB.MIN_GROWTH[tier.id], PB.RATING_MAX);
  };

  // The floor: a raw potential below the player's minimum is raised to that
  // minimum. Nothing else is adjusted, so a Gold-or-better player's
  // potential may equal their current overall.
  PB.finalPotential = function (currentRating, rawPotentialRating) {
    return Math.max(PB.minimumPotential(currentRating), rawPotentialRating);
  };

  // Generates one ordinary player's potential. Two independent rolls (raw
  // tier, then a rating inside it), then the floor. Returns the raw roll as
  // well so it can be tested apart from the final value.
  PB.generatePotential = function (poolId, currentRating, rng) {
    var rawTier = PB.samplePotentialTier(poolId, rng);
    var rawRating = PB.sampleRating(rawTier, rng);
    return { rawTier: rawTier, rawRating: rawRating, rating: PB.finalPotential(currentRating, rawRating) };
  };

  /* ----- Star Cards (V0.8.1) ----- */

  PB.getStarTierTickets = function () { return ticketsFrom(PB.STAR_ODDS, "current"); };
  PB.getStarPotentialTickets = function () { return ticketsFrom(PB.STAR_ODDS, "potential"); };

  // Maps a roll in [0, 1) to a Star Card's current tier.
  PB.starTierForRoll = function (roll) {
    return tierFromTickets(PB.getStarTierTickets(), roll);
  };

  // Maps a roll in [0, 1) to a Star Card's RAW potential tier.
  PB.starPotentialTierForRoll = function (roll) {
    return tierFromTickets(PB.getStarPotentialTickets(), roll);
  };

  // A Star Card's final potential: the greatest of its raw roll, 75, and
  // the minimum for its current overall. Never above 99.
  PB.finalStarPotential = function (currentRating, rawPotentialRating) {
    return Math.min(PB.RATING_MAX,
      Math.max(rawPotentialRating, PB.STAR_POTENTIAL_MIN, PB.minimumPotential(currentRating)));
  };

  // Generates one Star Card's potential. Two independent rolls (raw tier,
  // then a rating inside it), then the floors. Same shape as
  // PB.generatePotential.
  PB.generateStarPotential = function (currentRating, rng) {
    var rawTier = PB.starPotentialTierForRoll((rng || Math.random)());
    var rawRating = PB.sampleRating(rawTier, rng);
    return { rawTier: rawTier, rawRating: rawRating, rating: PB.finalStarPotential(currentRating, rawRating) };
  };

  // Maps a roll in [0, 1) to a position id, each of the five equally likely.
  PB.positionForRoll = function (roll) {
    var n = PB.POSITIONS.length;
    return PB.POSITIONS[Math.min(n - 1, Math.max(0, Math.floor(roll * n)))].id;
  };

  // Samples one player's current tier.
  PB.sampleTier = function (poolId, rng) {
    return PB.tierForRoll(poolId, (rng || Math.random)());
  };

  // Maps a roll in [0, 1) to a whole-number rating inside a tier's range,
  // every rating in the range equally likely.
  PB.ratingForRoll = function (tierId, roll) {
    var tier = PB.getTier(tierId);
    if (!tier) throw new Error("Unknown tier: " + tierId);
    var size = tier.max - tier.min + 1;
    return tier.min + Math.min(size - 1, Math.max(0, Math.floor(roll * size)));
  };

  // Samples a current rating inside the given tier.
  PB.sampleRating = function (tierId, rng) {
    return PB.ratingForRoll(tierId, (rng || Math.random)());
  };

  // How much a player's attributes spread around their overall. Prototype
  // defaults, not final balance.
  var ATTRIBUTE_TRANSFERS = 24;
  var ATTRIBUTE_MAX_STEP = 4;

  // Generates five attribute values (Build 5) whose average is exactly
  // `overall`. All five start at the overall, then points are moved between
  // random pairs. Every move takes from one attribute what it gives to
  // another, so the total never changes, and no value leaves the bounds.
  // At an overall of 50 or 99 the five values are necessarily equal.
  // The overall is decided first and never re-derived from free rolls,
  // which is what keeps the approved tier odds intact.
  PB.generateAttributes = function (overall, rng) {
    rng = rng || Math.random;
    if (!PB.tierForRating(overall)) throw new Error("Invalid overall: " + overall);
    var n = PB.ATTRIBUTES_PER_POSITION;
    var values = [];
    for (var i = 0; i < n; i++) values.push(overall);
    for (var k = 0; k < ATTRIBUTE_TRANSFERS; k++) {
      var from = Math.min(n - 1, Math.floor(rng() * n));
      var to = Math.min(n - 2, Math.floor(rng() * (n - 1)));
      if (to >= from) to++;
      var step = 1 + Math.min(ATTRIBUTE_MAX_STEP - 1, Math.floor(rng() * ATTRIBUTE_MAX_STEP));
      step = Math.min(step, values[from] - PB.ATTRIBUTE_MIN, PB.ATTRIBUTE_MAX - values[to]);
      if (step > 0) {
        values[from] -= step;
        values[to] += step;
      }
    }
    return values;
  };

  // Seasons-remaining bands, shortest first, inclusive.
  PB.CAREER_BANDS = [
    { min: 1, max: 3 }, { min: 4, max: 6 }, { min: 7, max: 9 }, { min: 10, max: 12 }, { min: 13, max: 15 }
  ];
  PB.SEASONS_MIN = 1;
  PB.SEASONS_MAX = 15;

  // Chance, in percent, that ONE player whose current overall is in each
  // tier lands in each band of PB.CAREER_BANDS, in the same order. Each
  // tier must total exactly 100. Approved for the founding roster only.
  PB.CAREER_ODDS = {
    bronze:   [5, 15, 25, 30, 25],
    silver:   [10, 20, 30, 25, 15],
    gold:     [15, 25, 30, 20, 10],
    platinum: [25, 30, 25, 15, 5],
    diamond:  [35, 30, 20, 10, 5]
  };

  // Maps a roll in [0, 1) to a band (an entry of PB.CAREER_BANDS) for a
  // player of the given current tier.
  PB.careerBandForRoll = function (tierId, roll) {
    var odds = PB.CAREER_ODDS[tierId];
    if (!odds) throw new Error("Unknown tier: " + tierId);
    var total = 0;
    var counts = odds.map(function (pct) {
      var count = Math.round(pct * TICKETS / 100);
      total += count;
      return count;
    });
    if (total !== TICKETS || counts.length !== PB.CAREER_BANDS.length) {
      throw new Error("Career odds for " + tierId + " total " + (total / 10) + "%, not 100%");
    }
    var ticket = Math.min(TICKETS - 1, Math.max(0, Math.floor(roll * TICKETS)));
    var upTo = 0;
    for (var i = 0; i < counts.length; i++) {
      upTo += counts[i];
      if (ticket < upTo) return PB.CAREER_BANDS[i];
    }
    throw new Error("Roll " + roll + " matched no career band");  // unreachable
  };

  // Maps a roll in [0, 1) to a whole number of seasons inside a band, each
  // equally likely.
  PB.seasonsForRoll = function (band, roll) {
    var size = band.max - band.min + 1;
    return band.min + Math.min(size - 1, Math.max(0, Math.floor(roll * size)));
  };

  // Generates one player's seasons remaining from their current tier. Two
  // independent rolls: band, then a season count inside it.
  PB.generateSeasons = function (currentTierId, rng) {
    rng = rng || Math.random;
    var band = PB.careerBandForRoll(currentTierId, rng());
    return PB.seasonsForRoll(band, rng());
  };

  // Builds the 17-player founding pool for a new playthrough, in draw order.
  // Ordinary players: an independent tier sample from their pack's pool,
  // then an independent rating sample inside that tier.
  // Then an independent potential roll from the same pack's potential odds,
  // raised to the player's minimum potential if it falls below it.
  // Star Cards: the same steps from PB.STAR_ODDS, each card independently,
  // plus a rolled position (ordinary players use their slot's position).
  // Two Star Cards may share a position or a tier; nothing forces them apart.
  // Everyone: five attributes for their position that average exactly the
  // current rating, and seasons remaining rolled from their current tier.
  //
  // Record shape: { id, firstName, lastName, name, drawId, position, attributes, currentTier,
  //                 currentRating, potentialRating, potentialTier, seasonsLeft }
  // `attributes` holds five numbers in the order of the position's list in
  // positions.js. `currentRating` is the player's current overall.
  //
  // Names (V0.9.1): once the 17 records exist, each gets a first name and
  // a surname from the name bank, unique within `registry`. Names are
  // rolled after everything else, so they cannot depend on, or disturb,
  // any rating, position or career roll.
  //
  // `idFor` (optional) supplies each candidate's id: idFor(slot) -> id.
  // Without it the slot's own id is used, which is the user's team.
  // league.js passes one so that every other franchise is built by this
  // same function. `registry` (optional) is the playthrough's name
  // registry; without one the pool only avoids repeating its own names.
  PB.generateFoundingPool = function (rng, idFor, registry) {
    registry = registry || PB.createNameRegistry([]);
    var players = [];
    PB.FOUNDING_DRAWS.forEach(function (draw) {
      var isStar = draw.kind === "star";
      draw.slots.forEach(function (slot) {
        var currentTier = isStar ? PB.starTierForRoll((rng || Math.random)()) : PB.sampleTier(draw.pool, rng);
        var currentRating = PB.sampleRating(currentTier, rng);
        var position = isStar ? PB.positionForRoll((rng || Math.random)()) : slot.position;

        // The stored rating must agree with the assigned tier.
        var lookedUp = PB.tierForRating(currentRating);
        if (!lookedUp || lookedUp.id !== currentTier) {
          throw new Error("Rating " + currentRating + " is not " + currentTier + " for " + slot.id);
        }

        if (!PB.getPosition(position)) throw new Error("No position for " + slot.id);
        var attributes = PB.generateAttributes(currentRating, rng);
        if (!PB.attributesMatchOverall(attributes, currentRating)) {
          throw new Error("Attributes do not average " + currentRating + " for " + slot.id);
        }

        var potentialRating = isStar
          ? PB.generateStarPotential(currentRating, rng).rating
          : PB.generatePotential(draw.pool, currentRating, rng).rating;
        if (potentialRating < PB.minimumPotential(currentRating) || !PB.tierForRating(potentialRating) ||
            (isStar && potentialRating < PB.STAR_POTENTIAL_MIN)) {
          throw new Error("Invalid potential " + potentialRating + " for " + slot.id);
        }
        players.push({
          id: idFor ? idFor(slot) : slot.id,
          firstName: null,
          lastName: null,
          name: null,
          drawId: draw.id,
          position: position,
          attributes: attributes,
          currentTier: currentTier,
          currentRating: currentRating,
          potentialRating: potentialRating,
          potentialTier: PB.tierForRating(potentialRating).id,
          seasonsLeft: PB.generateSeasons(currentTier, rng)
        });
      });
    });
    players.forEach(function (player) {
      var named = PB.generateName(registry, rng);
      player.firstName = named.firstName;
      player.lastName = named.lastName;
      player.name = named.name;
    });
    return players;
  };
})();
