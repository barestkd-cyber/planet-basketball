# Logo assets

Race's supplied logos, cut from the six logo sheets into one image each:

- `divisions/` — the 6 division logos
- `teams/` — the 30 franchise logos

Each is a 420 x 420 WebP with soft transparent edges, named by the id in
`js/league-data.js` (for example `teams/little-dippers.webp`).

`js/artwork.js` maps each id to its file. To replace a logo, swap the file
or change that entry's `src`. Selection logic never references artwork
directly.
