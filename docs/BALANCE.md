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
  month on «متعادل» (−3 on «آرام»); doing nothing now drains the treasury (bot e: dismissed on normal and hard). The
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

## Bot table (20 seeds)
Columns: win% / median months to victory / range among wins / median lowest trust / median battles lost/won /
bt f/w = median playable battles fought/won / hun/pay = campaigns (of 20) with hunger / missed pay / prosp = median
prosperity at victory / maxIdle / actions a month / median gold in month 18 / how Mashhad fell.

```
bot diff    win%  med.mo range   lowTr lost/won bt f/w  hun/pay prosp maxIdle acts/mo gold@18 how Mashhad fell / losses
a   easy    100   25     25-26   64    0/0      1/0     20/0    29    1       2.1     49      inside 19, surrender 1
a   normal  100   32     32-32   43    1/0      0/0     20/0    29    6       1.3     141     inside 20
a   hard    0     -      ---     24    0/0      0/0     20/0    -     9       0.3     95       | lost: timeout 20
b   easy    100   17     17-18   69    1/1      2/1     0/0     21    1       2.4     1243    surrender 20
b   normal  0     -      ---     27    4/0      4/0     0/0     -     4       0.5     34       | lost: timeout 20
b   hard    0     -      ---     16    4/1      5/1     0/2     -     6       0.5     47       | lost: timeout 18, dismissed 2
c   easy    100   25     24-25   66    0/1      1/1     20/0    23    1       1.9     16      terms 20
c   normal  0     -      ---     52    1/2      3/2     20/0    -     2       1.7     162      | lost: timeout 20
c   hard    0     -      ---     22    2/3      5/3     20/0    -     3       1.2     95       | lost: timeout 20
d   easy    100   24     22-28   68    0/1      1/1     1/0     46    1       1.6     591     terms 19, surrender 1
d   normal  90    28     25-32   60    0/2      2/2     1/0     46    1       1.4     335     terms 18 | lost: timeout 2
d   hard    60    33     27-38   40    3/2      3/2     0/0     45    1       1.3     457     terms 9, inside 2, surrender 1 | lost: timeout 8
e   easy    0     -      ---     64    0/0      0/0     20/0    -     48      0.0     961      | lost: timeout 20
e   normal  0     -      ---     0     0/0      0/0     20/20   -     35      0.0     31       | lost: dismissed 20
e   hard    0     -      ---     0     0/0      0/0     20/20   -     32      0.0     291      | lost: dismissed 20
f   easy    100   25     24-25   68    0/1      1/1     0/0     50    1       1.4     628     surrender 15, terms 5
f   normal  100   23     23-24   61    0/2      2/2     0/0     48    1       1.0     246     terms 20
f   hard    75    37     34-39   50    0/1      2/1     3/0     42    2       1.5     115     surrender 2, terms 13 | lost: timeout 5
g   easy    100   25     24-25   68    0/1      1/1     0/0     50    1       1.4     628     surrender 14, terms 6
g   normal  100   23     23-23   61    0/2      2/2     0/0     48    1       1.0     246     terms 20
g   hard    85    37     34-39   54    0/2      2/2     0/0     42    2       1.5     115     terms 17 | lost: timeout 3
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
- e (does nothing) is now dismissed on «متعادل» and «دشوار» (the treasury runs dry and pay is missed) rather than
  timing out. Intended.
