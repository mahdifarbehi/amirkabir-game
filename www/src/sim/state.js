// The initial state of a campaign. Plain JSON; every field name here is part of the contract (DESIGN.md 4).
import { CITIES, ROADS, KHANS, START } from './data.js';
import { DIFF, supplyAt } from './rules.js';
import { seedOf } from './rng.js';

export const STATE_VERSION = 1;

// bazaar, farm, granary, barracks at the start
const START_B = {
  tehran: [1, 1, 2, 2], semnan: [0, 1, 0, 0], damghan: [0, 1, 0, 0], shahrud: [0, 1, 0, 0], astarabad: [0, 2, 1, 0],
  jajarm: [0, 1, 0, 0], bojnurd: [1, 1, 1, 1], quchan: [1, 1, 1, 0], sabzevar: [1, 1, 1, 0], nishapur: [1, 2, 1, 1],
  mashhad: [2, 1, 2, 2], torshiz: [0, 1, 0, 0], torbat: [1, 1, 0, 0],
};
// support for the revolt (0-100) and stores (months of food) of every town not held by the government.
// Nishapur is low: its Bayat khan welcomed the royal army in March 1849 (history.md, S1).
const START_HOLD = {
  sabzevar: [60, 4], nishapur: [45, 5], mashhad: [80, 8], torshiz: [55, 3],
  jajarm: [55, 4], bojnurd: [70, 5], quchan: [40, 5], torbat: [50, 4],
};
// Salar's and the khans' men at the start (normal difficulty; scaled by DIFF.enemy).
const START_ARMIES = [
  { side: 'gov', name: 'اردوی سلطان‌مراد میرزا', at: 'tehran', inf: 2500, cav: 400, art: 2 },
  { side: 'rebel', name: 'سواران سالار', at: 'nishapur', inf: 1000, cav: 2000, art: 0, field: true },
  { side: 'rebel', name: 'پادگان سبزوار', at: 'sabzevar', inf: 1500, cav: 0, art: 0, garrison: true },
  { side: 'rebel', name: 'پادگان نیشابور', at: 'nishapur', inf: 1200, cav: 200, art: 0, garrison: true },
  { side: 'rebel', name: 'پادگان مشهد', at: 'mashhad', inf: 2500, cav: 500, art: 0, garrison: true },
  { side: 'rebel', name: 'پادگان ترشیز', at: 'torshiz', inf: 500, cav: 0, art: 0, garrison: true },
  { side: 'khan', name: 'تفنگچیان جاجرم', at: 'jajarm', inf: 500, cav: 0, art: 0, garrison: true },
  { side: 'khan', name: 'سواران شادلو', at: 'bojnurd', inf: 0, cav: 1000, art: 0, garrison: true },
  { side: 'khan', name: 'سواران زعفرانلو', at: 'quchan', inf: 0, cav: 800, art: 0, garrison: true },
  { side: 'khan', name: 'سواران تربت', at: 'torbat', inf: 0, cav: 700, art: 0, garrison: true },
];

const r50 = n => Math.max(0, Math.round(n / 50) * 50);

export function newArmy(s, o) {
  const id = 'a' + s.nextId++;
  s.armies[id] = {
    id, side: o.side, name: o.name, at: o.at, inf: o.inf | 0, cav: o.cav | 0, art: o.art | 0,
    dest: null, path: [], garrison: !!o.garrison, supplied: o.side === 'gov' ? supplyAt(s, o.at).ok : true, prog: 0,
  };
  return s.armies[id];
}

export function createState(opts = {}) {
  const difficulty = DIFF[opts.difficulty] ? opts.difficulty : 'normal';
  const d = DIFF[difficulty];
  const s = {
    v: STATE_VERSION, seed: seedOf(opts.seed ?? 1234), difficulty, turn: 1, date: { y: START.y, m: START.m },
    gold: d.gold, grain: 1100, trust: 70, over: null, battle: null, battleQueue: [], maxTurns: d.maxTurns,
    cities: {}, roads: {}, armies: {}, khans: {}, reforms: {}, flags: { trustAcc: 0 }, log: [],
    // additive (see DESIGN.md "Sim API additions")
    rng: 0, nextId: 1, decision: null, ai: { plan: null, lastPlan: 0, fieldId: null }, seen: {},
    stats: { won: 0, lost: 0, bloodless: 0, bloody: 0, lowestTrust: 70, townsLost: 0, captured: [], mashhadHow: null, deserted: 0 },
  };
  s.rng = s.seed;
  for (const c of CITIES) {
    const b = START_B[c.id], hold = START_HOLD[c.id];
    s.cities[c.id] = {
      id: c.id, owner: c.owner, b: { bazaar: b[0], farm: b[1], granary: b[2], barracks: b[3] }, build: null, queue: [],
      support: hold ? Math.min(95, Math.max(0, hold[0] + d.support)) : 0, stores: hold ? hold[1] : 0, siege: null,
    };
    if (c.khan) s.cities[c.id].khan = c.khan;
  }
  for (const r of ROADS) s.roads[r.id] = { id: r.id, improved: false, work: null };
  for (const k in KHANS) s.khans[k] = { id: k, stance: KHANS[k].stance };
  for (const a of START_ARMIES) {
    const f = a.side === 'gov' ? 1 : d.enemy;
    const army = newArmy(s, { ...a, inf: r50(a.inf * f), cav: r50(a.cav * f), art: a.art });
    if (a.field) s.ai.fieldId = army.id;
  }
  s.log.push({ turn: 1, who: 'monshi', text: 'آبان ۱۲۲۷. میرزا تقی‌خان امیرکبیر صدراعظم شد. خزانه تهی است و خراسان در دست سالار.' });
  return s;
}
