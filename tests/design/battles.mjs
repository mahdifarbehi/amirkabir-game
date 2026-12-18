// Is reading the scout rewarded? For every battle met in real campaigns, branch the state and play it with
// each battle policy (auto, scout-reader, one fixed order, and an oracle that tries every order sequence).
// node tests/design/battles.mjs [seeds=8]
import { createGame, clone, fight, follow, eager, totalMen, gov, men, mean, tally } from './lib.mjs';

const SEEDS = +(process.argv[2] || 8);
const POL = ['auto', 'counter', 'push', 'hold', 'guns', 'flank'];

function lossesOf(g, f) {
  const m0 = totalMen(g.state), w0 = Object.values(g.state.armies).filter(a => a.side !== 'gov').reduce((t, a) => t + men(a), 0);
  const res = f();
  const m1 = totalMen(g.state), w1 = Object.values(g.state.armies).filter(a => a.side !== 'gov').reduce((t, a) => t + men(a), 0);
  return { winner: res ? res.winner : '?', ours: m0 - m1, theirs: w0 - w1, captured: res && res.captured, trust: g.state.trust };
}
function playOne(g0, mode) {
  const g = clone(g0), id = g.pendingBattle().id;
  let result = null;
  const r = lossesOf(g, () => {
    for (let n = 0; g.state.battle && g.state.battle.id === id && n < 10; n++) {
      const order = mode === 'auto' ? 'auto' : (() => {
        const b = g.pendingBattle();
        if (mode === 'counter') {
          const RANK = { good: 2, even: 1, poor: 0 }, rec = b.orders.find(o => o.id === b.recommend);
          const best = b.orders.filter(o => o.ok && !['withdraw', 'auto'].includes(o.id)).sort((x, y) => RANK[y.outlook] - RANK[x.outlook])[0];
          return best && RANK[best.outlook] > RANK[rec.outlook] ? best.id : b.recommend;
        }
        const o = b.orders.find(x => x.id === mode); return o && o.ok ? mode : 'auto';
      })();
      const x = g.do({ t: 'battle', order });
      if (x.done) { result = x.result; break; }
    }
    return result;
  });
  return r;
}
const val = r => (r.winner === 'gov' ? 10000 : r.winner === 'draw' ? 5000 : 0) - r.ours + r.theirs * 0.5;
function oracle(g0) {
  let best = null, n = 0;
  const id = g0.pendingBattle().id;
  const rec = (g, seq) => {
    const b = g.pendingBattle();
    for (const o of b.orders) {
      if (!o.ok || o.id === 'auto') continue;
      const h = clone(g);
      const m0 = totalMen(g0.state), w0 = Object.values(g0.state.armies).filter(a => a.side !== 'gov').reduce((t, a) => t + men(a), 0);
      const x = h.do({ t: 'battle', order: o.id });
      if (x.done || !h.state.battle || h.state.battle.id !== id) {
        n++;
        const r = { winner: x.result ? x.result.winner : '?', ours: m0 - totalMen(h.state), theirs: w0 - Object.values(h.state.armies).filter(a => a.side !== 'gov').reduce((t, a) => t + men(a), 0), seq: [...seq, o.id].join('>') };
        if (!best || val(r) > val(best)) best = r;
      } else rec(h, [...seq, o.id]);
    }
  };
  rec(clone(g0), []);
  return best;
}

// a rush player: the starting army marches at once on Sabzevar, more infantry follows, assaults at even odds
function rush(g) {
  const s = g.state; let acts = 0;
  const main = gov(s).sort((a, b) => men(b) - men(a))[0];
  if (!main) return 0;
  for (const c of ['tehran']) if (g.do({ t: 'recruit', city: c, u: 'inf' }).ok) acts++;
  for (const a of gov(s)) if (a.id !== main.id && !a.dest) { if (a.at === main.at) { if (g.do({ t: 'merge', army: a.id, into: main.id }).ok) acts++; } else if (g.do({ t: 'move', army: a.id, to: main.at }).ok) acts++; }
  const st = s.cities[main.at];
  if (st.siege) {
    const ci = g.cityInfo(main.at);
    if (ci.siege.terms.ok && g.do({ t: 'siege', army: main.id, mode: 'terms' }).ok) return acts + 1;
    const f = g.forecast(main.id, main.at);
    if (['even', 'good', 'crushing'].includes(f.odds) && g.do({ t: 'siege', army: main.id, mode: 'assault' }).ok) acts++;
    return acts;
  }
  if (!main.dest) { const next = ['sabzevar', 'nishapur', 'mashhad'].find(id => s.cities[id].owner !== 'gov'); if (next && g.do({ t: 'move', army: main.id, to: next }).ok) acts++; }
  return acts;
}

const rows = [];
// follow + horse: the advisor's line, plus a batch of cavalry whenever the barracks allows (so the scout is sure and flank is open)
function horse(g) { let n = follow(g); for (const c of ['tehran', 'shahrud']) if (g.state.cities[c].b.barracks >= 2 && gov(g.state).reduce((t, a) => t + a.cav, 0) < 1200 && g.do({ t: 'recruit', city: c, u: 'cav' }).ok) n++; if (g.state.cities.tehran.b.barracks < 2) g.do({ t: 'build', city: 'tehran', b: 'barracks' }); return n; }
const ALL = { follow, eager, rush, horse };
const GENS = (process.argv[3] || 'follow:normal,follow:hard,follow:easy,eager:normal,horse:normal,horse:hard,rush:normal').split(',').map(x => { const [n, d] = x.split(':'); return [n, d, ALL[n]]; });
for (const [name, diff, policy] of GENS) {
  for (let seed = 1; seed <= SEEDS; seed++) {
    const g = createGame({ seed, difficulty: diff });
    for (let i = 0; i < 48 && !g.state.over; i++) {
      for (let k = 0; g.pendingBattle() && k < 6; k++) {
        const b = g.pendingBattle();
        const row = { gen: name, diff, seed, turn: g.state.turn, kind: b.kind, at: b.at, ours: `${b.ours.inf}/${b.ours.cav}/${b.ours.art}`, theirs: `${b.theirs.inf}/${b.theirs.cav}/${b.theirs.art}`,
          mo: b.ours.morale, mt: b.theirs.morale, walls: b.walls, sure: b.scout.sure, rec: b.recommend, ratio: +(b.ours.men / Math.max(1, b.theirs.men)).toFixed(2) };
        for (const p of POL) row[p] = playOne(g, p);
        row.oracle = oracle(g);
        rows.push(row);
        g.do({ t: 'battle', order: 'auto' });
      }
      policy(g);
      fight(g, 'auto');
      g.endTurn();
    }
  }
}
const W = r => (r.winner === 'gov' ? 'W' : r.winner === 'draw' ? 'D' : 'L');
if (process.argv.includes('--rows')) console.log('gen diff seed T kind at ours(i/c/g) theirs morale walls scout rec | auto counter push hold guns flank | oracle');
if (process.argv.includes('--rows')) for (const r of rows) console.log(`${r.gen} ${r.diff} ${r.seed} T${r.turn} ${r.kind} ${r.at} ${r.ours} vs ${r.theirs} m${r.mo}/${r.mt} w${r.walls} ${r.sure ? 'sure' : 'guess'} ${r.rec} | ${POL.map(p => `${W(r[p])}${r[p].ours}`).join(' ')} | ${W(r.oracle)}${r.oracle.ours} ${r.oracle.seq}`);
const ALLROWS = rows.slice();
for (const key of [...new Set(ALLROWS.map(r => r.gen + ':' + r.diff)), 'ALL']) {
rows.length = 0; rows.push(...ALLROWS.filter(r => key === 'ALL' || r.gen + ':' + r.diff === key));
console.log(`\n== ${key}: ${rows.length} battles. kinds: ${tally(rows.map(r => r.kind))}`);
for (const p of [...POL, 'oracle']) {
  const xs = rows.map(r => r[p]);
  console.log(`${p.padEnd(8)} win ${xs.filter(x => x.winner === 'gov').length} draw ${xs.filter(x => x.winner === 'draw').length} loss ${xs.filter(x => !['gov', 'draw'].includes(x.winner)).length}  mean our loss ${mean(xs.map(x => x.ours))}  mean their loss ${mean(xs.map(x => x.theirs))}`);
}
const sameW = rows.filter(r => W(r.auto) === W(r.oracle)).length;
const diffAny = rows.filter(r => new Set(POL.map(p => W(r[p]))).size > 1).length;
const counterBetter = rows.filter(r => val(r.counter) > val(r.auto) + 50).length, counterWorse = rows.filter(r => val(r.counter) < val(r.auto) - 50).length;
console.log(`auto reaches the oracle's outcome in ${sameW}/${rows.length}; outcome depends on the order chosen in ${diffAny}/${rows.length}; scout-reader better than auto in ${counterBetter}, worse in ${counterWorse}`);
console.log(`mean extra men lost by auto vs oracle: ${mean(rows.map(r => r.auto.ours - r.oracle.ours))}; by counter vs oracle: ${mean(rows.map(r => r.counter.ours - r.oracle.ours))}`);
console.log(`battles with scout sure: ${rows.filter(r => r.sure).length}/${rows.length}; recommend: ${tally(rows.map(r => r.rec))}`);
console.log(`ratio ours/theirs men: ${tally(rows.map(r => r.ratio >= 2 ? '>=2' : r.ratio >= 1.2 ? '1.2-2' : r.ratio >= 0.8 ? '0.8-1.2' : '<0.8'))}`);
}
