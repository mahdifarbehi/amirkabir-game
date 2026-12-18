for (let i = 0; i < 40 && !app.game.pendingBattle() && !app.game.state.over; i++) {
  for (let k = 0; k < 4; k++) { const s = (app.game.objective().suggest || []).find(s => s.action && app.game.can(s.action).ok); if (!s) break; app.act(s.action); }
  const d = app.game.pendingDecision(); if (d) app.act({ t: 'decide', id: d.id, option: d.options[0].id });
  app.endTurn(); await sleep(500);
}
await sleep(2500);
return { turn: app.game.state.turn, battle: !!app.game.pendingBattle() };
