// The land: one flat-shaded, vertex-coloured relief of north-east Iran, with mountain shadows baked in.
import * as THREE from 'three';
import { PAL } from '../palette.js';
import { rgb, mix, T, rng } from './builder.js';
import { TOWN, ROAD, insideTown } from './layout.js';
import { roadById } from '../../sim/data.js';

const { min, max, abs, sin, cos, floor, hypot, sqrt } = Math;
const sstep = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

function hash2(ix, iz) { let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, z) {
  const ix = floor(x), iz = floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return lerp(lerp(hash2(ix, iz), hash2(ix + 1, iz), u), lerp(hash2(ix, iz + 1), hash2(ix + 1, iz + 1), u), v);
}
export function fbm(x, z) { return vnoise(x, z) * 0.5 + vnoise(x * 2.03 + 11.3, z * 2.03 + 7.7) * 0.3 + vnoise(x * 4.1 + 3.1, z * 4.1 + 19.2) * 0.2; }

// Mountain ranges as crest lines. w = half width, h = crest height, snow = snow line.
const RANGES = [
  { pts: [[-560, -70], [-340, -22], [-290, -2], [-246, 8], [-190, 13], [-140, 15], [-100, -10], [-62, -29], [-22, -44], [14, -62]], w: 31, h: 31, snow: 17.5, tail: 0.45 },
  { pts: [[20, -160], [110, -136], [160, -113], [205, -85], [246, -53], [300, -35], [460, -20]], w: 27, h: 19, snow: 15.5, tail: 1 },
  { pts: [[14, -62], [40, -80], [76, -80], [112, -68], [140, -52]], w: 16, h: 14, snow: 99, tail: 1 },
  { pts: [[140, -52], [172, -36], [200, -24], [222, -4], [236, 26]], w: 14.5, h: 21, snow: 15, tail: 0.5 },
  { pts: [[146, 34], [195, 36], [240, 34], [320, 42]], w: 15, h: 8.5, snow: 99, tail: 1 },
  { pts: [[-420, 92], [-300, 104], [-190, 150]], w: 24, h: 9, snow: 99, tail: 1 },
  { pts: [[290, 60], [330, 0], [420, -60]], w: 24, h: 10, snow: 99, tail: 1 },
];
let _t = 0;
function distPoly(x, z, pts) {
  let best = 1e9, total = 0, at = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
    const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz, l = sqrt(l2);
    const t = min(1, max(0, ((x - ax) * vx + (z - az) * vz) / l2));
    const d = hypot(x - ax - vx * t, z - az - vz * t);
    if (d < best) { best = d; at = total + t * l; }
    total += l;
  }
  _t = at / total;
  return best;
}
function alborzZ(x) {                       // z of the Alborz crest at x (the crest line is monotonic in x)
  const p = RANGES[0].pts;
  if (x <= p[0][0]) return p[0][1];
  for (let i = 0; i < p.length - 1; i++) if (x <= p[i + 1][0]) return lerp(p[i][1], p[i + 1][1], (x - p[i][0]) / (p[i + 1][0] - p[i][0]));
  return p[p.length - 1][1];
}
const shoreZ = x => -78 + 30 * sstep(110, 300, -x) + 5 * sin(x / 27);
const shoreX = z => -94 + 7 * sin(z / 19);
function seaSdf(x, z) { return max(x - shoreX(z), z - shoreZ(x)); }          // < 0 in the Caspian
function saltAt(x, z) {
  const n = (fbm(x / 38, z / 38) - 0.5) * 0.3;
  const e1 = ((x + 25) / 205) ** 2 + ((z - 114) / 76) ** 2 + n, e2 = ((x - 58) / 100) ** 2 + ((z - 64) / 58) ** 2 + n;
  return min(e1, e2);                        // < ~0.9 salt, < ~1.5 sand
}

// ---- road corridors: a coarse grid of road sample points so the height function can cut passes --------
const CELL = 16, grid = new Map();
for (const id in ROAD) {
  const r = ROAD[id], cap = r.kind === 'mountain' ? 3.2 : 0.5;
  for (let i = 0; i < r.n; i++) {
    const x = r.pts[i * 2], z = r.pts[i * 2 + 1], k = floor(x / CELL) + ',' + floor(z / CELL);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(x, z, cap);
  }
}
let _cap = 0;
export function roadDist(x, z) {
  const cx = floor(x / CELL), cz = floor(z / CELL);
  let best = 1e9; _cap = 0.5;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const a = grid.get((cx + i) + ',' + (cz + j)); if (!a) continue;
    for (let k = 0; k < a.length; k += 3) { const d = (a[k] - x) ** 2 + (a[k + 1] - z) ** 2; if (d < best) { best = d; _cap = a[k + 2]; } }
  }
  return sqrt(best);
}
const towns = Object.values(TOWN);

function rawHeight(x, z) {
  let h = 0.3 + (fbm(x / 46, z / 46) - 0.5) * 1.1 + (fbm(x / 13 + 9, z / 13 + 4) - 0.5) * 0.4;
  const out = fbm(x / 31 + 50, z / 31 + 20);
  if (out > 0.64) h += (out - 0.64) * 26 * sstep(0.2, 0.9, fbm(x / 90 + 3, z / 90 + 8) + 0.25);
  let m = 0;
  for (const R of RANGES) {
    const d = distPoly(x, z, R.pts); if (d >= R.w) continue;
    const along = R.tail + (1 - R.tail) * sin(Math.PI * min(1, max(0, _t))) ** 0.6;
    const p = 1 - d / R.w, n = fbm(x / 27 + 5, z / 27 + 1), f = fbm(x / 9.5 + 2, z / 9.5 + 6);
    const crest = 1 - abs(2 * n - 1);
    const v = R.h * along * Math.pow(p, 1.25) * (0.5 + 0.62 * crest) + R.h * 0.2 * p * (f - 0.5) * 2;
    if (v > m) m = v;
  }
  h += m;
  const s = seaSdf(x, z);
  if (s < 9) h = lerp(h, s < 0 ? lerp(-0.3, -3, sstep(0, -14, s)) : 0.05, 1 - sstep(0, 9, s) * (s > 0 ? 1 : 0));
  const salt = saltAt(x, z);
  if (salt < 1.2) h = lerp(h, 0.02, 1 - sstep(0.7, 1.2, salt));
  return h;
}
export function heightFn(x, z) {
  let h = rawHeight(x, z);
  const rd = roadDist(x, z);
  if (rd < 13) h = lerp(min(h, _cap + 0.12 * rd), h, sstep(3, 13, rd));
  for (const t of towns) {
    const d = hypot(x - t.x, z - t.z), nn = d > 1 ? max(0, (t.z - z) / d) : 0, k = nn * nn;      // k: how far north of the town
    const r0 = t.R * 1.22 + 9 - 4.5 * k, bl = 13 - 5 * k;                                        // hills may come nearer the north wall
    if (d < r0 + bl) h = lerp(0, h, sstep(r0, r0 + bl, d));
  }
  return h;
}

const C = k => rgb(PAL[k]);
const col = {
  plain: C('plain'), warm: C('plainWarm'), apricot: C('apricot'), oasis: C('oasis'), meadow: C('meadow'), gorgan: C('gorgan'),
  salt: C('salt'), saltShade: C('saltShade'), sand: C('sand'), rock: C('rock'), deep: C('rockDeep'), slate: C('slate'),
  snow: C('snow'), haze: C('haze'), foot: C('foothill'), sea: C('sea'), shallow: C('seaShallow'), cypress: C('cypress'), forest: mix(C('cypress'), C('plane'), 0.45),
};
export const SUN = new THREE.Vector3(-0.62, 0.6, 0.5).normalize();          // direction towards the sun

export function buildTerrain() {
  // Even cells in the core of the theatre, stretched cells outside it (cheap far ground under the haze).
  const X0 = 330, Z0 = -176, Z1 = 156, step = 3.32, skirt = 5, stretch = 13;
  const nx = Math.round((2 * X0) / step) + 2 * skirt, nz = Math.round((Z1 - Z0) / step) + 2 * skirt;
  const gx = new Float32Array(nx + 1), gz = new Float32Array(nz + 1);
  for (let i = 0; i <= nx; i++) { const u = (i - skirt) * step - X0; gx[i] = u < -X0 ? -X0 + (u + X0) * stretch : u > X0 ? X0 + (u - X0) * stretch : u; }
  for (let j = 0; j <= nz; j++) { const v = (j - skirt) * step + Z0; gz[j] = v < Z0 ? Z0 + (v - Z0) * stretch : v > Z1 ? Z1 + (v - Z1) * stretch : v; }
  const W = nx + 1, H = nz + 1, hgt = new Float32Array(W * H);
  const edgeOf = (x, z) => sstep(0, 70, max(abs(x) - X0, Z0 - z, z - Z1, 0));       // 0 in the core, 1 far out in the skirt
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = gx[i], z = gz[j], e = edgeOf(x, z); let h = heightFn(x, z); if (e > 0 && seaSdf(x, z) > 0) h = lerp(h, 0.2, e); hgt[j * W + i] = h; }

  const heightAt = (x, z) => {                                   // bilinear on the core grid (fast, matches the mesh)
    const fi = min(nx - skirt - 0.001, max(skirt, (x + X0) / step + skirt)), fj = min(nz - skirt - 0.001, max(skirt, (z - Z0) / step + skirt));
    const i = floor(fi), j = floor(fj), u = fi - i, v = fj - j, k = j * W + i;
    const h = lerp(lerp(hgt[k], hgt[k + 1], u), lerp(hgt[k + W], hgt[k + W + 1], u), v);
    return h < -0.22 ? -0.22 : h;
  };

  const pos = new Float32Array(W * H * 3), colr = new Float32Array(W * H * 3);
  const c = [0, 0, 0], rim = [0, 0, 0], trod = [0, 0, 0];
  const put = (t, w) => { c[0] += (t[0] - c[0]) * w; c[1] += (t[1] - c[1]) * w; c[2] += (t[2] - c[2]) * w; };
  const sunXZ = hypot(SUN.x, SUN.z), sdx = SUN.x / sunXZ, sdz = SUN.z / sunXZ, rise = SUN.y / sunXZ;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, x = gx[i], z = gz[j];
    let h = hgt[k];
    const g1 = fbm(x / 21, z / 21), g2 = fbm(x / 7 + 3, z / 7 + 1), big = fbm(x / 70 + 13, z / 70 + 5);
    c[0] = col.plain[0]; c[1] = col.plain[1]; c[2] = col.plain[2];
    put(col.warm, sstep(0.35, 0.7, g1)); put(col.apricot, sstep(0.5, 0.8, big) * 0.8);
    // salt desert and its sand rim
    const salt = saltAt(x, z);
    if (salt < 1.6) {
      put(col.sand, (1 - sstep(1.05, 1.6, salt)) * 0.85);
      rim[0] = col.sand[0] * 0.74; rim[1] = col.sand[1] * 0.7; rim[2] = col.sand[2] * 0.66;
      put(rim, (1 - sstep(0.97, 1.06, salt)) * 0.7);                                 // damp clay shore round the pan: a clear outline
      const core = 1 - sstep(0.9, 0.955, salt);
      put(col.salt, core); put(col.saltShade, core * sstep(0.5, 0.8, fbm(x / 26 + 31, z / 26 + 9)) * 0.22);
      if (core > 0) { c[0] *= 1 + 0.07 * core; c[1] *= 1 + 0.07 * core; c[2] *= 1 + 0.05 * core; }
    }
    // green: the Caspian side of the Alborz, the Gorgan plain, and oases round the towns
    const az = alborzZ(x);
    let wet = sstep(1, 14, az - z) * (1 - sstep(-8, 62, x)) * (1 - 0.75 * sstep(-108, -150, z) * sstep(-110, -80, x));
    let oasis = 0, near = 0;
    for (const t of towns) {
      const d = hypot(x - t.x, z - t.z), f = t.city.fertility;
      near = max(near, 1 - sstep(t.R * 1.2 + 6, t.R * 1.2 + 24, d));
      oasis = max(oasis, (1 - sstep(t.R * 1.2 + 3, t.R * 1.2 + 11 + f * 9, d)) * min(1, 0.4 + f * 0.4));
    }
    if (near > 0.01 && salt > 1.1) {                     // trodden, warmer ground round every town, in soft patches
      put(col.apricot, near * 0.34); put(col.warm, near * 0.5 * sstep(0.35, 0.62, fbm(x / 6.5 + 3, z / 6.5 + 8)));
      trod[0] = col.warm[0] * 0.8; trod[1] = col.warm[1] * 0.74; trod[2] = col.warm[2] * 0.66;
      put(trod, near * 0.42 * sstep(0.52, 0.72, fbm(x / 5 + 19, z / 5 + 4)));
    }
    const valley = 0.38 * sstep(60, 110, x) * (1 - sstep(-20, 14, z + (x - 180) * 0.1)) * sstep(-135, -100, z) * (0.5 + g1);
    const green = max(wet, oasis, valley);
    if (green > 0.02) {
      const dry = max(oasis * (0.35 + 0.75 * g1), valley);
      put(col.oasis, min(0.62, dry * 0.95)); put(col.meadow, sstep(0.6, 1.0, dry) * 0.5);
      put(col.meadow, wet * 0.95); put(col.gorgan, wet * sstep(0.3, 0.7, g1 + wet * 0.3));
    }
    // mountains
    if (h > 1.6) {
      const hh = h + (g2 - 0.5) * 3;
      if (wet > 0.3) { put(col.forest, sstep(1.5, 5, hh) * wet); put(col.cypress, sstep(6, 12, hh) * wet * 0.8); }
      else put(col.foot, sstep(1.6, 5, hh));
      put(col.rock, sstep(5, 10.5, hh) * (wet > 0.3 ? sstep(11, 16, hh) : 1));
      put(g1 > 0.5 ? col.deep : col.slate, sstep(10, 15, hh) * 0.85);
      put(col.snow, sstep(21.5, 24, hh + (wet > 0.3 ? 1.5 : 0)));
    }
    const eg = edgeOf(x, z); if (eg > 0) put(mix(col.plain, col.haze, 0.45), eg * 0.9);
    // the Caspian
    const s = seaSdf(x, z);
    if (s < 3 && s > 0) put(col.sand, (1 - s / 3) * 0.7);
    if (s < 1 && h < -0.22) { const dp = sstep(-0.25, -2.4, h); c[0] = lerp(col.shallow[0], col.sea[0], dp); c[1] = lerp(col.shallow[1], col.sea[1], dp); c[2] = lerp(col.shallow[2], col.sea[2], dp); h = -0.22; }
    // baked sun shadow: march towards the sun over the height field
    let sh = 0;
    if (i >= skirt && i <= nx - skirt && j >= skirt && j <= nz - skirt) {
      for (let q = 1; q <= 16; q++) {
        const dd = q * 2.6, hs = heightAt(x + sdx * dd, z + sdz * dd), ray = h + dd * rise + 0.25;
        if (hs > ray) sh = max(sh, min(1, (hs - ray) / (0.5 + dd * 0.14)));
      }
    }
    if (sh > 0) { const w = sh * 0.42; c[0] *= 1 - w * 1.05; c[1] *= 1 - w * 0.92; c[2] *= 1 - w * 0.62; }
    pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
    colr[k * 3] = c[0]; colr[k * 3 + 1] = c[1]; colr[k * 3 + 2] = c[2];
  }
  // Index buffers: the core is cut into 4 x 2 chunks (so a close view draws one or two), the far skirt is one more.
  const CX = 4, CZ = 2, cnx = nx - 2 * skirt, cnz = nz - 2 * skirt, lists = [];
  for (let k = 0; k <= CX * CZ; k++) lists.push([]);
  const all = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * W + i, b = a + 1, d = a + W, e = d + 1;
    const inCore = i >= skirt && i < nx - skirt && j >= skirt && j < nz - skirt;
    const L = inCore ? lists[min(CX - 1, floor((i - skirt) / (cnx / CX))) + CX * min(CZ - 1, floor((j - skirt) / (cnz / CZ)))] : lists[CX * CZ];
    if ((i + j) & 1) { L.push(a, d, b, b, d, e); all.push(a, d, b, b, d, e); } else { L.push(a, d, e, a, e, b); all.push(a, d, e, a, e, b); }
  }
  const posA = new THREE.BufferAttribute(pos, 3), colA = new THREE.BufferAttribute(colr, 3);
  const full = new THREE.BufferGeometry();
  full.setAttribute('position', posA); full.setIndex(all); full.computeVertexNormals();
  const norA = full.getAttribute('normal');
  const geos = lists.map((L, k) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', posA); g.setAttribute('color', colA); g.setAttribute('normal', norA); g.setIndex(new THREE.BufferAttribute(new Uint32Array(L), 1));
    if (k < CX * CZ) {
      const ci = k % CX, cj = (k / CX) | 0, w = (2 * X0) / CX, dpt = (Z1 - Z0) / CZ;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(-X0 + (ci + 0.5) * w, 8, Z0 + (cj + 0.5) * dpt), hypot(w, dpt) / 2 + 22);
    } else g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 3000);
    return g;
  });
  return { geos, heightAt, tris: nx * nz * 2 };
}

// ---- trees of the countryside: cypress (dark, tall) and plane/poplar (round, light), instanced ---------
export function scatterTrees(heightAt, maxCount) {
  const rnd = rng(77123), list = [];          // [x, z, scale, kind(0 cypress,1 round), tint]
  const ok = (x, z) => {
    if (roadDist(x, z) < 1.6) return false;
    for (const t of towns) if (insideTown(t, x, z, 9.5)) return false;
    return heightAt(x, z) > -0.1;
  };
  const tryAdd = (x, z, s, kind) => { if (ok(x, z)) list.push(x, z, s, kind, 0.8 + rnd() * 0.4); };
  // Caspian forest: dense on the wet side of the Alborz
  for (let i = 0; i < maxCount * 3 && list.length < maxCount * 5 * 0.42; i++) {
    const x = -330 + rnd() * 380, z = -150 + rnd() * 170, az = alborzZ(x);
    const wet = sstep(1, 14, az - z) * (1 - sstep(-8, 62, x));
    const h = heightAt(x, z);
    if (wet > 0.35 && h < 13 && rnd() < wet * (h > 1 ? 1 : 0.5)) tryAdd(x, z, 1.0 + rnd() * 0.8, rnd() < 0.3 ? 0 : 1);
  }
  // orchards and poplar lines round every town, along roads near towns
  for (const t of towns) {
    const n = Math.round(26 * t.city.fertility * (t.tier === 3 ? 1.5 : 1));
    for (let i = 0; i < n * 4; i++) {
      const a = rnd() * Math.PI * 2, d = t.R * 1.25 + 9.5 + rnd() * rnd() * 16;
      const x = t.x + cos(a) * d, z = t.z + sin(a) * d;
      if (fbm(x / 9 + 40, z / 9 + 40) > 0.52) tryAdd(x, z, 0.75 + rnd() * 0.5, rnd() < 0.4 ? 0 : 1);
    }
  }
  // junipers on dry foothills, tamarisk dots on the plain
  for (let i = 0; i < maxCount * 2 && list.length < maxCount * 5; i++) {
    const x = -320 + rnd() * 640, z = -165 + rnd() * 310, h = heightAt(x, z);
    if (saltAt(x, z) < 1.3) continue;
    if (h > 2 && h < 9 ? rnd() < 0.5 : fbm(x / 16 + 7, z / 16 + 7) > 0.6 && rnd() < 0.5) tryAdd(x, z, 0.7 + rnd() * 0.5, h > 2 ? 0 : 1);
  }
  // shuffle so that any prefix (lower quality) is spread evenly
  const n = list.length / 5, order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = floor(rnd() * (i + 1)); const t = order[i]; order[i] = order[j]; order[j] = t; }
  return { list, order, n };
}

export function treeGeometry(kind) {
  const t = kind === 0 ? T.cyp4 : T.round5, n = t.n;
  const pos = new Float32Array(n * 3), colr = new Float32Array(n * 3);
  const dark = kind === 0 ? rgb(PAL.cypress) : rgb(PAL.plane), light = kind === 0 ? rgb(PAL.cypressLight) : rgb(PAL.planeLight), trunk = rgb(PAL.timber);
  for (let i = 0; i < n; i++) {
    const y = t.pos[i * 3 + 1];
    pos[i * 3] = t.pos[i * 3] * (kind === 0 ? 0.42 : 0.95); pos[i * 3 + 1] = y * (kind === 0 ? 1.5 : 1); pos[i * 3 + 2] = t.pos[i * 3 + 2] * (kind === 0 ? 0.42 : 0.95);
    const cc = kind === 1 && y < 0.01 ? trunk : mix(dark, light, sstep(0.1, 1, y));
    colr[i * 3] = cc[0]; colr[i * 3 + 1] = cc[1]; colr[i * 3 + 2] = cc[2];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(colr, 3));
  g.computeVertexNormals();
  return g;
}
// Faint polygon crust on the salt pan: the edges of a jittered honeycomb, kept where both ends lie on salt.
export function saltLines(heightAt) {
  const S = 8.5, out = [], hx = S * 1.5, hz = S * 0.866;
  const jit = (x, z) => { const a = hash2(Math.round(x * 3.1), Math.round(z * 3.1)), b = hash2(Math.round(z * 2.7) + 91, Math.round(x * 2.7) + 17); return [x + (a - 0.5) * S * 0.7, z + (b - 0.5) * S * 0.7]; };
  const ok = (x, z) => x > -300 && x < 300 && z < 150 && saltAt(x, z) < 0.89;
  const seg = (a, b) => { const p = jit(a[0], a[1]), q = jit(b[0], b[1]); if (!ok(p[0], p[1]) || !ok(q[0], q[1])) return; out.push(p[0], heightAt(p[0], p[1]) + 0.09, p[1], q[0], heightAt(q[0], q[1]) + 0.09, q[1]); };
  for (let j = -2; j < 40; j++) for (let i = -24; i < 26; i++) {
    const cx = i * hx * 2 + (j & 1 ? hx : 0), cz = -10 + j * hz;            // every hexagon corner pair once
    const A = [cx - S, cz], Bp = [cx - S / 2, cz + hz], Cp = [cx + S / 2, cz + hz], Dp = [cx - S / 2, cz - hz];
    seg(A, Bp); seg(Bp, Cp); seg(A, Dp);
  }
  return new Float32Array(out);
}
export { roadById };
