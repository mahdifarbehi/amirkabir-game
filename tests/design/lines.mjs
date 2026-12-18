// Strategic lines: is there one line that always wins fastest, can the economy or the army be ignored, what
// does the score reward? node tests/design/lines.mjs [seeds=5] [diffs=normal,easy,hard]
import { createGame, run, follow, eager, gov, men, totalMen, median, tally, KHORASAN } from './lib.mjs';

const SEEDS = +(process.argv[2] || 5);
const DIFFS = (process.argv[3] || 'normal,easy,hard').split(',');
const ROUTES = { north: ['shahrud', 'jajarm', 'bojnurd', 'quchan', 'mashhad'], main: ['shahrud', 'sabzevar', 'nishapur', 'mashhad'] };
const PICK = { arrears: 'loan', snow: 'march', samkhan: 'buy', jafarqoli: 'accept', offer: 'send', shrine: 'letters', herat: 'refuse', insiders: 'pay' };

function line(p) {
  const mem = { mainId: null, left: false };
  return g => {
    const s = g.state; let acts = 0;
    const act = a => { const r = g.do(a); if (r.ok) acts++; return r.ok; };
    if (p.pre && s.turn <= (p.preMonths || 0)) acts += p.pre(g);
    for (const r of p.reforms || []) if (!s.reforms[r] && s.gold >= 300 + (p.reserve || 0)) act({ t: 'reform', id: r });
    if (p.khans) for (const k of ['bojnurd', 'quchan', 'torbat']) if (s.khans[k].stance !== 'gov') act({ t: 'khan', khan: k });
    // recruits
    const guns = gov(s).reduce((t, a) => t + a.art, 0), cav = gov(s).reduce((t, a) => t + a.cav, 0);
    for (const city of ['tehran', 'shahrud']) for (let i = 0; i < 3; i++) {
      let u = null;
      if ((p.guns || 0) > guns && g.can({ t: 'recruit', city, u: 'art' }).ok) u = 'art';
      else if ((p.cav || 0) > cav && g.can({ t: 'recruit', city, u: 'cav' }).ok) u = 'cav';
      else if (totalMen(s) < p.target) u = 'inf';
      if (!u) break;
      if (!p.careless && g.economy().goldNet < 30) break;
      if (!act({ t: 'recruit', city, u })) break;
    }
    if (p.barracks && s.cities.tehran.b.barracks < p.barracks) act({ t: 'build', city: 'tehran', b: 'barracks' });
    // main army and gathering
    let m = mem.mainId && s.armies[mem.mainId];
    if (!m) { m = gov(s).sort((a, b) => men(b) - men(a))[0]; mem.mainId = m && m.id; }
    if (!m) return acts;
    for (const a of gov(s)) if (a.id !== m.id && !a.dest && !KHORASAN.includes(a.at)) { if (a.at === m.at) act({ t: 'merge', army: a.id, into: m.id }); else if (!s.battle) act({ t: 'move', army: a.id, to: m.at }); }
    const st = s.cities[m.at];
    if (st.siege) {
      const ci = g.cityInfo(m.at);
      if (ci.siege.terms.ok) { act({ t: 'siege', army: m.id, mode: 'terms' }); return acts; }
      if (p.assault) { const f = g.forecast(m.id, m.at), R = { hopeless: 0, poor: 1, even: 2, good: 3, crushing: 4 }; if (R[f.odds] >= R[p.assault]) act({ t: 'siege', army: m.id, mode: 'assault' }); }
      return acts;
    }
    if (m.dest) return acts;
    const next = ROUTES[p.route].find(id => s.cities[id].owner !== 'gov' && !(s.cities[id].owner === 'khan' && s.khans[s.cities[id].khan].stance === 'wavering')) || 'mashhad';
    if (p.depots) {
      const f = g.forecast(m.id, next);
      if (!f.supplied && st.owner === 'gov' && st.b.granary < 1) { if (st.build) return acts; if (act({ t: 'build', city: m.at, b: 'granary' })) return acts; }
    }
    if (totalMen(s) < (mem.left ? Math.min(p.target, 2500) : p.target) && s.turn < (p.waitUntil || 99)) return acts;
    mem.left = true;
    if (m.at !== next) act({ t: 'move', army: m.id, to: next });
    return acts;
  };
}
// builds everything it can afford (bazaars first, then farms, granaries, roads, reforms)
function buildAll(g) {
  const s = g.state; let n = 0;
  for (const b of ['bazaar', 'farm', 'granary']) for (const c of Object.keys(s.cities)) if (s.cities[c].owner === 'gov' && s.gold > 400 && g.do({ t: 'build', city: c, b }).ok) n++;
  for (const r of Object.keys(s.roads)) if (s.gold > 400 && g.do({ t: 'road', road: r }).ok) n++;
  for (const r of ['budget', 'vaccine', 'chapar', 'nezam', 'arsenal']) if (s.gold > 700 && g.do({ t: 'reform', id: r }).ok) n++;
  return n;
}
const STRATS = {
  follow: { policy: follow },
  eager: { policy: eager },
  'north-min (start army, khans, no builds)': { policy: line({ route: 'north', target: 2500, khans: true }), pick: d => PICK[d.id] },
  'north-4k (khans, depots)': { policy: line({ route: 'north', target: 4000, khans: true, depots: true, reforms: ['budget'] }), pick: d => PICK[d.id] },
  'north-6k+cav+guns': { policy: line({ route: 'north', target: 6000, khans: true, depots: true, reforms: ['budget'], barracks: 3, cav: 900, guns: 6 }), pick: d => PICK[d.id] },
  'main-min (start army, no builds)': { policy: line({ route: 'main', target: 2500, khans: true }), pick: d => PICK[d.id] },
  'main-4k depots terms': { policy: line({ route: 'main', target: 4000, khans: true, depots: true, reforms: ['budget'] }), pick: d => PICK[d.id] },
  'main-6k assault@good': { policy: line({ route: 'main', target: 6000, khans: true, depots: true, reforms: ['budget'], barracks: 3, guns: 6, assault: 'good' }), pick: d => PICK[d.id] },
  'no-khans main-6k terms': { policy: line({ route: 'main', target: 6000, khans: false, depots: true, reforms: ['budget'], barracks: 3, guns: 4 }), pick: d => PICK[d.id] },
  'builder 12mo then eager': { policy: g => (g.state.turn <= 12 ? buildAll(g) : eager(g) + buildAll(g)) },
  'builder 12mo then north-4k': { policy: (() => { const l = line({ route: 'north', target: 4000, khans: true, depots: true }); return g => (g.state.turn <= 12 ? buildAll(g) : l(g) + buildAll(g)); })(), pick: d => PICK[d.id] },
  'careless spammer (recruit all, no builds)': { policy: line({ route: 'main', target: 99999, khans: false, careless: true, waitUntil: 4, assault: 'poor' }) },
};
console.log('strategy | diff | wins | med months (range) | med score | ranks | med prosperity | med battles f/w | lowTrust | hunger/pay campaigns | Mashhad how');
for (const diff of DIFFS) for (const [name, st] of Object.entries(STRATS)) {
  const res = [];
  for (let seed = 1; seed <= SEEDS; seed++) res.push(run(createGame({ seed, difficulty: diff }), { policy: st.policy, pick: st.pick || null, battle: 'auto', maxMonths: 60 }));
  const w = res.filter(r => r.result === 'victory'), ms = w.map(r => r.months);
  console.log(`${name} | ${diff} | ${w.length}/${res.length} ${tally(res.filter(r => r.result !== 'victory').map(r => r.result))} | ${median(ms) ?? '-'} (${ms.length ? Math.min(...ms) + '-' + Math.max(...ms) : '-'}) | ${median(w.map(r => r.score)) ?? '-'} | ${tally(w.map(r => r.rank))} | ${median(res.map(r => r.prosp))} | ${median(res.map(r => r.battles))}/${median(res.map(r => r.bWon))} | ${median(res.map(r => r.lowTrust))} | ${res.filter(r => r.hungry).length}/${res.filter(r => r.missedPay).length} | ${tally(w.map(r => r.how))}${w[0] ? ' | parts ' + JSON.stringify(w[0].parts) : ''}`);
}
