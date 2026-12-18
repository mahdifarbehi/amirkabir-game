// Playable battles (DESIGN.md section 8). A fight with a government army is not resolved at month end: it
// waits in state.battle (more in state.battleQueue) and the player fights it in up to 3 rounds, one order a
// round. Everything is stated: the matchup table is in each order's desc, the enemy follows a readable habit,
// the scout says what to expect (certain with enough cavalry, a guess without), and the only dice are the
// small seeded luck of every battle (±10%) and which of his two habits the enemy follows.
import { cityById, roadBetween } from './data.js';
import { DIFF, men, wallMult, militiaOf, supplyAt, armiesAt, enemyArmiesAt, sumPower, armyList } from './rules.js';
import { rnd } from './rng.js';
import { retreat, capture, loseCity, addTrust, chronicle, checkSieges, dropIfEmpty } from './world.js';
import { cname, faNum, menFa } from './text.js';

export const ORDER_IDS = ['push', 'flank', 'guns', 'hold', 'withdraw', 'auto'];
export const ORDER_FA = { push: 'پیشروی پیاده', flank: 'دور زدن با سواره', guns: 'آتش توپخانه', hold: 'سنگر گرفتن', withdraw: 'عقب‌نشینی', auto: 'به سردار بسپار' };
const FIGHT = ['push', 'flank', 'guns', 'hold'];
// how much each arm counts under each order
// (guns: the infantry stands by while the guns work, so a battery of 4 or more is what makes it pay)
const MULT = { push: { inf: 1.15, cav: 0.9, art: 0.9 }, flank: { inf: 0.7, cav: 1.6, art: 0.5 }, guns: { inf: 0.5, cav: 0.5, art: 3 }, hold: { inf: 0.7, cav: 0.7, art: 0.7 } };
// MATCH[a][b]: a's blows count this much when the other side plays b (the stated matchups)
const MATCH = {
  push: { push: 1, flank: 0.85, guns: 1.25, hold: 0.85 },
  flank: { push: 1.4, flank: 1, guns: 1.3, hold: 0.7 },
  guns: { push: 1, flank: 0.75, guns: 1, hold: 1.3 },
  hold: { push: 0.95, flank: 1.3, guns: 0.8, hold: 1 },
};
const EXPECT_FA = { push: 'پیاده‌اش را پیش می‌آورد', flank: 'با سواره دور می‌زند', guns: 'توپ‌هایش را به کار می‌گیرد', hold: 'سنگر می‌گیرد' };
const KIND_FA = { field: 'نبرد در میدان', assault: 'یورش به دیوار', sortie: 'بیرون‌زدن پادگان', defence: 'دفاع از شهر' };

const arms = (s, ids) => ids.map(id => s.armies[id]).filter(Boolean);
const sum = list => list.reduce((t, a) => ({ inf: t.inf + a.inf, cav: t.cav + a.cav, art: t.art + a.art }), { inf: 0, cav: 0, art: 0 });
const clampM = x => Math.max(0, Math.min(100, Math.round(x)));
export const battleAt = (s, at) => [s.battle, ...(s.battleQueue || [])].find(b => b && b.at === at) || null;
export const engaged = (s, armyId) => [s.battle, ...(s.battleQueue || [])].some(b => b && (b.ours.includes(armyId) || b.theirs.includes(armyId)));
const attackingWalls = (b, gov) => (b.kind === 'assault' && gov) || (b.kind === 'defence' && !gov);
const behindWalls = (b, gov) => (b.kind === 'assault' && !gov) || (b.kind === 'defence' && gov);

// Morale 0-100: 60, plus the Shah's trust and our record (or Salar's support in Mashhad), less hunger; walls add.
function startMorale(s, b, gov, list) {
  let m = 60;
  if (gov) {
    m += (s.trust - 50) / 5 + Math.max(-10, Math.min(10, 2 * ((s.stats.won || 0) - (s.stats.lost || 0))));
    if (list.some(a => !supplyAt(s, a.at).ok)) m -= 10;
  } else m += list[0] && list[0].side === 'khan' ? -5 : Math.max(-10, Math.min(10, (s.cities.mashhad.support - 60) / 5));
  if (behindWalls(b, gov)) m += 8 * cityById[b.at].walls;
  return clampM(Math.max(30, m));
}

// The enemy's two habits: [usual, other]; he opens with them.
function habit(s, b) {
  const T = sum(arms(s, b.theirs)), share = T.cav / Math.max(1, T.inf + T.cav);
  switch (b.kind) {
    case 'assault': return ['hold', T.art >= 2 ? 'guns' : 'push'];            // a garrison holds its walls
    case 'defence': return ['push', T.art >= 2 ? 'guns' : 'push'];            // storming our walls
    case 'sortie': return ['push', share >= 0.2 ? 'flank' : 'hold'];
    default: return share >= 0.4 ? ['flank', 'push'] : ['push', 'hold'];      // Salar's horse likes to flank
  }
}
function okFor(s, b, gov, order) {
  const X = sum(arms(s, gov ? b.ours : b.theirs));
  if (order === 'flank') {
    if (attackingWalls(b, gov) || behindWalls(b, gov)) return gov && attackingWalls(b, gov) ? 'سواره از دیوار بالا نمی‌رود.' : 'پشت دیوار جای دور زدن نیست.';
    if (X.cav < 200 || X.cav < 0.1 * (X.inf + X.cav)) return 'سواره‌ای برای دور زدن نداریم.';
  }
  if (order === 'guns' && X.art === 0) return 'توپی همراه سپاه نیست.';
  if (order === 'withdraw' && gov && b.kind === 'defence' && b.round === 1) return 'در دور نخست دفاع، شهر را نمی‌شود رها کرد.';
  return null;
}
// After the first round the enemy reads the field, as any commander would: he presses (push) when our morale is
// well below his, and digs in (hold) when his own is shaken. Otherwise he keeps to his habit.
function mood(b) {
  if (b.round > 1 && b.morale.ours < b.morale.theirs - 15) return 'press';
  if (b.round > 1 && b.morale.theirs < 40) return 'shaken';
  return null;
}
function rollNext(s, b) {
  const [a, c] = habit(s, b), md = mood(b);
  let o = md === 'press' ? 'push' : md === 'shaken' ? 'hold' : rnd(s) < 0.7 ? a : c;
  if (okFor(s, b, false, o)) o = okFor(s, b, false, a) ? 'push' : a;
  b.next = o; b.mood = md;
}
// what the sardar expects without seeing it: the same reading of morale, else the usual habit
const guessOf = (s, b) => (b.mood === 'press' ? 'push' : b.mood === 'shaken' ? 'hold' : habit(s, b)[0]);
// who attacked: holding gains him nothing
const attackerGov = b => b.kind === 'assault' || (b.kind === 'field' && b.attacker !== 'enemy');

// Open a battle (or join one already pending at this place). ours / theirs: army objects.
export function openBattle(s, { at, kind, ours, theirs, attacker }) {
  if (!s.battleQueue) s.battleQueue = [];
  const stop = a => { a.dest = null; a.path = []; a.prog = 0; };
  ours.forEach(stop); theirs.forEach(stop);
  const old = battleAt(s, at);
  if (old) {
    for (const a of ours) if (!old.ours.includes(a.id)) old.ours.push(a.id);
    for (const a of theirs) if (!old.theirs.includes(a.id)) old.theirs.push(a.id);
    return old;
  }
  s.flags.battleN = (s.flags.battleN || 0) + 1;
  const b = { id: 'b' + s.flags.battleN, at, kind, round: 1, maxRounds: 3, turn: s.turn,
    ours: ours.map(a => a.id), theirs: theirs.map(a => a.id), side: theirs[0].side,
    militia: kind === 'defence' ? militiaOf(s, at) : 0, walls: 1, morale: { ours: 0, theirs: 0 }, next: 'push', log: [],
    start: { ours: sum(ours), theirs: sum(theirs) }, attacker: attacker || (kind === 'sortie' || kind === 'defence' ? 'enemy' : 'gov') };
  if (kind === 'assault') b.walls = wallMult(s, at, sum(ours).art);
  if (kind === 'defence') b.walls = wallMult(s, at, sum(theirs).art);
  b.morale = { ours: startMorale(s, b, true, ours), theirs: startMorale(s, b, false, theirs) };
  rollNext(s, b);
  if (!s.battle) s.battle = b; else s.battleQueue.push(b);
  return b;
}

function strength(s, b, gov, order, vs, luck = 1) {
  const list = arms(s, gov ? b.ours : b.theirs), X = sum(list), m = MULT[order];
  let p = X.inf * (gov && s.reforms.nezam ? 1.2 : 1) * m.inf + X.cav * 1.3 * m.cav * (attackingWalls(b, gov) ? 0.4 : 1) + X.art * 60 * m.art;
  if (gov) p += b.militia * m.inf;
  p *= MATCH[order][vs];
  if (gov && list.some(a => !supplyAt(s, a.at).ok)) p *= 0.7;
  if (behindWalls(b, gov)) p *= b.walls;
  p *= 0.6 + 0.4 * (gov ? b.morale.ours : b.morale.theirs) / 100;
  return p * luck;
}
// one round's losses (fractions) and morale drops, for given orders
function exchange(s, b, ours, theirs, lo = 1, lt = 1) {
  const so = strength(s, b, true, ours, theirs, lo), st = strength(s, b, false, theirs, ours, lt);
  const r = so / Math.max(1, st);
  if (ours === 'hold' && theirs === 'hold') {
    // both dig in: hardly a shot, and the side that came to attack loses heart
    const g = attackerGov(b);
    return { r, fO: 0.005, fT: 0.005, dO: g ? 6 : 1, dT: g ? 1 : 6, stand: true };
  }
  const fT = Math.max(0.01, Math.min(0.3, 0.07 * Math.pow(r, 0.8))) * (theirs === 'hold' ? 0.7 : 1);
  const fO = Math.max(0.01, Math.min(0.3, 0.07 * Math.pow(r, -0.8))) * (ours === 'hold' ? 0.7 : 1);
  // the side that lost the larger share of its men lost the round: its morale takes a further knock
  return { r, fO, fT, dO: fO * 200 + (fO > fT * 1.2 ? 8 : 0), dT: fT * 200 + (fT > fO * 1.2 ? 8 : 0) };
}

// What the scout believes: certain with enough cavalry (a tenth of our men, or 400 riders), else the usual habit.
function scoutOf(s, b) {
  const O = sum(arms(s, b.ours));
  const sure = O.cav >= 400 || O.cav >= 0.1 * (O.inf + O.cav);
  const expect = sure ? b.next : guessOf(s, b);
  const why = b.mood === 'press' ? ' (ما را لرزان می‌بیند)' : b.mood === 'shaken' ? ' (خودش لرزان است)' : '';
  return { sure, expect, text: sure ? `دیده‌بانان سواره دیدند که دشمن ${EXPECT_FA[expect]}${why}.` : `به گمان سردار دشمن ${EXPECT_FA[expect]}${why}؛ سواره کافی نداریم که مطمئن شویم.` };
}
// Outlook against what the scout expects, relative to the best order we have: 'good' = among the best and not losing,
// 'poor' = losing, or far worse than the best; so the words point at the order that fits this round.
function netOf(s, b, order, expect) { const x = exchange(s, b, order, expect); return x.dT - x.dO; }
function outlooks(s, b, expect) {
  const nets = {};
  for (const o of FIGHT) if (!okFor(s, b, true, o)) nets[o] = netOf(s, b, o, expect);
  const best = Math.max(...Object.values(nets));
  const word = n => (n === undefined ? 'poor' : n >= best - 3 && n > -5 ? 'good' : n < -5 || n < best - 12 ? 'poor' : 'even');
  const out = {}; for (const o of FIGHT) out[o] = word(nets[o]);
  out.withdraw = 'even';
  return out;
}
// The sardar's doctrine: he plans against what he expects without the scouts (the usual habit, or the enemy's
// reading of morale), weighs every order he can give and takes the best. Sound, not always the best: a player who
// reads the scout's sighting does better when the enemy breaks his habit.
function recommendOf(s, b, expect) {
  let best = 'push', bestNet = -Infinity;
  for (const o of ['push', 'hold', 'guns', 'flank']) {
    if (okFor(s, b, true, o)) continue;
    const x = exchange(s, b, o, expect), net = x.dT - x.dO;
    if (net > bestNet + 0.5) { best = o; bestNet = net; }
  }
  return best;
}
const DESC = {
  push: 'پیاده‌ها یکپارچه پیش می‌روند؛ در برابر توپ کارساز است و در برابر دور زدن سواره ضعیف.',
  flank: 'سواره بیش از همیشه به حساب می‌آید؛ در برابر پیشروی و توپ کارساز است و در برابر سنگر ضعیف.',
  guns: 'پیاده می‌ایستد و هر توپ سه برابر به حساب می‌آید و دیوار را می‌کوبد؛ با چهار توپ و بیشتر در برابر سنگر کارساز است و در برابر سواره ضعیف.',
  hold: 'تلفات ما کمتر می‌شود اما ضربه ما کم است؛ تنها در برابر دور زدن سواره کارساز است و دو سنگر در برابر هم دل مهاجم را می‌شکند.',
};
function withdrawDesc(b) {
  return { field: 'نبرد پایان می‌یابد و سپاه با تلفات کم به نزدیک‌ترین شهر خودی عقب می‌نشیند.',
    assault: 'یورش متوقف می‌شود و محاصره ادامه می‌یابد.', sortie: 'محاصره برچیده می‌شود و سپاه با تلفات کم عقب می‌نشیند.',
    defence: 'سپاه با تلفات کم عقب می‌نشیند و شهر به دست دشمن می‌افتد.' }[b.kind];
}

export function pendingBattle(s) {
  const b = s.battle;
  if (!b) return null;
  const O = sum(arms(s, b.ours)), T = sum(arms(s, b.theirs)), sc = scoutOf(s, b);
  const ourName = (s.armies[b.ours[0]] || {}).name || 'سپاه ما', theirName = (s.armies[b.theirs[0]] || {}).name || 'دشمن';
  const est = n => (sc.sure ? n : Math.round(n / 100) * 100);
  let rec = recommendOf(s, b, guessOf(s, b));
  if (okFor(s, b, true, rec)) rec = 'push';
  const look = outlooks(s, b, sc.expect);
  const orders = ORDER_IDS.map(id => {
    const why = id === 'auto' ? null : okFor(s, b, true, id);
    const o = { id, label: ORDER_FA[id], desc: id === 'auto' ? `سردار در دورهای باقی‌مانده خودش فرمان می‌دهد؛ اکنون «${ORDER_FA[rec]}» را برمی‌گزیند.` : id === 'withdraw' ? withdrawDesc(b) : DESC[id], ok: !why,
      outlook: id === 'auto' ? look[rec] : why ? 'poor' : look[id] };
    if (why) o.reason = why;
    return o;
  });
  const intro = {
    field: `سپاه ما و ${theirName} در ${cname(b.at)} رو در رو شده‌اند.`,
    assault: `سپاه ما آماده یورش به دیوارهای ${cname(b.at)} است.`,
    sortie: `پادگان ${cname(b.at)} از دروازه بیرون زده و به اردوی ما می‌تازد.`,
    defence: `${theirName} به ${cname(b.at)} یورش آورده‌اند.`,
  }[b.kind];
  return {
    id: b.id, at: b.at, atFa: cname(b.at), kind: b.kind, kindFa: KIND_FA[b.kind], round: b.round, maxRounds: b.maxRounds,
    title: `نبرد ${cname(b.at)}`, intro,
    ours: { army: b.ours[0], armies: [...b.ours], name: ourName, inf: O.inf, cav: O.cav, art: O.art, men: O.inf + O.cav, morale: b.morale.ours },
    theirs: { name: theirName, side: b.side, inf: est(T.inf), cav: est(T.cav), art: T.art, men: est(T.inf) + est(T.cav), morale: b.morale.theirs, estimate: !sc.sure },
    walls: +b.walls.toFixed(2), militia: b.militia, scout: { text: sc.text, expect: sc.expect, sure: sc.sure },
    orders, recommend: rec, log: b.log.map(x => ({ ...x })),
  };
}

export function battleCan(s, order) {
  const b = s.battle;
  if (!b) return { ok: false, reason: 'نبردی در پیش نیست.' };
  if (!ORDER_IDS.includes(order)) return { ok: false, reason: 'چنین فرمانی در نبرد نیست.' };
  if (order === 'auto') return { ok: true, info: `سردار نبرد ${cname(b.at)} را به پایان می‌برد.` };
  const why = okFor(s, b, true, order);
  if (why) return { ok: false, reason: why };
  return { ok: true, info: `${ORDER_FA[order]}: ${order === 'withdraw' ? withdrawDesc(b) : DESC[order]}` };
}

function lose(a, f) { const li = Math.round(a.inf * f), lc = Math.round(a.cav * f); a.inf -= li; a.cav -= lc; return li + lc; }
function loseAll(s, ids, f) { let n = 0; for (const a of arms(s, ids)) n += lose(a, f); return n; }
function loseGuns(s, ids, f) { for (const a of arms(s, ids)) a.art -= Math.min(a.art, Math.round(a.art * f)); }

function round(s, b, order) {
  const theirs = b.next;
  const lo = 0.9 + rnd(s) * 0.2, lt = 0.9 + rnd(s) * 0.2;
  const x = exchange(s, b, order, theirs, lo, lt);
  const lossOurs = loseAll(s, b.ours, x.fO), lossTheirs = loseAll(s, b.theirs, x.fT);
  b.morale.ours = clampM(b.morale.ours - x.dO);
  b.morale.theirs = clampM(b.morale.theirs - x.dT);
  if (order === 'guns' && b.kind === 'assault') b.walls = Math.max(1, b.walls - 0.06 * sum(arms(s, b.ours)).art);
  if (theirs === 'guns' && b.kind === 'defence') b.walls = Math.max(1, b.walls - 0.06 * sum(arms(s, b.theirs)).art);
  const text = x.stand ? `هر دو سو سنگر گرفتند و جنگی درنگرفت؛ دل ${attackerGov(b) ? 'سپاه ما' : 'دشمن'} سست‌تر شد.` : x.r >= 1.25 ? `«${ORDER_FA[order]}» در برابر «${ORDER_FA[theirs]}» دشمن کارگر افتاد.`
    : x.r >= 0.8 ? `«${ORDER_FA[order]}» در برابر «${ORDER_FA[theirs]}» دشمن؛ دو سو هم‌وزن جنگیدند.`
      : `«${ORDER_FA[theirs]}» دشمن بر «${ORDER_FA[order]}» ما چیره شد.`;
  const entry = { round: b.round, ours: order, theirs, text, lossOurs, lossTheirs, moraleOurs: b.morale.ours, moraleTheirs: b.morale.theirs };
  b.log.push(entry);
  s.stats.battleRounds = (s.stats.battleRounds || 0) + 1;
  b.round++;
  return entry;
}

// One order. Returns { ok, round, rounds, done, result? }.
export function battleAct(s, ctx, order) {
  const b = s.battle;
  const rounds = [];
  let result = null;
  const play = o => {
    if (o === 'withdraw') { result = finish(s, ctx, b, 'withdraw'); return; }
    rounds.push(round(s, b, o));
    if (b.morale.theirs <= 0) result = finish(s, ctx, b, 'gov');
    else if (b.morale.ours <= 0) result = finish(s, ctx, b, 'enemy');
    else if (b.round > b.maxRounds) result = finish(s, ctx, b, 'draw');
    else rollNext(s, b);
  };
  if (order === 'auto') {
    while (!result) { const p = pendingBattle(s); play(p.recommend); }
  } else play(order);
  const out = { ok: true, round: rounds[rounds.length - 1] || null, rounds, done: !!result };
  if (result) out.result = result;
  return out;
}

// Rout losses: the winner's horse rides down the fleeing (up to 40% of the winner's men in the saddle counts).
function pursuit(s, winnerIds, decisive) {
  const W = sum(arms(s, winnerIds)), share = Math.min(0.4, W.cav / Math.max(1, W.inf + W.cav));
  return decisive ? 0.06 + 0.25 * share : 0.03 + 0.1 * share;
}
// Will the garrison come out? One sally per siege at most, and never a hopeless one (under half our strength).
// phase 'arrive': the Mashhad reckoning (only the garrison on «آرام»), or the first Khorasan town testing us
// («متعادل» and «دشوار»); phase 'month': Salar's horse inside (once on «متعادل»), or a garrison stronger than us.
const KHORASAN_TOWNS = new Set(['jajarm', 'bojnurd', 'quchan', 'sabzevar', 'nishapur', 'torshiz', 'torbat']);
export function sallyOf(s, town, bes, phase) {
  const st = s.cities[town], d = DIFF[s.difficulty];
  if ((st.siege && st.siege.sallied) || !bes.length) return null;
  const def = enemyArmiesAt(s, town);
  if (!def.length) return null;
  const fa = def.find(a => a.field && a.side === 'rebel');
  let who = null, why = null, ride = null;
  if (phase === 'arrive') {
    if (town === 'mashhad' && !s.flags.reckoning) { who = d.ai === 'none' ? def.filter(a => !a.field) : def; why = 'reckoning'; }
    else if (d.ai !== 'none' && !s.flags.firstSally && KHORASAN_TOWNS.has(town)) {
      who = def; why = 'first';
      // too few to come out alone: Salar's horse rides in from next door to make it a real fight (his one move on «متعادل»)
      const horse = armyList(s).find(a => a.side === 'rebel' && a.field && a.at !== town && roadBetween(a.at, town));
      if (horse && sumPower(s, def) < 0.5 * sumPower(s, bes, { supplied: true })) { who = [...def, horse]; ride = horse; }
    }
  }
  if (!who && phase !== 'arrive') {
    if (fa && d.ai !== 'none' && !s.flags['faSortie_' + town] && !(d.ai === 'once' && s.ai.used)) { who = [fa]; why = 'horse'; }
    else if (d.sortie && sumPower(s, def) > sumPower(s, bes, { supplied: true }) * d.sortie) { who = def; why = 'strong'; }
  }
  if (!who || !who.length) return null;
  if (sumPower(s, who) < 0.5 * sumPower(s, bes, { supplied: true })) return null;
  return ride ? { who, why, ride } : { who, why };
}

function finish(s, ctx, b, how) {
  const at = b.at, ours = arms(s, b.ours), theirs = arms(s, b.theirs);
  const lostO = b.log.reduce((t, x) => t + x.lossOurs, 0), lostT = b.log.reduce((t, x) => t + x.lossTheirs, 0);
  let winner, text, captured = null, retreatTo = null, extraO = 0, extraT = 0;
  const enemyName = b.side === 'khan' ? 'سواران خان' : 'سپاه سالار';
  const outcome = how === 'draw'
    ? (b.kind === 'field' ? (b.morale.ours < b.morale.theirs ? 'enemy-soft' : 'gov-soft') : b.kind === 'defence' ? 'gov-soft' : 'stand')
    : how;
  const retreatOurs = () => { for (const a of ours) { const to = retreat(s, ctx, a); if (to) retreatTo = to; } checkSieges(s); };
  const retreatTheirs = () => { for (const a of theirs) if (s.armies[a.id] && !a.garrison) retreat(s, ctx, a); };
  if (outcome === 'gov' || outcome === 'gov-soft') {
    winner = 'gov';
    extraT = loseAll(s, b.theirs, pursuit(s, b.ours, outcome === 'gov'));
    if (outcome === 'gov') loseGuns(s, b.theirs, 0.5);
    s.stats.won = (s.stats.won || 0) + 1;
    if (b.kind === 'assault') {
      capture(s, ctx, at, 'assault'); captured = at;
      text = `دیوارهای ${cname(at)} فرو ریخت و شهر گشوده شد.`;
    } else if (b.kind === 'sortie') {
      if (at === 'mashhad' && s.cities.mashhad.owner === 'rebel') s.cities.mashhad.support = Math.max(0, s.cities.mashhad.support - 8);
      text = `پادگان ${cname(at)} شکست خورد و به پشت دیوارها گریخت.`;
    } else {
      retreatTheirs();
      text = b.kind === 'defence' ? `${enemyName} از پای دیوارهای ${cname(at)} گریختند.` : `${enemyName} در ${cname(at)} شکستند و گریختند.`;
    }
    if (lostT + extraT >= 800) addTrust(s, 2);
  } else if (outcome === 'enemy' || outcome === 'enemy-soft') {
    winner = b.side;
    extraO = loseAll(s, b.ours, pursuit(s, b.theirs, outcome === 'enemy'));
    s.stats.lost = (s.stats.lost || 0) + 1;
    retreatOurs();
    if (b.kind === 'defence' && s.cities[at].owner === 'gov') { loseCity(s, ctx, at, theirs.find(a => s.armies[a.id])); }
    addTrust(s, b.kind === 'assault' ? -3 : -4);
    text = b.kind === 'defence' ? `${cname(at)} از دست رفت و سپاه ما عقب نشست.` : `سپاه ما در ${cname(at)} شکست خورد و عقب نشست.`;
  } else if (outcome === 'withdraw') {
    winner = 'draw';
    extraO = loseAll(s, b.ours, 0.03);
    if (b.kind === 'assault') { if (s.cities[at].siege) s.cities[at].siege.mode = 'blockade'; text = `یورش به ${cname(at)} متوقف شد و محاصره ادامه دارد.`; }
    else {
      if (b.kind === 'sortie' && s.cities[at].siege) s.cities[at].siege = null;
      retreatOurs();
      if (b.kind === 'defence' && s.cities[at].owner === 'gov') loseCity(s, ctx, at, theirs.find(a => s.armies[a.id]));
      addTrust(s, -1);
      text = `سپاه ما از ${cname(at)} با نظم عقب نشست.`;
    }
  } else {                                                  // stand: an assault called off, a sortie beaten back to a draw
    winner = 'draw';
    if (s.cities[at].siege) s.cities[at].siege.mode = 'blockade';
    text = b.kind === 'assault' ? `دیوار ${cname(at)} پابرجا ماند؛ یورش متوقف شد و محاصره ادامه دارد.` : `پادگان ${cname(at)} به پشت دیوارها برگشت و محاصره ادامه دارد.`;
  }
  for (const a of [...ours, ...theirs]) if (s.armies[a.id]) dropIfEmpty(s, a);
  s.stats.battles = (s.stats.battles || 0) + 1;
  if (winner === 'gov') s.stats.battlesWon = (s.stats.battlesWon || 0) + 1;
  const chase = winner === 'gov' && sum(ours).cav >= 200 ? ' سواره ما گریختگان را دنبال کرد.' : winner !== 'gov' && winner !== 'draw' && sum(theirs).cav >= 200 ? ' سواره دشمن گریختگان ما را دنبال کرد.' : '';
  const detail = `ما ${menFa(lostO + extraO)} از دست دادیم و دشمن ${menFa(lostT + extraT)}.${chase}`;
  const tone = winner === 'gov' ? 'good' : winner === 'draw' ? 'info' : 'bad';
  ctx.notes.unshift({ who: 'sardar', tone, title: `نبرد ${cname(at)}`, text, detail, prio: 97, cityId: at });
  chronicle(s, 'sardar', `نبرد ${cname(at)}: ${text}`);
  // next battle in the queue, if both sides are still there
  s.battle = null;
  while (s.battleQueue && s.battleQueue.length) {
    const n = s.battleQueue.shift();
    n.ours = n.ours.filter(id => s.armies[id] && s.armies[id].at === n.at);
    n.theirs = n.theirs.filter(id => s.armies[id] && s.armies[id].at === n.at);
    if (n.ours.length && n.theirs.length && !(n.kind === 'assault' && s.cities[n.at].owner === 'gov')) {
      n.start = { ours: sum(arms(s, n.ours)), theirs: sum(arms(s, n.theirs)) };
      s.battle = n; break;
    }
  }
  const res = { winner, text, detail };
  if (captured) res.captured = captured;
  if (retreatTo) res.retreatTo = retreatTo;
  return res;
}

export function clearBattles(s) { s.battle = null; s.battleQueue = []; }
export { faNum, men, armiesAt, DIFF };
