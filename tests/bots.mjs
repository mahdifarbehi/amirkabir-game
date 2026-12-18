// Scripted players. They play whole campaigns through the public sim API only, over many seeds and the three
// difficulties, and print a table. Run in the lab box: tools/box.sh run 'node tests/bots.mjs'
//   node tests/bots.mjs [seeds=20] [bot=all] [difficulty=all] [--verbose]
// Columns: bt f/w = battles fought/won (median); hun/pay = campaigns with hunger / with missed pay; prosp = median prosperity of wins.
import { createGame } from '../www/src/sim/index.js';

const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const VERBOSE = process.argv.includes('--verbose');
const TRACE = process.argv.includes('--battles');     // print every battle, round by round
const SEEDS = +(args[0] || 20);
const ONLY = args[1] && args[1] !== 'all' ? args[1] : null;
const DIFFS = args[2] && args[2] !== 'all' ? [args[2]] : ['easy', 'normal', 'hard'];

function rng(seed) { let t = seed >>> 0; return () => { t = (t + 0x6D2B79F5) >>> 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
const men = a => a.inf + a.cav;
const KHORASAN = ['jajarm', 'bojnurd', 'quchan', 'sabzevar', 'nishapur', 'mashhad', 'torshiz', 'torbat'];

// ---------- shared helpers (public API only) ----------
function ctl(g, mem) {
  const s = g.state;
  const act = a => { const r = g.do(a); if (r.ok) mem.acts++; return r.ok; };
  const gov = () => Object.values(s.armies).filter(a => a.side === 'gov');
  const field = () => gov().filter(a => !mem.garrisons.has(a.id));
  const main = () => {        // the field army: sticky, so recruits join it and not the other way round
    if (mem.mainId && s.armies[mem.mainId] && !mem.garrisons.has(mem.mainId)) return s.armies[mem.mainId];
    const m = field().sort((a, b) => men(b) - men(a) || (a.id < b.id ? -1 : 1))[0] || null;
    mem.mainId = m ? m.id : null;
    return m;
  };
  return { s, act, gov, field, main };
}

function decideAll(g, mem, pick) {
  const d = g.pendingDecision();
  if (!d || d.final) { if (d && d.final) g.do({ t: 'decide', id: d.id, option: d.options[0].id }); return; }
  const want = pick(d);
  const opt = d.options.find(o => o.id === want && o.ok) || d.options.find(o => o.ok);
  if (opt && g.do({ t: 'decide', id: d.id, option: opt.id }).ok) mem.acts++;
}

function buildList(g, c, list, reserve) {
  for (const [city, b, max] of list) {
    if (c.s.gold - reserve < 0) return;
    const st = c.s.cities[city];
    if (!st || st.owner !== 'gov' || st.build || (max !== undefined && st.b[b] >= max)) continue;
    const r = g.can({ t: 'build', city, b });
    if (r.ok && c.s.gold - r.cost.gold >= reserve) c.act({ t: 'build', city, b });
  }
}

function recruit(g, c, { target, minNet = 20, guns = 0, cav = 0, cities = ['tehran', 'shahrud'] }) {
  const total = c.gov().reduce((t, a) => t + men(a), 0);
  for (const city of cities) {
    for (let i = 0; i < 3; i++) {
      const e = g.economy();
      const haveGuns = c.gov().reduce((t, a) => t + a.art, 0);
      let u = 'inf';
      if (haveGuns < guns && g.can({ t: 'recruit', city, u: 'art' }).ok) u = 'art';
      else if (cav && c.gov().reduce((t, a) => t + a.cav, 0) < cav && g.can({ t: 'recruit', city, u: 'cav' }).ok) u = 'cav';
      else if (total >= target) return;
      const up = { inf: 30, cav: 30, art: 16 }[u];
      if (e.goldNet - up < minNet) return;
      if (!c.act({ t: 'recruit', city, u })) break;
    }
  }
}

// keep the field army together; send new men to it
function gather(g, c) {
  const m = c.main();
  if (!m) return;
  for (const a of c.field()) {
    if (a.id === m.id) continue;
    if (a.at === m.at) { c.act({ t: 'merge', army: a.id, into: m.id }); continue; }
    if (!a.dest || a.dest !== m.at) c.act({ t: 'move', army: a.id, to: m.at });
  }
}

// leave a garrison in a captured town of Khorasan
function garrison(g, c, mem, city, n = 500) {
  if (!KHORASAN.includes(city) || c.s.cities[city].owner !== 'gov' || mem.held.has(city)) return;
  const m = c.main();
  if (!m || m.at !== city || m.inf < n + 1000) return;
  const r = g.do({ t: 'split', army: m.id, inf: n, cav: 0, art: 0 });
  if (r.ok) { mem.acts++; mem.garrisons.add(r.army); mem.held.add(city); }
}

// the field campaign along a route; returns nothing, acts through the API
function campaign(g, c, mem, { route, readyMen, assaultAt = null, depots = [], garrisonMen = 500, waitSupply = true }) {
  // readyMen: men needed to leave home; once on campaign, 3000 is enough to go on
  const m = c.main();
  if (!m) return;
  const st = c.s.cities[m.at];
  if (st.siege) {
    const ci = g.cityInfo(m.at);
    if (ci.siege.terms.ok) { c.act({ t: 'siege', army: m.id, mode: 'terms' }); return; }
    if (assaultAt) {
      const f = g.forecast(m.id, m.at);
      const rank = { hopeless: 0, poor: 1, even: 2, good: 3, crushing: 4 };
      if (rank[f.odds] >= rank[assaultAt]) { c.act({ t: 'siege', army: m.id, mode: 'assault' }); return; }
    }
    return;
  }
  if (m.dest) return;
  garrison(g, c, mem, m.at, garrisonMen);
  const next = route.find(id => c.s.cities[id].owner !== 'gov' && !(c.s.cities[id].owner === 'khan' && c.s.khans[c.s.cities[id].khan].stance === 'wavering'))
    || route[route.length - 1];
  // stage: build a depot where the army stands if the next step would be out of supply
  const f = g.forecast(m.id, next);
  if (!f.supplied && waitSupply) {
    for (const d of depots) {
      const ds = c.s.cities[d];
      if (ds.owner === 'gov' && ds.b.granary < 1 && !ds.build) c.act({ t: 'build', city: d, b: 'granary' });
    }
    const here = c.s.cities[m.at];
    if (here.owner === 'gov' && here.b.granary < 1 && !here.build) c.act({ t: 'build', city: m.at, b: 'granary' });
    if (depots.some(d => c.s.cities[d].owner === 'gov' && c.s.cities[d].build) || (here.build && here.build.b === 'granary')) return;
  }
  if (men(m) < (mem.left ? Math.min(readyMen, 3000) : readyMen)) return;
  mem.left = true;
  if (m.at !== next) c.act({ t: 'move', army: m.id, to: next });
}

function khans(g, c, list) { for (const k of list) if (c.s.khans[k].stance !== 'gov') c.act({ t: 'khan', khan: k }); }

// ---------- the five players ----------
const BOTS = {
  a: { fa: 'economy first, then siege by support', play(g, mem) {
    const c = ctl(g, mem);
    decideAll(g, mem, d => ({ arrears: 'loan', snow: 'camp', samkhan: 'buy', jafarqoli: 'accept', offer: 'send', shrine: 'letters', herat: 'accept', insiders: 'pay' }[d.id]));
    if (!c.s.reforms.budget) c.act({ t: 'reform', id: 'budget' });
    buildList(g, c, [['tehran', 'bazaar'], ['shahrud', 'bazaar'], ['tehran', 'barracks', 2], ['shahrud', 'granary', 1], ['astarabad', 'bazaar'], ['damghan', 'granary', 1],
      ['semnan', 'bazaar'], ['damghan', 'bazaar'], ['tehran', 'barracks', 3], ['shahrud', 'farm'], ['sabzevar', 'granary', 1], ['nishapur', 'granary', 1]], 220);
    recruit(g, c, { target: 6500, guns: 6, minNet: 25 });
    for (const r of ['nezam', 'vaccine', 'chapar']) if (c.s.gold > 900) c.act({ t: 'reform', id: r });
    gather(g, c);
    khans(g, c, ['quchan', 'torbat', 'bojnurd']);
    campaign(g, c, mem, { route: ['shahrud', 'sabzevar', 'nishapur', 'mashhad'], readyMen: 5000, depots: ['shahrud', 'sabzevar', 'nishapur'] });
  } },
  b: { fa: 'early rush and assault', play(g, mem) {
    const c = ctl(g, mem);
    decideAll(g, mem, d => ({ arrears: 'cut', snow: 'march', samkhan: 'buy', jafarqoli: 'refuse', offer: 'skip', shrine: 'quiet', herat: 'accept', insiders: 'pay' }[d.id]));
    buildList(g, c, [['shahrud', 'granary', 1], ['tehran', 'barracks', 2], ['sabzevar', 'granary', 1]], 220);
    recruit(g, c, { target: 9000, guns: 4, minNet: -40 });
    gather(g, c);
    campaign(g, c, mem, { route: ['sabzevar', 'nishapur', 'mashhad'], readyMen: 1500, assaultAt: 'even', waitSupply: false, garrisonMen: 300 });
  } },
  c: { fa: 'northern road and khans by gifts', play(g, mem) {
    const c = ctl(g, mem);
    decideAll(g, mem, d => ({ arrears: 'loan', snow: 'camp', samkhan: 'buy', jafarqoli: 'accept', offer: 'send', shrine: 'letters', herat: 'accept', insiders: 'pay' }[d.id]));
    if (!c.s.reforms.budget) c.act({ t: 'reform', id: 'budget' });
    khans(g, c, ['bojnurd', 'quchan', 'torbat']);
    buildList(g, c, [['tehran', 'bazaar'], ['shahrud', 'granary', 1], ['tehran', 'barracks', 2], ['shahrud', 'bazaar'], ['astarabad', 'bazaar'], ['bojnurd', 'granary', 2],
      ['quchan', 'granary', 2], ['jajarm', 'granary', 1], ['tehran', 'barracks', 3], ['semnan', 'bazaar']], 400);
    recruit(g, c, { target: 6000, guns: 4, cav: 600, minNet: 25 });
    gather(g, c);
    campaign(g, c, mem, { route: ['shahrud', 'jajarm', 'bojnurd', 'quchan', 'mashhad'], readyMen: 4000, depots: ['shahrud', 'jajarm', 'bojnurd', 'quchan'] });
  } },
  d: { fa: 'careless: follows the advisor loosely', play(g, mem) {
    const c = ctl(g, mem), r = mem.rng;
    decideAll(g, mem, d => d.options[Math.floor(r() * d.options.length)].id);
    const o = g.objective();
    for (const sgt of o.suggest.slice(0, 2)) if (r() < 0.7) c.act(sgt.action);
    for (const adv of g.advice()) if (adv.action && (adv.tone === 'bad' || adv.tone === 'warn' || adv.tone === 'good') && r() < 0.6) c.act(adv.action);
    if (r() < 0.25) {     // something on a whim
      const cities = Object.keys(c.s.cities).filter(id => c.s.cities[id].owner === 'gov');
      const city = cities[Math.floor(r() * cities.length)], b = ['bazaar', 'farm', 'granary', 'barracks'][Math.floor(r() * 4)];
      c.act({ t: 'build', city, b });
    }
    if (r() < 0.5) gather(g, c);
    const m = c.main();
    if (m && c.s.cities[m.at].siege && r() < 0.15 && g.forecast(m.id, m.at).odds === 'good') c.act({ t: 'siege', army: m.id, mode: 'assault' });
  } },
  e: { fa: 'does nothing', play() {} },
  f: { fa: 'only objective().suggest[0], battles on auto', battle: 'auto', play(g, mem) { follow(g, mem); } },
  g: { fa: 'only objective().suggest[0], counters the scout in battle', battle: 'counter', play(g, mem) { follow(g, mem); } },
};
const BATTLE_MODE = { a: 'counter', b: 'auto', c: 'counter', d: 'auto', e: 'auto' };
function follow(g, mem) {
  for (let k = 0; k < 4; k++) {
    const x = g.objective().suggest[0];
    if (!x || !g.do(x.action).ok) break;
    mem.acts++;
  }
}
// a reader of the scout: the order whose outlook (from the scout's sighting) is best, the sardar's pick on a tie
const RANK = { good: 2, even: 1, poor: 0 };
function fight(g, mode) {
  for (let n = 0; g.pendingBattle() && n < 30; n++) {
    const b = g.pendingBattle();
    let order = 'auto';
    if (mode === 'counter') {
      const rec = b.orders.find(o => o.id === b.recommend);
      const best = b.orders.filter(o => o.ok && !['withdraw', 'auto'].includes(o.id)).sort((x, y) => RANK[y.outlook] - RANK[x.outlook])[0];
      order = RANK[best.outlook] > RANK[rec.outlook] ? best.id : b.recommend;
    }
    if (TRACE && b.round === 1) console.log(`T${g.state.turn} ${b.kind} at ${b.at}: ${b.ours.inf}/${b.ours.cav}/${b.ours.art} m${b.ours.morale} vs ${b.theirs.name} ${b.theirs.inf}/${b.theirs.cav}/${b.theirs.art} m${b.theirs.morale} walls ${b.walls} scout ${b.scout.expect}${b.scout.sure ? '!' : '?'} rec ${b.recommend} | ${b.orders.map(o => o.id + ':' + o.outlook).join(' ')}`);
    const r = g.do({ t: 'battle', order });
    if (TRACE) { for (const x of r.rounds || []) console.log(`   r${x.round} ${x.ours} vs ${x.theirs}: -${x.lossOurs} / -${x.lossTheirs}, morale ${x.moraleOurs}/${x.moraleTheirs}`); if (r.done) console.log(`   => ${r.result.winner}: ${r.result.text} (trust ${g.state.trust})`); }
  }
}

// ---------- runner ----------
function play(bot, seed, difficulty) {
  const g = createGame({ seed, difficulty });
  const mem = { acts: 0, garrisons: new Set(), held: new Set(), rng: rng(seed * 7919 + 13) };
  let idle = 0, maxIdle = 0, idleMonths = 0;
  for (let i = 0; i < 60 && !g.state.over; i++) {
    const before = mem.acts;
    fight(g, BOTS[bot].battle || BATTLE_MODE[bot]);
    BOTS[bot].play(g, mem);
    fight(g, BOTS[bot].battle || BATTLE_MODE[bot]);
    if (mem.acts === before) { idle++; idleMonths++; maxIdle = Math.max(maxIdle, idle); } else idle = 0;
    if (g.state.turn === 18) mem.gold18 = g.state.gold;
    const rep = g.endTurn();
    if (VERBOSE) {
      console.log(`--- ${bot} ${difficulty} seed ${seed} turn ${rep.turn}: gold ${g.state.gold} grain ${g.state.grain} trust ${g.state.trust} men ${Object.values(g.state.armies).filter(a => a.side === 'gov').reduce((t, a) => t + men(a), 0)}`);
      for (const r of rep.reports) console.log(`   [${r.who}/${r.tone}] ${r.title}: ${r.text}`);
      if (rep.decision) console.log(`   DECISION ${rep.decision.title}`);
      for (const a of Object.values(g.state.armies)) if (a.side !== 'khan') console.log(`   ${a.side} ${a.id} ${a.at}${a.dest ? '->' + a.dest : ''} ${a.inf}/${a.cav}/${a.art}${a.side === 'gov' && !a.supplied ? ' UNSUP' : ''}${mem.mainId === a.id ? ' MAIN' : ''}${mem.garrisons.has(a.id) ? ' GAR' : ''}`);
    }
  }
  const s = g.state;
  if (s.over && s.over.result === 'victory' && g.pendingDecision()) g.do({ t: 'decide', id: 'salar_fate', option: 'execute' });
  return { result: s.over ? s.over.result : 'none', months: s.over ? s.over.months : s.turn, lowestTrust: s.stats.lowestTrust, how: s.stats.mashhadHow,
    won: s.stats.won, lost: s.stats.lost, battles: s.stats.battles || 0, battlesWon: s.stats.battlesWon || 0, hungry: s.stats.hungry || 0, missedPay: s.stats.missedPay || 0,
    prosperity: g.prosperity().score, deserted: s.stats.deserted, bloodless: s.stats.bloodless, rank: s.over && s.over.rankFa, maxIdle, idleMonths, acts: mem.acts, gold18: mem.gold18 ?? s.gold };
}

const median = xs => { if (!xs.length) return null; const v = [...xs].sort((a, b) => a - b); return v[Math.floor((v.length - 1) / 2)]; };
const pad = (x, n) => String(x).padEnd(n);
const rows = [];
console.log(`${pad('bot', 4)}${pad('diff', 8)}${pad('win%', 6)}${pad('med.mo', 7)}${pad('range', 8)}${pad('lowTr', 6)}${pad('lost/won', 9)}${pad('bt f/w', 8)}${pad('hun/pay', 8)}${pad('prosp', 6)}${pad('maxIdle', 8)}${pad('acts/mo', 8)}${pad('gold@18', 8)}how Mashhad fell / losses`);
for (const bot of Object.keys(BOTS)) {
  if (ONLY && ONLY !== bot) continue;
  for (const diff of DIFFS) {
    const res = [];
    for (let seed = 1; seed <= SEEDS; seed++) res.push(play(bot, seed, diff));
    const wins = res.filter(r => r.result === 'victory');
    const how = {}; for (const r of wins) how[r.how] = (how[r.how] || 0) + 1;
    const losses = {}; for (const r of res.filter(r => r.result !== 'victory')) losses[r.result] = (losses[r.result] || 0) + 1;
    const ms = wins.map(r => r.months);
    const row = { bot, diff, win: Math.round(100 * wins.length / res.length), med: median(ms), lo: ms.length ? Math.min(...ms) : '-', hi: ms.length ? Math.max(...ms) : '-',
      lowTrust: median(res.map(r => r.lowestTrust)), lost: median(res.map(r => r.lost)), wonB: median(res.map(r => r.won)), maxIdle: median(res.map(r => r.maxIdle)),
      acts: (res.reduce((t, r) => t + r.acts / Math.max(1, r.months), 0) / res.length).toFixed(1), gold18: median(res.map(r => r.gold18)),
      bt: `${median(res.map(r => r.battles))}/${median(res.map(r => r.battlesWon))}`, hp: `${res.filter(r => r.hungry).length}/${res.filter(r => r.missedPay).length}`,
      prosp: median(wins.map(r => r.prosperity)) ?? '-', minBattles: Math.min(...wins.map(r => r.battles)),
      how: Object.entries(how).map(([k, v]) => `${k} ${v}`).join(', '), losses: Object.entries(losses).map(([k, v]) => `${k} ${v}`).join(', ') };
    rows.push(row);
    console.log(`${pad(bot, 4)}${pad(diff, 8)}${pad(row.win, 6)}${pad(row.med ?? '-', 7)}${pad(`${row.lo}-${row.hi}`, 8)}${pad(row.lowTrust, 6)}${pad(`${row.lost}/${row.wonB}`, 9)}${pad(row.bt, 8)}${pad(row.hp, 8)}${pad(row.prosp, 6)}${pad(row.maxIdle, 8)}${pad(row.acts, 8)}${pad(row.gold18, 8)}${row.how}${row.losses ? ' | lost: ' + row.losses : ''}`);
  }
}
export { rows };
