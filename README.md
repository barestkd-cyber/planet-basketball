# Planet Basketball

An intergalactic basketball franchise simulation that runs entirely in the
browser. Pick a game mode and one of 30 franchises, draw and cut your
founding roster, set your depth chart, browse the league, read the 82-game
schedule and make trades.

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

## Layout

- `index.html` — the page; loads the scripts in order
- `css/styles.css` — all styling
- `js/` — game data, generators, rules, state and screens (each file starts
  with a comment saying what it covers)
- `js/name-bank.js` — the player name bank (5,000 first names, 2,000 surnames)
- `js/faces.js`, `js/portraits.js` — player portraits, drawn by code from each
  player's permanent id and name; `faces-preview.html` is a standalone gallery
- `assets/logos/` — division and team logos
- `tests/` — checks for the generators and rules, run with Node:

      node tests/tier-generator.test.js
      node tests/league.test.js
      node tests/names.test.js
      node tests/schedule.test.js
      node tests/trade.test.js
      node tests/team-rating.test.js
      node tests/faces.test.js

## Deployment

The site is served by GitHub Pages straight from the `main` branch root.
Every path in the project is relative, so it works under the repository's
`/planet-basketball/` address. Pushing to `main` redeploys it.
