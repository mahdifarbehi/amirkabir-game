// Trace of the cheapest line found: the starting army only, no building, khans bought, northern road, terms.
// node tests/design/northmin.mjs [seed=1] [diff=normal]
import { createGame, gov, men, totalMen } from './lib.mjs';
const g = createGame({ seed: +(process.argv[2] || 1), difficulty: process.argv[3] || 'normal' });
const PICK = { arrears: 'loan', snow: 'march', samkhan: 'buy', jafarqoli: 'accept', offer: 'send', shrine: 'letters', herat: 'refuse', insiders: 'pay' };
const s = g.state, did = [];
const act = (a, why) => { const r = g.do(a); if (r.ok) did.push(why || a.t); return r.ok; };
for (let i = 0; i < 40 && !s.over; i++) {
  did.length = 0;
  while (g.pendingBattle()) { const b = g.pendingBattle(); const r = g.do({ t: 'battle', order: 'auto' }); if (r.done) did.push(`battle ${b.kind}@${b.at} ${b.ours.men}v${b.theirs.men}: ${r.result.winner}`); }
  const d = g.pendingDecision(); if (d && !d.final) act({ t: 'decide', id: d.id, option: PICK[d.id] }, `decide ${d.id}:${PICK[d.id]}`);
  for (const k of ['bojnurd', 'quchan', 'torbat']) if (s.khans[k].stance !== 'gov') act({ t: 'khan', khan: k }, 'khan ' + k);
  const m = gov(s).sort((a, b) => men(b) - men(a))[0];
  if (s.cities[m.at].siege) { if (g.cityInfo(m.at).siege.terms.ok) act({ t: 'siege', army: m.id, mode: 'terms' }, 'terms ' + m.at); }
  else if (!m.dest) { const next = ['jajarm', 'mashhad'].find(id => s.cities[id].owner !== 'gov'); act({ t: 'move', army: m.id, to: next }, 'move->' + next); }
  while (g.pendingBattle()) { const b = g.pendingBattle(); const r = g.do({ t: 'battle', order: 'auto' }); if (r.done) did.push(`battle ${b.kind}@${b.at}: ${r.result.winner}`); }
  const e = g.economy(), ms = s.cities.mashhad;
  console.log(`T${s.turn} gold ${s.gold}(${e.goldNet}) grain ${s.grain} men ${totalMen(s)} at ${m.at}${m.dest ? '->' + m.dest : ''}${m.supplied ? '' : ' UNSUPPLIED'} trust ${s.trust} | Mashhad support ${ms.support} stores ${ms.stores} | ${did.join('; ')}`);
  g.endTurn();
}
console.log(JSON.stringify(s.over && { result: s.over.result, months: s.over.months, score: s.over.score, rank: s.over.rankFa, parts: s.over.scoreParts, how: s.over.how }));
