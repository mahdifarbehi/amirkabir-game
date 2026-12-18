// The advisors. Everything here is derived from the real state: what is wrong, why it matters, what to do,
// and whether the player is already doing it. Month reports never repeat a warning unless it got worse
// (state.seen keeps the last level of every standing issue).
import { CITIES, KHANS, BUILDINGS, cityById, roadById, roadBetween } from './data.js';
import {
  DIFF, econ, govArmies, armiesAt, enemyArmiesAt, men, eatsOf, grainCap, farmOut, supplyAt, supplyReach, findPath,
  etaTurns, govEnemyCity, sumPower, power, TERMS_AT, KHORASAN, maxLevel, bazaarOut, farmAvg, REFORMS, isolated,
  supportDrop, cityNeighbours, hopCosts, roadWorkCost, GRANARY_CAP, BUDGET_SAVING,
} from './rules.js';
import { seasonOf, FARM_SEASON } from './data.js';
import { cname, faNum, goldFa, grainFa, menFa, monthsFa, joinFa, bfa, khanFa, dateFa } from './text.js';
import { can, termsGift, khanGift, khanNeed } from './actions.js';
import { fieldArmy, GARRISON_ENOUGH, planText } from './ai.js';

const EAST = new Set(['shahrud', ...KHORASAN]);
const ARMY_GOAL = 4500;
export const mainArmy = s => govArmies(s).sort((a, b) => men(b) - men(a) || (a.id < b.id ? -1 : 1))[0] || null;
const ok = (s, action) => can(s, action).ok;
const building = (s, b) => CITIES.filter(c => s.cities[c.id].owner === 'gov' && s.cities[c.id].build && s.cities[c.id].build.b === b).map(c => c.id);
const totalEat = s => govArmies(s).reduce((t, a) => t + eatsOf(a), 0);

// ---------- concrete fixes ----------
function goldFixes(s) {
  const out = [];
  if (!s.reforms.budget) out.push({ gain: BUDGET_SAVING, cost: REFORMS.budget.cost, text: `تنظیم دفتر مالیه (${goldFa(REFORMS.budget.cost)}، ماهی +${faNum(BUDGET_SAVING)}؛ اما درباریان می‌رنجند)`, action: { t: 'reform', id: 'budget' } });
  for (const c of CITIES) {
    const st = s.cities[c.id];
    if (st.owner !== 'gov' || st.build || st.b.bazaar >= maxLevel(c.id)) continue;
    const gain = bazaarOut(c.id, st.b.bazaar + 1) - bazaarOut(c.id, st.b.bazaar), cost = BUILDINGS.bazaar.cost[st.b.bazaar];
    out.push({ gain, cost, text: `بازار ${c.fa} (${goldFa(cost)}، ماهی +${faNum(gain)})`, action: { t: 'build', city: c.id, b: 'bazaar' } });
  }
  return out.sort((a, b) => b.gain / b.cost - a.gain / a.cost);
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
    let total = costs.reduce((t, x) => t + x, 0);
    for (let i = 0; i < costs.length && total > reach; i++) {
      const r = roadBetween(p.path[i], p.path[i + 1]);
      if (s.roads[r.id].improved) continue;
      const after = total - costs[i] + 1;
      if (after <= reach && (!best || after < best.after)) best = { road: r.id, after, busy: !!s.roads[r.id].work };
    }
  }
  return best;
}

// ---------- standing issues ----------
export function issues(s) {
  if (s.over) return [];
  const out = [], e = econ(s), d = DIFF[s.difficulty];
  // treasury
  if (e.goldNet < 0) {
    const left = s.gold > 0 ? Math.floor(s.gold / -e.goldNet) : 0;
    const lvl = left <= 1 ? 3 : left <= 3 ? 2 : 1;
    const fixing = building(s, 'bazaar');
    const coming = fixing.reduce((t, id) => t + bazaarOut(id, s.cities[id].b.bazaar + 1) - bazaarOut(id, s.cities[id].b.bazaar), 0);
    let text = `هر ماه ${goldFa(-e.goldNet)} بیش از درآمد خرج می‌کنیم. با ${goldFa(s.gold)} در خزانه، ${left ? `${monthsFa(left)} دیگر` : 'همین ماه'} مواجب عقب می‌افتد و سربازها می‌گریزند.`;
    let action;
    if (fixing.length) text += ` بازار ${joinFa(fixing.map(cname))} در دست ساخت است و ماهی ${goldFa(coming)} می‌آورد${coming >= -e.goldNet ? '؛ کسری را می‌پوشاند.' : '، اما هنوز کم است.'}`;
    if (!fixing.length || coming < -e.goldNet) {
      const f = goldFixes(s).find(x => ok(s, x.action));
      if (f) { text += ` بهترین چاره اکنون: ${f.text}.`; action = f.action; }
      else text += ' پولی برای ساخت نمانده؛ تا درآمد بالا برود سرباز تازه نگیر.';
    }
    out.push({ id: 'gold', who: 'mostowfi', tone: lvl >= 2 ? 'bad' : 'warn', lvl, prio: 70 + lvl * 8, title: 'خزانه کسری دارد', text, action });
  } else if (s.gold >= 900 && s.turn >= 2 && !CITIES.some(c => s.cities[c.id].build) && !CITIES.some(c => s.cities[c.id].queue.length)) {
    const f = goldFixes(s).find(x => ok(s, x.action));
    out.push({ id: 'idle', who: 'mostowfi', tone: 'info', lvl: 1, prio: 35, title: 'پول خوابیده',
      text: `خزانه ${goldFa(s.gold)} دارد و هیچ ساخت یا سربازگیری در کار نیست. پول خوابیده نه سرباز می‌شود نه غله.${f ? ` پیشنهاد من: ${f.text}.` : ''}`, action: f && f.action });
  }
  // grain: look ahead six months with the real seasons
  const eat = e.grainOut, cap = e.grainCap;
  if (eat > 0) {
    let g = s.grain, runOut = 0, m = s.date.m, capped = false;
    for (let k = 1; k <= 6; k++) {
      const prod = CITIES.reduce((t, c) => t + (s.cities[c.id].owner === 'gov' ? farmOut(c.id, s.cities[c.id].b.farm, seasonOf(m)) : 0), 0);
      g += prod - eat;
      if (g < 0) { runOut = k; break; }
      if (g > cap) { g = cap; capped = true; }
      m = (m % 12) + 1;
    }
    if (runOut && runOut <= 4) {
      const lvl = runOut <= 1 ? 3 : runOut <= 2 ? 2 : 1;
      const fixG = building(s, 'granary'), fixF = building(s, 'farm');
      const smallCap = cap < eat * 3;
      let text = `سپاه ماهی ${grainFa(eat)} می‌خورد. با ${grainFa(s.grain)} در انبار و کشتزارهایی که ${seasonOf(s.date.m) === 'winter' || seasonOf(s.date.m) === 'autumn' ? 'در زمستان چیزی نمی‌دهند' : 'کم می‌دهند'}، غله ${runOut <= 1 ? 'همین ماه' : `${monthsFa(runOut)} دیگر`} تمام می‌شود.`;
      if (smallCap && capped) text += ` گره کار جای انبار است: انبارها روی هم فقط ${grainFa(cap)} جا دارند، یعنی کمتر از سه ماه جیره؛ هر چه بیشتر برسد هدر می‌رود.`;
      let action;
      if (fixG.length || fixF.length) text += ` ${joinFa([...fixG.map(id => `انبار ${cname(id)}`), ...fixF.map(id => `کشتزار ${cname(id)}`)])} در دست ساخت است.`;
      else {
        const opt = smallCap ? bestGranary(s) : bestFarm(s);
        if (opt) { text += ` چاره: ${opt.text}.`; action = opt.action; }
      }
      out.push({ id: 'grain', who: 'anbardar', tone: lvl >= 2 ? 'bad' : 'warn', lvl, prio: 68 + lvl * 8, title: 'غله کم می‌آید', text, action });
    }
  }
  if (s.flags.wasted > 0) {
    const opt = bestGranary(s);
    out.push({ id: 'cap', who: 'anbardar', tone: 'info', lvl: 1, prio: 40, title: 'انبارها پر است',
      text: `انبارها پر شد و ${grainFa(s.flags.wasted)} غله هدر رفت؛ جای انبار روی هم ${grainFa(cap)} است. هر درجه انبار ${grainFa(GRANARY_CAP)} جا می‌افزاید و غله تابستان را برای زمستان نگه می‌دارد.${opt ? ` پیشنهاد من: ${opt.text}.` : ''}`, action: opt && opt.action });
  }
  // armies out of supply
  for (const a of govArmies(s)) {
    if (a.supplied || men(a) === 0) continue;
    const gf = granaryFixFor(s, a.at), rf = gf ? null : roadFixFor(s, a.at);
    let text = `${a.name} در ${cname(a.at)} بی‌آذوقه است: هیچ انباری در ${faNum(supplyReach(s))} منزلی‌اش نیست. هر ماه ۸٪ مردانش را از دست می‌دهد و با ۷۰٪ توان می‌جنگد.`;
    let action;
    if (gf && gf.busy && gf.busy.b === 'granary') text += ` انبار ${cname(gf.city)} در دست ساخت است؛ وقتی تمام شود آذوقه می‌رسد.`;
    else if (gf) { text += ` انبار غله در ${cname(gf.city)} (${goldFa(BUILDINGS.granary.cost[0])}) آن را به خط آذوقه وصل می‌کند.`; action = { t: 'build', city: gf.city, b: 'granary' }; }
    else if (rf && rf.busy) text += ` کاروانسراهای راه ${cname(roadById[rf.road].a)} به ${cname(roadById[rf.road].b)} در دست ساخت است؛ پس از آن آذوقه می‌رسد.`;
    else if (rf) { text += ` ساخت کاروانسرا در راه ${cname(roadById[rf.road].a)} به ${cname(roadById[rf.road].b)} (${goldFa(roadWorkCost(roadById[rf.road]))}) آذوقه را به آن می‌رساند.`; action = { t: 'road', road: rf.road }; }
    else text += ' تا شهری نزدیک‌تر گرفته نشود، بهتر است عقب بکشد.';
    out.push({ id: 'unsup_' + a.id, who: 'sardar', tone: 'bad', lvl: 2, prio: 88, title: 'سپاه بی‌آذوقه', text, armyId: a.id, cityId: a.at, action });
  }
  // Salar's announced plan (already reported when announced)
  if (s.ai.plan) {
    const t = planText(s);
    if (t) out.push({ id: 'threat', who: 'sardar', tone: 'warn', lvl: 1, prio: 92, title: 'حرکت سالار', text: t, cityId: s.ai.plan.target, noReport: true });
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
      out.push({ id: 'weak_' + id, who: 'sardar', tone: 'warn', lvl: 1, prio: 60, title: `${cname(id)} بی‌پادگان است`, cityId: id,
        text: `${cname(id)} ${held ? `فقط ${menFa(held)} سرباز دارد` : 'هیچ سربازی ندارد'} و سواران سالار در ${cname(fa.at)} هستند. ${menFa(GARRISON_ENOUGH)} پادگان آنجا بگذار تا سالار هوس پس گرفتنش را نکند.` });
    }
  }
  // sieges
  for (const c of CITIES) {
    const st = s.cities[c.id];
    if (!st.siege) continue;
    const bes = armiesAt(s, c.id, 'gov'), def = enemyArmiesAt(s, c.id);
    const drop = supportDrop(s, c.id);
    if (st.support <= TERMS_AT) {
      const gift = termsGift(s, c.id);
      out.push({ id: 'terms_' + c.id, who: 'monshi', tone: 'good', lvl: 1, prio: 74, title: `امان‌نامه برای ${cname(c.id)}`, cityId: c.id, noReport: true,
        text: `${cname(c.id)} با ${goldFa(gift)} دروازه را می‌گشاید${s.gold < gift ? `؛ خزانه ${goldFa(gift - s.gold)} کم دارد` : ''}.`, action: bes[0] ? { t: 'siege', army: bes[0].id, mode: 'terms' } : undefined });
    } else {
      const months = Math.ceil((st.support - TERMS_AT) / Math.max(1, drop.total));
      out.push({ id: 'siege_' + c.id, who: 'sardar', tone: 'info', lvl: 1, prio: 45, cityId: c.id, noReport: true, title: `محاصره ${cname(c.id)}`,
        text: `ماه ${faNum(st.siege.months)} محاصره. هواداری شورش ${faNum(st.support)} است و ماهی ${faNum(drop.total)} کم می‌شود (${joinFa(drop.parts.map(p => p.fa))}). حدود ${monthsFa(Math.min(months, st.stores))} دیگر ${months <= st.stores ? 'امان‌نامه را می‌پذیرد' : 'انبارش تمام می‌شود و تسلیم می‌شود'}.${drop.parts.length < 3 ? ' توپ بیشتر، یا گرفتن شهرهای همسایه‌اش، کار را تندتر می‌کند.' : ''}` });
    }
    if (d.sortie && def.length && sumPower(s, def) > sumPower(s, bes) * d.sortie * 0.85) {
      out.push({ id: 'sortie_' + c.id, who: 'sardar', tone: 'warn', lvl: 1, prio: 82, cityId: c.id, title: 'خطر بیرون‌زدن پادگان',
        text: `درون ${cname(c.id)} نیرویی نزدیک به دو برابر اردوی ماست. اگر ضعیف بمانیم، بیرون می‌زنند. اردو را پر کن یا کنار بکش.` });
    }
  }
  // khans
  for (const k in KHANS) {
    if (s.khans[k].stance === 'gov') continue;
    const need = khanNeed(s, k), gift = khanGift(s, k);
    if (!need.ok) continue;
    out.push({ id: 'khan_' + k, who: 'monshi', tone: s.gold >= gift ? 'good' : 'info', lvl: 1, prio: 72, cityId: KHANS[k].seat, title: `${khanFa(k)} آماده بیعت است`,
      text: `سپاه ما در ${cname(need.at)} است و ${khanFa(k)} حساب کار را کرده. با پیشکش ${goldFa(gift)} بیعت می‌کند و شهرهایش بی‌خون‌ریزی به دولت می‌پیوندند.${s.gold < gift ? ` خزانه ${goldFa(gift - s.gold)} کم دارد.` : ''}`,
      action: { t: 'khan', khan: k } });
  }
  // trust and the clock: warn well before either ending
  if (s.cities.mashhad.owner === 'rebel') {
    const drift = s.turn >= d.driftFrom ? d.drift : 0;
    const monthsToZero = drift > 0 ? Math.floor(s.trust / drift) : 99;
    if (s.trust < 40 || monthsToZero <= 9) {
      const lvl = s.trust < 12 || monthsToZero <= 3 ? 3 : s.trust < 25 || monthsToZero <= 6 ? 2 : 1;
      out.push({ id: 'trust', who: 'monshi', tone: lvl >= 2 ? 'bad' : 'warn', lvl, prio: 66 + lvl * 9, title: 'اعتماد شاه کم است',
        text: `اعتماد شاه ${faNum(s.trust)} است${drift ? ` و با بدگویی دربار ماهی ${faNum(drift)} کم می‌شود؛ اگر همین بماند، حدود ${monthsFa(monthsToZero)} دیگر برکنار می‌شوی` : ''}. گرفتن شهر، بیعت خان‌ها و پیروزی در نبرد آن را بالا می‌برد؛ شکست و مواجب عقب‌افتاده پایینش می‌آورد.` });
    }
    const left = s.maxTurns - s.turn + 1;
    const need = monthsNeeded(s);
    if (left <= need + 4) {
      const lvl = left <= 3 ? 3 : left <= need + 1 ? 2 : 1;
      out.push({ id: 'clock', who: 'monshi', tone: lvl >= 2 ? 'bad' : 'warn', lvl, prio: 67 + lvl * 9, title: 'زمان تنگ است',
        text: `تا پایان مهلت شاه ${monthsFa(left)} مانده است و به برآورد من دست‌کم ${monthsFa(need)} کار داریم تا مشهد گشوده شود. اگر تا آن روز گشوده نشود، برکنار می‌شوی. ${clockAdvice(s)}` });
    }
  }
  // the barracks stand idle while we still need an army
  const army = govArmies(s).reduce((t, a) => t + men(a), 0);
  if (army < ARMY_GOAL && !s.cities.tehran.queue.length && s.cities.tehran.owner === 'gov' && ok(s, { t: 'recruit', city: 'tehran', u: 'inf' }) && s.turn <= 20 && e.goldNet > 30) {
    out.push({ id: 'barracks', who: 'sardar', tone: 'info', lvl: 1, prio: 30, title: 'سربازخانه بیکار است', cityId: 'tehran',
      text: `سپاه ${menFa(army)} است و برای خراسان دست‌کم ${menFa(ARMY_GOAL)} لازم داریم. سربازخانه تهران این ماه بیکار است؛ ${faNum(500)} پیاده ${goldFa(220)} می‌شود.`,
      action: { t: 'recruit', city: 'tehran', u: 'inf' } });
  }
  // winter is coming
  if (s.date.m === 9 && totalEat(s) > 0) {
    const months = Math.floor(s.grain / Math.max(1, totalEat(s)));
    out.push({ id: 'winter_' + s.date.y, who: 'anbardar', tone: months >= 3 ? 'info' : 'warn', lvl: 1, prio: months >= 3 ? 38 : 64, title: 'زمستان در راه است',
      text: `از دی تا اسفند کشتزارها چیزی نمی‌دهند. انبار ${grainFa(s.grain)} دارد و سپاه ماهی ${grainFa(totalEat(s))} می‌خورد: ${months >= 3 ? 'برای زمستان بس است.' : `فقط ${monthsFa(months)}. انبار تازه بساز و این ماه را برای پر کردنش از دست نده.`}` });
  }
  return out.sort((a, b) => b.prio - a.prio);
}

function bestGranary(s) {
  const prefer = ['shahrud', 'sabzevar', 'damghan', 'semnan', 'nishapur', 'jajarm', 'bojnurd', 'astarabad', 'tehran'];
  for (const id of prefer) {
    const st = s.cities[id];
    if (st.owner !== 'gov' || st.build || st.b.granary >= maxLevel(id)) continue;
    return { text: `انبار ${cname(id)} (${goldFa(BUILDINGS.granary.cost[st.b.granary])})`, action: { t: 'build', city: id, b: 'granary' } };
  }
  return null;
}
function bestFarm(s) {
  let best = null;
  for (const c of CITIES) {
    const st = s.cities[c.id];
    if (st.owner !== 'gov' || st.build || st.b.farm >= maxLevel(c.id)) continue;
    const gain = farmAvg(c.id, st.b.farm + 1) - farmAvg(c.id, st.b.farm), cost = BUILDINGS.farm.cost[st.b.farm];
    if (!best || gain / cost > best.r) best = { r: gain / cost, text: `کشتزار ${c.fa} (${goldFa(cost)}، میانگین ماهی +${grainFa(gain)})`, action: { t: 'build', city: c.id, b: 'farm' } };
  }
  return best;
}

// rough months still needed to take Mashhad, from where things stand
export function monthsNeeded(s) {
  const m = s.cities.mashhad;
  if (m.owner === 'gov') return 0;
  const a = mainArmy(s);
  let walk = 8;
  if (a) { const p = findPath(s, 'gov', a.at, 'mashhad'); if (p) walk = etaTurns(s, a, p.path); }
  const sieging = m.siege ? 0 : 1;
  const drop = m.siege ? supportDrop(s, 'mashhad').total : 7;
  const siege = Math.min(m.stores, Math.ceil(Math.max(0, m.support - TERMS_AT) / Math.max(1, drop)));
  const armyGap = govArmies(s).reduce((t, x) => t + men(x), 0) < ARMY_GOAL ? 3 : 0;
  const towns = ['sabzevar', 'nishapur'].filter(id => s.cities[id].owner !== 'gov').length * 2;
  return Math.max(1, (m.siege ? 0 : walk + sieging) + siege + armyGap + (m.siege ? 0 : towns));
}
function clockAdvice(s) {
  const m = s.cities.mashhad;
  if (m.siege) return m.support <= TERMS_AT ? 'امان‌نامه همین حالا ممکن است.' : 'محاصره را تنگ‌تر کن: توپ بیشتر بفرست و راه مشهد به شهرهای دیگر سالار را ببند، یا اگر برتری داری یورش ببر.';
  return 'وقت ساختن تمام است؛ سپاه را مستقیم رو به مشهد ببر و در راه فقط شهری را بگیر که سر راه است.';
}

// ---------- the current objective ----------
const STEPS = ['treasury', 'army', 'grain', 'shahrud', 'khorasan', 'isolate', 'mashhad'];
function stepDone(s, id) {
  const e = econ(s);
  switch (id) {
    case 'treasury': return e.goldNet >= 150;
    case 'army': return govArmies(s).reduce((t, a) => t + men(a), 0) >= ARMY_GOAL;
    case 'grain': return grainCap(s) >= Math.max(1500, totalEat(s) * 3);
    case 'shahrud': return s.cities.shahrud.owner === 'gov' && s.cities.shahrud.b.granary >= 1 && govArmies(s).some(a => EAST.has(a.at) && men(a) >= 3000);
    case 'khorasan': return ['sabzevar', 'jajarm', 'bojnurd', 'quchan', 'nishapur'].some(id => s.cities[id].owner === 'gov');
    case 'isolate': return isolated(s, 'mashhad') || s.cities.mashhad.support <= 50;
    case 'mashhad': return s.cities.mashhad.owner === 'gov';
    default: return false;
  }
}
export function updateObjectives(s, ctx) {
  const done = s.flags.objDone || (s.flags.objDone = []);
  let fresh = null;
  for (const id of STEPS) if (!done.includes(id) && stepDone(s, id)) { done.push(id); fresh = id; }
  if (fresh && ctx && fresh !== 'mashhad') {
    const next = objective(s);
    ctx.notes.push({ who: 'monshi', tone: 'good', title: 'گامی برداشته شد', prio: 50,
      text: `«${TITLES[fresh]}» انجام شد. گام بعد: «${next.title}». ${next.why}` });
  }
}
const TITLES = {
  treasury: 'خزانه را سرپا کن', army: 'سپاهی برای خراسان', grain: 'غله زمستان', shahrud: 'پایگاه شاهرود',
  khorasan: 'پا به خراسان بگذار', isolate: 'مشهد را تنها کن', mashhad: 'مشهد را بگیر',
};

export function objective(s) {
  const done = STEPS.filter(id => (s.flags.objDone || []).includes(id) || stepDone(s, id));
  const id = STEPS.find(x => !done.includes(x)) || 'mashhad';
  const e = econ(s), army = govArmies(s).reduce((t, a) => t + men(a), 0), main = mainArmy(s);
  const out = { id, title: TITLES[id], why: '', blockers: [], progress: 0, done, suggest: [] };
  const sug = (label, action) => { if (action && ok(s, action)) out.suggest.push({ label, action }); };
  switch (id) {
    case 'treasury': {
      out.why = 'بی‌پول نه سرباز می‌شود گرفت نه انبار ساخت. هر ۵۰۰ سرباز پیاده ماهی ۲۰ تومان مواجب می‌خواهد؛ پیش از سپاه، درآمدی پایدار لازم است.';
      out.progress = clamp(e.goldNet / 150);
      out.blockers.push(`درآمد خالص ماهانه ${signedFa(e.goldNet)} تومان است؛ برای سپاهی که لازم داریم دست‌کم +${faNum(150)} می‌خواهیم.`);
      if (building(s, 'bazaar').length) out.blockers.push(`بازار ${joinFa(building(s, 'bazaar').map(cname))} در دست ساخت است.`);
      for (const f of goldFixes(s).slice(0, 3)) sug(f.text, f.action);
      break;
    }
    case 'army': {
      out.why = 'سالار در خراسان پادگان و سوار دارد. با کمتر از این شمار، نه محاصره دوام می‌آورد نه شهری پس گرفته می‌شود.';
      out.progress = clamp(army / ARMY_GOAL);
      out.blockers.push(`سپاه ${menFa(army)} است؛ ${menFa(ARMY_GOAL)} لازم است.`);
      const bar = CITIES.filter(c => s.cities[c.id].owner === 'gov' && s.cities[c.id].b.barracks > 0);
      out.blockers.push(`سربازخانه: ${joinFa(bar.map(c => `${c.fa} (درجه ${faNum(s.cities[c.id].b.barracks)})`))}؛ هر درجه ماهی یک دسته.`);
      for (const c of bar) sug(`۵۰۰ پیاده در ${c.fa}`, { t: 'recruit', city: c.id, u: 'inf' });
      if (s.cities.tehran.b.barracks < 2) sug('سربازخانه تهران درجه ۲ (ماهی دو دسته، و سوار)', { t: 'build', city: 'tehran', b: 'barracks' });
      if (s.cities.shahrud.b.barracks < 1) sug('سربازخانه شاهرود (سرباز نزدیک خراسان)', { t: 'build', city: 'shahrud', b: 'barracks' });
      break;
    }
    case 'grain': {
      const cap = grainCap(s), need = Math.max(1500, totalEat(s) * 3);
      out.why = 'از دی تا اسفند کشتزارها چیزی نمی‌دهند. انبارها باید دست‌کم سه ماه جیره سپاه را جا بدهند، وگرنه غله تابستان هدر می‌رود و زمستان سرباز گرسنه می‌ماند.';
      out.progress = clamp(cap / need);
      out.blockers.push(`جای انبار ${grainFa(cap)} است؛ برای سه ماه جیره ${grainFa(need)} لازم است.`);
      if (building(s, 'granary').length) out.blockers.push(`انبار ${joinFa(building(s, 'granary').map(cname))} در دست ساخت است.`);
      const g = bestGranary(s); if (g) sug(g.text, g.action);
      for (const id of ['damghan', 'semnan', 'astarabad']) if (s.cities[id].b.granary < 1) sug(`انبار ${cname(id)}`, { t: 'build', city: id, b: 'granary' });
      break;
    }
    case 'shahrud': {
      out.why = 'شاهرود دروازه خراسان است. انباری آنجا آذوقه را تا سبزوار و جاجرم می‌رساند و سپاه از آنجا به هر دو راه می‌رسد.';
      const hasG = s.cities.shahrud.b.granary >= 1, there = govArmies(s).some(a => EAST.has(a.at) && men(a) >= 3000);
      out.progress = (hasG ? 0.5 : 0) + (there ? 0.5 : 0);
      if (!hasG) out.blockers.push(s.cities.shahrud.build && s.cities.shahrud.build.b === 'granary' ? `انبار شاهرود در دست ساخت است (${monthsFa(s.cities.shahrud.build.left)}).` : 'شاهرود هنوز انبار غله ندارد.');
      if (!there && main) {
        const p = findPath(s, 'gov', main.at, 'shahrud');
        out.blockers.push(main.dest ? `${main.name} در راه است.` : `${main.name} در ${cname(main.at)} است؛ ${p ? monthsFa(etaTurns(s, main, p.path)) : ''} راه تا شاهرود.`);
        if (men(main) < 3000) out.blockers.push(`برای پایگاه، سپاهی دست‌کم ${menFa(3000)} لازم است.`);
        if (!main.dest) sug(`${main.name} رو به شاهرود`, { t: 'move', army: main.id, to: 'shahrud' });
      }
      if (!hasG) sug('انبار شاهرود', { t: 'build', city: 'shahrud', b: 'granary' });
      break;
    }
    case 'khorasan': {
      out.why = 'دو راه به مشهد هست: راه بزرگ از سبزوار و نیشابور، و راه شمالی از جاجرم و بجنورد و قوچان. هر شهری که بگیری، هواداری سالار را در مشهد کم می‌کند.';
      const s1 = s.cities.sabzevar;
      out.progress = s1.siege ? clamp(1 - (s1.support - TERMS_AT) / 40) * 0.8 : 0.1;
      if (s1.siege) out.blockers.push(`سبزوار در محاصره است؛ هواداری ${faNum(s1.support)}.`);
      else out.blockers.push('سبزوار و جاجرم هنوز در دست دشمن‌اند.');
      if (main && !main.dest && !s1.siege) {
        sug(`${main.name} رو به سبزوار (راه بزرگ)`, { t: 'move', army: main.id, to: 'sabzevar' });
        sug(`${main.name} رو به جاجرم (راه شمالی)`, { t: 'move', army: main.id, to: 'jajarm' });
      }
      for (const k of ['quchan', 'bojnurd']) if (s.khans[k].stance !== 'gov') sug(`پیشکش برای ${khanFa(k)}`, { t: 'khan', khan: k });
      break;
    }
    case 'isolate': {
      out.why = 'شهری که راهش به شهرهای دیگر سالار بسته باشد زودتر دل می‌بازد: در محاصره، هواداری‌اش ماهی ۳ واحد تندتر پایین می‌آید. هواداری زیر ۵۰ هم بس است.';
      const links = cityNeighbours('mashhad').filter(n => s.cities[n].owner === 'rebel' || (s.cities[n].owner === 'khan' && s.khans[s.cities[n].khan].stance === 'hostile'));
      out.progress = clamp(1 - links.length / 3) * 0.7 + clamp((80 - s.cities.mashhad.support) / 30) * 0.3;
      out.blockers.push(`مشهد هنوز به ${joinFa(links.map(cname))} راه دارد.`);
      out.blockers.push(`هواداری سالار در مشهد ${faNum(s.cities.mashhad.support)} است.`);
      for (const n of links) {
        if (s.cities[n].owner === 'khan') sug(`پیشکش برای ${khanFa(s.cities[n].khan)}`, { t: 'khan', khan: s.cities[n].khan });
        else if (main && !main.dest && !s.cities[n].siege) sug(`${main.name} رو به ${cname(n)}`, { t: 'move', army: main.id, to: n });
      }
      break;
    }
    case 'mashhad': {
      const m = s.cities.mashhad;
      out.why = 'مشهد پایگاه سالار است. در تاریخ شهر از درون گشوده شد، وقتی مردم و یاران سالار از او بریدند. محاصره و صبر راه اصلی است؛ یورش راه تند و خونین.';
      out.progress = m.siege ? clamp(0.5 + (80 - m.support) / 80) : 0.3;
      if (!m.siege) out.blockers.push('مشهد هنوز در محاصره نیست.');
      else out.blockers.push(m.support <= TERMS_AT ? `امان‌نامه ممکن است: ${goldFa(termsGift(s, 'mashhad'))}.` : `هواداری ${faNum(m.support)}؛ امان‌نامه از ${faNum(TERMS_AT)} و کمتر. انبار شهر ${monthsFa(m.stores)} دارد.`);
      if (main && !m.siege && !main.dest) sug(`${main.name} رو به مشهد`, { t: 'move', army: main.id, to: 'mashhad' });
      const bes = armiesAt(s, 'mashhad', 'gov')[0];
      if (bes && m.support <= TERMS_AT) sug('امان‌نامه برای مشهد', { t: 'siege', army: bes.id, mode: 'terms' });
      break;
    }
  }
  out.cityId = { treasury: 'tehran', army: 'tehran', grain: 'shahrud', shahrud: 'shahrud', khorasan: 'sabzevar', isolate: 'mashhad', mashhad: 'mashhad' }[id];
  return out;
}
const clamp = x => Math.max(0, Math.min(1, x));
const signedFa = n => (n >= 0 ? '+' : '−') + faNum(Math.abs(n));

export function advice(s) {
  return issues(s).map(i => {
    const o = { id: i.id, who: i.who, tone: i.tone, title: i.title, text: i.text };
    if (i.cityId) o.cityId = i.cityId;
    if (i.armyId) o.armyId = i.armyId;
    if (i.action && ok(s, i.action)) o.action = i.action;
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
    const fresh = prev === undefined || (prev < 0 && (i.tone === 'bad' || s.turn + prev >= (i.tone === 'info' ? 6 : 3)));
    if ((fresh || (prev > 0 && i.lvl > prev)) && !i.noReport) notes.push(i);
    if (fresh || prev > 0) s.seen[i.id] = i.lvl;
  }
  for (const id of Object.keys(s.seen)) {
    if (ids.has(id)) continue;
    const prev = s.seen[id];
    if (prev < 0) { if (s.turn + prev > 24) delete s.seen[id]; continue; }
    s.seen[id] = -s.turn;
    if (s.over) continue;
    if (id === 'gold' && prev >= 1) notes.push({ who: 'mostowfi', tone: 'good', title: 'خزانه سرپاست', text: `درآمد ماهانه دوباره از خرج بیشتر است: ${signedFa(econ(s).goldNet)} تومان در ماه.`, prio: 55 });
    if (id === 'grain' && prev >= 1) notes.push({ who: 'anbardar', tone: 'good', title: 'غله بس است', text: 'حساب انبار دوباره جور است؛ تا شش ماه آینده غله کم نمی‌آید.', prio: 45 });
    if (id.startsWith('unsup_') && s.armies[id.slice(6)]) notes.push({ who: 'sardar', tone: 'good', title: 'آذوقه رسید', text: `${s.armies[id.slice(6)].name} دوباره آذوقه می‌گیرد.`, prio: 50, armyId: id.slice(6) });
  }
  if (s.over) {
    const o = s.over;
    notes.push({ who: 'monshi', tone: o.result === 'victory' ? 'good' : 'bad', title: o.title, text: o.epilogue[0], prio: 1000 });
  }
  notes.sort((a, b) => b.prio - a.prio);
  const seen = new Set(), out = [];
  for (const n of notes) {
    if (seen.has(n.title)) continue;
    seen.add(n.title);
    const r = { who: n.who, tone: n.tone, title: n.title, text: n.text };
    if (n.cityId) r.cityId = n.cityId;
    if (n.armyId) r.armyId = n.armyId;
    out.push(r);
    if (out.length >= 5) break;
  }
  return out;
}
export { dateFa, power, FARM_SEASON, govEnemyCity, cityById };
