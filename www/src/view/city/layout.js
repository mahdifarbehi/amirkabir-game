// The town plan as plain data: one generator for every town, parametrised by towns.js + sim/data.js.
// Canonical frame: x east, z south, y up, town centre at (0, 0), main gate due west. The scene puts the
// whole plan in a group that may be mirrored (x -> -x) and turned a little; terrain and sky stay put.
// Composition: wall as a calm outline; main street from the main gate to the focal square; the bazaar
// along that street; the landmark east of the square (Tehran: the Arg in the middle of town); granary
// and barracks in their own walled yards south of the centre; dense quarters on organic lanes; gardens
// against the north wall; fields outside on the south-west only, fed by a qanat line and a stream.
import { rng, smooth } from './kit.js';

export function makeLayout(spec) {
  const { R, ks, tier, walls } = spec;
  const rand = rng(spec.seed);
  const ph = [rand() * 6.283, rand() * 6.283];
  const rw = th => R * (1 + 0.026 * Math.sin(2 * th + ph[0]) + 0.016 * Math.sin(3 * th + ph[1]));
  const polar = (th, r) => [Math.cos(th) * r, Math.sin(th) * r];
  const rAt = (x, z) => rw(Math.atan2(z, x));
  const inside = (x, z, m = 0) => Math.hypot(x, z) < rAt(x, z) - m;

  // ---- occupancy grid (half-unit cells): 0 free, 1 road/water, 2 reserved, 3 house ----
  const CS = 0.5, E = Math.ceil(R + 72), N = Math.round((2 * E) / CS);
  const occ = new Uint8Array(N * N);
  const cell = (x, z) => { const i = Math.floor((x + E) / CS), j = Math.floor((z + E) / CS); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; };
  const set = (x, z, v) => { const c = cell(x, z); if (c >= 0 && occ[c] < v) occ[c] = v; };
  function rectPts(x, z, w, d, ry, step = 0.45) {
    const out = [], c = Math.cos(ry), s = Math.sin(ry), nx = Math.max(2, Math.ceil(w / step) + 1), nz = Math.max(2, Math.ceil(d / step) + 1);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const lx = -w / 2 + (w * i) / (nx - 1), lz = -d / 2 + (d * j) / (nz - 1);
      out.push([x + lx * c + lz * s, z - lx * s + lz * c]);
    }
    return out;
  }
  const markRect = (x, z, w, d, ry, v) => { for (const [px, pz] of rectPts(x, z, w, d, ry, 0.4)) set(px, pz, v); };
  // Soft zones: room a district takes only from level 2 or 3. Houses may stand there until it grows.
  const zoneL = new Uint8Array(N * N), zoneD = new Uint8Array(N * N);
  const zone = (x, z, w, d, di, L) => { for (const [px, pz] of rectPts(x, z, w, d, 0, 0.4)) { const c = cell(px, pz); if (c >= 0 && (!zoneL[c] || zoneL[c] > L)) { zoneL[c] = L; zoneD[c] = di; } } };
  const freeRect = (x, z, w, d, ry, margin = 4, maxV = 0, soft = false) => rectPts(x, z, w, d, ry).every(([px, pz]) => { const c = cell(px, pz); return c >= 0 && occ[c] <= maxV && (soft || !zoneL[c]) && (margin === null || inside(px, pz, margin)); });
  // every cell whose centre lies within w/2 + pad of the polyline
  function markLine(pts, w, v = 1, pad = 0.2) {
    const r = w / 2 + pad;
    for (let k = 0; k < pts.length - 1; k++) {
      const [ax, az] = pts[k], [bx, bz] = pts[k + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9;
      const i0 = Math.floor((Math.min(ax, bx) - r + E) / CS), i1 = Math.floor((Math.max(ax, bx) + r + E) / CS);
      const j0 = Math.floor((Math.min(az, bz) - r + E) / CS), j1 = Math.floor((Math.max(az, bz) + r + E) / CS);
      for (let j = Math.max(0, j0); j <= Math.min(N - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(N - 1, i1); i++) {
        const cx = (i + 0.5) * CS - E, cz = (j + 0.5) * CS - E;
        const t = Math.max(0, Math.min(1, ((cx - ax) * dx + (cz - az) * dz) / L2));
        if ((cx - ax - t * dx) ** 2 + (cz - az - t * dz) ** 2 <= r * r && occ[j * N + i] < v) occ[j * N + i] = v;
      }
    }
  }
  const lineLen = pts => pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);

  // ---- wall and gates ----
  const gates = [{ th: Math.PI, main: true }, { th: 0 }];
  if (tier >= 2) gates.push({ th: Math.PI / 2 });
  if (tier >= 3) gates.push({ th: -Math.PI / 2 + 0.35 });
  for (const g of gates) { [g.x, g.z] = polar(g.th, rw(g.th)); g.w = (g.main ? 5.4 : 4.4) * Math.max(0.85, ks); }
  const nv = Math.max(24, Math.round((2 * Math.PI * R) / 8));
  const verts = [];
  for (let i = 0; i < nv; i++) {
    const th = -Math.PI + (i / nv) * 2 * Math.PI;
    if (gates.some(g => Math.abs(Math.atan2(Math.sin(th - g.th), Math.cos(th - g.th))) * R < g.w / 2 + 3.2)) continue;
    verts.push({ th });
  }
  for (const g of gates) verts.push({ th: g.th, gate: g });
  verts.sort((a, b) => a.th - b.th);
  for (const v of verts) [v.x, v.z] = polar(v.th, rw(v.th));
  const segs = [], towers = [];
  const towerStep = walls >= 2 ? 2 : walls === 1 ? 3 : 0;
  verts.forEach((v, i) => {
    const w = verts[(i + 1) % verts.length];
    let [ax, az, bx, bz] = [v.x, v.z, w.x, w.z];
    const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
    if (v.gate) { const k = v.gate.w / 2 + 1.2; ax += ux * k; az += uz * k; }
    if (w.gate) { const k = w.gate.w / 2 + 1.2; bx -= ux * k; bz -= uz * k; }
    segs.push([ax, az, bx, bz]);
    if (!v.gate && towerStep && i % towerStep === 0) towers.push([v.x, v.z]);
  });
  const wall = { segs, towers, gates, h: [1.1, 2.4, 2.9, 3.4][walls] * (0.9 + 0.1 * ks), thick: [0.9, 1.1, 1.3, 1.5][walls], kind: walls };
  const mainGate = gates[0];

  // ---- focal square and landmark ----
  let sq = null, ring = null, lm, gov = null;
  if (spec.landmark === 'shrine') {
    ring = { x: 0.04 * R, z: 0, r: 0.25 * R };
    lm = { type: 'shrine', x: ring.x, z: 0, w: 0.33 * R, d: 0.29 * R, h: 19, face: -Math.PI / 2 };
    gov = { type: 'gov', x: -0.3 * R, z: -0.36 * R, w: 15 * ks, d: 12 * ks, h: 6, face: 0 };
  } else {
    const sqW = 0.2 * R + 6, sqD = 0.15 * R + 6;
    sq = { x: (tier === 1 ? -0.1 : tier === 2 ? -0.2 : -0.24) * R, z: 0, w: sqW, d: sqD };
    if (spec.landmark === 'arg') { const w = 0.46 * R, d = 0.42 * R; lm = { type: 'arg', x: sq.x + sqW / 2 + 2 + w / 2, z: 0, w, d, h: 10, face: -Math.PI / 2 }; }
    else if (spec.landmark === 'fort') { const r = 12 * ks; lm = { type: 'fort', x: sq.x + sqW / 2 + 3 + r, z: 0, w: 2 * r, d: 2 * r, h: 13, face: -Math.PI / 2 }; }
    else {
      const w = 20 * ks, d = 18 * ks;
      lm = { type: 'mosque', x: sq.x + sqW / 2 + 1.5 + w / 2, z: 0, w, d, h: 13, face: -Math.PI / 2 };
      gov = { type: 'gov', x: sq.x, z: -sqD / 2 - 2 - 6 * ks, w: 15 * ks, d: 12 * ks, h: 6, face: 0 };
    }
  }
  const court = gov || lm;

  // ---- streets ----
  const roads = [];   // { pts, w, kind: 'main'|'street'|'lane', setback }
  const x1 = (sq ? sq.x - sq.w / 2 : ring.x - ring.r) - 1;
  const mainPts = [[mainGate.x, 0], [mainGate.x * 0.85, 0.012 * R], [mainGate.x * 0.7, 0], [x1 + 1.2, 0]];
  const mainW = 3.4 * Math.max(0.85, ks);
  roads.push({ pts: mainPts, w: mainW, kind: 'main', setback: 2.4 });
  const eg = gates[1];
  const lmE = ring ? ring.x + ring.r : lm.x + lm.w / 2 + 1.6;
  roads.push({ pts: [[lmE, 0], [lmE + (eg.x - lmE) * 0.5, -0.03 * R], [eg.x, eg.z]], w: 2.8 * ks, kind: 'street', setback: 1 });
  if (sq) {
    const zS = lm.d / 2 + 2.6;
    roads.push({ pts: [[sq.x + sq.w / 2 - 1, sq.d / 2], [lm.x - lm.w / 2 - 1, zS], [lm.x + lm.w / 2 + 1, zS], [lmE, 0.5]], w: 2.6 * ks, kind: 'street', setback: 0.8 });
  }
  if (ring) {
    const pts = [];
    for (let i = 0; i <= 28; i++) { const a = (i / 28) * Math.PI * 2; pts.push([ring.x + Math.cos(a) * ring.r, Math.sin(a) * ring.r]); }
    roads.push({ pts, w: 3.2 * ks, kind: 'street', setback: 1.4, ring: true });
  }
  const sGate = gates.find(g => Math.abs(g.th - Math.PI / 2) < 0.01);
  if (sGate) {
    const end = sq ? [sq.x + sq.w * 0.2, sq.d / 2] : [ring.x, ring.r];
    roads.push({ pts: [[sGate.x, sGate.z], [sGate.x * 0.5 + end[0] * 0.5 + 0.04 * R, sGate.z * 0.55 + end[1] * 0.45], [end[0], end[1] + 0.5]], w: 2.8 * ks, kind: 'street', setback: 1 });
  }
  const nGate = gates[3];
  if (nGate) {
    const end = sq ? [sq.x + sq.w / 2 - 1, -sq.d / 2] : [ring.x, -ring.r];
    const mid = sq ? [lm.x + 0.05 * R, -lm.d / 2 - 2.8] : [nGate.x * 0.55 + end[0] * 0.45, nGate.z * 0.5 + end[1] * 0.5];
    roads.push({ pts: [[nGate.x, nGate.z], [mid[0] + (nGate.x - mid[0]) * 0.4, nGate.z * 0.6 + mid[1] * 0.4], mid, end], w: 2.4 * ks, kind: 'street', setback: 0.8 });
  }

  // ---- bazaar (along the main street, growing west from the square) ----
  const bw = 5.4 * Math.max(0.85, ks);
  const avail = x1 - (mainGate.x + 9);
  const Lb = [0, 0.3 * R + 3, 0.44 * R + 3, 0.56 * R + 2].map(v => Math.min(v, avail));
  const laneN = { x: x1 - 0.55 * Lb[2], len: 0.12 * R + 5 }, laneS = { x: x1 - 0.36 * Lb[3], len: 0.12 * R + 4 };
  const bazaar = { type: 'bazaar', x1, bw, Lb, laneN, laneS, x: x1 - Lb[1] / 2, z: 0, h: 4.6,
    rects: [null, [x1 - Lb[1] / 2, 0, Lb[1], bw + 4], [x1 - Lb[2] / 2, 0, Lb[2], bw + 4], [x1 - Lb[3] / 2, 0, Lb[3], bw + 4]] };

  // ---- granary and barracks yards ----
  const gr = { type: 'granary', x: -0.46 * R, z: 0.38 * R, r: 2.3 * ks, h: 5 };
  const hex = [[0, 0]];
  for (let ringI = 1; ringI <= 2; ringI++) for (let k = 0; k < 6 * ringI; k++) {
    const a = (k / (6 * ringI)) * Math.PI * 2 + 0.3; hex.push([Math.cos(a) * ringI, Math.sin(a) * ringI]);
  }
  hex.sort((a, b) => Math.hypot(a[0], a[1] * 1.2) - Math.hypot(b[0], b[1] * 1.2));
  gr.domes = hex.slice(0, 10).map(([a, b]) => [a * gr.r * 2.05, b * gr.r * 2.05 * 0.92]);
  gr.counts = [0, 3, 6, 10];
  gr.rects = [null, 1, 2, 3].map(L => {
    if (!L) return null;
    const pts = gr.domes.slice(0, gr.counts[L]);
    const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
    const x0 = Math.min(...xs) - gr.r - 2, x1b = Math.max(...xs) + gr.r + 2, z0 = Math.min(...zs) - gr.r - 2, z1 = Math.max(...zs) + gr.r + 3;
    return [gr.x + (x0 + x1b) / 2, gr.z + (z0 + z1) / 2, x1b - x0, z1 - z0];
  });
  const bk = { type: 'barracks', x: (tier === 1 ? 0.4 : 0.42) * R, z: (tier === 1 ? 0.36 : 0.4) * R, h: 4 };
  bk.size = [0, 14, 18, 22].map(v => v * ks);
  bk.rects = bk.size.map((s, L) => (L ? [bk.x, bk.z, s, s] : null));

  // ---- reserve: landmark, squares and every district's level-1 footprint (where its empty plot shows) ----
  if (sq) markRect(sq.x, sq.z, sq.w, sq.d, 0, 2);
  markRect(lm.x, lm.z, lm.w + 3, lm.d + 3, 0, 2);
  if (gov) markRect(gov.x, gov.z, gov.w + 2, gov.d + 2, 0, 2);
  if (ring) markRect(ring.x, 0, ring.r * 2 - 3, ring.r * 2 - 3, 0, 2);
  markRect(x1 - Lb[1] / 2, 0, Lb[1] + 1, bw + 5, 0, 2);
  zone(x1 - Lb[2] / 2, 0, Lb[2] + 1, bw + 5, 0, 2); zone(laneN.x, -(bw / 2 + laneN.len / 2), bw * 0.8 + 4, laneN.len, 0, 2);
  zone(x1 - Lb[3] / 2, 0, Lb[3] + 1, bw + 5, 0, 3); zone(laneS.x, bw / 2 + laneS.len / 2, bw * 0.8 + 4, laneS.len, 0, 3);
  for (const [site, di] of [[gr, 2], [bk, 3]]) {
    const [a, b, c, d] = site.rects[1]; markRect(a, b, c + 3, d + 3, 0, 2);
    for (const L of [2, 3]) { const [a2, b2, c2, d2] = site.rects[L]; zone(a2, b2, c2 + 3, d2 + 3, di, L); }
  }
  for (const r of roads) markLine(r.pts, r.w);

  // ---- outside: out-roads, stream, qanat, fields ----
  const outRoads = [];
  outRoads.push([[mainGate.x, 0], [mainGate.x - 22, 1.5], [mainGate.x - 70, -5], [mainGate.x - 160, 3], [mainGate.x - 320, 0]]);
  outRoads.push([[eg.x, eg.z], [eg.x + 25, -2], [eg.x + 80, 6], [eg.x + 170, -4], [eg.x + 320, 0]]);
  if (sGate) outRoads.push([[sGate.x, sGate.z], [sGate.x + 2, sGate.z + 26], [sGate.x - 5, sGate.z + 80], [sGate.x + 6, sGate.z + 300]]);
  if (nGate) outRoads.push([[nGate.x, nGate.z], [nGate.x + 10, nGate.z - 25], [nGate.x + 35, nGate.z - 70], [nGate.x + 60, nGate.z - 140]]);
  for (const r of outRoads) markLine(r, 3.2);

  let stream = null, bridge = null;
  if (spec.stream) {
    // down from the mountains, past the west gate (bridge), then away to the south-west beyond the fields
    stream = curve([[-0.35 * R, -R - 120], [-0.6 * R, -R - 45], [-R - 12, -0.5 * R], [-R - 17, 0.05 * R], [-R - 52, 0.5 * R], [-R - 74, R + 30], [-R - 84, R + 130]], 6);
    markLine(stream, 4.2);
    let best = 1e9;
    for (let i = 0; i < stream.length - 1; i++) { const [x, z] = stream[i]; if (Math.abs(z) < best && x < 0) { best = Math.abs(z); bridge = [x, z, Math.atan2(stream[i + 1][1] - z, stream[i + 1][0] - x)]; } }
  }
  const fieldAnchor = polar((3 * Math.PI) / 4, rw((3 * Math.PI) / 4) + 12);
  const qanat = [];
  {
    const A = [-0.55 * R - 22, -R - 30], B = [-R - 9, 0.16 * R + 6], Cc = [-R - 30, -0.3 * R];
    const L = 60;
    let last = null;
    for (let i = 0; i <= L; i++) {
      const t = i / L, x = (1 - t) ** 2 * A[0] + 2 * (1 - t) * t * Cc[0] + t * t * B[0], z = (1 - t) ** 2 * A[1] + 2 * (1 - t) * t * Cc[1] + t * t * B[1];
      if (last && Math.hypot(x - last[0], z - last[1]) < 6.5) continue;
      const c = cell(x, z);
      if (c >= 0 && occ[c] === 1) continue;
      qanat.push([x, z]); last = [x, z];
    }
    for (const [x, z] of qanat) markRect(x, z, 2, 2, 0, 2);
  }
  const fw = 11 * ks, fd = 7.6 * ks, gap = 1.1;
  const cand = [];
  for (let row = 0, z = 0.1 * R; z < R + 60; z += fd + gap, row++) {
    for (let x = -R - 62 + (row % 2) * fw * 0.5; x < 0.25 * R; x += fw + gap) {
      const cx = x + fw / 2, cz = z + fd / 2, th = Math.atan2(cz, cx);
      if (th < Math.PI / 2 - 0.15 && th > -Math.PI + 0.3) continue;   // south-west only
      const corners = rectPts(cx, cz, fw, fd, 0, fw);
      if (!corners.every(([px, pz]) => Math.hypot(px, pz) > rAt(px, pz) + 6 && Math.hypot(px, pz) < R + 60)) continue;
      if (!freeRect(cx, cz, fw + 0.6, fd + 0.6, 0, null)) continue;
      cand.push({ x: cx, z: cz, w: fw, d: fd, row, d0: Math.hypot(cx - fieldAnchor[0], (cz - fieldAnchor[1]) * 1.3) });
    }
  }
  cand.sort((a, b) => a.d0 - b.d0);
  const greenShare = spec.setting === 'gorgan' ? 0.8 : spec.dry ? 0.35 : 0.5;
  cand.forEach((p, i) => { p.crop = (rand() < greenShare) !== (i % 2 === 0) ? 'green' : 'wheat'; if (spec.setting === 'gorgan' && rand() < 0.6) p.crop = 'green'; });
  const fmul = (0.7 + 0.3 * spec.fertility) * (tier === 1 ? 0.8 : 1);
  const fieldCounts = [0, 5, 10, 16].map(n => Math.min(cand.length, Math.round(n * fmul)));
  const fields = cand.slice(0, fieldCounts[3]);
  for (const p of fields) markRect(p.x, p.z, p.w + 1, p.d + 1, 0, 2);
  const fieldBox = L => {
    const ps = fields.slice(0, Math.max(1, fieldCounts[Math.max(1, L)]));
    const x0 = Math.min(...ps.map(p => p.x - p.w / 2)), x1f = Math.max(...ps.map(p => p.x + p.w / 2)), z0 = Math.min(...ps.map(p => p.z - p.d / 2)), z1 = Math.max(...ps.map(p => p.z + p.d / 2));
    return [(x0 + x1f) / 2, (z0 + z1) / 2, x1f - x0, z1 - z0];
  };
  const farm = { type: 'farm', counts: fieldCounts, rects: [null, fieldBox(1), fieldBox(2), fieldBox(3)], h: 1 };
  [farm.x, farm.z] = farm.rects[1];
  // irrigation channel from the last qanat well along the field block's upper edge
  const qEnd = qanat[qanat.length - 1] || fieldAnchor;
  const fb = farm.rects[3];
  const channel = [[qEnd[0], qEnd[1]], [qEnd[0] + 2, fb[1] - fb[3] / 2 - 1.2], [fb[0] + fb[2] / 2, fb[1] - fb[3] / 2 - 1.2]];

  // ---- organic lanes from every street into the quarters ----
  const lanes = [];
  const laneW = 1.8 * Math.max(0.85, ks);
  function tryLane(x, z, ax, az, parentW) {
    const len = (0.2 + rand() * 0.24) * R;
    let ang = Math.atan2(az, ax) + (rand() - 0.5) * 0.35;
    const bend = (rand() - 0.5) * 0.8;
    let px = x + ax * (parentW / 2 + 0.6), pz = z + az * (parentW / 2 + 0.6);
    const pts = [[x, z]];
    let s = 0, joined = false;
    for (; s < len; s += 1) {
      if (Math.abs(s - len * 0.5) < 0.5) ang += bend;
      px += Math.cos(ang); pz += Math.sin(ang);
      if (!inside(px, pz, 7)) break;
      const c = cell(px, pz); if (c < 0) break;
      if (occ[c] === 2 || zoneL[c]) break;
      if (occ[c] === 1 && s > 3) { pts.push([px, pz]); joined = true; break; }
      if (s % 4 === 3) pts.push([px, pz]);
    }
    if (!joined) pts.push([px, pz]);
    if (lineLen(pts) < 9) return;
    lanes.push(pts);
  }
  for (const r of roads) {
    const pts = r.pts;
    let acc = 4 + rand() * 6;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
      for (let s = acc; s < L; s += 12 + rand() * 7) {
        const x = ax + ux * s, z = az + uz * s;
        for (const side of [-1, 1]) if (rand() < 0.8) tryLane(x, z, -uz * side, ux * side, r.w);
        acc = 0;
      }
    }
  }
  for (const l of lanes) { roads.push({ pts: l, w: laneW, kind: 'lane', setback: 0.35 }); markLine(l, laneW); }

  // ---- squares with quarter mosques, and walled gardens against the wall ----
  const mosques = [], gardens = [], squares = [];
  if (sq) squares.push([sq.x, sq.z, sq.w, sq.d]);
  const wantM = tier === 3 ? 3 : tier === 2 ? 2 : 1;
  const ms = 11 * ks;
  for (let tries = 0; tries < 400 && mosques.length < wantM; tries++) {
    const th = rand() * Math.PI * 2 - Math.PI, r = (0.35 + rand() * 0.4) * R;
    const x = Math.cos(th) * r, z = Math.sin(th) * r;
    if (Math.hypot(x - lm.x, z - lm.z) < 0.35 * R || mosques.some(m => Math.hypot(m.x - x, m.z - z) < 0.55 * R)) continue;
    if (!freeRect(x, z, ms, ms, 0, 7)) continue;
    // face the nearest road cell
    let face = 0, best = 1e9;
    for (let a = 0; a < 8; a++) for (let d = ms / 2; d < ms / 2 + 7; d += 1) {
      const ang = (a / 8) * Math.PI * 2, c = cell(x + Math.cos(ang) * d, z + Math.sin(ang) * d);
      if (c >= 0 && occ[c] === 1 && d < best) { best = d; face = Math.atan2(Math.cos(ang), Math.sin(ang)); }
    }
    mosques.push({ x, z, ry: Math.round(face / (Math.PI / 2)) * (Math.PI / 2), minaret: rand() < 0.5, s: ks });
    squares.push([x, z, ms, ms]);
    markRect(x, z, ms + 1, ms + 1, 0, 2);
  }
  const wantG = spec.gardens;
  const gw = (spec.landmark === 'arg' ? 17 : 14) * ks, gd = (spec.landmark === 'arg' ? 11 : 9.5) * ks;
  for (let tries = 0; tries < 500 && gardens.length < wantG; tries++) {
    const north = tries < 300;
    const th = north ? -Math.PI + rand() * Math.PI : rand() * Math.PI * 2 - Math.PI;
    const r = rw(th) - 9 - gd / 2 - rand() * 6;
    const x = Math.cos(th) * r, z = Math.sin(th) * r, ry = Math.round((-th - Math.PI / 2) / (Math.PI / 8)) * (Math.PI / 8);
    if (gardens.some(g => Math.hypot(g.x - x, g.z - z) < gw * 1.3)) continue;
    if (!freeRect(x, z, gw + 1, gd + 1, ry, 4)) continue;
    gardens.push({ x, z, w: gw, d: gd, ry });
    markRect(x, z, gw + 1, gd + 1, ry, 2);
  }

  // ---- trees: rows along the main street and the stream, gardens, the square, orchards outside ----
  const trees = [];   // [kind, x, z, scale]  kind: 0 cypress, 1 plane, 2 poplar
  const T = (k, x, z, s = 1) => { trees.push([k, x, z, s]); set(x, z, 2); };
  {
    const xEnd = x1 - Lb[3] - 2;
    for (let x = mainGate.x + 6; x < xEnd; x += 4.6) for (const side of [-1, 1]) T(1, x, side * (mainW / 2 + 1.2), 0.9 + rand() * 0.2);
    for (let x = mainGate.x + 6; x < xEnd; x += 2) markRect(x, 0, 2.2, mainW + 4.6, 0, 2);
  }
  if (sq) for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) T(1, sq.x + sx * (sq.w / 2 - 1.8), sq.z + sz * (sq.d / 2 - 1.8), 1.1);
  for (const g of gardens) {
    const c = Math.cos(g.ry), s = Math.sin(g.ry), P = (lx, lz) => [g.x + lx * c + lz * s, g.z - lx * s + lz * c];
    for (let lx = -g.w / 2 + 1.6; lx <= g.w / 2 - 1.5; lx += 2.2) for (const lz of [-g.d / 2 + 1.6, g.d / 2 - 1.6]) { const [x, z] = P(lx, lz); trees.push([0, x, z, 0.85 + rand() * 0.2]); }
    for (const [lx, lz] of [[-g.w / 4, 0], [g.w / 4, 0]]) { const [x, z] = P(lx, lz); trees.push([1, x, z, 1.15]); }
  }
  if (stream) {
    for (let i = 1; i < stream.length - 1; i += 2) {
      const [x, z] = stream[i], [nx, nz] = stream[i + 1];
      const L = Math.hypot(nx - x, nz - z) || 1, ox = -(nz - z) / L, oz = (nx - x) / L;
      for (const side of [-1, 1]) {
        const tx = x + ox * side * 3.4, tz = z + oz * side * 3.4;
        if (Math.hypot(tx, tz) < rAt(tx, tz) + 4 || Math.hypot(tx, tz) > R + 70) continue;
        const c = cell(tx, tz); if (c >= 0 && occ[c]) continue;
        T((i + (side > 0 ? 1 : 0)) % 3 === 0 ? 2 : 1, tx, tz, 0.95 + rand() * 0.25);
      }
    }
  }
  { // poplars along the irrigation channel and the field block's outer edge
    const fbx = fb[0] - fb[2] / 2 - 1.8;
    for (let z = fb[1] - fb[3] / 2; z < fb[1] + fb[3] / 2; z += 3.2) { const c = cell(fbx, z); if (c >= 0 && !occ[c]) T(2, fbx, z, 0.9 + rand() * 0.2); }
    for (let x = fb[0] - fb[2] / 2 + 2; x < fb[0] + fb[2] / 2; x += 3.4) { const z = fb[1] - fb[3] / 2 - 2.4; const c = cell(x, z); if (c >= 0 && !occ[c]) T(2, x, z, 0.9 + rand() * 0.2); }
  }
  const orchards = { alborz: 7, valley: 5, foothill: 3, gorgan: 7, desert: 2 }[spec.setting] || 3;
  // the world's north (where the range rises) in this town's own frame: orchards stay on the plain
  const north = [(spec.mirror ? -1 : 1) * Math.sin(spec.rot), -Math.cos(spec.rot)], hilly = /alborz|valley|foothill/.test(spec.setting);
  for (let k = 0, tries = 0; k < orchards && tries < 300; tries++) {
    const th = -Math.PI * 0.95 + rand() * Math.PI * 1.25, r = rw(th) + 12 + rand() * 22;
    if (hilly && Math.cos(th) * north[0] + Math.sin(th) * north[1] > 0.15) continue;
    const x = Math.cos(th) * r, z = Math.sin(th) * r, cols = 3 + Math.floor(rand() * 3), rows = 3 + Math.floor(rand() * 2), sp = 3.6;
    const ry = -th + Math.PI / 2;
    if (!freeRect(x, z, cols * sp + 2, rows * sp + 2, ry, null)) continue;
    const c = Math.cos(ry), s = Math.sin(ry);
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const lx = (i - (cols - 1) / 2) * sp, lz = (j - (rows - 1) / 2) * sp;
      T(1, x + lx * c + lz * s, z - lx * s + lz * c, 0.68 + rand() * 0.12);
    }
    markRect(x, z, cols * sp + 2, rows * sp + 2, ry, 2);
    k++;
  }

  // ---- houses: fronting streets and lanes, then infill to a dense core ----
  const variants = spec.setting === 'desert' ? [0.25, 0.15, 0.3, 0.3, 0] : spec.setting === 'gorgan' ? [0.25, 0.15, 0, 0, 0.6] : spec.dry ? [0.45, 0.2, 0.25, 0.1, 0] : [0.5, 0.28, 0.17, 0.05, 0];
  const SIZES = [[4.2, 4.2], [3.4, 3.4], [3.7, 3.6], [3.6, 3.8], [3.9, 3.4]];
  const pickV = () => { let u = rand(); for (let i = 0; i < variants.length; i++) { if ((u -= variants[i]) < 0) return i; } return 0; };
  const houses = [];
  const cap = { 1: 230, 2: 380, 3: 640 }[tier] + (spec.capital ? 120 : 0);
  const tints = [[1, 1, 1], [1.07, 1.05, 1.01], [0.93, 0.9, 0.87], [1.03, 0.97, 0.93]];
  // `front` keeps the check clear of the street the house faces (its own road band may touch the facade).
  function tryHouse(x, z, ry, v, sc, front = 0) {
    const [w, d] = SIZES[v];
    if (!inside(x, z, 1 + Math.max(w, d) * sc * 0.5)) return false;
    const fx = -Math.sin(ry) * front / 2, fz = -Math.cos(ry) * front / 2;   // move the checked box back, away from the street
    if (!freeRect(x + fx, z + fz, w * sc - 0.2, d * sc - 0.2 - front, ry, 2.1, 0, true)) return false;
    // which district (and from which level) will take this plot
    let dl = 0, dd = -1;
    for (const [px, pz] of rectPts(x, z, w * sc, d * sc, ry, 0.6)) { const c = cell(px, pz); if (c >= 0 && zoneL[c] && (!dl || zoneL[c] < dl)) { dl = zoneL[c]; dd = zoneD[c]; } }
    houses.push([v, x, z, ry, sc, Math.floor(rand() * tints.length), dd, dl]);
    markRect(x, z, w * sc, d * sc, ry, 3);
    if (v === 0 && rand() < 0.5) {   // a tree in the courtyard keeps the town green from above
      const lx = 0.65 * sc, lz = 1.0 * sc;
      trees.push([rand() < 0.7 ? 1 : 0, x + lx * Math.cos(ry) + lz * Math.sin(ry), z - lx * Math.sin(ry) + lz * Math.cos(ry), 0.5 + rand() * 0.12, dd, dl]);
    }
    return true;
  }
  const dbg = { lanes: lanes.length, front: 0, infill: 0, freeInside: 0, cellsInside: 0, byV: [0, 0, 0, 0, 0], occ: [0, 0, 0, 0] };
  const fronted = roads.filter(r => r.kind !== 'main').concat(roads.filter(r => r.kind === 'main'));
  for (const r of fronted) {
    const pts = r.pts;
    for (let i = 0; i < pts.length - 1 && houses.length < cap; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
      for (const side of [-1, 1]) {
        const nx = -uz * side, nz = ux * side, ry = Math.atan2(-nx, -nz);
        for (let s = 1.2 + rand(); s < L - 0.5; ) {
          const v = pickV(), sc = 0.9 + rand() * 0.2, [w, d] = SIZES[v];
          let placed = false, o = r.w / 2 + r.setback;
          for (let row = 0; row < 3; row++) {
            const v2 = row ? pickV() : v, d2 = SIZES[v2][1] * sc;
            const ok = tryHouse(ax + ux * s + nx * (o + d2 / 2), az + uz * s + nz * (o + d2 / 2), ry + (rand() - 0.5) * 0.05, v2, sc, row ? 0 : 0.45);
            if (ok) { placed = true; o += d2 + 0.1 + rand() * 0.3; } else break;
          }
          s += placed ? w * sc + 0.15 + rand() * 0.35 : 0.8;
        }
      }
    }
  }
  dbg.front = houses.length;
  // infill: a fine scan so blocks close up (houses share walls, as in a real Persian quarter)
  for (let pass = 0; pass < 2; pass++) for (let gz = -R; gz < R && houses.length < cap; gz += 2.1) for (let gx = -R; gx < R && houses.length < cap; gx += 2.1) {
    const x = gx + (rand() - 0.5) * 0.8 + pass * 1.05, z = gz + (rand() - 0.5) * 0.8 + pass * 1.05;
    const c0 = cell(x, z); if (c0 < 0 || occ[c0]) continue;
    let ry = Math.floor(rand() * 4) * (Math.PI / 2);
    found: for (let d = 2; d < 9; d++) for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2, c = cell(x + Math.cos(ang) * d, z + Math.sin(ang) * d);
      if (c >= 0 && occ[c] === 1) { ry = Math.atan2(Math.cos(ang), Math.sin(ang)); break found; }
    }
    const sc = pass ? 0.8 + rand() * 0.12 : 0.88 + rand() * 0.2;
    if (!tryHouse(x, z, ry + (rand() - 0.5) * 0.08, pickV(), sc) && pass) tryHouse(x, z, ry, 1, 0.78);
  }

  dbg.infill = houses.length - dbg.front;
  for (const h of houses) dbg.byV[h[0]]++;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) * CS - E, z = (j + 0.5) * CS - E;
    if (!inside(x, z, 1.5)) continue;
    dbg.cellsInside++; dbg.occ[occ[j * N + i]]++;
  }
  // ---- figures' paths ----
  const caravan = [...outRoads[0].slice().reverse(), ...mainPts.slice(1, -1), [x1 - 1, 0]];
  const walks = roads.filter(r => r.kind !== 'main' || true).filter(r => lineLen(r.pts) > 12).map(r => r.pts);

  const sites = { bazaar, farm, granary: gr, barracks: bk, court };
  return {
    spec, R, ks, rw: Array.from({ length: 72 }, (_, i) => rw(-Math.PI + (i / 72) * 2 * Math.PI)),
    wall, roads, outRoads, squares, sq, ring, lm, gov, sites, mosques, gardens, trees, houses, fields, stream, bridge, qanat, channel,
    caravan, walks, fieldAnchor, dbg,
  };
}

// Catmull-Rom-ish smoothing of a polyline into n points per segment.
function curve(pts, n) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(j => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
export const wallRadiusAt = (L, x, z) => { const a = Math.atan2(z, x), i = ((a + Math.PI) / (2 * Math.PI)) * 72; const k = Math.floor(i) % 72, f = i - Math.floor(i); return L.rw[k] * (1 - f) + L.rw[(k + 1) % 72] * f; };
export { smooth };
