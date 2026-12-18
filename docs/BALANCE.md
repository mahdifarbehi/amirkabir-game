# Balance (sim team)

Date: 2026-12-18. What was run: `tools/box.sh run 'node tests/bots.mjs 20'` in the lab box (node 20.19.2), on the
sim as it stands in `www/src/sim/` at the end of the sim team's first build. Five scripted players play whole
campaigns through the public API only (`tests/bots.mjs`), 20 seeds x 3 difficulties each, max 60 months.

Columns: win% / median months to victory / range of months among wins / median lowest trust / median battles
lost/won / median longest run of months in which the player found nothing worth doing (maxIdle) / mean successful
actions per month / median gold in month 18 / how Mashhad fell (count) and how the losses ended.

```
bot diff    win%  med.mo range   lowTr lost/won maxIdle acts/mo gold@18 how Mashhad fell / losses
a   easy    100   22     22-22   66    0/0      0       2.5     53      terms 20
a   normal  100   23     23-23   56    0/0      1       2.2     184     inside 20
a   hard    55    34     34-34   2     8/1      1       2.7     119     inside 11 | lost: dismissed 9
b   easy    100   17     17-17   70    0/1      1       3.0     1318    surrender 20
b   normal  100   30     29-32   31    6/1      1       2.7     81      surrender 20
b   hard    0     -      ---     0     10/0     1       2.0     103      | lost: dismissed 18, timeout 2
c   easy    100   13     13-13   66    0/0      0       4.0     60      terms 20
c   normal  100   16     16-16   63    0/0      0       3.1     29      terms 20
c   hard    100   16     16-16   30    5/0      0       3.0     1258    inside 20
d   easy    100   23     19-34   67    0/0      2       1.3     663     terms 17, inside 3
d   normal  100   23     20-32   55    1/0      1       1.5     1074    terms 16, inside 4
d   hard    65    28     21-32   32    3/0      2       1.1     755     terms 11, inside 2 | lost: timeout 3, dismissed 4
e   easy    0     -      ---     70    0/0      48      0.0     3805     | lost: timeout 20
e   normal  0     -      ---     42    0/0      36      0.0     2875     | lost: timeout 20
e   hard    0     -      ---     34    0/0      36      0.0     2675     | lost: timeout 20
```

The players:
- a: economy first (budget reform, bazaars, barracks, granaries), 6,500 men and 6 guns, main road, siege, terms.
- b: rush: marches on turn 1 with whatever it has, recruits on credit, assaults at "even" odds or better.
- c: northern road (Shahrud, Jajarm, Bojnurd, Quchan), buys khans whenever it can, granaries along the way.
- d: careless: each month takes each of the advisor objective's first two suggestions with 70% chance and each
  advice item that carries a one-tap fix with 60% chance, builds something random 25% of months, picks decision
  options at random. Its own seeded dice, so its rows vary by seed.
- e: presses "next month" only.

Reading it against the targets (on «متعادل», normal):
- a 23 and c 16 months: inside 16-28. d (careless, advisor-led) wins every seed, median 23, range 20-32: a bit
  faster than the 24-30 asked, with room to spare before month 36. e always loses (timeout); the monshi's
  clock warning first comes in month 10 (26 months left) and turns red in month 13.
- b (rush) wins every seed but late (median 30) and costly: 6 lost battles, trust down to 31, Mashhad only by
  starving it out. On «دشوار» it never wins. It is the risky line, but on normal it is not yet "wins sometimes".
- Lost battles are recoverable: a and d lose one battle on normal and still win; b loses six and still wins.
- maxIdle 0-2: there is something worth doing in almost every month (2-4 actions a month for the scripted
  players, which follow fixed plans; a human has more options).
- Only battles use luck, so the scripted players a, b, c give the same result on every seed; that is the
  "no random disasters" rule, not a bug.

Known balance weak spots:
- The northern road with khan gifts (c) is the strongest line on every difficulty (16 months on normal and hard,
  100% on hard where a wins 55%). It matches history (the war was won by tribal politics), but it dominates on
  «دشوار». Candidates: dearer gifts on hard, or Salar relieving Jajarm.
- Gold piles up for the careless player in the mid game (median 1,074 in month 18): the idle-gold hint fires,
  but there are not enough sinks after the economy is built. Candidates: more reform tiers or building level 4.
- On «آرام» (48 months) everyone except e wins long before the deadline; that is intended.
