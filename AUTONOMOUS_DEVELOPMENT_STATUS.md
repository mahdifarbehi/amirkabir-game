# Autonomous development status

Window: 2026-12-18 17:13 UTC to 21:00 UTC (weekly usage reset). Lead: Fable (this session).

## Current milestone
M1: first end-to-end playable campaign (all teams building in parallel). Started 17:25 UTC.

## Decisions (see docs/DESIGN.md for the full design and contract)
- New game from scratch in `www/` (static ES modules, Three.js 0.187 vendored, no bundler), not a
  continuation of the Codex single-city prototype. Owner (mid-run): study Codex's work, do not let it bias
  the design, not even Tehran's look. Handoff unpacked read-only at `../amir-kabir-handoff/`.
- Campaign: 13 towns Tehran -> Mashhad, 16 roads, monthly turns, 36-month clock, four buildings + roads,
  three troop types, supply by granaries and roads, sieges won by assault / starvation / support, khans,
  reforms, state-triggered decisions, three endings.
- Art direction: "a Persian miniature that came alive; the government is run on paper" (DESIGN.md §6).
- Everything is built and tested in the lab box `amir-kabir` on lab-01 through `tools/box.sh`.
  Nothing is installed or run on claude-dev. Nothing outside `personal/` is changed.
- claude-code-game-studios: reviewed (MIT), role briefs and checklists adopted in `docs/studio.md`;
  its hooks and agents are NOT installed (they need human approvals and write into `.claude/`).

## Teams (background agents of this session)
| Team | Files | State |
|---|---|---|
| SIM | `www/src/sim/*`, `tests/sim.test.mjs`, `tests/bots.mjs`, `docs/BALANCE.md` | running |
| MAP | `www/src/view/index.js`, `www/src/view/map/*` | running |
| CITY | `www/src/view/city/*` | running |
| UI | `www/src/ui/*`, `www/css/ui.css`, `www/src/audio.js`, `tests/e2e/ui-flow.mjs` | running |
| RELEASE | `tools/apk/*`, `docs/BUILD.md` | running |
| History | `docs/history.md` | done (Wikipedia-level sourcing; flags what is unverified) |
| Framework review | `docs/studio.md` | done |

## Latest verified working commit
none yet (baseline commit = contract and skeleton only, not playable)

## Test status
nothing run yet

## Known issues
- No real Android device or emulator: phone performance cannot be measured here.

## How to resume
1. Read `docs/DESIGN.md`. 2. `tools/box.sh run 'node tests/sim.test.mjs'`.
3. `tools/box.sh run 'node tools/shot.mjs out/s "g|800x360touch|index.html?new=normal&seed=7||1500"'`, then
   `tools/box.sh pull out/s out` and look at `out/s/g.png`. 4. Continue with "Next" below.

## Next
- Integrate the five teams, play a full campaign through the real UI, fix what blocks it, commit M1.
