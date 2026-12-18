import { createGame } from '../www/src/sim/index.js';
const g = createGame({ seed: 91 });
const m = Object.values(g.state.armies).find(a => a.side === 'gov');
m.inf = 4000;
console.log(JSON.stringify(g.objective(), null, 0).slice(0, 800));
console.log(JSON.stringify(g._issues().map(i => [i.id, i.tone, i.due, i.fix && i.fix.label])));
