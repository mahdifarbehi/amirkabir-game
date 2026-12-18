// Player actions: can() explains, act() applies. Every refusal names the exact gap in Persian.
import { BUILDINGS, UNITS, KHANS, cityById, roadById, roadsOf, otherEnd } from './data.js';
import {
  maxLevel, govEnemyCity, findPath, etaTurns, buildCost, unitCost, roadWorkCost, bazaarOut, farmAvg, GRANARY_CAP,
  REFORMS, DIFF, econ, armiesAt, enemyArmiesAt, men, power, sumPower, khanSeatPower, TERMS_AT, wallMult, oddsOf, supplyAt, govArmies,
} from './rules.js';
import { cname, faNum, goldFa, bfa, ufa, khanFa, monthsFa, ODDS_FA, menFa } from './text.js';
import { newArmy } from './state.js';
import { capture, khanSubmit, chronicle, addTrust } from './world.js';
import { decide, decisionCan } from './events.js';
import { battleCan, battleAct, engaged, sallyOf } from './battle.js';

const no = reason => ({ ok: false, reason });
const short = (s, cost) => ({ ...no(`خزانه ${faNum(cost - s.gold)} تومان کم دارد (${goldFa(cost)} لازم است).`), gold: cost - s.gold });

export function buildEffect(id, b, lvl) {     // text for going from lvl to lvl+1
  switch (b) {
    case 'bazaar': return `+${faNum(bazaarOut(id, lvl + 1) - bazaarOut(id, lvl))} تومان در ماه`;
    case 'farm': return `+${faNum(farmAvg(id, lvl + 1) - farmAvg(id, lvl))} خروار غله در ماه (میانگین سال؛ زمستان هیچ، تابستان دو برابر)`;
    case 'granary': return lvl === 0 ? `+${faNum(GRANARY_CAP)} خروار جای انبار؛ پایگاه آذوقه سپاه تا ۴ منزل` : `+${faNum(GRANARY_CAP)} خروار جای انبار`;
    case 'barracks': return ['گرفتن سرباز پیاده، ماهی یک دسته', 'سوار هم می‌گیرد، ماهی دو دسته', 'توپ هم می‌ریزد، ماهی سه دسته'][lvl];
    default: return '';
  }
}

export function termsGift(s, id) { return Math.round((s.cities[id].support * 8 + cityById[id].tier * 80) / 10) * 10; }
export function khanGift(s, k) {
  // the longer Salar holds on, the dearer a khan's loyalty (DIFF.giftRise a month; shown in every khan panel)
  const d = DIFF[s.difficulty], base = KHANS[k].gift * d.gift * (1 + d.giftRise * (s.turn - 1));
  return Math.max(100, Math.round((base - (s.flags['giftCut_' + k] || 0)) / 10) * 10);
}
// A town takes terms only from an army that could take it: besieging men at least 1.25 times the defenders' (1.1 on
// «دشوار», where the garrisons are bigger).
export const TERMS_RATIO = d => (d === 'hard' ? 1.1 : 1.25);
export function termsNeed(s, id) {
  const have = armiesAt(s, id, 'gov').reduce((t, a) => t + men(a), 0), def = enemyArmiesAt(s, id).reduce((t, a) => t + men(a), 0);
  const need = Math.ceil(def * TERMS_RATIO(s.difficulty) / 50) * 50;
  return { have, need, def, short: Math.max(0, need - have), ok: have >= need };
}
// what a khan needs to see before he takes the gift: a government army at least as strong as his horse at his
// seat or next to it (a wavering khan: four fifths of that)
export function khanNeed(s, k) {
  const kh = s.khans[k], seat = KHANS[k].seat;
  const nodes = [seat, ...roadsOf(seat).map(r => otherEnd(r, seat))];
  const need = Math.max(kh.stance === 'wavering' ? 500 : 800, Math.round(khanSeatPower(s, k) * (kh.stance === 'wavering' ? 0.8 : 1)));
  const best = nodes.map(n => ({ n, p: sumPower(s, armiesAt(s, n, 'gov')) })).sort((a, b) => b.p - a.p)[0];
  return { kind: 'power', need, have: Math.round(best.p), short: Math.max(0, need - Math.round(best.p)), at: best.n, nodes, ok: best.p >= need && best.p > 0 };
}

function checkers(s, a) {
  if (a && a.army && ['move', 'split', 'merge', 'siege'].includes(a.t) && s.armies[a.army] && engaged(s, a.army))
    return no(`${s.armies[a.army].name} درگیر نبرد ${cname(s.battle && s.battle.ours.includes(a.army) ? s.battle.at : s.armies[a.army].at)} است؛ نخست نبرد را به پایان برسانید.`);
  if (a && a.t === 'merge' && s.armies[a.into] && engaged(s, a.into)) return no(`${s.armies[a.into].name} درگیر نبرد است؛ نخست نبرد را به پایان برسانید.`);
  switch (a && a.t) {
    case 'battle': {
      const chk = battleCan(s, a.order);
      if (!chk.ok) return chk;
      return { ok: true, info: chk.info, run: (ctx) => battleAct(s, ctx, a.order) };
    }
    case 'build': {
      const st = s.cities[a.city];
      if (!st) return no('چنین شهری نیست.');
      if (!BUILDINGS[a.b]) return no('چنین بنایی نیست.');
      if (st.owner !== 'gov') return no(`${cname(a.city)} در دست دولت نیست.`);
      if (st.build) return no(`در ${cname(a.city)} ساخت ${bfa(st.build.b)} هنوز ${monthsFa(st.build.left)} کار دارد؛ هر شهر در هر زمان یک ساخت.`);
      const lvl = st.b[a.b], max = maxLevel(a.city);
      if (lvl >= max) return no(`${bfa(a.b)} ${cname(a.city)} به بالاترین درجه (${faNum(max)}) رسیده است${max === 2 ? '؛ شهرک کوچک بیش از این جا ندارد' : ''}.`);
      const cost = buildCost(a.city, a.b, lvl), turns = BUILDINGS[a.b].turns[lvl];
      if (s.gold < cost) return short(s, cost);
      return { ok: true, cost: { gold: cost }, info: `${bfa(a.b)} درجه ${faNum(lvl + 1)} در ${cname(a.city)}: ${monthsFa(turns)}، ${buildEffect(a.city, a.b, lvl)}`,
        run: () => { s.gold -= cost; st.build = { b: a.b, left: turns }; } };
    }
    case 'recruit': {
      const st = s.cities[a.city], u = UNITS[a.u];
      if (!st) return no('چنین شهری نیست.');
      if (!u) return no('چنین سپاهی نیست.');
      if (st.owner !== 'gov') return no(`${cname(a.city)} در دست دولت نیست.`);
      if (st.b.barracks < u.needs) return no(st.b.barracks === 0 ? `${cname(a.city)} سربازخانه ندارد.` : `برای ${ufa(a.u)} سربازخانه ${cname(a.city)} باید درجه ${faNum(u.needs)} باشد؛ اکنون ${faNum(st.b.barracks)} است.`);
      if (st.queue.length >= st.b.barracks) return no(`سربازخانه ${cname(a.city)} این ماه ${faNum(st.queue.length)} دسته گرفته و بیش از این جا ندارد؛ ماه بعد.`);
      const cost = unitCost(s, a.u);
      if (s.gold < cost) return short(s, cost);
      return { ok: true, cost: { gold: cost }, info: `${faNum(u.batch)} ${u.short} ماه بعد در ${cname(a.city)} آماده می‌شوند. مواجب: ${faNum(Math.round(u.batch * u.upkeep))} تومان در ماه.`,
        run: () => { s.gold -= cost; st.queue.push({ u: a.u, n: u.batch }); } };
    }
    case 'road': {
      const r = roadById[a.road], rs = s.roads[a.road];
      if (!r) return no('چنین راهی نیست.');
      if (rs.improved) return no('کاروانسراهای این راه پیش‌تر ساخته شده است.');
      if (rs.work) return no(`کار این راه هنوز ${monthsFa(rs.work.left)} مانده است.`);
      const ga = s.cities[r.a].owner === 'gov', gb = s.cities[r.b].owner === 'gov';
      if (!ga && !gb) return no(`دست‌کم یک سر راه باید در دست دولت باشد؛ ${cname(r.a)} و ${cname(r.b)} هیچ‌کدام نیستند.`);
      if (govEnemyCity(s, r.a) || govEnemyCity(s, r.b)) return no(`${cname(govEnemyCity(s, r.a) ? r.a : r.b)} در دست دشمن است؛ زیر تیر دشمن راه نمی‌سازند.`);
      const busy = Object.values(s.roads).filter(x => x.work).length;
      if (busy >= 2) return no('کار دو راه در جریان است و معمار بیشتری نداریم؛ صبر کنید تا یکی تمام شود.');
      const cost = roadWorkCost(r);
      if (s.gold < cost) return short(s, cost);
      return { ok: true, cost: { gold: cost }, info: `ساخت کاروانسرا و هموار کردن راه: ${monthsFa(r.len)} کار. پس از آن هزینه راه برای حرکت و آذوقه ۱ می‌شود (اکنون ${faNum(r.cost)}).`,
        run: () => { s.gold -= cost; rs.work = { left: r.len }; } };
    }
    case 'move': {
      const ar = s.armies[a.army];
      if (!ar || ar.side !== 'gov') return no('این سپاه از آنِ ما نیست.');
      if (!s.cities[a.to]) return no('چنین مقصدی نیست.');
      if (a.to === ar.at) return { ok: true, info: ar.dest ? 'فرمان حرکت لغو شد؛ سپاه همین‌جا می‌ماند.' : 'سپاه همین‌جاست.', run: () => { ar.dest = null; ar.path = []; ar.prog = 0; } };
      if (s.flags.winterCamp && !s.cities[ar.at].siege) return no('سپاه تا بهار در قشلاق است، چنان که خودتان فرمودید؛ فروردین دوباره راه می‌افتد.');
      const p = findPath(s, 'gov', ar.at, a.to);
      if (!p) return no(`راهی به ${cname(a.to)} نیست.`);
      const turns = etaTurns(s, ar, p.path);
      const stop = p.blockedAt ? ` راه از ${cname(p.blockedAt)} می‌گذرد که در دست دشمن است؛ سپاه آنجا می‌ایستد و محاصره می‌کند.` : '';
      const tgt = p.blockedAt || a.to, bes = [ar, ...armiesAt(s, tgt, 'gov').filter(x => x.id !== ar.id)];
      const sally = govEnemyCity(s, tgt) && (sallyOf(s, tgt, bes, 'arrive') || sallyOf(s, tgt, bes, 'month'));
      const warn = sally ? ` پادگان بیرون می‌زند؛ بخت ما ${ODDS_FA[oddsOf(sumPower(s, bes) / Math.max(1, sumPower(s, sally.who)))]}.` : '';
      return { ok: true, info: `${monthsFa(turns)} راه تا ${cname(a.to)}.${stop}${warn}`, sally: sally ? { why: sally.why } : undefined,
        run: () => { ar.dest = a.to; ar.path = p.path.slice(1); ar.prog = 0; } };
    }
    case 'split': {
      const ar = s.armies[a.army];
      if (!ar || ar.side !== 'gov') return no('این سپاه از آنِ ما نیست.');
      const inf = Math.floor(+a.inf || 0), cav = Math.floor(+a.cav || 0), art = Math.floor(+a.art || 0);
      if (inf < 0 || cav < 0 || art < 0) return no('شمار نادرست است.');
      if (inf > ar.inf || cav > ar.cav || art > ar.art) return no(`${ar.name} این‌قدر ندارد: ${faNum(ar.inf)} پیاده، ${faNum(ar.cav)} سوار، ${faNum(ar.art)} توپ.`);
      if (inf + cav + art === 0) return no('چیزی برای جدا کردن انتخاب نشده است.');
      if (inf + cav === 0) return no('توپ بی‌سرباز راه نمی‌رود؛ چند سرباز هم همراهش کنید.');
      if (ar.inf - inf + ar.cav - cav === 0) return no('همه را جدا نکنید؛ دست‌کم چند سرباز باید در سپاه اول بماند.');
      return { ok: true, info: `ستونی از ${menFa(inf + cav)} جدا می‌شود.`,
        run: () => {
          ar.inf -= inf; ar.cav -= cav; ar.art -= art;
          s.flags.colN = (s.flags.colN || 0) + 1;
          const n = newArmy(s, { side: 'gov', name: `ستون ${faNum(s.flags.colN)}`, at: ar.at, inf, cav, art });
          n.supplied = ar.supplied;
          return { army: n.id };
        } };
    }
    case 'merge': {
      const ar = s.armies[a.army], into = s.armies[a.into];
      if (!ar || ar.side !== 'gov' || !into || into.side !== 'gov') return no('این سپاه از آنِ ما نیست.');
      if (ar.id === into.id) return no('سپاهی با خودش یکی نمی‌شود.');
      if (ar.at !== into.at) return no(`دو سپاه باید در یک شهر باشند؛ یکی در ${cname(ar.at)} است و دیگری در ${cname(into.at)}.`);
      return { ok: true, info: `${ar.name} به ${into.name} می‌پیوندد.`,
        run: () => {
          into.inf += ar.inf; into.cav += ar.cav; into.art += ar.art;
          for (const c of Object.values(s.cities)) if (c.siege && c.siege.army === ar.id) c.siege.army = into.id;
          delete s.armies[ar.id];
        } };
    }
    case 'siege': {
      const ar = s.armies[a.army];
      if (!ar || ar.side !== 'gov') return no('این سپاه از آنِ ما نیست.');
      const st = s.cities[ar.at];
      if (!govEnemyCity(s, ar.at) || !st.siege) return no(`${ar.name} شهری را محاصره نکرده است؛ نخست باید به شهری دشمن برسد.`);
      if (a.mode === 'blockade') return { ok: true, info: 'محاصره ادامه می‌یابد.', run: () => { st.siege.mode = 'blockade'; } };
      if (a.mode === 'assault') {
        const bes = armiesAt(s, ar.at, 'gov'), def = armiesAt(s, ar.at).filter(x => x.side !== 'gov');
        const guns = bes.reduce((t, x) => t + x.art, 0);
        const ours = sumPower(s, bes, { assault: true }), theirs = sumPower(s, def) * wallMult(s, ar.at, guns);
        const odds = oddsOf(ours / Math.max(1, theirs));
        return { ok: true, info: `یورش در پایان ماه: ${ODDS_FA[odds]}. شکست یعنی ۳۰ تا ۵۰ درصد تلفات و عقب‌نشینی.`,
          run: () => { st.siege.mode = 'assault'; } };
      }
      if (a.mode === 'terms') {
        if (st.support > TERMS_AT) return no(`هواداری شورش در ${cname(ar.at)} ${faNum(st.support)} است؛ امان‌نامه از ${faNum(TERMS_AT)} و کمتر پذیرفته می‌شود.`);
        const tn = termsNeed(s, ar.at);
        if (!tn.ok) return no(`شهر به سپاهی کوچک‌تر از پادگانش تسلیم نمی‌شود: درون ${cname(ar.at)} ${menFa(tn.def)} است و دست‌کم ${menFa(tn.need)} لازم است؛ ${menFa(tn.short)} کم داریم.`);
        const gift = termsGift(s, ar.at);
        if (s.gold < gift) return short(s, gift);
        return { ok: true, cost: { gold: gift }, info: `${cname(ar.at)} با ${goldFa(gift)} دروازه را می‌گشاید.`,
          run: (ctx) => { s.gold -= gift; capture(s, ctx, ar.at, 'terms'); } };
      }
      return no('شیوه محاصره نادرست است.');
    }
    case 'khan': {
      const kh = s.khans[a.khan];
      if (!kh) return no('چنین خانی نیست.');
      if (kh.stance === 'gov') return no(`${khanFa(a.khan)} پیش‌تر بیعت کرده است.`);
      if (a.khan === 'bojnurd' && s.flags.jafarRefused) return no(`بیعت ${khanFa(a.khan)} را نپذیرفتیم؛ بجنورد اکنون تنها با محاصره گشوده می‌شود.`);
      const need = khanNeed(s, a.khan), gift = khanGift(s, a.khan), seat = KHANS[a.khan].seat;
      if (!need.ok) {
        const where = `${cname(seat)} یا ${need.nodes.slice(1).map(cname).join(' یا ')}`;
        return no(`${khanFa(a.khan)} ${kh.stance === 'wavering' ? 'دودل است' : 'با سالار است'} و تا سپاهی به نیروی دست‌کم ${faNum(need.need)} در ${where} نبیند پیشکش نمی‌گیرد؛ بهترین ما ${faNum(need.have)} است و ${faNum(need.short)} کم دارد.`);
      }
      if (s.gold < gift) return short(s, gift);
      return { ok: true, cost: { gold: gift }, info: `${khanFa(a.khan)} با پیشکش ${goldFa(gift)} بیعت می‌کند و بخشی از سوارانش به ما می‌پیوندند.`,
        run: (ctx) => { s.gold -= gift; khanSubmit(s, ctx, a.khan, 'gift'); } };
    }
    case 'reform': {
      const r = REFORMS[a.id];
      if (!r) return no('چنین اصلاحی نیست.');
      if (s.reforms[a.id]) return no(`${r.fa} پیش‌تر انجام شده است.`);
      const req = reformReq(s, a.id);
      if (req) return no(req);
      if (s.gold < r.cost) return short(s, r.cost);
      return { ok: true, cost: { gold: r.cost }, info: `${r.effect}. بها: ${r.price}. شاه کار انجام‌شده را می‌بیند: اعتماد +۳.`,
        run: (ctx) => {
          s.gold -= r.cost; s.reforms[a.id] = true; addTrust(s, 3 + (r.trust || 0));   // the Shah sees a working government, minus the political price
          chronicle(s, 'monshi', `${r.fa} آغاز شد.`);
          if (ctx) ctx.notes.push({ who: 'monshi', tone: 'good', title: r.fa, text: `${r.fa} آغاز شد.`, detail: `${r.effect}.`, prio: 40 });
        } };
    }
    case 'decide': {
      const chk = decisionCan(s, a.id, a.option);
      if (!chk.ok) return chk;
      return { ok: true, info: chk.info, cost: chk.cost, run: (ctx) => decide(s, ctx, a.id, a.option) };
    }
    default: return no('فرمان ناشناخته است.');
  }
}

export function reformReq(s, id) {
  switch (id) {
    case 'nezam': return Object.values(s.cities).some(c => c.owner === 'gov' && c.b.barracks >= 2) ? null : 'نظام جدید سربازخانه‌ای درجه ۲ می‌خواهد تا مشق را آنجا آغاز کنیم.';
    case 'chapar': return Object.values(s.roads).some(r => r.improved) ? null : 'چاپارخانه دست‌کم یک راه با کاروانسرا می‌خواهد.';
    case 'arsenal': return Object.values(s.cities).some(c => c.owner === 'gov' && c.b.barracks >= 2) ? null : 'قورخانه سربازخانه‌ای درجه ۲ می‌خواهد.';
    case 'vaccine': return s.turn >= 4 ? null : `آبله‌کوب‌ها هنوز آماده نیستند؛ از ماه ${faNum(4)} می‌شود.`;
    default: return null;
  }
}

export function can(s, a) {
  if (s.over && !(a && a.t === 'decide')) return no('بازی به پایان رسیده است.');
  const r = checkers(s, a);
  if (!r.ok) return r;
  const out = { ok: true };
  if (r.cost) out.cost = r.cost;
  if (r.info) out.info = r.info;
  // a spend that leaves less than next month's pay: allowed, but said plainly (the advisor never suggests one)
  const spend = (r.cost && r.cost.gold) || 0;
  if (spend > 0 && !s.over) {
    const left = s.gold - spend + econ(s).goldNet;
    if (left < 0) { out.payShort = Math.ceil(-left); out.info = `${out.info ? out.info.replace(/[.؛]?$/, '.') + ' ' : ''}پس از این خرج، مواجب ماه بعد ${faNum(out.payShort)} تومان کم می‌آید.`; }
  }
  return out;
}

export function act(s, a, ctx) {
  if (s.over && !(a && a.t === 'decide')) return no('بازی به پایان رسیده است.');
  const r = checkers(s, a);
  if (!r.ok) return r;
  const extra = r.run(ctx) || {};
  const out = { ok: true, ...extra };
  if (r.cost) out.cost = r.cost;
  if (r.info) out.info = r.info;
  return out;
}

export { supplyAt, govArmies, power };
