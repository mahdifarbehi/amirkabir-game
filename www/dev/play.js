// dev helper for shot.mjs: play n months of the real game, moving the first government field army east
window.playMonths = async (n, dest) => {
  const app = window.app, sleep = ms => new Promise(r => setTimeout(r, ms)), out = [];
  for (let i = 0; i < n; i++) {
    const st = app.game.state, a = Object.values(st.armies).find(x => x.side === 'gov' && !x.garrison) || Object.values(st.armies).find(x => x.side === 'gov');
    if (a && dest && a.at !== dest) out.push(JSON.stringify(app.act({ t: 'move', army: a.id, to: dest })).slice(0, 60));
    const t0 = performance.now(); const rep = app.endTurn();
    for (let k = 0; k < 400 && app.busy; k++) await sleep(50);
    out.push((rep ? rep.steps.map(s => s.k).join(',') : 'none') + ' ' + Math.round(performance.now() - t0) + 'ms busy=' + app.busy);
    const d = app.game.pendingDecision && app.game.pendingDecision(); if (d) { try { app.act({ t: 'decide', id: d.id, option: d.options[0].id }); } catch (e) { out.push('decide failed'); } }
    await sleep(100);
  }
  return out;
};
