// Sim tests: plain node asserts, no framework, exit code 1 on any failure.
// Run in the lab box: tools/box.sh run 'node tests/sim.test.mjs'
import assert from 'node:assert/strict';
import {
  createGame, loadGame, CITIES, ROADS, KHANS, DIFFICULTIES, DISCLAIMER, INTRO, REFORMS,
} from '../www/src/sim/index.js';

let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; const st = String(e && e.stack || e).split('\n'); console.log('FAIL ' + name + '\n     ' + [st[0], ...st.filter(l => /sim\/|tests\//.test(l)).slice(0, 3)].join('\n     ')); }
}

const BAD = /[\u200E\u200F\u202A-\u202E\u2066-\u2069]/;
const LATIN_DIGIT = /[0-9]/;
function checkText(t, where) {
  assert.equal(typeof t, 'string', `${where}: not a string`);
  assert.ok(t.length > 0, `${where}: empty`);
  assert.ok(!BAD.test(t), `${where}: invisible direction mark in "${t}"`);
  assert.ok(!LATIN_DIGIT.test(t), `${where}: Latin digit in "${t}"`);
  assert.ok(!/undefined|NaN|null|\[object/.test(t), `${where}: broken text "${t}"`);
}
// phone-sized items: title at most 4 words, text one sentence of at most 90 characters, polite address
const FAMILIAR = /(^|[\s«(،؛:])(کن|بکن|نکن|بساز|بگیر|نگیر|ببر|بفرست|بگذار|بکش|ببند|بزن|بپذیر|نپذیر|برو|بیاور|بخر|بده|بمان|بنویس|داری|خودت|تو|می‌شوی|کرده‌ای|کردی|پذیرفتی)(?=[\s.،؛!:)»]|$)/;
function checkPolite(t, where) { assert.ok(!FAMILIAR.test(t), `${where}: familiar singular in "${t}"`); }
function checkItem(r, where) {
  checkText(r.title, where + ' title'); checkText(r.text, where + ' text');
  assert.ok(r.title.trim().split(/\s+/).length <= 4, `${where}: title over 4 words "${r.title}"`);
  assert.ok(r.text.length <= 90, `${where}: text over 90 characters (${r.text.length}) "${r.text}"`);
  assert.ok(!/[.!؟?]\s+\S/.test(r.text), `${where}: more than one sentence "${r.text}"`);
  if (r.detail !== undefined) checkText(r.detail, where + ' detail');
  if (r.action) checkText(r.label, where + ' label');
  for (const t of [r.title, r.text, r.detail || '', r.label || '']) checkPolite(t, where);
}
function rng(seed) { let t = seed >>> 0; return () => { t = (t + 0x6D2B79F5) >>> 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
const gov = g => Object.values(g.state.armies).filter(a => a.side === 'gov');
const main = g => gov(g).sort((a, b) => (b.inf + b.cav) - (a.inf + a.cav))[0];
const put = (g, id, at, inf, cav = 0, art = 0) => { const a = g.state.armies[id]; Object.assign(a, { at, inf, cav, art, dest: null, path: [], prog: 0 }); return a; };

function invariants(g, where) {
  const s = g.state;
  assert.ok(Number.isFinite(s.gold) && s.gold >= 0, `${where}: gold ${s.gold}`);
  assert.ok(Number.isFinite(s.grain) && s.grain >= 0, `${where}: grain ${s.grain}`);
  assert.ok(s.trust >= 0 && s.trust <= 100, `${where}: trust ${s.trust}`);
  for (const a of Object.values(s.armies)) {
    for (const k of ['inf', 'cav', 'art']) assert.ok(Number.isInteger(a[k]) && a[k] >= 0, `${where}: army ${a.id} ${k}=${a[k]}`);
    assert.ok(s.cities[a.at], `${where}: army ${a.id} at unknown ${a.at}`);
  }
  for (const c of Object.values(s.cities)) {
    assert.ok(c.support >= 0 && c.support <= 100, `${where}: support ${c.id} ${c.support}`);
    assert.ok(c.stores >= 0, `${where}: stores ${c.id}`);
    for (const b of ['bazaar', 'farm', 'granary', 'barracks']) assert.ok(c.b[b] >= 0 && c.b[b] <= 3, `${where}: ${c.id} ${b}`);
    if (c.siege) assert.ok(gov(g).some(a => a.at === c.id), `${where}: siege of ${c.id} without besiegers`);
  }
  assert.doesNotThrow(() => JSON.parse(JSON.stringify(s)));
}

// ---------- contract shape ----------
test('initial state is populated and contract-shaped', () => {
  const g = createGame({ seed: 7, difficulty: 'normal' });
  const s = g.state;
  for (const k of ['v', 'seed', 'difficulty', 'turn', 'date', 'gold', 'grain', 'trust', 'over', 'cities', 'roads', 'armies', 'khans', 'reforms', 'flags', 'log']) assert.ok(k in s, k);
  assert.equal(Object.keys(s.cities).length, CITIES.length);
  assert.equal(Object.keys(s.roads).length, ROADS.length);
  assert.equal(Object.keys(s.khans).length, Object.keys(KHANS).length);
  assert.deepEqual(s.date, { y: 1227, m: 8 });
  const t = gov(g);
  assert.equal(t.length, 1); assert.equal(t[0].at, 'tehran'); assert.ok(t[0].inf >= 1000);
  assert.ok(Object.values(s.armies).some(a => a.side === 'rebel' && !a.garrison));
  assert.ok(s.gold > 0 && s.gold < 2000);
  for (const a of Object.values(s.armies)) for (const k of ['id', 'side', 'name', 'at', 'inf', 'cav', 'art', 'dest', 'path', 'garrison', 'supplied']) assert.ok(k in a, k);
  // turn 1 has something to do
  assert.ok(g.can({ t: 'recruit', city: 'tehran', u: 'inf' }).ok);
  assert.ok(g.can({ t: 'build', city: 'tehran', b: 'bazaar' }).ok);
  assert.ok(g.objective().suggest.length >= 1);
});

test('every API method returns the contract shape', () => {
  const g = createGame({ seed: 3 });
  const e = g.economy();
  for (const k of ['gold', 'goldIn', 'goldOut', 'goldNet', 'grain', 'grainIn', 'grainOut', 'grainNet', 'grainCap', 'soldiers', 'lines']) assert.ok(k in e, k);
  for (const l of e.lines) { checkText(l.fa, 'economy line'); assert.ok(l.kind === 'gold' || l.kind === 'grain'); }
  for (const c of CITIES) {
    const ci = g.cityInfo(c.id);
    assert.equal(ci.buildings.length, 4); assert.equal(ci.recruit.length, 3);
    for (const b of ci.buildings) { if (b.next) checkText(b.next.effect, 'effect'); if (!b.can.ok) checkText(b.can.reason, 'build reason ' + c.id); }
    checkText(ci.supply.text, 'supply'); ci.notes.forEach(n => checkText(n, 'city note'));
    if (ci.khan) checkText(ci.khan.fa, 'khan');
  }
  for (const id in g.state.armies) {
    const ai = g.armyInfo(id);
    for (const k of ['men', 'power', 'supplied', 'supplyFrom', 'location', 'order', 'upkeep', 'eats', 'notes']) assert.ok(k in ai, k);
    for (const c of CITIES) {
      const f = g.forecast(id, c.id);
      assert.ok(['battle', 'siege', 'move', 'none'].includes(f.kind));
      for (const k of ['odds', 'oddsFa', 'ours', 'theirs', 'walls', 'etaTurns', 'path', 'supplied', 'notes']) assert.ok(k in f, k);
      f.notes.forEach(n => checkText(n, 'forecast note'));
      if (f.kind === 'battle' || f.kind === 'siege') assert.ok(['crushing', 'good', 'even', 'poor', 'hopeless'].includes(f.odds));
    }
  }
  const p = g.path(main(g).id, 'mashhad');
  assert.equal(p.path[0], 'tehran'); assert.equal(p.path[p.path.length - 1], 'mashhad'); assert.equal(p.blockedAt, 'sabzevar');
  assert.ok(p.turns >= 4);
  const o = g.objective();
  for (const k of ['id', 'title', 'why', 'blockers', 'progress', 'done']) assert.ok(k in o, k);
  checkText(o.title, 'obj'); checkText(o.why, 'obj why'); o.blockers.forEach(b => checkText(b, 'blocker'));
  assert.equal(g.pendingDecision(), null);
  assert.equal(typeof g.serialize(), 'string');
  for (const r of g.reforms()) { checkText(r.fa, 'reform'); checkText(r.effect, 'reform effect'); }
  for (const r of ROADS) checkText(g.roadInfo(r.id).workFa, 'road');
  const pr = g.prosperity();
  assert.ok(Number.isInteger(pr.score) && pr.score >= 0 && pr.score <= pr.max && pr.max === 100);
  checkText(pr.label, 'prosperity'); assert.ok(pr.parts.length >= 4);
  pr.parts.forEach(x => { checkText(x.fa, 'prosperity part'); assert.ok(Number.isFinite(x.value)); });
  assert.equal(pr.parts.reduce((t, x) => t + x.value, 0), pr.score);
  g.objective().suggest.forEach(x => { checkText(x.label, 'suggest'); checkPolite(x.label, 'suggest'); });
});

test('DIFFICULTIES, DISCLAIMER and INTRO are exported and clean', () => {
  assert.deepEqual(DIFFICULTIES.map(d => d.id), ['easy', 'normal', 'hard']);
  assert.deepEqual(DIFFICULTIES.map(d => d.fa), ['آرام', 'متعادل', 'دشوار']);
  DIFFICULTIES.forEach(d => assert.ok(!BAD.test(d.blurb)));
  assert.ok(!BAD.test(DISCLAIMER) && DISCLAIMER.length > 20);
  assert.ok(INTRO.length >= 3 && INTRO.length <= 4);
  INTRO.forEach(c => { assert.ok(!BAD.test(c.title + c.text)); });
  assert.equal(createGame({ difficulty: 'easy' }).state.maxTurns, 48);
  assert.equal(createGame({ difficulty: 'normal' }).state.maxTurns, 36);
});

// ---------- determinism and saves ----------
function scripted(g, k) {          // a fixed set of actions, the same for every run
  const m = main(g);
  const acts = [
    { t: 'recruit', city: 'tehran', u: 'inf' }, { t: 'build', city: 'shahrud', b: 'granary' }, { t: 'reform', id: 'budget' },
    { t: 'build', city: 'tehran', b: 'bazaar' }, m && { t: 'move', army: m.id, to: k < 8 ? 'shahrud' : 'sabzevar' },
    { t: 'build', city: 'damghan', b: 'granary' }, { t: 'road', road: 'damghan-shahrud' },
  ];
  for (const a of acts) if (a) g.do(a);
  const d = g.pendingDecision(); if (d) g.do({ t: 'decide', id: d.id, option: d.options[0].id });
  const sieging = gov(g).find(a => g.state.cities[a.at].siege);
  if (sieging) g.do({ t: 'siege', army: sieging.id, mode: g.cityInfo(sieging.at).siege.assault.odds === 'crushing' ? 'assault' : 'blockade' });
}

test('determinism: same seed and actions give the same state', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    const a = createGame({ seed: 99, difficulty: diff }), b = createGame({ seed: 99, difficulty: diff });
    for (let k = 0; k < 30 && !a.state.over; k++) { scripted(a, k); scripted(b, k); a.endTurn(); b.endTurn(); }
    assert.equal(a.serialize(), b.serialize(), diff);
  }
});

test('save/load round trip mid-campaign continues identically', () => {
  const a = createGame({ seed: 5, difficulty: 'normal' });
  for (let k = 0; k < 12; k++) { scripted(a, k); a.endTurn(); }
  const b = loadGame(a.serialize());
  assert.equal(b.serialize(), a.serialize());
  for (let k = 12; k < 30 && !a.state.over; k++) {
    scripted(a, k); scripted(b, k);
    const ra = a.endTurn(), rb = b.endTurn();
    assert.deepEqual(ra, rb);
  }
  assert.equal(a.serialize(), b.serialize());
  assert.throws(() => loadGame('{"v":999}'));
});

// ---------- action guards ----------
test('can/do guards: every action refuses with a Persian reason and leaves state untouched', () => {
  const g = createGame({ seed: 11 });
  const m = main(g);
  const bad = [
    { t: 'build', city: 'nowhere', b: 'farm' }, { t: 'build', city: 'mashhad', b: 'farm' }, { t: 'build', city: 'tehran', b: 'palace' },
    { t: 'recruit', city: 'tehran', u: 'art' }, { t: 'recruit', city: 'semnan', u: 'inf' }, { t: 'recruit', city: 'tehran', u: 'dragons' },
    { t: 'road', road: 'nishapur-mashhad' }, { t: 'road', road: 'no-road' }, { t: 'road', road: 'sabzevar-torshiz' },
    { t: 'move', army: 'zzz', to: 'semnan' }, { t: 'move', army: m.id, to: 'atlantis' }, { t: 'move', army: Object.values(g.state.armies).find(a => a.side === 'rebel').id, to: 'tehran' },
    { t: 'split', army: m.id, inf: m.inf, cav: m.cav, art: m.art }, { t: 'split', army: m.id, inf: 0, cav: 0, art: 0 }, { t: 'split', army: m.id, inf: m.inf + 1 },
    { t: 'split', army: m.id, inf: 0, cav: 0, art: 2 }, { t: 'merge', army: m.id, into: m.id },
    { t: 'siege', army: m.id, mode: 'assault' }, { t: 'siege', army: m.id, mode: 'terms' },
    { t: 'khan', khan: 'bojnurd' }, { t: 'khan', khan: 'quchan' }, { t: 'khan', khan: 'nobody' },
    { t: 'reform', id: 'chapar' }, { t: 'reform', id: 'magic' }, { t: 'decide', id: 'arrears', option: 'cut' }, { t: 'fly' }, null,
  ];
  for (const a of bad) {
    const before = g.serialize();
    const c = g.can(a), d = g.do(a);
    assert.equal(c.ok, false, JSON.stringify(a)); assert.equal(d.ok, false, JSON.stringify(a));
    checkText(c.reason, 'reason ' + JSON.stringify(a));
    assert.equal(g.serialize(), before, 'state changed by refused ' + JSON.stringify(a));
  }
  // money short: the reason names the exact gap
  g.state.gold = 100;
  const r = g.can({ t: 'build', city: 'tehran', b: 'bazaar' });
  assert.equal(r.ok, false); assert.ok(r.reason.includes('۴۵۰'), r.reason);
  // one build at a time per city
  g.state.gold = 5000;
  assert.ok(g.do({ t: 'build', city: 'tehran', b: 'bazaar' }).ok);
  assert.equal(g.can({ t: 'build', city: 'tehran', b: 'farm' }).ok, false);
  // batches per month = barracks level
  assert.ok(g.do({ t: 'recruit', city: 'tehran', u: 'inf' }).ok);
  assert.ok(g.do({ t: 'recruit', city: 'tehran', u: 'inf' }).ok);       // Tehran's barracks starts at level 2
  assert.equal(g.can({ t: 'recruit', city: 'tehran', u: 'inf' }).ok, false);
  // tier-1 towns stop at 2
  g.state.cities.semnan.b.farm = 2;
  assert.equal(g.can({ t: 'build', city: 'semnan', b: 'farm' }).ok, false);
  // at most two road works
  assert.ok(g.do({ t: 'road', road: 'tehran-semnan' }).ok);
  assert.ok(g.do({ t: 'road', road: 'semnan-damghan' }).ok);
  assert.equal(g.can({ t: 'road', road: 'damghan-shahrud' }).ok, false);
});

test('can/do success: costs are charged exactly and effects land', () => {
  const g = createGame({ seed: 12 });
  const s = g.state;
  const before = s.gold;
  const c = g.can({ t: 'build', city: 'shahrud', b: 'granary' });
  assert.ok(c.ok && c.cost.gold > 0); checkText(c.info, 'info');
  g.do({ t: 'build', city: 'shahrud', b: 'granary' });
  assert.equal(s.gold, before - c.cost.gold);
  g.endTurn();
  assert.equal(s.cities.shahrud.b.granary, 1);
  const m = main(g), men0 = m.inf;
  assert.ok(g.do({ t: 'recruit', city: 'tehran', u: 'inf' }).ok);
  g.endTurn();
  assert.ok(main(g).inf >= men0 + 500 - 50);
  const sp = g.do({ t: 'split', army: m.id, inf: 500, cav: 0, art: 0 });
  assert.ok(sp.ok && s.armies[sp.army].inf === 500);
  assert.ok(g.do({ t: 'merge', army: sp.army, into: m.id }).ok);
  assert.ok(!s.armies[sp.army]);
  assert.ok(g.do({ t: 'move', army: m.id, to: 'semnan' }).ok);
  assert.equal(s.armies[m.id].dest, 'semnan');
  assert.ok(g.do({ t: 'move', army: m.id, to: m.at }).ok);
  assert.equal(s.armies[m.id].dest, null);
  s.gold = 1000;
  assert.ok(g.do({ t: 'reform', id: 'budget' }).ok);
  assert.ok(s.reforms.budget);
  assert.equal(g.can({ t: 'reform', id: 'budget' }).ok, false);
});

// ---------- rules ----------
test('supply rule: road cost <= 4 to a held granary, not through enemy towns; 8% loss a month', () => {
  const g = createGame({ seed: 21 });
  const s = g.state, m = main(g);
  s.cities.shahrud.b.granary = 1;
  put(g, m.id, 'jajarm', 3000);          // shahrud -> jajarm = 2
  assert.equal(g.armyInfo(m.id).supplied, true);
  assert.equal(g.armyInfo(m.id).supplyFrom, 'shahrud');
  put(g, m.id, 'nishapur', 3000);        // shahrud -> sabzevar -> nishapur = 5, and sabzevar is Salar's
  assert.equal(g.armyInfo(m.id).supplied, false);
  s.cities.sabzevar.owner = 'gov'; s.cities.sabzevar.b.granary = 0;   // held but no granary: 5 > 4, still out
  assert.equal(g.armyInfo(m.id).supplied, false);
  s.roads['shahrud-sabzevar'].improved = true;   // 1 + 2 = 3
  assert.equal(g.armyInfo(m.id).supplied, true);
  s.cities.sabzevar.owner = 'rebel';     // the path passes an enemy town again
  assert.equal(g.armyInfo(m.id).supplied, false);
  // the loss
  s.cities.sabzevar.owner = 'gov'; s.roads['shahrud-sabzevar'].improved = false; s.cities.sabzevar.b.granary = 0;
  for (const a of Object.values(s.armies)) if (a.at === 'nishapur' && a.side !== 'gov') delete s.armies[a.id];
  s.cities.nishapur.owner = 'gov'; s.cities.nishapur.b.granary = 0;
  put(g, m.id, 'nishapur', 3000);
  assert.equal(g.armyInfo(m.id).supplied, false);
  g.endTurn();
  assert.equal(s.armies[m.id].inf, 3000 - Math.round(3000 * 0.08));
  assert.ok(g.advice().some(a => a.id === 'unsup_' + m.id));
});

test('siege: blockade lowers stores and support; terms at <= 40; stores 0 means surrender', () => {
  const g = createGame({ seed: 31 });
  const s = g.state, m = main(g);
  s.cities.shahrud.b.granary = 1;
  put(g, m.id, 'shahrud', 2600, 0, 4);                 // strong enough to besiege, not so strong that a sally is hopeless
  assert.ok(/پادگان بیرون می‌زند/.test(g.can({ t: 'move', army: m.id, to: 'sabzevar' }).info), 'the move warns of the sally');
  g.do({ t: 'move', army: m.id, to: 'sabzevar' });
  for (let k = 0; k < 4 && !s.cities.sabzevar.siege; k++) g.endTurn();
  const st = s.cities.sabzevar;
  assert.ok(st.siege, 'siege begins on arrival');
  assert.equal(g.pendingBattle() && g.pendingBattle().kind, 'sortie', 'the first besieged town sallies out once');
  while (g.pendingBattle()) g.do({ t: 'battle', order: 'auto' });
  assert.ok(st.siege, 'the sally is beaten back');
  put(g, m.id, 'sabzevar', 6000, 0, 4);
  const sup0 = st.support, sto0 = st.stores;
  const drop = g.cityInfo('sabzevar').siege.drop;
  g.endTurn();
  assert.equal(st.stores, sto0 - 1);
  assert.equal(st.support, sup0 - drop);
  // terms refused above 40, accepted at 40 for the stated gift
  st.support = 45;
  assert.equal(g.can({ t: 'siege', army: m.id, mode: 'terms' }).ok, false);
  st.support = 40; s.gold = 5000;
  // terms need besiegers at least 1.25 times the defenders, and the refusal names the shortfall
  const defMen = g.cityInfo('sabzevar').siege.terms.men;
  m.inf = Math.floor(defMen.need * 0.9);
  const small = g.can({ t: 'siege', army: m.id, mode: 'terms' });
  assert.equal(small.ok, false); assert.ok(/کم داریم/.test(small.reason), small.reason);
  assert.ok(g.cityInfo('sabzevar').siege.terms.men.short > 0);
  m.inf = 6000;
  const c = g.can({ t: 'siege', army: m.id, mode: 'terms' });
  assert.ok(c.ok);
  g.do({ t: 'siege', army: m.id, mode: 'terms' });
  assert.equal(st.owner, 'gov'); assert.equal(s.gold, 5000 - c.cost.gold);
  assert.equal(s.stats.mashhadHow, null);
  // starvation
  const g2 = createGame({ seed: 32 });
  const m2 = main(g2);
  g2.state.cities.shahrud.b.granary = 1;
  put(g2, m2.id, 'sabzevar', 6000); g2.state.cities.sabzevar.siege = { army: m2.id, months: 0, mode: 'blockade' };
  g2.state.cities.sabzevar.stores = 1; g2.state.cities.sabzevar.support = 90;
  const rep = g2.endTurn();
  assert.equal(g2.state.cities.sabzevar.owner, 'gov');
  assert.ok(rep.steps.some(x => x.k === 'capture' && x.city === 'sabzevar' && x.how === 'surrender'));
});

test('siege: assault wins with guns and numbers, fails and retreats when weak', () => {
  const g = createGame({ seed: 41 });
  const s = g.state, m = main(g);
  s.cities.shahrud.b.granary = 1;
  put(g, m.id, 'sabzevar', 9000, 0, 8); s.cities.sabzevar.siege = { army: m.id, months: 1, mode: 'blockade' };
  const f = g.forecast(m.id, 'sabzevar');
  assert.equal(f.kind, 'siege'); assert.equal(f.odds, 'crushing');
  assert.ok(g.do({ t: 'siege', army: m.id, mode: 'assault' }).ok);
  g.endTurn();
  assert.equal(g.pendingBattle().kind, 'assault');
  const res = g.do({ t: 'battle', order: 'auto' });
  assert.equal(s.cities.sabzevar.owner, 'gov');
  assert.equal(res.result.winner, 'gov'); assert.equal(res.result.captured, 'sabzevar');
  assert.ok(s.stats.captured.some(x => x.city === 'sabzevar' && x.how === 'assault'));
  // weak: retreat, recoverable
  const g2 = createGame({ seed: 42 });
  const m2 = main(g2);
  g2.state.cities.shahrud.b.granary = 1;
  put(g2, m2.id, 'mashhad', 800); g2.state.cities.mashhad.siege = { army: m2.id, months: 1, mode: 'assault' };
  g2.endTurn();
  const res2 = g2.do({ t: 'battle', order: 'auto' });
  const rep2 = { reports: res2.notes };
  assert.equal(g2.state.cities.mashhad.owner, 'rebel');
  assert.equal(g2.state.cities.mashhad.siege, null);
  const a2 = g2.state.armies[m2.id];
  assert.ok(!a2 || a2.at !== 'mashhad', 'loser does not stay');
  assert.ok(rep2.reports.some(r => r.tone === 'bad'));
});

test('khans: gift needs gold and a strong enough army nearby; then towns turn', () => {
  const g = createGame({ seed: 51 });
  const s = g.state, m = main(g);
  s.gold = 3000;
  assert.equal(g.can({ t: 'khan', khan: 'quchan' }).ok, false);
  put(g, m.id, 'bojnurd', 1200);        // adjacent to Quchan (and besieging Bojnurd: fine for this test)
  assert.ok(g.can({ t: 'khan', khan: 'quchan' }).ok);
  g.do({ t: 'khan', khan: 'quchan' });
  assert.equal(s.khans.quchan.stance, 'gov'); assert.equal(s.cities.quchan.owner, 'gov');
  // hostile Bojnurd needs power >= his riders: 1000 cav = 1300
  put(g, m.id, 'jajarm', 1000);
  assert.equal(g.can({ t: 'khan', khan: 'bojnurd' }).ok, false);
  put(g, m.id, 'jajarm', 2000);
  assert.ok(g.can({ t: 'khan', khan: 'bojnurd' }).ok);
  g.do({ t: 'khan', khan: 'bojnurd' });
  assert.equal(s.cities.jajarm.owner, 'gov'); assert.equal(s.cities.bojnurd.owner, 'gov');
});

test('Salar on easy never leaves his walls; on normal at most one telegraphed move', () => {
  for (const [diff, max] of [['easy', 0], ['normal', 1]]) {
    for (let seed = 1; seed <= 6; seed++) {
      const g = createGame({ seed, difficulty: diff });
      let rebelMoves = 0, announced = 0;
      const r = rng(seed);
      for (let k = 0; k < 40 && !g.state.over; k++) {
        fuzzTurn(g, r);
        const rep = g.endTurn();
        rebelMoves += rep.steps.filter(x => x.k === 'move' && g.state.armies[x.army] && g.state.armies[x.army].side === 'rebel').length;
        announced += rep.reports.filter(x => x.title.startsWith('سالار رو به')).length;
      }
      if (max === 0) assert.equal(rebelMoves, 0, `${diff} seed ${seed}`);
      assert.ok(g.state.ai.used ? announced <= 1 : announced === 0, `${diff} seed ${seed}: ${announced} announcements`);
      if (diff === 'easy') assert.equal(g.state.stats.lowestTrust >= 0, true);
    }
  }
});

test('advisor: reports are capped, deduplicated, and a standing warning is not repeated', () => {
  const g = createGame({ seed: 61 });
  const s = g.state;
  s.gold = 50;                                       // broke: the treasury warning should come once
  g.do({ t: 'recruit', city: 'tehran', u: 'inf' });
  s.reforms.budget = false;
  const m = main(g); m.inf = 9000;                   // pay far above income
  let goldReports = 0;
  for (let k = 0; k < 6; k++) {
    const rep = g.endTurn();
    assert.ok(rep.reports.length <= 5);
    const titles = rep.reports.map(r => r.title);
    assert.equal(new Set(titles).size, titles.length);
    rep.reports.forEach(r => { checkText(r.text, 'report'); checkText(r.title, 'title'); assert.ok(['mostowfi', 'sardar', 'anbardar', 'monshi'].includes(r.who)); assert.ok(['good', 'info', 'warn', 'bad'].includes(r.tone)); });
    rep.reports.forEach(r => checkItem(r, 'report'));
    goldReports += rep.reports.filter(r => r.title === 'کسری خزانه').length;
  }
  assert.ok(goldReports <= 3, 'treasury warning repeated ' + goldReports + ' times (allowed only when it worsens)');
  // a quiet month says nothing
  const q = createGame({ seed: 62, difficulty: 'easy' });
  let silent = 0;
  for (let k = 0; k < 8; k++) if (q.endTurn().reports.length === 0) silent++;
  assert.ok(silent >= 1, 'no quiet month at all');
});

test('advisor acknowledges a fix that is under way', () => {
  const g = createGame({ seed: 63 });
  const s = g.state, m = main(g);
  s.cities.shahrud.b.granary = 0;
  put(g, m.id, 'jajarm', 3000);
  s.cities.jajarm.owner = 'gov'; s.cities.jajarm.khan = undefined;
  for (const a of Object.values(s.armies)) if (a.at === 'jajarm' && a.side !== 'gov') delete s.armies[a.id];
  for (const a of gov(g)) a.supplied = false;
  let adv = g.advice().find(a => a.id === 'unsup_' + m.id);
  assert.ok(adv && adv.action && adv.action.t === 'build', 'suggests a granary');
  g.do(adv.action);
  adv = g.advice().find(a => a.id === 'unsup_' + m.id);
  assert.ok(adv.detail.includes('در دست ساخت'), adv.detail);
});

test('every ending is reachable: victory, dismissal, timeout', () => {
  // victory by terms
  const g = createGame({ seed: 71 });
  const m = main(g);
  put(g, m.id, 'mashhad', 8000, 0, 6);
  g.state.cities.mashhad.siege = { army: m.id, months: 3, mode: 'blockade' };
  g.state.cities.mashhad.support = 35; g.state.gold = 5000;
  assert.ok(g.do({ t: 'siege', army: m.id, mode: 'terms' }).ok);
  assert.equal(g.state.over.result, 'victory');
  assert.ok(g.state.over.rankFa && g.state.over.epilogue.length >= 4);
  g.state.over.epilogue.forEach(t => assert.ok(!BAD.test(t)));
  const d = g.pendingDecision();
  assert.equal(d.id, 'salar_fate');
  assert.ok(g.do({ t: 'decide', id: 'salar_fate', option: 'exile' }).ok);
  assert.equal(g.state.over.fate, 'exile');
  assert.equal(g.endTurn().over.result, 'victory');
  assert.equal(g.can({ t: 'recruit', city: 'tehran', u: 'inf' }).ok, false);
  // dismissal
  const h = createGame({ seed: 72, difficulty: 'hard' });
  h.state.trust = 1;
  for (let k = 0; k < 10 && !h.state.over; k++) h.endTurn();
  assert.equal(h.state.over.result, 'dismissed');
  // timeout
  const t = createGame({ seed: 73, difficulty: 'normal' });
  t.state.reforms.budget = true;                        // idle, but paying its way (doing nothing at all runs out of money)
  let rep;
  for (let k = 0; k < 40 && !t.state.over; k++) rep = t.endTurn();
  assert.equal(t.state.over.result, 'timeout');
  assert.equal(rep.over.result, 'timeout');
  assert.equal(t.state.over.months, 36);
});

test('warnings come at least 3 months before either defeat', () => {
  // the clock: a player who does nothing is told well before the deadline
  const g = createGame({ seed: 81, difficulty: 'normal' });
  g.state.reforms.budget = true;
  let firstClock = null;
  for (let k = 0; k < 40 && !g.state.over; k++) {
    const t = g.state.turn, rep = g.endTurn();
    if (firstClock === null && rep.reports.some(r => r.title === 'زمان تنگ است')) firstClock = t;
  }
  assert.equal(g.state.over.result, 'timeout');
  assert.ok(firstClock !== null && firstClock <= g.state.maxTurns - 3, 'clock warning at ' + firstClock);
  // trust draining away under court intrigue
  const h = createGame({ seed: 82, difficulty: 'normal' });
  for (let k = 0; k < 9; k++) h.endTurn();
  h.state.trust = 12;
  let firstTrust = null, end = null;
  for (let k = 0; k < 30 && !h.state.over; k++) {
    const t = h.state.turn, rep = h.endTurn();
    if (firstTrust === null && rep.reports.some(r => r.title === 'اعتماد شاه')) firstTrust = t;
    if (h.state.over) end = t;
  }
  assert.equal(h.state.over.result, 'dismissed');
  assert.ok(firstTrust !== null && end - firstTrust >= 3, `trust warning ${firstTrust}, dismissed ${end}`);
});

// ---------- round 2: guidance, pace, peace ----------
function followObjective(g, stats) {
  for (let k = 0; k < 4; k++) {
    if (g.state.over) break;                            // the campaign ended within this month
    const pb = g.pendingBattle && g.pendingBattle();
    if (pb) { g.do({ t: 'battle', order: 'auto' }); continue; }
    const o = g.objective();
    if (stats && !o.suggest.length && g.state.gold >= 1200) stats.emptyRich++;
    const x = o.suggest[0];
    if (!x || !g.can(x.action).ok) break;
    g.do(x.action);
  }
}
test('following only objective().suggest[0] never starves or leaves pay unpaid, and wins (easy, normal)', () => {
  for (const diff of ['easy', 'normal']) {
    for (let seed = 1; seed <= 6; seed++) {
      const g = createGame({ seed, difficulty: diff });
      const st = { emptyRich: 0 };
      for (let k = 0; k < 60 && !g.state.over; k++) {
        followObjective(g, st);
        while (g.pendingBattle && g.pendingBattle()) g.do({ t: 'battle', order: 'auto' });
        const rep = g.endTurn();
        rep.reports.forEach(r => checkItem(r, `follow ${diff} ${seed}`));
      }
      const s = g.state;
      assert.ok((s.stats.battles || 0) >= (diff === 'easy' ? 1 : 2), `${diff} seed ${seed}: only ${s.stats.battles || 0} battles`);
      assert.ok(!s.stats.hungry, `${diff} seed ${seed}: hunger in ${s.stats.hungry} months`);
      assert.ok(!s.stats.missedPay, `${diff} seed ${seed}: pay missed in ${s.stats.missedPay} months`);
      assert.equal(s.over && s.over.result, 'victory', `${diff} seed ${seed}: ${s.over && s.over.result}`);
      assert.equal(st.emptyRich, 0, `${diff} seed ${seed}: no suggestion with a full treasury`);
    }
  }
});

test('a pressing gap becomes the objective, with its remedy first', () => {
  const g = createGame({ seed: 91 });
  const m = main(g);
  m.inf = 3500;                                         // more mouths than the stores can carry through winter
  g.state.gold = 3000;                                  // (and money enough, so grain is the gap)
  const o = g.objective();
  assert.equal(o.id, 'urgent'); assert.equal(o.urgent, 'grain');
  assert.ok(o.title.startsWith('نخست'));
  assert.equal(o.suggest[0].action.t, 'build');
  assert.ok(['granary', 'farm'].includes(o.suggest[0].action.b));
  assert.ok(o.next && o.step);
});

test('marching: Tehran to Shahrud 2 months, 1 with caravanserais; Shahrud to Sabzevar 2, then 1', () => {
  const g = createGame({ seed: 92 });
  const s = g.state, m = main(g);
  assert.equal(g.path(m.id, 'shahrud').turns, 2);
  for (const id of ['tehran-semnan', 'semnan-damghan', 'damghan-shahrud']) s.roads[id].improved = true;
  assert.equal(g.path(m.id, 'shahrud').turns, 1);
  put(g, m.id, 'shahrud', 3000);
  assert.equal(g.path(m.id, 'sabzevar').turns, 2);
  s.roads['shahrud-sabzevar'].improved = true;
  assert.equal(g.path(m.id, 'sabzevar').turns, 1);
  s.roads['shahrud-sabzevar'].improved = false; s.date.m = 10;     // winter still slows
  assert.ok(g.path(m.id, 'sabzevar').turns >= 2);
});

test('the rush is risky: storming walls without guns is forecast «ضعف»; khans grow dearer on hard', () => {
  const g = createGame({ seed: 93, difficulty: 'normal' });
  const m = main(g);
  put(g, m.id, 'sabzevar', 2500, 0, 0);
  assert.ok(['poor', 'hopeless'].includes(g.forecast(m.id, 'sabzevar').odds), g.forecast(m.id, 'sabzevar').odds);
  const h = createGame({ seed: 94, difficulty: 'hard' });
  const g0 = h.khans().find(k => k.id === 'bojnurd').gift;
  h.state.turn = 13;
  assert.ok(h.khans().find(k => k.id === 'bojnurd').gift > g0 * 1.3);
  const e = createGame({ seed: 95, difficulty: 'easy' });
  const e0 = e.khans().find(k => k.id === 'quchan').gift; e.state.turn = 13;
  assert.equal(e.khans().find(k => k.id === 'quchan').gift, e0);
});

test('finished works and recruits are one low-key line a month', () => {
  const g = createGame({ seed: 96 });
  assert.ok(g.do({ t: 'recruit', city: 'tehran', u: 'inf' }).ok);
  assert.ok(g.do({ t: 'build', city: 'semnan', b: 'granary' }).ok);
  const rep = g.endTurn();
  const minor = rep.reports.filter(r => r.minor);
  assert.equal(minor.length, 1);
  assert.ok(!minor[0].text.startsWith('این ماه') && minor[0].text.includes('تهران') && minor[0].text.includes('سمنان'), minor[0].text);
  checkItem(minor[0], 'minor');
});

test('after victory: prosperity in the score, and continuePeace gives free play without endings', () => {
  const g = createGame({ seed: 97 });
  const m = main(g);
  put(g, m.id, 'mashhad', 8000, 0, 6);
  g.state.cities.mashhad.siege = { army: m.id, months: 3, mode: 'blockade' };
  g.state.cities.mashhad.support = 35; g.state.gold = 5000;
  g.do({ t: 'siege', army: m.id, mode: 'terms' });
  const over = g.state.over;
  assert.equal(over.result, 'victory');
  assert.ok('prosperity' in over.scoreParts);
  assert.ok(over.epilogue.some(t => t.includes('آبادانی')));
  assert.ok(g.continuePeace().ok);
  const s = g.state;
  assert.equal(s.over, null); assert.equal(s.flags.peace, true); assert.equal(s.flags.victory.result, 'victory');
  assert.ok(!Object.values(s.armies).some(a => a.side !== 'gov'));
  assert.equal(g.continuePeace().ok, false);
  const t0 = s.trust;
  s.turn = s.maxTurns + 5;
  for (let k = 0; k < 4; k++) {
    const rep = g.endTurn();
    assert.equal(rep.over, null); assert.equal(rep.decision, null);
    rep.reports.forEach(r => checkItem(r, 'peace'));
  }
  assert.equal(s.trust, t0);
  const o = g.objective();
  assert.equal(o.id, 'peace');
  assert.ok(o.suggest.length >= 1);
  assert.ok(g.do(o.suggest[0].action).ok);
  assert.ok(g.can({ t: 'recruit', city: 'tehran', u: 'inf' }).ok);
});

// ---------- playable battles (DESIGN.md section 8) ----------
function fieldBattle(seed, opts = {}) {
  const g = createGame({ seed, difficulty: opts.diff || 'normal' });
  const s = g.state, m = main(g);
  s.cities.shahrud.b.granary = 1;
  put(g, m.id, 'shahrud', opts.inf ?? 4000, opts.cav ?? 600, opts.art ?? 4);
  const fa = s.armies[s.ai.fieldId];
  if (opts.field) { Object.assign(fa, { at: 'damghan', dest: null, path: [], prog: 0 }); g.do({ t: 'move', army: m.id, to: 'damghan' }); }
  else Object.assign(fa, { at: 'damghan', dest: 'shahrud', path: ['shahrud'], prog: 0 });
  return { g, m, fa };
}
const playOut = (g, pick) => { let n = 0; while (g.pendingBattle() && n++ < 10) { const r = g.do({ t: 'battle', order: pick(g.pendingBattle()) }); assert.ok(r.ok, r.reason); } };

test('battles: a fight with our army waits for the player; endTurn is refused until it is fought', () => {
  const { g, m, fa } = fieldBattle(101);
  const rep = g.endTurn();
  const b = g.pendingBattle();
  assert.ok(b, 'battle pending'); assert.equal(rep.battle.id, b.id);
  assert.equal(b.kind, 'defence'); assert.equal(b.at, 'shahrud'); assert.equal(b.round, 1); assert.equal(b.maxRounds, 3);
  for (const k of ['title', 'intro']) checkText(b[k], 'battle ' + k);
  for (const k of ['army', 'name', 'inf', 'cav', 'art', 'men', 'morale']) assert.ok(k in b.ours, k);
  for (const k of ['name', 'side', 'inf', 'cav', 'art', 'men', 'morale', 'estimate']) assert.ok(k in b.theirs, k);
  checkText(b.scout.text, 'scout'); assert.ok(['push', 'flank', 'guns', 'hold'].includes(b.scout.expect));
  assert.deepEqual(b.orders.map(o => o.id), ['push', 'flank', 'guns', 'hold', 'withdraw', 'auto']);
  b.orders.forEach(o => { checkText(o.label, 'order'); checkText(o.desc, 'desc'); checkPolite(o.desc, 'desc'); assert.ok(['good', 'even', 'poor'].includes(o.outlook)); if (!o.ok) checkText(o.reason, 'order reason'); });
  assert.ok(b.orders.find(o => o.id === b.recommend).ok);
  assert.ok(rep.reports.some(r => r.title === b.title), 'the sardar announces it');
  rep.reports.forEach(r => checkItem(r, 'battle report'));
  const t0 = g.state.turn, refused = g.endTurn();
  assert.equal(refused.ok, false); checkText(refused.reason, 'refusal'); assert.equal(g.state.turn, t0);
  assert.equal(g.can({ t: 'move', army: m.id, to: 'tehran' }).ok, false);
  assert.equal(g.can({ t: 'battle', order: 'withdraw' }).ok, false, 'no withdrawal on round 1 of a defence');
  assert.equal(g.can({ t: 'battle', order: 'charge' }).ok, false);
  const r1 = g.do({ t: 'battle', order: 'hold' });
  assert.ok(r1.ok && r1.round && r1.round.round === 1 && r1.round.ours === 'hold');
  checkText(r1.round.text, 'round text');
  if (!r1.done) {
    const r2 = g.do({ t: 'battle', order: 'auto' });
    assert.ok(r2.done && r2.result); checkText(r2.result.text, 'result');
    assert.ok(['gov', 'rebel', 'khan', 'draw'].includes(r2.result.winner));
    r2.notes.forEach(n => checkItem(n, 'battle note'));
  }
  assert.equal(g.pendingBattle(), null);
  assert.equal(g.can({ t: 'battle', order: 'push' }).ok, false);
  assert.ok(g.endTurn().ok !== false);
  void fa;
});

test('battles: order guards (no horse on walls, no guns without guns) and auto finishes every kind', () => {
  // assault without guns: flank and guns refused
  const g = createGame({ seed: 102 });
  const m = main(g);
  g.state.cities.shahrud.b.granary = 1;
  put(g, m.id, 'sabzevar', 6000, 500, 0); g.state.cities.sabzevar.siege = { army: m.id, months: 1, mode: 'blockade' };
  assert.ok(g.do({ t: 'siege', army: m.id, mode: 'assault' }).ok);
  g.endTurn();
  const b = g.pendingBattle();
  assert.equal(b.kind, 'assault');
  assert.equal(g.can({ t: 'battle', order: 'flank' }).ok, false);
  assert.equal(g.can({ t: 'battle', order: 'guns' }).ok, false);
  assert.ok(b.walls > 1);
  const r = g.do({ t: 'battle', order: 'auto' });
  assert.ok(r.done); assert.equal(g.pendingBattle(), null);
  if (r.result.winner === 'gov') assert.equal(g.state.cities.sabzevar.owner, 'gov');
  else assert.equal(g.state.cities.sabzevar.owner, 'rebel');
  // the reckoning at Mashhad on «آرام»: a sortie, fought with auto
  const e = createGame({ seed: 103, difficulty: 'easy' });
  const me = main(e);
  e.state.cities.nishapur.owner = 'gov'; e.state.cities.nishapur.b.granary = 1;
  for (const a of Object.values(e.state.armies)) if (a.at === 'nishapur' && a.side !== 'gov') delete e.state.armies[a.id];
  put(e, me.id, 'nishapur', 3600, 400, 4);             // a sally against a far bigger army would be hopeless
  e.do({ t: 'move', army: me.id, to: 'mashhad' });
  for (let k = 0; k < 3 && !e.pendingBattle(); k++) e.endTurn();
  const rb = e.pendingBattle();
  assert.ok(rb && rb.kind === 'sortie' && rb.at === 'mashhad', 'reckoning at Mashhad');
  assert.ok(e.do({ t: 'battle', order: 'auto' }).done);
});

test('player text: never Latin letters (no file names or source flags), never an empty objective list', () => {
  const LATIN = /[A-Za-z]/;
  const seen = [];
  const look = (t, where) => { if (typeof t === 'string' && LATIN.test(t)) seen.push(`${where}: ${t}`); };
  for (const diff of ['easy', 'normal']) {
    const g = createGame({ seed: 5, difficulty: diff });
    for (let k = 0; k < 40 && !g.state.over; k++) {
      const o = g.objective();
      assert.ok(o.suggest.length > 0, `${diff} month ${g.state.turn}: empty objective list`);
      [o.title, o.why, ...(o.blockers || []), ...o.suggest.map(x => x.label)].forEach(t => look(t, 'objective'));
      for (const a of g.advice()) [a.title, a.text, a.detail].forEach(t => look(t, 'advice'));
      for (const c of ['tehran', 'shahrud', 'sabzevar', 'mashhad']) { const ci = g.cityInfo(c); (ci.notes || []).forEach(t => look(t, 'city')); }
      const d = g.pendingDecision();
      if (d) { [d.title, d.text, d.detail, d.source, ...d.options.flatMap(x => [x.label, ...(x.effects || [])])].forEach(t => look(t, 'decision')); }
      followObjective(g);
      const r = g.endTurn();
      for (const x of r.reports || []) [x.title, x.text, x.detail].forEach(t => look(t, 'report'));
    }
    if (g.state.over) (g.state.over.epilogue || []).forEach(t => look(t, 'epilogue'));
  }
  assert.deepEqual(seen.slice(0, 5), []);
});

test('battles: deterministic, and reading the scout beats plain auto', () => {
  // an assault with guns and scouts on a garrison that mostly holds and sometimes pushes
  const run = (seed, pick) => {
    const g = createGame({ seed });
    const m = main(g);
    g.state.cities.shahrud.b.granary = 1;
    put(g, m.id, 'sabzevar', 4000, 600, 6); g.state.cities.sabzevar.siege = { army: m.id, months: 1, mode: 'assault' };
    g.endTurn(); assert.equal(g.pendingBattle().kind, 'assault'); playOut(g, pick); return g;
  };
  // a reader: takes the order whose outlook (computed from the scout's sighting) is best; the sardar's pick on a tie
  const RANK = { good: 2, even: 1, poor: 0 };
  const counter = b => { const rec = b.orders.find(o => o.id === b.recommend); const best = b.orders.filter(o => o.ok && !['withdraw', 'auto'].includes(o.id)).sort((x, y) => RANK[y.outlook] - RANK[x.outlook])[0]; return RANK[best.outlook] > RANK[rec.outlook] ? best.id : b.recommend; };
  assert.equal(run(5, () => 'auto').serialize(), run(5, () => 'auto').serialize());
  assert.equal(run(6, counter).serialize(), run(6, counter).serialize());
  let lossAuto = 0, lossCounter = 0, winsAuto = 0, winsCounter = 0;
  for (let seed = 200; seed < 240; seed++) {
    const a = run(seed, () => 'auto'), c = run(seed, counter);
    const men0 = 4600;
    const left = g => Object.values(g.state.armies).filter(x => x.side === 'gov').reduce((t, x) => t + x.inf + x.cav, 0);
    lossAuto += men0 - left(a); lossCounter += men0 - left(c);
    winsAuto += a.state.stats.battlesWon || 0; winsCounter += c.state.stats.battlesWon || 0;
  }
  assert.ok(lossCounter < lossAuto * 0.95, `counter ${lossCounter} vs auto ${lossAuto}`);
  assert.ok(winsCounter >= winsAuto, `wins counter ${winsCounter} vs auto ${winsAuto}`);
  console.log(`     40 assaults: losses auto ${lossAuto}, counter ${lossCounter}; wins auto ${winsAuto}, counter ${winsCounter}`);
});

// ---------- fuzz ----------
function fuzzBattles(g, r) {
  const ORDERS = ['push', 'flank', 'guns', 'hold', 'withdraw', 'auto'];
  for (let n = 0; g.pendingBattle() && n < 20; n++) {
    const b = g.pendingBattle();
    b.orders.forEach(o => { checkText(o.desc, 'order desc'); if (!o.ok) checkText(o.reason, 'order reason'); });
    const order = n > 12 ? 'auto' : ORDERS[Math.floor(r() * ORDERS.length)];
    const c = g.can({ t: 'battle', order }), d = g.do({ t: 'battle', order });
    assert.equal(c.ok, d.ok);
    if (!d.ok) checkText(d.reason, 'battle reason');
    else { if (d.round) checkText(d.round.text, 'round'); if (d.done) { checkText(d.result.text, 'result'); (d.notes || []).forEach(x => checkItem(x, 'battle note')); } }
  }
  assert.equal(g.pendingBattle(), null, 'battle never finished');
}
function fuzzTurn(g, r) {
  const s = g.state;
  fuzzBattles(g, r);
  const cities = CITIES.map(c => c.id), arms = Object.keys(s.armies);
  const pick = xs => xs[Math.floor(r() * xs.length)];
  const n = Math.floor(r() * 6);
  for (let i = 0; i < n; i++) {
    const a = pick(arms.length ? arms : ['x']);
    const army = s.armies[a];
    const acts = [
      { t: 'build', city: pick(cities), b: pick(['bazaar', 'farm', 'granary', 'barracks']) },
      { t: 'recruit', city: pick(cities), u: pick(['inf', 'cav', 'art']) },
      { t: 'road', road: pick(ROADS).id },
      { t: 'move', army: a, to: pick(cities) },
      { t: 'split', army: a, inf: Math.floor(r() * 1500), cav: Math.floor(r() * 300), art: Math.floor(r() * 3) },
      { t: 'merge', army: a, into: pick(arms) },
      { t: 'siege', army: a, mode: pick(['blockade', 'assault', 'terms']) },
      { t: 'khan', khan: pick(Object.keys(KHANS)) },
      { t: 'reform', id: pick(Object.keys(REFORMS)) },
    ];
    const act = pick(acts);
    const c = g.can(act), d = g.do(act);
    if (army && army.side !== 'gov' && act.army === a) assert.equal(d.ok, false, 'moved a rebel army');
    assert.equal(typeof c.ok, 'boolean');
    if (!d.ok) { checkText(d.reason, 'fuzz reason ' + JSON.stringify(act)); checkPolite(d.reason, 'reason'); }
  }
  const dec = g.pendingDecision();
  if (dec && r() < 0.8) g.do({ t: 'decide', id: dec.id, option: pick(dec.options).id });
  fuzzBattles(g, r);
}

test('fuzz: 200 random campaigns never crash, never break invariants, never print bad text', () => {
  const results = {};
  for (let i = 0; i < 200; i++) {
    const diff = ['easy', 'normal', 'hard'][i % 3];
    const g = createGame({ seed: 1000 + i, difficulty: diff });
    const r = rng(i + 1);
    for (let k = 0; k < 60 && !g.state.over; k++) {
      fuzzTurn(g, r);
      invariants(g, `fuzz ${i} turn ${k} before`);
      const rep = g.endTurn();
      invariants(g, `fuzz ${i} turn ${k}`);
      assert.ok(rep.reports.length <= 5);
      for (const x of rep.reports) checkItem(x, `fuzz ${i} report`);
      for (const st of rep.steps) assert.ok(['move', 'battle', 'retreat', 'siege', 'capture', 'built', 'road', 'recruited', 'desert'].includes(st.k));
      if (k % 7 === 0) {
        for (const a of g.advice()) checkItem(a, `fuzz ${i} advice`);
        const o = g.objective(); checkText(o.why, 'objective'); o.blockers.forEach(b => { checkText(b, 'blocker'); checkPolite(b, 'blocker'); });
        o.suggest.forEach(x => { checkText(x.label, 'suggest'); checkPolite(x.label, 'suggest'); });
        const dec = g.pendingDecision(); if (dec) { checkText(dec.text, 'decision'); checkText(dec.detail, 'decision detail'); assert.ok(dec.text.length <= 90, dec.text); dec.options.forEach(o => { checkPolite(o.label, 'option'); o.effects.forEach(e => assert.ok(!BAD.test(e))); }); }
        for (const c of CITIES) g.cityInfo(c.id).notes.forEach(n => checkText(n, 'city note'));
        for (const id in g.state.armies) g.armyInfo(id).notes.forEach(n => checkText(n, 'army note'));
        if (k % 14 === 0) assert.equal(loadGame(g.serialize()).serialize(), g.serialize());
      }
    }
    assert.ok(g.state.over, `fuzz ${i} never ended`);
    results[g.state.over.result] = (results[g.state.over.result] || 0) + 1;
    if (g.state.over.epilogue) g.state.over.epilogue.forEach(t => assert.ok(!BAD.test(t)));
  }
  console.log('     fuzz endings:', JSON.stringify(results));
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
