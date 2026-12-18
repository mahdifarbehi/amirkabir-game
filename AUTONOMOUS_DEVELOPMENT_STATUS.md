# Autonomous development status

Updated: 2026-12-18 20:12 UTC. Session started 17:13 UTC. **Frozen at 20:04 UTC; final build made.** Full results: `docs/FINAL-REPORT.md`.

## Milestone
Complete Khorasan campaign, playable start to finish on a phone-sized screen: **reached and verified in the test browser**
(a touch-only playthrough of the frozen build won in month 22 with 3 battles and zero errors). Not yet run on a real phone.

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
The last commit on `main` (`git log -1`); its message says "final". Verified on that tree, 20:02-20:20 UTC: sim tests
27/27, `ui-flow` and `battle-flow` pass with zero errors, the bundled release boots clean, APK signature verifies.

## Test status
- `tests/sim.test.mjs`: 27 passed, 0 failed.
- `tests/e2e/ui-flow.mjs`, `tests/e2e/battle-flow.mjs`: pass.
- `tests/qa/play.mjs main`: full campaign by touch at 800x360, won in month 22, 350 taps, 3 battles, 0 errors.
- `tests/bots.mjs 20`: table in `docs/FINAL-REPORT.md` section 8.
- Not done: any run on a real phone or emulator; any phone performance measurement; any human playtest.

## Known issues
`docs/FINAL-REPORT.md` section 11.

## Active delegated work
None. All agents have finished.

## Next actions (for whoever continues)
1. Install `dist/amir-kabir-debug.apk` on a real phone; note frame rate, touch feel, back key, sound.
2. Let the owner play it; collect what confuses or bores him; tune the opening and the quiet months.
3. The list in `docs/FINAL-REPORT.md` section 14.

## Resume instructions
- Read `docs/DESIGN.md` first, then this file, then `docs/FINAL-REPORT.md`.
- All execution goes through `tools/box.sh` (lab box `amir-kabir` on lab-01; ends 2027-01-17). Never build or test on claude-dev.
- `tools/box.sh run 'node tests/sim.test.mjs && node tests/e2e/ui-flow.mjs && node tests/e2e/battle-flow.mjs'` must pass before any commit that claims "verified".
- Do not push. Do not touch `../amir-kabir-handoff/` (the owner's original, read-only).
