# امیرکبیر: شورش خراسان. Final delivery report

Session: 2026-12-18, 17:13 to about 20:50 UTC, one autonomous session. Everything below is marked
**verified** (I ran it and saw the result), **not verified**, **incomplete** or **future**.

## 1. The playable game
- `dist/amir-kabir-debug.apk` (Android 7.0+, landscape, no permissions, works offline).
- Or serve `www/` over http and open it in any browser with WebGL 2.
- Verified: the game boots and a complete campaign (Tehran to the fall of Mashhad, with the ending screen)
  was won through real touch input at 800x360 in headless Chromium, with zero console or page errors.
- Not verified: the APK has never been started on a phone or emulator (the lab box has no KVM and Google's
  emulator images are unreachable). It is built, signed and its manifest checked; its page is the same
  bundle that boots in Chromium. Treat the first phone install as the first real test.

## 2. Source
`personal/amir-kabir/` (git, local commits only, nothing pushed). Layout in `README.md`.

## 3. APK
`dist/amir-kabir-debug.apk`, debug-signed, id `game.amirkabir.khorasan`, name «امیرکبیر». Build details and
toolchain sources: `docs/BUILD.md`.

## 4. Build and run
`README.md` (short) and `docs/BUILD.md`. Everything runs in the lab box through `tools/box.sh`.

## 5. How it plays
One turn is one month, from Aban 1227. The top bar shows five numbers: date, treasury, grain, soldiers, the
Shah's trust. An objective chip always says what to do next and why. You build four kinds of building in your
towns (bazaar, fields and qanat, granary, barracks), put caravanserais on roads, recruit foot, horse and guns,
and march east along the road: Tehran, Semnan, Damghan, Shahrud, Sabzevar, Nishapur, Mashhad, with a northern
road through the khans' country. Armies must stay within reach of a granary. Towns fall by blockade, by terms,
from the inside or by assault. Battles are played: up to three rounds, one order per round (advance, flank,
guns, hold, withdraw, or leave it to the commander), with a scout's report. Khans are won by gifts when your
army is near. Five reforms and eight decisions come from the period. Three difficulties, three endings, a
prosperity score, free play in peace after victory, an almanac of places, people and terms.

## 6. Major design decisions
- A web game in an Android WebView (static JS modules and Three.js), so that one small code base runs on
  the phone and in the test browser, and a complete game fits in four hours.
- Rules are a pure, deterministic module that runs without a screen, so bots can play hundreds of campaigns.
- Guidance without scripting: the rules compute the current bottleneck and offer steps; nothing is forced.
- Few numbers: five always visible, everything else in words inside the panel that needs it.
- Art direction designed fresh: "a Persian miniature that came alive": low-poly, flat-shaded towns with one
  colour and one silhouette per building; the interface is the minister's paper desk in lapis and gold.
- Battles as three short rounds of one order, not real-time tactics: calm, readable, phone-friendly.
- The score rewards what you built more than how fast you won.

## 7. Departures from the original project
- The Codex prototype (one city, a preparation loop) was studied and not reused. No code was ported.
  Only the Vazirmatn font file was copied from it.
- The look of Tehran was designed from scratch, as asked.
- 13 towns and 16 roads instead of five cities, so that marching and supply matter. The five discussed
  cities are all present.
- No separate "city screen": tapping a town flies the map camera in close (a first city scene was cut
  because it looked like another game).
- The claude-code-game-studios framework was read and reviewed (MIT); its hooks and scripts were never run.
  Only the ideas of role briefs and a definition of done were used (`docs/studio.md`).
- The owner's "only controlled cities viewable" wish is implemented as a veil over towns you do not hold.

## 8. Gameplay and QA results
All runs were in the lab box, headless Chromium 156 with a software renderer. The code was frozen at 20:04 UTC (commit `207cbd6`); one line changed after that (the month count on the end screen), and the rules tests, both tap flows and the defeat endings were re-run on it at 20:09-20:14.

**Verified (20:02-20:16 UTC, final tree)**
- Both defeat endings reached and their screens tapped (`tests/qa/play.mjs defeat`: 4 of 4 checks, 0 errors; the months before the last one are set up through the debug hook).
- Rules tests `tests/sim.test.mjs`: **27 passed, 0 failed** (includes: no player-facing string contains Latin letters; the goal's suggestion list is never empty; fuzz).
- `tests/e2e/ui-flow.mjs`: pass. Six months by real taps at 800x360 touch, zero console, page or HTTP errors.
- `tests/e2e/battle-flow.mjs`: pass. A field battle at Sabzevar by taps; all six battle controls visible at 800x360; letters and the battle sheet never on screen together.
- The bundled release (`out/dist`, the exact files inside the APK) boots with a clean console at 800x360 and 1280x720; the goal popup shows its first suggestion without scrolling.
- APK: builds, `apksigner verify` passes (v2 and v3), 8 files under `assets/www`, zero permissions.

**Verified (19:45-20:05 UTC): full campaign by touch alone, `tests/qa/play.mjs main`**
- Normal difficulty, 800x360 phone touch emulation: **victory in month 22**, rank «امیر نظام», score 95, prosperity 47 of 100, the Shah's trust 81.
- 350 taps, 0 console or page errors, 27 of 27 interface checks passed, 0 steps through the debug hook.
- 3 battles played (field battle at Sabzevar, the Mashhad garrison's sortie, Salar's ride at Mashhad), 7 decisions, 7 towns taken, then «ادامه در صلح», back to the menu and a new game.
- Caveat: this run started at 19:45, about 15 minutes before the interface freeze, so its first months used the interface as it was then (the goal popup was reordered afterwards and checked separately).

**Verified: balance by bots, 20 seeds each (`tests/bots.mjs 20`, 19:43 UTC)**

| Player | آرام | متعادل | دشوار |
|---|---|---|---|
| Follows the first suggestion, commander fights | wins 20/20 in 19 months, 1 battle | wins 20/20 in 21 months (21-24), 3 battles | wins 20/20 in 36 months (33-39), 3 battles |
| Careless (random sensible actions) | 20/20, 25 months | 20/20, 27 months | 12/20, 34 months |
| Rush east without building | wins in 16 | loses 20/20 | loses 20/20 |
| Does nothing | loses (time runs out) | loses (time runs out) | dismissed by the Shah |

**Earlier outside reviews (their findings were fixed afterwards, see the documents)**
- Design review 1 (`docs/design-review-1.md`, 18:44): the fastest win skipped the economy; «سنگر گرفتن» was the right order in 105 of 108 battles; five decisions in five months. After the fixes: the no-build rush loses on normal; the best fixed order matches the best choice in at most about 44% of battles; decisions are at least two months apart.
- QA playtest 1 (`docs/qa/report-1.md`, 19:15): won by touch in month 25 with only 1 battle, the goal popup empty in 21 of 25 months, destination picking impossible on the map. After the fixes: 3 battles, the popup always says something, picking zooms out and labels every reachable town.

**Not verified**
- Anything on a real phone. The «آرام» and «دشوار» campaigns by touch (bots only). Portrait beyond three months.
- Assault, sortie and defence staging on the map were looked at with made-up events only, not in a real campaign.
- The pay-shortfall warning on buttons was not seen with real data. Sound output was not listened to.
- Whether a person enjoys it. No human has played it.

## 9. Performance measurements
- **No measurement on any phone exists.** Nothing in this section is a phone number.
- Verified in headless Chromium with the software renderer (which is far slower than a phone GPU and not
  comparable): draw calls and triangles per frame at 1280x720, shadow-refresh frames included:
  | View | low | mid | high |
  |---|---|---|---|
  | Tehran close-up | 28 / 56k | 30 / 75k | 50 / 116k |
  | Mid zoom | 34 / 70k | 40 / 111k | 62 / 160k |
  | Whole theatre | 54 / 113k | 68 / 174k | 94 / 232k |

  (draw calls / triangles, measured by the map agent with `renderer.info`, 19:40 UTC; I did not re-measure.)
- Frame rate on the software renderer was 7-40 fps and says nothing about a phone.
- Budget set for low-end phones: at most 80 draw calls and 200k triangles; `low` and `mid` are inside it, `high`
  exceeds it on shadow frames. Default quality is `mid`. The game lowers quality by itself when the measured
  frame rate stays low (not verified on a device).
- APK size and bundle size: APK 484,746 bytes (sha256 starts `a2b02eee`, ends `62f188ac`); bundle 1.3 MB, of which the script is 1.06 MB.

## 10. Screenshots
`docs/screenshots/` (taken from the final build in headless Chromium at 800x360 touch and 1280x720).

## 11. Known bugs and limitations
- Never run on a phone (see 1 and 9). This is the largest unknown.
- Quiet months: after the first two months the advice-following player often has one affordable action a
  month, and a few months with none (the popup then says to press «ماه بعد»).
- A player who follows the advice wins every time, also on «دشوار» (it takes 36 of 39 months there). The
  challenge comes from choosing your own way, not from the advice being hard to follow.
- The victory text and some long decisions need a scroll at 800x360. The decision sheet is narrow in landscape.
- Map: camels and gate walkers pass through an army standing at the south gate; in small towns a level-3
  bazaar overlaps a house block; antialiasing does not change with the quality setting until restart;
  `high` quality exceeds the phone budget at whole-theatre zoom.
- QA's touch-size audit still reports small drawn buttons (their hit areas were enlarged to 44 px, not re-audited).
- Portrait works but is not polished; the game is designed for landscape.
- Persian text is unedited model writing. History is simplified and partly uncertain (`docs/history.md`).
- `docs/BALANCE.md`'s bot table predates the last two rule changes; the table in section 8 is the current one.

## 12. Assets and licences
`docs/LICENSES.md`. Shipped third-party material: Three.js 0.187 (MIT) and the Vazirmatn font (OFL 1.1).
Every model is generated by code, every sound is synthesised at run time, the icon was drawn for this game.
Nothing was taken from any commercial game. Build tools (not shipped) are listed in `docs/BUILD.md`; aapt2
and R8 came from the Aliyun mirror of Google's Maven repository because Google's hosts are blocked from the
box; their checksums prove the transfer, not the origin.

## 13. Commercial readiness (honest)
A complete, coherent vertical slice; **not** a product ready for a store.
- Never run on a real phone: performance, touch feel, WebView quirks, audio and the back key are unknown.
- Balance comes from bots and one scripted playtest, not from people.
- All text was written by models in one pass. It needs a native Persian editor.
- History is sourced at encyclopedia level (`docs/history.md` marks what is uncertain); a historian must
  read it before anything is sold as history.
- Debug-signed APK; no release signing, no store bundle, no privacy text, no analytics, no crash reporting.
- No music (only short synthesised sounds), no illustrated portraits, no animation of people beyond simple figures.

## 14. Remaining work for a release
1. Install on two or three real phones (one low-end), measure frame rate and fix what shows up.
2. Playtests with real people, starting with the owner; tune the opening and the length.
3. Persian edit of every string; historian's review.
4. More to do in quiet months (QA's main complaint): khan letters, petitions, road raids.
5. Portrait layout polish, larger touch targets everywhere, accessibility.
6. Music, richer sound, portraits for advisors, a proper tutorial campaign.
7. Release signing, store listing, privacy policy, crash reporting.

## 15. Latest verified commit
The last commit on the local `main` branch, titled "Final: ..." (`git log -1`). Nothing was pushed anywhere.

## Delivery note
The APK could not be sent through Bridge: its secret scanner refused the file because a signature digest inside it (`META-INF/ANDROIDD.SF`) looks like a WireGuard key. It is a false alarm, but I did not work around the guard. The file is at `personal/amir-kabir/dist/amir-kabir-debug.apk`.
