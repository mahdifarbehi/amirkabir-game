// Design-review helpers: policies that play through the public sim API only.
import { createGame, loadGame } from '../../www/src/sim/index.js';
export { createGame, loadGame };

export const men = a => a.inf + a.cav;
export const KHORASAN = ['jajarm', 'bojnurd', 'quchan', 'sabzevar', 'nishapur', 'mashhad', 'torshiz', 'torbat'];
export const clone = g => loadGame(g.serialize());
export const gov = s => Object.values(s.armies).filter(a => a.side === 'gov');
export const totalMen = s => gov(s).reduce((t, a) => t + men(a), 0);
export function rng(seed) { let t = seed >>> 0; return () => { t = (t + 0x6D2B79F5) >>> 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }

// ---- battle policies ----
const RANK = { good: 2, even: 1, poor: 0 };
export function battleOrder(g, mode) {
  const b = g.pendingBattle();
  if (mode === 'auto') return 'auto';
  if (mode === 'counter') {
    const rec = b.orders.find(o => o.id === b.recommend);
    const best = b.orders.filter(o => o.ok && !['withdraw', 'auto'].includes(o.id)).sort((x, y) => RANK[y.outlook] - RANK[x.outlook])[0];
    return best && RANK[best.outlook] > RANK[rec.outlook] ? best.id : b.recommend;
  }
  const o = b.orders.find(x => x.id === mode);
  return o && o.ok ? mode : 'auto';
}
export function fight(g, mode = 'auto', log) {
  for (let n = 0; g.pendingBattle() && n < 40; n++) {
    const order = typeof mode === 'function' ? mode(g) : battleOrder(g, mode);
    const r = g.do({ t: 'battle', order });
    if (!r.ok) g.do({ t: 'battle', order: 'auto' });
    if (log && r.done) log.push(r.result);
  }
}

// ---- strategic policies ----
// follow: the advisor's first suggestion, up to n times a month (a calm, obedient player)
export function follow(g, n = 4) {
  let acts = 0;
  for (let k = 0; k < n; k++) {
    const x = g.objective().suggest[0];
    if (!x || !g.do(x.action).ok) break;
    acts++;
  }
  return acts;
}
// eager: every suggestion and every one-tap advice fix
export function eager(g) {
  let acts = 0;
  for (let k = 0; k < 3; k++) {
    let any = false;
    for (const x of g.objective().suggest) if (g.do(x.action).ok) { acts++; any = true; }
    for (const a of g.advice()) if (a.action && g.do(a.action).ok) { acts++; any = true; }
    if (!any) break;
  }
  return acts;
}

// run a game with a policy until over; decisions: pick(d) -> option id or null (null = let the month auto-decide)
export function run(g, { policy = follow, battle = 'auto', pick = null, maxMonths = 60, onMonth = null } = {}) {
  let acts = 0, idle = 0, maxIdle = 0;
  for (let i = 0; i < maxMonths && !g.state.over; i++) {
    fight(g, battle);
    const d = g.pendingDecision();
    if (d && pick) { const o = pick(d, g); if (o) g.do({ t: 'decide', id: d.id, option: o }); }
    const a = policy(g);
    fight(g, battle);
    acts += a; if (a === 0) { idle++; maxIdle = Math.max(maxIdle, idle); } else idle = 0;
    if (onMonth) onMonth(g, a);
    const rep = g.endTurn();
    if (rep.refused) { fight(g, 'auto'); g.endTurn(); }
  }
  return summary(g, { acts, maxIdle });
}
export function summary(g, extra = {}) {
  const s = g.state, o = s.over || {};
  if (o.result === 'victory' && g.pendingDecision()) g.do({ t: 'decide', id: 'salar_fate', option: 'execute' });
  return { result: o.result || 'none', months: o.months || s.turn, score: o.score ?? null, rank: o.rankFa || null, parts: o.scoreParts || null,
    trust: s.trust, lowTrust: s.stats.lowestTrust, prosp: g.prosperity().score, how: s.stats.mashhadHow, bloodless: s.stats.bloodless, bloody: s.stats.bloody,
    battles: s.stats.battles || 0, bWon: s.stats.battlesWon || 0, lost: s.stats.lost || 0, hungry: s.stats.hungry || 0, missedPay: s.stats.missedPay || 0,
    gold: s.gold, men: totalMen(s), ...extra };
}
export const median = xs => { if (!xs.length) return null; const v = [...xs].sort((a, b) => a - b); return v[Math.floor((v.length - 1) / 2)]; };
export const mean = xs => xs.length ? +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1) : null;
export const tally = xs => { const o = {}; for (const x of xs) o[x] = (o[x] || 0) + 1; return Object.entries(o).map(([k, v]) => `${k}:${v}`).join(' '); };
