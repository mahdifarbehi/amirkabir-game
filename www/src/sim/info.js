// Read-only views for the UI: city and army panels, forecasts, paths. Nothing here changes state.
import { CITIES, BUILDINGS, UNITS, KHANS, ROADS, cityById, roadById, roadsOf, otherEnd, seasonOf } from './data.js';
import {
  DIFF, econ, armiesAt, enemyArmiesAt, govArmies, men, power, sumPower, wallMult, oddsOf, findPath, etaTurns,
  supplyAt, supplyReach, upkeepOf, eatsOf, govEnemyCity, maxLevel, bazaarOut, farmOut, farmAvg, TAX, GRANARY_CAP,
  TERMS_AT, unitCost, roadWorkCost, roadTrade, CARAVAN_TRADE, REFORMS, REFORM_IDS, supportDrop, isolated, mpOf, militiaOf, sideOfCity, isWinter,
} from './rules.js';
import { can, buildEffect, termsGift, termsNeed, khanGift, khanNeed, reformReq } from './actions.js';
import { cname, faNum, goldFa, grainFa, menFa, monthsFa, joinFa, bfa, khanFa, ODDS_FA, OWNER_FA, STANCE_FA, forceFa } from './text.js';
import { fieldArmy } from './ai.js';
import { sallyOf } from './battle.js';

export function economy(s) {
  const e = econ(s);
  return {
    gold: s.gold, goldIn: e.goldIn, goldOut: e.goldOut, goldNet: e.goldNet,
    grain: s.grain, grainIn: e.grainIn, grainOut: e.grainOut, grainNet: e.grainNet, grainCap: e.grainCap,
    soldiers: e.soldiers, guns: e.guns, trust: s.trust, monthsLeft: s.maxTurns - s.turn + 1, lines: e.lines,
  };
}

function supplyRole(s, id) {
  const st = s.cities[id];
  if (st.owner === 'gov' && st.b.granary >= 1) return { role: 'depot', text: `انبار آذوقه: سپاه را تا ${faNum(supplyReach(s))} منزل دورتر سیر می‌کند.` };
  const sup = supplyAt(s, id);
  if (sup.ok) return { role: 'supplied', text: `در خط آذوقه است؛ از انبار ${cname(sup.from)}.` };
  return { role: 'none', text: 'بیرون از خط آذوقه است؛ سپاهی که اینجا بماند ماهی ۸٪ از مردانش را از دست می‌دهد.' };
}

export function cityInfo(s, id) {
  const c = cityById[id], st = s.cities[id];
  if (!c) return null;
  const season = seasonOf(s.date.m), max = maxLevel(id);
  const buildings = Object.keys(BUILDINGS).map(b => {
    const lvl = st.b[b];
    const next = lvl < max ? { level: lvl + 1, cost: BUILDINGS[b].cost[lvl], turns: BUILDINGS[b].turns[lvl], effect: buildEffect(id, b, lvl) } : null;
    const out = { b, fa: BUILDINGS[b].fa, job: BUILDINGS[b].job, level: lvl, max, next, building: st.build && st.build.b === b ? st.build.left : 0 };
    out.can = st.owner === 'gov' ? can(s, { t: 'build', city: id, b }) : { ok: false, reason: `${c.fa} در دست دولت نیست.` };
    out.now = { bazaar: `ماهی ${goldFa(bazaarOut(id, lvl))}`, farm: `این فصل ماهی ${grainFa(farmOut(id, lvl, season))}`,
      granary: `${grainFa(lvl * GRANARY_CAP)} جا${lvl ? '؛ پایگاه آذوقه' : ''}`, barracks: lvl ? `ماهی ${faNum(lvl)} دسته` : 'ندارد' }[b];
    return out;
  });
  const recruit = Object.keys(UNITS).map(u => ({ u, fa: UNITS[u].fa, n: UNITS[u].batch, cost: unitCost(s, u), needs: UNITS[u].needs,
    can: st.owner === 'gov' ? can(s, { t: 'recruit', city: id, u }) : { ok: false, reason: `${c.fa} در دست دولت نیست.` } }));
  const notes = [];
  let siege = null;
  if (st.siege) {
    const bes = armiesAt(s, id, 'gov'), def = enemyArmiesAt(s, id);
    const guns = bes.reduce((t, a) => t + a.art, 0);
    const drop = supportDrop(s, id);
    const ours = sumPower(s, bes, { assault: true }), theirs = sumPower(s, def) * wallMult(s, id, guns);
    const odds = oddsOf(ours / Math.max(1, theirs));
    const gift = termsGift(s, id), tn = termsNeed(s, id);
    siege = {
      army: st.siege.army, months: st.siege.months, mode: st.siege.mode, support: st.support, stores: st.stores,
      drop: drop.total, dropParts: drop.parts.map(p => ({ n: p.n, fa: p.fa })), isolated: isolated(s, id),
      terms: { ok: st.support <= TERMS_AT && tn.ok && s.gold >= gift, gift, at: TERMS_AT, men: { have: tn.have, need: tn.need, short: tn.short },
        reason: st.support > TERMS_AT ? `هواداری ${faNum(st.support)} است؛ از ${faNum(TERMS_AT)} و کمتر می‌پذیرند (حدود ${monthsFa(Math.ceil((st.support - TERMS_AT) / Math.max(1, drop.total)))} دیگر).${tn.ok ? '' : ` سپاه هم باید دست‌کم ${menFa(tn.need)} باشد؛ ${menFa(tn.short)} کم داریم.`}`
          : !tn.ok ? `شهر به سپاهی کوچک‌تر از پادگانش تسلیم نمی‌شود: دست‌کم ${menFa(tn.need)} لازم است؛ ${menFa(tn.short)} کم داریم.` : (s.gold < gift ? `خزانه ${goldFa(gift - s.gold)} کم دارد.` : undefined) },
      assault: { odds, oddsFa: ODDS_FA[odds], ours: Math.round(ours), theirs: Math.round(theirs), walls: +wallMult(s, id, guns).toFixed(2) },
      defenders: forceFa(def.reduce((t, a) => ({ inf: t.inf + a.inf, cav: t.cav + a.cav, art: t.art + a.art }), { inf: 0, cav: 0, art: 0 })),
    };
    if (!siege.terms.reason) delete siege.terms.reason;
    notes.push(`محاصره ماه ${faNum(st.siege.months)}: هواداری ${faNum(st.support)}، ماهی ${faNum(drop.total)} کمتر؛ انبار ${monthsFa(st.stores)}.`);
  }
  let khan = null;
  const kid = st.khan || c.khan;
  if (kid) {
    const kh = s.khans[kid], need = khanNeed(s, kid);
    khan = { id: kid, fa: khanFa(kid), tribe: KHANS[kid].tribe, seat: KHANS[kid].seat, stance: kh.stance, stanceFa: STANCE_FA[kh.stance],
      gift: khanGift(s, kid), riders: sumPower(s, armiesAt(s, KHANS[kid].seat, 'khan')) > 0 ? armiesAt(s, KHANS[kid].seat, 'khan').reduce((t, a) => t + men(a), 0) : 0,
      need: kh.stance === 'gov' ? null : `سپاهی به نیروی دست‌کم ${faNum(need.need)} در ${cname(KHANS[kid].seat)} یا همسایگی${need.ok ? '' : `؛ بهترین ما ${faNum(need.have)} است و ${faNum(need.short)} کم دارد`}`,
      needPower: kh.stance === 'gov' ? null : { need: need.need, have: need.have, short: need.short },
      can: kh.stance === 'gov' ? { ok: false, reason: 'بیعت کرده است.' } : can(s, { t: 'khan', khan: kid }) };
  }
  if (st.owner === 'gov') {
    if (st.build) notes.push(`${bfa(st.build.b)} در دست ساخت: ${monthsFa(st.build.left)} مانده.`);
    if (st.queue.length) notes.push(`سربازگیری این ماه: ${st.queue.map(q => `${faNum(q.n)} ${UNITS[q.u].short}`).join('، ')}.`);
  } else if (!st.siege) {
    const def = enemyArmiesAt(s, id);
    if (def.length) notes.push(`درون شهر: ${forceFa(def.reduce((t, a) => ({ inf: t.inf + a.inf, cav: t.cav + a.cav, art: t.art + a.art }), { inf: 0, cav: 0, art: 0 }))}. هواداری ${faNum(st.support)}، انبار ${monthsFa(st.stores)}.`);
  }
  const roads = roadsOf(id).map(r => ({ road: r.id, to: otherEnd(r, id), toFa: cname(otherEnd(r, id)), kind: r.kind, cost: r.cost, improved: s.roads[r.id].improved,
    work: s.roads[r.id].work, can: s.roads[r.id].improved ? { ok: false, reason: 'کاروانسراهایش ساخته شده است.' } : can(s, { t: 'road', road: r.id }) }));
  return {
    id, fa: c.fa, en: c.en, note: c.note, tier: c.tier, walls: c.walls, owner: st.owner, ownerFa: kid && st.owner === 'khan' ? khanFa(kid) : OWNER_FA[st.owner],
    b: { ...st.b }, build: st.build, buildings, recruit, queue: st.queue.slice(),
    income: st.owner === 'gov' ? { tax: TAX[c.tier], bazaar: bazaarOut(id, st.b.bazaar), grain: farmOut(id, st.b.farm, season), grainAvg: farmAvg(id, st.b.farm) } : null,
    granaryCap: st.b.granary * GRANARY_CAP, supply: supplyRole(s, id), siege, support: st.support, stores: st.stores, khan,
    armies: armiesAt(s, id).map(a => a.id), militia: militiaOf(s, id), roads, notes,
  };
}

export function armyInfo(s, id) {
  const a = s.armies[id];
  if (!a) return null;
  const notes = [];
  const sup = a.side === 'gov' ? supplyAt(s, a.at) : { ok: true, from: null };
  let order = null;
  if (a.dest) {
    const full = [a.at, ...a.path];
    order = { dest: a.dest, destFa: cname(a.dest), path: full, eta: etaTurns(s, a, full, a.prog || 0) };
    notes.push(`در راه ${cname(a.dest)}: ${monthsFa(order.eta)} دیگر.`);
  }
  if (a.side === 'gov') {
    if (!sup.ok) notes.push('بی‌آذوقه: ماهی ۸٪ از مردانش را از دست می‌دهد و با ۷۰٪ توان می‌جنگد.');
    if (s.cities[a.at].siege) notes.push(`${cname(a.at)} را محاصره کرده است.`);
    if (isWinter(s.date.m)) notes.push('زمستان است: یک منزل کمتر در ماه راه می‌رود.');
    if (s.flags.winterCamp) notes.push('تا بهار در قشلاق است.');
  } else if (s.ai.plan && s.ai.plan.army === id) notes.push(s.ai.plan.active ? `رو به ${cname(s.ai.plan.target)} می‌رود.` : `ماه بعد رو به ${cname(s.ai.plan.target)} راه می‌افتد.`);
  return {
    id, name: a.name, side: a.side, men: men(a), inf: a.inf, cav: a.cav, art: a.art, power: Math.round(power(s, a)),
    supplied: a.side === 'gov' ? sup.ok : true, supplyFrom: sup.from, location: a.at, locationFa: cname(a.at), order,
    upkeep: a.side === 'gov' ? upkeepOf(a) : 0, eats: a.side === 'gov' ? eatsOf(a) : 0, mp: mpOf(a, s.date.m), garrison: a.garrison, notes,
    canMergeWith: a.side === 'gov' ? armiesAt(s, a.at, 'gov').filter(x => x.id !== id).map(x => x.id) : [],
  };
}

export function pathInfo(s, armyId, cityId) {
  const a = s.armies[armyId];
  if (!a || !s.cities[cityId]) return null;
  const side = a.side === 'gov' ? 'gov' : 'rebel';
  const p = findPath(s, side, a.at, cityId);
  if (!p) return null;
  const out = { path: p.path, turns: etaTurns(s, a, p.blockedAt ? p.path.slice(0, p.path.indexOf(p.blockedAt) + 1) : p.path), cost: p.cost };
  if (p.blockedAt) out.blockedAt = p.blockedAt;
  return out;
}

export function forecast(s, armyId, cityId) {
  const a = s.armies[armyId];
  const none = { kind: 'none', odds: null, oddsFa: '', ours: 0, theirs: 0, walls: 1, etaTurns: 0, path: [], supplied: false, notes: [] };
  if (!a || !s.cities[cityId]) return { ...none, notes: ['چنین سپاه یا شهری نیست.'] };
  const p = pathInfo(s, armyId, cityId);
  if (!p) return { ...none, notes: [`راهی به ${cname(cityId)} نیست.`] };
  const target = p.blockedAt || cityId;
  const sup = supplyAt(s, target);
  const notes = [];
  const base = { etaTurns: p.turns, path: p.path, supplied: sup.ok };
  if (p.blockedAt) notes.push(`راه از ${cname(p.blockedAt)} می‌گذرد که در دست دشمن است؛ سپاه آنجا می‌ایستد و محاصره می‌کند.`);
  if (!sup.ok) notes.push(`${cname(target)} بیرون از خط آذوقه است: ماهی ۸٪ تلفات و ۷۰٪ توان. انباری نزدیک‌تر یا کاروانسرای راه لازم است.`);
  if (p.turns >= 2 && [...Array(p.turns).keys()].some(k => isWinter(((s.date.m - 1 + k) % 12) + 1))) notes.push('بخشی از راه در زمستان است و کندتر می‌گذرد.');
  if (govEnemyCity(s, target)) {
    const def = enemyArmiesAt(s, target), already = armiesAt(s, target, 'gov').filter(x => x.id !== a.id);
    const guns = a.art + already.reduce((t, x) => t + x.art, 0);
    const ours = sumPower(s, [a, ...already], { assault: true, supplied: sup.ok }), walls = wallMult(s, target, guns);
    const theirs = sumPower(s, def) * walls;
    const odds = oddsOf(ours / Math.max(1, theirs));
    const st = s.cities[target];
    notes.push(`یورش: ${ODDS_FA[odds]}. محاصره: انبار شهر ${monthsFa(st.stores)} دارد و هواداری شورش ${faNum(st.support)} است؛ از ${faNum(TERMS_AT)} و کمتر امان‌نامه می‌پذیرد.`);
    const d = DIFF[s.difficulty];
    // the battles this march will bring, and which arm will matter
    const fa = fieldArmy(s), khorasan = ['jajarm', 'bojnurd', 'quchan', 'sabzevar', 'nishapur', 'torshiz', 'torbat'];
    if (cityById[target].walls) notes.push(guns < 2 ? `دیوار ${cname(target)} بلند است؛ بی توپ، یورش دشوار است.` : `در یورش، ${faNum(guns)} توپ دیوار ${cname(target)} را می‌کوبند.`);
    // the one sally this siege will bring, if any, with its odds (battle.js sallyOf)
    let sallyInfo = null;
    const sally = sallyOf(s, target, [a, ...already], 'arrive') || sallyOf(s, target, [a, ...already], 'month');
    if (sally) {
      const sp = sumPower(s, sally.who), so = sumPower(s, [a, ...already], { supplied: sup.ok }), so2 = oddsOf(so / Math.max(1, sp));
      const who = sally.why === 'horse' ? 'سواران سالار' : sally.ride ? `پادگان ${cname(target)} و سواران سالار از ${cname(sally.ride.at)}` : `پادگان ${cname(target)}`;
      sallyInfo = { why: sally.why, odds: so2, oddsFa: ODDS_FA[so2], men: sally.who.reduce((t, x) => t + men(x), 0) };
      notes.push(`پادگان بیرون می‌زند: ${who} با ${menFa(sallyInfo.men)} ${sally.why === 'reckoning' || sally.why === 'first' ? 'در آغاز محاصره' : 'در ماه نخست محاصره'} می‌جنگد؛ بخت ما ${ODDS_FA[so2]}.${sally.why === 'strong' ? ' سپاه بزرگ‌تری لازم است.' : ''}`);
      if (sally.why === 'horse') notes.push('در برابر سواره، سنگر گرفتن کارساز است.');
    }
    if (target === 'mashhad' && d.ai !== 'none' && !s.flags.mashhadRide && fieldArmy(s)) notes.push('سالار در ماه دوم محاصره با سوارانش به اردوی ما می‌تازد: نبردی در میدان.');
    if (st.owner === 'khan') notes.push(`${khanFa(st.khan)} با سالار است؛ می‌شود به جای جنگ پیشکش داد، اگر سپاهی به قدر کافی نزدیکش باشد.`);
    const res = { kind: 'siege', odds, oddsFa: ODDS_FA[odds], ours: Math.round(ours), theirs: Math.round(theirs), walls: +walls.toFixed(2), ...base, notes };
    if (sallyInfo) res.sally = sallyInfo;
    return res;
  }
  const foes = enemyArmiesAt(s, target).filter(x => x.side === 'rebel');
  if (foes.length && a.side === 'gov') {
    const ours = power(s, a, { supplied: sup.ok }), theirs = sumPower(s, foes);
    const odds = oddsOf(ours / Math.max(1, theirs));
    const fs = foes.reduce((t, x) => ({ inf: t.inf + x.inf, cav: t.cav + x.cav, art: t.art + x.art }), { inf: 0, cav: 0, art: 0 });
    notes.unshift(`نبرد در میدان با ${forceFa(fs)}.`);
    notes.push(fs.cav > fs.inf ? 'سواره دشمن بسیار است؛ در برابر دور زدن، سنگر گرفتن کارساز است.' : a.cav >= 300 ? 'سواره ما می‌تواند پیاده دشمن را دور بزند.' : 'پیاده ما بار نبرد را می‌کشد.');
    return { kind: 'battle', odds, oddsFa: ODDS_FA[odds], ours: Math.round(ours), theirs: Math.round(theirs), walls: 1, ...base, notes };
  }
  if (a.at === cityId) return { ...none, ...base, supplied: sup.ok, notes: ['سپاه همین‌جاست.'] };
  const st = s.cities[target];
  if (st.owner === 'khan' && s.khans[st.khan].stance === 'wavering') notes.push(`${khanFa(st.khan)} دودل است؛ سپاهی که اینجا یا نزدیکش بایستد او را به بیعت نزدیک می‌کند.`);
  const fa = fieldArmy(s);
  if (fa && s.ai.plan && s.ai.plan.target === target) notes.push(`سواران سالار رو به ${cname(target)} می‌آیند.`);
  return { kind: 'move', odds: null, oddsFa: '', ours: Math.round(power(s, a, { supplied: sup.ok })), theirs: 0, walls: 1, ...base, notes };
}

export function roadInfo(s, id) {
  const r = roadById[id];
  if (!r) return null;
  const rs = s.roads[id];
  return { id, a: r.a, b: r.b, aFa: cname(r.a), bFa: cname(r.b), kind: r.kind, kindFa: { road: 'راه چاپاری', desert: 'منزل بی‌آب کویر', mountain: 'گردنه' }[r.kind],
    cost: rs.improved ? 1 : r.cost, baseCost: r.cost, len: r.len, improved: rs.improved, work: rs.work, workCost: roadWorkCost(r),
    workFa: 'ساخت کاروانسرا و هموار کردن راه', trade: roadTrade(s, id, true),
    tradeFa: `کاروان‌ها به بازار هر سر راه ماهی ${faNum(CARAVAN_TRADE)} تومان می‌افزایند${roadTrade(s, id, true) ? ` (اکنون ${faNum(roadTrade(s, id, true))})` : '؛ اکنون هیچ سرش بازار ندارد'}.`, can: rs.improved ? { ok: false, reason: 'کاروانسراهایش ساخته شده است.' } : can(s, { t: 'road', road: id }) };
}

export function reformsInfo(s) {
  return REFORM_IDS.map(id => {
    const r = REFORMS[id];
    return { id, fa: r.fa, cost: r.cost, effect: r.effect, price: r.price, done: !!s.reforms[id], history: r.history, note: r.note,
      req: reformReq(s, id), can: s.reforms[id] ? { ok: false, reason: 'انجام شده است.' } : can(s, { t: 'reform', id }) };
  });
}

export function khansInfo(s) {
  return Object.keys(KHANS).map(k => ({ id: k, fa: khanFa(k), tribe: KHANS[k].tribe, seat: KHANS[k].seat, stance: s.khans[k].stance,
    stanceFa: STANCE_FA[s.khans[k].stance], gift: khanGift(s, k), can: s.khans[k].stance === 'gov' ? { ok: false, reason: 'بیعت کرده است.' } : can(s, { t: 'khan', khan: k }) }));
}
export { ROADS, CITIES, sideOfCity, joinFa, DIFF };
