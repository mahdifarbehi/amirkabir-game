# Map view notes (MAP team)

One continuous 3D world in Three.js: the campaign map and the city view are the same scene at different
camera distances. Entry: `www/src/view/index.js` (`initView(canvas)`), parts in `www/src/view/map/`.

## What exists
- `terrain.js`: analytic low-poly land (Alborz with snow, Caspian, Gorgan plain, Aladagh/Kopet Dag, Binalud,
  the salt kavir with a clay shore), sun shadows baked into vertex colours, 8 core chunks + 1 far skirt,
  instanced countryside trees, `saltLines()` (the polygon crust drawn as one LineSegments).
- `layout.js`: town frames (rounded-square wall, gates where roads arrive), road polylines, army slots.
- `towns.js`: one merged mesh per town. Government towns: Arg/palace, maidan, mosque, bazaar arcade, granary
  domes, barracks yard, fields + qanat, houses and gardens, by building level 0-3, scaffolding while building.
  Other towns: wall, banners, muted massing under a haze veil (Mashhad's gold dome shows above it).
- `roads.js`, `armies.js` (instanced figures per side: foot, horse, guns, banner), `life.js` (caravans between
  government bazaars, farmers), `townlife.js` (people, camel string, builders for the ONE government town near
  the camera, hidden beyond distance 100), `fx.js` (particles, veil, cloud shadows, rings), `labels.js` (DOM).
- `playback.js`: the month as theatre from `report.steps` (move, retreat, battle, siege, capture with the veil
  lifting, built pop-in, road, recruited, desert); at most about 8 s at speed 1; never throws; ends with
  `app.turnPlayed()`.
- `battle.js`: the playable battle of DESIGN.md section 8. `'battle'` stages both forces by the town
  (`field` side by side on open ground, `assault` theirs on the wall, `sortie`/`defence` before the gate) and
  flies there inside the free area; `'battle:round'` acts out push / flank / guns / hold in 1.2 s (0.6 s at
  speed 2) and thins the blocks by the losses; when done the loser streams away, and a captured town gets the
  capture reveal. While a battle is open: no picking, the real armies at that town are hidden, the town's
  owner on the map is frozen until the capture is shown. `'battle'` null dissolves it and re-syncs.
- Bus handled: `game, state, select, pick, focus, turn:play, settings, cityview, city:focus, battle,
  battle:round`. Emitted: `city:district {city, b}` when a building standard is tapped.
- `cityview` with an id flies in close and a little lower and remembers the camera; with null flies back.
  Rendering never stops for it.
- Labels live in `#map-labels` (inserted before `#ui`) with `pointer-events: none`; taps are hit-tested in the
  canvas handler (40 px minimum target). Far view: owner-coloured ground rings, wider roads, smaller labels.

## Budgets measured (lab box, headless Chromium + SwiftShader, 1280x720, real game, seed 7)
Draw calls / triangles of one frame, shadow pass included (`renderer.info`, peak of 6 frames with a forced
shadow refresh). Steady frames without a shadow refresh are lower (mid theatre: 54 / 116k).

| view | low | mid | high |
|---|---|---|---|
| Tehran close-up (start of game) | 27 / 53k | 29 / 71k | 48 / 111k |
| city view of Tehran | 30 / 58k | 32 / 76k | 51 / 117k |
| mid zoom (d = 150) | 33 / 67k | 39 / 102k | 60 / 151k |
| whole theatre (d = 640) | 53 / 102k | 67 / 151k | 92 / 209k |
| battle staged at Semnan (steady frame) | 32 / 58k | 33 / 71k | 33 / 77k |

Frame rate was only seen on the software renderer (7-40 fps there); it has NOT been measured on a phone.

## Known issues
- No real-device run yet: fps, touch feel and pinch are untested on Android hardware.
- Antialiasing is fixed when the renderer is created; changing quality at runtime does not change it.
- High quality at whole-theatre zoom goes over the mid budget (92 calls, 209k triangles) on frames that
  refresh the shadow map (every 6th frame).
- The camel string and gate walkers pass through a field army standing before the south gate.
- A field battle next to a besieged town is staged among the siege tents.
- Garrison size chips select the army; a tap on the town itself selects the town.
- In pick mode a tap that hits nothing does nothing (it does not cancel the pick).
- Veiled towns are still plain from close up; siege camp is sparse.
- Cloud shadows are very faint (3 small ones at mid/high, none at low).
- One "404 (File not found)" console line appears on some page loads; its source was not found (not a file
  of the view).

## Dev helpers (not shipped paths)
`www/dev/map.html` (+ `map-dev.js`): the view alone, `?fake=1[&rich=1][&siege=1][&quality=low|mid|high]`.
`www/dev/tap.js`, `play.js`, `battle.js`: helpers for `tools/shot.mjs` (synthetic taps, play real months,
stage a made-up battle). `app.view._debug` exposes camera, vis model, playback and battle for tests.
