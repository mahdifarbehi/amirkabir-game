import { createGame } from '../www/src/sim/index.js';
for (const seed of [200, 201, 202, 203]) {
  const g = createGame({ seed });
  const m = Object.values(g.state.armies).find(a => a.side === 'gov');
  g.state.cities.shahrud.b.granary = 1;
  Object.assign(m, { at: 'sabzevar', inf: 4000, cav: 600, art: 6, dest: null, path: [] });
  g.state.cities.sabzevar.siege = { army: m.id, months: 1, mode: 'assault' };
  g.endTurn();
  while (g.pendingBattle()) {
    const b = g.pendingBattle();
    console.log(`R${b.round} scout ${b.scout.expect}${b.scout.sure ? '!' : '?'} rec ${b.recommend} | ${b.orders.map(o => o.id + ':' + o.outlook + (o.ok ? '' : 'X')).join(' ')} morale ${b.ours.morale}/${b.theirs.morale} walls ${b.walls} theirs ${b.theirs.inf}/${b.theirs.cav}`);
    const r = g.do({ t: 'battle', order: b.recommend });
    console.log('   ', JSON.stringify(r.round), r.done ? r.result.winner : '');
  }
}
