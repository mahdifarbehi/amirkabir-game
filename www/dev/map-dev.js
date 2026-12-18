// Throwaway test page for the map team: mounts the view alone, with a small fake game (?fake=1) so that
// armies, picking and month playback can be seen before the real sim is wired. Not part of the game.
import { app } from '../src/app.js';
import { initView } from '../src/view/index.js';
import { CITIES, ROADS } from '../src/sim/data.js';

const q = new URLSearchParams(location.search);
if (q.get('quality')) app.settings.quality = q.get('quality');
function fakeGame() {
  const cities = {}, roads = {}, armies = {};
  for (const c of CITIES) cities[c.id] = { id: c.id, owner: c.owner, b: { bazaar: c.owner === 'gov' ? Math.min(c.tier, 2) : 1, farm: c.owner === 'gov' ? 1 : 1, granary: c.tier >= 2 ? 1 : 0, barracks: c.tier === 3 ? 2 : c.tier === 2 ? 1 : 0 }, build: null, queue: [], support: 60, stores: 6, siege: null };
  if (q.get('rich')) for (const c of CITIES) { cities[c.id].owner = 'gov'; cities[c.id].b = { bazaar: 3, farm: 3, granary: 3, barracks: 3 }; }
  cities.tehran.b = q.get('rich') ? cities.tehran.b : { bazaar: 2, farm: 2, granary: 1, barracks: 2 };
  cities.shahrud.build = { b: 'granary', left: 1 };
  for (const r of ROADS) roads[r.id] = { id: r.id, improved: r.id === 'tehran-semnan', work: r.id === 'semnan-damghan' ? { left: 1 } : null };
  const A = (id, side, at, inf, cav, art, garrison) => (armies[id] = { id, side, name: id, at, inf, cav, art, dest: null, path: [], garrison, supplied: true });
  A('g1', 'gov', 'tehran', 1500, 300, 2, true); A('g2', 'gov', 'tehran', 3000, 600, 4, false); A('g3', 'gov', 'shahrud', 1000, 0, 0, false);
  A('r1', 'rebel', 'mashhad', 3000, 900, 6, true); A('r2', 'rebel', 'sabzevar', 1200, 600, 0, false); A('r3', 'rebel', 'nishapur', 800, 0, 0, true);
  A('k1', 'khan', 'bojnurd', 0, 900, 0, true); A('k2', 'khan', 'quchan', 300, 700, 0, true); A('k3', 'khan', 'torbat', 0, 600, 0, true);
  if (q.get('siege')) { A('g4', 'gov', 'sabzevar', 2500, 600, 4, false); cities.sabzevar.siege = { army: 'g4', months: 1, mode: 'blockade' }; armies.r2.garrison = true; armies.g4.supplied = false; }
  const state = { v: 1, turn: 1, date: { y: 1227, m: 8 }, gold: 500, grain: 300, trust: 70, over: null, cities, roads, armies, khans: {}, reforms: {}, flags: {}, log: [] };
  const adj = id => ROADS.filter(r => r.a === id || r.b === id).map(r => (r.a === id ? r.b : r.a));
  const path = (armyId, to) => {
    const a = armies[armyId]; if (!a) return null;
    const prev = { [a.at]: null }, queue = [a.at];
    while (queue.length) { const c = queue.shift(); if (c === to) break; for (const n of adj(c)) if (!(n in prev)) { prev[n] = c; queue.push(n); } }
    if (!(to in prev)) return null;
    const p = []; for (let c = to; c !== a.at && c; c = prev[c]) p.unshift(c);
    return p.length > 3 ? null : { path: p, turns: p.length };
  };
  return {
    state, path,
    endTurn() {
      state.turn++;
      const steps = [];
      if (state.turn === 2) {
        steps.push({ k: 'built', city: 'shahrud', b: 'granary', level: 2 }); cities.shahrud.b.granary = 2; cities.shahrud.build = null;
        steps.push({ k: 'built', city: 'tehran', b: 'bazaar', level: 3 }); cities.tehran.b.bazaar = 3;
        steps.push({ k: 'road', road: 'semnan-damghan' }); roads['semnan-damghan'] = { improved: true, work: null };
        steps.push({ k: 'recruited', city: 'tehran', army: 'g1', u: 'inf', n: 500 }); armies.g1.inf += 500;
        steps.push({ k: 'move', army: 'g2', from: 'tehran', to: 'semnan' }); armies.g2.at = 'semnan';
        steps.push({ k: 'move', army: 'g3', from: 'shahrud', to: 'sabzevar' }); armies.g3.at = 'sabzevar';
        steps.push({ k: 'battle', at: 'sabzevar', attacker: 'g3', defender: 'r2', winner: 'rebel', lossA: 0.4, lossD: 0.1, kind: 'field' }); armies.g3.inf = 600;
        steps.push({ k: 'retreat', army: 'g3', from: 'sabzevar', to: 'shahrud' }); armies.g3.at = 'shahrud';
        steps.push({ k: 'unknown-step' });
      } else {
        steps.push({ k: 'siege', city: 'sabzevar', army: 'g4', support: 30, stores: 2 });
        steps.push({ k: 'capture', city: 'sabzevar', by: 'gov', how: 'terms' }); cities.sabzevar.owner = 'gov'; cities.sabzevar.siege = null; cities.sabzevar.b = { bazaar: 1, farm: 2, granary: 1, barracks: 1 };
        if (armies.r2) delete armies.r2;
      }
      return { turn: state.turn, date: state.date, steps, reports: [], delta: {}, decision: null, over: null };
    },
  };
}
const view = initView(document.getElementById('map'));
app.view = view; app.viewReady = true;
if (q.get('fake')) app.setGame(fakeGame());
app.booted = true;
