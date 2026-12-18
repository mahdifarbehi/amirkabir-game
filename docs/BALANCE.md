# Balance (sim team)

Date: 2026-12-18, round 3 (after `docs/design-review-1.md`). What was run, all in the lab box (node 20), on the sim as
it stands in `www/src/sim/`, 19:05-19:16 UTC: `node tests/sim.test.mjs` (26 passed), `node tests/bots.mjs` (20 seeds x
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

## Bot table (20 seeds)
Columns: win% / median months to victory / range among wins / median lowest trust / median battles lost/won /
bt f/w = median playable battles fought/won / hun/pay = campaigns (of 20) with hunger / missed pay / prosp = median
prosperity at victory / maxIdle / actions a month / median gold in month 18 / how Mashhad fell.

```
bot diff    win%  med.mo range   lowTr lost/won bt f/w  hun/pay prosp maxIdle acts/mo gold@18 how Mashhad fell / losses
a   easy    100   25     25-25   64    0/1      1/1     20/0    29    1       2.0     29      surrender 20
a   normal  100   29     29-29   46    1/1      1/1     20/0    28    6       1.2     141     terms 20
a   hard    0     -      ---     24    0/0      0/0     20/0    -     9       0.3     95       | lost: timeout 20
b   easy    100   16     16-17   69    0/1      2/1     0/0     22    1       2.2     1110    surrender 20
b   normal  0     -      ---     27    4/0      4/0     0/0     -     4       0.5     34       | lost: timeout 20
b   hard    0     -      ---     16    4/1      5/1     0/2     -     6       0.5     47       | lost: timeout 18, dismissed 2
c   easy    100   23     23-23   66    0/1      1/1     20/0    23    1       2.1     96      terms 20
c   normal  100   30     30-33   61    0/2      3/2     20/0    22    2       1.3     162     inside 13, terms 7
c   hard    0     -      ---     21    2/2      5/2     20/0    -     3       1.2     95       | lost: timeout 20
d   easy    100   24     21-29   68    0/1      1/1     1/0     46    1       1.6     606     terms 15, surrender 3, inside 2
d   normal  90    27     23-34   60    0/2      2/2     1/0     45    1       1.4     504     terms 18 | lost: timeout 2
d   hard    75    30     26-38   39    3/2      3/2     0/0     42    2       1.3     422     terms 11, inside 3, surrender 1 | lost: timeout 5
e   easy    0     -      ---     64    0/0      0/0     20/0    -     48      0.0     961      | lost: timeout 20
e   normal  0     -      ---     0     0/0      0/0     20/20   -     35      0.0     31       | lost: dismissed 20
e   hard    0     -      ---     0     0/0      0/0     20/20   -     32      0.0     291      | lost: dismissed 20
f   easy    100   21     21-21   68    0/1      1/1     0/0     45    1       1.2     550     terms 20
f   normal  100   22     22-23   61    0/2      2/2     0/0     42    1       1.1     364     terms 20
f   hard    85    38     36-38   48    0/1      2/1     0/0     36    2       1.4     275     terms 10, surrender 7 | lost: timeout 3
g   easy    100   21     21-21   68    0/1      1/1     0/0     45    1       1.2     550     terms 20
g   normal  100   22     22-22   61    0/2      2/2     0/0     42    1       1.1     364     terms 20
g   hard    100   38     37-38   48    0/1      2/1     0/0     36    2       1.3     275     surrender 8, terms 12
```
Players: a economy first then 6,500 men (scout reader); b rush, assaults at even odds (auto); c northern road and
khans (reader); d careless (70% of the first two suggestions, 60% of one-tap fixes, random decisions; auto);
e presses "next month" only; f only `objective().suggest[0]`, up to 4 a month (auto); g the same, reading the scout.

## The reviewer's scripts, before and after
`lines.mjs 4` («متعادل», median of 4 seeds: wins, months, score, rank, prosperity):

| line | before | after |
|---|---|---|
| north-min (start army, khans, nothing built) | 4/4, 10, 111, امیرکبیر, 18 | 2/4 (2 dismissed), 18, 41, میرزای تازه‌کار / وزیر کوشا, 12 |
| follow (advisor only) | 4/4, 18, 103, امیرکبیر, 40 | 4/4, 22, 89, امیر نظام, 42 |
| eager (all advice) | 4/4, 21, 96, امیرکبیر, 43 | 4/4, 24, 80, صدراعظم کاردان, 37 |
| builder (12 months building, then eager) | 4/4, 26, 85, امیر نظام, 45 | 3/4, 34, 58, وزیر کوشا, 32 |

«آرام» after: north-min 9 months, 79 (صدراعظم کاردان); follow 96 (امیر نظام); eager 103 (امیرکبیر, prosperity 52);
builder 86; careless spammer 68. Before, every line on «آرام» got امیرکبیر (109-147). «دشوار» after: follow 2/4 (36
months), eager 1/4, every scripted line 0/4.

`battles.mjs 6` (122 battles in advisor-led and scripted campaigns; before: 108):
- Before: hold every round reached the oracle's outcome in 105 of 108; the scout-reader never beat auto (0 of 108);
  the scout was sure in 0 of 84 advisor-led battles.
- After: no fixed order reaches the oracle's outcome in more than about 43% (upper bounds from the tallies: push wins
  26 + draws 13 = 39/122, hold 12 + 41 = 53/122, against the oracle's 53 wins and 69 draws, most of those draws being
  hopeless fights where the best is to withdraw at once). The scout-reader beats auto in 27 and is worse in 0, and
  wins exactly the oracle's 53. The scout is sure in 12 of 12 battles of follow on «متعادل». In follow/«متعادل»:
  push wins 10 of 12 but loses 613 men a battle, hold 6 wins and 6 draws, the reader 12 wins at 443 (oracle 352).
- The «horse» bot's sortie loop (50 lost sorties in 6 seeds while testing) is gone: 6 battles.

`decisions.mjs 3 normal` after: offer send 21 months v skip 23 (score 84 v 80); Herat accept 76 v refuse 80, same
months (still slightly one-sided, see below); shrine letters 84 v quiet 75; insiders pay 82 v wait 75 (met once).

`pacing.mjs 7 normal follow`: victory in 22 months, months with no action 3 (longest run 1), 5 decisions; steps
first shown: treasury 1, grain 5, army 6, Shahrud 11, Khorasan 13, isolate 19, Mashhad 20.

## Known weak spots (not fixed in round 3)
- A4 (captured towns with granary 0 and damaged buildings, the advisor's forward-depot warning, caravanserai trade
  income) was not done for lack of time.
- «دشوار»: f wins 85% and g 100%, at 38 months of 39: above the 60-70% asked for, and long. The reviewer's own
  follow line wins 2/4 there and every scripted line 0/4, so it is still close to a cliff for anyone off the advice.
- Herat's help still scores a little below refusing (trust −3 against 1,000 men that rarely change the month).
- Scripted economy players (a, c) go hungry in every campaign; they recruit through winter on a fixed plan and do not
  read the warnings. b (rush) no longer wins on «متعادل»: its small army cannot meet the terms ratio.
- e (does nothing) is now dismissed on «متعادل» and «دشوار» (the treasury runs dry and pay is missed) rather than
  timing out. Intended.
