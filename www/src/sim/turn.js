// The month end. Order: open decision -> works -> Salar's plans start -> movement and battles -> sieges ->
// recruits -> supply -> money and grain -> losses -> trust -> khans -> victory -> Salar plans -> next month.
import { CITIES, BUILDINGS, ROADS, roadById, roadBetween, cityById } from './data.js';
import {
  DIFF, armyList, govArmies, armiesAt, enemyArmiesAt, roadCost, mpOf, govEnemyCity, supplyAt, econ, men, sumPower,
  wallMult, militiaOf, TERMS_AT, isWinter, sideOfCity, supportDrop, isolated,
} from './rules.js';
import { battle, retreat, capture, loseCity, khanSubmit, addTrust, checkSieges, note, chronicle, dropIfEmpty } from './world.js';
import { activatePlans, planAI } from './ai.js';
import { autoDecide, checkTriggers, decisionTick } from './events.js';
import { victory, dismissed, timeout } from './endings.js';
import { buildReports } from './advisor.js';
import { openBattle, battleAt, engaged, pendingBattle, clearBattles, sallyOf } from './battle.js';
import { fieldArmy } from './ai.js';
import { newArmy } from './state.js';
import { cname, faNum, menFa, bfa, ufa, forceFa, monthsFa, joinFa } from './text.js';
import { termsGift } from './actions.js';

const byId = (a, b) => (+a.id.slice(1)) - (+b.id.slice(1));
const KHORASAN_SET = new Set(['jajarm', 'bojnurd', 'quchan', 'sabzevar', 'nishapur', 'torshiz', 'torbat']);
const REGIMENTS = ['فوج گروس', 'فوج بیات', 'فوج آذربایجان'];

function works(s, ctx) {
  const done = [];
  for (const c of CITIES) {
    const st = s.cities[c.id];
    if (!st.build) continue;
    if (st.owner !== 'gov') { st.build = null; continue; }
    st.build.left--;
    if (st.build.left <= 0) {
      const b = st.build.b; st.b[b]++; st.build = null;
      ctx.steps.push({ k: 'built', city: c.id, b, level: st.b[b] });
      done.push({ city: c.id, b, level: st.b[b] });
    }
  }
  for (const r of ROADS) {
    const rs = s.roads[r.id];
    if (!rs.work) continue;
    rs.work.left--;
    if (rs.work.left <= 0) {
      rs.work = null; rs.improved = true;
      ctx.steps.push({ k: 'road', road: r.id });
      done.push({ road: r.id });
    }
  }
  for (const d of done) ctx.minor.push(d.road ? `راه ${cname(roadById[d.road].a)} به ${cname(roadById[d.road].b)} کاروانسرا گرفت`
    : `${bfa(d.b)} ${cname(d.city)}${d.level > 1 ? ` درجه ${faNum(d.level)}` : ''} تمام شد`);
  if (done.length && !ctx.minorCity) ctx.minorCity = done.find(d => d.city) ? done.find(d => d.city).city : null;
}

function battleNote(s, ctx, res, { at, govAttacked, kind, govName }) {
  const govWon = res.winner === 'gov';
  const lossG = govAttacked ? res.lossA : res.lossD, lossE = govAttacked ? res.lossD : res.lossA;
  const title = govWon ? `پیروزی در ${cname(at)}` : `شکست در ${cname(at)}`;
  const text = govWon ? `${govName} پیروز شد؛ ما ${menFa(lossG)} از دست دادیم و دشمن ${menFa(lossE)}.`
    : `${govName} شکست خورد و ${menFa(lossG)} از دست داد.`;
  const detail = govWon ? `نبرد در ${cname(at)} با پیروزی ما پایان یافت.`
    : `دشمن ${menFa(lossE)} از دست داد. ${kind === 'assault' ? 'دیوار هنوز زیادی بلند بود؛ توپ بیشتر یا محاصره طولانی‌تر کار را آسان می‌کند.' : 'باقی سپاه عقب نشست و سالم است. با سربازگیری تازه می‌شود دوباره برگشت.'}`;
  note(ctx, { who: 'sardar', tone: govWon ? 'good' : 'bad', title, text, detail, prio: govWon ? 80 : 96, cityId: at });
  chronicle(s, 'sardar', `${title}.`);
  if (!govWon) addTrust(s, kind === 'assault' ? -3 : -4); else if (lossE >= 800) addTrust(s, 2);
}

function arrive(s, ctx, a) {
  const at = a.at, st = s.cities[at];
  if (a.side === 'gov') {
    if (govEnemyCity(s, at)) {
      a.dest = null; a.path = []; a.prog = 0;
      if (!st.siege) {
        st.siege = { army: a.id, months: 0, mode: 'blockade' };
        ctx.steps.push({ k: 'siege', city: at, army: a.id, support: st.support, stores: st.stores });
        const def = enemyArmiesAt(s, at);
        note(ctx, { who: 'sardar', tone: 'info', title: `محاصره ${cname(at)}`, prio: 65, cityId: at, armyId: a.id,
          text: `${a.name} ${cname(at)} را محاصره کرد.`,
          detail: `درون شهر ${forceFa(sumArmies(def))} است و انبارش ${monthsFa(st.stores)} آذوقه دارد. هواداری شورش ${faNum(st.support)} است؛ از ${faNum(TERMS_AT)} و کمتر، شهر امان‌نامه را می‌پذیرد.` });
        // the reckoning at Mashhad (every difficulty), or the first Khorasan town testing us («متعادل», «دشوار»):
        // one sally per siege, never a hopeless one (battle.js sallyOf)
        const sally = sallyOf(s, at, armiesAt(s, at, 'gov'), 'arrive');
        if (sally) {
          s.flags[sally.why === 'reckoning' ? 'reckoning' : 'firstSally'] = s.turn;
          st.siege.sallied = true;
          if (sally.ride) {                               // Salar's horse rides in to join the sally, announced
            const from = sally.ride.at;
            sally.ride.at = at; sally.ride.dest = null; sally.ride.path = []; sally.ride.prog = 0;
            note(ctx, { who: 'sardar', tone: 'warn', title: 'سواران سالار تاختند', prio: 90, cityId: at,
              text: `سواران سالار از ${cname(from)} به یاری ${cname(at)} تاختند.`, detail: 'پادگان با سواران سالار یکجا بیرون می‌زند؛ نبردی واقعی در پیش است.' });
          }
          openBattle(s, { at, kind: 'sortie', ours: armiesAt(s, at, 'gov'), theirs: sally.who });
        }
      } else if (battleAt(s, at)) openBattle(s, { at, kind: battleAt(s, at).kind, ours: [a], theirs: [] });
      return;
    }
    const foes = enemyArmiesAt(s, at).filter(x => x.side === 'rebel');
    if (foes.length) openBattle(s, { at, kind: 'field', ours: armiesAt(s, at, 'gov'), theirs: foes });
    return;
  }
  if (a.side !== 'rebel') return;
  const govHere = armiesAt(s, at, 'gov');
  if (govHere.length) {                       // a fight with our army: the player fights it
    openBattle(s, { at, kind: st.owner === 'gov' ? 'defence' : 'field', ours: govHere, theirs: [a], attacker: 'enemy' });
    return;
  }
  if (st.owner === 'gov') {
    const res = battle(s, ctx, { at, att: [a], def: govHere, kind: 'assault', walls: wallMult(s, at, a.art), militia: militiaOf(s, at), defSide: 'gov' });
    if (res.winner === 'gov') note(ctx, { who: 'sardar', tone: 'good', title: `${cname(at)} پایداری کرد`, prio: 80, cityId: at,
      text: `مردم ${cname(at)} پشت دیوارها سواران سالار را پس زدند.`,
      detail: 'بار دیگر شاید چنین بختی نباشد؛ بهتر است پادگانی آنجا بگذارید.' });
    if (res.winner === 'rebel') loseCity(s, ctx, at, a);
    else retreat(s, ctx, a);
    a.dest = null; a.path = [];
  }
}
const sumArmies = list => list.reduce((t, a) => ({ inf: t.inf + a.inf, cav: t.cav + a.cav, art: t.art + a.art }), { inf: 0, cav: 0, art: 0 });

function movement(s, ctx) {
  const movers = armyList(s).filter(a => a.dest && a.path && a.path.length).sort(byId);
  const budget = {};
  for (const a of movers) budget[a.id] = (a.prog || 0) + mpOf(a, s.date.m);
  ctx.moved = new Set();
  for (let round = 0; round < 6; round++) {
    let any = false;
    for (const a of movers) {
      if (!s.armies[a.id] || !a.dest || !a.path.length || engaged(s, a.id)) continue;
      const r = roadBetween(a.at, a.path[0]);
      if (!r) { a.dest = null; a.path = []; continue; }
      const cost = roadCost(s, r);
      if (budget[a.id] < cost) continue;
      budget[a.id] -= cost;
      const from = a.at; a.at = a.path.shift(); any = true;
      ctx.moved.add(a.id);
      ctx.steps.push({ k: 'move', army: a.id, from, to: a.at });
      if (a.at === a.dest || !a.path.length) { a.dest = null; a.path = []; }
      arrive(s, ctx, a);
    }
    if (!any) break;
  }
  for (const a of movers) {
    if (!s.armies[a.id]) continue;
    a.prog = a.dest && a.path.length ? Math.min(budget[a.id], 4) : 0;
  }
  checkSieges(s);
}

function sieges(s, ctx) {
  const d = DIFF[s.difficulty];
  for (const c of CITIES) {
    const st = s.cities[c.id];
    if (!st.siege) continue;
    const bes = armiesAt(s, c.id, 'gov'), def = enemyArmiesAt(s, c.id);
    if (!bes.length) { st.siege = null; continue; }
    if (battleAt(s, c.id)) continue;                   // a battle is pending here: it decides this month
    if (st.siege.mode === 'assault') {
      if (def.length) { openBattle(s, { at: c.id, kind: 'assault', ours: bes, theirs: def }); continue; }
      capture(s, ctx, c.id, 'assault');                // nobody on the walls
      continue;
    }
    st.siege.months++;
    // Salar rides out once with his horse against the besiegers of Mashhad («متعادل», «دشوار»), announced a month ahead
    if (c.id === 'mashhad' && d.ai !== 'none' && !s.flags.mashhadRide) {
      const fa = fieldArmy(s);
      if (fa && st.siege.months === 1) note(ctx, { who: 'sardar', tone: 'warn', title: 'سالار بیرون می‌تازد', prio: 88, cityId: 'mashhad',
        text: 'سالار ماه بعد با سوارانش به اردوی ما می‌تازد.', detail: 'دیده‌بانان خبر آوردند که سالار سوارانش را گرد می‌آورد. نبردی در میدان در پیش است؛ در برابر سواره، سنگر گرفتن کارساز است.' });
      if (fa && st.siege.months >= 2) {
        s.flags.mashhadRide = s.turn;
        fa.at = 'mashhad'; fa.dest = null; fa.path = []; fa.prog = 0;
        openBattle(s, { at: 'mashhad', kind: 'field', ours: bes, theirs: [fa], attacker: 'enemy' });
        continue;
      }
    }
    if (def.length) {
      // Salar's horse inside a besieged town ride out once (normal) or whenever it pays (hard); a strong garrison sorties
      const sally = sallyOf(s, c.id, bes, 'month');
      if (sally) {
        if (sally.why === 'horse') { s.flags['faSortie_' + c.id] = s.turn; if (d.ai === 'once') s.ai.used = true; }
        st.siege.sallied = true;
        openBattle(s, { at: c.id, kind: 'sortie', ours: bes, theirs: sally.who });
        continue;
      }
    }
    const drop = supportDrop(s, c.id).total;     // as forecast at the start of the month
    st.stores = Math.max(0, st.stores - 1);
    st.support = Math.max(0, st.support - drop);
    for (const x of def) { x.inf -= Math.round(x.inf * 0.03); x.cav -= Math.round(x.cav * 0.03); }
    ctx.steps.push({ k: 'siege', city: c.id, army: st.siege.army, support: st.support, stores: st.stores });
    if (st.stores <= 0 || st.support <= 0) { capture(s, ctx, c.id, 'surrender'); continue; }
    const key = 'siegeTerms_' + c.id;
    if (st.support <= TERMS_AT && !s.flags[key]) {
      s.flags[key] = s.turn;
      note(ctx, { who: 'monshi', tone: 'good', title: `امان‌نامه ${cname(c.id)}`, prio: 75, cityId: c.id,
        text: `${cname(c.id)} با ${faNum(termsGift(s, c.id))} تومان دروازه‌ها را بی‌خون‌ریزی می‌گشاید.`,
        detail: `هواداری شورش در ${cname(c.id)} به ${faNum(st.support)} رسید. هر ماه صبر، هم ارزان‌تر می‌شود و هم دیرتر.`,
        action: { t: 'siege', army: st.siege.army, mode: 'terms' }, label: 'امان‌نامه' });
    }
  }
}

function recruits(s, ctx) {
  for (const c of CITIES) {
    const st = s.cities[c.id];
    if (!st.queue.length) continue;
    if (st.owner !== 'gov') { st.queue = []; continue; }
    let host = armiesAt(s, c.id, 'gov').sort((a, b) => (a.dest ? 1 : 0) - (b.dest ? 1 : 0) || byId(a, b))[0];
    if (!host) {
      s.flags.regN = (s.flags.regN || 0) + 1;
      const name = REGIMENTS[s.flags.regN - 1] || `فوج ${c.fa}${s.flags.regN > 3 ? ' ' + faNum(s.flags.regN - 3) : ''}`;
      host = newArmy(s, { side: 'gov', name, at: c.id });
    }
    for (const q of st.queue) {
      host[q.u] += q.n;
      ctx.steps.push({ k: 'recruited', city: c.id, army: host.id, u: q.u, n: q.n });
    }
    const sum = {}; for (const q of st.queue) sum[q.u] = (sum[q.u] || 0) + q.n;
    ctx.minor.push(`${joinFa(Object.keys(sum).map(u => `${faNum(sum[u])} ${u === 'art' ? 'توپ' : u === 'cav' ? 'سوار' : 'پیاده'}`))} در ${c.fa} آماده شد`);
    st.queue = [];
  }
}

// buildings, roads and recruits that finished: one low-key line a month
function minorLine(ctx) {
  if (!ctx.minor.length) return;
  let shown = ctx.minor.length;
  const line = n => `${ctx.minor.slice(0, n).join('؛ ')}${n < ctx.minor.length ? ' و…' : ''}.`;
  while (shown > 1 && line(shown).length > 90) shown--;
  const n = { who: 'monshi', tone: 'info', minor: true, title: 'کارهای این ماه', text: line(shown), prio: 15 };
  if (shown < ctx.minor.length) n.detail = `${ctx.minor.join('؛ ')}.`;
  if (ctx.minorCity) n.cityId = ctx.minorCity;
  ctx.notes.push(n);
}

function supplyAll(s) { for (const a of govArmies(s)) a.supplied = supplyAt(s, a.at).ok; }

function loseMen(s, ctx, a, f, why) {
  const li = Math.round(a.inf * f), lc = Math.round(a.cav * f);
  if (li + lc <= 0) return 0;
  a.inf -= li; a.cav -= lc;
  ctx.steps.push({ k: 'desert', army: a.id, n: li + lc, why });
  s.stats.deserted += li + lc;
  dropIfEmpty(s, a);
  return li + lc;
}

function economy(s, ctx) {
  const e = econ(s);
  let gold = s.gold + e.goldIn - e.court - e.extra - e.loan;
  if (gold >= e.pay) gold -= e.pay;
  else {
    const f = Math.max(0, gold) / Math.max(1, e.pay);
    gold = 0;
    let lost = 0;
    for (const a of govArmies(s)) lost += loseMen(s, ctx, a, 0.12 * (1 - f), 'pay');
    addTrust(s, -3);
    s.stats.missedPay = (s.stats.missedPay || 0) + 1;
    note(ctx, { who: 'mostowfi', tone: 'bad', title: 'مواجب عقب افتاد', prio: 94,
      text: `مواجب کامل داده نشد و ${menFa(lost)} گریختند.`,
      detail: 'اعتماد شاه ۳ واحد افت کرد. خرج ماهانه از درآمد بیشتر است: بازار تازه، تنظیم دفتر مالیه، یا دست نگه داشتن از سربازگیری چاره کار است.' });
  }
  s.gold = Math.round(gold);
  let grain = s.grain + e.grainIn - e.grainOut;
  if (grain < 0) {
    const q = Math.min(1, -grain / Math.max(1, e.grainOut));
    let lost = 0;
    for (const a of govArmies(s)) if (a.supplied) lost += loseMen(s, ctx, a, 0.12 * q * (s.reforms.vaccine ? 0.6 : 1), 'grain');
    addTrust(s, -2);
    grain = 0;
    s.stats.hungry = (s.stats.hungry || 0) + 1;
    note(ctx, { who: 'anbardar', tone: 'bad', title: 'انبارها خالی شد', prio: 93,
      text: `غله تمام شد و ${menFa(lost)} از گرسنگی گریختند.`,
      detail: 'اعتماد شاه ۲ واحد افت کرد. کشتزار تازه، یا انبار بیشتر پیش از زمستان، چاره کار است.' });
  }
  const cap = e.grainCap;
  s.flags.wasted = grain > cap ? Math.round(grain - cap) : 0;
  s.grain = Math.round(Math.min(grain, cap));
}

function attrition(s, ctx) {
  for (const a of govArmies(s)) {
    if (!a.supplied) {
      const n = loseMen(s, ctx, a, 0.08 * (s.reforms.vaccine ? 0.6 : 1), 'supply');
      if (n) s.flags['unsupLost_' + a.id] = (s.flags['unsupLost_' + a.id] || 0) + n;
    }
    if (s.flags.coldMarch && isWinter(s.date.m) && ctx.moved && ctx.moved.has(a.id) && s.armies[a.id]) loseMen(s, ctx, a, 0.10, 'supply');
  }
}

function trustDrift(s) {
  const d = DIFF[s.difficulty];
  if (s.flags.peace || s.turn < d.driftFrom || s.cities.mashhad.owner !== 'rebel' || !d.drift) return;
  s.flags.trustAcc = (s.flags.trustAcc || 0) + d.drift;
  const whole = Math.floor(s.flags.trustAcc);
  if (whole > 0) { s.flags.trustAcc -= whole; addTrust(s, -whole); }
}

function khansAuto(s, ctx) {
  const m = s.cities.mashhad;
  if (m.owner === 'gov' || m.support < 25) for (const k in s.khans) if (s.khans[k].stance !== 'gov') khanSubmit(s, ctx, k, 'auto');
}

export function checkVictory(s, ctx) {
  if (!s.over && !s.flags.peace && s.cities.mashhad.owner === 'gov') {
    if (ctx) khansAuto(s, ctx);
    victory(s);
    s.decision = { id: 'salar_fate', turn: s.turn };
    return true;
  }
  return false;
}

// After victory: peaceful free play. The rest of the province submits, Salar's men scatter; no deadline, no court
// drift, no decisions. The victory snapshot stays in flags.victory for the UI; endings cannot be reached again.
export function continuePeace(s) {
  if (!s.over || s.over.result !== 'victory') return { ok: false, reason: 'آرامش پس از گشودن مشهد ممکن است.' };
  if (s.decision) {
    const ctx = { steps: [], notes: [] };
    autoDecide(s, ctx);
  }
  s.flags.victory = s.over;
  s.over = null;
  s.flags.peace = true;
  s.decision = null;
  s.ai.plan = null;
  for (const c of CITIES) {
    const st = s.cities[c.id];
    st.siege = null;
    if (st.owner === 'rebel' || st.owner === 'khan') { st.owner = 'gov'; st.support = 0; if (st.khan) delete st.khan; }
  }
  for (const k in s.khans) s.khans[k].stance = 'gov';
  for (const a of armyList(s)) if (a.side !== 'gov') delete s.armies[a.id];
  for (const a of govArmies(s)) a.supplied = supplyAt(s, a.at).ok;
  chronicle(s, 'monshi', 'جنگ پایان یافت؛ روزگار آبادانی آغاز شد.');
  return { ok: true };
}

export function endTurn(s) {
  const report = { turn: s.turn, date: { ...s.date }, steps: [], reports: [], delta: { gold: 0, grain: 0, trust: 0 }, decision: null, over: null, battle: null };
  if (s.over) { report.over = s.over; return report; }
  if (s.battle) {
    report.battle = pendingBattle(s);
    return { ...report, ok: false, refused: true, reason: `نخست نبرد ${cname(s.battle.at)} را به پایان برسانید، قربان.` };
  }
  const ctx = { steps: report.steps, notes: [], minor: [] };
  const peace = !!s.flags.peace;
  const g0 = s.gold, gr0 = s.grain, t0 = s.trust;
  if (s.decision) autoDecide(s, ctx);
  works(s, ctx);
  if (!peace) activatePlans(s, ctx);
  movement(s, ctx);
  supplyAll(s);
  sieges(s, ctx);
  decisionTick(s, ctx);
  recruits(s, ctx);
  supplyAll(s);
  economy(s, ctx);
  attrition(s, ctx);
  trustDrift(s);
  khansAuto(s, ctx);
  checkVictory(s, ctx);
  if (!s.over) planAI(s, ctx);
  // next month
  s.turn++;
  s.date.m++;
  if (s.date.m > 12) { s.date.m = 1; s.date.y++; }
  if (s.date.m === 1) { s.flags.winterCamp = false; s.flags.coldMarch = false; }
  supplyAll(s);
  if (!s.over && !peace && s.trust <= 0) dismissed(s);
  if (!s.over && !peace && s.turn > s.maxTurns) timeout(s);
  minorLine(ctx);
  if (!s.over) report.decision = checkTriggers(s);
  else if (s.decision) report.decision = null;
  if (s.over) clearBattles(s);
  if (s.battle) {
    const b = pendingBattle(s), more = (s.battleQueue || []).length;
    ctx.notes.push({ who: 'sardar', tone: 'warn', title: b.title, prio: 99, cityId: b.at,
      text: `${b.intro.replace(/\.$/, '')}؛ فرمان شما لازم است.`.length <= 90 ? `${b.intro.replace(/\.$/, '')}؛ فرمان شما لازم است.` : b.intro,
      detail: `${b.scout.text}${more ? ` پس از آن ${faNum(more)} نبرد دیگر هم در پیش است.` : ''}` });
  }
  report.reports = buildReports(s, ctx);
  report.battle = pendingBattle(s);
  report.delta = { gold: s.gold - g0, grain: s.grain - gr0, trust: s.trust - t0 };
  report.over = s.over;
  if (s.trust < s.stats.lowestTrust) s.stats.lowestTrust = s.trust;
  return report;
}
export { cityById, BUILDINGS, ufa, TERMS_AT, retreat, capture, loseCity, men, dropIfEmpty };
