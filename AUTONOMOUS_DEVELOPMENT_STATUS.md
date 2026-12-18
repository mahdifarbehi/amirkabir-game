# Autonomous development status

Updated: 2026-12-18 19:36 UTC. Session started 17:13 UTC. Weekly allowance resets 21:00 UTC: freeze at 20:15, final build and report by 20:45.

## Milestone
Complete Khorasan campaign, playable start to finish on a phone-sized screen: **reached** (a touch-only playthrough won in month 25, see `docs/qa/report-1.md`). Now: fixing the QA and design-review findings, then freeze.

## Completed
- Discovery: owner's handoff and ChatGPT/Codex material digested (`docs/owner-intent.md`), history notes (`docs/history.md`), framework review (`docs/studio.md`).
- Design and contracts: `docs/DESIGN.md` (rules, API, art direction designed fresh, playable battles).
- Rules (`www/src/sim/`): 13 towns, 16 roads, 4 buildings x 3 levels, caravanserai roads, 3 troop types, supply, sieges, playable battles, 3 khans, Shah's trust, 5 reforms, 8 decisions, objectives and advisors, 3 difficulties, 3 endings, prosperity score, peace free-play, almanac.
- Map (`www/src/view/`): low-poly Three.js theatre from Tehran to Mashhad, towns that grow with their buildings, armies on roads, sieges, battle staging, veiled enemy towns, quality levels.
- Interface (`www/src/ui/`): Persian RTL, top bar, bottom nav, context panel, objective chip, letters with one-tap remedies, battle sheet, decisions, menus, onboarding coach, almanac, end screens, synthesised sound, autosave.
- Release: esbuild bundle (`tools/dist.sh`), Gradle-free APK build (`tools/apk/build-apk.sh`), debug-signed APK.
- Reviews: design review 1 (`docs/design-review-1.md`), QA playtest 1 (`docs/qa/report-1.md`).

## Decisions (consequential)
- Web stack in an Android WebView (static ES modules + Three.js), not a native engine: fastest path to a complete game in four hours, and the owner's prototype was already web.
- Art direction designed fresh ("a Persian miniature that came alive"), not ported from the Codex prototype, per the owner's instruction.
- 13 towns on the road east rather than five, so marching and supply mean something; the five discussed cities are all there.
- The separate city close-up scene was cut at 18:22 (it looked like a different game from the map); "enter the town" now flies the map camera in close.
- Battles are played in up to three rounds of one order each, not auto-resolved, per the owner's clarification.
- Score rewards prosperity over speed (design review 1).
- Nothing pushed, published or sent anywhere. Everything stays in `personal/`.

## Latest verified commit
See `git log -1`. Last full verification at 19:16 UTC on `4a52764`: sim tests 26/26, `ui-flow` and `battle-flow` both pass with zero console/page/HTTP errors.

## Test status
- `tests/sim.test.mjs`: 26 passed, 0 failed (19:22, after sim round 3).
- `tests/e2e/ui-flow.mjs`, `tests/e2e/battle-flow.mjs`: pass (19:16; to be re-run on the final tree).
- `tests/qa/play.mjs`: full campaign by touch at 800x360, won in month 25, 0 errors (run 19:15-19:31, before the last sim/UI/map rounds).
- Not done: any run on a real phone or emulator; any phone performance measurement.

## Known issues
See `docs/qa/report-1.md` (S2 list) and `docs/FINAL-REPORT.md`.

## Active delegated work (19:36)
- Rules agent: suggestions never empty, no risky spend suggested, battle count, text clean-up.
- Map agent: destination picking zooms out with labels, adaptive quality, building-level differences.
- Interface agent: coach follows the objective, waiting lines, portrait chip overlap, 44 px touch targets.

## Next actions
1. Collect the three reports (hard stop 20:05), run all tests and a walk-through on the integrated tree.
2. Screenshots for the report, rebuild bundle and APK, pull to `dist/`.
3. Final report, final commit.

## Resume instructions
- Read `docs/DESIGN.md` first, then this file, then `docs/FINAL-REPORT.md`.
- All execution goes through `tools/box.sh` (lab box `amir-kabir` on lab-01; ends 2027-01-17). Never build or test on claude-dev.
- `tools/box.sh run 'node tests/sim.test.mjs && node tests/e2e/ui-flow.mjs && node tests/e2e/battle-flow.mjs'` must pass before any commit that claims "verified".
- Do not push. Do not touch `../amir-kabir-handoff/` (the owner's original, read-only).
