// Towns as small composed places. One merged mesh per town, rebuilt only when that town's state changes.
// Plan of every government town (town frame: +x east, +z south = towards the camera), a 3 x 3 of blocks:
//     houses + garden |  governor / Arg (rose tile)  | houses + garden
//     mosque          |  maidan with its pool        | barracks yard, parade ground
//     granary domes   |  bazaar arcade to the gate   | houses
// Fields with their qanat lie outside one or two walls only. A town the government does not hold is seen
// from afar: wall, gates, banners and a veiled roofscape (view/index adds a drifting haze over it).
import { PAL, SIDE } from '../palette.js';
import { Builder, T, rgb, mix, mul, rng } from './builder.js';
import { wallR } from './layout.js';

const C = k => rgb(PAL[k]);
const K = {};
for (const k in PAL) K[k] = C(k);
const SIDEC = { gov: K.gov, rebel: K.rebel, khan: K.khan };
const GROUND = mix(K.plainWarm, K.adobeLight, 0.55), STREET = mix(K.roadImproved, K.adobeLight, 0.4), PAVE = mix(K.plaster, K.apricot, 0.25);
const GARDEN = mix(K.fieldDark, K.cypress, 0.35), HAZE = K.haze;
export const ACCENT = { bazaar: PAL.saffron, farm: PAL.fieldGreen, granary: PAL.mudWhite, barracks: PAL.indigo };
const { PI, cos, sin, atan2, hypot, round, max, min, abs } = Math;

// ---- small parts ---------------------------------------------------------------------------------------
export function flag(B, side, x, y, z, s, ry = 0) {            // cloth only; shape says whose it is
  const t = side === 'gov' ? T.flagGov : side === 'khan' ? T.flagKhan : T.flagRebel;
  B.add(t, x, y, z, s, s * 0.62, 1, ry, SIDEC[side] || K.rebel);
  if (side === 'gov') B.add(T.box, x + cos(ry) * s * 0.32, y + s * 0.2, z - sin(ry) * s * 0.32, s * 0.2, s * 0.2, 0.05, ry, K.gold, K.gold);
}
function pole(B, x, z, h, col = K.timber, w = 0.055) { B.add(T.box, x, 0, z, w, h, w, 0, col, col); B.add(T.cyl6, x, h, z, w * 2.2, w * 2.2, w * 2.2, 0, K.gold, K.goldLight); }
function banner(B, side, x, z, h, s) { pole(B, x, z, h); flag(B, side, x + 0.03, h - s * 0.66, z, s, 0.25); }
// The tall hanging standard that names a working building by colour.
function standard(B, x, z, h, col) {
  pole(B, x, z, h, K.timber, 0.06);
  B.add(T.box, x, h - 0.12, z, 0.62, 0.045, 0.045, 0, K.timber, K.timber);
  B.add(T.pennon, x - 0.26, h - 1.0, z + 0.04, 0.52, 0.86, 1, 0, col);
  B.add(T.pennon, x - 0.2, h - 0.9, z + 0.05, 0.4, 0.1, 1, 0, K.gold);
}
function tree(B, x, z, s, kind, rnd) {
  const j = 0.88 + (rnd ? rnd() * 0.24 : 0.1);
  if (kind === 0) B.add(T.cypress, x, 0, z, 0.42 * s, 1.55 * s * j, 0.42 * s, 0, mul(K.cypress, 0.82), null), B.add(T.cypress, x, 0.5 * s, z, 0.3 * s, 1.1 * s * j, 0.3 * s, 0.6, K.cypressLight);
  else if (kind === 2) B.add(T.poplar, x, 0, z, 0.5 * s, 1.7 * s * j, 0.5 * s, 0, K.poplar);
  else { B.add(T.box, x, 0, z, 0.1 * s, 0.4 * s, 0.1 * s, 0, K.timber, K.timber); B.add(T.round, x, 0.05 * s, z, 0.95 * s, 1.0 * s * j, 0.95 * s, (rnd ? rnd() : 0) * 3, K.plane, null); B.add(T.domeLo, x + 0.08 * s, 0.62 * s, z - 0.05 * s, 0.6 * s, 0.42 * s, 0.6 * s, 1, K.planeLight); }
}
function stakes(B, x, z, w, d) {                                  // an empty plot waiting for its building
  B.rect(x, z, w, d, 0, 0.065, mix(GROUND, K.adobeLight, 0.5));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add(T.box, x + sx * w / 2, 0, z + sz * d / 2, 0.07, 0.3, 0.07, 0, K.timber, K.timber);
}
function scaffold(B, x, z, w, d, h) {
  const t = K.timber;
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) B.add(T.box, x + sx * w / 2, 0, z + sz * d / 2, 0.06, h, 0.06, 0, t, t);
  for (const y of [h * 0.5, h * 0.95]) for (const sz of [-1, 1]) B.add(T.box, x, y, z + sz * d / 2, w + 0.1, 0.05, 0.05, 0, t, t);
  for (const sx of [-1, 1]) B.add(T.box, x + sx * w / 2, h * 0.95, z, 0.05, 0.05, d + 0.1, 0, t, t);
  B.add(T.box, x - w / 2, 0, z, 0.07, h * 1.7, 0.07, 0, t, t, 0.45, 0);                       // crane jib
  B.add(T.box, x - w / 2 + h * 1.7 * 0.45, h * 1.0, z, 0.03, h * 0.7, 0.03, 0, K.ink, K.ink);
  B.add(T.box, x + w * 0.2, 0, z + d / 2 + 0.3, 0.5, 0.22, 0.35, 0.3, K.adobe, K.adobeLight);   // pile of bricks
}
const HOUSE = [[K.adobe, K.adobeLight], [mix(K.adobe, K.apricot, 0.5), K.plaster], [mix(K.adobe, K.adobeDark, 0.4), K.adobeLight], [K.adobeLight, K.plaster]];
function house(B, x, z, ry, rnd, big) {
  const [wall, roof] = HOUSE[(rnd() * HOUSE.length) | 0];
  const w = 0.62 + rnd() * 0.22, d = 0.58 + rnd() * 0.2, h = 0.36 + rnd() * 0.2 + (big ? 0.08 : 0);
  B.add(T.box, x, 0, z, w, h, d, ry, wall, roof);
  const r = rnd(), c = cos(ry), s = sin(ry), ox = w * 0.18, oz = d * 0.14;
  if (r < 0.3) B.add(T.box, x + ox * c + oz * s, h, z - ox * s + oz * c, w * 0.55, 0.3, d * 0.62, ry, wall, roof);
  else if (r < 0.42) B.add(T.domeLo, x, h, z, min(w, d) * 0.78, 0.3, min(w, d) * 0.78, ry, roof);
  else if (r < 0.52) B.add(T.taper4, x - ox * c, h, z + ox * s, 0.2, 0.52, 0.2, ry, K.adobeDark, K.roofEdge);       // badgir
  B.add(T.box, x + (d * 0.5) * s, 0, z + (d * 0.5) * c, 0.13, h * 0.55, 0.04, ry, K.timber, K.timber);              // door
}
function cluster(B, cx, cz, cols, rows, rnd, ry = 0) {
  const px = 0.95, pz = 1.0, lane = 0.5, c = cos(ry), s = sin(ry);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const u = (i - (cols - 1) / 2) * px + (rnd() - 0.5) * 0.1, v = (j - (rows - 1) / 2) * pz + (j >= rows / 2 ? lane / 2 : -lane / 2) + (rnd() - 0.5) * 0.08;
    const x = cx + u * c + v * s, z = cz - u * s + v * c;
    if (rnd() < 0.13) { tree(B, x, z, 0.62 + rnd() * 0.2, rnd() < 0.4 ? 0 : 1, rnd); continue; }
    house(B, x, z, ry + (j >= rows / 2 ? 0 : PI), rnd, false);
  }
}
function garden(B, x, z, w, d, rnd, dense = 1) {
  B.rect(x, z, w, d, 0, 0.075, GARDEN);
  const wl = K.adobeLight;
  B.add(T.box, x, 0, z - d / 2, w, 0.16, 0.08, 0, wl, K.plaster); B.add(T.box, x, 0, z + d / 2, w, 0.16, 0.08, 0, wl, K.plaster);
  B.add(T.box, x - w / 2, 0, z, 0.08, 0.16, d, 0, wl, K.plaster); B.add(T.box, x + w / 2, 0, z, 0.08, 0.16, d, 0, wl, K.plaster);
  const nx = max(1, round((w - 0.5) / 0.85 * dense)), nz = max(1, round((d - 0.5) / 0.85 * dense));
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const tx = x - w / 2 + (i + 0.5) * (w / nx), tz = z - d / 2 + (j + 0.5) * (d / nz);
    tree(B, tx, tz, 0.72 + rnd() * 0.25, (i + j) % 3 === 0 ? 0 : 1, rnd);
  }
}

// ---- the working buildings (each: own silhouette, own accent colour) -----------------------------------
export function bazaarBays(t, lvl) { return [[0, 0, 0, 0], [0, 2, 4, 5], [0, 3, 5, 7], [0, 4, 7, 10]][t.tier][lvl] || 0; }
function bazaar(B, t, lvl, building, out) {
  const R = t.R, z0 = 0.17 * R, bay = 0.84, n = bazaarBays(t, lvl);
  out.bazaar = [1.25, 2.5, z0 + max(1, n) * bay * 0.5];
  if (!n) { stakes(B, 0, z0 + 1.0, 1.9, 1.7); B.add(T.box, -0.6, 0, z0 + 0.8, 0.5, 0.26, 0.4, 0, K.adobe, K.saffron); B.add(T.box, 0.62, 0, z0 + 1.2, 0.5, 0.26, 0.4, 0, K.adobe, K.saffron); }
  for (let i = 0; i < n; i++) {
    const z = z0 + (i + 0.5) * bay;
    for (const s of [-1, 1]) {
      B.add(T.box, s * 0.6, 0, z, 0.5, 0.42, bay, 0, K.adobeLight, K.roofEdge);
      if (lvl >= 2) B.add(T.box, s * 0.97, 0.27, z, 0.34, 0.035, bay * 0.74, 0, K.saffron, i % 3 === 1 ? K.goldLight : K.saffron);       // awnings come with level 2
    }
    B.add(T.vault, 0, 0.4, z, 0.78, 0.3, bay + 0.02, 0, mix(K.adobe, K.apricot, 0.4));
    if (i % 2 === 0) B.add(T.domeLo, 0, 0.62, z, 0.42, 0.26, 0.42, 0, K.plaster);
  }
  if (n) {                                                                   // portals at both ends
    for (const z of [z0 - 0.06, z0 + n * bay + 0.06]) { B.add(T.box, 0, 0, z, 1.0, 0.86, 0.14, 0, K.plaster, K.saffron); B.add(T.box, 0, 0, z, 0.42, 0.56, 0.18, 0, K.ink, K.ink); }
  }
  if (lvl >= 3) {                                                            // chaharsu dome and a caravanserai court
    const zc = z0 + round(n / 2) * bay;
    B.add(T.cyl8, 0, 0.4, zc, 1.0, 0.36, 1.0, 0, K.adobeLight, K.plaster); B.add(T.dome, 0, 0.74, zc, 0.96, 0.7, 0.96, 0, K.plaster); B.add(T.cyl6, 0, 1.46, zc, 0.1, 0.16, 0.1, 0, K.saffron, K.saffron);
    const cx = 2.5, cz = zc, w = 2.3;
    B.rect(cx, cz, w, w, 0, 0.07, PAVE);
    for (const [dx, dz, sx, sz] of [[0, -1, w, 0.5], [0, 1, w, 0.5], [-1, 0, 0.5, w], [1, 0, 0.5, w]]) B.add(T.box, cx + dx * (w / 2 - 0.25), 0, cz + dz * (w / 2 - 0.25), sx, 0.46, sz, 0, K.adobeLight, K.roofEdge);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add(T.domeLo, cx + sx * (w / 2 - 0.25), 0.46, cz + sz * (w / 2 - 0.25), 0.44, 0.26, 0.44, 0, K.plaster);
    B.add(T.box, cx, 0.07, cz, 0.5, 0.03, 0.5, 0, K.pool, K.pool);
    B.add(T.box, cx - w / 2 + 0.25, 0, cz, 0.56, 0.6, 0.5, 0, K.plaster, K.saffron);
  }
  if (building) scaffold(B, 0, z0 + (n + 0.6) * bay, 1.7, 1.2, 0.7);
  if (n || building) standard(B, out.bazaar[0], out.bazaar[2], out.bazaar[1], K.saffron);
}
function granary(B, t, lvl, building, out) {
  const R = t.R, x = -0.6 * R, z = 0.46 * R, n = [0, 1, 3, 5][lvl] || 0, w = 1.5 + 0.55 * max(1, (n + 1) / 2), d = 2.1;
  out.granary = [x + w / 2 + 0.25, 2.3, z - d / 2 + 0.1];
  if (!n) stakes(B, x, z, 1.8, 1.6);
  else {
    B.rect(x, z, w, d, 0, 0.07, mix(GROUND, K.mudWhite, 0.45));
    const wl = mix(K.mudWhite, K.adobe, 0.35);
    B.add(T.box, x, 0, z - d / 2, w, 0.2, 0.1, 0, wl, K.mudWhite); B.add(T.box, x - w / 2, 0, z, 0.1, 0.2, d, 0, wl, K.mudWhite); B.add(T.box, x + w / 2, 0, z, 0.1, 0.2, d, 0, wl, K.mudWhite);
    for (let i = 0; i < n; i++) {
      const cx = n === 1 ? x : x + (((i / 2) | 0) - ((n + 1) / 2 - 1) / 2) * 0.98, cz = n === 1 ? z - 0.05 : z + (i % 2 ? 0.48 : -0.5);
      B.add(T.hive, cx, 0, cz, 0.9, 0.82, 0.9, i * 0.7, K.mudWhite);
      B.add(T.box, cx, 0, cz + 0.42, 0.14, 0.26, 0.06, 0, K.timber, K.timber);
    }
    for (let i = 0; i < 2 + lvl; i++) B.add(T.box, x - w / 2 + 0.35 + i * 0.27, 0, z + d / 2 - 0.02, 0.2, 0.16, 0.24, 0.3 * i, K.wheat, K.wheat);       // sacks
  }
  if (building) scaffold(B, x + (n ? w / 2 + 0.6 : 0), z, 1.2, 1.3, 0.8);
  if (n || building) standard(B, out.granary[0], out.granary[2], out.granary[1], K.mudWhite);
}
function barracks(B, t, lvl, building, side, out) {
  const R = t.R, x = 0.6 * R, z = -0.12 * R, s = [0, 2.1, 2.7, 3.3][lvl] * (t.tier === 1 ? 0.9 : 1);
  out.barracks = [x - max(s, 1.6) / 2 - 0.3, 2.4, z + max(s, 1.6) / 2];
  if (!lvl) stakes(B, x, z, 1.8, 1.6);
  else {
    B.rect(x, z, s, s, 0, 0.07, mix(GROUND, K.slate, 0.22));
    const wl = mix(K.adobeDark, K.slate, 0.25), top = K.adobe;
    B.add(T.box, x, 0, z - s / 2, s, 0.3, 0.12, 0, wl, top); B.add(T.box, x - s / 2, 0, z, 0.12, 0.3, s, 0, wl, top); B.add(T.box, x + s / 2, 0, z, 0.12, 0.3, s, 0, wl, top);
    for (const sx of [-1, 1]) B.add(T.box, x + sx * (s / 4 + 0.25), 0, z + s / 2, s / 2 - 0.5, 0.3, 0.12, 0, wl, top);
    for (const sx of [-1, 1]) B.add(T.taper4, x + sx * 0.4, 0, z + s / 2, 0.26, 0.6, 0.26, 0, wl, K.indigo);                  // gate posts
    const cols = lvl + 1, rows = lvl >= 2 ? 2 : 1;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) B.add(T.tent, x - s / 2 + 0.55 + i * ((s - 1.1) / max(1, cols - 1)), 0, z + 0.1 + j * 0.72 - (rows - 1) * 0.1, 0.5, 0.38, 0.6, 0, K.indigo);
    if (lvl >= 2) {                                                                                                            // long hall and a flag tower
      B.add(T.box, x, 0, z - s / 2 + 0.42, s - 0.5, 0.42, 0.5, 0, K.adobeLight, K.indigo);
      B.add(T.taper4, x + s / 2 - 0.1, 0, z - s / 2 + 0.1, 0.56, 1.25, 0.56, 0, wl, K.indigo); banner(B, side, x + s / 2 - 0.1, z - s / 2 + 0.1, 2.5, 0.6);
    }
    if (lvl >= 3) {                                                                                                            // gun park and stables outside the east wall
      for (const k of [0, 1, 2]) gun(B, x + s / 2 - 0.55, z + 0.1 + k * 0.45, -PI / 2);
      const sx = x + s / 2 + 0.55;
      B.add(T.box, sx, 0.34, z, 0.7, 0.06, s * 0.8, 0, K.timber, K.indigo);
      for (let i = 0; i < 5; i++) { const hz = z - s * 0.32 + i * (s * 0.16); B.add(T.box, sx, 0, hz, 0.3, 0.2, 0.1, 0, mul(K.timber, 0.8 + (i % 2) * 0.25), K.timber); B.add(T.box, sx - 0.33, 0, hz + s * 0.08, 0.04, 0.34, 0.04, 0, K.timber, K.timber); }
    }
    banner(B, side, x, z + s / 2 - 0.45, 2.3, 0.85);
  }
  if (building) scaffold(B, x + (lvl ? 0 : 0), z - (lvl ? s / 2 + 0.7 : 0), 1.4, 1.0, 0.7);
  if (lvl || building) standard(B, out.barracks[0], out.barracks[2], out.barracks[1], K.indigo);
}
export function gun(B, x, z, ry) {
  const c = cos(ry), s = sin(ry), br = mix(K.gold, K.ink, 0.6);
  B.add(T.box, x, 0.1, z, 0.07, 0.07, 0.36, ry, br, br, 0.9 * s, 0.9 * c);
  for (const k of [-1, 1]) B.add(T.box, x + k * 0.09 * c, 0, z - k * 0.09 * s, 0.03, 0.18, 0.18, ry, K.timber, K.timber);
}
// Plots of the farm: returns their rectangles so the farmers know where to stand.
export function fieldPlots(t, lvl) {
  const plots = [], sides = t.fields.length > 1 && lvl < 2 ? [t.fields[0]] : t.fields;
  sides.forEach((a, si) => {
    const l = si ? lvl - 1 : lvl, rows = [1, 2, 3, 4][l], cols = [2, 3, 4, 5][l];
    const pw = 1.95, pd = 1.3, gap = 0.2, r0 = wallR(t, a) + 1.7;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const u = r0 + (j + 0.5) * (pd + gap), v = (i - (cols - 1) / 2) * (pw + gap);
      plots.push({ a, u, v, w: pd, d: pw, kind: lvl === 0 ? 2 : (i + j) % 2, x: cos(a) * u - sin(a) * v, z: sin(a) * u + cos(a) * v });
    }
    plots.push({ a, edge: true, u0: r0, u1: r0 + rows * (pd + gap), v0: -(cols / 2) * (pw + gap), v1: (cols / 2) * (pw + gap) });
  });
  return plots;
}
function fields(B, t, lvl, building, out) {
  const plots = fieldPlots(t, lvl), rnd = rng(t.seed + 5);
  for (const p of plots) {
    B.sub(0, 0, -p.a);
    if (p.edge) {
      const { u0, u1, v0, v1 } = p, qa = t.qanat - p.a, up = sin(qa) >= 0, vq = up ? v1 + 0.25 : v0 - 0.25, vo = up ? v0 - 0.45 : v1 + 0.45;
      if (lvl > 0) {
        B.rect(u0 - 0.3, (v0 + v1) / 2, 0.2, v1 - v0 + 0.5, 0, 0.06, K.river);                                  // channel between wall and plots
        B.rect((u0 + u1) / 2 - 0.15, vq, u1 - u0 + 0.3, 0.18, 0, 0.06, K.river);
        for (let u = u0 + 0.4; u < u1; u += 1.05) tree(B, u, vo, 0.78 + rnd() * 0.2, 2, rnd);                   // poplar lines
        for (let v = v0 + 0.5; v < v1; v += 1.05) tree(B, u1 + 0.42, v, 0.78 + rnd() * 0.2, 2, rnd);
      }
      // qanat: a line of well mounds coming down from the hills to the head of the channel
      let dx = cos(qa) + 0.45, dz = sin(qa); const dl = hypot(dx, dz) || 1; dx /= dl; dz /= dl;
      const n = 5 + lvl * 2;
      for (let i = 1; i <= n; i++) {
        const x = u0 - 0.3 + dx * i * 1.45, z = vq + dz * i * 1.45;
        B.add(T.cone6, x, 0, z, 0.62, 0.17, 0.62, i, mix(K.mudWhite, K.sand, 0.4)); B.add(T.cyl6, x, 0.12, z, 0.2, 0.06, 0.2, 0, K.ink, K.ink);
      }
      if (p === plots.find(q => q.edge)) {
        const fu = u0 - 0.35, fv = vo;
        out.farm = [cos(p.a) * fu - sin(p.a) * fv, 2.2, sin(p.a) * fu + cos(p.a) * fv];
        if (building) scaffold(B, u1 + 0.9, 0, 1.2, 1.4, 0.5);
      }
      continue;
    }
    const a = p.kind === 2 ? K.fallow : p.kind ? K.wheat : K.fieldGreen, b = p.kind === 2 ? mix(K.fallow, K.adobeDark, 0.3) : p.kind ? mix(K.wheat, K.saffron, 0.35) : K.fieldDark;
    B.rect(p.u, p.v, p.w, p.d, 0, 0.06, a);
    for (let k = 0; k < 3; k++) B.rect(p.u - p.w / 2 + (k + 0.5) * (p.w / 3) + 0.08, p.v, p.w / 7, p.d - 0.12, 0, 0.075, b);
  }
  B.sub(0, 0, 0);
  if ((lvl || building) && out.farm) standard(B, out.farm[0], out.farm[2], out.farm[1], K.fieldGreen);
}

// ---- civic landmarks ----------------------------------------------------------------------------------
function mosque(B, t, x, z, m, veil) {
  const tq = veil ? mix(K.turquoise, HAZE, 0.45) : K.turquoise, td = veil ? mix(K.turquoiseDeep, HAZE, 0.45) : K.turquoiseDeep, pl = veil ? mix(K.plaster, HAZE, 0.5) : K.plaster;
  if (!veil) B.rect(x, z, 2.7 * m, 2.3 * m, 0, 0.07, PAVE);
  B.add(T.box, x - 0.45 * m, 0, z, 1.5 * m, 0.62 * m, 1.7 * m, 0, pl, veil ? pl : K.adobeLight);
  B.add(T.cyl8, x - 0.45 * m, 0.62 * m, z, 1.02 * m, 0.24 * m, 1.02 * m, 0, td, td);
  B.add(T.dome, x - 0.45 * m, 0.86 * m, z, 1.06 * m, 0.92 * m, 1.06 * m, 0, tq);
  B.add(T.cyl6, x - 0.45 * m, 1.84 * m, z, 0.07, 0.2, 0.07, 0, K.gold, K.gold);
  if (veil) return;
  B.add(T.box, x + 0.42 * m, 0, z, 0.26 * m, 1.02 * m, 0.95 * m, 0, K.plaster, tq);                 // iwan portal facing the maidan
  B.add(T.box, x + 0.47 * m, 0, z, 0.2 * m, 0.7 * m, 0.45 * m, 0, td, td);
  if (t.tier >= 2) for (const s of [-1, 1]) { B.add(T.cyl6, x + 0.42 * m, 0, z + s * 0.62 * m, 0.17, 1.75 * m, 0.17, 0, K.plaster, tq); B.add(T.cone6, x + 0.42 * m, 1.75 * m, z + s * 0.62 * m, 0.2, 0.24, 0.2, 0, tq); }
  B.add(T.box, x + 1.0 * m, 0.07, z, 0.3 * m, 0.03, 0.3 * m, 0, K.pool, K.pool);
}
function shrine(B, t, x, z, veil) {
  const g = veil ? mix(K.gold, HAZE, 0.25) : K.gold, gl = veil ? mix(K.goldLight, HAZE, 0.25) : K.goldLight, pl = veil ? mix(K.plaster, HAZE, 0.45) : K.plaster;
  const tq = veil ? mix(K.turquoise, HAZE, 0.4) : K.turquoise;
  if (!veil) {
    B.rect(x, z, 5.0, 4.2, 0, 0.07, PAVE);
    for (const [dx, dz, sx, sz] of [[0, -1, 5.0, 0.4], [0, 1, 5.0, 0.4], [-1, 0, 0.4, 4.2]]) B.add(T.box, x + dx * 2.3, 0, z + dz * 1.9, sx, 0.42, sz, 0, K.plaster, tq);
    B.add(T.box, x + 1.1, 0.07, z, 0.9, 0.03, 0.5, 0, K.pool, K.pool);
  }
  B.add(T.box, x - 0.5, 0, z - 0.2, 1.9, 0.8, 1.9, 0, pl, pl);
  B.add(T.cyl8, x - 0.5, 0.8, z - 0.2, 1.36, 0.5, 1.36, 0, gl, gl);
  B.add(T.dome, x - 0.5, 1.3, z - 0.2, 1.46, 1.3, 1.46, 0, g);
  B.add(T.cyl6, x - 0.5, 2.68, z - 0.2, 0.08, 0.3, 0.08, 0, gl, gl);
  for (const s of [-1, 1]) { B.add(T.cyl6, x + 0.62, 0, z - 0.2 + s * 0.85, 0.2, 2.5, 0.2, 0, pl, gl); B.add(T.cyl6, x + 0.62, 2.5, z - 0.2 + s * 0.85, 0.3, 0.12, 0.3, 0, gl, gl); B.add(T.domeLo, x + 0.62, 2.62, z - 0.2 + s * 0.85, 0.22, 0.26, 0.22, 0, g); }
  B.add(T.box, x + 0.55, 0, z - 0.2, 0.3, 1.25, 1.2, 0, pl, tq); B.add(T.box, x + 0.62, 0, z - 0.2, 0.2, 0.9, 0.6, 0, veil ? tq : K.turquoiseDeep, tq);
  B.add(T.cyl8, x - 1.3, 0.4, z + 1.3, 1.0, 0.25, 1.0, 0, pl, pl); B.add(T.dome, x - 1.3, 0.62, z + 1.3, 1.05, 0.85, 1.05, 0, tq);          // Goharshad
  if (!veil) B.add(T.box, x - 1.3, 0, z + 1.3, 1.3, 0.42, 1.3, 0, K.plaster, K.adobeLight);
}
function palace(B, t, side, rnd) {
  const R = t.R, arg = t.special === 'arg', w = arg ? 0.56 * R : 0.4 * R, d = arg ? 0.42 * R : 0.3 * R, x = 0, z = -0.56 * R - (arg ? 0.02 * R : 0);
  const pl = K.plaster, h = arg ? 0.52 : 0.4;
  B.rect(x, z, w, d, 0, 0.07, mix(K.meadow, K.fieldDark, 0.5));
  const wallRun = (cx, cz, sx, sz) => { B.add(T.box, cx, 0, cz, sx, h, sz, 0, pl, K.adobeLight); B.add(T.box, cx, h * 0.62, cz, sx + 0.03, h * 0.2, sz + 0.03, 0, K.rose, K.rose); };
  wallRun(x, z - d / 2, w, 0.14); wallRun(x - w / 2, z, 0.14, d); wallRun(x + w / 2, z, 0.14, d);
  for (const s of [-1, 1]) wallRun(x + s * (w / 4 + 0.3), z + d / 2, w / 2 - 0.6, 0.14);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add(T.taper4, x + sx * w / 2, 0, z + sz * d / 2, 0.36, h + 0.22, 0.36, 0, pl, K.roseDeep);
  for (const s of [-1, 1]) { B.add(T.box, x + s * 0.42, 0, z + d / 2, 0.24, h + 0.38, 0.24, 0, pl, K.rose); }                // gate towards the maidan
  B.add(T.box, x, h + 0.1, z + d / 2, 0.84, 0.16, 0.2, 0, K.rose, K.roseDeep);
  // the hall at the north end, long pool on the axis, cypress rows
  const hw = w * 0.62, hz = z - d / 2 + (arg ? 0.75 : 0.55), hh = arg ? 0.8 : 0.6;
  B.add(T.box, x, 0, hz, hw, hh, arg ? 0.95 : 0.7, 0, pl, K.adobeLight);
  B.add(T.box, x, hh * 0.68, hz, hw + 0.04, hh * 0.16, (arg ? 0.95 : 0.7) + 0.04, 0, K.rose, K.rose);
  B.add(T.box, x, hh, hz + 0.05, hw * 0.5, 0.1, 1.2 * (arg ? 1 : 0.7), 0, K.plaster, K.roseDeep);                           // talar roof
  for (const k of [-1, -0.33, 0.33, 1]) B.add(T.box, x + k * hw * 0.22, 0, hz + (arg ? 0.62 : 0.42), 0.06, hh, 0.06, 0, K.plaster, K.plaster);
  if (arg) for (const s of [-1, 1]) { B.add(T.box, x + s * (hw / 2 - 0.05), 0, hz, 0.56, 1.5, 0.56, 0, pl, K.rose); B.add(T.box, x + s * (hw / 2 - 0.05), 1.02, hz, 0.6, 0.14, 0.6, 0, K.rose, K.rose); B.add(T.domeLo, x + s * (hw / 2 - 0.05), 1.5, hz, 0.46, 0.34, 0.46, 0, K.turquoise); }
  const pz0 = hz + (arg ? 1.3 : 0.9), pz1 = z + d / 2 - 0.5;
  if (pz1 - pz0 > 0.6) {
    B.add(T.box, x, 0.07, (pz0 + pz1) / 2, 0.62, 0.035, pz1 - pz0, 0, K.plaster, K.plaster); B.add(T.box, x, 0.08, (pz0 + pz1) / 2, 0.42, 0.035, pz1 - pz0 - 0.2, 0, K.pool, K.pool);
    for (let zz = pz0 + 0.1; zz <= pz1; zz += 0.72) for (const s of [-1, 1]) tree(B, x + s * 0.85, zz, 0.7, 0, rnd);
    if (arg) for (let zz = pz0 + 0.3; zz <= pz1; zz += 1.1) for (const s of [-1, 1]) { tree(B, x + s * 2.1, zz, 0.75, 1, rnd); B.rect(x + s * 1.5, zz, 0.5, 0.6, 0, 0.08, K.blossom); }
  }
  banner(B, side, x + hw / 2 + 0.2, hz + 0.6, arg ? 2.6 : 2.0, arg ? 1.0 : 0.8);
}

// ---- wall ----------------------------------------------------------------------------------------------
function wallRing(B, t, side, veil) {
  const N = [0, 28, 36, 48][t.tier], hW = t.walls ? 0.5 + 0.17 * t.walls : 0.28, th = 0.24 + 0.05 * t.walls;
  const wc = veil ? mix(K.wallCity, HAZE, 0.2) : K.wallCity, wt = veil ? mix(K.wallTop, HAZE, 0.2) : K.wallTop;
  // vertices: an even ring, with the gates put in at their exact angles
  const TAU = PI * 2, step = TAU / N, angs = [];
  const gs = t.gates.map(g => ({ g, a: ((g.a % TAU) + TAU) % TAU }));
  for (let i = 0; i < N; i++) { const a = i * step; if (!gs.some(q => abs(atan2(sin(a - q.a), cos(a - q.a))) < step * 0.62)) angs.push({ a, i }); }
  for (const q of gs) angs.push({ a: q.a, gate: q.g });
  angs.sort((p, q) => p.a - q.a);
  const M = angs.length, pt = k => { const a = angs[((k % M) + M) % M].a, r = wallR(t, a); return [cos(a) * r, sin(a) * r]; };
  for (let k = 0; k < M; k++) {
    const [x0, z0] = pt(k), [x1, z1] = pt(k + 1), dx = x1 - x0, dz = z1 - z0, ry = atan2(-dz, dx), v = angs[k];
    if (!(t.walls === 0 && k % 4 === 3)) B.add(T.box, (x0 + x1) / 2, 0, (z0 + z1) / 2, hypot(dx, dz) + 0.04, hW, th, ry, wc, wt);
    if (v.gate) {
      const [xp, zp] = pt(k - 1), tx = x1 - xp, tz = z1 - zp, tl = hypot(tx, tz), ux = tx / tl, uz = tz / tl, gy = atan2(-uz, ux);
      for (const s of [-1, 1]) B.add(T.taper4, x0 + s * ux * 0.5, 0, z0 + s * uz * 0.5, 0.46, hW + 0.5, 0.46, gy, wc, wt);
      B.add(T.box, x0, hW * 0.8, z0, 1.0, 0.3, th + 0.14, gy, wc, veil ? wt : K.turquoise);
      B.add(T.box, x0, 0, z0, 0.5, hW * 0.8, th + 0.2, gy, K.ink, K.ink);
      banner(B, side, x0 - ux * 0.5, z0 - uz * 0.5, hW + 1.75, 0.8);
    } else if (v.i % 4 === 0 && t.walls > 0) {
      B.add(T.cyl8, x0, 0, z0, 0.62, hW + 0.24, 0.62, 0, wc, wt);
      if (v.i % 8 === 4 || veil) banner(B, side, x0, z0, hW + (veil ? 1.6 : 1.35), veil ? 0.72 : 0.6);
    }
  }
  // a thin band of the owner's colour at the foot of the wall: readable from far away
  const band = mix(GROUND, SIDEC[side] || K.rebel, 0.55);
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * PI * 2, a1 = ((i + 1) / N) * PI * 2, r0 = wallR(t, a0), r1 = wallR(t, a1), o0 = r0 + 0.2, o1 = r1 + 0.2, p0 = r0 + 0.75, p1 = r1 + 0.75;
    B.quad(cos(a0) * o0, sin(a0) * o0, cos(a0) * p0, sin(a0) * p0, cos(a1) * p1, sin(a1) * p1, cos(a1) * o1, sin(a1) * o1, 0.045, band);
  }
  return hW;
}
function groundPlate(B, t, col) {
  const N = 40;
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * PI * 2, a1 = ((i + 1) / N) * PI * 2, r0 = wallR(t, a0), r1 = wallR(t, a1);
    B.tri(0, 0.05, 0, cos(a1) * r1, 0.05, sin(a1) * r1, cos(a0) * r0, 0.05, sin(a0) * r0, col);
  }
}
function siegeCamp(B, t, side, men) {
  const rnd = rng(t.seed + 99), rows = men > 5000 ? 3 : men > 2500 ? 2 : 1, white = mix(K.plaster, K.mudWhite, 0.4);
  const off = (a, q) => abs(atan2(sin(a - q), cos(a - q)));
  for (let row = 0; row < rows; row++) for (let a = 0.1 + row * 0.05; a < PI * 2; ) {
    const r = wallR(t, a) + 2.5 + row * 1.3;
    const nearField = t.fields.some(f => off(a, f) < 0.5), nearGate = t.gates.some(g => off(a, g.a) < 0.11), arc = row === 0 || off(a, PI / 2) < 0.5 + row * 0.35;
    if (!nearField && !nearGate && arc) {
      const x = cos(a) * r, z = sin(a) * r;
      B.add(T.tent, x, 0, z, 0.5, 0.36, 0.62, -a + PI / 2, white);
      if (row === 0 && rnd() < 0.25) { pole(B, x + 0.4, z, 1.0); flag(B, side, x + 0.43, 0.62, z, 0.45, 0.2); }
    }
    a += 1.25 / r;
  }
  // the gun line facing the wall, behind a low bank; picket lines of horses behind the tents
  const ng = 3 + rows;
  for (let i = 0; i < ng; i++) { const a = PI / 2 + (i - (ng - 1) / 2) * 0.13, r = wallR(t, a) + 1.5; gun(B, cos(a) * r, sin(a) * r, PI); B.add(T.box, cos(a) * (r - 0.35), 0, sin(a) * (r - 0.35), 0.6, 0.12, 0.16, 0, mix(K.adobeDark, GROUND, 0.4), GROUND); }
  for (const sd of [-1, 1]) {
    const a = PI / 2 + sd * 0.95, r = wallR(t, a) + 3.4 + rows * 1.3, x = cos(a) * r, z = sin(a) * r;
    B.add(T.box, x, 0.14, z, 2.2, 0.03, 0.03, 0, K.timber, K.timber);
    for (let i = 0; i < 4 + rows; i++) { const hx = x - 0.9 + i * (1.8 / (3 + rows)); B.add(T.box, hx, 0, z + 0.2, 0.1, 0.2, 0.3, 0, mul(K.timber, 0.8 + (i % 3) * 0.2), K.timber); }
  }
}
// The ground round a town: a few dry tufts, stones and low bushes, and a hint of ruts leaving every gate.
function surrounds(B, t) {
  const rnd = rng(t.seed + 31), off = (a, q) => abs(atan2(sin(a - q), cos(a - q)));
  const tuft = mix(K.wheat, K.fieldDark, 0.35), stone = mix(K.rock, K.sand, 0.5), bush = mix(K.plane, K.sand, 0.3), rut = mix(GROUND, K.adobeDark, 0.5);
  for (let i = 0; i < 22 + t.tier * 8; i++) {
    const a = rnd() * PI * 2, r = wallR(t, a) + 1.3 + rnd() * rnd() * 9.5, x = cos(a) * r, z = sin(a) * r, k = rnd(), s = 0.75 + rnd() * 0.6;
    if (t.fields.some(q => off(a, q) < 0.66) || t.gates.some(g => off(a, g.a) < 0.1)) continue;
    if (k < 0.5) B.add(T.cone6, x, 0, z, 0.3 * s, 0.18 * s, 0.3 * s, rnd() * 3, tuft);
    else if (k < 0.8) B.add(T.box, x, 0, z, 0.26 * s, 0.11 * s, 0.2 * s, rnd() * 3, stone, mix(stone, K.plaster, 0.3));
    else B.add(T.round, x, -0.05, z, 0.6 * s, 0.36 * s, 0.6 * s, rnd() * 3, bush, null);
  }
  for (const g of t.gates) { const r = wallR(t, g.a), c = cos(g.a), s = sin(g.a); for (const k of [-0.15, 0.15]) B.rect(c * (r + 2.4) - s * k, s * (r + 2.4) + c * k, 4.2, 0.055, -g.a, 0.1, rut); }
}

// Where the house clusters and walled gardens go, per tier, as fractions of R: [fx, fz, cols, rows, turn] / [fx, fz, w, d].
const PLAN = {
  1: { clusters: [[-0.56, -0.56, 3, 2], [0.56, 0.6, 3, 2]], gardens: [[0.58, -0.6, 2.0, 1.8], [-0.33, 0.8, 1.6, 1.2]] },
  2: { clusters: [[-0.6, -0.6, 3, 3], [0.6, -0.6, 3, 3], [0.58, 0.62, 3, 3], [-0.32, 0.8, 3, 2]],
       gardens: [[-0.34, -0.8, 1.4, 1.4], [0.34, -0.8, 1.4, 1.4], [0.86, 0.32, 1.2, 1.6]] },
  3: { clusters: [[-0.62, -0.6, 4, 4], [0.62, -0.62, 4, 4], [0.58, 0.6, 5, 4], [-0.27, 0.82, 4, 2], [0.26, 0.8, 3, 2], [-0.86, -0.2, 2, 4, PI / 2]],
       gardens: [[-0.37, -0.78, 1.8, 2.6], [0.37, -0.8, 1.8, 2.4], [0.86, 0.35, 1.9, 2.4], [0.86, -0.34, 1.8, 2.0], [-0.68, 0.74, 2.0, 1.6]] },
};

// ---- the whole town -------------------------------------------------------------------------------------
// vs: { owner, b:{bazaar,farm,granary,barracks}, build:null|{b}, siege:null|{side} }
// opt.only: build just that site (for the pop-in); opt.skip: leave that site out.
const _B = new Builder(30000);
export function buildTown(t, vs, opt = {}) {
  const B = _B.reset(), R = t.R, rnd = rng(t.seed), out = {}, side = vs.owner, gov = side === 'gov';
  B.base(0, 0, 0, t.rot);
  const b = vs.b || {}, bd = vs.build ? vs.build.b : null;
  const want = k => (opt.only ? opt.only === k : opt.skip !== k);
  const core = !opt.only;
  if (core) {
    groundPlate(B, t, gov ? GROUND : mix(GROUND, HAZE, 0.35));
    wallRing(B, t, side, !gov);
    if (vs.siege) siegeCamp(B, t, vs.siege.side || 'gov', vs.siege.n || 0);
    surrounds(B, t);
  }
  if (!gov) {
    if (core) {
      // veiled roofscape: plain pale masses, the great dome showing through
      const m = mix(K.adobeDark, HAZE, 0.3), m2 = mix(K.adobe, HAZE, 0.35);
      for (const [fx, fz] of [[-0.6, -0.6], [0.6, -0.6], [0.6, 0.55], [-0.6, 0.5], [0, -0.55], [0.58, -0.05], [0, 0.5]]) {
        const n = t.tier + 1;
        for (let i = 0; i < n; i++) B.add(T.box, fx * R + (rnd() - 0.5) * 0.3 * R, 0, fz * R + (rnd() - 0.5) * 0.3 * R, 1 + rnd() * 1.2, 0.3 + rnd() * 0.25, 0.9 + rnd() * 1.1, 0, m, m2);
      }
      if (t.special === 'shrine') shrine(B, t, -0.5 * R, -0.04 * R, true); else mosque(B, t, -0.58 * R, -0.04 * R, [0, 0.85, 1, 1.25][t.tier], true);
      // what shows above the wall and the veil: windcatchers, a citadel block with its dome, watchfires at the gates
      const top = mix(K.adobeLight, HAZE, 0.3), dk = mix(K.adobeDark, HAZE, 0.2), hV = 0.62 + 0.14 * t.walls;
      for (let i = 0; i < 3 + t.tier * 2; i++) {
        const a = rnd() * PI * 2, r = (0.25 + rnd() * 0.55) * R, x = cos(a) * r, z = sin(a) * r;
        B.add(T.box, x, 0, z, 0.34, hV + 0.55 + rnd() * 0.5, 0.34, 0, dk, top); B.add(T.box, x, hV + 0.2, z, 0.4, 0.08, 0.4, 0, K.ink, top);
      }
      B.add(T.box, 0.1 * R, 0, -0.52 * R, 0.3 * R, hV + 0.25, 0.2 * R, 0, dk, top); B.add(T.domeLo, 0.1 * R, hV + 0.25, -0.52 * R, 0.13 * R, 0.09 * R, 0.13 * R, 0, mix(K.plaster, HAZE, 0.3));
      for (const g of t.gates) for (const k of [-1, 1]) {
        const r = wallR(t, g.a) + 0.9, x = cos(g.a) * r - sin(g.a) * k * 0.95, z = sin(g.a) * r + cos(g.a) * k * 0.95;
        B.add(T.cyl6, x, 0, z, 0.2, 0.3, 0.2, 0, K.ink, K.ink); B.add(T.cone6, x, 0.3, z, 0.2, 0.36, 0.2, 0, [2.6, 1.05, 0.22]);
      }
    }
    return { geo: B.toGeometry(), sites: out };
  }
  if (core) {
    // streets and the maidan
    const sg = wallR(t, PI / 2);
    B.rect(0, (0.08 * R + sg) / 2, 0.8, sg - 0.08 * R, 0, 0.062, STREET);
    B.rect(0, -0.04 * R, wallR(t, 0) * 1.9, 0.66, 0, 0.062, STREET);
    B.rect(0, -0.3 * R, 0.6, 0.3 * R, 0, 0.062, STREET);
    for (const g of t.gates) if (g.road && !g.main) { const r = wallR(t, g.a), c = cos(g.a), s = sin(g.a); B.rect(c * r * 0.86, s * r * 0.86, r * 0.3, 0.55, -g.a, 0.061, STREET); }
    const mw = 0.36 * R, md = 0.26 * R;
    B.rect(0, -0.04 * R, mw, md, 0, 0.066, PAVE);
    if (t.tier >= 2) {
      B.add(T.box, 0, 0.066, -0.04 * R, mw * 0.5, 0.05, md * 0.3, 0, K.plaster, K.plaster); B.add(T.box, 0, 0.08, -0.04 * R, mw * 0.5 - 0.16, 0.05, md * 0.3 - 0.16, 0, K.pool, K.pool);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) tree(B, sx * (mw / 2 - 0.25), -0.04 * R + sz * (md / 2 - 0.2), 0.8, 1, rnd);
    } else B.add(T.cyl8, 0, 0.066, -0.04 * R, 0.5, 0.14, 0.5, 0, K.plaster, K.pool);
    if (t.special === 'shrine') shrine(B, t, -0.5 * R, -0.04 * R, false); else mosque(B, t, -0.58 * R, -0.04 * R, [0, 0.85, 1, 1.25][t.tier], false);
    palace(B, t, side, rnd);
    // water and shade: a jub beside the main street, planes along the gate road and the palace street
    const zEnd = 0.17 * R + bazaarBays(t, b.bazaar | 0) * 0.84, g2 = rng(t.seed + 12);
    B.rect(0.47, (0.08 * R + sg) / 2, 0.09, sg - 0.08 * R - 0.3, 0, 0.068, K.river);
    if (t.tier >= 2) B.rect(0, -0.04 * R - 0.4, wallR(t, 0) * 1.5, 0.08, 0, 0.069, K.river);
    for (let z = zEnd + 1.1; z < sg - 0.8; z += 1.45) for (const sx of [-1, 1]) tree(B, sx * 0.92, z + (sx > 0 ? 0.35 : 0), 0.6 + 0.08 * t.tier, 1, g2);
    if (t.tier >= 2) for (let z = -0.2 * R; z > -0.43 * R; z -= 1.3) for (const sx of [-1, 1]) tree(B, sx * 0.62, z, 0.58, 1, g2);
    if (t.tier === 1) { tree(B, -0.9, -0.04 * R - 0.7, 0.7, 1, g2); tree(B, 0.9, -0.04 * R + 0.7, 0.7, 1, g2); }
    if (t.tier === 3) for (const sx of [-1, 1]) for (const sz of [-1, 1]) tree(B, sx * 0.09 * R, -0.04 * R + sz * (0.13 * R + 0.15), 0.74, 1, g2);
    // house clusters, tight, each with a walled garden; the rest of the ground stays open
    const plan = PLAN[t.tier] || PLAN[2];
    for (const [fx, fz, cols, rows, rot] of plan.clusters) cluster(B, fx * R, fz * R, cols, rows, rnd, rot || 0);
    for (const [fx, fz, w, d] of plan.gardens) garden(B, fx * R, fz * R, w, d, rnd);
    if (t.tier === 3) for (let x = -0.9 * R; x <= 0.9 * R; x += 1.5) if (abs(x) > 0.24 * R && !(x < -0.36 * R && x > -0.8 * R) && !(x > 0.42 * R && x < 0.78 * R)) tree(B, x, -0.04 * R + 0.62, 0.72, 1, rnd);    // planes along the cross street
    // a stream from the hills past the town, planes along it
    if (t.stream && t.fields.length === 1) {
      const sx = cos(t.fields[0]) < 0 ? 1 : -1; let px = 0, pz = 0;
      for (let i = 0; i <= 16; i++) {
        const z = (-1.25 + i * 0.16) * R, x = sx * (1.36 * R + 1.6 + sin(i * 0.9) * 0.9 + (i > 11 ? (i - 11) * 0.4 : 0));
        if (i) { B.quad(x - 0.3, z, x + 0.3, z, px + 0.3, pz, px - 0.3, pz, 0.05, K.river); if (i % 2) tree(B, x + sx * 0.9, z, 0.85, 1, rnd); else if (i % 4 === 0) tree(B, x - sx * 0.8, z + 0.4, 0.7, 2, rnd); }
        px = x; pz = z;
      }
    }
  }
  if (want('bazaar')) bazaar(B, t, b.bazaar | 0, bd === 'bazaar' && !opt.only, out);
  if (want('granary')) granary(B, t, b.granary | 0, bd === 'granary' && !opt.only, out);
  if (want('barracks')) barracks(B, t, b.barracks | 0, bd === 'barracks' && !opt.only, side, out);
  if (want('farm')) fields(B, t, b.farm | 0, bd === 'farm' && !opt.only, out);
  return { geo: B.toGeometry(), sites: out };
}
export function siteCentre(t, key) {            // town-frame centre of a site, for effects
  const R = t.R;
  if (key === 'bazaar') return [0, 0.45 * R]; if (key === 'granary') return [-0.6 * R, 0.46 * R]; if (key === 'barracks') return [0.6 * R, -0.12 * R];
  const a = t.fields[0], r = wallR(t, a) + 3.5; return [cos(a) * r, sin(a) * r];
}
