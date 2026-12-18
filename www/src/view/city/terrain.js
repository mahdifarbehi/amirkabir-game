// Ground and backdrop for a town: a flat plain under the town and its fields, a range of mountains to the
// north (snowy Alborz for Tehran), desert hills and salt for desert towns, green hills and the sea for
// Astarabad. World coordinates (north = -z). Heights and colours are plain arrays, cached per town.
import { PAL } from '../palette.js';
import { C, rng, smooth } from './kit.js';
import { wallRadiusAt } from './layout.js';

export function frame(spec) {
  const m = spec.mirror ? -1 : 1, c = Math.cos(spec.rot), s = Math.sin(spec.rot);
  return {
    toWorld: (x, z) => { const xm = x * m; return [xm * c + z * s, -xm * s + z * c]; },
    toLocal: (X, Z) => { const xm = X * c - Z * s, z = X * s + Z * c; return [xm * m, z]; },
  };
}

// base: gap from the wall to the foot of the range; H: range height; snow: snow line; peaks sit at base + spread.
export const CFG = {
  alborz:   { base: 12, H: 74, snow: 25, east: 0, spread: [18, 30], frame: [30, 34] },
  desert:   { base: 40, H: 17, snow: 999, east: 0, salt: true, spread: [30, 40], frame: [22, 2] },
  foothill: { base: 26, H: 30, snow: 999, east: 15, spread: [26, 40], frame: [36, 14] },
  valley:   { base: 20, H: 50, snow: 27, east: 0, south: 12, spread: [22, 36], frame: [32, 26] },
  gorgan:   { base: 40, H: 13, snow: 999, east: 26, sea: true, spread: [30, 40], frame: [44, 8] },
};

export function makeGround(L) {
  const spec = L.spec, R = L.R, F = frame(spec);
  const cfg = { ...CFG[spec.setting] };
  if (spec.setting === 'foothill' && spec.snow) { cfg.H = 42; cfg.snow = 26; cfg.frame = [34, 22]; }
  const rand = rng(spec.seed ^ 0x51ab);
  const peaks = [];
  for (let i = -7; i <= 7; i++) peaks.push([i * 36 + (rand() - 0.5) * 16, -(R + cfg.base + cfg.spread[0] + rand() * cfg.spread[1]), cfg.H * (0.62 + rand() * 0.48), 26 + rand() * 16]);
  const seaAt = (X, Z) => cfg.sea && X + R + 42 + 9 * Math.sin(Z / 21) < 0 && Z + R * 0.35 + 6 * Math.sin(X / 17) < 0;
  function relief(X, Z) {
    let h = 0;
    const d = -Z - (R + cfg.base);
    if (d > 0) {
      const body = cfg.H * 0.45 * smooth(0, 55, d) * (0.72 + 0.28 * Math.sin(X / 31 + 1.3 * Math.sin(Z / 23)));
      let p = 0;
      for (const [px, pz, ph, pr] of peaks) { const q = ((X - px) ** 2 + (Z - pz) ** 2) / (pr * pr); if (q < 5) p = Math.max(p, ph * Math.exp(-q)); }
      const ribs = Math.abs(Math.sin(X / 9.5 + Z / 13)) * 2.2 * smooth(0, 30, d) * (cfg.H / 40);
      h = Math.max(body, p * smooth(0, 20, d)) + ribs;
    }
    if (cfg.east) { const e = X - (R + 52); if (e > 0) h = Math.max(h, cfg.east * smooth(0, 60, e) * (0.62 + 0.38 * Math.sin(Z / 19 + X / 37)) + Math.abs(Math.sin(Z / 8 + X / 12)) * 1.4 * smooth(0, 30, e)); }
    if (cfg.south) { const s = Z - (R + 110); if (s > 0) h = Math.max(h, cfg.south * smooth(0, 60, s) * (0.6 + 0.4 * Math.sin(X / 23))); }
    return h;
  }
  function H(X, Z) {
    if (seaAt(X, Z)) return -0.8;
    const [x, z] = F.toLocal(X, Z);
    return relief(X, Z) * smooth(R + 8, R + 26, Math.hypot(x, z));
  }
  const tmp = { r: 0, g: 0, b: 0 };
  function mixc(a, b, t) { return { r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t }; }
  function colour(X, Z, y) {
    const n = 0.5 + 0.25 * Math.sin(X * 0.13 + 2 * Math.sin(Z * 0.09)) + 0.25 * Math.sin(Z * 0.11 + X * 0.05);
    if (seaAt(X, Z)) { const coast = X + R + 42 + 9 * Math.sin(Z / 21); return mixc(C(PAL.seaShallow), C(PAL.sea), smooth(-2, -26, coast)); }
    const [x, z] = F.toLocal(X, Z), r = Math.hypot(x, z), rw = wallRadiusAt(L, x, z);
    let col;
    if (r < rw - 0.4) col = mixc(C(PAL.plainWarm, 1, PAL.adobeLight, 0.5), C(PAL.apricot, 1, PAL.adobeLight, 0.35), n);
    else {
      const far = smooth(R + 25, R + 110, r);
      switch (spec.setting) {
        case 'alborz': col = mixc(mixc(C(PAL.meadow), C(PAL.oasis), n), mixc(C(PAL.plain), C(PAL.plainWarm), n), far * 0.7); break;
        case 'desert': col = mixc(mixc(C(PAL.oasis, 1, PAL.sand, 0.5), C(PAL.plain), n), mixc(C(PAL.sand), C(PAL.plainWarm), n), far);
          col = mixc(col, mixc(C(PAL.salt), C(PAL.saltShade), n * 0.7), smooth(R + 48, R + 95, Z)); break;
        case 'valley': col = mixc(mixc(C(PAL.meadow), C(PAL.oasis), n), mixc(C(PAL.oasis), C(PAL.plain), n), far * 0.6); break;
        case 'gorgan': col = mixc(C(PAL.gorgan), C(PAL.meadow), n); break;
        default: col = mixc(mixc(C(PAL.oasis, 1, PAL.plain, 0.45), C(PAL.plain), n), mixc(C(PAL.plain), C(PAL.foothill, 1, PAL.plainWarm, 0.5), n), far);
          if (spec.dry) col = mixc(col, C(PAL.sand), 0.35);
      }
      col = mixc(col, C(PAL.plainWarm, 0.97), 0.4 * (1 - smooth(rw, rw + 14, r)));
    }
    if (y > 1.2) {
      col = mixc(col, mixc(C(PAL.foothill, 1, PAL.oasis, 0.25), C(PAL.foothill, 0.95, PAL.rock, 0.2), n), smooth(1.2, 9, y));
      col = mixc(col, C(PAL.rock, 1.08, PAL.foothill, 0.3), smooth(10, 26, y + 4 * n) * 0.85);
      col = mixc(col, C(PAL.rockDeep, 1.1), smooth(28, 48, y + 5 * n) * 0.6);
      if (spec.setting === 'gorgan') col = mixc(col, C(PAL.cypressLight, 1, PAL.gorgan, 0.5), 0.55 * smooth(2, 9, y));
      col = mixc(col, C(PAL.snow), smooth(cfg.snow - 1.5, cfg.snow + 2.5, y + 6 * n - 3));
    }
    const k = 0.965 + 0.07 * n;
    return { r: col.r * k, g: col.g * k, b: col.b * k };
  }
  function build() {
    const N = 132, E = R + 240;
    const map = u => E * (0.32 * u + 0.68 * u * u * u);
    const gx = new Float32Array(N + 1), hs = new Float32Array((N + 1) * (N + 1));
    for (let i = 0; i <= N; i++) gx[i] = map(-1 + (2 * i) / N);
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) hs[j * (N + 1) + i] = H(gx[i], gx[j]);
    const pos = new Float32Array(N * N * 18), col = new Float32Array(N * N * 18);
    let o = 0;
    const put = (a, b, c) => {
      const yy = (a[1] + b[1] + c[1]) / 3, cc = colour((a[0] + b[0] + c[0]) / 3, (a[2] + b[2] + c[2]) / 3, yy);
      for (const v of [a, b, c]) { pos[o] = v[0]; pos[o + 1] = v[1]; pos[o + 2] = v[2]; col[o] = cc.r; col[o + 1] = cc.g; col[o + 2] = cc.b; o += 3; }
    };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const P = (ii, jj) => [gx[ii], hs[jj * (N + 1) + ii], gx[jj]];
      const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
      if ((i + j) % 2) { put(a, d, b); put(b, d, c); } else { put(a, d, c); put(a, c, b); }
    }
    return { pos, col };
  }
  // Forest on green hills (Astarabad) and a few trees on other foothills: world positions with heights.
  function hillTrees() {
    // wooded hills for Astarabad; elsewhere only a few trees at the very foot of the range, never on rock or snow
    const green = spec.setting === 'gorgan', want = green ? 220 : spec.setting === 'alborz' || spec.setting === 'valley' ? 30 : 0;
    const out = [];
    for (let k = 0, tries = 0; k < want && tries < want * 40; tries++) {
      const X = (rand() - (green ? 0.1 : 0.5)) * (R + 200), Z = -(rand() * (R + 170)) + (green ? 70 : 0);
      const y = H(X, Z);
      if (y < (green ? 1.5 : 0.6) || y > (green ? 24 : 5)) continue;
      out.push([X, y, Z, rand() < 0.55 ? 0 : 1, 0.9 + rand() * 0.5]); k++;
    }
    return out;
  }
  return { H, build, hillTrees, F, cfg };
}
