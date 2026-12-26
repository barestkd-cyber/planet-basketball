# Planet Basketball

An intergalactic basketball franchise simulation that runs entirely in the
browser. Pick a game mode and one of 30 franchises, draw and cut your
founding roster, set your depth chart, browse the league, make trades, play the 82-game
regular season one game at a time, possession by possession, and develop
your players with the team XP each game pays.

It is plain HTML, CSS and JavaScript. There is no build step, no server and
no dependencies.

## Play

Open `index.html`, or serve the folder with any static web server:

    python -m http.server 5173

then go to http://localhost:5173/.

## Saving

Save Game keeps one save in the browser's localStorage, on the device and
browser where it was made. It is not synced anywhere, and clearing the
site's data removes it. No save data is part of this repository.

Each round of games is saved as soon as it is played, so a refresh cannot
lose a result or replay a game. Results, scoring by period, the rotations
that played, their minute targets and the seconds each player played are
part of the save, as are your own minute targets. The play-by-play of each game is kept
separately in the browser's IndexedDB; if that is missing, it is rebuilt
from the seed and lineups stored with the result.

## Game simulation

`js/sim.js` plays a game as a sequence of possessions: ball handler,
turnover, shooter, shot type, shooting foul, make or miss, assist, rebound.
Each team plays its ten-player rotation, the starter and the bench player
at each position. A simulated clock runs with the possessions, each
position substitutes on a plan built from its minute target (12 to 36 for
the starter, the rest of the 48 for the bench player), and players lose
skill while tired and recover on the bench. Reserves do not play.

Every number the simulation uses is in `PB.SIM` at the top of that file.
They are initial tuning defaults, not final balance.

Games played before rotations existed keep their results; the earlier
starters-only engine is still in `js/sim.js` so they can be replayed exactly.

    node tools/rotation-balance.js 20

plays whole 82-game seasons with generated leagues under both engines,
same rosters and seeds, and prints scoring, margins, records, minutes and
how much starters and benches matter. `node tools/sim-balance.js 12` is
the earlier report for the starters-only engine.

## Team XP and player development

Every franchise has one shared XP bank. A finished game pays the winner
250 XP and the loser 150 (V0.16.2; games saved at the earlier 100/60
awards keep what they paid, with no back pay). XP buys single attribute points, priced by the
attribute's value before the purchase (60, 90, 120 or 180 XP), for players
who played in the franchise's latest game. A player's overall is the exact
average of their five attributes and can never pass their potential. CPU
franchises spend their own banks under the same rules after each round.
The rules and every number are in `js/progression.js` (`PB.XP`).

Banks and the ledger of every purchase are part of the save. A save made
before XP existed loads unchanged with empty banks; XP starts with the
next game played and earlier games are never credited.

    node tools/progression-balance.js 6

plays generated leagues' seasons twice from the same starting point, with
and without XP, and prints the XP economy, player growth and how results
change.

## Layout

- `index.html` — the page; loads the scripts in order
- `css/styles.css` — all styling
- `js/` — game data, generators, rules, state and screens (each file starts
  with a comment saying what it covers)
- `js/name-bank.js` — the player name bank (5,000 first names, 2,000 surnames)
- `js/faces.js`, `js/portraits.js` — player portraits, drawn by code from each
  player's permanent id and name; `faces-preview.html` is a standalone gallery
- `js/sim.js`, `js/game-logs.js`, `js/game-ui.js` — the possession
  simulation, the stored play-by-play, and the game screens
- `js/progression.js` — team XP, upgrade prices and the potential ceiling
- `tools/rotation-balance.js`, `tools/sim-balance.js`,
  `tools/progression-balance.js` — balance reports
- `assets/logos/` — division and team logos
- `tests/` — checks for the generators and rules, run with Node:

      node tests/tier-generator.test.js
      node tests/league.test.js
      node tests/names.test.js
      node tests/schedule.test.js
      node tests/trade.test.js
      node tests/team-rating.test.js
      node tests/faces.test.js
      node tests/sim.test.js
      node tests/rotation.test.js
      node tests/progression.test.js

## Deployment

The site is served by GitHub Pages straight from the `main` branch root.
Every path in the project is relative, so it works under the repository's
`/planet-basketball/` address. Pushing to `main` redeploys it.
