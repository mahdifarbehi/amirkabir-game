// Tiny geometry kit for the map: unit templates stamped into one growing vertex-colour buffer.
// Everything static in the map (towns, roads, figures' prototypes) is built with this, so a whole town is
// one draw call and no per-object THREE.Mesh is ever created. Colours are linear RGB triples.
import * as THREE from 'three';

const _c = new THREE.Color();
export function rgb(hex) { _c.set(hex); return [_c.r, _c.g, _c.b]; }
export function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
export function mul(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }

function mk() {
  const p = [], t = [];
  const m = {
    tri(a, b, c, top = 0) { p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); t.push(top, top, top); },
    quad(a, b, c, d, top = 0) { m.tri(a, b, c, top); m.tri(a, c, d, top); },
    done() { return { pos: new Float32Array(p), top: new Uint8Array(t), n: t.length }; },
  };
  return m;
}

// Unit box: x,z in -0.5..0.5, y in 0..1. No bottom face (never seen).
function boxT() {
  const m = mk(), a = -0.5, b = 0.5;
  m.quad([a, 1, b], [b, 1, b], [b, 1, a], [a, 1, a], 1);
  m.quad([a, 0, b], [b, 0, b], [b, 1, b], [a, 1, b]);
  m.quad([b, 0, a], [a, 0, a], [a, 1, a], [b, 1, a]);
  m.quad([b, 0, b], [b, 0, a], [b, 1, a], [b, 1, b]);
  m.quad([a, 0, a], [a, 0, b], [a, 1, b], [a, 1, a]);
  return m.done();
}
// Surface of revolution. profile: [[r,y]...] bottom to top; cap: flat lid at the last point.
function latheT(profile, n, phase = 0, cap = false) {
  const m = mk();
  const P = (a, r, y) => [r * Math.cos(a), y, r * Math.sin(a)];
  for (let i = 0; i < n; i++) {
    const a0 = phase + (i / n) * Math.PI * 2, a1 = phase + ((i + 1) / n) * Math.PI * 2;
    for (let j = 0; j < profile.length - 1; j++) {
      const [r0, y0] = profile[j], [r1, y1] = profile[j + 1];
      const A = P(a0, r0, y0), Bp = P(a1, r0, y0), C = P(a1, r1, y1), D = P(a0, r1, y1);
      if (r0 > 1e-6) m.tri(A, C, Bp);
      if (r1 > 1e-6) m.tri(A, D, C);
    }
    if (cap) { const [r, y] = profile[profile.length - 1]; m.tri([0, y, 0], P(a1, r, y), P(a0, r, y), 1); }
  }
  return m.done();
}
// Barrel vault along z: x,z in -0.5..0.5, y 0..1, slightly pointed.
function vaultT() {
  const m = mk(), pr = [[-0.5, 0], [-0.4, 0.55], [-0.2, 0.88], [0, 1], [0.2, 0.88], [0.4, 0.55], [0.5, 0]];
  for (let i = 0; i < pr.length - 1; i++) {
    const [x0, y0] = pr[i], [x1, y1] = pr[i + 1];
    m.quad([x0, y0, 0.5], [x1, y1, 0.5], [x1, y1, -0.5], [x0, y0, -0.5]);
    m.tri([0, 0, 0.5], [x1, y1, 0.5], [x0, y0, 0.5]);
    m.tri([0, 0, -0.5], [x0, y0, -0.5], [x1, y1, -0.5]);
  }
  return m.done();
}
// Flat cloth in the xy plane (x 0..1 along the fly, y 0..1), both faces.
function clothT(poly) {
  const m = mk();
  for (let i = 1; i < poly.length - 1; i++) {
    const a = [poly[0][0], poly[0][1], 0], b = [poly[i][0], poly[i][1], 0], c = [poly[i + 1][0], poly[i + 1][1], 0];
    m.tri(a, b, c); m.tri(a, c, b);
  }
  return m.done();
}
// Ridge tent along z.
function tentT() {
  const m = mk(), a = -0.5, b = 0.5;
  m.quad([a, 0, b], [0, 1, b * 0.8], [0, 1, a * 0.8], [a, 0, a]);
  m.quad([b, 0, a], [0, 1, a * 0.8], [0, 1, b * 0.8], [b, 0, b]);
  m.tri([a, 0, b], [b, 0, b], [0, 1, b * 0.8]);
  m.tri([b, 0, a], [a, 0, a], [0, 1, a * 0.8]);
  return m.done();
}

export const T = {
  box: boxT(),
  cyl6: latheT([[0.5, 0], [0.5, 1]], 6, 0, true),
  cyl8: latheT([[0.5, 0], [0.5, 1]], 8, Math.PI / 8, true),
  disc: latheT([[0.5, 0], [0.5, 1]], 20, 0, true),
  taper4: latheT([[0.707, 0], [0.5, 1]], 4, Math.PI / 4, true),      // battered tower / badgir
  cone4: latheT([[0.707, 0], [0, 1]], 4, Math.PI / 4),
  cone6: latheT([[0.5, 0], [0, 1]], 6),
  dome: latheT([[0.5, 0], [0.5, 0.18], [0.43, 0.5], [0.27, 0.8], [0, 1.08]], 8),          // Persian onion-ish dome
  domeLo: latheT([[0.5, 0], [0.4, 0.55], [0, 0.9]], 6),                                    // small roof dome
  hive: latheT([[0.5, 0], [0.47, 0.4], [0.33, 0.78], [0.12, 1], [0, 1.02]], 7),            // beehive granary
  cypress: latheT([[0.16, 0], [0.5, 0.22], [0.36, 0.62], [0, 1]], 5),
  round: latheT([[0.14, 0], [0.16, 0.3], [0.5, 0.48], [0.44, 0.8], [0, 1]], 6),            // plane tree: trunk + crown
  poplar: latheT([[0.12, 0], [0.14, 0.2], [0.5, 0.4], [0.3, 0.8], [0, 1]], 5),
  cyp4: latheT([[0.3, 0], [0.5, 0.25], [0, 1]], 4),                                         // cheap countryside trees
  round5: latheT([[0.16, 0], [0.5, 0.42], [0, 1]], 5),
  mist: latheT([[0.5, 0], [0.42, 0.6], [0.2, 1], [0, 1.05]], 14),
  vault: vaultT(),
  tent: tentT(),
  flagGov: clothT([[0, 0], [1, 0], [0.68, 0.5], [1, 1], [0, 1]]),     // swallow-tail (fan from the hoist corner)
  flagRebel: clothT([[0, 0], [1, 0], [1, 1], [0, 1]]),
  flagKhan: clothT([[0, 0], [1, 0.5], [0, 1]]),
  pennon: clothT([[0, 1], [0, 0.22], [0.5, 0], [1, 0.22], [1, 1]]),   // hanging standard with a pointed foot
};

export class Builder {
  constructor(cap = 6000) {
    this.p = new Float32Array(cap * 3); this.c = new Float32Array(cap * 3); this.n = 0;
    this.fx = 0; this.fy = 0; this.fz = 0; this.fc = 1; this.fs = 0; this.fr = 0; this.lo = 0.78;
    this.bx = 0; this.by = 0; this.bz = 0; this.br = 0;
  }
  // Two-level placement: base() is the town, sub() a building inside it (x,z in town coordinates).
  base(x, y, z, ry) { this.bx = x; this.by = y; this.bz = z; this.br = ry; return this.sub(0, 0, 0); }
  sub(x, z, ry = 0, y = 0) { const c = Math.cos(this.br), s = Math.sin(this.br); return this.frame(this.bx + x * c + z * s, this.by + y, this.bz - x * s + z * c, this.br + ry); }
  // Group frame: everything added afterwards is placed relative to (x,y,z) and turned by ry.
  frame(x = 0, y = 0, z = 0, ry = 0) { this.fx = x; this.fy = y; this.fz = z; this.fr = ry; this.fc = Math.cos(ry); this.fs = Math.sin(ry); return this; }
  _grow(extra) {
    const need = (this.n + extra) * 3;
    if (need <= this.p.length) return;
    let cap = this.p.length; while (cap < need) cap *= 2;
    const p = new Float32Array(cap), c = new Float32Array(cap);
    p.set(this.p.subarray(0, this.n * 3)); c.set(this.c.subarray(0, this.n * 3));
    this.p = p; this.c = c;
  }
  // Stamp a template. (x,y,z) base centre, (sx,sy,sz) size, ry turn, col body colour, col2 colour of the
  // top face (roofs), leanX/leanZ shear per unit height (cranes, gun barrels, leaning poles).
  add(t, x, y, z, sx, sy, sz, ry = 0, col, col2 = null, leanX = 0, leanZ = 0) {
    this._grow(t.n);
    const c = Math.cos(ry), s = Math.sin(ry), P = this.p, C = this.c, lo = this.lo;
    const { fc, fs, fx, fy, fz } = this;
    let o = this.n * 3;
    for (let i = 0; i < t.n; i++) {
      const px = t.pos[i * 3] * sx, py = t.pos[i * 3 + 1], pz = t.pos[i * 3 + 2] * sz;
      const ly = py * sy;
      const lx = px * c + pz * s + x + leanX * ly, lz = -px * s + pz * c + z + leanZ * ly;
      P[o] = lx * fc + lz * fs + fx; P[o + 1] = ly + y + fy; P[o + 2] = -lx * fs + lz * fc + fz;
      if (col2 && t.top[i]) { C[o] = col2[0]; C[o + 1] = col2[1]; C[o + 2] = col2[2]; }
      else { const f = lo + (1 - lo) * (py > 1 ? 1 : py); C[o] = col[0] * f; C[o + 1] = col[1] * f; C[o + 2] = col[2] * f; }
      o += 3;
    }
    this.n += t.n;
    return this;
  }
  box(x, y, z, sx, sy, sz, ry, col, col2) { return this.add(T.box, x, y, z, sx, sy, sz, ry, col, col2); }
  // Raw triangle in frame coordinates, one colour.
  tri(ax, ay, az, bx, by, bz, cx, cy, cz, col) {
    this._grow(3);
    const { fc, fs, fx, fy, fz } = this, P = this.p, C = this.c;
    let o = this.n * 3;
    P[o] = ax * fc + az * fs + fx; P[o + 1] = ay + fy; P[o + 2] = -ax * fs + az * fc + fz;
    P[o + 3] = bx * fc + bz * fs + fx; P[o + 4] = by + fy; P[o + 5] = -bx * fs + bz * fc + fz;
    P[o + 6] = cx * fc + cz * fs + fx; P[o + 7] = cy + fy; P[o + 8] = -cx * fs + cz * fc + fz;
    for (let k = 0; k < 9; k += 3) { C[o + k] = col[0]; C[o + k + 1] = col[1]; C[o + k + 2] = col[2]; }
    this.n += 3;
    return this;
  }
  // Flat quad seen from above: a,b,c,d given counter-clockwise when looking down (x right, z towards you).
  quad(ax, az, bx, bz, cx, cz, dx, dz, y, col) {
    this.tri(ax, y, az, bx, y, bz, cx, y, cz, col); this.tri(ax, y, az, cx, y, cz, dx, y, dz, col);
    return this;
  }
  // Flat rectangle on the ground, centre (x,z), size (w,d), turned by ry.
  rect(x, z, w, d, ry, y, col) {
    const c = Math.cos(ry), s = Math.sin(ry), hx = w / 2, hz = d / 2;
    const px = (u, v) => x + u * c + v * s, pz = (u, v) => z - u * s + v * c;
    return this.quad(px(-hx, hz), pz(-hx, hz), px(hx, hz), pz(hx, hz), px(hx, -hz), pz(hx, -hz), px(-hx, -hz), pz(-hx, -hz), y, col);
  }
  toGeometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, this.n * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.c.slice(0, this.n * 3), 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
  reset() { this.n = 0; this.base(0, 0, 0, 0); return this; }
}

// Seeded random helpers (layouts must be the same on every run).
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
