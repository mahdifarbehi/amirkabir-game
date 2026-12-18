// Static layout of the board: how big each town is, where its gates are, where the roads run.
// Pure maths, no THREE. Everything here is derived once from sim/data.js.
import { CITIES, ROADS } from '../../sim/data.js';
import { hashStr, rng } from './builder.js';

export const TIER_R = [0, 6.5, 8.5, 12];           // half-size of the town square, by tier
const N_SQ = 4;                                     // squircle power: a square with soft corners

// Hand-set composition per town: which way the fields lie, where the qanat comes from (the mountains),
// a small turn so towns are not all parallel. Angles: 0 = east (+x), PI/2 = south (+z, towards the camera).
const W = Math.PI, N = -Math.PI / 2, E = 0, S = Math.PI / 2;
const COMPOSE = {
  tehran:    { fields: [W + 0.25], qanat: N - 0.5, rot: 0.0, stream: true },
  semnan:    { fields: [E + 0.2], qanat: N + 0.3, rot: 0.1 },
  damghan:   { fields: [W - 0.2], qanat: N - 0.2, rot: -0.12 },
  shahrud:   { fields: [E + 0.3], qanat: N + 0.1, rot: 0.08 },
  astarabad: { fields: [E - 0.1, W + 0.1], qanat: S + 0.4, rot: -0.06, stream: true },
  jajarm:    { fields: [W + 0.3], qanat: N + 0.2, rot: 0.14 },
  bojnurd:   { fields: [E + 0.15], qanat: S + 0.3, rot: -0.1, stream: true },
  quchan:    { fields: [W + 0.3], qanat: N + 0.5, rot: 0.1 },
  sabzevar:  { fields: [E - 0.3], qanat: N - 0.3, rot: -0.08 },
  nishapur:  { fields: [W + 0.2, E - 0.25], qanat: N + 0.5, rot: 0.06 },
  mashhad:   { fields: [E + 0.2], qanat: N - 0.3, rot: -0.05, stream: true },
  torshiz:   { fields: [W - 0.1], qanat: N + 0.2, rot: 0.12 },
  torbat:    { fields: [E + 0.3], qanat: N - 0.1, rot: -0.1 },
};

export const TOWN = {};          // id -> layout
for (const c of CITIES) {
  const cmp = COMPOSE[c.id] || { fields: [W], qanat: N, rot: 0 };
  TOWN[c.id] = {
    id: c.id, city: c, x: c.x, z: c.z, R: TIER_R[c.tier] || 7, tier: c.tier, walls: c.walls,
    rot: cmp.rot, fields: cmp.fields, qanat: cmp.qanat, stream: !!cmp.stream,
    special: c.id === 'tehran' ? 'arg' : c.id === 'mashhad' ? 'shrine' : null,
    gates: [], seed: hashStr(c.id),
  };
}

// Distance from the centre to the wall along local angle a (local = after removing the town's turn).
export function wallR(t, a) {
  const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  return t.R / Math.pow(Math.pow(c, N_SQ) + Math.pow(s, N_SQ), 1 / N_SQ);
}
// local (town frame) -> world offset and back
export function toWorld(t, lx, lz, out) { const c = Math.cos(t.rot), s = Math.sin(t.rot); out.x = t.x + lx * c + lz * s; out.z = t.z - lx * s + lz * c; return out; }
export function insideTown(t, wx, wz, pad = 0) {
  const dx = wx - t.x, dz = wz - t.z, c = Math.cos(t.rot), s = Math.sin(t.rot);
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  const d = Math.hypot(lx, lz); if (d < 1e-4) return true;
  return d < wallR(t, Math.atan2(lz, lx)) + pad;
}

// ---- roads: a smooth centre line from town centre to town centre, sampled every ~1.5 units -------------
export const ROAD = {};          // id -> { id, a, b, kind, pts:[x,z,...], len:[cumulative], n, i0, i1 (gate indices), total }
function bez(p0, p1, p2, p3, t) { const u = 1 - t; return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3; }
for (const r of ROADS) {
  const A = TOWN[r.a], B = TOWN[r.b]; if (!A || !B) continue;
  const rnd = rng(hashStr(r.id));
  const dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L;
  const bend = r.kind === 'desert' ? 0.05 : 0.11;
  const k1 = (rnd() - 0.5) * 2 * bend * L, k2 = (rnd() - 0.5) * 2 * bend * L;
  const c1x = A.x + dx / 3 + nx * k1, c1z = A.z + dz / 3 + nz * k1, c2x = A.x + dx * 2 / 3 + nx * k2, c2z = A.z + dz * 2 / 3 + nz * k2;
  const steps = Math.max(8, Math.round(L / 1.5)), pts = [], len = [];
  const wig = r.kind === 'mountain' ? 1.7 : 0, waves = Math.max(2, Math.round(L / 13));
  let total = 0;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    let x = bez(A.x, c1x, c2x, B.x, t), z = bez(A.z, c1z, c2z, B.z, t);
    if (wig) { const w = wig * Math.sin(t * Math.PI * waves) * Math.sin(t * Math.PI) ** 0.7; x += nx * w; z += nz * w; }
    if (i) total += Math.hypot(x - pts[pts.length - 2], z - pts[pts.length - 1]);
    pts.push(x, z); len.push(total);
  }
  const n = steps + 1;
  let i0 = 0, i1 = n - 1;
  while (i0 < n - 2 && insideTown(A, pts[i0 * 2], pts[i0 * 2 + 1], 0.1)) i0++;
  while (i1 > 1 && insideTown(B, pts[i1 * 2], pts[i1 * 2 + 1], 0.1)) i1--;
  ROAD[r.id] = { id: r.id, a: r.a, b: r.b, kind: r.kind, pts, len, n, i0, i1, total, lenTurns: r.len };
  // gates sit where the road meets the wall
  const gate = (t, i, road) => {
    const ddx = pts[i * 2] - t.x, ddz = pts[i * 2 + 1] - t.z, c = Math.cos(t.rot), s = Math.sin(t.rot);
    const la = Math.atan2(ddx * s + ddz * c, ddx * c - ddz * s);
    t.gates.push({ a: la, road });
  };
  gate(A, i0, r.id); gate(B, i1, r.id);
}
// Every town also has its ceremonial south gate (towards the camera) unless a road already enters near it.
for (const t of Object.values(TOWN)) {
  const near = t.gates.find(g => Math.abs(Math.atan2(Math.sin(g.a - Math.PI / 2), Math.cos(g.a - Math.PI / 2))) < 0.14);
  if (!near) t.gates.push({ a: Math.PI / 2, road: null, main: true }); else near.main = true;
}

export function roadBetweenIds(a, b) {
  for (const id in ROAD) { const r = ROAD[id]; if ((r.a === a && r.b === b) || (r.a === b && r.b === a)) return r; }
  return null;
}
// Point on a road between its two gates. u in 0..1 from town `from`. Writes out.x, out.z, out.dir (heading).
export function roadPoint(r, from, u, out) {
  const fwd = r.a === from, lo = r.len[r.i0], hi = r.len[r.i1];
  const s = fwd ? lo + (hi - lo) * u : hi - (hi - lo) * u;
  let i = r.i0; while (i < r.i1 - 1 && r.len[i + 1] < s) i++;
  const seg = r.len[i + 1] - r.len[i] || 1, f = Math.min(1, Math.max(0, (s - r.len[i]) / seg));
  const x0 = r.pts[i * 2], z0 = r.pts[i * 2 + 1], x1 = r.pts[i * 2 + 2], z1 = r.pts[i * 2 + 3];
  out.x = x0 + (x1 - x0) * f; out.z = z0 + (z1 - z0) * f;
  out.dir = fwd ? Math.atan2(x1 - x0, z1 - z0) : Math.atan2(x0 - x1, z0 - z1);
  return out;
}
export function roadSpan(r) { return r.len[r.i1] - r.len[r.i0]; }

// Where things stand around a town (world coordinates). slot 0 is the garrison (inside, by the barracks).
const _o = { x: 0, z: 0 };
export const SITE = {             // town-frame positions as fractions of R; see towns.js for the plan
  maidan: [0, -0.04], palace: [0, -0.56], mosque: [-0.58, -0.04], barracks: [0.6, -0.1], granary: [-0.6, 0.46],
  bazaar: [0, 0.5],
};
export function armySlot(t, k, out) {
  if (k === 0) return toWorld(t, t.R * 0.6, t.R * 0.2, out);                // garrison: parade ground south of the barracks
  const angs = [0.0, 0.55, -0.55, 1.05, -1.05, 1.5, -1.5];                    // field armies: in front of the south wall
  const a = Math.PI / 2 + angs[(k - 1) % angs.length], rr = wallR(t, a) + 3.4 + Math.floor((k - 1) / angs.length) * 2.4;
  return toWorld(t, Math.cos(a) * rr, Math.sin(a) * rr, out);
}
export { _o };
