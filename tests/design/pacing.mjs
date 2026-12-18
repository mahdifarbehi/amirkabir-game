// Pacing: month by month, what can the player do, what does the advisor ask, what did a policy do.
// node tests/design/pacing.mjs [seed=7] [diff=normal] [policy=follow|eager|careless]
import { createGame, follow, eager, fight, rng, totalMen } from './lib.mjs';

const SEED = +(process.argv[2] || 7), DIFF = process.argv[3] || 'normal', PNAME = process.argv[4] || 'follow';
// careless: the advisor's first two suggestions with 70%, one-tap fixes with 60%, a random build 25% of months
function careless(r) {
  return g => {
    let n = 0;
    for (const x of g.objective().suggest.slice(0, 2)) if (r() < 0.7 && g.do(x.action).ok) n++;
    for (const a of g.advice()) if (a.action && r() < 0.6 && g.do(a.action).ok) n++;
    if (r() < 0.25) { const c = Object.keys(g.state.cities).filter(id => g.state.cities[id].owner === 'gov'); if (g.do({ t: 'build', city: c[Math.floor(r() * c.length)], b: ['bazaar', 'farm', 'granary', 'barracks'][Math.floor(r() * 4)] }).ok) n++; }
    return n;
  };
}
const policy = { follow, eager, careless: careless(rng(SEED * 31 + 1)) }[PNAME];
function menu(g) {
  const s = g.state, c = { build: 0, recruit: 0, road: 0, reform: 0, khan: 0, siege: 0 };
  for (const id of Object.keys(s.cities)) {
    if (s.cities[id].owner !== 'gov') continue;
    for (const b of ['bazaar', 'farm', 'granary', 'barracks']) if (g.can({ t: 'build', city: id, b }).ok) c.build++;
    for (const u of ['inf', 'cav', 'art']) if (g.can({ t: 'recruit', city: id, u }).ok) c.recruit++;
  }
  for (const r of Object.keys(s.roads)) if (g.can({ t: 'road', road: r }).ok) c.road++;
  for (const r of ['budget', 'nezam', 'chapar', 'arsenal', 'vaccine']) if (g.can({ t: 'reform', id: r }).ok) c.reform++;
  for (const k of ['bojnurd', 'quchan', 'torbat']) if (g.can({ t: 'khan', khan: k }).ok) c.khan++;
  for (const a of Object.values(s.armies)) if (a.side === 'gov' && s.cities[a.at].siege) for (const m of ['assault', 'terms']) if (g.can({ t: 'siege', army: a.id, mode: m }).ok) c.siege++;
  return c;
}
const g = createGame({ seed: SEED, difficulty: DIFF });
console.log(`seed ${SEED} ${DIFF} ${PNAME}`);
console.log('T  date   gold(net) grain(net)/cap men trust | objective [#sugg, meanwhile] | menu b/r/rd/rf/k/s | did | sieges | events');
let zero = 0, streak = 0, maxStreak = 0, siegeMonths = 0, battles = 0, decisions = 0;
const stepAt = {};
for (let i = 0; i < 50 && !g.state.over; i++) {
  const s = g.state;
  let bt = 0;
  while (g.pendingBattle()) { g.do({ t: 'battle', order: 'auto' }); bt++; }
  const e = g.economy(), o = g.objective(), m = menu(g);
  const dec = g.pendingDecision();
  if (dec) decisions++;
  const sug = o.suggest.length, mw = o.suggest.filter(x => x.meanwhile).length;
  stepAt[o.id === 'urgent' ? o.step : o.id] ??= s.turn;
  const did = policy(g);
  while (g.pendingBattle()) { g.do({ t: 'battle', order: 'auto' }); bt++; }
  battles += bt;
  const sieges = Object.values(s.cities).filter(c => c.siege).map(c => `${c.id}:${c.support}/${c.stores}`).join(',');
  if (sieges) siegeMonths++;
  if (did === 0) { zero++; streak++; maxStreak = Math.max(maxStreak, streak); } else streak = 0;
  const rep = g.endTurn();
  const ev = [dec ? 'DEC:' + dec.id : '', bt ? `BATTLE x${bt}` : '', ...rep.steps.filter(x => x.k === 'capture').map(x => `capture ${x.city} (${x.how})`)].filter(Boolean).join(' ');
  console.log(`${String(s.turn - 1).padEnd(3)}${s.date.y}/${s.date.m} ${e.gold}(${e.goldNet}) ${e.grain}(${e.grainNet})/${e.grainCap} ${totalMen(s)} ${s.trust} | ${o.id}${o.id === 'urgent' ? ':' + o.urgent : ''} [${sug},${mw}] | ${m.build}/${m.recruit}/${m.road}/${m.reform}/${m.khan}/${m.siege} | ${did} | ${sieges} | ${ev}`);
}
const s = g.state;
console.log(`\nresult ${s.over && s.over.result} in ${s.over && s.over.months} months, score ${s.over && s.over.score} ${s.over && s.over.rankFa}; months with 0 actions ${zero}, longest run ${maxStreak}; months with a siege ${siegeMonths}; battles ${battles}; decisions ${decisions}`);
console.log('first month each objective step was shown:', JSON.stringify(stepAt));
