// dev helper for shot.mjs: play months of the real game, marching the first government field army to `dest`,
// answering decisions with their first option. Stops when a battle is pending and returns what happened.
window.playMonths = async (n, dest) => {
  const app = window.app, sleep = ms => new Promise(r => setTimeout(r, ms)), out = [];
  for (let i = 0; i < n; i++) {
    const g = app.game, st = g.state;
    for (let k = 0; k < 4; k++) { const d = g.pendingDecision && g.pendingDecision(); if (!d) break; const r = app.act({ t: 'decide', id: d.id, option: (d.options && d.options[0] && d.options[0].id) || 0, choice: (d.options && d.options[0] && d.options[0].id) || 0 }); if (!r || !r.ok) { out.push('decide refused'); break; } }
    if (g.pendingBattle && g.pendingBattle()) { out.push('battle pending'); break; }
    const a = Object.values(st.armies).find(x => x.side === 'gov' && !x.garrison);
    if (a && dest && a.at !== dest && !a.dest) app.act({ t: 'move', army: a.id, to: dest });
    const t0 = performance.now(); const rep = app.endTurn();
    for (let k = 0; k < 400 && app.busy; k++) await sleep(50);
    out.push((rep && rep.steps ? rep.steps.map(s => s.k).join(',') : 'none') + ' ' + Math.round(performance.now() - t0) + 'ms');
    await sleep(60);
  }
  return out;
};
// fight the pending battle the way the ui does: one order, then the bus events the map listens to
window.fightRound = (order) => {
  const app = window.app, b = app.game.pendingBattle(); if (!b) return 'no battle';
  const r = app.act({ t: 'battle', order: order || b.recommend }); if (!r || !r.ok) return 'refused';
  const rd = r.round || (r.rounds && r.rounds[0]);
  app.emit('battle:round', { at: b.at, kind: b.kind, round: rd.round, ours: rd.ours, theirs: rd.theirs, lossOurs: rd.lossOurs, lossTheirs: rd.lossTheirs, done: !!r.done, result: r.result || null });
  return { kind: b.kind, ours: rd.ours, theirs: rd.theirs, lossOurs: rd.lossOurs, lossTheirs: rd.lossTheirs, done: r.done, result: r.result && { winner: r.result.winner, captured: r.result.captured } };
};
