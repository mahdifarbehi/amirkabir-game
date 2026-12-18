// Every model of the town close-up, built from kit.js primitives with palette colours only.
// Local convention for a model: centred at the origin, its entrance faces +z.
import { PAL } from '../palette.js';
import { Geo, C } from './kit.js';

const TAU = Math.PI * 2;
// ---------- small pieces ----------
function rim(g, x, y, z, w, d, col, t = 0.22, h = 0.22) { // parapet ring on a flat roof
  g.box(x, y, z - d / 2 + t / 2, w, h, t, col); g.box(x, y, z + d / 2 - t / 2, w, h, t, col);
  g.box(x - w / 2 + t / 2, y, z, t, h, d - 2 * t, col); g.box(x + w / 2 - t / 2, y, z, t, h, d - 2 * t, col);
}
function frontArch(g, x, y, z, w, h, col) { g.arch(x, y, z + 0.03, w, h, col); }
function backArch(g, x, y, z, w, h, col) { g.push(x, 0, z, Math.PI); g.arch(0, y, 0.03, w, h, col); g.pop(); }
// Banner of a side (gov swallow-tail, rebel square, khan triangle) on a pole of height h.
export function sideBanner(g, x, y, z, h, side, s = 1) {
  g.prism(x, y, z, 0.09 * s, h, 5, C(PAL.timber), C(PAL.timber));
  g.prism(x, y + h, z, 0.2 * s, 0.25 * s, 6, C(PAL.gold), C(PAL.goldLight), 0.01);
  const top = y + h - 0.25 * s, bw = 2.4 * s, bh = 1.5 * s, x0 = x + 0.08;
  const col = C(side === 'rebel' ? PAL.rebel : side === 'khan' ? PAL.khan : PAL.gov);
  if (side === 'khan') g.sheet([[x0, top, z], [x0 + bw, top - bh / 2, z], [x0, top - bh, z]], col);
  else if (side === 'rebel') g.sheet([[x0, top, z], [x0 + bw * 0.85, top, z], [x0 + bw * 0.85, top - bh, z], [x0, top - bh, z]], col);
  else {
    g.sheet([[x0, top, z], [x0 + bw * 0.62, top, z], [x0 + bw * 0.62, top - bh, z], [x0, top - bh, z]], col);
    g.sheet([[x0 + bw * 0.62, top, z], [x0 + bw, top, z], [x0 + bw * 0.62, top - bh / 2, z]], col);
    g.sheet([[x0 + bw * 0.62, top - bh / 2, z], [x0 + bw, top - bh, z], [x0 + bw * 0.62, top - bh, z]], col);
    const cx = x0 + bw * 0.36, cy = top - bh / 2, r = bh * 0.26;   // the gold sun disc
    for (const dz of [0.03, -0.03]) g.sheet(Array.from({ length: 8 }, (_, i) => [cx + Math.cos(i * TAU / 8) * r, cy + Math.sin(i * TAU / 8) * r, z + dz]), C(PAL.gold));
  }
}

// ---------- houses (instanced; footprint sizes match layout.js SIZES) ----------
export function houseGeo(v) {
  const g = new Geo();
  const wall = C(PAL.adobe), top = C(PAL.adobeLight), dark = C(PAL.ink, 1.4), rimC = C(PAL.adobeLight, 1.03);
  if (v === 0) { // courtyard house: block at the back, side wing, yard wall with door
    g.box(0, 0, -0.95, 4.2, 2.3, 2.3, wall, top); rim(g, 0, 2.3, -0.95, 4.2, 2.3, rimC, 0.2, 0.2);
    g.box(-1.45, 0, 1.05, 1.3, 1.7, 1.75, wall, top);
    g.box(0.65, 0, 1.95, 2.9, 1.0, 0.26, wall, rimC); g.box(2.0, 0, 1.0, 0.26, 1.0, 1.7, wall, rimC);
    g.rect(0.65, 1.0, 2.6, 1.7, 0.02, C(PAL.adobeLight, 0.96));
    frontArch(g, 0.6, 0, 0.2, 0.62, 1.25, dark); frontArch(g, 1.3, 0, 2.08, 0.55, 0.9, dark);
    frontArch(g, -0.9, 1.3, 0.2, 0.4, 0.6, dark);
  } else if (v === 1) { // two storeys
    g.box(0, 0, 0, 3.4, 2.2, 3.4, wall, top); g.box(-0.45, 2.2, -0.45, 2.1, 1.4, 2.1, wall, top);
    rim(g, -0.45, 3.6, -0.45, 2.1, 2.1, rimC, 0.18, 0.18);
    frontArch(g, 0.7, 0, 1.7, 0.6, 1.2, dark); frontArch(g, -0.45, 2.55, 0.6, 0.45, 0.65, dark); frontArch(g, -0.8, 0.9, 1.7, 0.4, 0.6, dark);
  } else if (v === 2) { // domed house
    g.box(0, 0, 0, 3.7, 2.1, 3.6, wall, top); g.dome(0.35, 2.1, -0.25, 1.25, 0.85, 8, C(PAL.mudWhite), 3);
    frontArch(g, -0.8, 0, 1.8, 0.62, 1.2, dark);
  } else if (v === 3) { // wind-catcher (badgir) house
    g.box(0, 0, 0.3, 3.6, 2.2, 3.2, wall, top); rim(g, 0, 2.2, 0.3, 3.6, 3.2, rimC, 0.18, 0.18);
    g.box(-1.0, 2.2, -0.9, 1.15, 2.8, 1.15, C(PAL.adobeLight), C(PAL.adobeLight, 1.05));
    for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { g.push(-1.0, 0, -0.9, r); g.box(0, 3.5, 0.58, 0.18, 1.2, 0.04, dark); g.box(-0.3, 3.5, 0.58, 0.12, 1.2, 0.04, dark); g.box(0.3, 3.5, 0.58, 0.12, 1.2, 0.04, dark); g.pop(); }
    g.box(-1.0, 5.0, -0.9, 1.35, 0.22, 1.35, C(PAL.adobeLight, 1.05));
    frontArch(g, 0.8, 0, 1.9, 0.62, 1.2, dark);
  } else { // pitched tile roof on a timber band (Astarabad)
    g.box(0, 0, 0, 3.9, 1.9, 3.4, C(PAL.plaster, 0.95), top);
    g.box(0, 1.9, 0, 4.0, 0.22, 3.5, C(PAL.timber));
    g.hip(0, 2.12, 0, 4.5, 4.0, 1.5, C(PAL.roseDeep, 0.9, PAL.roofEdge, 0.4), 1.5);
    frontArch(g, 0.7, 0, 1.7, 0.62, 1.2, dark);
  }
  return g.geometry();
}

// ---------- trees (instanced) ----------
export function treeGeo(kind) {
  const g = new Geo(false);
  const trunk = C(PAL.timber);
  if (kind === 0) { // cypress
    g.prism(0, 0, 0, 0.16, 0.6, 5, trunk);
    g.lathe(0, 0.4, 0, [[0.55, 0], [0.78, 0.9], [0.66, 2.3], [0.36, 3.6], [0, 4.4]], 7, C(PAL.cypress), C(PAL.cypressLight));
  } else if (kind === 1) { // plane: soft round crown
    g.prism(0, 0, 0, 0.2, 1.4, 5, trunk);
    g.lathe(0, 0, 0, [[0.5, 1.15], [1.45, 1.6], [1.75, 2.4], [1.5, 3.2], [0.8, 3.75], [0, 3.95]], 8, C(PAL.plane), C(PAL.planeLight));
    g.lathe(0.75, 0, 0.55, [[0.4, 2.3], [0.95, 2.75], [0.85, 3.45], [0, 3.85]], 6, C(PAL.planeLight), C(PAL.planeLight));
  } else { // poplar
    g.prism(0, 0, 0, 0.14, 0.9, 5, trunk);
    g.lathe(0, 0, 0, [[0.35, 0.7], [0.72, 1.6], [0.68, 3.1], [0.42, 4.5], [0, 5.3]], 7, C(PAL.poplar), C(PAL.planeLight));
  }
  return g.geometry();
}

// ---------- figures (instanced): a body and a head, coloured per instance; camels ----------
export function bodyGeo() { const g = new Geo(false); g.prism(0, 0, 0, 0.3, 0.95, 6, C('#ffffff'), C('#ffffff'), 0.2); return g.geometry(); }
export function headGeo() { const g = new Geo(false); g.lathe(0, 0.95, 0, [[0.06, 0], [0.2, 0.08], [0.2, 0.26], [0.1, 0.38], [0, 0.4]], 6, C('#ffffff')); return g.geometry(); }
export function camelGeo() {
  const g = new Geo(false), fur = C(PAL.sand, 0.86, PAL.adobeDark, 0.35), leg = C(PAL.adobeDark);
  for (const [x, z] of [[-0.25, 0.55], [0.25, 0.55], [-0.25, -0.55], [0.25, -0.55]]) g.box(x, 0, z, 0.18, 1.0, 0.18, leg);
  g.box(0, 1.0, 0, 0.8, 0.6, 1.6, fur); g.dome(0, 1.6, -0.05, 0.42, 1.0, 6, fur, 2);
  g.box(0, 1.6, 0, 0.9, 0.12, 0.9, C(PAL.saffron));
  g.push(0, 1.25, 0.85, 0); g.box(0, 0, 0.15, 0.24, 0.85, 0.3, fur); g.pop();
  g.box(0, 2.0, 1.15, 0.26, 0.28, 0.55, fur);
  return g.geometry();
}

// ---------- town wall ----------
export function wallGeo(g, W, side) {
  const wc = C(W.kind === 0 ? PAL.adobeDark : PAL.wallCity), wt = C(PAL.wallTop), dark = C(PAL.ink, 1.3);
  for (const [ax, az, bx, bz] of W.segs) {
    const L = Math.hypot(bx - ax, bz - az); if (L < 0.3) continue;
    const ry = -Math.atan2(bz - az, bx - ax);
    g.box((ax + bx) / 2, 0, (az + bz) / 2, L + 0.25, W.h, W.thick, wc, wt, ry);
    if (W.kind > 0) g.box((ax + bx) / 2, W.h, (az + bz) / 2, L + 0.25, 0.28, W.thick + 0.18, wt, wt, ry);
  }
  const tr = 1.15 + 0.15 * W.kind;
  for (const [x, z] of W.towers) {
    g.prism(x, 0, z, tr, W.h + 0.8, 9, wc, wt, tr * 0.93);
    g.prism(x, W.h + 0.8, z, tr * 1.08, 0.3, 9, wt, wt);
  }
  for (const gt of W.gates) {
    const ry = Math.PI / 2 - gt.th, h = W.h + 1.8;
    g.push(gt.x, 0, gt.z, ry);
    g.box(0, 0, 0, gt.w + 2.4, h, W.thick + 1.6, wc, wt);
    frontArch(g, 0, 0, (W.thick + 1.6) / 2, gt.w * 0.62, h * 0.72, dark); backArch(g, 0, 0, -(W.thick + 1.6) / 2, gt.w * 0.62, h * 0.72, dark);
    if (gt.main) g.box(0, h - 0.7, 0, gt.w + 2.5, 0.35, W.thick + 1.7, C(PAL.turquoise), C(PAL.turquoise));
    for (const s of [-1, 1]) { g.prism(s * (gt.w / 2 + 1.5), 0, 0, 1.45, h + 0.9, 9, wc, wt, 1.35); g.prism(s * (gt.w / 2 + 1.5), h + 0.9, 0, 1.55, 0.3, 9, wt); }
    if (gt.main) sideBanner(g, gt.w / 2 + 1.5, h + 1.2, 0, 3.4, side);
    g.pop();
  }
}

// ---------- quarter mosque and the Friday mosque ----------
export function mosque(g, x, z, ry, s, minaret) {
  g.push(x, 0, z, ry, s);
  const wall = C(PAL.adobeLight), top = C(PAL.plaster), tq = C(PAL.turquoise), dark = C(PAL.ink, 1.3);
  g.rect(0, 0, 10.5, 10.5, 0.05, C(PAL.plaster, 0.95));
  g.box(0, 0, -0.9, 7, 3.2, 5.6, wall, top);
  g.prism(0, 3.2, -0.9, 2.0, 0.7, 12, top);
  g.dome(0, 3.9, -0.9, 2.15, 1.05, 12, tq, 4, C(PAL.turquoise, 1.1));
  g.prism(0, 6.1, -0.9, 0.12, 0.6, 5, C(PAL.gold));
  g.box(0, 0, 2.3, 3.6, 4.7, 1.3, wall, top); g.box(0, 4.05, 2.3, 3.7, 0.42, 1.36, tq, tq);
  frontArch(g, 0, 0, 2.95, 1.8, 3.1, dark);
  if (minaret) { g.prism(2.9, 0, -2.8, 0.45, 7.4, 8, wall, top); g.prism(2.9, 6.4, -2.8, 0.5, 0.35, 8, tq); g.prism(2.9, 7.4, -2.8, 0.52, 1.2, 8, tq, tq, 0); }
  g.pop();
}
function fridayMosque(g, W, D) {
  const wall = C(PAL.adobeLight), top = C(PAL.plaster), tq = C(PAL.turquoise), dark = C(PAL.ink, 1.3);
  g.rect(0, 0, W, D, 0.05, C(PAL.plaster));
  for (const [x, z, w, d] of [[0, -D / 2, W, 0.9], [-W / 2, 0, 0.9, D], [W / 2, 0, 0.9, D], [-W / 4 - 1.5, D / 2, W / 2 - 3, 0.9], [W / 4 + 1.5, D / 2, W / 2 - 3, 0.9]]) g.box(x, 0, z, w, 3.4, d, wall, top);
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { g.push(s * (W / 2 - 0.5), 0, -D / 2 + 4 + k * (D - 7) / 3, -s * Math.PI / 2); g.arch(0, 0.2, 0.03, 1.4, 2.3, dark); g.pop(); }
  g.rect(0, 1.5, 3.2, 4.2, 0.12, C(PAL.pool)); g.rect(0, 1.5, 3.8, 4.8, 0.08, top);
  g.box(0, 0, -D / 2 + 3.6, W * 0.5, 5.2, 6.4, wall, top);
  g.prism(0, 5.2, -D / 2 + 3.6, 3.4, 1.4, 14, C(PAL.turquoiseDeep));
  g.dome(0, 6.6, -D / 2 + 3.6, 3.55, 1.15, 14, tq, 5, C(PAL.turquoise, 1.12));
  g.prism(0, 10.65, -D / 2 + 3.6, 0.14, 0.9, 5, C(PAL.gold));
  g.box(0, 0, -D / 2 + 7.4, 6.4, 7.8, 1.6, wall, top); g.box(0, 6.9, -D / 2 + 7.4, 6.5, 0.5, 1.65, tq, tq);
  frontArch(g, 0, 0, -D / 2 + 8.2, 3.6, 5.6, dark);
  for (const s of [-1, 1]) { g.prism(s * 4.1, 0, -D / 2 + 7.4, 0.55, 10.5, 8, wall, top); g.prism(s * 4.1, 9.0, -D / 2 + 7.4, 0.62, 0.4, 8, tq); g.prism(s * 4.1, 10.5, -D / 2 + 7.4, 0.6, 1.4, 8, tq, tq, 0); }
  g.box(0, 0, D / 2, 5.2, 6.2, 1.8, wall, top); g.box(0, 5.4, D / 2, 5.3, 0.45, 1.85, tq, tq);
  frontArch(g, 0, 0, D / 2 + 0.9, 2.6, 4.4, dark); backArch(g, 0, 0, D / 2 - 0.9, 2.6, 4.4, dark);
}

// ---------- the Arg (Tehran) and governors' houses: pale plaster, rose tile bands, a long pool and cypresses ----------
function citadel(g, W, D, big, side, trees, T) {
  const pl = C(PAL.plaster), plT = C(PAL.mudWhite), rose = C(PAL.roseDeep), roseL = C(PAL.rose), tq = C(PAL.turquoise), dark = C(PAL.ink, 1.3);
  const wh = big ? 2.8 : 2.1;
  g.rect(0, 0, W, D, 0.04, C(PAL.oasis, 1, PAL.meadow, 0.35));
  for (const [x, z, w, d] of [[0, -D / 2, W, 0.8], [-W / 2, 0, 0.8, D], [W / 2, 0, 0.8, D], [-W / 4 - 2.2, D / 2, W / 2 - 4.4, 0.8], [W / 4 + 2.2, D / 2, W / 2 - 4.4, 0.8]]) {
    g.box(x, 0, z, w, wh, d, pl, plT); g.box(x, wh * 0.66, z, w + 0.06, 0.38, d + 0.06, rose, rose);
  }
  if (big) for (const [x, z] of [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2]]) {
    g.prism(x, 0, z, 1.45, wh + 1.1, 10, pl, plT); g.prism(x, wh * 0.66, z, 1.5, 0.4, 10, rose); g.dome(x, wh + 1.1, z, 1.1, 0.8, 10, tq, 3);
  }
  // gate toward +z
  const gh = big ? 6.4 : 4.6;
  g.box(0, 0, D / 2, big ? 7.5 : 5.2, gh, 2.0, pl, plT);
  g.box(0, gh - 1.4, D / 2, (big ? 7.5 : 5.2) + 0.08, 0.5, 2.06, rose, rose); g.box(0, gh - 0.55, D / 2, (big ? 7.5 : 5.2) + 0.1, 0.3, 2.1, tq, tq);
  frontArch(g, 0, 0, D / 2 + 1.0, big ? 3.0 : 2.2, gh * 0.62, dark); backArch(g, 0, 0, D / 2 - 1.0, big ? 3.0 : 2.2, gh * 0.62, dark);
  sideBanner(g, 0, gh, D / 2, big ? 4.2 : 3.2, side, big ? 1.15 : 0.9);
  // long pool from the gate to the palace, cypress rows and flower beds
  const pz0 = D / 2 - 3.2, pz1 = -D / 2 + (big ? 10.5 : 7.5), pw = big ? 2.6 : 1.8;
  g.rect(0, (pz0 + pz1) / 2, pw + 1.0, pz0 - pz1 + 1.0, 0.08, plT);
  g.rect(0, (pz0 + pz1) / 2, pw, pz0 - pz1, 0.16, C(PAL.pool));
  for (const s of [-1, 1]) {
    for (let z = pz1 + 1; z < pz0; z += big ? 2.6 : 2.4) T(0, s * (pw / 2 + 1.9), z, big ? 1.05 : 0.85);
    for (let z = pz1 + 2.2; z < pz0 - 1; z += big ? 2.6 : 2.4) g.box(s * (pw / 2 + 3.6), 0, z, 1.4, 0.32, 1.6, C(PAL.blossom), C(PAL.blossom));
    if (big) for (const z of [pz1 + 3, (pz0 + pz1) / 2, pz0 - 2]) T(1, s * (W / 2 - 4), z, 1.2);
  }
  // palace (talar) at the far end
  const pzc = -D / 2 + (big ? 4.6 : 3.2), pw2 = W * (big ? 0.62 : 0.6), ph = big ? 6.6 : 4.4, pd = big ? 6.4 : 4.2;
  g.box(0, 0, pzc, pw2, ph, pd, pl, plT); rim(g, 0, ph, pzc, pw2, pd, plT, 0.25, 0.3);
  g.box(0, ph - 1.3, pzc, pw2 + 0.08, 0.55, pd + 0.08, rose, rose); g.box(0, ph - 0.5, pzc, pw2 + 0.1, 0.22, pd + 0.1, tq, tq);
  const porch = pzc + pd / 2 + (big ? 1.5 : 1.1), pwide = pw2 * 0.62;
  g.box(0, ph - 1.0, porch, pwide, 0.45, big ? 3.0 : 2.2, plT, plT); g.box(0, ph - 1.2, porch + (big ? 1.5 : 1.1), pwide, 0.25, 0.08, roseL, roseL);
  for (let i = 0; i < 6; i++) g.prism(-pwide / 2 + 0.4 + (i * (pwide - 0.8)) / 5, 0, porch + (big ? 1.1 : 0.8), big ? 0.26 : 0.18, ph - 1.0, 8, plT);
  frontArch(g, 0, 0.1, pzc + pd / 2, big ? 3.2 : 2.0, big ? 4.6 : 3.1, dark);
  for (const s of [-1, 1]) frontArch(g, s * pwide * 0.32, 0.1, pzc + pd / 2, big ? 1.4 : 0.9, big ? 3.2 : 2.2, dark);
  if (big) for (const s of [-1, 1]) { const x = s * (pw2 / 2 + 2.2); g.box(x, 0, pzc + 0.5, 3.2, 4.2, 3.2, pl, plT); g.box(x, 2.8, pzc + 0.5, 3.26, 0.4, 3.26, rose, rose); g.prism(x, 4.2, pzc + 0.5, 1.2, 0.5, 10, plT); g.dome(x, 4.7, pzc + 0.5, 1.25, 1.0, 10, tq, 3); }
}

// ---------- Mashhad's shrine: gold dome, two minarets, a golden iwan, the courtyard ----------
function shrine(g, W, D, T) {
  const wall = C(PAL.adobeLight), top = C(PAL.plaster), tq = C(PAL.turquoise), gold = C(PAL.gold), goldL = C(PAL.goldLight), dark = C(PAL.ink, 1.3);
  g.rect(0, 0, W, D, 0.05, C(PAL.plaster));
  for (const [x, z, w, d] of [[0, -D / 2, W, 1.2], [-W / 2, 0, 1.2, D], [W / 2, 0, 1.2, D], [-W / 4 - 2, D / 2, W / 2 - 4, 1.2], [W / 4 + 2, D / 2, W / 2 - 4, 1.2]]) {
    g.box(x, 0, z, w, 4.0, d, wall, top); g.box(x, 3.3, z, w + 0.06, 0.4, d + 0.06, tq, tq);
  }
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { g.push(s * (W / 2 - 0.62), 0, -D / 2 + 3.5 + k * (D - 6) / 4, -s * Math.PI / 2); g.arch(0, 0.2, 0.03, 1.6, 2.6, dark); g.pop(); }
  g.rect(0, 2.5, 4, 5, 0.12, C(PAL.pool)); g.rect(0, 2.5, 4.6, 5.6, 0.08, C(PAL.mudWhite));
  const zc = -D / 2 + 4.6;
  g.box(0, 0, zc, 11, 6.5, 8, wall, top);
  g.prism(0, 6.5, zc, 4.5, 3.4, 16, tq, top);
  g.dome(0, 9.9, zc, 4.7, 1.3, 16, gold, 5, goldL);
  g.prism(0, 15.9, zc, 0.18, 1.5, 5, goldL);
  const iz = zc + 5.2;
  g.box(0, 0, iz, 7.6, 10.2, 2.2, gold, goldL); g.box(0, 9.3, iz, 7.7, 0.5, 2.25, tq, tq);
  frontArch(g, 0, 0, iz + 1.1, 4.2, 7.6, C(PAL.ink, 1.6, PAL.gold, 0.25));
  for (const s of [-1, 1]) {
    const x = s * 5.4;
    g.prism(x, 0, iz, 1.0, 16, 10, wall, top);
    for (const y of [5, 9.5]) g.prism(x, y, iz, 1.04, 0.5, 10, tq);
    g.prism(x, 13.2, iz, 1.45, 0.55, 10, wall, top);
    g.prism(x, 16, iz, 0.9, 1.2, 10, gold, goldL, 0.75);
    g.lathe(x, 17.2, iz, [[0.8, 0], [0.55, 0.9], [0, 2.0]], 10, gold, goldL);
  }
  g.box(0, 0, D / 2, 6, 7.4, 2.2, wall, top); g.box(0, 6.6, D / 2, 6.1, 0.5, 2.25, tq, tq);
  frontArch(g, 0, 0, D / 2 + 1.1, 3.2, 5.4, dark); backArch(g, 0, 0, D / 2 - 1.1, 3.2, 5.4, dark);
  for (const s of [-1, 1]) for (const z of [-D / 4, D / 4]) T(0, s * (W / 2 - 3.2), z, 0.9);
}

// ---------- khan's fort on a mound ----------
function fort(g, r0, side) {
  const earth = C(PAL.foothill, 1, PAL.adobeDark, 0.4), wc = C(PAL.adobeDark), wt = C(PAL.wallTop), dark = C(PAL.ink, 1.3);
  const top = 4.2;
  g.lathe(0, 0, 0, [[r0, 0], [r0 * 0.9, 1.4], [r0 * 0.72, 3.4], [r0 * 0.62, top], [0, top]], 14, earth, C(PAL.fallow));
  g.poly([[-1.3, top, r0 * 0.6], [1.3, top, r0 * 0.6], [1.6, 0.02, r0 + 2.5], [-1.6, 0.02, r0 + 2.5]], C(PAL.road), 'up');
  const s = r0 * 0.5;
  for (const [x, z, w, d] of [[0, -s, 2 * s, 0.9], [-s, 0, 0.9, 2 * s], [s, 0, 0.9, 2 * s], [-s / 2 - 0.9, s, s - 1.8, 0.9], [s / 2 + 0.9, s, s - 1.8, 0.9]]) g.box(x, top, z, w, 2.8, d, wc, wt);
  for (const [x, z] of [[-s, -s], [s, -s], [-s, s], [s, s]]) { g.prism(x, top, z, 1.5, 3.8, 9, wc, wt, 1.35); g.prism(x, top + 3.8, z, 1.55, 0.3, 9, wt); }
  g.box(0, top, s, 3.6, 3.8, 1.6, wc, wt); frontArch(g, 0, top, s + 0.8, 1.7, 2.6, dark);
  g.box(0, top, -1.2, 5.2, 5.6, 5.2, C(PAL.adobe), wt); rim(g, 0, top + 5.6, -1.2, 5.2, 5.2, wt, 0.3, 0.35);
  frontArch(g, 0, top + 2.6, 1.42, 0.8, 1.2, dark);
  sideBanner(g, 1.8, top + 5.6, -1.2, 4.0, side, 1.1);
}

export function landmarkGeo(g, lm, side, T) {
  const swap = Math.abs(Math.abs(lm.face) - Math.PI / 2) < 0.01;
  const W = swap ? lm.d : lm.w, D = swap ? lm.w : lm.d;
  g.push(lm.x, 0, lm.z, lm.face);
  const TT = (k, x, z, s) => { const c = Math.cos(lm.face), sn = Math.sin(lm.face); T(k, lm.x + x * c + z * sn, lm.z - x * sn + z * c, s); };
  if (lm.type === 'arg') citadel(g, W, D, true, side, null, TT);
  else if (lm.type === 'gov') citadel(g, W, D, false, side, null, TT);
  else if (lm.type === 'shrine') shrine(g, W, D, TT);
  else if (lm.type === 'fort') fort(g, lm.w / 2, side);
  else fridayMosque(g, W, D);
  g.pop();
}

// ---------- gardens (walled bagh) ----------
export function gardenGeo(g, gd) {
  g.push(gd.x, 0, gd.z, gd.ry);
  const w = gd.w, d = gd.d, wall = C(PAL.adobeLight), top = C(PAL.plaster);
  g.rect(0, 0, w, d, 0.04, C(PAL.fieldDark, 1, PAL.oasis, 0.3));
  g.rect(0, 0, w - 1, 1.0, 0.07, C(PAL.plaster, 0.95)); g.rect(0, 0, 1.0, d - 1, 0.07, C(PAL.plaster, 0.95));
  g.rect(0, 0, 2.4, 1.8, 0.1, top); g.rect(0, 0, 1.9, 1.3, 0.14, C(PAL.pool));
  for (const [x, z, ww, dd] of [[0, -d / 2, w, 0.35], [-w / 2, 0, 0.35, d], [w / 2, 0, 0.35, d], [-w / 4 - 0.7, d / 2, w / 2 - 1.4, 0.35], [w / 4 + 0.7, d / 2, w / 2 - 1.4, 0.35]]) g.box(x, 0, z, ww, 1.1, dd, wall, top);
  g.pop();
}

// ---------- bazaar: barrel-vaulted arcade, a row of small domes, saffron awnings; longer with side lanes per level ----------
function arcade(g, cx, cz, len, w, ry, ends = true) {
  g.push(cx, 0, cz, ry);
  const wall = C(PAL.adobe), vault = C(PAL.adobeLight), dome = C(PAL.plaster), saf = C(PAL.saffron), saf2 = C(PAL.saffron, 0.86, PAL.goldLight, 0.2), dark = C(PAL.ink, 1.3);
  const h = 2.5, r = w / 2;
  g.box(0, 0, 0, len, h, w, wall, vault);
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI, a1 = ((i + 1) / n) * Math.PI;
    const z0 = Math.cos(a0) * r, y0 = h + Math.sin(a0) * r * 0.75, z1 = Math.cos(a1) * r, y1 = h + Math.sin(a1) * r * 0.75;
    g.poly([[-len / 2, y0, z0], [len / 2, y0, z0], [len / 2, y1, z1], [-len / 2, y1, z1]], vault, [0, h, 0]);
  }
  for (const sx of [-1, 1]) g.poly(Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI; return [sx * len / 2, h + Math.sin(a) * r * 0.75, Math.cos(a) * r]; }), vault, [0, h, 0]);
  for (let x = -len / 2 + 2.2; x < len / 2 - 1.5; x += 4.2) { g.prism(x, h + r * 0.7, 0, 0.75, 0.25, 8, dome); g.dome(x, h + r * 0.7 + 0.25, 0, 0.78, 0.95, 8, dome, 3); }
  const goods = [C(PAL.rose), C(PAL.turquoise), C(PAL.goldLight), C(PAL.saffron, 0.9), C(PAL.fieldGreen)];
  for (const s of [-1, 1]) {
    let k = 0;
    for (let x = -len / 2 + 0.6; x < len / 2 - 0.6; x += 2.0, k++) {
      const xe = Math.min(x + 2.0, len / 2 - 0.6), col = k % 2 ? saf2 : saf;
      g.sheet([[x, 2.05, s * (w / 2)], [xe, 2.05, s * (w / 2)], [xe, 1.55, s * (w / 2 + 1.45)], [x, 1.55, s * (w / 2 + 1.45)]], col);
      g.box((x + xe) / 2, 0, s * (w / 2 + 0.55), 1.1, 0.55, 0.7, goods[(k + (s > 0 ? 2 : 0)) % goods.length]);
      g.push((x + xe) / 2, 0, s * (w / 2), s > 0 ? 0 : Math.PI); g.arch(0, 0, 0.03, 0.8, 1.5, dark); g.pop();
    }
    g.box(0, 1.42, s * (w / 2 + 1.45), len - 1.2, 0.18, 0.08, saf, saf);
  }
  if (ends) for (const sx of [-1, 1]) {
    g.push(sx * (len / 2 + 0.2), 0, 0, sx * Math.PI / 2);
    g.box(0, 0, 0, w + 2.2, 4.7, 1.4, C(PAL.adobeLight), C(PAL.plaster));
    g.box(0, 3.9, 0, w + 2.3, 0.4, 1.45, saf, saf);
    g.arch(0, 0, 0.73, w * 0.55, 3.3, dark); g.push(0, 0, 0, Math.PI); g.arch(0, 0, 0.73, w * 0.55, 3.3, dark); g.pop();
    g.pop();
  }
  g.pop();
}
export function bazaarGeo(site, L) {
  const g = new Geo();
  const { x1, bw, Lb, laneN, laneS } = site, sx = site.x;
  arcade(g, x1 - Lb[L] / 2 - sx, 0, Lb[L], bw, 0);
  if (L >= 2) arcade(g, laneN.x - sx, -(bw / 2 + laneN.len / 2), laneN.len, bw * 0.8, Math.PI / 2, true);
  if (L >= 3) {
    arcade(g, laneS.x - sx, bw / 2 + laneS.len / 2, laneS.len, bw * 0.8, Math.PI / 2, true);
    const tx = laneN.x - sx + 0.42 * (Lb[3] - Lb[2]) - 6;   // a domed timcheh on the main line
    g.prism(tx, 2.5 + bw * 0.38, 0, 2.2, 0.8, 12, C(PAL.plaster)); g.dome(tx, 3.3 + bw * 0.38, 0, 2.25, 0.9, 12, C(PAL.plaster), 4, C(PAL.saffron));
  }
  return g.geometry();
}

// ---------- granary: tight cluster of mud-white beehive domes in a walled yard ----------
export function granaryGeo(site, L) {
  const g = new Geo();
  const [rx, rz, w, d] = site.rects[L], ox = rx - site.x, oz = rz - site.z;
  yard(g, ox, oz, w, d, 1.3, C(PAL.adobe), C(PAL.adobeLight), C(PAL.adobeLight, 0.92, PAL.fallow, 0.4), 'e');
  const r = site.r, mw = C(PAL.mudWhite), mw2 = C(PAL.mudWhite, 1.04), dark = C(PAL.ink, 1.3);
  site.domes.slice(0, site.counts[L]).forEach(([x, z], i) => {
    const k = 0.92 + ((i * 37) % 10) / 60;
    g.lathe(x, 0, z, [[r * k, 0], [r * k * 0.97, 0.5 * r * k], [r * k * 0.84, 0.98 * r * k], [r * k * 0.6, 1.36 * r * k], [r * k * 0.3, 1.6 * r * k], [0, 1.7 * r * k]], 11, mw, mw2);
    g.push(x, 0, z, 0); g.arch(0, 0, r * k * 0.97 + 0.02, 0.7, 1.2, dark); g.pop();
  });
  for (let i = 0; i < 4 + L; i++) g.box(ox + w / 2 - 2.2 - (i % 3) * 0.9, 0, oz + d / 2 - 1.6 - Math.floor(i / 3) * 0.8, 0.8, 0.5, 0.6, C(PAL.wheat, 0.95));
  return g.geometry();
}
function yard(g, x, z, w, d, h, wall, top, floor, gateSide) {
  g.rect(x, z, w, d, 0.05, floor);
  const t = 0.45, gw = 3.2;
  const sides = { n: [x, z - d / 2, w, t], s: [x, z + d / 2, w, t], w: [x - w / 2, z, t, d], e: [x + w / 2, z, t, d] };
  for (const [k, [cx, cz, ww, dd]] of Object.entries(sides)) {
    if (k !== gateSide) { g.box(cx, 0, cz, ww, h, dd, wall, top); continue; }
    if (ww > dd) { const a = (ww - gw) / 2; g.box(cx - gw / 2 - a / 2, 0, cz, a, h, dd, wall, top); g.box(cx + gw / 2 + a / 2, 0, cz, a, h, dd, wall, top); }
    else { const a = (dd - gw) / 2; g.box(cx, 0, cz - gw / 2 - a / 2, ww, h, a, wall, top); g.box(cx, 0, cz + gw / 2 + a / 2, ww, h, a, wall, top); }
  }
}

// ---------- barracks: square parade yard, indigo tents, gatehouse (the tall flag is its standard) ----------
export function barracksGeo(site, L) {
  const g = new Geo();
  const s = site.size[L], wall = C(PAL.adobeDark), top = C(PAL.wallTop);
  yard(g, 0, 0, s, s, 1.6, wall, top, C(PAL.sand, 0.97, PAL.track, 0.25), 'w');
  g.rect(0, 0, s - 6, s - 6.5, 0.08, C(PAL.sand, 1.04));
  for (const [x, z] of [[-s / 2, -s / 2], [s / 2, -s / 2], [-s / 2, s / 2], [s / 2, s / 2]]) { g.prism(x, 0, z, 0.95, 2.5, 8, wall, top); g.prism(x, 2.5, z, 1.02, 0.25, 8, top); }
  g.push(-s / 2, 0, 0, -Math.PI / 2);
  g.box(0, 0, 0, 4.4, 3.2, 1.5, C(PAL.adobe), top); g.box(0, 2.6, 0, 4.45, 0.35, 1.55, C(PAL.indigo), C(PAL.indigo));
  g.arch(0, 0, 0.78, 2.0, 2.2, C(PAL.ink, 1.3)); g.push(0, 0, 0, Math.PI); g.arch(0, 0, 0.78, 2.0, 2.2, C(PAL.ink, 1.3)); g.pop();
  g.pop();
  const n = [0, 4, 8, 12][L], ind = C(PAL.indigo), ind2 = C(PAL.indigo, 1.25), flap = C(PAL.plaster);
  const slots = [];
  for (let i = 0; i < 6; i++) slots.push([-s / 2 + 2.6 + i * ((s - 5.2) / 5), -s / 2 + 2.2, 0]);
  for (let i = 0; i < 6; i++) slots.push([s / 2 - 2.2, -s / 2 + 5.4 + i * ((s - 8) / 5), -Math.PI / 2]);
  slots.slice(0, n).forEach(([x, z, ry], i) => {
    g.push(x, 0, z, ry); g.hip(0, 0, 0, 2.3, 2.1, 1.9, i % 2 ? ind : ind2, 0.9); g.poly([[-0.4, 0, 1.06], [0.4, 0, 1.06], [0, 1.1, 1.06]], flap, [0, 0.5, 0]); g.pop();
  });
  for (let i = 0; i < L + 1; i++) g.box(-s / 2 + 3 + i * 1.6, 0, s / 2 - 1.6, 1.0, 0.9, 0.35, C(PAL.timber));
  return g.geometry();
}

// ---------- fields: striped plots, more per level ----------
export function fieldsGeo(site, plots, L) {
  const g = new Geo(false);
  const soil = C(PAL.fallow, 0.82), bank = C(PAL.fallow, 0.95);
  for (const p of plots.slice(0, site.counts[L])) {
    const x = p.x - site.x, z = p.z - site.z;
    g.rect(x, z, p.w + 0.7, p.d + 0.7, 0.03, bank);
    g.rect(x, z, p.w, p.d, 0.05, soil);
    const a = C(p.crop === 'green' ? PAL.fieldGreen : PAL.wheat), b = C(p.crop === 'green' ? PAL.fieldDark : PAL.wheat, p.crop === 'green' ? 1.12 : 0.9);
    const rows = Math.max(4, Math.round(p.d / 1.0));
    for (let i = 0; i < rows; i++) g.box(x, 0.05, z - p.d / 2 + (i + 0.5) * (p.d / rows), p.w - 0.6, 0.16, (p.d / rows) * 0.62, i % 2 ? a : b);
  }
  return g.geometry();
}

// ---------- level 0: a marked empty plot (outline, stakes, marker stone) ----------
export function plotGeo(w, d, fieldy = false) {
  const g = new Geo();
  const line = C(PAL.mudWhite), stake = C(PAL.timber);
  g.rect(0, 0, w, d, 0.035, C(fieldy ? PAL.fallow : PAL.fallow, fieldy ? 0.95 : 1.06));
  for (const [x, z, ww, dd] of [[0, -d / 2, w, 0.32], [0, d / 2, w, 0.32], [-w / 2, 0, 0.32, d], [w / 2, 0, 0.32, d]]) g.box(x, 0, z, ww, 0.12, dd, line);
  for (const [x, z] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) g.box(x, 0, z, 0.22, 1.0, 0.22, stake);
  g.box(-w / 2 + 1.6, 0, d / 2 - 1.2, 0.8, 1.4, 0.5, C(PAL.mudWhite, 0.95)); g.box(-w / 2 + 1.6, 1.4, d / 2 - 1.2, 0.85, 0.18, 0.55, C(PAL.gold));
  return g.geometry();
}
// ---------- construction: scaffolding around the next footprint ----------
export function scaffoldGeo(w, d, h, fieldy = false) {
  const g = new Geo();
  const pole = C(PAL.timber), plank = C(PAL.timber, 1.35, PAL.adobeLight, 0.3), brick = C(PAL.adobeDark);
  if (fieldy) {
    for (let x = -w / 2; x <= w / 2 + 0.01; x += 3) for (const z of [-d / 2, d / 2]) g.box(x, 0, z, 0.18, 0.9, 0.18, pole);
    for (let i = 0; i < 5; i++) g.dome(-w / 2 + 2 + i * (w - 4) / 4, 0, (i % 2 ? 1 : -1) * d * 0.2, 0.9, 0.6, 7, C(PAL.fallow, 0.85), 2);
    return g.geometry();
  }
  const step = 3.0;
  const ring = [];
  for (let x = -w / 2; x <= w / 2 + 0.01; x += Math.max(2, w / Math.round(w / step))) ring.push([x, -d / 2 - 0.6], [x, d / 2 + 0.6]);
  for (let z = -d / 2 + step; z < d / 2 - 0.5; z += Math.max(2, d / Math.round(d / step))) ring.push([-w / 2 - 0.6, z], [w / 2 + 0.6, z]);
  for (const [x, z] of ring) g.box(x, 0, z, 0.16, h, 0.16, pole);
  for (const y of [h * 0.48, h * 0.94]) {
    g.box(0, y, -d / 2 - 0.6, w + 0.6, 0.12, 0.5, plank); g.box(0, y, d / 2 + 0.6, w + 0.6, 0.12, 0.5, plank);
    g.box(-w / 2 - 0.6, y, 0, 0.5, 0.12, d + 0.6, plank); g.box(w / 2 + 0.6, y, 0, 0.5, 0.12, d + 0.6, plank);
  }
  g.box(w / 2 + 0.6, 0, -d / 2 - 0.6, 0.3, h + 3, 0.3, pole); g.box(w / 2 - 1.2, h + 2.8, -d / 2 - 0.6, 3.8, 0.22, 0.22, pole);
  for (let i = 0; i < 3; i++) g.box(-w / 4 + i * 1.3, 0, d / 4, 1.0, 0.7 + (i % 2) * 0.35, 0.8, brick);
  return g.geometry();
}

// ---------- district standards: a tall pole, a pennon in the accent colour with a simple glyph ----------
export function standardGeo(kind, H) {
  const g = new Geo(false);
  const bg = { bazaar: PAL.saffron, granary: PAL.mudWhite, barracks: PAL.indigo, farm: PAL.fieldGreen }[kind];
  const fg = { bazaar: PAL.lapis, granary: PAL.roofEdge, barracks: PAL.mudWhite, farm: PAL.wheat }[kind];
  g.prism(0, 0, 0, 0.13, H, 6, C(PAL.timber));
  g.lathe(0, H, 0, [[0.28, 0], [0.3, 0.2], [0, 0.65]], 8, C(PAL.gold), C(PAL.goldLight));
  g.box(1.45, H - 0.55, 0, 3.1, 0.14, 0.14, C(PAL.timber));
  const x0 = 0.15, x1 = 2.85, yT = H - 0.65, yB = yT - 3.6, cx = (x0 + x1) / 2, B = C(bg), F = C(fg);
  g.sheet([[x0, yT, 0], [x1, yT, 0], [x1, yB + 0.9, 0], [cx, yB, 0], [x0, yB + 0.9, 0]], B);
  const gx = cx, gy = yT - 1.45;
  for (const dz of [0.04, -0.04]) {
    const P = pts => g.sheet(pts.map(([x, y]) => [gx + x, gy + y, dz]), F);
    if (kind === 'bazaar') { P([[-0.75, -0.75], [0.75, -0.75], [0.75, 0.05], ...Array.from({ length: 7 }, (_, i) => { const a = (i / 6) * Math.PI; return [Math.cos(a) * 0.75, 0.05 + Math.sin(a) * 0.75]; }).slice(1, -1), [-0.75, 0.05]]); }
    else if (kind === 'granary') P([[-0.8, -0.8], [0.8, -0.8], [0.72, -0.1], [0.5, 0.4], [0.2, 0.75], [-0.2, 0.75], [-0.5, 0.4], [-0.72, -0.1]]);
    else if (kind === 'barracks') {
      for (const s of [-1, 1]) { const c = Math.cos(s * 0.75), sn = Math.sin(s * 0.75), R2 = (x, y) => [x * c - y * sn, x * sn + y * c]; P([R2(-0.1, -0.95), R2(0.1, -0.95), R2(0.1, 0.95), R2(-0.1, 0.95)]); P([R2(-0.32, -0.55), R2(0.32, -0.55), R2(0.32, -0.42), R2(-0.32, -0.42)]); }
    } else {
      P([[-0.07, -0.95], [0.07, -0.95], [0.07, 0.7], [-0.07, 0.7]]);
      for (const y of [-0.35, 0.05, 0.45]) for (const s of [-1, 1]) P([[0, y], [s * 0.45, y + 0.18], [s * 0.42, y + 0.42], [0, y + 0.26]]);
      P([[0, 0.7], [0.2, 0.95], [0, 1.1], [-0.2, 0.95]]);
    }
  }
  return g.geometry();
}
