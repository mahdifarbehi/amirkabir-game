# Balance (sim team)

Date: 2026-12-18, round 3 (after `docs/design-review-1.md`). What was run, all in the lab box (node 20), on the sim as
it stands in `www/src/sim/`, 19:05-19:21 UTC: `node tests/sim.test.mjs` (26 passed), `node tests/bots.mjs` (20 seeds x
3 difficulties, max 60 months) and the reviewer's scripts `tests/design/lines.mjs 4 normal,easy,hard`,
`battles.mjs 6`, `decisions.mjs 3 normal`, `pacing.mjs 7 normal|hard follow`. "Before" numbers are the reviewer's
(measured 18:44-18:52 on the round-2 sim) and the round-2 bot table.

## What changed in round 3
- Score: speed = (36 − months) × 1 (fixed 36 on every difficulty), prosperity × 1.0 (the biggest part), trust × 0.3,
  treasury up to 10. Ranks at 100 / 85 / 70 / 55.
- Terms need besiegers ≥ 1.25 × the defenders' men (1.1 on «دشوار»); a khan takes a gift only with a government army
  at his seat or next to it at least as strong as his horse (a wavering khan: 0.8 of it). `can()`, `cityInfo` and the
  khan panel state the exact shortfall.
- Money first: court costs 460 / 500 / 500, so the starting army (2,500 foot, 400 horse, 2 guns) runs about −43 a
  month on «متعادل» (−3 on «آرام»); doing nothing drains the treasury (see the e rows and round 3b for what that ends in now). The
  treasury step needs +200 a month: the budget reform alone gives +107, so it takes the reform and a bazaar.
- Battles: hold loses less (×0.7, was ×0.5) but no longer beats push (0.95); it beats only flank. Hold against hold
  is a stand-off (0.5% losses) and the attacker's morale drops 6. Flank beats push 1.4. Guns: infantry 0.5, each gun
  3 (pays with 4+ guns against a holding enemy or walls). From round 2 on the enemy reads morale: he pushes when ours is
  15 below his, holds when his is under 40, else keeps his habit; the scout reports each round and says why. The
  sardar may recommend flank. Rout losses grow with the winner's share of horse (6-16%, was a flat 10%).
- Sallies: one per siege at most, never a hopeless one (under half our strength); on «آرام» only Mashhad's garrison
  makes the reckoning. `forecast()` (`sally: { why, odds }` and a note «پادگان بیرون می‌زند») and the move `can()`
  info warn before the march. The advisor no longer marches into a sally it would lose (also the clock's "march on
  Mashhad" fix, which caused the reviewer's 13-sortie loop).
- Pace: starting army has 400 horse; Tehran's barracks starts at 2; the army step asks for 4,000 men, offers horse
  (to one in eight) and guns (to 4) and says why; every objective now carries the main step plus up to two
  affordable «در این میان» works.
- Decisions: two months apart at least; insiders at support ≤ 60; marching in snow costs 10% a month; Herat costs
  300 gold and trust −3 (no guns); Jafarqoli: accept = −300, trust −2, two towns; refuse = trust +2, half his horse
  scatters for good and he never takes a gift (Bojnurd by siege only).
- «دشوار»: start gold 700, enemy ×1.1 (was 1.2), sorties at 1.3× (was 1.15), 39 months (was 36).
- Depots: a town we take (any way but a khan's oath; not Mashhad) has its granary eaten bare (level 0). Before a
  march on a town out of supply the objective names it and asks for the granary that brings it within reach
  («... بیرون از خط آذوقه است؛ نخست انباری در ... بسازید»), so the warning comes a month or more before it bites.
  Every improved road adds 15 a month to the bazaar at each end we hold that has one (`roadInfo().trade`, `tradeFa`).

## Round 3b: the opening (19:23-19:33 UTC; supersedes round-3 numbers above where they differ)
- Start: gold 1,500 on «متعادل» (1,900 «آرام», 700 «دشوار» unchanged), grain 1,100, Tehran granary level 2 (stores
  carry the starting army through the first winter: about 270 left in the walk, no «نخست: غله» in months 1-3).
  The deficit at the start stays −43 a month.
- The budget reform saves 200 (150 on «دشوار»); the treasury step needs +250 counting bazaars under way, so it is the
  reform and a bazaar (+297). A level-2 bazaar builds in one month.
- The chain on «متعادل» and «آرام» is treasury → army (5,000 men, mixed) → winter stores → Shahrud → Khorasan;
  «دشوار» keeps round 3's order (stores before the army), goals (4,000 men, +200) and meanwhile list.
- «در این میان» keeps a smaller reserve (60 plus twice any deficit), so 2-4 affordable suggestions show in every one
  of months 1-6; granaries are no longer offered as filler on «متعادل»/«آرام» (they come from the army step's grain
  check, the grain step, wasted grain or a depot).
- Insiders cost 700 (was 400), a gold sink and a real gold-v-months choice.
- Walk, seed 7, «متعادل», actions taken per month 1-8: 4, 2, 1, 1, 1, 2, 1, 1 (gold at start of month 1,500, 507,
  373, 389, 385, 361, 357, 303); every month offers 4 affordable suggestions in months 1-6, 2 in months 7-8.
- Follower (f) wins «متعادل» in 18 months (asked: 20-26): a little short. Gold for f in month 18: 598 (round 3: 364);
  seed 7 has 809 in month 12. The careless bot d: 95% on «متعادل», 25 months, gold 557 in month 18.
- «دشوار» moved anyway through the shared changes (stores, build time, reserve): f 90%, g 100%, d 65%.

## QA fixes (19:34-19:45 UTC)
- `objective().suggest` is never empty: a main-step action the treasury cannot carry yet is listed with `action: null,
  wait: true` and the exact gap («...: ۷۶ تومان کم است؛ ماه بعد می‌شود»); a march already under way is listed the same way
  («... در راه شاهرود است؛ ۱ ماه دیگر می‌رسد»), never offered again; if nothing at all fits, one item «این ماه کاری
  نیست؛ ماه بعد را بزنید». Tappable items come first, so `suggest[0]` is tappable whenever anything is.
- `can()` for a spend that would leave next month's pay short returns `ok: true`, `payShort: n` and says so in `info`
  («پس از این خرج، مواجب ماه بعد n تومان کم می‌آید»); the objective and the advice never offer such a spend.
- Player text: no Latin letters anywhere (the «(history.md، S…)» notes are gone from the decisions' sources; a test walks
  two campaigns and checks every objective, advice, report, city note, decision and epilogue string); the month's minor
  line no longer repeats «این ماه»; «غله بس است» is not sent in a month with grain wasted or another storekeeper letter.
- Battles in an advice-led campaign (bt column, median): «متعادل» 2 (f, g and d), «آرام» 1. Seed 7 on «متعادل»: Salar's
  horse rides to break the siege of Sabzevar (field battle, month 11) and Mashhad's garrison comes out (month 16). The
  first Khorasan town's own sally is skipped when it would be hopeless (the advised army is about 5,000 against 1,500);
  then Salar's horse joins it if it stands next door. Three battles on «متعادل» is not reached.

## Last round (19:41 UTC)
- At Mashhad on «متعادل» and «دشوار», Salar rides out once with his horse in the second month of the siege (field
  battle; announced by the sardar a month ahead, and in the forecast). «آرام» keeps only the garrison's sally.
- Recruits stop (and the army step offers the granary, «انبار تا بهار نمی‌کشد») when the forecast's leanest month would
  hold less than one month of rations. Seed-7 walk: grain 484 on the first of Farvardin (was 0).
- Follower f: «آرام» 100%, 19 months, 1 battle; «متعادل» 100%, 21 (21-24), 3 battles; «دشوار» 100%, 36, 3 battles.
  Careless d: 100% / 100% (27 months) / 60%. The table below is from before this round.

## Bot table (20 seeds)
Columns: win% / median months to victory / range among wins / median lowest trust / median battles lost/won /
bt f/w = median playable battles fought/won / hun/pay = campaigns (of 20) with hunger / missed pay / prosp = median
prosperity at victory / maxIdle / actions a month / median gold in month 18 / how Mashhad fell.

```
bot diff    win%  med.mo range   lowTr lost/won bt f/w  hun/pay prosp maxIdle acts/mo gold@18 how Mashhad fell / losses
a   easy    100   20     20-20   66    0/1      1/1     20/0    38    0       3.0     645     terms 20
a   normal  100   22     21-22   62    0/2      2/2     20/0    37    0       2.5     66      terms 20
a   hard    0     -      ---     25    2/0      2/0     20/0    -     5       0.8     287      | lost: timeout 20
b   easy    100   16     16-17   70    0/1      2/1     0/0     22    2       2.3     1252    surrender 20
b   normal  0     -      ---     19    6/0      6/0     0/1     -     5       0.7     41       | lost: timeout 20
b   hard    0     -      ---     16    4/1      5/1     0/2     -     6       0.5     47       | lost: timeout 18, dismissed 2
c   easy    100   12     12-13   66    0/1      1/1     20/0    24    0       4.2     159     terms 20
c   normal  100   23     23-23   66    0/3      3/3     20/0    26    0       2.7     57      terms 20
c   hard    0     -      ---     24    3/3      8/3     20/0    -     2       1.6     83       | lost: timeout 16, dismissed 4
d   easy    100   23     18-29   68    0/1      1/1     5/0     49    1       2.0     577     terms 20
d   normal  100   25     22-32   63    0/2      2/2     6/0     49    1       1.8     605     terms 18, inside 2
d   hard    80    33     30-39   41    3/2      3/2     0/0     48    1       1.5     385     terms 13, inside 3 | lost: timeout 4
e   easy    0     -      ---     70    0/0      0/0     0/0     -     48      0.0     1849     | lost: timeout 20
e   normal  0     -      ---     43    0/0      0/0     0/0     -     36      0.0     769      | lost: timeout 20
e   hard    0     -      ---     0     0/0      0/0     0/20    -     33      0.0     279      | lost: dismissed 20
f   easy    100   18     18-18   68    0/1      1/1     0/0     46    1       1.5     817     terms 20
f   normal  100   18     18-19   66    0/2      2/2     0/0     44    1       1.3     598     terms 20
f   hard    90    38     36-39   51    0/1      2/1     0/0     43    2       1.5     530     terms 17, surrender 1 | lost: timeout 2
g   easy    100   18     18-18   68    0/1      1/1     0/0     46    1       1.5     817     terms 20
g   normal  100   18     18-18   66    0/2      2/2     0/0     44    1       1.3     598     terms 20
g   hard    100   38     36-39   51    0/1      2/1     0/0     43    2       1.5     530     terms 19, surrender 1
```
Players: a economy first then 6,500 men (scout reader); b rush, assaults at even odds (auto); c northern road and
khans (reader); d careless (70% of the first two suggestions, 60% of one-tap fixes, random decisions; auto);
e presses "next month" only; f only `objective().suggest[0]`, up to 4 a month (auto); g the same, reading the scout.

## The reviewer's scripts, before and after
`lines.mjs 4` («متعادل», median of 4 seeds: wins, months, score, rank, prosperity):

| line | before | after |
|---|---|---|
| north-min (start army, khans, nothing built) | 4/4, 10, 111, امیرکبیر, 18 | 2/4 (2 dismissed), 18, 41, میرزای تازه‌کار / وزیر کوشا, 12 |
| follow (advisor only) | 4/4, 18, 103, امیرکبیر, 40 | 4/4, 23, 95, امیر نظام, 48 |
| eager (all advice) | 4/4, 21, 96, امیرکبیر, 43 | 4/4, 26, 79, صدراعظم کاردان / امیر نظام, 38 |
| builder (12 months building, then eager) | 4/4, 26, 85, امیر نظام, 45 | 4/4, 35, 67, وزیر کوشا, 42 |

«آرام» after: north-min 9 months, 79 (صدراعظم کاردان); follow 101 (امیرکبیر, prosperity 50); eager 96 and builder 91
(امیر نظام); careless spammer 67 (وزیر کوشا). Before, every line on «آرام» got امیرکبیر (109-147). «دشوار» after:
follow 4/4 (37 months, 71), eager 3/4, builder 1/4, north-min and the careless spammer 0/4.

`battles.mjs 6` (120 battles in advisor-led and scripted campaigns; before: 108):
- Before: hold every round reached the oracle's outcome in 105 of 108; the scout-reader never beat auto (0 of 108);
  the scout was sure in 0 of 84 advisor-led battles.
- After: no fixed order reaches the oracle's outcome in more than about 43% (upper bounds from the tallies: push wins
  27 + draws 13 = 40/120, hold 12 + 41 = 53/120 (44%), against the oracle's 53 wins and 67 draws, most of those draws being
  hopeless fights where the best is to withdraw at once). The scout-reader beats auto in 27 and is worse in 0, and
  wins exactly the oracle's 53. The scout is sure in 12 of 12 battles of follow on «متعادل». In follow/«متعادل»:
  push wins 10 of 12 but loses 613 men a battle, hold 6 wins and 6 draws, the reader 12 wins at 443 (oracle 352).
- The «horse» bot's sortie loop (50 lost sorties in 6 seeds while testing) is gone: 6 battles.

`decisions.mjs 3 normal` after (median months, score): snow camp 24/86 v march 24/85 (was: march dominated by 1-3
months); Jafarqoli accept 23/100 but one timeout in 6 and trust 78, refuse 24/85 and trust 90 (was: accept dominated);
offer send 22/79 v skip 24/85; Herat accept 24/81 v refuse 24/85; shrine letters 23/79 v quiet 24/80; samkhan even.

`pacing.mjs 7 normal follow`: victory in 23 months (score 95, امیر نظام), months with no action 3 (longest run 1),
6 decisions; steps first shown: treasury 1, grain 5, army 6, Shahrud 11, Khorasan 13, isolate 19, Mashhad 21.
Before: 18 months, the army step was 4 one-tap months, and five decisions fell in months 14-18.

## Known weak spots (not fixed in round 3)
- A4 is done only for granaries (captured towns' other buildings are not damaged, except the bazaar after an assault,
  as before).
- «دشوار»: f wins 75% and g 85%, at 37 months of 39: a little above the 60-70% asked for, and long. Scripted lines
  that ignore the advice (a, b, c, north-min) still lose every seed there.
- c (northern road, never builds depots) no longer wins on «متعادل»: after A4 its army at Mashhad is out of supply.
  The advice would have told it; it does not read advice.
- Herat's help still scores a little below refusing (trust −3 against 1,000 men that rarely change the month).
- f on «دشوار» goes hungry in 3 of 20 campaigns (never on «آرام» or «متعادل», which the sim test checks).
- Scripted economy players (a, c) go hungry in every campaign; they recruit through winter on a fixed plan and do not
  read the warnings. b (rush) no longer wins on «متعادل»: its small army cannot meet the terms ratio.
- e (does nothing), measured on the final tree: «آرام» and «متعادل» end by the deadline («مهلت به سر رسید», month 48 /
  36; with 1,500 starting gold the treasury lasts: 769 left at month 18 on «متعادل»); «دشوار» ends in dismissal (missed pay
  in all 20 campaigns). QA's dismissal at month 36 was on a round-3 tree (start gold 750).
