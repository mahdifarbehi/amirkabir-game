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
RESULTS-PLACEHOLDER

## 9. Performance measurements
- **No measurement on any phone exists.** Nothing in this section is a phone number.
- Verified in headless Chromium with the software renderer (which is far slower than a phone GPU and not
  comparable): draw calls and triangles per frame at 1280x720, shadow-refresh frames included:
  PERF-PLACEHOLDER
- Budget set for low-end phones: at most 80 draw calls and 200k triangles; `low` and `mid` are inside it, `high`
  exceeds it on shadow frames. Default quality is `mid`. The game lowers quality by itself when the measured
  frame rate stays low (not verified on a device).
- APK size and bundle size: SIZE-PLACEHOLDER.

## 10. Screenshots
`docs/screenshots/` (taken from the final build in headless Chromium at 800x360 touch and 1280x720).

## 11. Known bugs and limitations
KNOWN-PLACEHOLDER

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
COMMIT-PLACEHOLDER
