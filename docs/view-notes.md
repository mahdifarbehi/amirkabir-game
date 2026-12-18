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

## Round 3 additions
- Adaptive quality (`index.js`, `adaptTick`): while a game runs, real frame time is averaged over 3 s
  (the first 2 s after start, after a quality change or after a hitch longer than 0.4 s are ignored; the
  loop does not run while the tab is hidden). Below 22 fps on `high` or `mid` it calls
  `app.setSetting('quality', one level lower)` and emits the toast «کیفیت تصویر برای روانی بازی کم شد.»;
  at most twice per session, never back up. On `low`, below 20 fps, the render scale drops to 0.75 once.
  Skipped when `app.settings.autoQuality === false`, when the URL has `noadapt`, and when
  `navigator.webdriver` is true (headless tests), unless the URL has `adapt=1` (used to test it).
  Checked in the lab box with `adapt=1` on the software renderer: high -> mid -> low in about 12 s, two
  steps, then no more; started on `low` at 12 fps the render scale went to 0.75.
- Pick mode (QA S2): when a pick starts the camera steps back to show the army's town and every town
  within 3 months (all reachable ones if none is that near) inside the free area, with room for labels
  (75 px at the sides, 130 px above); reachable towns' labels are never hidden and have a 48 px target;
  when the pick ends the camera returns, unless the player moved it. Pressing on the map in pick mode
  previews the gold path to the town under the finger.
- City view (QA S3): 0.62 of the normal town distance (may go below the usual minimum zoom) and 14
  degrees lower. Selected road and path preview: deeper gold, about twice as wide, pulsing.
- Building levels: bazaar 1 = short plain arcade, 2 = longer with saffron awnings, 3 = domed crossing and
  caravanserai court; granary 1 / 3 / 5 beehive domes; barracks 1 = yard with tents, 2 = hall and flag
  tower, 3 = gun park and stables; fields grow by a row and a column per level with a longer qanat.
- Battles: assault, sortie and defence use the same open-ground rule as field battles (away from gates,
  fields and the south gun line); an assault only picks a straight stretch of wall.

## Budgets measured (lab box, headless Chromium + SwiftShader, 1280x720, real game, seed 7, after round 3)
Draw calls / triangles of one frame, shadow pass included (`renderer.info`, peak of 6 frames with a forced
shadow refresh).

| view | low | mid | high |
|---|---|---|---|
| Tehran close-up (start of game) | 28 / 56k | 30 / 75k | 50 / 116k |
| city view of Tehran | 30 / 56k | 32 / 75k | 52 / 116k |
| mid zoom (d = 150) | 34 / 70k | 40 / 111k | 62 / 160k |
| whole theatre (d = 640) | 54 / 113k | 68 / 174k | 94 / 232k |

Frame rate was only seen on the software renderer (4-40 fps there); it has NOT been measured on a phone.

## Known issues
- No real-device run yet: fps, touch feel, pinch and the adaptive quality thresholds are untested on
  Android hardware.
- Antialiasing does not follow a quality change (set once at start; the renderer is not recreated).
- High quality at whole-theatre zoom is over the mid budget (94 calls, 232k triangles) on frames that
  refresh the shadow map (every 6th frame).
- In pick mode on a phone the northernmost label (Bojnurd) can sit partly under the ui's own pick banner,
  because that banner is not part of the insets the view is given; the town under it stays tappable.
- In tier 1 towns the level 3 caravanserai court of the bazaar overlaps the nearest house cluster.
- The Alborz snow line is not in frame behind Tehran at the close view (dropped, as agreed); it shows in
  the menu drift and at mid zoom.
- The camel string and gate walkers pass through a field army standing before the south gate.
- Garrison size chips select the army; a tap on the town itself selects the town.
- One "404 (File not found)" console line appears on some page loads; its source was not found (not a file
  of the view).
- Nothing under `www/dev/` is imported by the game (`grep` for `dev/` in `www/index.html` and `www/src`
  finds nothing); the folder can be left out of a release.

## Dev helpers (not shipped paths)
`www/dev/map.html` (+ `map-dev.js`): the view alone, `?fake=1[&rich=1][&siege=1][&quality=low|mid|high]`.
`www/dev/tap.js`, `play.js`, `battle.js`: helpers for `tools/shot.mjs` (synthetic taps, play real months,
stage a made-up battle). `app.view._debug` exposes camera, vis model, playback and battle for tests.
