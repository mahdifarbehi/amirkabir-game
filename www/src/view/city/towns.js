// Per-town setting and landmark. Size, walls and fields come from sim/data.js (tier, walls, fertility).
// setting: alborz (capital under the snowy range) | desert (desert edge, wind-catchers, salt beyond the fields)
//          | foothill | valley | gorgan (green, wet, tile roofs, sea to the north-west)
// landmark at the focal point: arg (the citadel) | shrine | mosque (Friday mosque + governor's house) | fort (khan's fort on a mound)
// mirror/rot only vary the composition between towns; the main gate always faces roughly west so the bazaar is seen side-on.
import { cityById } from '../../sim/data.js';
import { hashStr } from './kit.js';

export const TOWNS = {
  tehran:    { setting: 'alborz',   landmark: 'arg',    size: 66, gardens: 5, stream: true,  mirror: false, rot: 0.04 },
  mashhad:   { setting: 'valley',   landmark: 'shrine', size: 60, gardens: 3, stream: true,  mirror: false, rot: -0.06, snow: true },
  semnan:    { setting: 'desert',   landmark: 'mosque', gardens: 1, stream: false, mirror: true,  rot: 0.10 },
  damghan:   { setting: 'desert',   landmark: 'mosque', gardens: 2, stream: false, mirror: false, rot: -0.08 },
  torshiz:   { setting: 'desert',   landmark: 'mosque', gardens: 2, stream: false, mirror: true,  rot: 0.05 },
  astarabad: { setting: 'gorgan',   landmark: 'mosque', gardens: 3, stream: true,  mirror: false, rot: 0.08 },
  shahrud:   { setting: 'foothill', landmark: 'mosque', gardens: 2, stream: true,  mirror: true,  rot: -0.07 },
  sabzevar:  { setting: 'foothill', landmark: 'mosque', gardens: 2, stream: false, mirror: false, rot: 0.12 },
  nishapur:  { setting: 'valley',   landmark: 'mosque', gardens: 3, stream: true,  mirror: true,  rot: 0.02, snow: true },
  torbat:    { setting: 'foothill', landmark: 'fort',   gardens: 2, stream: false, mirror: false, rot: -0.11 },
  bojnurd:   { setting: 'foothill', landmark: 'fort',   gardens: 2, stream: true,  mirror: true,  rot: 0.07, snow: true },
  quchan:    { setting: 'foothill', landmark: 'fort',   gardens: 2, stream: true,  mirror: false, rot: -0.04, snow: true },
  jajarm:    { setting: 'foothill', landmark: 'mosque', gardens: 1, stream: false, mirror: true,  rot: 0.09, dry: true },
};

const RADIUS = { 1: 36, 2: 46, 3: 58 };
const KS = { 1: 0.8, 2: 0.9, 3: 1 };

export function townSpec(id) {
  const d = cityById[id];
  if (!d) return null;
  const t = TOWNS[id] || { setting: 'foothill', landmark: 'mosque', gardens: 1, mirror: false, rot: 0 };
  return {
    id, fa: d.fa, tier: d.tier, walls: d.walls, fertility: d.fertility, trade: d.trade, capital: !!d.capital,
    R: t.size || RADIUS[d.tier], ks: KS[d.tier], maxLevel: d.tier === 1 ? 2 : 3,
    setting: t.setting, landmark: t.landmark, gardens: t.gardens, stream: !!t.stream, mirror: !!t.mirror, rot: t.rot || 0,
    snow: t.snow || t.setting === 'alborz', dry: !!t.dry || t.setting === 'desert',
    seed: hashStr('town:' + id),
  };
}
