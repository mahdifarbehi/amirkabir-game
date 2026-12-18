// A text walk-through of a campaign for the lead to read: follows the advisor's first suggestion each month.
import { createGame } from '../www/src/sim/index.js';
const months = +process.argv[2] || 8, diff = process.argv[3] || 'normal';
const g = createGame({ seed: 7, difficulty: diff });
const show = (t, o) => console.log(t, typeof o === 'string' ? o : JSON.stringify(o));
for (let i = 0; i < months && !g.state.over; i++) {
  const e = g.economy(), o = g.objective();
  console.log(`\n=== ماه ${g.state.turn + 1} ${JSON.stringify(g.state.date)} | gold ${g.state.gold} (${e.goldNet}) grain ${g.state.grain} (${e.grainNet}) cap ${e.grainCap} men ${e.soldiers} trust ${g.state.trust}`);
  console.log('OBJ:', o.title, '|', o.why, '| blockers:', (o.blockers || []).join(' / '), '| suggest:', (o.suggest || []).map(s => s.label).join(' ; '));
  for (const a of g.advice()) console.log(`  ADV[${a.who}/${a.tone}] ${a.title || ''}: ${a.text}`);
  let n = 0;
  for (let k = 0; k < 4; k++) { const o2 = g.objective(); const s = (o2.suggest || []).find(s => s.action && g.can(s.action).ok); if (!s) break; g.do(s.action); n++; console.log('  DO:', s.label); }
  const d = g.pendingDecision(); if (d) { console.log('  DECISION:', d.title, '|', d.text, '|', d.options.map(x => x.label + ' => ' + (x.effects || []).join('، ')).join(' || ')); g.do({ t: 'decide', id: d.id, option: d.options[0].id }); }
  while (g.pendingBattle()) { const b = g.pendingBattle(); const x = g.do({ t: 'battle', order: 'auto' }); console.log('  BATTLE:', b.title, '|', b.intro, '|', b.scout.text, '=>', (x.rounds || []).map(r => r.ours + '/' + r.theirs).join(' '), '|', x.result && x.result.text); }
  const r = g.endTurn();
  for (const x of r.reports) console.log(`  REP[${x.who}/${x.tone}] ${x.title}: ${x.text}`);
  console.log('  steps:', r.steps.map(s => s.k).join(','));
}
if (g.state.over) show('OVER', g.state.over);
