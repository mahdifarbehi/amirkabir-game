# Balance (sim team)

Date: 2026-12-18, round 2 (playable battles, guidance fix, faster marches, prosperity). What was run:
`tools/box.sh run 'node tests/bots.mjs 20'` in the lab box (node 20.19.2), on the sim as it stands in
`www/src/sim/`. Seven scripted players play whole campaigns through the public API only (`tests/bots.mjs`), 20
seeds x 3 difficulties each, max 60 months. Every pending battle is fought before the month ends: some bots
always press «به سردار بسپار» (auto); the others read the scout, taking the order whose outlook is best and
otherwise the sardar's pick.

Columns: win% / median months to victory / range of months among wins / median lowest trust / median battles
lost/won (counting every fight, including the silent ones) / bt f/w = median playable battles fought/won /
hun/pay = number of campaigns (of 20) with at least one month of hunger / of missed pay / prosp = median
prosperity (0-100) at victory / maxIdle = median longest run of months with nothing worth doing / mean successful
actions per month / median gold in month 18 / how Mashhad fell (count) and how the losses ended.

```
bot diff    win%  med.mo range   lowTr lost/won bt f/w  hun/pay prosp maxIdle acts/mo gold@18 how Mashhad fell / losses
a   easy    100   20     20-20   66    0/1      1/1     20/0    32    0       2.5     197     inside 20
a   normal  100   23     21-23   59    0/3      3/3     20/0    31    0       2.2     16      inside 20
a   hard    35    32     31-33   15    4/2      8/2     20/0    30    1       2.2     107     inside 7 | lost: timeout 6, dismissed 7
b   easy    100   15     15-17   70    0/2      2/2     1/0     22    0       3.7     1089    inside 8, surrender 12
b   normal  100   21     18-26   62    0/4      8/4     18/0    20    0       3.2     108     terms 8, surrender 10, assault 1, inside 1
b   hard    0     -      ---     11    8/2      16/2    8/0     -     1       2.5     19       | lost: timeout 20
c   easy    100   12     12-12   66    0/1      1/1     20/0    22    0       4.1     28      terms 20
c   normal  100   22     22-22   57    2/3      5/3     20/0    23    1       2.7     494     terms 20
c   hard    100   33     32-36   43    2/7      9/7     20/0    23    1       2.8     38      inside 16, terms 4
d   easy    100   24     19-31   70    0/1      1/1     0/0     35    2       1.4     447     terms 19, inside 1
d   normal  100   23     20-28   62    0/3      3/3     0/0     46    1       1.7     593     terms 18, inside 1, assault 1
d   hard    80    30     23-34   37    3/3      5/3     0/0     39    1       1.6     588     inside 3, terms 13 | lost: timeout 4
e   easy    0     -      ---     70    0/0      0/0     0/0     -     48      0.0     3805     | lost: timeout 20
e   normal  0     -      ---     42    0/0      0/0     0/0     -     36      0.0     2875     | lost: timeout 20
e   hard    0     -      ---     34    0/0      0/0     0/0     -     36      0.0     2675     | lost: timeout 20
f   easy    100   21     21-21   68    0/1      1/1     0/0     42    1       1.2     355     terms 20
f   normal  100   18     18-19   65    0/3      3/3     0/0     40    1       1.2     540     terms 20
f   hard    100   30     30-31   60    0/4      4/4     0/0     43    1       1.5     856     terms 20
g   easy    100   21     21-21   68    0/1      1/1     0/0     42    1       1.2     355     terms 20
g   normal  100   18     18-19   65    0/3      3/3     0/0     40    1       1.2     540     terms 20
g   hard    100   30     30-31   60    0/4      4/4     0/0     43    1       1.5     856     terms 20
```

The players:
- a: economy first (budget reform, bazaars, barracks, granaries), 6,500 men and 6 guns, main road, siege, terms.
  Reads the scout in battle.
- b: rush: marches early with whatever it has, recruits on credit, assaults at "even" odds or better. Auto in battle.
- c: northern road (Shahrud, Jajarm, Bojnurd, Quchan), buys khans whenever it can. Reads the scout.
- d: careless: each month takes each of the objective's first two suggestions with 70% chance and each advice
  item that carries a one-tap fix with 60% chance, builds something random 25% of months, picks decision options
  at random. Its own seeded dice, so its rows vary by seed. Auto in battle.
- e: presses "next month" only.
- f: does only `objective().suggest[0]` (up to four times a month), nothing else; battles on auto.
- g: the same as f, but reads the scout in battle. f and g give the same rows: f's army is all infantry, so its
  scout never sees for sure, and with nothing better on offer the reader takes the sardar's pick.

Reading it against the targets (on «متعادل», normal):
- Guidance: the player who only follows the objective's first suggestion (f) wins every seed on every difficulty
  (18 months on normal, 21 on easy, 30 on hard), never goes hungry and never misses pay. The sim tests check the same
  for 6 seeds each on easy and normal. The careless player d never starves either.
- d (careless) wins every seed on normal, median 23, range 20-28: inside the 20-28 asked for after the faster
  marches. Its gold in month 18 fell from 1,074 to 593 (level-3 buildings now yield more than their share,
  `LEVEL_YIELD` 1 / 2.2 / 3.6, and the objective offers «در این میان» works while it waits).
- Battles: every complete campaign has at least one playable battle on «آرام» (Mashhad's garrison comes out when
  its siege begins) and at least two on «متعادل» (the first besieged town sallies, Salar rides to break a siege,
  Mashhad's reckoning); the bots fight 1-2 on easy, 3-8 on normal, 4-16 on hard. In the sim test, a player who
  reads the scout's outlooks loses 22% fewer men than one who always picks auto, over 40 assaults (7,040 vs 8,987),
  and wins as often.
- b (rush) still wins on normal (median 21), but the forecast now says «ضعف» for storming walls without guns, so
  it waits for its guns and wins mostly by siege; it fights the most battles (8). On «دشوار» it never wins.
- The northern road on «دشوار» now costs: khans' price rises 2.5% a month there (1% on normal, none on easy) and a
  bought khan lends a quarter of his riders (half on easy and normal). c still wins every seed on hard, but at 33
  months instead of 16.
- e always loses (timeout); the deadline warning still comes long before the end.
- Prosperity at victory: 35-46 for the advisor-led players (d, f), 20-32 for the scripted ones.

Known weak spots:
- The scripted players a, b and c go hungry in almost every campaign: they recruit through the winter on a fixed
  plan while the anbardar warns «کمبود غله» four months ahead. They do not read the advice; f and d, which do,
  never starve. Left as it is: it shows that warnings come in time, not that the rule is too harsh.
- On «دشوار» the economy-first player (a) dropped from 55% to 35%: its infantry-only army meets Salar's horse in
  the open (relief and sorties), where cavalry counts more than in the old auto-resolve. The objective now warns
  when a town's garrison is too strong to besiege and offers reinforcements first.
- f and g win in the same month on every seed: the guidance path is deterministic apart from battle luck. That is
  the "no random disasters" rule, not a bug.
- On «آرام» (48 months) everyone except e wins long before the deadline; that is intended.
