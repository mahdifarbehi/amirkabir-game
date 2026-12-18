# امیرکبیر: شورش خراسان

A Persian, phone-first (Android, landscape) historical strategy game. You are Amir Kabir in Aban 1227
(Nov 1848): the treasury is empty and Khorasan is in revolt under Salar. One turn is one month. Build a
working government out of four buildings and the roads, raise and feed an army, march it east across real
geography, win over or break the tribal khans, fight short battles you actually play, and take Mashhad back.

Built in one autonomous session on 2026-12-18 (see `AUTONOMOUS_DEVELOPMENT_STATUS.md` and `docs/FINAL-REPORT.md`).

## Play

- Android: install `dist/amir-kabir-debug.apk` (copy it to the phone and open it, or `adb install -r`).
  It is a debug-signed build; Android will ask to allow installing from this source.
- Any desktop or phone browser with WebGL 2: serve the `www/` folder with any static file server and open
  `index.html` (it must be served over http, not opened as a file, because it uses ES modules).

## How it plays

- Top bar: date, treasury, grain, soldiers, the Shah's trust. Nothing else is always on screen.
- The objective chip says what to do next and why; advisor letters arrive after each month with a
  one-tap remedy; every cost and forecast is shown before you commit.
- Towns have four buildings: بازار (income), کشتزار و قنات (grain), انبار غله (storage and supply depot),
  سربازخانه (recruits). Roads can get caravanserais (faster marches, longer supply, a little trade).
- Armies (foot, horse, guns) follow the roads over several months and must stay within reach of a granary.
- Towns fall by blockade, by terms when their support for the revolt has fallen, from the inside, or by
  assault. Battles are fought in up to three rounds: one order per round, a scout's hint, or leave it to
  your commander.
- Three khans can be won with gifts when your army stands near, or fought.
- Five reforms and a handful of decisions drawn from the history of 1848-1850.
- Three difficulties (آرام / متعادل / دشوار), autosave, a short almanac (دانشنامه) of places, people and terms.
- After victory you may keep building in peace.

## Build and test (everything runs in a lab box, never on the development server)

```
tools/box.sh run 'node tests/sim.test.mjs'            # rules: deterministic tests and fuzz
tools/box.sh run 'node tests/bots.mjs 20'             # balance table (20 seeds x 3 difficulties)
tools/box.sh run 'node tests/e2e/ui-flow.mjs'         # six months through real taps at 800x360
tools/box.sh run 'node tests/e2e/battle-flow.mjs'     # a battle through real taps
tools/box.sh run 'bash tools/dist.sh && WWW_DIR=/srv/game/out/dist bash tools/apk/build-apk.sh'
tools/box.sh pull out/amir-kabir.apk dist             # fetch the APK
```
`tools/box.sh` is the only door to the box (`amir-kabir` on lab-01). Details: `docs/BUILD.md`.

## Layout

```
www/                 the game (static ES modules, no bundler needed to run)
  src/sim/           rules: pure JS, deterministic, no DOM          docs/BALANCE.md
  src/view/          the map and towns (Three.js 0.187, vendored)    docs/view-notes.md
  src/ui/, css/      Persian right-to-left interface                 docs/ui-notes.md
  src/audio.js       synthesised sound (no audio files)
tests/               sim tests, bots, UI flows, QA and design-review scripts
tools/               lab box door, screenshots, dist bundling, APK build
docs/                DESIGN.md (design and contracts), history.md, owner-intent.md, reviews, licences
```

## Licences

Game code: the owner's. Third-party: Three.js (MIT), Vazirmatn (OFL 1.1). See `docs/LICENSES.md`.
History notes and their limits: `docs/history.md`. The game simplifies history and says so in its menu.
