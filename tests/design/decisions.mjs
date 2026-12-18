// For every state-triggered decision met on a campaign, branch: take each option, play on with the same policy
// (later decisions take the default), compare the endings. node tests/design/decisions.mjs [seeds=4] [diff=normal]
import { createGame, clone, run, follow, eager, fight, median, tally } from './lib.mjs';

const SEEDS = +(process.argv[2] || 4), DIFF = process.argv[3] || 'normal';
const POLS = { follow, eager };
const out = {};
for (const [pname, policy] of Object.entries(POLS)) for (let seed = 1; seed <= SEEDS; seed++) {
  const g = createGame({ seed, difficulty: DIFF });
  for (let i = 0; i < 50 && !g.state.over; i++) {
    fight(g, 'auto');
    const d = g.pendingDecision();
    if (d && !d.final) {
      for (const o of d.options) {
        const h = clone(g);
        const r = h.do({ t: 'decide', id: d.id, option: o.id });
        const t0 = h.state.trust, gold0 = h.state.gold;
        const res = r.ok ? run(h, { policy, battle: 'auto' }) : { result: 'refused:' + (r.reason || '') };
        (out[`${d.id}`] ||= []).push({ pname, seed, turn: g.state.turn, option: o.id, label: o.label, ok: o.ok, ...res, t0, gold0 });
      }
    }
    policy(g); fight(g, 'auto'); g.endTurn();
  }
}
for (const [id, rows] of Object.entries(out)) {
  console.log(`\n== ${id} (met ${new Set(rows.map(r => r.pname + r.seed)).size} times; turns ${tally(rows.map(r => 'T' + r.turn))})`);
  for (const opt of [...new Set(rows.map(r => r.option))]) {
    const xs = rows.filter(r => r.option === opt), w = xs.filter(r => r.result === 'victory');
    console.log(`  ${opt.padEnd(8)} wins ${w.length}/${xs.length} ${tally(xs.filter(r => r.result !== 'victory').map(r => r.result))} | months ${median(w.map(r => r.months))} | score ${median(w.map(r => r.score))} | final trust ${median(xs.map(r => r.trust))} | prosperity ${median(xs.map(r => r.prosp))} | Mashhad ${tally(w.map(r => r.how))} | by policy: ${['follow', 'eager'].map(p => p + ' ' + xs.filter(r => r.pname === p).map(r => `${r.months}m/${r.score}`).join(',')).join(' ; ')}`);
  }
}
