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
- `cityview` with an id flies in close and lower and remembers the camera; with null flies back.
  Rendering never stops for it.
- Labels live in `#map-labels` (inserted before `#ui`) with `pointer-events: none`; taps are hit-tested in the
  canvas handler (40 px minimum target). Far view: owner-coloured ground rings, wider roads, smaller labels.

## Round 2 additions
- Armies on the road: an army with an order stands as a column part-way along its road, at
  `prog / roadInfo(road).cost` (capped at 0.9). The sim reports only arrivals, so `turn:play` adds an
  `advance` step for every army whose month ends on the road (derived from the new state), and a `move`
  that starts on the road continues from that point. A new or cancelled order resets `prog` in the sim, so
  the column is then drawn back in its town.
- Ground: warmer trodden colour in soft patches round every town (terrain vertex colours), a few tufts,
  stones and low bushes and short ruts at the gates (merged into the town mesh, no extra draw calls); hills
  may come nearer the north wall. Government towns: a jub beside the main street (and across, tier 2+),
  plane trees along the gate road, the palace street and the maidan.
- Camera: close pitch 41 degrees, city view 30 degrees.
- Battles: a field battle is staged on open ground on the side facing the enemy's home (Mashhad; Quchan
  for a khan), 9 units off the wall, away from gates and fields; the loser flees towards
  `result.retreatTo`; any change of owner of the battle town at the end plays the capture reveal, with or
  without `result.captured`.
- Veiled towns: banners on every tower, windcatchers and a citadel dome above the veil, watchfires at the
  gates, a slowly breathing veil. Siege camp: 1 to 3 rows of white tents by the size of the besieging
  side (2500 / 5000 men), gun line behind a bank, two picket lines of horses.
- Pick mode: a tap on empty land calls `app.endPick()`; reach rings pulse; every reachable town's label
  shows the months to arrive. Caravanserais are larger (at least 1.7x, growing with zoom-out).
- Menu: a slow drift from Tehran to Mashhad and back at distance 120, in golden light.
- Quality: `low / mid / high` change DPR, shadows, tree and figure counts and the fps cap at runtime.
  Antialiasing is decided once when the view starts (off if it starts on low) and is NOT changed by a
  later quality change; the renderer is not recreated.

## Budgets measured (lab box, headless Chromium + SwiftShader, 1280x720, real game, seed 7, after round 2)
Draw calls / triangles of one frame, shadow pass included (`renderer.info`, peak of 6 frames with a forced
shadow refresh). Steady frames without a shadow refresh are lower (mid theatre: 55 / 137k).

| view | low | mid | high |
|---|---|---|---|
| Tehran close-up (start of game) | 27 / 55k | 29 / 74k | 48 / 115k |
| city view of Tehran | 30 / 60k | 32 / 79k | 51 / 120k |
| mid zoom (d = 150) | 33 / 70k | 39 / 111k | 60 / 160k |
| whole theatre (d = 640) | 53 / 113k | 67 / 173k | 92 / 231k |

A staged battle measured 33 / 71k at mid before round 2 (steady frame); not re-measured after.
Frame rate was only seen on the software renderer (7-40 fps there); it has NOT been measured on a phone.

## Known issues
- No real-device run yet: fps, touch feel and pinch are untested on Android hardware.
- Antialiasing does not follow a runtime quality change (see above).
- High quality at whole-theatre zoom is over the mid budget (92 calls, 231k triangles) on frames that
  refresh the shadow map (every 6th frame).
- The Alborz snow line is not visible behind Tehran at the close view: the range is too near and tall for
  the frame at a 30 degree pitch; only its foot slopes show along the top.
- Building levels differ by size and parts (bays, domes, tents, plots) and by the pips on the standards;
  no extra work was done on this in round 2. For tier 1 towns bazaar level 2 and 3 have the same number of
  bays (level 3 adds the domed crossing and a caravanserai court).
- The camel string and gate walkers pass through a field army standing before the south gate.
- Assault, sortie and defence are still staged before the south gate, among the siege guns.
- With touch there is no hover, so the gold path preview in pick mode shows only with a mouse.
- Garrison size chips select the army; a tap on the town itself selects the town.
- Cloud shadows are very faint (3 small ones at mid/high, none at low).
- One "404 (File not found)" console line appears on some page loads; its source was not found (not a file
  of the view).

## Dev helpers (not shipped paths)
`www/dev/map.html` (+ `map-dev.js`): the view alone, `?fake=1[&rich=1][&siege=1][&quality=low|mid|high]`.
`www/dev/tap.js`, `play.js`, `battle.js`: helpers for `tools/shot.mjs` (synthetic taps, play real months,
stage a made-up battle). `app.view._debug` exposes camera, vis model, playback and battle for tests.
