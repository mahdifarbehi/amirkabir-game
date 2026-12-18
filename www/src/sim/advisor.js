// The advisors. Everything here is derived from the real state: what is wrong, why it matters, what to do,
// and whether the player is already doing it. Month reports never repeat a warning unless it got worse
// (state.seen keeps the last level of every standing issue).
// Every item has a short title (at most 4 words), a one-sentence text (at most 90 characters) for the phone,
// an optional detail with the numbers, and where possible a one-tap action with its label.
import { CITIES, KHANS, BUILDINGS, UNITS, ROADS, cityById, roadById, roadBetween } from './data.js';
import {
  DIFF, econ, govArmies, armiesAt, enemyArmiesAt, men, eatsOf, upkeepOf, unitCost, farmOut, supplyAt, supplyReach, findPath,
  etaTurns, govEnemyCity, sumPower, power, TERMS_AT, KHORASAN, maxLevel, bazaarOut, farmAvg, REFORMS, REFORM_IDS, isolated,
  supportDrop, cityNeighbours, hopCosts, roadWorkCost, GRANARY_CAP, BUDGET_SAVING, budgetSaving, wallMult, oddsOf, prosperityOf,
} from './rules.js';
import { seasonOf, FARM_SEASON } from './data.js';
import { cname, faNum, goldFa, grainFa, menFa, monthsFa, joinFa, bfa, khanFa, dateFa, ODDS_FA } from './text.js';
import { can, termsGift, termsNeed, khanGift, khanNeed } from './actions.js';
import { fieldArmy, GARRISON_ENOUGH, planText } from './ai.js';
import { sallyOf } from './battle.js';

const EAST = new Set(['shahrud', ...KHORASAN]);
const ARMY_GOAL_N = 5000;   // «دشوار»: 4,000, as tuned in round 3
const armyGoal = s => (s.difficulty === 'hard' ? 4000 : ARMY_GOAL_N);
const TREASURY_GOAL = 250;               // the budget reform alone gives about +157: it takes a bazaar too
export const mainArmy = s => govArmies(s).sort((a, b) => men(b) - men(a) || (a.id < b.id ? -1 : 1))[0] || null;
// a step the advisor may offer: allowed, and not one that leaves next month's pay short
const ok = (s, action) => { if (!action) return false; const c = can(s, action); return c.ok && !c.payShort; };
const building = (s, b) => CITIES.filter(c => s.cities[c.id].owner === 'gov' && s.cities[c.id].build && s.cities[c.id].build.b === b).map(c => c.id);
const totalEat = s => govArmies(s).reduce((t, a) => t + eatsOf(a), 0);
const totalMen = s => govArmies(s).reduce((t, a) => t + men(a), 0);
const clamp = x => Math.max(0, Math.min(1, x));
const signedFa = n => (n >= 0 ? '+' : '−') + faNum(Math.abs(n));
const sumQ = (s, f) => CITIES.reduce((t, c) => t + (s.cities[c.id].owner === 'gov' ? s.cities[c.id].queue.reduce((u, q) => u + f(q), 0) : 0), 0);
const queuedEat = s => sumQ(s, q => eatsOf({ inf: 0, cav: 0, art: 0, [q.u]: q.n }));
const queuedPay = s => sumQ(s, q => upkeepOf({ inf: 0, cav: 0, art: 0, [q.u]: q.n }));

// ---------- forecasts ----------
// Works under way finish at the end of month build.left (counted from now = 1); a planned work (mod.build) too.
function pending(s, mod) {
  const out = [];
  for (const c of CITIES) { const st = s.cities[c.id]; if (st.owner === 'gov' && st.build) out.push({ city: c.id, b: st.build.b, at: st.build.left }); }
  if (mod && mod.build) out.push(mod.build);
  return out;
}
// Grain month by month with the real seasons. runOut = the month (1 = this month's end) the stores go below zero.
export function grainRun(s, mod = {}, horizon = 6) {
  const e = econ(s), eat = e.grainOut + queuedEat(s) + (mod.eat || 0), pend = pending(s, mod);
  let g = s.grain, m = s.date.m, capped = false, low = Infinity, lowAt = 0;
  for (let k = 1; k <= horizon; k++) {
    let prod = 0, cap = e.grainCap;
    for (const c of CITIES) {
      const st = s.cities[c.id];
      if (st.owner !== 'gov') continue;
      const up = pend.filter(p => p.city === c.id && p.at <= k);
      prod += farmOut(c.id, Math.min(maxLevel(c.id), st.b.farm + up.filter(p => p.b === 'farm').length), seasonOf(m));
      cap += up.filter(p => p.b === 'granary').length * GRANARY_CAP;
    }
    g += prod - eat;
    if (g < 0) return { runOut: k, capped, eat, low: g, lowAt: k };
    if (g < low) { low = g; lowAt = k; }
    if (g > cap) { g = cap; capped = true; }
    m = (m % 12) + 1;
  }
  return { runOut: 0, capped, eat, low, lowAt };
}
// Gold month by month. runOut = the month whose pay cannot be met in full.
export function goldRun(s, mod = {}, horizon = 6) {
  const e = econ(s), pend = pending(s, mod);
  const base = e.goldNet - queuedPay(s) - (mod.pay || 0);
  let g = s.gold - (mod.cost || 0);
  for (let k = 1; k <= horizon; k++) {
    let net = base + (mod.gainAt && mod.gainAt <= k ? mod.gain : 0);
    for (const p of pend) if (p.b === 'bazaar' && p.at <= k) { const l = s.cities[p.city].b.bazaar; net += bazaarOut(p.city, l + 1) - bazaarOut(p.city, l); }
    g += net;
    if (g < 0) return { runOut: k, net: base };
  }
  return { runOut: 0, net: base };
}
const better = (a, b) => (a === 0 ? (b === 0 ? 0 : 1) : b === 0 ? -1 : Math.sign(a - b));   // runOut a vs b: 1 = a is better

// ---------- concrete fixes ----------
const buildAct = (city, b) => ({ t: 'build', city, b });
const buildLabel = (s, city, b) => `${bfa(b)} ${cname(city)}${s.cities[city].b[b] ? ` درجه ${faNum(s.cities[city].b[b] + 1)}` : ''} (${goldFa(BUILDINGS[b].cost[s.cities[city].b[b]])})`;
function canBuild(s, city, b) { const st = s.cities[city]; return st.owner === 'gov' && !st.build && st.b[b] < maxLevel(city) && ok(s, buildAct(city, b)); }

// the fix that best mends the gold forecast, if any helps
function goldFix(s, now) {
  const cands = [];
  if (ok(s, { t: 'reform', id: 'budget' })) cands.push({ label: `تنظیم دفتر مالیه (${goldFa(REFORMS.budget.cost)})`, action: { t: 'reform', id: 'budget' }, mod: { cost: REFORMS.budget.cost, gain: budgetSaving(s), gainAt: 1 } });
  for (const c of CITIES) {
    if (!canBuild(s, c.id, 'bazaar')) continue;
    const l = s.cities[c.id].b.bazaar;
    cands.push({ label: buildLabel(s, c.id, 'bazaar'), action: buildAct(c.id, 'bazaar'), mod: { cost: BUILDINGS.bazaar.cost[l], gain: bazaarOut(c.id, l + 1) - bazaarOut(c.id, l), gainAt: BUILDINGS.bazaar.turns[l] } });
  }
  let best = null;
  for (const c of cands) {
    c.run = goldRun(s, c.mod, 8).runOut;
    if (better(c.run, now) <= 0) continue;
    if (!best || better(c.run, best.run) > 0 || (c.run === best.run && c.mod.gain / c.mod.cost > best.mod.gain / best.mod.cost)) best = c;
  }
  return best;
}
// the granary or farm that best mends the grain forecast, if any helps
function grainFix(s, now) {
  let best = null;
  for (const c of CITIES) for (const b of ['granary', 'farm']) {
    if (!canBuild(s, c.id, b)) continue;
    const l = s.cities[c.id].b[b], cost = BUILDINGS[b].cost[l];
    if (goldRun(s, { cost }).runOut) continue;
    const run = grainRun(s, { build: { city: c.id, b, at: BUILDINGS[b].turns[l] } }).runOut;
    if (better(run, now) <= 0) continue;
    if (!best || better(run, best.run) > 0 || (run === best.run && cost < best.cost)) best = { run, cost, label: buildLabel(s, c.id, b), action: buildAct(c.id, b), city: c.id };
  }
  return best;
}
function granaryFixFor(s, node) {        // a held town where a granary would feed an army standing at node
  const reach = supplyReach(s);
  const out = [];
  for (const c of CITIES) {
    const st = s.cities[c.id];
    if (st.owner !== 'gov' || st.b.granary >= 1) continue;
    const p = findPath(s, 'gov', node, c.id);
    if (!p || p.blockedAt || p.cost > reach) continue;
    out.push({ city: c.id, cost: p.cost, busy: st.build });
  }
  return out.sort((a, b) => a.cost - b.cost)[0] || null;
}
function roadFixFor(s, node) {           // a road whose caravanserais would bring a granary within reach
  const reach = supplyReach(s);
  let best = null;
  for (const c of CITIES) {
    const st = s.cities[c.id];
    if (st.owner !== 'gov' || st.b.granary < 1) continue;
    const p = findPath(s, 'gov', node, c.id);
    if (!p || p.blockedAt) continue;
    const costs = hopCosts(s, p.path);
    const total = costs.reduce((t, x) => t + x, 0);
    for (let i = 0; i < costs.length && total > reach; i++) {
      const r = roadBetween(p.path[i], p.path[i + 1]);
      if (s.roads[r.id].improved) continue;
      const after = total - costs[i] + 1;
      if (after <= reach && (!best || after < best.after)) best = { road: r.id, after, busy: !!s.roads[r.id].work };
    }
  }
  return best;
}
const roadLabel = id => `کاروانسرای راه ${cname(roadById[id].a)} به ${cname(roadById[id].b)} (${goldFa(roadWorkCost(roadById[id]))})`;

// Can we afford one more batch of soldiers, in gold for ten months and in grain through the next winter?
export function recruitOk(s, city, u = 'inf') {
  const a = { inf: 0, cav: 0, art: 0, [u]: UNITS[u].batch }, cost = unitCost(s, u);
  if (!ok(s, { t: 'recruit', city, u })) return false;
  if (goldRun(s, { cost, pay: upkeepOf(a) }, 10).runOut) return false;
  if (s.gold - cost < 100) return false;
  // keep a month of rations in hand at the leanest point (the end of winter), not just above zero
  const rr = grainRun(s, { eat: eatsOf(a) }, 6);
  return !rr.runOut && rr.low >= rr.eat;
}

// What the treasury should keep back for the campaign: terms and khans' gifts cost gold.
function reserveOf(s, step) {
  const e = econ(s);
  let r = 60 + Math.max(0, -e.goldNet) * 2;
  if (['khorasan', 'isolate', 'mashhad'].includes(step)) r += 450;
  return r;
}
// «در این میان»: worthwhile things to build while the main step waits. Ordered by worth.
function meanwhile(s, step, max = 3) {
  const reserve = reserveOf(s, step), out = [];
  const add = (label, action, cost, extra) => {
    if (out.length >= max || !ok(s, action) || s.gold - cost < reserve) return;
    if (extra && goldRun(s, extra, 10).runOut) return;
    out.push({ label: `در این میان: ${label}`, action, meanwhile: true });
  };
  // reforms the Shah sees as work done (none whose price outweighs the gain in trust)
  for (const id of REFORM_IDS) {
    const r = REFORMS[id];
    if (s.reforms[id] || 3 + (r.trust || 0) < 0) continue;
    add(`${r.fa} (${goldFa(r.cost)})`, { t: 'reform', id }, r.cost, { cost: r.cost, pay: r.upkeep || 0 });
  }
  // bazaars that pay back within about a year
  const baz = [];
  for (const c of CITIES) {
    if (!canBuild(s, c.id, 'bazaar')) continue;
    const l = s.cities[c.id].b.bazaar, cost = BUILDINGS.bazaar.cost[l], gain = bazaarOut(c.id, l + 1) - bazaarOut(c.id, l);
    if (cost / gain <= 14) baz.push({ c: c.id, cost, r: gain / cost });
  }
  baz.sort((a, b) => b.r - a.r).forEach(x => add(buildLabel(s, x.c, 'bazaar'), buildAct(x.c, 'bazaar'), x.cost));
  // caravanserais on the road to Khorasan first
  const main = mainArmy(s);
  const route = findPath(s, 'gov', 'tehran', main && !s.flags.peace ? main.at : 'mashhad');
  const onRoute = new Set();
  if (route) for (let i = 0; i + 1 < route.path.length; i++) onRoute.add(roadBetween(route.path[i], route.path[i + 1]).id);
  const roads = ROADS.filter(r => !s.roads[r.id].improved && !s.roads[r.id].work).sort((a, b) => (onRoute.has(b.id) ? 1 : 0) - (onRoute.has(a.id) ? 1 : 0) || roadWorkCost(a) - roadWorkCost(b));
  for (const r of roads.slice(0, 2)) add(roadLabel(r.id), { t: 'road', road: r.id }, roadWorkCost(r));
  // a granary where grain goes to waste, then the best farm
  if (s.flags.wasted > 0) { const g = bestGranary(s); if (g) add(g.text, g.action, g.cost); }
  const f = bestFarm(s); if (f) add(f.text, f.action, f.cost);
  // any other level, cheapest first
  const rest = [];
  // (granaries come from the grain step, the army step's grain check, or wasted grain; «دشوار» keeps round 3's list)
  for (const c of CITIES) for (const b of (s.difficulty === 'hard' ? ['granary', 'farm', 'bazaar'] : ['farm', 'bazaar'])) if (canBuild(s, c.id, b)) rest.push({ c: c.id, b, cost: BUILDINGS[b].cost[s.cities[c.id].b[b]] });
  rest.sort((a, b) => a.cost - b.cost).forEach(x => add(buildLabel(s, x.c, x.b), buildAct(x.c, x.b), x.cost));
  return out;
}

// ---------- standing issues ----------
// due: the month a bad outcome lands if nothing is done (1 = this month's end); fix: { label, action } that mends it.
export function issues(s) {
  if (s.over) return [];
  const out = [], e = econ(s), d = DIFF[s.difficulty], peace = !!s.flags.peace;
  const push = i => { if (i.fix) { i.action = i.fix.action; i.label = i.fix.label; } out.push(i); };
  // treasury
  const gr = goldRun(s);
  if (gr.runOut) {
    const due = gr.runOut, lvl = due <= 1 ? 3 : due <= 3 ? 2 : 1;
    const fixing = building(s, 'bazaar'), fix = goldFix(s, due);
    push({ id: 'gold', who: 'mostowfi', tone: lvl >= 2 ? 'bad' : 'warn', lvl, prio: 70 + lvl * 8, due, fix, title: 'کسری خزانه',
      text: due <= 1 ? 'پایان همین ماه مواجب سپاه کامل داده نمی‌شود، قربان.' : `${monthsFa(due)} دیگر خزانه به مواجب سپاه نمی‌رسد، قربان.`,
      detail: `خرج ماهانه ${goldFa(Math.abs(gr.net))} ${gr.net < 0 ? 'بیش از' : 'کمتر از'} درآمد است و خزانه ${goldFa(s.gold)} دارد.${fixing.length ? ` بازار ${joinFa(fixing.map(cname))} در دست ساخت است.` : ''} ${fix ? `بهترین چاره: ${fix.label}.` : 'پولی برای ساخت نمانده؛ تا درآمد بالا برود بهتر است سرباز تازه نگیریم.'}` });
  } else if (s.gold >= 900 && s.turn >= 2 && !CITIES.some(c => s.cities[c.id].build) && !CITIES.some(c => s.cities[c.id].queue.length)) {
    const m = meanwhile(s, peace ? 'peace' : chainStep(s), 1)[0];
    push({ id: 'idle', who: 'mostowfi', tone: 'info', lvl: 1, prio: 35, title: 'پول خوابیده', fix: m && { label: m.label.replace('در این میان: ', ''), action: m.action },
      text: `خزانه ${goldFa(s.gold)} دارد و هیچ ساختی در کار نیست.`,
      detail: `پول خوابیده نه سرباز می‌شود نه غله.${m ? ` پیشنهاد من: ${m.label.replace('در این میان: ', '')}.` : ''}` });
  }
  // grain: six months ahead with the real seasons
  const rr = grainRun(s);
  if (rr.runOut) {
    const due = rr.runOut, lvl = due <= 1 ? 3 : due <= 3 ? 2 : 1, cap = e.grainCap, eat = rr.eat;
    const fixing = [...building(s, 'granary').map(id => `انبار ${cname(id)}`), ...building(s, 'farm').map(id => `کشتزار ${cname(id)}`)];
    const fix = grainFix(s, due), cold = ['autumn', 'winter'].includes(seasonOf(s.date.m));
    push({ id: 'grain', who: 'anbardar', tone: lvl >= 2 ? 'bad' : 'warn', lvl, prio: 68 + lvl * 8, due, fix, title: 'کمبود غله',
      text: due <= 1 ? 'پایان همین ماه غله سپاه تمام می‌شود، قربان.' : `${monthsFa(due)} دیگر غله سپاه تمام می‌شود، قربان.`,
      detail: `سپاه ماهی ${grainFa(eat)} می‌خورد و انبار ${grainFa(s.grain)} دارد${cold ? '؛ کشتزارها در زمستان چیزی نمی‌دهند' : ''}.${rr.capped && cap < eat * 3 ? ` انبارها روی هم فقط ${grainFa(cap)} جا دارند؛ بیش از آن هدر می‌رود.` : ''}${fixing.length ? ` ${joinFa(fixing)} در دست ساخت است.` : ''} ${fix ? `چاره: ${fix.label}.` : 'تا سپاه کوچک‌تر نشود یا شهری با کشتزار گرفته نشود، چاره‌ای نمی‌بینم.'}` });
  }
  if (s.flags.wasted > 0) {
    const g = bestGranary(s);
    push({ id: 'cap', who: 'anbardar', tone: 'info', lvl: 1, prio: 40, title: 'انبارها پر است', fix: g && { label: g.text, action: g.action },
      text: `این ماه ${grainFa(s.flags.wasted)} غله جا نشد و هدر رفت.`,
      detail: `جای انبار روی هم ${grainFa(e.grainCap)} است. هر درجه انبار ${grainFa(GRANARY_CAP)} جا می‌افزاید و غله تابستان را برای زمستان نگه می‌دارد.${g ? ` پیشنهاد من: ${g.text}.` : ''}` });
  }
  // armies out of supply
  for (const a of govArmies(s)) {
    if (a.supplied || men(a) === 0) continue;
    const gf = granaryFixFor(s, a.at), rf = gf ? null : roadFixFor(s, a.at);
    let fix = null, how;
    if (gf && gf.busy && gf.busy.b === 'granary') how = `انبار ${cname(gf.city)} در دست ساخت است؛ وقتی تمام شود آذوقه می‌رسد.`;
    else if (gf && ok(s, buildAct(gf.city, 'granary'))) { fix = { label: buildLabel(s, gf.city, 'granary'), action: buildAct(gf.city, 'granary') }; how = `انبار غله در ${cname(gf.city)} آن را به خط آذوقه وصل می‌کند.`; }
    else if (rf && rf.busy) how = `کاروانسراهای راه ${cname(roadById[rf.road].a)} به ${cname(roadById[rf.road].b)} در دست ساخت است؛ پس از آن آذوقه می‌رسد.`;
    else if (rf && ok(s, { t: 'road', road: rf.road })) { fix = { label: roadLabel(rf.road), action: { t: 'road', road: rf.road } }; how = 'کاروانسرای این راه آذوقه را به آن می‌رساند.'; }
    else how = 'تا شهری نزدیک‌تر گرفته نشود، بهتر است عقب بکشد.';
    push({ id: 'unsup_' + a.id, who: 'sardar', tone: 'bad', lvl: 2, prio: 88, due: 1, fix, title: 'سپاه بی‌آذوقه', armyId: a.id, cityId: a.at,
      text: `سپاه در ${cname(a.at)} بی‌آذوقه است و ماهی ۸٪ مردانش را از دست می‌دهد.`,
      detail: `هیچ انباری در ${faNum(supplyReach(s))} منزلی ${a.name} نیست و با ۷۰٪ توان می‌جنگد. ${how}` });
  }
  if (peace) return out.sort((a, b) => b.prio - a.prio);
  // Salar's announced plan (already reported when announced)
  if (s.ai.plan) {
    const t = planText(s);
    if (t) out.push({ id: 'threat', who: 'sardar', tone: 'warn', lvl: 1, prio: 92, title: 'حرکت سالار', text: t, detail: 'برآورد نبرد و چاره آن در گزارش ماه آمده است.', cityId: s.ai.plan.target, noReport: true });
  }
  // thinly held towns, while Salar can still strike
  const fa = fieldArmy(s);
  if (fa && d.ai !== 'none' && !(d.ai === 'once' && s.ai.used)) {
    for (const id of KHORASAN) {
      if (s.cities[id].owner !== 'gov') continue;
      const held = armiesAt(s, id, 'gov').reduce((t, a) => t + men(a), 0);
      if (held >= GARRISON_ENOUGH) continue;
      const p = findPath(s, 'rebel', fa.at, id);
      if (!p || p.blockedAt || etaTurns(s, fa, p.path) > 3) continue;
      out.push({ id: 'weak_' + id, who: 'sardar', tone: 'warn', lvl: 1, prio: 60, title: `پادگان ${cname(id)}`, cityId: id,
        text: `${cname(id)} ${held ? `فقط ${menFa(held)} سرباز دارد` : 'پادگان ندارد'} و سواران سالار نزدیک‌اند.`,
        detail: `سواران سالار در ${cname(fa.at)} هستند. ${menFa(GARRISON_ENOUGH)} پادگان آنجا بگذارید تا سالار هوس پس گرفتنش را نکند.` });
    }
  }
  // sieges
  for (const c of CITIES) {
    const st = s.cities[c.id];
    if (!st.siege) continue;
    const bes = armiesAt(s, c.id, 'gov'), def = enemyArmiesAt(s, c.id);
    const drop = supportDrop(s, c.id);
    const tn = termsNeed(s, c.id);
    if (st.support <= TERMS_AT && !tn.ok) {
      out.push({ id: 'termsmen_' + c.id, who: 'sardar', tone: 'warn', lvl: 1, prio: 74, cityId: c.id, noReport: true, title: `امان‌نامه ${cname(c.id)}`,
        text: `شهر آماده امان‌نامه است اما سپاه ما ${menFa(tn.short)} کم دارد.`,
        detail: `${cname(c.id)} به سپاهی کوچک‌تر از پادگانش تسلیم نمی‌شود: درون شهر ${menFa(tn.def)} است و دست‌کم ${menFa(tn.need)} لازم است. سرباز تازه یا ستونی دیگر به اردو بفرستید.` });
    } else if (st.support <= TERMS_AT) {
      const gift = termsGift(s, c.id);
      push({ id: 'terms_' + c.id, who: 'monshi', tone: 'good', lvl: 1, prio: 74, title: `امان‌نامه ${cname(c.id)}`, cityId: c.id, noReport: true,
        fix: bes[0] ? { label: `امان‌نامه ${cname(c.id)} (${goldFa(gift)})`, action: { t: 'siege', army: bes[0].id, mode: 'terms' } } : null,
        text: `${cname(c.id)} با ${goldFa(gift)} دروازه را می‌گشاید.`,
        detail: s.gold < gift ? `خزانه ${goldFa(gift - s.gold)} کم دارد.` : 'هر ماه صبر ارزان‌تر است، اما دیرتر.' });
    } else {
      const months = Math.ceil((st.support - TERMS_AT) / Math.max(1, drop.total));
      out.push({ id: 'siege_' + c.id, who: 'sardar', tone: 'info', lvl: 1, prio: 45, cityId: c.id, noReport: true, title: `محاصره ${cname(c.id)}`,
        text: `حدود ${monthsFa(Math.min(months, st.stores))} دیگر ${months <= st.stores ? 'امان‌نامه را می‌پذیرد' : 'از گرسنگی تسلیم می‌شود'}.`,
        detail: `ماه ${faNum(st.siege.months)} محاصره. هواداری شورش ${faNum(st.support)} است و ماهی ${faNum(drop.total)} کم می‌شود (${joinFa(drop.parts.map(p => p.fa))}).${drop.parts.length < 3 ? ' توپ بیشتر، یا گرفتن شهرهای همسایه‌اش، کار را تندتر می‌کند.' : ''}` });
    }
    if (d.sortie && def.length && sumPower(s, def) > sumPower(s, bes) * d.sortie * 0.85) {
      out.push({ id: 'sortie_' + c.id, who: 'sardar', tone: 'warn', lvl: 1, prio: 82, cityId: c.id, title: 'خطر بیرون‌زدن پادگان',
        text: `پادگان ${cname(c.id)} نزدیک است از اردوی ما قوی‌تر شود.`,
        detail: 'اگر ضعیف بمانیم، بیرون می‌زنند. اردو را پر کنید یا کنار بکشید.' });
    }
  }
  // khans
  for (const k in KHANS) {
    if (s.khans[k].stance === 'gov') continue;
    const need = khanNeed(s, k), gift = khanGift(s, k);
    if (!need.ok || (k === 'bojnurd' && s.flags.jafarRefused)) continue;
    push({ id: 'khan_' + k, who: 'monshi', tone: s.gold >= gift ? 'good' : 'info', lvl: 1, prio: 72, cityId: KHANS[k].seat, title: `بیعت ${khanFa(k)}`,
      fix: { label: `پیشکش برای ${khanFa(k)} (${goldFa(gift)})`, action: { t: 'khan', khan: k } },
      text: `${khanFa(k)} با پیشکش ${goldFa(gift)} بیعت می‌کند.`,
      detail: `سپاه ما در ${cname(need.at)} است و خان حساب کار را کرده. شهرهایش بی‌خون‌ریزی به دولت می‌پیوندند.${s.gold < gift ? ` خزانه ${goldFa(gift - s.gold)} کم دارد.` : ''}${DIFF[s.difficulty].giftRise ? ' هر ماه که سالار بماند، بهای خان‌ها بالاتر می‌رود.' : ''}` });
  }
  // trust and the clock: warn well before either ending
  if (s.cities.mashhad.owner === 'rebel') {
    const drift = s.turn >= d.driftFrom ? d.drift : 0;
    const monthsToZero = drift > 0 ? Math.floor(s.trust / drift) : 99;
    if (s.trust < 40 || monthsToZero <= 9) {
      const lvl = s.trust < 12 || monthsToZero <= 3 ? 3 : s.trust < 25 || monthsToZero <= 6 ? 2 : 1;
      push({ id: 'trust', who: 'monshi', tone: lvl >= 2 ? 'bad' : 'warn', lvl, prio: 66 + lvl * 9, due: monthsToZero, fix: trustFix(s), title: 'اعتماد شاه',
        text: drift ? `اعتماد شاه ${faNum(s.trust)} است و ماهی ${faNum(drift)} کم می‌شود، جناب امیر.` : `اعتماد شاه به ${faNum(s.trust)} رسیده است، جناب امیر.`,
        detail: `${drift ? `اگر همین بماند، حدود ${monthsFa(monthsToZero)} دیگر برکنار می‌شوید. ` : ''}گرفتن شهر، بیعت خان‌ها، پیروزی در نبرد و اصلاحات آن را بالا می‌برد؛ شکست و مواجب عقب‌افتاده پایینش می‌آورد.` });
    }
    const left = s.maxTurns - s.turn + 1;
    const need = monthsNeeded(s);
    if (left <= need + 4) {
      const lvl = left <= 3 ? 3 : left <= need + 1 ? 2 : 1;
      push({ id: 'clock', who: 'monshi', tone: lvl >= 2 ? 'bad' : 'warn', lvl, prio: 67 + lvl * 9, due: left - need, fix: clockFix(s), title: 'زمان تنگ است',
        text: `${monthsFa(left)} به پایان مهلت شاه مانده و دست‌کم ${monthsFa(need)} کار داریم.`,
        detail: `اگر مشهد تا پایان مهلت گشوده نشود، برکنار می‌شوید. ${clockAdvice(s)}` });
    }
  }
  // the barracks stand idle while the current step still needs men
  const army = totalMen(s);
  if (chainStep(s) === 'army' && army < armyGoal(s) && !s.cities.tehran.queue.length && recruitOk(s, 'tehran')) {
    push({ id: 'barracks', who: 'sardar', tone: 'info', lvl: 1, prio: 30, cool: 4, title: 'سربازخانه بیکار', cityId: 'tehran',
      fix: { label: `۵۰۰ پیاده در تهران (${goldFa(unitCost(s, 'inf'))})`, action: { t: 'recruit', city: 'tehran', u: 'inf' } },
      text: `سپاه ${menFa(army)} است و سربازخانه تهران این ماه بیکار است.`,
      detail: `برای خراسان دست‌کم ${menFa(armyGoal(s))} لازم داریم؛ خزانه و انبار یک دسته دیگر را برمی‌تابند.` });
  }
  // winter is coming
  if (s.date.m === 9 && totalEat(s) > 0) {
    const months = Math.floor(s.grain / Math.max(1, totalEat(s)));
    out.push({ id: 'winter_' + s.date.y, who: 'anbardar', tone: months >= 3 ? 'info' : 'warn', lvl: 1, prio: months >= 3 ? 38 : 64, title: 'زمستان در راه است',
      text: months >= 3 ? 'غله انبارها برای سه ماه زمستان بس است.' : `غله انبارها فقط ${monthsFa(months)} زمستان را بس است.`,
      detail: `از دی تا اسفند کشتزارها چیزی نمی‌دهند. انبار ${grainFa(s.grain)} دارد و سپاه ماهی ${grainFa(totalEat(s))} می‌خورد.` });
  }
  return out.sort((a, b) => b.prio - a.prio);
}

function trustFix(s) {
  for (const k in KHANS) if (s.khans[k].stance !== 'gov' && khanNeed(s, k).ok && ok(s, { t: 'khan', khan: k })) return { label: `پیشکش برای ${khanFa(k)} (${goldFa(khanGift(s, k))})`, action: { t: 'khan', khan: k } };
  for (const c of CITIES) {
    const st = s.cities[c.id], bes = armiesAt(s, c.id, 'gov')[0];
    if (st.siege && bes && ok(s, { t: 'siege', army: bes.id, mode: 'terms' })) return { label: `امان‌نامه ${c.fa} (${goldFa(termsGift(s, c.id))})`, action: { t: 'siege', army: bes.id, mode: 'terms' } };
  }
  const r = REFORM_IDS.filter(id => !s.reforms[id] && 3 + (REFORMS[id].trust || 0) > 0 && ok(s, { t: 'reform', id }) && !goldRun(s, { cost: REFORMS[id].cost, pay: REFORMS[id].upkeep || 0 }, 6).runOut)
    .sort((a, b) => (3 + (REFORMS[b].trust || 0)) - (3 + (REFORMS[a].trust || 0)))[0];
  return r ? { label: `${REFORMS[r].fa} (${goldFa(REFORMS[r].cost)})`, action: { t: 'reform', id: r } } : null;
}
function clockFix(s) {
  const m = s.cities.mashhad, main = mainArmy(s);
  if (!main) return null;
  const bes = armiesAt(s, 'mashhad', 'gov');
  if (m.siege && bes[0]) {
    if (ok(s, { t: 'siege', army: bes[0].id, mode: 'terms' })) return { label: `امان‌نامه مشهد (${goldFa(termsGift(s, 'mashhad'))})`, action: { t: 'siege', army: bes[0].id, mode: 'terms' } };
    const guns = bes.reduce((t, x) => t + x.art, 0);
    const odds = oddsOf(sumPower(s, bes, { assault: true }) / Math.max(1, sumPower(s, enemyArmiesAt(s, 'mashhad')) * wallMult(s, 'mashhad', guns)));
    if ((odds === 'good' || odds === 'crushing') && m.siege.mode !== 'assault') return { label: `یورش به مشهد (برآورد: ${ODDS_FA[odds]})`, action: { t: 'siege', army: bes[0].id, mode: 'assault' } };
    return null;
  }
  if (!main.dest && !s.cities[main.at].siege && ok(s, { t: 'move', army: main.id, to: 'mashhad' })) {
    const p = findPath(s, 'gov', main.at, 'mashhad');
    if (p && !strongEnough(s, main, p.blockedAt || 'mashhad')) return null;      // never into a sally it would lose
    return { label: `${main.name} رو به مشهد`, action: { t: 'move', army: main.id, to: 'mashhad' } };
  }
  return null;
}

function bestGranary(s) {
  const prefer = ['shahrud', 'sabzevar', 'damghan', 'semnan', 'nishapur', 'jajarm', 'bojnurd', 'astarabad', 'tehran', 'quchan', 'mashhad', 'torshiz', 'torbat'];
  for (const id of prefer) {
    if (!canBuild(s, id, 'granary')) continue;
    return { text: buildLabel(s, id, 'granary'), action: buildAct(id, 'granary'), cost: BUILDINGS.granary.cost[s.cities[id].b.granary] };
  }
  return null;
}
function bestFarm(s) {
  let best = null;
  for (const c of CITIES) {
    if (!canBuild(s, c.id, 'farm')) continue;
    const st = s.cities[c.id];
    const gain = farmAvg(c.id, st.b.farm + 1) - farmAvg(c.id, st.b.farm), cost = BUILDINGS.farm.cost[st.b.farm];
    if (!best || gain / cost > best.r) best = { r: gain / cost, cost, text: buildLabel(s, c.id, 'farm'), action: buildAct(c.id, 'farm') };
  }
  return best;
}

// rough months still needed to take Mashhad, from where things stand
export function monthsNeeded(s) {
  const m = s.cities.mashhad;
  if (m.owner === 'gov') return 0;
  const a = mainArmy(s);
  let walk = 6;
  if (a) { const p = findPath(s, 'gov', a.at, 'mashhad'); if (p) walk = etaTurns(s, a, p.path); }
  const sieging = m.siege ? 0 : 1;
  const drop = m.siege ? supportDrop(s, 'mashhad').total : 7;
  const siege = Math.min(m.stores, Math.ceil(Math.max(0, m.support - TERMS_AT) / Math.max(1, drop)));
  const armyGap = totalMen(s) < armyGoal(s) ? 3 : 0;
  const towns = ['sabzevar', 'nishapur'].filter(id => s.cities[id].owner !== 'gov').length * 2;
  return Math.max(1, (m.siege ? 0 : walk + sieging) + siege + armyGap + (m.siege ? 0 : towns));
}
function clockAdvice(s) {
  const m = s.cities.mashhad;
  if (m.siege) return m.support <= TERMS_AT ? 'امان‌نامه همین حالا ممکن است.' : 'محاصره را باید تنگ‌تر کرد: توپ بیشتر و بستن راه مشهد به شهرهای دیگر سالار؛ یا اگر برتری داریم، یورش.';
  return 'وقت ساختن تمام است؛ سپاه باید مستقیم رو به مشهد برود و در راه فقط شهری را بگیرد که سر راه است.';
}

// ---------- the current objective ----------
// The chain: money, then winter stores, then the army those can feed, then the base, the province and the city.
// The opening tells one story: money, then the army it pays for, then the stores that army needs for next winter.
const STEPS = ['treasury', 'army', 'grain', 'shahrud', 'khorasan', 'isolate', 'mashhad'];
// «دشوار» keeps its round-3 order and treasury goal (stores before the army: less margin there)
const STEPS_HARD = ['treasury', 'grain', 'army', 'shahrud', 'khorasan', 'isolate', 'mashhad'];
const stepsOf = s => (s.difficulty === 'hard' ? STEPS_HARD : STEPS);
const treasuryGoal = s => (s.difficulty === 'hard' ? 200 : TREASURY_GOAL);
function stepDone(s, id) {
  const e = econ(s);
  switch (id) {
    case 'treasury': return treasuryNet(s) >= treasuryGoal(s);
    case 'army': return totalMen(s) >= armyGoal(s);
    case 'grain': return e.grainCap >= Math.max(1500, totalEat(s) * 3);
    case 'shahrud': return s.cities.shahrud.owner === 'gov' && s.cities.shahrud.b.granary >= 1 && govArmies(s).some(a => EAST.has(a.at) && men(a) >= 3000);
    case 'khorasan': return ['sabzevar', 'jajarm', 'bojnurd', 'quchan', 'nishapur'].some(id => s.cities[id].owner === 'gov');
    case 'isolate': return isolated(s, 'mashhad') || s.cities.mashhad.support <= 50;
    case 'mashhad': return s.cities.mashhad.owner === 'gov';
    default: return false;
  }
}
// monthly net with the bazaars and the budget reform already under way counted in
function treasuryNet(s) {
  let n = econ(s).goldNet;
  for (const c of CITIES) { const b = s.cities[c.id].build; if (b && b.b === 'bazaar' && s.cities[c.id].owner === 'gov') n += bazaarOut(c.id, s.cities[c.id].b.bazaar + 1) - bazaarOut(c.id, s.cities[c.id].b.bazaar); }
  return n;
}
function chainStep(s) {
  const done = s.flags.objDone || [];
  return stepsOf(s).find(x => !done.includes(x) && !stepDone(s, x)) || 'mashhad';
}
export function updateObjectives(s, ctx) {
  const done = s.flags.objDone || (s.flags.objDone = []);
  let fresh = null;
  for (const id of stepsOf(s)) if (!done.includes(id) && stepDone(s, id)) { done.push(id); fresh = id; }
  if (fresh && ctx && fresh !== 'mashhad' && !s.flags.peace) {
    const next = chainObjective(s);
    ctx.notes.push({ who: 'monshi', tone: 'good', title: 'گامی برداشته شد', prio: 50,
      text: `«${TITLES[fresh]}» انجام شد؛ گام بعد «${next.title}» است.`, detail: next.why });
  }
}
const TITLES = {
  treasury: 'سامان دادن خزانه', grain: 'انبار برای زمستان', army: 'سپاهی برای خراسان', shahrud: 'پایگاه شاهرود',
  khorasan: 'گام نهادن در خراسان', isolate: 'تنها کردن مشهد', mashhad: 'گشودن مشهد', peace: 'آبادانی کشور',
};
const URGENT_TITLES = { gold: 'نخست: مواجب سپاه', grain: 'نخست: غله سپاه', trust: 'نخست: اعتماد شاه', clock: 'نخست: شتاب به مشهد', unsup: 'نخست: آذوقه سپاه' };

// A bad outcome within three months (or a grain or money gap within six that a work started now still mends)
// comes before the chain: its remedy becomes the first suggestion.
function urgentIssue(s) {
  for (const i of issues(s)) {
    if (!i.fix || !ok(s, i.fix.action)) continue;
    const kind = i.id.startsWith('unsup_') ? 'unsup' : i.id;
    if (!URGENT_TITLES[kind]) continue;
    const horizon = kind === 'gold' || kind === 'grain' ? 6 : 3;
    if (i.tone === 'bad' || (i.due !== undefined && i.due <= horizon)) return { ...i, kind };
  }
  return null;
}

export function objective(s) {
  const chain = chainObjective(s);
  if (s.flags.peace) return chain;
  const u = urgentIssue(s);
  if (!u) return chain;
  const out = { id: 'urgent', urgent: u.id, step: chain.id, next: chain.title, title: URGENT_TITLES[u.kind], why: u.text, blockers: [u.detail],
    progress: chain.progress, done: chain.done, suggest: [{ label: u.fix.label, action: u.fix.action }], cityId: u.cityId || chain.cityId };
  for (const x of chain.suggest) {
    if (out.suggest.length >= 3) break;
    if (!x.action || x.action.t === 'recruit' || JSON.stringify(x.action) === JSON.stringify(u.fix.action)) continue;
    out.suggest.push(x);
  }
  return out;
}

// Is the army big enough to sit before this town without its garrison coming out on top?
// Is the army big enough to sit before this town: no sally it would lose, and no garrison stronger than it?
function strongEnough(s, a, town) {
  const d = DIFF[s.difficulty], def = enemyArmiesAt(s, town);
  if (!def.length) return true;
  const bes = armiesAt(s, a.at, 'gov'), ours = sumPower(s, bes, { supplied: true });
  const sally = sallyOf(s, town, bes, 'arrive') || sallyOf(s, town, bes, 'month');
  if (sally && sumPower(s, sally.who) * 1.1 > ours) return false;
  return !d.sortie || sumPower(s, def) <= ours * d.sortie * 0.9;
}
// more men for the main army: columns join it, the barracks fill
function reinforce(s, main, sug) {
  for (const a of govArmies(s)) if (a.id !== main.id && a.at === main.at && !a.dest) sug(`یکی کردن ${a.name} با ${main.name}`, { t: 'merge', army: a.id, into: main.id });
  for (const a of govArmies(s)) if (a.id !== main.id && !a.dest && a.at !== main.at && men(a) >= 400 && !KHORASAN.includes(a.at)) sug(`${a.name} به ${main.name} بپیوندد`, { t: 'move', army: a.id, to: main.at });
  for (const c of CITIES) if (s.cities[c.id].owner === 'gov' && s.cities[c.id].b.barracks > 0 && recruitOk(s, c.id)) sug(`۵۰۰ پیاده در ${c.fa} (${goldFa(unitCost(s, 'inf'))})`, { t: 'recruit', city: c.id, u: 'inf' });
}
// A town out of supply: the granary (in a town we hold) that would bring it within reach, if any.
function depotFor(s, town) {
  if (supplyAt(s, town).ok) return null;
  const near = CITIES.filter(c => s.cities[c.id].owner === 'gov' && s.cities[c.id].b.granary === 0)
    .map(c => ({ id: c.id, p: findPath(s, 'gov', c.id, town) })).filter(x => x.p).sort((a, b) => a.p.cost - b.p.cost);
  for (const { id } of near) {
    const st = s.cities[id];
    if (st.build && st.build.b === 'granary') return { id, building: true };
    st.b.granary = 1; const okThere = supplyAt(s, town).ok; st.b.granary = 0;
    if (okThere && canBuild(s, id, 'granary')) return { id, label: buildLabel(s, id, 'granary'), action: buildAct(id, 'granary') };
  }
  return null;
}
// the move to a town, or what it takes first
function marchOn(s, out, main, town, label, sug) {
  const p = findPath(s, 'gov', main.at, town), dest = town;
  if (p && p.blockedAt) town = p.blockedAt;                         // the town on the way is the one that sallies
  const dep = depotFor(s, town);
  if (dep) {                                                        // captured towns' granaries are bare: a depot first
    out.blockers.push(dep.building ? `انبار ${cname(dep.id)} در دست ساخت است؛ بی آن، سپاه در ${cname(town)} بی‌آذوقه می‌ماند.`
      : `${cname(town)} بیرون از خط آذوقه است؛ نخست انباری در ${cname(dep.id)} بسازید، وگرنه سپاه ماهی ۸٪ از دست می‌دهد.`);
    if (!dep.building) sug(dep.label, dep.action); else reinforce(s, main, sug);
    return;
  }
  if (strongEnough(s, main, town)) { sug(label, { t: 'move', army: main.id, to: dest }); return; }
  const def = enemyArmiesAt(s, town).reduce((t, a) => ({ inf: t.inf + a.inf, cav: t.cav + a.cav }), { inf: 0, cav: 0 });
  out.blockers.push(`درون ${cname(town)} ${menFa(def.inf + def.cav)} است و پیش از محاصره، سپاه بزرگ‌تری لازم است؛ وگرنه بیرون می‌زنند.`);
  reinforce(s, main, sug);
}

// Something the main step wants that cannot be tapped now: a march already under way, or a spend the treasury
// cannot carry yet (with the exact gap and when it closes). null when the action can simply be offered or refused.
const NOTHING = { label: 'این ماه کاری نیست؛ ماه بعد را بزنید', action: null, wait: true };
function waitItem(s, label, action) {
  const a = action.army && s.armies[action.army];
  if (action.t === 'move' && a && a.dest === action.to) {
    let eta = 1;
    try { eta = Math.max(1, etaTurns(s, a, [a.at, ...(a.path || [])], a.prog || 0)); } catch (e) { eta = 1; }
    return { label: `${a.name} در راه ${cname(action.to)} است؛ ${monthsFa(eta)} دیگر می‌رسد`, action: null, wait: true };
  }
  const c = can(s, action);
  const gap = c.ok ? c.payShort : c.gold;
  if (!gap) return null;
  const net = econ(s).goldNet, m = net > 0 ? Math.ceil(gap / net) : 0;
  const when = net <= 0 ? 'با درآمد کنونی نمی‌رسد' : m <= 1 ? 'ماه بعد می‌شود' : `حدود ${monthsFa(m)} دیگر می‌شود`;
  return { label: `${label}: ${goldFa(gap)} کم است؛ ${when}`, action: null, wait: true };
}

function chainObjective(s) {
  if (s.flags.peace) {
    const p = prosperityOf(s);
    const out = { id: 'peace', title: TITLES.peace, why: 'جنگ پایان یافته است. هر بازار و انبار و کاروانسرا و هر اصلاح، کشور را آبادتر می‌کند.',
      blockers: [`آبادانی: ${p.label} (${faNum(p.score)} از ${faNum(100)}).`], progress: p.score / 100, done: [...stepsOf(s)], suggest: [], cityId: 'tehran' };
    out.suggest = meanwhile(s, 'peace', 3).map(x => ({ label: x.label.replace('در این میان: ', ''), action: x.action }));
    if (!out.suggest.length) out.suggest.push(NOTHING);
    return out;
  }
  const done = stepsOf(s).filter(id => (s.flags.objDone || []).includes(id) || stepDone(s, id));
  const id = stepsOf(s).find(x => !done.includes(x)) || 'mashhad';
  const e = econ(s), army = totalMen(s), main = mainArmy(s);
  const out = { id, title: TITLES[id], why: '', blockers: [], progress: 0, done, suggest: [] };
  const waits = [];
  const sug = (label, action) => {
    if (out.suggest.some(x => JSON.stringify(x.action) === JSON.stringify(action))) return;
    const w = waitItem(s, label, action);
    if (w) { if (!waits.some(x => x.label === w.label)) waits.push(w); return; }
    if (ok(s, action)) out.suggest.push({ label, action });
  };
  switch (id) {
    case 'treasury': {
      out.why = 'بی‌پول نه سرباز می‌شود گرفت نه انبار ساخت. هر ۵۰۰ سرباز پیاده ماهی ۲۰ تومان مواجب می‌خواهد؛ پیش از سپاه، درآمدی پایدار لازم است.';
      out.progress = clamp(treasuryNet(s) / treasuryGoal(s));
      out.blockers.push(`درآمد خالص ماهانه ${signedFa(e.goldNet)} تومان است؛ برای سپاهی که لازم داریم دست‌کم +${faNum(treasuryGoal(s))} می‌خواهیم.`);
      if (building(s, 'bazaar').length) out.blockers.push(`بازار ${joinFa(building(s, 'bazaar').map(cname))} در دست ساخت است.`);
      const fixes = [];
      if (ok(s, { t: 'reform', id: 'budget' })) fixes.push({ r: budgetSaving(s) / REFORMS.budget.cost, label: `تنظیم دفتر مالیه (${goldFa(REFORMS.budget.cost)}، ماهی +${faNum(budgetSaving(s))})`, action: { t: 'reform', id: 'budget' } });
      for (const c of CITIES) {
        if (!canBuild(s, c.id, 'bazaar')) continue;
        const l = s.cities[c.id].b.bazaar, gain = bazaarOut(c.id, l + 1) - bazaarOut(c.id, l), cost = BUILDINGS.bazaar.cost[l];
        fixes.push({ r: gain / cost, label: `بازار ${c.fa} (${goldFa(cost)}، ماهی +${faNum(gain)})`, action: buildAct(c.id, 'bazaar') });
      }
      fixes.sort((a, b) => b.r - a.r).slice(0, 3).forEach(f => sug(f.label, f.action));
      break;
    }
    case 'grain': {
      const cap = e.grainCap, need = Math.max(1500, totalEat(s) * 3);
      out.why = 'از دی تا اسفند کشتزارها چیزی نمی‌دهند. انبارها باید دست‌کم سه ماه جیره سپاهی را که می‌خواهیم جا بدهند، وگرنه غله تابستان هدر می‌رود و زمستان سرباز گرسنه می‌ماند.';
      out.progress = clamp(cap / need);
      out.blockers.push(`جای انبار ${grainFa(cap)} است؛ برای سه ماه جیره ${grainFa(need)} لازم است.`);
      if (building(s, 'granary').length) out.blockers.push(`انبار ${joinFa(building(s, 'granary').map(cname))} در دست ساخت است.`);
      const g = bestGranary(s); if (g) sug(g.text, g.action);
      for (const c of ['damghan', 'semnan', 'shahrud', 'astarabad', 'tehran']) if (canBuild(s, c, 'granary')) sug(buildLabel(s, c, 'granary'), buildAct(c, 'granary'));
      break;
    }
    case 'army': {
      out.why = 'سالار در خراسان پادگان و سوار دارد. با کمتر از این شمار، نه محاصره دوام می‌آورد نه شهری پس گرفته می‌شود. سپاهی آمیخته بهتر است: بیشتر پیاده، کمی سواره برای دیده‌بانی و دنبال کردن گریختگان، و پیش از شهرهای دیواردار توپ.';
      out.progress = clamp(army / armyGoal(s));
      out.blockers.push(`سپاه ${menFa(army)} است؛ ${menFa(armyGoal(s))} لازم است.`);
      const bar = CITIES.filter(c => s.cities[c.id].owner === 'gov' && s.cities[c.id].b.barracks > 0);
      out.blockers.push(`سربازخانه: ${joinFa(bar.map(c => `${c.fa} (درجه ${faNum(s.cities[c.id].b.barracks)})`))}؛ هر درجه ماهی یک دسته.`);
      const fits = bar.filter(c => recruitOk(s, c.id));
      const all = govArmies(s).reduce((t, a) => ({ cav: t.cav + a.cav, art: t.art + a.art }), { cav: 0, art: 0 });
      // a mixed army: about one man in eight a rider, and four guns or more for the walls
      const cavAt = fits.find(c => s.cities[c.id].b.barracks >= 2), artAt = fits.find(c => s.cities[c.id].b.barracks >= 3);
      if (cavAt && all.cav < army / 8) sug(`۳۰۰ سوار در ${cavAt.fa} (${goldFa(unitCost(s, 'cav'))})`, { t: 'recruit', city: cavAt.id, u: 'cav' });
      if (artAt && all.art < 4) sug(`توپ در ${artAt.fa} (${goldFa(unitCost(s, 'art'))})`, { t: 'recruit', city: artAt.id, u: 'art' });
      for (const c of fits) sug(`۵۰۰ پیاده در ${c.fa} (${goldFa(unitCost(s, 'inf'))})`, { t: 'recruit', city: c.id, u: 'inf' });
      if (!fits.length && bar.some(c => ok(s, { t: 'recruit', city: c.id, u: 'inf' }))) {
        // what stops one more batch: name it and offer its fix
        const probe = { inf: UNITS.inf.batch, cav: 0, art: 0 }, pr = grainRun(s, { eat: eatsOf(probe) });
        if (pr.runOut || pr.low < pr.eat) {
          out.blockers.push('انبار تا بهار نمی‌کشد: با دسته‌ای دیگر، پایان زمستان کمتر از یک ماه جیره می‌ماند؛ نخست انبار یا کشتزار.');
          const f = grainFix(s, pr.runOut || pr.lowAt) || bestGranary(s);
          if (f) sug(f.label || f.text, f.action);
        } else {
          out.blockers.push('خزانه مواجب دسته‌ای دیگر را دیرزمانی برنمی‌تابد؛ نخست درآمد بیشتر.');
          const f = goldFix(s, goldRun(s, { cost: unitCost(s, 'inf'), pay: upkeepOf(probe) }, 10).runOut || 99);
          if (f) sug(f.label, f.action);
        }
      }
      if (s.cities.tehran.b.barracks < 2) sug(`سربازخانه تهران درجه ۲ (${goldFa(BUILDINGS.barracks.cost[1])})`, buildAct('tehran', 'barracks'));
      if (s.cities.shahrud.b.barracks < 1) sug(`سربازخانه شاهرود (${goldFa(BUILDINGS.barracks.cost[0])})`, buildAct('shahrud', 'barracks'));
      break;
    }
    case 'shahrud': {
      out.why = 'شاهرود دروازه خراسان است. انباری آنجا آذوقه را تا سبزوار و جاجرم می‌رساند و سپاه از آنجا به هر دو راه می‌رسد.';
      const hasG = s.cities.shahrud.b.granary >= 1, there = govArmies(s).some(a => EAST.has(a.at) && men(a) >= 3000);
      out.progress = (hasG ? 0.5 : 0) + (there ? 0.5 : 0);
      if (!hasG) out.blockers.push(s.cities.shahrud.build && s.cities.shahrud.build.b === 'granary' ? `انبار شاهرود در دست ساخت است (${monthsFa(s.cities.shahrud.build.left)}).` : 'شاهرود هنوز انبار غله ندارد.');
      if (!hasG) sug(`انبار شاهرود (${goldFa(BUILDINGS.granary.cost[0])})`, buildAct('shahrud', 'granary'));
      if (!there && main) {
        const p = findPath(s, 'gov', main.at, 'shahrud');
        out.blockers.push(main.dest ? `${main.name} در راه است.` : `${main.name} در ${cname(main.at)} است؛ ${p ? monthsFa(etaTurns(s, main, p.path)) : ''} راه تا شاهرود.`);
        if (men(main) < 3000) out.blockers.push(`برای پایگاه، سپاهی دست‌کم ${menFa(3000)} لازم است.`);
        // the other columns join the main army first
        for (const a of govArmies(s)) if (a.id !== main.id && !a.dest && a.at !== main.at && men(a) >= 400 && !EAST.has(a.at)) sug(`${a.name} به ${main.name} بپیوندد`, { t: 'move', army: a.id, to: main.at });
        for (const a of govArmies(s)) if (a.id !== main.id && a.at === main.at && !a.dest) sug(`یکی کردن ${a.name} با ${main.name}`, { t: 'merge', army: a.id, into: main.id });
        if (!main.dest) sug(`${main.name} رو به شاهرود`, { t: 'move', army: main.id, to: 'shahrud' });
      }
      break;
    }
    case 'khorasan': {
      out.why = 'دو راه به مشهد هست: راه بزرگ از سبزوار و نیشابور، و راه شمالی از جاجرم و بجنورد و قوچان. هر شهری که گرفته شود، هواداری سالار را در مشهد کم می‌کند.';
      const s1 = s.cities.sabzevar;
      out.progress = s1.siege ? clamp(1 - (s1.support - TERMS_AT) / 40) * 0.8 : 0.1;
      if (s1.siege) out.blockers.push(`سبزوار در محاصره است؛ هواداری ${faNum(s1.support)}.`);
      else out.blockers.push('سبزوار و جاجرم هنوز در دست دشمن‌اند.');
      for (const k of ['quchan', 'bojnurd']) if (s.khans[k].stance !== 'gov') sug(`پیشکش برای ${khanFa(k)} (${goldFa(khanGift(s, k))})`, { t: 'khan', khan: k });
      const bes = armiesAt(s, 'sabzevar', 'gov')[0];
      if (bes && s1.siege && !termsNeed(s, 'sabzevar').ok) {
        out.blockers.push(`امان‌نامه سبزوار سپاهی دست‌کم ${menFa(termsNeed(s, 'sabzevar').need)} می‌خواهد.`);
        reinforce(s, bes, sug);
      }
      if (bes && s1.support <= TERMS_AT) sug(`امان‌نامه سبزوار (${goldFa(termsGift(s, 'sabzevar'))})`, { t: 'siege', army: bes.id, mode: 'terms' });
      if (main && !main.dest && !s1.siege && !s.cities[main.at].siege) {
        marchOn(s, out, main, 'sabzevar', `${main.name} رو به سبزوار (راه بزرگ)`, sug);
        marchOn(s, out, main, 'jajarm', `${main.name} رو به جاجرم (راه شمالی)`, sug);
      }
      break;
    }
    case 'isolate': {
      out.why = 'شهری که راهش به شهرهای دیگر سالار بسته باشد زودتر دل می‌بازد: در محاصره، هواداری‌اش ماهی ۳ واحد تندتر پایین می‌آید. هواداری ۵۰ و کمتر هم بس است.';
      const links = cityNeighbours('mashhad').filter(n => s.cities[n].owner === 'rebel' || (s.cities[n].owner === 'khan' && s.khans[s.cities[n].khan].stance === 'hostile'));
      out.progress = clamp(1 - links.length / 3) * 0.7 + clamp((80 - s.cities.mashhad.support) / 30) * 0.3;
      out.blockers.push(`مشهد هنوز به ${joinFa(links.map(cname))} راه دارد.`);
      out.blockers.push(`هواداری سالار در مشهد ${faNum(s.cities.mashhad.support)} است.`);
      for (const c of CITIES) {
        const bes = armiesAt(s, c.id, 'gov')[0];
        if (s.cities[c.id].siege && bes && s.cities[c.id].support <= TERMS_AT) sug(`امان‌نامه ${c.fa} (${goldFa(termsGift(s, c.id))})`, { t: 'siege', army: bes.id, mode: 'terms' });
      }
      for (const n of links) {
        if (s.cities[n].owner === 'khan') sug(`پیشکش برای ${khanFa(s.cities[n].khan)} (${goldFa(khanGift(s, s.cities[n].khan))})`, { t: 'khan', khan: s.cities[n].khan });
        else if (main && !main.dest && !s.cities[n].siege && !s.cities[main.at].siege) marchOn(s, out, main, n, `${main.name} رو به ${cname(n)}`, sug);
      }
      break;
    }
    case 'mashhad': {
      const m = s.cities.mashhad;
      out.why = 'مشهد پایگاه سالار است. در تاریخ شهر از درون گشوده شد، وقتی مردم و یاران سالار از او بریدند. محاصره و صبر راه اصلی است؛ یورش راه تند و خونین.';
      out.progress = m.siege ? clamp(0.5 + (80 - m.support) / 80) : 0.3;
      if (!m.siege) out.blockers.push('مشهد هنوز در محاصره نیست.');
      else out.blockers.push(m.support <= TERMS_AT ? `امان‌نامه ممکن است: ${goldFa(termsGift(s, 'mashhad'))}.` : `هواداری ${faNum(m.support)}؛ امان‌نامه از ${faNum(TERMS_AT)} و کمتر. انبار شهر ${monthsFa(m.stores)} دارد.`);
      const bes = armiesAt(s, 'mashhad', 'gov')[0];
      if (bes && m.siege && !termsNeed(s, 'mashhad').ok) {
        const tn = termsNeed(s, 'mashhad');
        out.blockers.push(`امان‌نامه سپاهی دست‌کم ${menFa(tn.need)} می‌خواهد؛ ${menFa(tn.short)} کم داریم.`);
        reinforce(s, bes, sug);
      }
      if (bes && m.support <= TERMS_AT) sug(`امان‌نامه مشهد (${goldFa(termsGift(s, 'mashhad'))})`, { t: 'siege', army: bes.id, mode: 'terms' });
      if (main && !m.siege && !main.dest && !s.cities[main.at].siege) marchOn(s, out, main, 'mashhad', `${main.name} رو به مشهد`, sug);
      break;
    }
  }
  // the main step, then up to two affordable things to build «در این میان» (2-4 good actions most months), then what
  // the main step waits for (not tappable: action null, wait true), so the list is never empty
  out.suggest = out.suggest.slice(0, 2);
  out.suggest.push(...meanwhile(s, id, 2).filter(x => !out.suggest.some(y => JSON.stringify(y.action) === JSON.stringify(x.action))));
  out.suggest.push(...waits.slice(0, 2));
  if (!out.suggest.length) out.suggest.push(NOTHING);
  out.cityId = { treasury: 'tehran', army: 'tehran', grain: 'shahrud', shahrud: 'shahrud', khorasan: 'sabzevar', isolate: 'mashhad', mashhad: 'mashhad' }[id];
  return out;
}

export function advice(s) {
  return issues(s).map(i => {
    const o = { id: i.id, who: i.who, tone: i.tone, title: i.title, text: i.text };
    if (i.detail) o.detail = i.detail;
    if (i.cityId) o.cityId = i.cityId;
    if (i.armyId) o.armyId = i.armyId;
    if (i.action && ok(s, i.action)) { o.action = i.action; o.label = i.label; }
    return o;
  });
}

// ---------- the month report ----------
export function buildReports(s, ctx) {
  updateObjectives(s, ctx);
  const notes = [...ctx.notes];
  const now = issues(s), ids = new Set(now.map(i => i.id));
  // seen[id] > 0: the level last reported and still standing; seen[id] < 0: -(turn it went away).
  // A standing issue is reported again only when its level rises. One that went away and comes back is news,
  // unless it only flickered: a warning waits three months, a hint (tone info) six, before it may be said again.
  for (const i of now) {
    const prev = s.seen[i.id];
    const cool = i.cool || (i.tone === 'info' ? 6 : 3);
    const fresh = prev === undefined || (prev < 0 && (i.tone === 'bad' || s.turn + prev >= cool));
    if ((fresh || (prev > 0 && i.lvl > prev)) && !i.noReport) notes.push(i);
    if (fresh || prev > 0) s.seen[i.id] = i.lvl;
  }
  for (const id of Object.keys(s.seen)) {
    if (ids.has(id)) continue;
    const prev = s.seen[id];
    if (prev < 0) { if (s.turn + prev > 24) delete s.seen[id]; continue; }
    s.seen[id] = -s.turn;
    if (s.over) continue;
    if (id === 'gold' && prev >= 1 && !notes.some(n => n.title === 'مواجب عقب افتاد')) notes.push({ who: 'mostowfi', tone: 'good', title: 'خزانه سرپاست', text: 'درآمد ماهانه دوباره به خرج می‌رسد.', detail: `درآمد خالص: ${signedFa(econ(s).goldNet)} تومان در ماه.`, prio: 55 });
    if (id === 'grain' && prev >= 1 && !s.flags.wasted && !notes.some(n => n.title === 'انبارها خالی شد' || n.who === 'anbardar')) notes.push({ who: 'anbardar', tone: 'good', title: 'غله بس است', text: 'تا شش ماه آینده غله کم نمی‌آید.', prio: 45 });
    if (id.startsWith('unsup_') && s.armies[id.slice(6)]) notes.push({ who: 'sardar', tone: 'good', title: 'آذوقه رسید', text: `${s.armies[id.slice(6)].name} دوباره آذوقه می‌گیرد.`, prio: 50, armyId: id.slice(6) });
  }
  if (s.over) {
    const o = s.over;
    notes.push({ who: 'monshi', tone: o.result === 'victory' ? 'good' : 'bad', title: o.title, text: o.result === 'victory' ? 'مشهد گشوده شد و شورش خراسان پایان یافت.' : o.result === 'dismissed' ? 'اعتماد شاه به پایان رسید و صدراعظم برکنار شد.' : 'مهلت شاه به سر رسید و صدراعظم برکنار شد.', detail: o.epilogue[0], prio: 1000 });
  }
  notes.sort((a, b) => b.prio - a.prio);
  const seen = new Set(), out = [];
  for (const n of notes) {
    if (seen.has(n.title)) continue;
    seen.add(n.title);
    const r = { who: n.who, tone: n.tone, title: n.title, text: n.text };
    if (n.detail) r.detail = n.detail;
    if (n.minor) r.minor = true;
    if (n.cityId) r.cityId = n.cityId;
    if (n.armyId) r.armyId = n.armyId;
    if (n.action && ok(s, n.action)) { r.action = n.action; if (n.label) r.label = n.label; }
    out.push(r);
    if (out.length >= 5) break;
  }
  return out;
}
export { dateFa, power, FARM_SEASON, govEnemyCity, cityById, supplyAt };
