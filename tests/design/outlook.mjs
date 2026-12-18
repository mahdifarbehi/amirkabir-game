// What the battle screen shows (outlook per order, scout, recommend) for the battles of an advisor-led campaign.
import { createGame, follow } from './lib.mjs';
for (const [seed, diff] of [[1, 'normal'], [1, 'easy'], [1, 'hard']]) {
  const g = createGame({ seed, difficulty: diff });
  for (let i = 0; i < 40 && !g.state.over; i++) {
    while (g.pendingBattle()) {
      const b = g.pendingBattle();
      console.log(`${diff} T${g.state.turn} ${b.kind}@${b.at} ours ${b.ours.men}+${b.ours.art}g m${b.ours.morale} vs ${b.theirs.men} m${b.theirs.morale} | scout "${b.scout.text}" sure=${b.scout.sure} | rec ${b.recommend} | ${b.orders.map(o => `${o.id}:${o.ok ? o.outlook : 'n/a'}`).join(' ')}`);
      const r = g.do({ t: 'battle', order: 'auto' });
      console.log(`   auto -> ${r.rounds.map(x => x.ours + '/' + x.theirs + ' -' + x.lossOurs + '/-' + x.lossTheirs).join(', ')} => ${r.result && r.result.winner}`);
    }
    follow(g); while (g.pendingBattle()) g.do({ t: 'battle', order: 'auto' }); g.endTurn();
  }
}
