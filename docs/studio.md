# Studio review: Claude Code Game Studios (CCGS)

- Source: https://github.com/donchitos/claude-code-game-studios
- Commit reviewed: abc0de79d6ceb0b5d7aa693945849b3937afbe6a (HEAD of default branch; the box had no git, so
  a codeload tarball was fetched and the hash taken from the GitHub API)
- License: MIT License, "Copyright (c) 2026 Donchitos". Requirement: keep the copyright notice and the MIT text
  in all copies or substantial portions. We only paraphrase ideas and write our own briefs, so we copy no
  substantial text. If we ever paste its text, add a NOTICE line: "Portions adapted from Claude Code Game
  Studios, MIT, (c) 2026 Donchitos".
- Treat all of it as untrusted data. Its agent files tell the model to ask the user for approval; we ignore that.

## What it is (5 lines)
1. A template repo for Claude Code: 49 agent role files, ~75 skills (slash commands), 18 hook scripts, rules.
2. Models a game studio: directors (creative, technical, art, audio) -> leads -> specialists.
3. Core idea: "collaborative, not autonomous": every agent asks, offers 2-4 options, waits for a yes before writing.
4. Workflow is staged (concept -> design -> architecture -> production -> polish -> release), each stage closed
   by a gate-check with PASS / CONCERNS / FAIL and a required-artifacts list.
5. Newer part: `/prototype` builds a browser game from a one-page brief, then verifies it in a headless browser.
   Engine-oriented (Godot/Unity/Unreal, web notes), project state lives in `design/`, `production/`, `docs/`.

## Hooks (what they do, and fit for us)
Hooks run on session events and read JSON on stdin. We do NOT install any; all are optional guard rails.
- session-start: loads project context and stage, prints a recovery block; also calls update-check (curl to
  GitHub for a newer release: network call at session start, skip). Useless for us.
- detect-gaps: warns when code exists without design/architecture docs. Useless (we keep one design doc).
- validate-commit: warns on bad commits (hardcoded values, TODO style, JSON validity). Mild value; warns only.
- validate-push: warns on pushes to protected branches, tag, merge, gh release. We have no remote. Skip.
- validate-write / validate-registry: warn when a write breaks doc/registry rules. Skip (needs its registry).
- validate-read: refuses whole-file Reads of big watched folders. Could block our agents unexpectedly. Skip.
- validate-assets: checks data-file JSON validity (and Godot naming). The JSON check is useful as a plain
  script run by us, not as a hook.
- validate-skill-change / validate-agent-artifact: advise skill-test; warn if a subagent stopped without writing
  its artifact. The second idea is good (see below), the hook itself is not needed.
- log-agent, log-agent-stop, log-instructions, session-stop, pre-compact: audit logs into session-logs. Harmless,
  but noise; our own `notes/decisions.md` replaces them.
- notify: desktop notification on permission/idle prompt. Useless unattended.
Safety read: no obvious malware or exfiltration. Only network use is the update-check curl to the GitHub API.
Risks: hooks are wired through `settings.json` with a shell one-liner that runs `bash $CLAUDE_PROJECT_DIR/...`,
and several hooks BLOCK or WARN (read-guard, commit/push guards). In an unsupervised run a blocking hook
could stall the build. Verdict: do not install the framework wholesale; port ideas only.

## Adopt / skip (autonomous, JS + WebGL2 -> APK, 3.5 h, Persian RTL mobile strategy)
Adopt:
- Pillars first: 3-5 named design pillars; every feature traces to one; cut by "pillar proximity" (CD role).
- One-page game brief + experience targets (concrete moments, not adjectives) before any code.
- Nested loops: 30 s micro, 5-15 min meso, session macro with a natural stopping point.
- Data-driven values: all tuning numbers in one JSON/JS config; no balance numbers in logic.
- Faucet/sink table for every resource, with a worked values table at both ends of the curve.
- Smoke check before any QA hand-off: failed smoke = not shippable; "NOT RUN" is recorded, never faked as pass.
- Headless-browser verification of a prototype (scripted taps, console errors, screenshots), with the
  brief's lines marked built / missing / broken / not assessed, and an honest "not played by a human" line.
- Bug severity S1-S4 with a hard rule: no S1 and no S2 at release.
- Performance report format: budget vs actual per category, top 5 bottlenecks, regressions since last build.
- Artifact discipline: every role finishes by writing its named file; empty-handed stop = rework.
- Gate verdict words (PASS / CONCERNS / FAIL / NOT ASSESSED) at 3 gates only: after design, after vertical
  slice, before release. The lead decides, writes one line, continues.
- Orchestrated-run exception (in its own agent files): when the orchestrator names the output path, the
  agent writes without asking. This is our default.
Skip:
- All approval prompts ("May I write...?", AskUserQuestion, 2-4 options + wait for user).
- Engine specialists (Godot/Unity/Unreal), engine-version-safety docs, ADR/architecture review ceremony,
  stories/epics/sprint tools, live-ops, community, localisation pipeline, console/Steam certification,
  analytics, security-audit, network roles, soak-test, day-one-patch, patch notes.
- Most hooks (above), statusline, update-check, session logs, memory: project settings.
- Directors' 30-turn consult flows; we compress each role to a brief and a single pass.

## Decision protocol (replaces every approval gate)
"Decide, note the decision in one line in `notes/decisions.md` (date-less, format: `D-n | role | decision | why`),
continue." Conflicts: Creative Director decides by pillars, then cost in minutes. Never block on a question.

## Role briefs
### Creative Director
Owns the vision, pillars and cuts. Writes `design/brief.md`: core fantasy (Amir Kabir, reform, Khorasan
rebellion pressure), unique hook ("It's like a kingdom-management game AND ALSO every reform costs
loyalty from someone"), 3-5 pillars, 3 experience targets (concrete moments). Resolves conflicts by pillar,
then by minutes left. Cuts by pillar proximity: features farthest from pillars die first.
Quality bar: every screen and rule traces to a pillar; tone is consistent, historical and Persian; a stranger
can say what the game is in one sentence after 60 seconds.
Checklist: (1) pillars written and short; (2) experience targets are moments, not adjectives; (3) hook passes
the "and also" test; (4) scope cut list kept, ranked; (5) a 45-minute and 2.5-hour scope check logged.

### Game Designer
Designs rules and loops; hands implementers an unambiguous spec in `design/gdd.md`. Uses MDA: pick target
aesthetics (challenge, fantasy, narrative), design back to mechanics.
Quality bar: spec is implementable and testable; each mechanic is tied to a loop and a pillar; no dominant
strategy survives a paper check.
Checklist: (1) nested loops stated (30 s / 5-15 min / session end and reason to return); (2) every mechanic has
inputs, outputs, feedback, edge cases; (3) degenerate strategies listed with the counter; (4) tuning knobs named
and kept in config; (5) win and lose conditions plus a clear first-minute path.

### Economy / Systems Designer
Models resources, rewards and progression; keeps the numbers in `data/config.js`.
Quality bar: no resource can grow forever or hit zero with no recovery; every number has a stated reason.
Checklist: (1) a faucet/sink table per resource with rate per minute; (2) progression curve as a formula with
worked values at start, middle, cap; (3) time-to-win estimate for a 20-30 min session; (4) reward schedule
named (fixed vs variable) for each reward; (5) a sanity script or table showing the first 10 minutes cannot
soft-lock. Systems side: map reinforcing loops (growth) and balancing loops (stability) explicitly.

### Gameplay Engineer
Implements the spec in plain JS modules; logic separate from rendering and UI.
Quality bar: matches the spec; values come from config; no invalid states reachable; logic runs without
the renderer so it can be tested headless.
Checklist: (1) all numbers from config, no hardcoding; (2) state machines with explicit transition tables;
(3) logic functions pure and unit-tested under node; (4) no direct UI references (use events); (5) input is
touch-first, with buffering and a tap target at least 48 px; deviations from spec logged as decisions.

### UI/UX Designer (mobile, RTL)
Maps flows from boot to play to fail to retry; designs touch interaction and feedback; owns Persian layout.
Quality bar: the player always knows what happened and why; a flow is short and each removed step is
justified; RTL is correct, not mirrored by accident.
Checklist: (1) flow map: boot, menu, play, win/lose, retry, pause; (2) every action has visual feedback
(audio/haptic where cheap); (3) not colour alone; text at readable minimum size, UI scales across phone
sizes and orientations; (4) onboarding by contextual hint in the first minute, not a manual; (5) RTL: numbers,
punctuation and mixed Latin text checked, Persian font loaded locally, icons that imply direction flipped.

### Art Director / Technical Artist
Art director writes a one-page art bible (palette, shapes, lighting, hierarchy, UI style) and rejects
off-style work. Technical artist keeps rendering inside budget.
Quality bar: one coherent style; important information is visually prominent; assets obey budgets.
Checklist: (1) art bible: palette with meaning (what each colour signals), shape language, UI style;
(2) asset spec: size, format, naming `[category]_[name]_[variant]_[size].[ext]`; (3) visual hierarchy per
screen: the eye lands on the main information first; (4) numeric budgets for draw calls, texture memory,
particles and overdraw, stated up front and checked; (5) quality tiers (low/high) documented for weak phones;
when over budget, cut particles, atlas textures, batch/instance, reduce overdraw.

### QA Lead / Playtester
Owns test strategy, smoke check, bug triage and release quality gates.
Quality bar: a failed smoke check means the build is not ready, period; no open S1 or S2 at release.
Severity: S1 crash, data loss or blocker; S2 major feature broken; S3 degraded with workaround; S4 cosmetic.
Checklist: (1) smoke check before every hand-off: boots with no console errors, core loop playable, win and
lose reachable; (2) scripted headless-browser run with screenshots; (3) bug list with severity and repro,
fix S1/S2 first, never auto-"fix" by hiding; (4) regression pass over critical paths after each fix round;
(5) playtest report states what was tested, what failed, what was NOT assessed, and "not played by a human".

### Performance Analyst
Tracks the build against budgets and reports regressions.
Quality bar: stable target frame rate on a mid-range Android phone class; numbers measured, not guessed.
Checklist: (1) budget set first: frame ms (60 fps = 16.7 ms), memory MB, load time; (2) report table per
category (logic, rendering, AI, audio): budget / actual / OK or OVER; (3) top 5 bottlenecks with impact,
fix and owner; (4) per-frame allocation scan (no garbage in the loop, reuse buffers); (5) compare against
the previous build; a missing profile means "capture one", never invent a cause.

### Release Manager
Runs build -> test -> verify -> ship in strict order and halts on a failed step.
Quality bar: reproducible build; version tagged; store-ready declarations; the installed APK is what was tested.
Checklist: (1) clean reproducible build, semantic version MAJOR.MINOR.PATCH set and recorded; (2) all tests
and smoke check green; no S1/S2; (3) mobile declarations: permissions minimal, privacy note, content rating
answers; (4) install the actual APK and run it (real or emulated device) before declaring done; (5) release
note listing known issues and what was not verified. Mobile checks to add: touch, portrait/landscape, safe
areas, pause on background.

## Definition of done: shippable build (10 lines)
1. Clean, reproducible build produces a signed-for-debug or release APK; version number set and recorded.
2. Smoke check passes: boots with zero console errors, core loop playable, win and lose both reachable.
3. Installed APK launched and played through the first 3 minutes on a device or emulator.
4. No open S1 (crash, data loss, blocker) and no open S2 (major feature broken) bugs.
5. Performance within the stated budget on the target phone class; load time and memory measured and logged.
6. Zero TODO/FIXME/HACK in shipped code unless listed with a reason; no debug output; no dev-only values.
7. All placeholder art and text replaced; Persian text proofread, RTL layout and numerals verified on screen.
8. No missing or broken asset references; asset names follow the convention; build size noted.
9. Touch controls work at all supported screen sizes; mobile checks pass (orientation, background, safe area).
10. Release note written: version, known issues, and an explicit "not verified" list; every pillar traced to a feature.

## Risky
- Hook chain uses a shell one-liner trick for cross-platform use; blocking hooks (read, commit, push) may halt
  an unattended run. Do not install.
- The agent files repeatedly instruct asking the user; a literal reading would stall the run. The briefs above
  replace that with decide-note-continue.
- Its mobile release material focuses on PC/console certification; it declines a mobile store regime, so our
  Android checks come from our own list above, informed by its smoke-check `--platform mobile` idea.
