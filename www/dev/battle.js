// dev helper for shot.mjs: stage a made-up battle on the map (the view needs only the bus events)
window.fakeBattle = (at, kind, side) => {
  const b = { id: 'x1', at, kind, round: 1, maxRounds: 3, ours: { army: 'g1', inf: 2400, cav: 900, art: 4, men: 3300, morale: 70 }, theirs: { name: 'x', side: side || 'rebel', inf: 1800, cav: 1200, art: 2, men: 3000, morale: 60 }, walls: 2 };
  window.app.emit('battle', b); return b;
};
window.fakeRound = (at, kind, ours, theirs, done, result) => window.app.emit('battle:round', { at, kind, round: 1, ours, theirs, lossOurs: 300, lossTheirs: 700, done: !!done, result: result || null });
