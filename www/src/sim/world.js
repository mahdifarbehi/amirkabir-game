// Helpers that CHANGE the world: battles, retreats, captures, khans. Used by actions, the turn, the AI and events.
// ctx = { steps:[], notes:[] }. A note is a candidate report: { who, tone, title, text, prio, cityId?, armyId? }.
import { CITIES, KHANS, cityById, roadsOf, otherEnd } from './data.js';
import { rnd } from './rng.js';
import {
  power, sumPower, armiesAt, govArmies, blocks, roadCost, men, govEnemyCity, MASHHAD_HIT, supplyAt, KHORASAN, DIFF,
} from './rules.js';
import { cname, faNum, menFa, khanFa, forceFa, HOW_FA } from './text.js';
import { newArmy } from './state.js';

export function note(ctx, n) { if (ctx && ctx.notes) ctx.notes.push(n); }
export function chronicle(s, who, text) {
  s.log.push({ turn: s.turn, who, text });
  if (s.log.length > 80) s.log.splice(0, s.log.length - 80);
}
export function addTrust(s, n) {
  s.trust = Math.max(0, Math.min(100, Math.round(s.trust + n)));
  if (s.trust < s.stats.lowestTrust) s.stats.lowestTrust = s.trust;
}

function lose(a, f) {
  const li = Math.round(a.inf * f), lc = Math.round(a.cav * f), lg = Math.min(a.art, Math.round(a.art * f));
  a.inf -= li; a.cav -= lc; a.art -= lg;
  return li + lc;
}
export function dropIfEmpty(s, a) {
  if (s.armies[a.id] && a.inf + a.cav <= 0 && a.art <= 0) { delete s.armies[a.id]; return true; }
  if (s.armies[a.id] && a.inf + a.cav <= 0 && a.art > 0) { delete s.armies[a.id]; return true; }   // guns alone are taken
  return false;
}

// Generic battle. att / def are arrays of armies. walls multiplies the defence. militia: extra defenders (power).
export function battle(s, ctx, { at, att, def, kind, walls = 1, militia = 0, assault = false, defSide }) {
  const pa0 = sumPower(s, att, { assault });
  const pd0 = (sumPower(s, def) + militia) * walls;
  const la = 0.9 + rnd(s) * 0.2, ld = 0.9 + rnd(s) * 0.2;
  const pa = pa0 * la, pd = pd0 * ld;
  const attWins = pa > pd;
  const ratio = Math.min(pa, pd) / Math.max(pa, pd, 1);
  const wF = 0.03 + 0.22 * ratio, lF = 0.5 - 0.2 * ratio;
  let lossA = 0, lossD = 0;
  for (const a of att) lossA += lose(a, attWins ? wF : lF);
  for (const a of def) lossD += lose(a, attWins ? lF : wF);
  const aSide = att[0].side, dSide = def.length ? def[0].side : defSide;
  const winner = attWins ? aSide : dSide;
  ctx.steps.push({ k: 'battle', at, attacker: att[0].id, defender: def.length ? def[0].id : null, winner, lossA, lossD, kind });
  const govWon = winner === 'gov';
  if (aSide === 'gov' || dSide === 'gov') { if (govWon) s.stats.won++; else s.stats.lost++; }
  return { attWins, lossA, lossD, ratio, pa: pa0, pd: pd0, winner };
}

// nearest friendly town reachable without passing enemy towns; null if none
export function retreatTarget(s, a) {
  const side = a.side === 'gov' ? 'gov' : 'rebel';
  const friendly = id => {
    const c = s.cities[id];
    if (side === 'gov') return c.owner === 'gov' && !armiesAt(s, id).some(x => x.side !== 'gov');
    return (c.owner === 'rebel' || (c.owner === 'khan' && s.khans[c.khan].stance === 'hostile')) && !armiesAt(s, id, 'gov').length;
  };
  const dist = { [a.at]: 0 }, done = new Set();
  for (;;) {
    let u = null, best = Infinity;
    for (const k in dist) if (!done.has(k) && dist[k] < best) { best = dist[k]; u = k; }
    if (u === null) return null;
    done.add(u);
    if (u !== a.at && friendly(u)) return u;
    if (u !== a.at && (blocks(s, side, u) || armiesAt(s, u).some(x => (side === 'gov') !== (x.side === 'gov')))) continue;
    for (const r of roadsOf(u)) {
      const v = otherEnd(r, u), nd = best + roadCost(s, r);
      if (dist[v] === undefined || nd < dist[v]) dist[v] = nd;
    }
  }
}

export function retreat(s, ctx, a) {
  if (!s.armies[a.id]) return null;
  if (dropIfEmpty(s, a)) return null;
  const to = retreatTarget(s, a);
  if (!to) {                                   // surrounded: the men scatter
    delete s.armies[a.id];
    return null;
  }
  ctx.steps.push({ k: 'retreat', army: a.id, from: a.at, to });
  a.at = to; a.dest = null; a.path = []; a.prog = 0;
  if (a.side === 'gov') a.supplied = supplyAt(s, to).ok;
  return to;
}

// lift sieges whose besiegers are gone
export function checkSieges(s) {
  for (const c of CITIES) {
    const st = s.cities[c.id];
    if (!st.siege) continue;
    const bes = armiesAt(s, c.id, 'gov');
    if (!govEnemyCity(s, c.id) || !bes.length) { st.siege = null; continue; }
    if (!s.armies[st.siege.army] || s.armies[st.siege.army].at !== c.id) st.siege.army = bes[0].id;
  }
}

// A town falls to the government. how: assault | surrender | terms | khan | inside
export function capture(s, ctx, id, how) {
  const st = s.cities[id], c = cityById[id];
  const wasKhan = st.owner === 'khan' ? st.khan : null;
  st.owner = 'gov'; st.siege = null; st.build = null; st.queue = [];
  const oldSupport = st.support;
  st.support = 0;
  if (how === 'assault') { st.b.bazaar = Math.max(0, st.b.bazaar - 1); s.stats.bloody++; } else s.stats.bloodless++;
  // a besieged town's granary is eaten bare and burnt: an army beyond it needs a new depot or caravanserais
  if (['assault', 'surrender', 'terms', 'inside'].includes(how) && id !== 'mashhad') { st.b.granary = 0; st.stores = 0; }
  s.stats.captured.push({ city: id, how, turn: s.turn });
  // the defenders: garrisons are gone; a field army inside tries to get away
  for (const a of armiesAt(s, id)) {
    if (a.side === 'gov') continue;
    if (a.garrison) { delete s.armies[a.id]; continue; }
    lose(a, 0.3);
    retreat(s, ctx, a);
  }
  ctx.steps.push({ k: 'capture', city: id, by: 'gov', how });
  addTrust(s, how === 'assault' ? 3 : 5);
  const hit = MASHHAD_HIT[id] || 0;
  if (hit && s.cities.mashhad.owner !== 'gov') s.cities.mashhad.support = Math.max(0, s.cities.mashhad.support - hit);
  let extra = '';
  if (id === 'sabzevar' && !s.flags.beglerbegi) {
    s.flags.beglerbegi = true;
    extra = ' میرزا محمدخان بیگلربیگی، برادر سالار، در سبزوار اسیر شد؛ در تاریخ هم سبزوار در اسفند ۱۲۲۷ چنین افتاد.';
  }
  const tone = 'good';
  const verb = { assault: 'با یورش گشوده شد. شهر آسیب دید و بازارش یک درجه افت کرد.', surrender: 'از گرسنگی و دلسردی تسلیم شد.',
    terms: 'امان‌نامه را پذیرفت و دروازه‌ها را گشود.', khan: 'با بیعت خان به دولت پیوست.', inside: 'از درون گشوده شد.' }[how];
  const short = { assault: 'با یورش گشوده شد؛ بازارش آسیب دید.', surrender: 'از گرسنگی و دلسردی تسلیم شد.',
    terms: 'امان‌نامه را پذیرفت و دروازه‌ها را گشود.', khan: 'با بیعت خان به دولت پیوست.', inside: 'از درون گشوده شد.' }[how];
  note(ctx, { who: 'monshi', tone, title: `${c.fa} گشوده شد`, text: `${c.fa} ${short}`, prio: 90, cityId: id,
    detail: `${c.fa} ${verb}${extra}${hit && id !== 'mashhad' && s.cities.mashhad.owner !== 'gov' ? ` هواداری سالار در مشهد ${faNum(hit)} واحد افت کرد.` : ''} اعتماد شاه ${faNum(how === 'assault' ? 3 : 5)} واحد بالا رفت.` });
  chronicle(s, 'monshi', `${c.fa} ${HOW_FA[how]} گشوده شد.`);
  // a khan's seat: the khan is broken, all his towns follow
  if (wasKhan && KHANS[wasKhan].seat === id) khanSubmit(s, ctx, wasKhan, 'siege');
  if (id === 'mashhad') { s.stats.mashhadHow = how; s.flags.mashhadTaken = s.turn; }
  return true;
}

// The government loses a town to Salar.
export function loseCity(s, ctx, id, byArmy) {
  const st = s.cities[id], c = cityById[id];
  st.owner = 'rebel'; st.build = null; st.queue = []; st.siege = null;
  st.support = 55; st.stores = 3;
  if (st.khan) delete st.khan;
  s.stats.townsLost++;
  addTrust(s, -6);
  if (s.cities.mashhad.owner === 'rebel') s.cities.mashhad.support = Math.min(95, s.cities.mashhad.support + 4);
  ctx.steps.push({ k: 'capture', city: id, by: 'rebel', how: 'assault' });
  // the attackers leave a garrison
  if (byArmy && s.armies[byArmy.id]) {
    const gi = Math.min(byArmy.inf, 300), gc = Math.min(byArmy.cav, Math.max(0, 300 - gi));
    if (gi + gc > 0) { byArmy.inf -= gi; byArmy.cav -= gc; newArmy(s, { side: 'rebel', name: `پادگان ${c.fa}`, at: id, inf: gi, cav: gc, garrison: true }); }
  }
  note(ctx, { who: 'sardar', tone: 'bad', title: `${c.fa} از دست رفت`, text: `سواران سالار ${c.fa} را گرفتند و اعتماد شاه ۶ واحد افت کرد.`, prio: 95, cityId: id,
    detail: 'شهر را می‌شود با محاصره یا یورش پس گرفت؛ انبار و بازارش هنوز سالم است، قربان.' });
  chronicle(s, 'sardar', `${c.fa} به دست سالار افتاد.`);
}

// A khan submits. how: gift | siege | auto | event
export function khanSubmit(s, ctx, k, how) {
  const kh = s.khans[k];
  if (kh.stance === 'gov') return;
  const was = kh.stance;
  kh.stance = 'gov';
  const towns = CITIES.filter(c => s.cities[c.id].khan === k && s.cities[c.id].owner === 'khan').map(c => c.id);
  const seat = KHANS[k].seat;
  let riders = 0;
  for (const a of [...armiesAt(s, seat, 'khan'), ...towns.flatMap(t => armiesAt(s, t, 'khan'))]) {
    if (!s.armies[a.id]) continue;
    if (how === 'gift' && a.cav) riders += Math.round(a.cav * DIFF[s.difficulty].riders / 50) * 50;   // a bought khan lends some riders (fewer on «دشوار»)
    delete s.armies[a.id];
  }
  for (const t of towns) {
    const st = s.cities[t];
    st.owner = 'gov'; st.siege = null; st.support = 0;
    if (how !== 'siege') { s.stats.bloodless++; s.stats.captured.push({ city: t, how: 'khan', turn: s.turn }); }
    ctx.steps.push({ k: 'capture', city: t, by: 'gov', how: 'khan' });
    const hit = MASHHAD_HIT[t] || 0;
    if (hit && s.cities.mashhad.owner === 'rebel') s.cities.mashhad.support = Math.max(0, s.cities.mashhad.support - hit);
  }
  let joined = '';
  if (riders > 0) {
    const host = armiesAt(s, seat, 'gov')[0];
    if (host) { host.cav += riders; joined = ` ${menFa(riders)} از سوارانش به ${host.name} پیوستند.`; }
    else { const a = newArmy(s, { side: 'gov', name: `سواران ${KHANS[k].tribe.replace('ایل ', '').replace('ایلات ', '')}`, at: seat, cav: riders }); joined = ` ${menFa(riders)} سوار زیر فرمان ما در ${cname(seat)} آماده‌اند.`; void a; }
  }
  addTrust(s, how === 'siege' ? 2 : 3);
  const townsFa = towns.map(cname).join(' و ');
  const detail = {
    gift: `${khanFa(k)} پیشکش را پذیرفت و بیعت کرد. ${townsFa} اکنون از آنِ دولت است.${joined}`,
    siege: `نشیمن ${khanFa(k)} گشوده شد و ایلش سر فرود آورد.`,
    auto: `${khanFa(k)} دید باد از کدام سو می‌وزد و خودش بیعت کرد. ${townsFa} به دولت پیوست.`,
    event: `${khanFa(k)} به تهران آمد و سر فرود آورد. ${townsFa} به دولت پیوست.${joined}`,
  }[how];
  const text = how === 'siege' ? `ایل ${khanFa(k)} سر فرود آورد.` : `${townsFa || cname(seat)} بی‌خون‌ریزی به دولت پیوست.`;
  note(ctx, { who: 'monshi', tone: 'good', title: `بیعت ${khanFa(k)}`, text, detail, prio: 85, cityId: seat });
  chronicle(s, 'monshi', `${khanFa(k)} ${was === 'hostile' ? 'که با سالار بود ' : ''}به دولت پیوست.`);
}

export function khorasanHeld(s) { return KHORASAN.filter(id => s.cities[id].owner === 'gov'); }
export { forceFa, men, govArmies };
