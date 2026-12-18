# امیرکبیر: شورش خراسان — design and code contract

Written by the lead (creative director). This is the single source of truth for every agent. If you must
depart from it, do it, and add one line under "Departures" at the bottom saying what and why.

## 1. The game in one paragraph

You are Amir Kabir, new chief minister of a bankrupt Iran, Aban 1227 (Nov 1848). Khorasan is in revolt under
Salar, who holds Mashhad. One turn is one month. You have 36 months before the court brings you down. You
build a working government out of four buildings and roads, raise and feed an army, march it east along real
geography, win over or break the tribal khans, and take Mashhad back, by storm, by siege or from the inside.
Advisors tell you what is wrong and why; you decide. Calm, readable, Persian, phone-first (landscape).

Pillars: (1) one problem leads to the next (money -> army -> grain -> roads -> siege); (2) few rules that
interact; (3) nothing hidden: every cost and forecast is shown before you commit; (4) the map is alive and
shows what you built; (5) mistakes cost time, not the game.

## 2. Rules (the sim team may tune numbers, not concepts)

**Top bar (the only always-visible numbers):** date, خزانه gold (+net/month), غله grain (+net/month),
سپاه soldiers, اعتماد شاه trust 0-100.

**Cities** (13, see `www/src/sim/data.js`): owner gov / rebel / khan. Each has four buildings, level 0-3
(tier-1 towns stop at 2): بازار income, کشتزار grain, انبار storage + supply depot, سربازخانه recruiting.
One construction per city at a time; it takes 1-2 turns; cost shown; visible on the map when done.

**Money per month:** tax by tier + bazaar levels x trade, minus troop pay. If gold would go below 0: pay is
missed, some men desert, trust falls. No debt.

**Grain per month:** farm levels x fertility x season (spring 1, summer 2, autumn 1, winter 0), minus what
troops eat. Stock is capped by total granary capacity. Short of grain: desertion and trust loss.

**Supply:** an army is supplied if a road path of total cost <= 4 leads from it to a gov city with a granary
(level >= 1), not passing through an enemy-held city. Plain road cost is in data (2 or 3); an improved road
costs 1. Unsupplied armies lose 8% of their men a month and fight at 70%. This is the logistics game:
forward granaries and improved roads let you reach Mashhad.

**Roads:** improve a road (cost and `len` turns) when you hold at least one end and the other end is not
enemy-held. Improved = cost 1 for movement and supply.

**Armies:** stacks of men on a city node: inf (پیاده), cav (سوار), art (توپ, counted in guns). Movement
points 2 a turn (3 if all cavalry; 1 less in winter, but always at least one road). You give a destination;
the army follows the cheapest path over several turns. Orders are carried out when the month ends, and the
map animates it. Armies at the same node can merge; an army can split.

**Recruiting:** in a gov city with a barracks. Level 1: infantry. Level 2: + cavalry. Level 3: + guns.
Batches per month = barracks level. Recruits appear next month in that city.

**Battle** (auto-resolved, forecast always shown first as one of: برتری قاطع / برتری / برابر / ضعف / ضعف سخت):
power = inf x 1 + cav x 1.3 + guns x 60 in the field. Behind walls the defender multiplies by 1 + 0.4 x walls.
Small seeded luck (+-10%). Loser retreats to the nearest friendly city with 30-50% losses; never wiped out
unless it has nowhere to go. Winner loses 10-25%.

**Siege:** an army that ends its move at an enemy city besieges it. Every city of the enemy has `support`
(هواداری شورش, 0-100) and `stores` (months of food). Each month of siege: stores -1, support falls (faster
with guns, faster if the city has no road link to another rebel-held city). The player can at any time:
- یورش assault: attacker cavalry counts 0.4; each 2 guns cancel 0.2 of the wall multiplier (min x1).
- محاصره keep the blockade (default).
- امان‌نامه terms: if support <= 40 the city opens its gates for a gift of gold. Deterministic, shown.
The city also falls when stores reach 0 or support reaches 0. A weak besieger can be attacked by a sortie.
Mashhad fell from the inside in history (see docs/history.md): support is the main road to victory, assault
is the fast, bloody one.

**Khans** (Bojnurd, Quchan, Torbat; Jajarm follows Bojnurd): hostile or wavering. A khan submits when you
pay his gift while a gov army at least as strong as his horsemen stands at his seat or on an adjacent node
(wavering khans: any army of 1000+ adjacent is enough). Then his towns become gov and he adds some cavalry.
Or besiege him like any city. When Mashhad falls or its support drops below 25, remaining khans submit.

**Rebels (AI):** Salar keeps garrisons and one field army. It (a) relieves a besieged city if the besieger
looks weak, (b) retakes an adjacent gov-held Khorasan town with a small garrison. Every plan is announced
one month ahead by the sardar ("سواران سالار رو به سبزوار گرد آمده‌اند"). No random disasters.

**Trust (اعتماد شاه):** starts 70. Falls slowly while Mashhad is in revolt (court intrigue, from month 6),
on defeats, lost towns, missed pay, hunger. Rises on towns retaken, khans won, reforms. 0 = dismissed.
Month 36 without Mashhad = dismissed. Both are defeat endings with their own epilogue.

**Reforms (اصلاحات):** 4-5 one-time purchases with a lasting effect and a political price, real ones only
(budget reform / تنظیم دفتر مالیه, new army drill / نظام جدید, post houses / چاپارخانه, arsenal / قورخانه,
smallpox inoculation / آبله‌کوبی). They are the long-term "I built a government" layer and feed the score.

**Decisions (events):** about 8, each triggered by game state, never by dice, each with two real options
and stated consequences. Flag in the text file which are documented history and which are abstractions
(foreign mediation is NOT documented for this war: do not present it as history).

**Objectives:** the advisor always names one current objective, derived from state (first unmet step of:
balance the treasury -> raise an army -> secure grain -> base at Shahrud -> enter Khorasan (Sabzevar or the
northern road) -> isolate Mashhad -> take Mashhad). It says why it matters and what blocks it. It never
locks actions.

**Endings:** victory (Mashhad taken; rank from months used, trust, treasury, reforms, towns won without
blood; then Salar's fate decision and a short historical epilogue), two defeats. All replayable; 3 difficulties.

## 3. Code layout and ownership

```
www/index.html            shell (lead)
www/src/app.js            the bus between sim, view and ui (lead)            DO NOT change its API
www/src/main.js           boot, turn flow, save/load (lead)
www/src/sim/*             SIM team. Pure JS, no DOM, deterministic, runs in node.
www/src/view/*            VIEW team. WebGL2 map. No game rules.
www/src/ui/*, www/css/*   UI team. DOM, Persian RTL. No game rules.
www/src/audio.js          UI team (WebAudio synth, no asset files)
tests/*                   whoever owns the code under test
```
Plain ES modules, no bundler, no framework, no CDN (the APK is offline). Third-party files only with an open
licence, recorded in `docs/LICENSES.md`.

## 4. The sim API (contract)

```js
import { createGame, loadGame } from './sim/index.js';
const game = createGame({ seed: 1234, difficulty: 'normal' });   // 'easy' | 'normal' | 'hard'
game.state                 // plain JSON (see below). Read it freely. Never write it outside the sim.
game.can(action)           // -> { ok:true, cost:{gold,grain}?, info? } | { ok:false, reason:'متن فارسی' }
game.do(action)            // -> same shape; applies it if ok
game.forecast(armyId, cityId) // -> { kind:'battle'|'siege'|'move'|'none', odds:'crushing'|'good'|'even'|'poor'|'hopeless',
                           //      oddsFa, ours, theirs, walls, etaTurns, path:[cityId...], supplied:bool, notes:[fa...] }
game.path(armyId, cityId)  // -> { path:[cityId...], turns, blockedAt?:cityId } | null
game.endTurn()             // -> TurnReport (below). Resolves orders, AI, economy, events.
game.economy()             // -> { gold, goldIn, goldOut, goldNet, grain, grainIn, grainOut, grainNet, grainCap,
                           //      soldiers, lines:[{fa, amount, kind:'gold'|'grain'}] }
game.cityInfo(id)          // -> everything a city panel needs (buildings with next cost/turns/effect text,
                           //    recruit options with can/cost, siege status, support, khan terms, supply role)
game.armyInfo(id)          // -> { men, power, supplied, supplyFrom, location, order, upkeep, eats, notes }
game.objective()           // -> { id, title, why, blockers:[fa...], progress:0..1, done:[ids] }
game.advice()              // -> standing issues right now: [{ id, who, tone, text, cityId?, armyId? }]
game.pendingDecision()     // -> null | { id, who, title, text, options:[{id, label, effects:[fa...]}] }
game.serialize()           // -> string ;  loadGame(string) -> game
```
`who` is an advisor: `mostowfi` (treasury, میرزا یوسف مستوفی), `sardar` (army), `anbardar` (grain),
`monshi` (chronicler: events, politics). `tone`: good | info | warn | bad.

Actions (`game.do`):
```js
{ t:'build', city, b:'bazaar'|'farm'|'granary'|'barracks' }
{ t:'recruit', city, u:'inf'|'cav'|'art' }
{ t:'road', road }                       // improve
{ t:'move', army, to }                   // set destination (to === current city cancels)
{ t:'split', army, inf, cav, art }       // detach that many into a new army on the same node
{ t:'merge', army, into }
{ t:'siege', army, mode:'blockade'|'assault'|'terms' }   // terms resolves at once; assault at month end
{ t:'khan', khan }                       // pay the gift
{ t:'reform', id }
{ t:'decide', id, option }
```

State (JSON, stable field names):
```js
{ v, seed, difficulty, turn, date:{y,m}, gold, grain, trust, over:null|{result:'victory'|'dismissed'|'timeout', ...},
  cities: { [id]: { id, owner, b:{bazaar,farm,granary,barracks}, build:null|{b,left}, queue:[{u,n}],
                    support, stores, siege:null|{army,months,mode}, khan?:id } },
  roads:  { [id]: { id, improved:bool, work:null|{left} } },
  armies: { [id]: { id, side:'gov'|'rebel'|'khan', name, at:cityId, inf, cav, art, dest:null|cityId,
                    path:[cityId...], garrison:bool, supplied:bool } },
  khans:  { [id]: { id, stance:'hostile'|'wavering'|'gov' } },
  reforms: { [id]: true }, flags:{}, log:[...] }
```

TurnReport (what `endTurn` returns; the view animates `steps`, the ui shows `reports`):
```js
{ turn, date, steps: [                      // in order; the view plays them
    { k:'move', army, from, to },           // one road hop
    { k:'battle', at, attacker, defender, winner:'gov'|'rebel'|'khan', lossA, lossD, kind:'field'|'assault'|'sortie' },
    { k:'retreat', army, from, to },
    { k:'siege', city, army, support, stores },
    { k:'capture', city, by, how:'assault'|'surrender'|'terms'|'khan' },
    { k:'built', city, b, level }, { k:'road', road }, { k:'recruited', city, army, u, n },
    { k:'desert', army, n, why:'pay'|'grain'|'supply' } ],
  reports: [ { who, tone, title, text, cityId?, armyId? } ],   // already deduplicated and ordered, max ~5
  delta: { gold, grain, trust }, decision: null|{...}, over: null|{...} }
```
All player-facing game text (reports, reasons, decisions, epilogues) is produced by the sim in Persian.
The ui owns only interface chrome. Persian style: plain modern Persian with light period flavour; numbers
through `faNum`; no invisible direction marks (U+200E/U+200F); ZWNJ (U+200C) is fine and expected.

## 5. The app bus (`www/src/app.js`)

```js
import { app } from './app.js';
app.game                         // current game or null (menu)
app.sel                          // { type:'city'|'army'|'road'|null, id }
app.select(type, id)             // anyone may call; emits 'select'
app.pick                         // null | { army, onPick(cityId) }  target-picking mode for moves
app.startPick(armyId, cb) / app.endPick()
app.settings                     // { quality:'low'|'mid'|'high', sound:bool, music:bool, speed:1|2 }
app.on(evt, fn) / app.emit(evt, data)
// events: 'game' (new/loaded), 'state' (after any change), 'select', 'pick', 'turn:play' (report),
//         'turn:done' (report), 'settings', 'toast' ({text,tone}), 'focus' ({type,id})
app.act(action)                  // game.do + emits 'state' (+ 'toast' with the reason on failure)
app.endTurn()                    // runs game.endTurn, emits 'turn:play'; the view calls app.turnPlayed() when
                                 // its animation ends (main falls back after a timeout), then 'turn:done'
```
View contract: `import { initView } from './view/index.js'; const view = initView(canvas)`;
`view.setInsets({top,right,bottom,left})` (px covered by ui), `view.focusCity(id)`, `view.stats()`
(`{fps, drawCalls, tris}`), `view.destroy()`. The view listens to the bus and reads `app.game.state`.
UI contract: `import { initUI } from './ui/index.js'; initUI(document.getElementById('ui'))`.

### Update after reading the owner's handoff (binding)

- Rendering is **Three.js 0.187** (a well-supported, MIT-licensed renderer), vendored in
  `www/vendor/three/` and resolved by the import map in `index.html` (`import * as THREE from 'three'`,
  `three/addons/utils/BufferGeometryUtils.js`). Still no bundler: `www/` is served as static files.
  CSS is loaded with `<link>` tags in `index.html` or injected by JS, never `import './x.css'`.
- Two scenes, two teams, two canvases (only one renders at a time):
  - MAP team: `www/src/view/index.js` + `www/src/view/map/*` draws the campaign map on `<canvas id="map">`.
    It must stop rendering while `app.cityView` is set.
  - CITY team: `www/src/view/city/*`, entry `initCityView(container)` with `container = <div id="city">`.
    It shows the close-up of any government town (our own generator, one kit for all 13 towns; not a
    port of the Codex Tehran) when the bus emits `'cityview'` with a city id, and
    releases its GPU memory when it emits `null`. `main.js` toggles nothing: the city team adds/removes the
    class `on` on `#city`.
- `app.openCity(id)` / `app.closeCity()` / `app.cityView` are on the bus. Only gov-held cities can be
  entered (owner decision: no live view of a city you do not control; you get reports instead).
- `app.newGame({difficulty, seed})`, `app.continueGame()`, `app.hasSave()`, `app.saveInfo()`, `app.toMenu()`,
  `app.clearSave()` exist (main.js). The bus event `'screen'` is `'menu'` or `'game'`.
- The owner's earlier playtests of the Tehran prototype failed on: unclear next action, too many numbers,
  unclear reports, too few actions per turn. Every team treats these four as the bar.
- **Owner instruction (2026-12-18, during this build): study what Codex built, but do not let it bias the
  design, not even how Tehran looks. Design as if for the first time.** So the handoff project is evidence
  about what was tried and what the owner said, never a template: do not port its city, its HUD or its
  palette. Section 6 below is our own art direction and it binds every team.
- Test hooks: `index.html?new=normal&seed=7` starts a game at once; `&noanim` skips month animation.
  Screenshot tool: `tools/shot.mjs` (read its header).

## 6. Art direction (ours, designed fresh; binds map, city and ui)

**One idea: the game is a Persian miniature that came alive, and the government is run on paper.**

World (map and city scenes): a sunlit, slightly toy-like low-poly diorama seen from a high angle, coloured
like a Qajar-era miniature rather than like a realistic landscape. Flat shading, vertex colours, no
textures, soft warm key light with cool blue shadows, a pale gold haze toward the horizon. Shapes are few,
bold and readable at phone size: every building type has its own silhouette AND its own accent colour, so
it is recognisable at a glance and for colour-blind players:
- bazaar: a long barrel-vaulted arcade with a row of small domes, **saffron** awnings;
- fields and qanat: striped plots in **fresh green and wheat**, a line of qanat wells, poplars;
- granary: a tight cluster of plain **mud-white beehive domes**;
- barracks: a square parade yard with **indigo** tents and a tall flagpole;
- mosque/shrine: **turquoise** dome (Mashhad's shrine: **gold** dome, two minarets);
- citadel (Tehran's Arg, governors' houses): pale plaster walls, **rose-pink Qajar tile** bands, a garden
  with a long pool and cypresses.
Land: ochre and apricot plains, salt-white desert, plum and slate mountains with clean snow caps, a
lapis-and-turquoise Caspian. Trees are cypress (dark, tall) and plane/poplar (round, light). Sides:
government **emerald with gold lion-and-sun**, Salar **crimson**, khans **slate blue**; always shown by
banner shape as well as colour (gov: swallow-tail, rebel: plain square, khan: triangular).
Shared colours live in `www/src/view/palette.js` (lead). Both scene teams import it and stay inside it.

Interface: the player is a minister, so the interface is **his desk**. Panels are sheets of warm cream
paper with dark ink text (readable in daylight on a cheap screen), a thin **lapis and gold illuminated
border** (تذهیب) at the head, and section titles in lapis. Orders are sealed: the confirm buttons are ink
seals (مُهر); reports from advisors arrive as short letters (عریضه) with the advisor's seal medallion and a
coloured edge for tone. The persistent bars (top and bottom) are deep lapis with gold hairlines and ivory
text so the world stays the brightest thing on screen. Accent for the main action "ماه بعد": gold.
Typeface: Vazirmatn for everything that must be read; one OFL Persian display face is allowed for titles
only if it stays legible (record the licence). Icons are simple inline SVG line glyphs in the same ink.
Numbers are few; status is said in words and colour first.
Landscape phone 800x360 up to 1280x720; must stay usable in portrait. Touch targets >= 44 px.

## 7. Working rules for every agent

- This server (claude-dev) only holds the files. Never install, build, run node, run tests, start servers
  or browsers here. Everything runs in the lab box through `tools/box.sh` (run from the project root):
  `tools/box.sh run 'node tests/sim.test.mjs'` syncs and runs. The box serves `www/` at
  http://127.0.0.1:8080 ; Playwright (`playwright-core`, in `/srv/tools/node_modules`, set
  `NODE_PATH=/srv/tools/node_modules`) with `/usr/bin/chromium` takes screenshots; write them to
  `out/` in the box and fetch with `tools/box.sh pull out/NAME out` to look at them (Read the PNG).
- Change nothing outside `personal/amir-kabir`. Never write to any `.claude` folder.
- Stay in your own files (section 3). Other agents are editing theirs at the same time. Do not run
  `git commit`, `git add`, `git stash` or `git checkout`: the lead commits.
- Do not ask the human anything. Decide, note it, continue.
- Never fabricate a test result, a measurement or a historical fact.

## 8. Playable battles (owner clarification, 18:10 UTC: "actual playable military conflicts"; binds sim, ui, map)

Battles are no longer resolved silently at month end. When a government army and an enemy force meet (we
attack a field army, we order an assault on a town, the garrison sorties, or the enemy attacks a town we
hold), the month finishes as usual and a **battle is pending**. The player fights it before the next month,
in up to 3 rounds, by choosing one order per round. No tactical map: three or four big choices, a scout's
hint, visible results. Calm players can press «به سردار بسپار» (auto) at any time.

Orders (each leans on one arm, so army composition matters):
- `push`  «پیشروی پیاده»   steady; the default; good against guns in the open.
- `flank` «دور زدن با سواره» cavalry counts double; strong against `push`, weak against `hold`; not
  available when assaulting walls or when we have almost no cavalry.
- `guns`  «آتش توپخانه»    guns count triple and wear down walls; strong against `hold`, weak against `flank`.
- `hold`  «سنگر گرفتن»     halves our losses, deals little; strong against `flank` and `push` when defending.
- `withdraw` «عقب‌نشینی»    ends the battle; we retreat in order with light losses (not on round 1 of a defence).
- `auto`  «به سردار بسپار»  the sardar plays the recommended order for the remaining rounds.
The enemy picks from the same orders by a simple, readable habit (garrisons mostly hold, Salar's horse
likes to flank, a cornered force pushes); the scout's line tells the player what to expect, more reliably
the more cavalry we have. Each side has morale (supply, walls, recent wins, trust); round losses lower it;
at 0 a side breaks: the loser retreats with extra losses, and a town whose defenders break is taken.
After round 3 with nobody broken: in the field the side with lower morale withdraws; an assault that has
not broken the walls is called off and the siege continues (no extra penalty beyond the losses).

Sim API:
```js
game.pendingBattle()   // null | { id, at, kind:'field'|'assault'|'sortie'|'defence', round, maxRounds:3,
                       //   title, intro,                       // Persian, short
                       //   ours:{ army, name, inf, cav, art, men, morale }, theirs:{ name, side, inf, cav, art, men, morale, estimate:bool },
                       //   walls, scout:{ text, expect:'push'|'flank'|'guns'|'hold'|null },
                       //   orders:[{ id, label, desc, ok, reason, outlook:'good'|'even'|'poor' }], recommend: orderId,
                       //   log:[{ round, ours:orderId, theirs:orderId, text, lossOurs, lossTheirs, moraleOurs, moraleTheirs }] }
game.do({ t:'battle', order })   // -> { ok, round:{...same as a log entry}, done:bool,
                                 //      result?:{ winner:'gov'|'rebel'|'khan'|'draw', text, captured?:cityId, retreatTo?:cityId } }
```
`endTurn()` is refused while a battle is pending (reason in Persian). Several battles queue, one at a time.
`TurnReport.battle` carries the first pending battle (or null). The old `battle` step stays in
`report.steps` only for fights that do not involve the player.
Bus: the UI calls `app.act({t:'battle', order})` and then emits `'battle:round'` with
`{ at, kind, round, ours, theirs, lossOurs, lossTheirs, done, result }` for the map to animate; when a
battle opens or closes it emits `'battle'` with the pending battle or `null` (the map frames the two forces
facing each other near `at`, tiny soldiers, dust and flashes only).

## Departures
- Lead, 18:22 UTC: the separate city close-up scene (`view/city`, `<div id="city">`) is CUT. It produced a
  second, denser Tehran that did not match the map's own town. There is one continuous world: the map's
  zoomed-in town IS the city view. `app.openCity(id)` now means "fly in close to this town" and
  `app.closeCity()` "return to the previous camera"; the map keeps rendering. `app.city` does not exist.
- Sim: movement carries progress between months; a road dearer than the month's movement points takes two months (a desert stage with 2 points), instead of "always at least one road a month". Winter still costs 1 point.
- Sim: only supplied armies eat from the granaries; an unsupplied army forages and loses 8% a month instead.
- Sim: the winner of a battle loses 3-25% (not 10-25%), so crushing a small garrison is cheap; the loser 30-50% as written.
- Sim: a failed assault lifts the siege and the attackers fall back; a successful one sacks the town (its bazaar drops one level), so terms and surrender are the "bloodless" way that also keeps the town rich.
- Sim: siege effects (stores −1, support down) start in the month the army arrives.
- Sim: wavering khans' towns are neutral ground: passable for moves and supply, not besiegeable; only hostile khans block.
- Sim: difficulties follow the owner-intent brief: «آرام» = Salar never leaves his walls, no court drift, 48 months; «متعادل» = one telegraphed counter-move per campaign, prevented by 500 men in the target town, sorties only against a besieger 1.6x weaker; «دشوار» = the full Salar (relief, retake, regrowth, sorties at 1.15x).
- Sim: each reform gives trust +3 (the Shah sees a working government) minus its political price, so "trust rises on reforms" and "a political price" both hold.
- Sim data: Mashhad walls 2 (history.md: walls wrecked late 1848); the Torbat khan is unnamed (history.md found no Qara'i chief in this war).
- Sim (battles, section 8): so that every full campaign meets real battles, Mashhad's garrison always comes out once when its siege begins (all difficulties, also «آرام»); on «متعادل» and «دشوار» the first Khorasan town we besiege sallies once; on «متعادل» Salar's one announced counter-move may also be a ride to break a siege (a field battle), and his horse inside a besieged town rides out once. Fights with no government army (a rebel force against an empty town's militia) stay silent; the 3-25% / 30-50% losses above now apply only to those.
- Sim (round 2): the objective chain is treasury, grain, army (grain storage before the big recruiting push); a forecast shortfall of gold or grain (within six months, if a work started now mends it), a trust or deadline crisis, or an army out of supply becomes the objective first («نخست: ...»). Marching is 3 points a month (4 all-horse, one less in winter): Tehran to Shahrud 2 months, 1 with caravanserais; Shahrud to Sabzevar (desert, cost 4) 2 months, 1 improved. Storming walls: ×(1 + 0.5 per wall level + 0.5), each 2 guns take 0.25 off. Sabzevar's garrison 1,500.
- Sim (round 3, after design-review-1): score = (36 − months) + prosperity × 1.0 + trust × 0.3 + treasury (≤10), ranks 100/85/70/55 (supersedes the × 0.8 above). Terms need besiegers ≥ 1.25 × the defenders' men (1.1 on «دشوار»); a khan's gift needs an army at or next to his seat at least as strong as his horse (0.8 for a wavering khan). The starting army has 400 horse and runs a deficit of about −43 a month on «متعادل» (court 460/500/500); Tehran's barracks starts at 2. Battles: hold ×0.7 losses, beats only flank; hold v hold is a stand-off that costs the attacker morale; flank beats push 1.4; guns pay with 4+ guns; the enemy pushes when our morale is 15 below his and holds when his is under 40; rout losses grow with the winner's horse. One sally per siege, never a hopeless one; on «آرام» only Mashhad's garrison sallies. Decisions at least 2 months apart; insiders at support ≤ 60; snow march 10%; Herat 300 gold and trust −3; refusing Jafarqoli breaks half his horse and closes the gift. «دشوار»: enemy ×1.1, sorties at 1.3×, 39 months, start gold 700. A town we take (not by a khan's oath, not Mashhad) has its granary eaten bare (level 0); the objective asks for a forward granary before a march out of supply. Each caravanserai road adds 15 a month to the bazaar at each end we hold. Round 3b (the opening): start gold 1,500 / 1,900 / 700, grain 1,100, Tehran granary 2; budget reform saves 200 (150 on «دشوار»); a level-2 bazaar builds in a month; the objective chain on «آرام»/«متعادل» is treasury, army (5,000), stores, Shahrud, Khorasan; insiders cost 700.

## Sim API additions

Everything below is additive; section 4 holds unchanged.
- Exports from `www/src/sim/index.js` besides `createGame` / `loadGame`: `DIFFICULTIES` (`[{id, fa, blurb}]`, labels آرام / متعادل / دشوار), `DISCLAIMER` (string), `INTRO` (`[{title, text}]`, 4 cards, for the new-game screen), `ADVISORS` (`{mostowfi:{fa,role},...}`), `ODDS_FA`, `REFORMS`, `faNum`, `faDigits`, and the data tables `MONTHS, CITIES, ROADS, BUILDINGS, UNITS, KHANS`.
- `game.roadInfo(id)` -> `{ id, a, b, aFa, bFa, kind, kindFa, cost, baseCost, len, improved, work, workCost, workFa, can }`. Road improvement is called «ساخت کاروانسرا و هموار کردن راه» in every text (`workFa`).
- `game.reforms()` -> `[{ id, fa, cost, effect, price, done, history, note, req, can }]`; `game.khans()` -> `[{ id, fa, tribe, seat, stance, stanceFa, gift, can }]`.
- `objective()` also returns `suggest: [{ label, action }]` (ready, currently valid actions; the UI can offer them as one-tap buttons) and `cityId` (where to focus).
- `advice()` items also carry `title` and, when there is a one-tap fix, `action` (valid now).
- `pendingDecision()` also returns `history` ('documented' | 'mixed' | 'abstraction'), `source` (Persian note on the source), `final` (true for Salar's fate after victory), and per option `ok`, `reason?`, `cost?`. A decision left open at month end takes its cautious option and the report says so. After victory `pendingDecision()` returns `salar_fate`; `decide` is the only action allowed once `state.over` is set.
- `do()` results: `split` returns `{ ok, army: newArmyId }`; actions that change the world at once (terms, khan gift, reform) may return `notes: [{ who, tone, title, text }]` to toast.
- `forecast()`: for kind `move` / `none`, `odds` is `null` and `oddsFa` is `''`.
- `cityInfo(id)` -> `{ id, fa, en, note, tier, walls, owner, ownerFa, b, build, buildings:[{ b, fa, job, level, max, next:{level,cost,turns,effect}|null, building, can, now }], recruit:[{ u, fa, n, cost, needs, can }], queue, income:{tax,bazaar,grain,grainAvg}|null, granaryCap, supply:{role:'depot'|'supplied'|'none', text}, siege:null|{ army, months, mode, support, stores, drop, dropParts:[{n,fa}], isolated, terms:{ok,gift,at,reason?}, assault:{odds,oddsFa,ours,theirs,walls}, defenders }, support, stores, khan:null|{ id, fa, tribe, seat, stance, stanceFa, gift, riders, need, can }, armies:[ids], militia, roads:[{ road, to, toFa, kind, cost, improved, work, can }], notes:[fa] }`.
- `armyInfo(id)` also returns `name, side, inf, cav, art, locationFa, mp, garrison, canMergeWith:[ids]`; `order` is `null | { dest, destFa, path:[from at], eta }`.
- `economy()` also returns `guns`, `trust`, `monthsLeft`.
- State additions: `maxTurns` (36, or 48 on «آرام»), `rng`, `nextId`, `decision` (pending decision id), `ai:{plan, used, fieldId}`, `seen` (advisor memory), `stats` (won, lost, bloodless, lowestTrust, captured, mashhadHow...), `armies[].prog` (movement carried over). `armies[].path` holds the remaining hops and does not include `at`.
- `over` = `{ result, turn, months, date, title, epilogue:[fa...] }`, plus on victory `{ how, rank, rankFa, rankText, score, scoreParts, fate }` (`fate` is set by the `salar_fate` decision, which also appends to `epilogue`).
- Capture steps may have `how:'inside'` (Mashhad opened from within, as in history) besides the four in section 4.
- Battles (section 8, as built): `state.battle` is the pending battle (or null) and `state.battleQueue` the ones after it. `pendingBattle()` returns the section 8 shape plus `atFa`, `kindFa`, `ours.armies` (all our army ids in it), `scout.sure` (true when we have a tenth of our men or 400 riders as cavalry; then `expect` is the enemy's real next order, else his usual habit and `theirs` numbers are rounded, `estimate: true`), `militia` (defence only). `do({t:'battle', order})` returns `{ ok, round, rounds:[...all rounds this call played; auto plays to the end], done, result?:{ winner, text, detail, captured?, retreatTo? }, notes }`. While a battle is pending, `move/split/merge/siege` of an army in it are refused, and `endTurn()` returns `{ ...TurnReport, ok:false, refused:true, reason, battle }` without running the month. `TurnReport.battle` is the pending battle or null; the month report then carries one sardar line about it. Orders' `outlook` is relative to the best order against what the scout expects; `recommend` is the sardar's doctrine (push, hold or guns against the enemy's usual habit; never the flank), so reading the scout can do better. State: `stats.battles`, `stats.battlesWon`, `flags.reckoning`, `flags.firstSally`.
- Round 2: `objective()` may return `{ id:'urgent', urgent:<issue id>, step:<chain step id>, next:<chain step title>, ... }` with the fix as `suggest[0]`; suggestions may carry `meanwhile: true` (label begins «در این میان:») when the main step is waiting; after victory and `continuePeace()` the objective is `{ id:'peace', ... }`. Every report, advice item and `do().notes` item has a `title` of at most 4 words, a one-sentence `text` of at most 90 characters, an optional `detail`, and with a one-tap fix `action` plus `label`; reports may be `minor: true` (one combined line a month for finished works and recruits). `pendingDecision()` also returns `detail` (the long text; `text` is one short line). `game.prosperity()` -> `{ score, max:100, label, parts:[{ id, fa, value, max }] }` (buildings in government towns 50, caravanserai roads 15, reforms 20, towns won without bloodshed 15); it weighs in the victory score as `scoreParts.prosperity` (score × 0.8; reforms and bloodless towns no longer score separately) and is named in the epilogue. `game.continuePeace()` after victory: `{ ok }`; keeps the victory in `state.flags.victory`, sets `state.flags.peace`, clears `over`; the rest of the province submits, no deadline, drift, decisions or Salar; endings cannot be reached again.
- Round 3: `cityInfo(id).siege.terms.men` = `{ have, need, short }` and its `reason` names the shortfall; `cityInfo(id).khan.needPower` = `{ need, have, short }` (or null) and `khan.need` states it in Persian. `forecast()` may carry `sally: { why: 'reckoning'|'first'|'horse'|'strong', odds, oddsFa, men }` with a note «پادگان بیرون می‌زند ...»; `can({t:'move'})` may carry `sally: { why }` and adds the warning to `info`. `pendingBattle().scout.text` now says each round why the enemy changed order; `recommend` may be `'flank'`. `objective().suggest` = up to two main-step actions plus up to two «در این میان» works. `roadInfo(id)` adds `trade` (gold a month the improved road brings, or would bring) and `tradeFa`.
- QA round: `objective().suggest` is never empty; items with `action: null, wait: true` are not tappable (a spend not yet affordable, with the gap and when it closes; a march under way; or «این ماه کاری نیست؛ ماه بعد را بزنید»). Tappable items come first. `can()` may return `payShort: n` (ok, but next month's pay would fall n short; said in `info`). `forecast().sally` may carry `ride` (Salar's horse riding in from next door).
