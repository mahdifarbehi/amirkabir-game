// Pure rule functions: numbers, paths, supply, economy, power. They read state and never change it.
import { CITIES, ROADS, KHANS, UNITS, BUILDINGS, FARM_SEASON, seasonOf, cityById, roadsOf, otherEnd, roadBetween, faNum } from './data.js';

// ---- balance numbers (sim team; see docs/BALANCE.md) ----
// ai: 'none' = Salar never leaves his walls; 'once' = one telegraphed counter-move in the whole campaign;
// 'active' = the full Salar of DESIGN.md (relief, retake, regrowth). sortie: defenders sally out only when their
// field power is this many times the besiegers' (null = never).
export const DIFF = {
  easy:   { fa: 'آرام',   gold: 1900, enemy: 0.8,  drift: 0,   driftFrom: 99, gift: 0.8,  giftRise: 0,    riders: 0.5,  support: -5, court: 460, maxTurns: 48, ai: 'none',   sortie: null, regen: 0 },
  normal: { fa: 'متعادل', gold: 1500, enemy: 1.0,  drift: 1.0, driftFrom: 8,  gift: 1.0,  giftRise: 0.01, riders: 0.5,  support: 0,  court: 500, maxTurns: 36, ai: 'once',   sortie: 1.6,  regen: 0.5 },
  hard:   { fa: 'دشوار',  gold: 700,  enemy: 1.1,  drift: 1.2, driftFrom: 6,  gift: 1.2,  giftRise: 0.025, riders: 0.25, support: 5,  court: 500, maxTurns: 39, ai: 'active', sortie: 1.3,  regen: 1 },
};
export const TAX = { 1: 50, 2: 90, 3: 200 };          // tomans a month from each held town, by tier
export const BAZAAR_RATE = 60;                         // per bazaar level x trade x tier factor
export const TIER_F = { 1: 0.8, 2: 1.0, 3: 1.5 };
export const FARM_RATE = 100;                          // kharvar a month per farm level x fertility x season
export const BASE_CAP = 300;                           // the capital's royal stores, always there
export const GRANARY_CAP = 300;                        // per granary level in a held town
export const MILITIA = 150;                            // townsmen who defend an empty held town, per tier
export const BUDGET_SAVING = 200;                      // court expenses saved by the budget reform
export const TERMS_AT = 40;                            // support at or below which a besieged town takes terms
export const KHORASAN = ['jajarm', 'bojnurd', 'quchan', 'sabzevar', 'nishapur', 'mashhad', 'torshiz', 'torbat'];
// support lost in Mashhad when a town around it falls (the noose tightens)
export const MASHHAD_HIT = { sabzevar: 7, nishapur: 9, torshiz: 4, jajarm: 2, bojnurd: 5, quchan: 5, torbat: 5 };

export const REFORMS = {
  budget:  { fa: 'تنظیم دفتر مالیه', cost: 300, trust: -5,
             effect: `هزینه دربار و دیوان ماهی ${faNum(BUDGET_SAVING)} تومان کم می‌شود (در «دشوار» ${faNum(150)})`, price: 'درباریانی که مستمری‌شان بریده شد بدگویی می‌کنند (اعتماد شاه −۵)',
             history: 'documented', note: 'کمیسیون بودجه به ریاست میرزا یوسف مستوفی‌الممالک؛ مواجب دیوانیان گاه تا نیمه کم شد.' },
  nezam:   { fa: 'نظام جدید', cost: 500, trust: -3,
             effect: 'پیاده‌نظام مشق تازه می‌بیند: نیروی هر سرباز پیاده ۲۰٪ بیشتر', price: 'سرکرده‌های کهنه ناخشنودند (اعتماد شاه −۳)',
             history: 'documented', note: 'امیرکبیر در ۱۸۴۸ امیر نظام بود و سپاه منظم را از نو سامان داد.' },
  chapar:  { fa: 'چاپارخانه', cost: 350, trust: 0, upkeep: 20,
             effect: 'آذوقه یک منزل دورتر می‌رسد (برد آذوقه از ۴ به ۵)', price: 'ماهی ۲۰ تومان خرج چاپارها',
             history: 'abstraction', note: 'چاپارخانه‌ها در دوره امیرکبیر سامان گرفتند؛ اثرش بر آذوقه سپاه ساده‌سازی بازی است.' },
  arsenal: { fa: 'قورخانه', cost: 600, trust: 0, upkeep: 25,
             effect: 'توپ ۴۰٪ ارزان‌تر و در یورش کارسازتر', price: 'ماهی ۲۵ تومان خرج کارگاه',
             history: 'abstraction', note: 'امیرکبیر کارخانه‌ها و قورخانه را گسترش داد؛ جزئیاتش در منابع ما نیست.' },
  vaccine: { fa: 'آبله‌کوبی', cost: 250, trust: -2,
             effect: 'تلفات بیماری و بی‌آذوقگی در سپاه ۴۰٪ کمتر', price: 'مردم و برخی ملاها بدگمان‌اند (اعتماد شاه −۲)',
             history: 'documented', note: 'آبله‌کوبی از کارهای امیرکبیر است؛ سال دقیقش روشن نیست (۱۸۴۹ تا ۱۸۵۱).' },
};
export const REFORM_IDS = Object.keys(REFORMS);

// ---- small helpers ----
export const maxLevel = id => (cityById[id].tier === 1 ? 2 : 3);
export const men = a => a.inf + a.cav;
export const armyList = s => Object.values(s.armies);
export const govArmies = s => armyList(s).filter(a => a.side === 'gov');
export const armiesAt = (s, id, side) => armyList(s).filter(a => a.at === id && (!side || a.side === side));
export const enemyArmiesAt = (s, id) => armyList(s).filter(a => a.at === id && a.side !== 'gov');
export const roadCost = (s, r) => (s.roads[r.id].improved ? 1 : r.cost);
export const supplyReach = s => 4 + (s.reforms.chapar ? 1 : 0);
export const isWinter = m => seasonOf(m) === 'winter';

// a city the government cannot pass through: Salar's, or a hostile khan's
export function govEnemyCity(s, id) {
  const c = s.cities[id];
  return c.owner === 'rebel' || (c.owner === 'khan' && s.khans[c.khan].stance === 'hostile');
}
export function blocks(s, side, id) {
  return side === 'gov' ? govEnemyCity(s, id) : s.cities[id].owner === 'gov';
}
export function sideOfCity(s, id) {
  const c = s.cities[id];
  if (c.owner === 'khan') return s.khans[c.khan].stance === 'hostile' ? 'rebel' : 'neutral';
  return c.owner;
}

// ---- power ----
export function power(s, a, o = {}) {
  const inf = a.inf * (a.side === 'gov' && s.reforms.nezam ? 1.2 : 1);
  let p = inf + a.cav * (o.assault ? 0.4 : 1.3) + a.art * 60;
  const supplied = o.supplied !== undefined ? o.supplied : a.supplied;
  if (a.side === 'gov' && !supplied) p *= 0.7;
  return p;
}
export const sumPower = (s, list, o) => list.reduce((t, a) => t + power(s, a, o), 0);
// Storming walls is hard: any wall adds 0.5 on top of 0.5 per level of wall; every 2 guns take 0.25 off (0.3 with
// the arsenal), never below x1. Without guns, 2,500 men do not take a town of 1,500 behind one wall.
export function wallMult(s, cityId, attackerGuns = 0) {
  const walls = cityById[cityId].walls;
  const w = 1 + 0.5 * walls + (walls > 0 ? 0.5 : 0);
  const cut = (s.reforms.arsenal ? 0.3 : 0.25) * Math.floor(attackerGuns / 2);
  return Math.max(1, w - cut);
}
export function militiaOf(s, id) { return s.cities[id].owner === 'gov' ? cityById[id].tier * MILITIA : 0; }

export function oddsOf(ratio) {
  if (ratio >= 1.6) return 'crushing';
  if (ratio >= 1.15) return 'good';
  if (ratio >= 0.87) return 'even';
  if (ratio >= 0.6) return 'poor';
  return 'hopeless';
}

// ---- movement ----
export function mpOf(a, m) {      // 3 a month (4 if all horse), one less in winter
  let mp = a.inf === 0 && a.art === 0 && a.cav > 0 ? 4 : 3;
  if (isWinter(m)) mp -= 1;
  return Math.max(1, mp);
}

// Cheapest road path. A side may END at a blocking city but passing through one costs +100, so it is only
// used when there is no other way; then blockedAt names it (the army will stop there).
export function findPath(s, side, from, to) {
  if (!s.cities[from] || !s.cities[to]) return null;
  if (from === to) return { path: [from], cost: 0, blockedAt: null };
  const dist = { [from]: 0 }, prev = {}, done = new Set();
  for (;;) {
    let u = null, best = Infinity;
    for (const k in dist) if (!done.has(k) && dist[k] < best) { best = dist[k]; u = k; }
    if (u === null || u === to) break;
    done.add(u);
    const through = u !== from && blocks(s, side, u) ? 100 : 0;
    for (const r of roadsOf(u)) {
      const v = otherEnd(r, u), nd = best + roadCost(s, r) + through;
      if (dist[v] === undefined || nd < dist[v]) { dist[v] = nd; prev[v] = u; }
    }
  }
  if (dist[to] === undefined) return null;
  const path = [to];
  for (let u = to; u !== from;) { u = prev[u]; path.unshift(u); }
  let cost = 0, blockedAt = null;
  for (let i = 0; i + 1 < path.length; i++) cost += roadCost(s, roadBetween(path[i], path[i + 1]));
  for (let i = 1; i + 1 < path.length; i++) if (blocks(s, side, path[i])) { blockedAt = path[i]; break; }
  return { path, cost, blockedAt };
}

export function hopCosts(s, path) {
  const out = [];
  for (let i = 0; i + 1 < path.length; i++) out.push(roadCost(s, roadBetween(path[i], path[i + 1])));
  return out;
}

// Months to walk a path (from path[0]), with carried progress and winter months.
export function etaTurns(s, a, path, prog = 0) {
  const costs = hopCosts(s, path);
  let m = s.date.m, turns = 0, i = 0;
  while (i < costs.length && turns < 99) {
    turns++; prog += mpOf(a, m);
    while (i < costs.length && prog >= costs[i]) { prog -= costs[i]; i++; }
    m = (m % 12) + 1;
  }
  return turns;
}

// ---- supply ----
// Supplied = a road path of total cost <= reach from node to a held town with a granary, not through enemy towns.
export function supplyAt(s, node) {
  const reach = supplyReach(s);
  const dist = { [node]: 0 }, done = new Set();
  let found = null;
  for (;;) {
    let u = null, best = Infinity;
    for (const k in dist) if (!done.has(k) && dist[k] < best) { best = dist[k]; u = k; }
    if (u === null || best > reach) break;
    done.add(u);
    const c = s.cities[u];
    if (c.owner === 'gov' && c.b.granary >= 1) { found = { ok: true, from: u, cost: best }; break; }
    if (u !== node && govEnemyCity(s, u)) continue;
    for (const r of roadsOf(u)) {
      const v = otherEnd(r, u), nd = best + roadCost(s, r);
      if (nd <= reach && (dist[v] === undefined || nd < dist[v])) dist[v] = nd;
    }
  }
  return found || { ok: false, from: null, cost: null };
}

// ---- economy ----
// higher levels yield more than the first, so a level-3 bazaar or farm is worth its price
export const LEVEL_YIELD = [0, 1, 2.2, 3.6];
export const bazaarOut = (id, lvl) => Math.round(LEVEL_YIELD[lvl] * BAZAAR_RATE * cityById[id].trade * TIER_F[cityById[id].tier]);
export const farmOut = (id, lvl, season) => Math.round(LEVEL_YIELD[lvl] * FARM_RATE * cityById[id].fertility * FARM_SEASON[season]);
export const farmAvg = (id, lvl) => Math.round(LEVEL_YIELD[lvl] * FARM_RATE * cityById[id].fertility);   // the year's monthly mean
export const upkeepOf = a => Math.round(a.inf * UNITS.inf.upkeep + a.cav * UNITS.cav.upkeep + a.art * UNITS.art.upkeep);
export const eatsOf = a => Math.round(a.inf * UNITS.inf.grain + a.cav * UNITS.cav.grain + a.art * UNITS.art.grain);
export function grainCap(s) {
  let cap = BASE_CAP;
  for (const c of CITIES) { const st = s.cities[c.id]; if (st.owner === 'gov') cap += st.b.granary * GRANARY_CAP; }
  return cap;
}
export const budgetSaving = s => (s.difficulty === 'hard' ? 150 : BUDGET_SAVING);   // «دشوار» kept as tuned in round 3
export const courtCost = s => DIFF[s.difficulty].court - (s.reforms.budget ? budgetSaving(s) : 0);
export function unitCost(s, u) { return u === 'art' && s.reforms.arsenal ? Math.round(UNITS.art.cost * 0.6) : UNITS[u].cost; }
export function buildCost(id, b, lvl) { return BUILDINGS[b].cost[lvl]; }

// Caravanserais bring trade: an improved road adds this much a month to the bazaar at each end held by the
// government that has a bazaar (shown in roadInfo).
export const CARAVAN_TRADE = 15;
export function roadTrade(s, id, ifImproved = false) {
  const r = ROADS.find(x => x.id === id);
  if (!r || (!s.roads[id].improved && !ifImproved)) return 0;
  return [r.a, r.b].filter(n => s.cities[n].owner === 'gov' && s.cities[n].b.bazaar > 0).length * CARAVAN_TRADE;
}
export function econ(s, monthOverride) {
  const m = monthOverride || s.date.m, season = seasonOf(m);
  let tax = 0, bazaar = 0, farm = 0;
  for (const c of CITIES) {
    const st = s.cities[c.id];
    if (st.owner !== 'gov') continue;
    tax += TAX[c.tier]; bazaar += bazaarOut(c.id, st.b.bazaar); farm += farmOut(c.id, st.b.farm, season);
  }
  for (const r of ROADS) bazaar += roadTrade(s, r.id);
  let pay = 0, eat = 0, soldiers = 0, guns = 0;
  for (const a of govArmies(s)) { pay += upkeepOf(a); soldiers += men(a); guns += a.art; if (a.supplied) eat += eatsOf(a); }
  const court = courtCost(s);
  let extra = 0;
  for (const id of REFORM_IDS) if (s.reforms[id] && REFORMS[id].upkeep) extra += REFORMS[id].upkeep;
  const loan = s.flags.loanLeft > 0 ? 40 : 0;
  const goldIn = tax + bazaar, goldOut = court + pay + extra + loan;
  const cap = grainCap(s);
  const lines = [
    { fa: 'مالیات شهرها', amount: tax, kind: 'gold' },
    { fa: 'بازارها', amount: bazaar, kind: 'gold' },
    { fa: 'دربار و دیوان', amount: -court, kind: 'gold' },
    { fa: 'مواجب سپاه', amount: -pay, kind: 'gold' },
  ];
  if (extra) lines.push({ fa: 'چاپارخانه و قورخانه', amount: -extra, kind: 'gold' });
  if (loan) lines.push({ fa: 'قسط وام بازرگانان', amount: -loan, kind: 'gold' });
  const seasonFa = { spring: 'بهار', summer: 'تابستان', autumn: 'پاییز', winter: 'زمستان' }[season];
  lines.push({ fa: `کشتزارها (${seasonFa})`, amount: farm, kind: 'grain' });
  lines.push({ fa: 'جیره سپاه', amount: -eat, kind: 'grain' });
  return {
    gold: s.gold, goldIn, goldOut, goldNet: goldIn - goldOut,
    grain: s.grain, grainIn: farm, grainOut: eat, grainNet: farm - eat, grainCap: cap,
    soldiers, guns, lines, tax, bazaar, court, pay, extra, loan, season,
  };
}

export function totalMen(s) { return govArmies(s).reduce((t, a) => t + men(a), 0); }
export function heldCount(s) { return CITIES.filter(c => s.cities[c.id].owner === 'gov').length; }
export function khanOfCity(id) { return cityById[id].khan || null; }
export function khanSeatPower(s, k) {
  return sumPower(s, armiesAt(s, KHANS[k].seat, 'khan'));
}
export const ROAD_KIND_MULT = { road: 1, mountain: 1.3, desert: 1.4 };
export function roadWorkCost(r) { return Math.round((80 + 70 * r.len) * ROAD_KIND_MULT[r.kind] / 10) * 10; }
export const ALL_ROADS = ROADS;

export function isolated(s, id) {
  return !cityNeighbours(id).some(n => n !== id && (s.cities[n].owner === 'rebel' || (s.cities[n].owner === 'khan' && s.khans[s.cities[n].khan].stance === 'hostile')));
}
export function cityNeighbours(id) { return ROADS.filter(r => r.a === id || r.b === id).map(r => (r.a === id ? r.b : r.a)); }

// how much support for the revolt a besieged town loses this month, and why
export function supportDrop(s, id) {
  const bes = armiesAt(s, id, 'gov'), def = enemyArmiesAt(s, id);
  const guns = bes.reduce((t, a) => t + a.art, 0);
  const parts = [{ n: s.difficulty === 'easy' ? 4 : 3, fa: 'محاصره' }];
  if (guns >= 6) parts.push({ n: 4, fa: `${faNum(guns)} توپ` }); else if (guns >= 2) parts.push({ n: 2, fa: `${faNum(guns)} توپ` });
  if (isolated(s, id)) parts.push({ n: 3, fa: 'بی‌راه به شهرهای دیگر سالار' });
  const bm = bes.reduce((t, a) => t + men(a), 0), dm = def.reduce((t, a) => t + men(a), 0);
  if (bm >= 2 * Math.max(1, dm)) parts.push({ n: 1, fa: 'اردوی بزرگ' });
  if (s.cities[id].stores <= 2) parts.push({ n: 2, fa: 'گرسنگی' });
  return { total: parts.reduce((t, p) => t + p.n, 0), parts };
}



// Prosperity: what the Amir built. Buildings in held towns, caravanserai roads, reforms, towns won without blood.
export const PROSPERITY_LABELS = [
  { min: 70, fa: 'آباد و پررونق' }, { min: 50, fa: 'آباد' }, { min: 30, fa: 'رو به آبادانی' },
  { min: 15, fa: 'نخستین سامان' }, { min: -1, fa: 'کشوری خسته' },
];
export function prosperityOf(s) {
  let lv = 0, lvMax = 0;
  for (const c of CITIES) { const m = maxLevel(c.id) * 4; lvMax += m; if (s.cities[c.id].owner === 'gov') { const b = s.cities[c.id].b; lv += b.bazaar + b.farm + b.granary + b.barracks; } }
  const roads = Object.values(s.roads).filter(r => r.improved).length;
  const reforms = REFORM_IDS.filter(id => s.reforms[id]).length;
  const bloodless = Math.min(10, (s.stats && s.stats.bloodless) || 0);
  const parts = [
    { id: 'buildings', fa: 'بناهای شهرهای دولت', value: Math.round(50 * lv / lvMax), max: 50 },
    { id: 'roads', fa: 'راه‌های کاروانسرادار', value: Math.round(15 * roads / ROADS.length), max: 15 },
    { id: 'reforms', fa: 'اصلاحات', value: Math.round(20 * reforms / REFORM_IDS.length), max: 20 },
    { id: 'bloodless', fa: 'شهرهای گشوده بی‌خون‌ریزی', value: Math.round(15 * bloodless / 10), max: 15 },
  ];
  const score = parts.reduce((t, p) => t + p.value, 0);
  return { score, max: 100, label: PROSPERITY_LABELS.find(l => score >= l.min).fa, parts: parts.map(p => ({ id: p.id, fa: p.fa, value: p.value, max: p.max })) };
}
