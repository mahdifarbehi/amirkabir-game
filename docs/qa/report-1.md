# QA report 1: first outside playtest (touch, phone landscape)

Script: `tests/qa/play.mjs` (modes main / portrait / wide / defeat), run in the lab box only. Shots: `out/qa/` (main has no prefix; p- portrait, w- wide, d- defeat).
Times below are box clock (UTC), approximate. Runs: **R1** first main run, about 18:10–18:40 (broken by my own script, used only for the shots it took); **W/P** wide 1280x720 and portrait 390x844, about 18:45–19:05; **M2** main run 2, 19:15–19:31; **D** defeat runs 18:5x and 19:31–19:36.
The ui, map and sim teams changed the battle sheet, letters, court panel, opening and battle balance during these runs. **I did not re-run on the final tree** (a full campaign takes about 20 minutes under the box's load of 13–21). Some items below may already be fixed.

## How far the pure tap-through got
- **M2 (normal, seed 178239994, 800x360, touch, DSF 2): a full campaign to victory in month 25 by touch alone.** 275 taps, 0 console or page errors, 27 of 27 UI tests passed, **0 steps through `window.app`**. Then it went back to the menu and started a new game by touch (PASS).
- One step fell back inside the UI: in month 2 the map pick could not show «شاهرود» after 4 pinches, so the script picked it from the list in the same panel (still a tap).
- Driven through `window.app` (marked [APP] in `out/qa/defeat.log`): the setup of both defeat endings. The sim was played headless to the month before the end and loaded with `app.setGame`; the last month, the end screen and the buttons were then tapped.
- Ending reached: «مشهد گشوده شد», rank «وزیر کوشا», score ۶۹, 8 months later than history (`out/qa/97-m25-ending-victory.png`). «ادامه در صلح» works (`101`, `102`).

## Defects
| # | Sev | Team | Obs | What and how to reproduce | Shot |
|---|---|---|---|---|---|
| 1 | S2 | sim | M2 19:17–19:31 | The objective popover offers **no tappable step in 21 of 25 months**. Months 1–8 sit on «سامان دادن خزانه» with 0 suggestions in months 2–7. The player only presses «ماه بعد». Repro: new normal game, follow the coach, open «هدف کنونی» in months 2–8. | `out/qa/16-objective-popover.png` |
| 2 | S2 | sim+ui | R1, M2 19:17 | The coach and the objective disagree at the start. The objective says the army's grain is urgent (gold ۷۵۰, −۴۳ a month). The coach says build the bazaar (۵۵۰); the idle-town badge then leads to a granary (۲۰۰). Result: gold 0 in month 1, then the pay-crisis decision «مواجب ماه بعد» and «۱۰۷ نفر گریختند». The sim says the opening was rebalanced, so re-check. | `out/qa/10-game-start.png`, `out/qa/25-m1-decision.png` |
| 3 | S2 | sim | M2 | **One battle in the whole 25-month campaign** (a sortie at Mashhad, month 24, 2 rounds). Eight towns changed hands with no battle: two by allegiance letter, five by siege or surrender, and Jajarm was lost in month 16 with no fight shown. The brief's "playable military conflict" is nearly missing. Battles were rebalanced after this run, so re-check. | `out/qa/88-m24-battle-sortie-open.png`, `92-…-result.png` |
| 4 | S2 | sim | M2 | **Dead months.** Valid actions: 1 in months 5 and 6, 2–3 in months 3, 7, 14 and 22. Meaningful actions done: 0 in 7 months. Taps per month in months 5–7 and 10: 3–4 (open letters, close, «ماه بعد»). | `out/qa/main.json` months[] |
| 5 | S2 | sim | M2 m13–14 | The suggestion «اردوی سلطان‌مراد میرزا رو به شاهرود» changes nothing when tapped (the army is already marching there). It is offered two months in a row. | log lines 244–265 |
| 6 | S2 | map | W, M2 m2 | Pick mode («مقصد … را روی نقشه لمس کن») keeps the camera close on Tehran with no destination labels. «شاهرود» is still not shown after 4 pinch-outs. The first coached move can't be done on the map, only from the list. | `out/qa/44-map-after-gestures-shahrud.png`, `w-28-pick-destination-on-map.png` |
| 7 | S2 | ui | P | Portrait 390x844: the coach bubble covers the «تصمیم در انتظار» chip, so the decision can't be reopened by tap (TEST FAIL). The decision auto-resolved. | `out/qa/p-24-stuck-decision-chip.png` |
| 8 | S3 | sim | R1, P, M2 | A developer reference shows in the decision text: «(history.md، S3)». The audit flags the Latin text "history" and "S3)." | `out/qa/25-m1-decision.png` |
| 9 | S3 | sim | M2 m3 | Duplicated words: «کارهای این ماه: این ماه: بازار تهران …». | `out/qa/49-m2-letters.png` |
| 10 | S3 | ui | W, M2 | A floating delta number (+۴۰۳) drifts over the letters header. | `out/qa/49-m2-letters.png`, `w-36-m3-letters.png` |
| 11 | S3 | ui | R1 | The objective popover covers the «ماه بعد» button. A toast covers the decision's source line. | `out/qa-run1/16-*.png`, `out/qa-run1/74-m6-decision.png` |
| 12 | S3 | sim | R1 | Granary messages contradict each other: «غله بس است» one month, then «انبارها پر است، ۳۹۶ خروار هدر رفت» while the objective is still «انبار برای زمستان». | `out/qa-run1/` letters |
| 13 | S3 | ui | all | Small touch targets (under 44 px): «بیشتر بخوان» 56x17, «بساز»/«ارتقا» seals 65x32, «نمای نزدیک» 98x36, close X 34x40. | audits in `out/qa/*.json` |
| 14 | S3 | map | W | «نمای نزدیک» barely moves the camera. The road panel does not highlight its road. During month-end the camera often shows empty desert behind the banner. | `w-25`, `w-24`, `w-32` |
| 15 | S3 | sim/doc | D 18:5x | On normal, doing nothing ends in **dismissal at month 36**, not "timeout" as BALANCE.md says. Trust drifts −4 a month from about month 22. On easy, idle play reaches the timeout ending at month 48 (PASS). | `out/qa/d-05-m48-ending-timeout.png` |
| 16 | S4 | ui | W | At DSF 1 the "+" before Persian digits reads like an extra digit. Smallest font is 10 px (deltas, «هدف کنونی»). | `w-` shots |

No S1 found: nothing blocked a touch player from start to ending on 800x360.

## Owner's four complaints (evidence from M2)
1. **"I don't know what to do next": still true after month 2.** The chip is always there and the coach is good for 2 months. After that the popover offered no step in 21 of 25 months (#1). Its one concrete suggestion was a no-op (#5). Following the coach in month 1 led straight into a crisis (#2).
2. **Too many numbers: better but still dense.** The build rows say «+۳۸ تومان در ماه» in words, which is good. Numerals per screen (audit): objective popover 42, gov city panel 34, reforms 31–33, top bar 5 values plus 4 deltas. The battle sheet shows 6 numbers per side plus odds words. That is fine.
3. **Reports I don't understand: mostly fixed.** Letters are short, with sender, «بیشتر بخوان» and remedy buttons. «گامی برداشته شد» explains progress clearly. Still wrong: duplicated words (#9), contradictory granary letters (#12), and a dev reference (#8). The pay letter «۱۰۷ نفر گریختند» has no remedy.
4. **Too few things to do per turn: still true.** Average 11 taps a month. In 7 of 25 months nothing meaningful was done, and in 7 months there were 3 or fewer valid actions (#4). One battle in the whole war (#3).

## The 8 changes that would most improve the game in the next hour (ranked)
1. **sim+ui:** The objective always gives one tappable step. If the right move is to wait, say so («۲ ماه صبر کن تا … ؛ در این میان: …») and offer a side task (reform, build, khan gift).
2. **sim:** The opening coach must agree with the objective. The first build must not push the treasury under 2 months of pay.
3. **sim:** More real battles: a field battle when an army meets the rebels on the road, and an assault or sortie at every siege. Aim for 4–6 per campaign.
4. **map:** In pick mode, frame all reachable towns with their labels automatically (fit to bounds) and highlight valid targets.
5. **sim:** Fill the dead months with small choices: khan letters, petitions, reform steps, raids on roads.
6. **sim:** Never offer a suggestion that is already in effect (an army already marching there).
7. **ui:** Portrait: keep the coach bubble away from the chips and the «ماه بعد» bar. Make «بیشتر بخوان» and the seals at least 44 px tall.
8. **sim+ui:** Text clean-up: remove «(history.md، S3)», the duplicated «این ماه», the contradictory granary letters, and the floating delta over the letters header.

## What passed (tapped, M2 unless noted)
Menu sheets close on back; settings quality low/mid/high, speed, sound and music (no console errors); back closes the panel, popover, letters and cities panel; back with nothing open asks «بازگشت به منو؟» and back again keeps the game; save in month 6, reload, «ادامه» restores the same month, gold and armies; a letter with a place selects it; battle put aside on a chip, «ماه بعد» disabled with a reason, the chip reopens it; «ادامه در صلح»; «ذخیره و منو» then a new game at month 1; «بازی دوباره» after a defeat (D); both defeat end screens reached by tapping «ماه بعد» (D). Wide 1280x720: 3 months, 0 errors.

## What I did NOT test
- **Any run on the final tree** after the ui/map/sim changes of 19:00–19:40. #2, #3 and the letters and battle layout need a re-run.
- Hard difficulty by touch (only the dismissal setup through `window.app`). The easy campaign by touch. More than one seed.
- Portrait and wide beyond month 3. Phone sizes other than the three viewports. Real devices, real Android back key, Cordova/WebView.
- Performance: none. Headless Chromium uses software GL on a box with load 13–21; the month-end times in `main.json` (0.6–5.9 s) are **not** phone numbers. Months 5–9 show −1 ms because my hook missed the event, not because of the game.
- Sound output (only the toggles). Screen reader. Long-press and two-finger gestures beyond pinch and drag.
- The «زندان و تبعید» ending branch and other decision branches (the script always took the first option).
