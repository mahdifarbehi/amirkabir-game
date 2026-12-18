# Design review 1: rules of «امیرکبیر: شورش خراسان»

Independent design review, 2026-12-18. **All numbers are measured** in the lab box (node 20), 18:44-18:52 UTC, on
`www/src/sim/` as it stood (no sim file changed after 18:42 UTC); re-run before quoting. Opinions say **(opinion)**.
Scripts in `tests/design/` (public API only): `lines.mjs` (strategic lines), `battles.mjs` (each battle replayed with
every order and an exhaustive oracle), `decisions.mjs` (both options played to the end), `pacing.mjs` (month by
month), `northmin.mjs` (trace of the cheapest line), `outlook.mjs` (what the battle screen shows). Policies: `follow` = only the advisor's first suggestion (up to 4 a
month), `eager` = every suggestion and every one-tap fix, `careless` = bot d of `tests/bots.mjs`.

## Findings, ranked by harm to the player's enjoyment

### 1. The best line ignores everything the game is about (fact)
`lines.mjs 4`, «متعادل»: the **starting army alone** (2,500 infantry, 2 guns), **no building, no recruiting, no
road, no reform**, marching Tehran > Jajarm > Mashhad and buying the three khans, wins in **10 months on every seed**
with score 111 and the **top rank «امیرکبیر»** (prosperity 18/100). Trace (`northmin.mjs 1`): month 4 the Jajarm
garrison (500) sallies and loses, Bojnurd is bought; month 5 Quchan; month 7 the Mashhad sortie is a draw, Torbat
bought; khans alone cut Mashhad's support 80 > 63, the shrine decision −12, siege 5/month; terms in month 10 with
2,827 men v a garrison that started at 3,000. Gold: +125/month doing nothing, +545 after the khans. On «آرام»: 9
months. **The player can ignore both the economy and the army.**

| line («متعادل», 4 seeds) | months | score | rank | prosperity |
|---|---|---|---|---|
| north-min (start army, khans, nothing built) | 10 | 111 | امیرکبیر 4/4 | 18 |
| follow (advisor only) | 18 | 103 | امیرکبیر 4/4 | 40 |
| eager (all advice) | 21 | 96 | امیرکبیر 4/4 | 43 |
| builder (builds everything 12 months, then eager) | 26 | 85 | امیر نظام 4/4 | 45 |
| main road 4k, depots, terms | 21 | 79 | امیر نظام 4/4 | 28 |

Score parts (`endings.js scoreOf`): speed = 2.5 a month saved (north-min 65 points) vs prosperity × 0.6 (max
realistic ~27). **The owner's own play style (build first, watch it grow) gets a lower rank than skipping it.**
The rank text of «امیر نظام», "سپاهی ساختید و کشوری که کار کرد", goes to the builder, while «امیرکبیر», "چنان که
تاریخ او را به یاد دارد", goes to the player who built nothing. DESIGN.md says prosperity weighs × 0.8; the code uses
0.6. On «آرام» every line, including a careless recruit-spammer with hunger, gets «امیرکبیر» (score 109-147).

### 2. Battles have one answer: «سنگر گرفتن» (hold) (fact)
`battles.mjs 6`, 108 battles in advisor-led campaigns (follow normal/hard/easy, eager, follow+cavalry attempt):
- Playing **hold every round** reaches the oracle's outcome (it tries every order sequence) in 105 of 108 battles,
  with the oracle's mean losses to within 2 men; auto also reaches it in 105 but loses 10-75 more men on average
  (the sardar sometimes picks push). The other 3 are Mashhad sorties that hold draws and a guns opener wins.
  **The scout-reader never beat auto: 0 battles of 108.**
- The scout was **never certain** in 84 of 84 battles of the follow, eager and follow-plus-cavalry campaigns (9 of 24
  on «دشوار»): the advisor never suggests cavalry and the start army has none, so `flank` is never available and the
  scout always says "به گمان سردار".
- The battle screen (`outlook.mjs`) shows the same picture in every battle: hold "good", guns "poor", flank n/a,
  auto "good". With 2 guns the guns order is a trap (on «متعادل» it loses 7 and draws 4 of 18 that hold wins; 3.4× our losses).
- Push, which DESIGN §8 calls "the default", loses 4 of 18 battles on «متعادل» that hold wins (e.g. Sabzevar,
  4,270 v 3,000: push −1,489 and defeat, hold −331 and victory). It is labelled "poor" there, so this is fair, but
  the only real choice is "press hold or press auto". Rounds 2 and 3 repeat round 1. **(opinion)** Three rounds are
  a formality.
- Advisor-led battles are lopsided (men ratio ≥ 1.2 in 72 of 84) and none was lost on any difficulty.

### 3. Too few things to do in a month, then a pile-up at the end (fact)
`pacing.mjs 7 normal follow`: the advisor-led player makes **1 action a month** (1.2/month in `bots.mjs f`, while
9-28 builds are affordable). Chain as met: treasury month 1 (budget reform + a bazaar: done at once) > **army,
months 2-5: one tap a month, "500 infantry in Tehran", nothing else suggested** (Tehran barracks level 1 = one
batch) > Shahrud 6-7 > Khorasan 8-14 (siege of Sabzevar; months 9 and 13 have nothing suggested) > isolate 15 >
Mashhad 16-18. **Five decisions land in five consecutive months (14-18)** together with the Mashhad battle.
Sieges fill only 6 of 18 months, so the middle does not drag; the last third lasts 3 months and is never in doubt
(support 56 > 48 > fall). **(opinion)** About 18-21 months × ~1 minute ≈ 15-25 minutes a campaign.

### 4. Decisions barely matter; several are one-sided (fact)
`decisions.mjs 3 normal` + `2 easy`: both options of every decision played to the end. No option changed the
result (all wins); the spread is 0-3 months and ≤10 score points.
- «برف در گردنه‌ها»: **march dominates**: camp costs 3 months (follow 21 v 18) and 1 (eager); the 4% winter loss
  of marching armies is not felt.
- «پیک یارمحمد خان هرات»: **refuse ≥ accept** (accept: +1 month, −2 score): the 2 guns it takes slow the siege
  more than 1,000 men help.
- «پیک از درون مشهد»: **pay (400) never gains a month** (21 v 21): it fires at support ≤45, terms come at ≤40
  in the same month anyway. Wait scores 5 more (met only by the eager player).
- «نامه جعفرقلی‌خان»: accept saves 0-4 months, refuse gives +1 trust: accept dominates for anyone who wants to win.
- samkhan, offer, shrine: near-equal (±1 month); real but tiny. «مواجب ماه بعد» (arrears) never triggered for the
  follow or eager player: the treasury never goes negative for an obedient player.

### 5. Units, buildings, roads: what is never or always worth it (fact, from constants and runs)
- **Cavalry is pointless as built**: power per toman inf 2.27 v cav 1.63, counts 0.4 in assaults; its only uses
  (scout certainty, flank) are worth nothing while hold dominates (cav+flank on «دشوار»: −511 v −303 men for hold).
- **Guns**: useless in the field (the guns order loses); their only value is the siege support drop (+2/+4 a month).
  **Assault** never shortened a campaign: main road 6k with assault at "good" odds took 22 months, the 4k
  terms-only line 21.
- **Budget reform** is always first (300 for +150/month, 2-month payback). **One granary** ends the grain step;
  grain binds only in the first winter (follow: 294 left at its end), then stores sit at the cap from month 10 and the
  advisor reports wasted grain. **Caravanserais** were never needed by any winning line; they are prosperity points.
- Gold piles up mid-game (BALANCE.md: careless median 1,074 at month 18; `e` 2,875 doing nothing).

### 6. Failure and recovery (fact, then opinion)
- On «متعادل» only reckless lines lose: recruit-everything-and-assault 0/4 (dismissed), start-army-on-main-road 0/4.
  Every advisor-led or patient line won 4/4. Warnings exist (trust, clock, sortie risk).
- **A hole without a clear exit**: after Salar's 2,000 horse beat a weak besieger at Sabzevar they stay inside, and
  every return of a small army is sallied: rush, seeds 1-6, **13 lost sorties in a row** (months 7-26), each about
  −450 men and −4 trust, morale 54 > 31. The oracle's answer every time is "withdraw at once"; nothing tells the
  player the town is now out of reach for his army size before he marches.
- «دشوار» is a cliff, not a slope: follow wins 4/4 but eager, every northern line and the builder lose 4/4.
- «آرام»: cannot be lost except by the clock, but it still has one forced battle at even odds (Mashhad sortie,
  4,320 v 4,000: push draws 4 of 6, guns loses 6 of 6 at −1,350 to −1,750 men), and economy-first bots starve in 10/10 campaigns
  (`bots.mjs`: a and c, hun 10). **(opinion)** Mostly calm; the one even battle is the only stress.

### 7. Numbers that will read as arbitrary (opinion, from the texts)
Morale (60-70 at every start) never informs a choice; the guns order is always shown and always "poor"; "speed"
dominates the score without saying so; the terms price (`support×8 + tier×80`) falls as you wait.

## The 10 smallest changes that would most improve the game (ranked)
Untested unless stated: I may not edit `www/`. Verify each with the named script.

1. **Score rewards building, not only speed** (`endings.js scoreOf`, `RANKS`): `speed = max(0, 36 - months) * 1.0`
   (fixed 36 so «آرام» is not inflated; was `(maxTurns - months) * 2.5`), `prosperity = pr.score * 1.0` (was 0.6),
   RANKS min 100 / 85 / 70 / 55. Recomputed from the measured medians: builder 88, follow 91, north-min 79 on
   «متعادل»; builder 101 (top) v north-min 81 on «آرام». Effect: top rank needs prosperity ~50+ and a timely win.
   Risk: none to balance; update the rank texts and DESIGN.md (0.8 v 0.6).
2. **Terms need an army that could take the town** (`actions.js` case `siege` mode `terms`, and `cityInfo`
   `siege.terms`): refuse unless besieging men ≥ 1.25 × defenders' men (reason in Persian: "شهر به سپاهی کوچک‌تر
   از پادگانش تسلیم نمی‌شود"). Effect: north-min must recruit ~1,000 more before Mashhad (≈ month 14, not 10), and
   the army and economy steps matter. Risk: on «دشوار» follow has 5,700 v 5,400 at Mashhad: use 1.1 there via DIFF.
   Verify: `lines.mjs 4` (north-min should fall to ≥14 months and lose the top rank).
3. **Break hold's dominance** (`battle.js`): hold's loss factor `0.5` > `0.7` in `exchange`, and `MATCH.hold.push`
   1.2 > 1.0. Hold stays the answer to flank, push v push becomes even, so the scout's guess matters. Verify with
   `battles.mjs 6`: target "no fixed order matches the oracle in more than ~60% of battles" (now hold: 100%).
4. **Give the player cavalry from the start** (`state.js START_ARMIES` gov: `cav: 0` > `cav: 400`). One number:
   the scout is sure from the first battle, flank is available, all three arms exist. Risk: slightly faster early
   game; upkeep +28/month. Pair with 3, otherwise cavalry still has no use.
5. **Two recruits a month from the start** (`state.js START_B.tehran` barracks 1 > 2). The army step drops from four
   one-tap months to two months with two choices (infantry or cavalry). Risk: faster army; check
   `pacing.mjs 7 normal follow` that the army step ends by month 3-4.
6. **Advisor always offers building beside the main step** (`advisor.js chainObjective`: `if (out.suggest.length < 2)`
   > always append `meanwhile(s, id, 2)` when gold allows). More actions per month (owner complaint #4), and it
   feeds prosperity, which change 1 now rewards. Risk: suggestion list gets longer; keep max 3-4.
7. **Make the insiders' offer worth paying** (`events.js DECISIONS.insiders.trigger`: `support <= 45` > `<= 60`).
   Paying 400 then saves 3-4 months of siege; waiting saves gold. A real gold-v-time choice. Verify `decisions.mjs`.
8. **Make the snow choice two-sided** (`turn.js attrition`: coldMarch loss 0.04 > 0.10 a winter month). A 4,500 army
   marching two winter months then loses ~860 men v camping 1-3 months. Verify `decisions.mjs` (camp should win
   on score for some seeds).
9. **Herat: men for trust, not guns** (`events.js DECISIONS.herat` accept: drop the gun transfer, cost 300 gold and
   trust −4). Today it silently slows the siege. Expected: accept = 1 month faster for −4 trust.
10. **Warn before the sortie trap** (`info.js forecast` for a move to an enemy town, and the move `can()` info):
    when `sumPower(defenders) > ours × DIFF.sortie`, odds "ضعف" and a note "پادگان بیرون می‌زند؛ سپاه بزرگ‌تر لازم
    است". Today the player learns it by losing 450 men; the rush runs lost 13 sorties in a row. Also, on «آرام»,
    let only the garrison (not Salar's field horse) make the Mashhad sortie (`turn.js arrive`, filter
    `def` to `garrison`), so the calm mode's one battle is not an even fight.

Later: hide the guns order when guns < 4 (`battle.js okFor`); a gold sink after the khans join; the «دشوار» cliff;
spread the five late decisions (e.g. herat from `turn >= 8` with Sabzevar held).
