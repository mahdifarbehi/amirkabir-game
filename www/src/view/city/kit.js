// Geometry kit for the town close-up: one builder that writes flat-shaded triangles with vertex colours
// into plain arrays, then hands out a BufferGeometry. Every model in the city is made of these primitives.
// Our own design (docs/DESIGN.md section 6). Colours come from ../palette.js only.
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const cache = new Map();
// Linear-space colour from a palette hex, optionally mixed toward another hex (t) and scaled (k).
export function C(hex, k = 1, toward = null, t = 0) {
  const key = hex + '|' + k + '|' + toward + '|' + t;
  let c = cache.get(key);
  if (!c) {
    c = new THREE.Color(hex);
    if (toward) c.lerp(new THREE.Color(toward), t);
    if (k !== 1) c.multiplyScalar(k);
    cache.set(key, c);
  }
  return c;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3(), _r = new THREE.Vector3();

export class Geo {
  constructor(ao = true) { this.p = []; this.c = []; this.m = new THREE.Matrix4(); this.stack = []; this.ao = ao; }
  push(x = 0, y = 0, z = 0, ry = 0, s = 1, sy = s) {
    this.stack.push(this.m.clone());
    const t = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), new THREE.Vector3(s, sy, s));
    this.m.multiply(t);
    return this;
  }
  pop() { this.m = this.stack.pop(); return this; }
  get tris() { return this.p.length / 9; }

  // Convex polygon in local coords, fan triangulated. `ref` picks the outward side:
  // 'up' | 'down' | 'both' (two-sided) | [x,y,z] (away from that local point) | {axis:[x,z]} (away from a vertical axis).
  poly(pts, color, ref = 'up') {
    if (pts.length < 3) return;
    const w = pts.map(([x, y, z]) => new THREE.Vector3(x, y, z).applyMatrix4(this.m));
    let flip = false;
    if (ref === 'up' || ref === 'down') {
      _a.subVectors(w[1], w[0]); _b.subVectors(w[2], w[0]); _n.crossVectors(_a, _b);
      flip = ref === 'up' ? _n.y < 0 : _n.y > 0;
    } else if (ref !== 'both') {
      let cx = 0, cy = 0, cz = 0;
      for (const p of pts) { cx += p[0]; cy += p[1]; cz += p[2]; }
      cx /= pts.length; cy /= pts.length; cz /= pts.length;
      if (Array.isArray(ref)) _r.set(cx - ref[0], cy - ref[1], cz - ref[2]);
      else _r.set(cx - ref.axis[0], 0, cz - ref.axis[1]);
      _a.set(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2]);
      _b.set(pts[2][0] - pts[0][0], pts[2][1] - pts[0][1], pts[2][2] - pts[0][2]);
      _c.crossVectors(_a, _b);
      flip = _c.dot(_r) < 0;
    }
    const order = flip ? w.slice().reverse() : w;
    for (let i = 1; i < order.length - 1; i++) this._tri(order[0], order[i], order[i + 1], color);
    if (ref === 'both') { const rev = w.slice().reverse(); for (let i = 1; i < rev.length - 1; i++) this._tri(rev[0], rev[i], rev[i + 1], color); }
  }
  _tri(a, b, c, color) {
    this.p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    this.c.push(color.r, color.g, color.b, color.r, color.g, color.b, color.r, color.g, color.b);
  }

  // Box: centre x,z, base y, size w (x) h (y) d (z), optional yaw. Bottom face omitted.
  box(x, y, z, w, h, d, color, top = color, ry = 0) {
    if (ry) { this.push(x, 0, z, ry); x = 0; z = 0; }
    const hw = w / 2, hd = d / 2, y0 = y, y1 = y + h, o = [x, y + h / 2, z];
    this.poly([[x - hw, y1, z - hd], [x - hw, y1, z + hd], [x + hw, y1, z + hd], [x + hw, y1, z - hd]], top, 'up');
    this.poly([[x - hw, y0, z + hd], [x + hw, y0, z + hd], [x + hw, y1, z + hd], [x - hw, y1, z + hd]], color, o);
    this.poly([[x + hw, y0, z - hd], [x - hw, y0, z - hd], [x - hw, y1, z - hd], [x + hw, y1, z - hd]], color, o);
    this.poly([[x + hw, y0, z + hd], [x + hw, y0, z - hd], [x + hw, y1, z - hd], [x + hw, y1, z + hd]], color, o);
    this.poly([[x - hw, y0, z - hd], [x - hw, y0, z + hd], [x - hw, y1, z + hd], [x - hw, y1, z - hd]], color, o);
    if (ry) this.pop();
  }
  // Vertical prism / frustum with n sides; rt = top radius (0 = cone).
  prism(x, y, z, r, h, n, color, top = color, rt = r, rot = 0) {
    const ring = (rad, yy) => Array.from({ length: n }, (_, i) => { const a = rot + (i / n) * Math.PI * 2; return [x + Math.cos(a) * rad, yy, z + Math.sin(a) * rad]; });
    const b = ring(r, y), t = ring(rt, y + h);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (rt > 1e-4) this.poly([b[i], b[j], t[j], t[i]], color, { axis: [x, z] });
      else this.poly([b[i], b[j], [x, y + h, z]], color, { axis: [x, z] });
    }
    if (rt > 1e-4) this.poly(t, top, 'up');
  }
  // Surface of revolution, profile [[r, y], ...] from bottom to top; last r may be 0 (apex).
  lathe(x, y, z, profile, n, color, colorTop = color, rot = 0) {
    for (let k = 0; k < profile.length - 1; k++) {
      const [r0, y0] = profile[k], [r1, y1] = profile[k + 1];
      const col = k >= profile.length - 2 ? colorTop : color;
      for (let i = 0; i < n; i++) {
        const a0 = rot + (i / n) * Math.PI * 2, a1 = rot + ((i + 1) / n) * Math.PI * 2;
        const p00 = [x + Math.cos(a0) * r0, y + y0, z + Math.sin(a0) * r0], p01 = [x + Math.cos(a1) * r0, y + y0, z + Math.sin(a1) * r0];
        const p10 = [x + Math.cos(a0) * r1, y + y1, z + Math.sin(a0) * r1], p11 = [x + Math.cos(a1) * r1, y + y1, z + Math.sin(a1) * r1];
        const flat = Math.abs(y1 - y0) < 1e-6, ref = flat ? (r1 < r0 ? 'up' : 'down') : { axis: [x, z] };
        if (r1 < 1e-4) this.poly([p00, p01, p10], col, ref);
        else this.poly([p00, p01, p11, p10], col, ref);
      }
    }
  }
  dome(x, y, z, r, hk, n, color, rings = 4, colorTop = color) {
    const prof = [];
    for (let k = 0; k <= rings; k++) { const a = (k / rings) * Math.PI / 2; prof.push([Math.cos(a) * r, Math.sin(a) * r * hk]); }
    prof[prof.length - 1][0] = 0;
    this.lathe(x, y, z, prof, n, color, colorTop);
  }
  // Hip roof / pyramid over a w x d rectangle; ridge = ridge length along x.
  hip(x, y, z, w, d, h, color, ridge = 0) {
    const hw = w / 2, hd = d / 2, rr = ridge / 2, o = [x, y, z];
    const A = [x - hw, y, z - hd], B = [x + hw, y, z - hd], Cc = [x + hw, y, z + hd], D = [x - hw, y, z + hd];
    const P = [x - rr, y + h, z], Q = [x + rr, y + h, z];
    if (rr > 0) { this.poly([D, Cc, Q, P], color, o); this.poly([B, A, P, Q], color, o); }
    else { this.poly([D, Cc, P], color, o); this.poly([B, A, P], color, o); }
    this.poly([Cc, B, Q], color, o); this.poly([A, D, P], color, o);
  }
  // Flat polygon on the ground (2D points [x, z]) at height y.
  patch(pts, y, color) { this.poly(pts.map(([x, z]) => [x, y, z]), color, 'up'); }
  rect(x, z, w, d, y, color, ry = 0) {
    if (ry) this.push(x, 0, z, ry), x = 0, z = 0;
    this.patch([[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]], y, color);
    if (ry) this.pop();
  }
  // Ribbon along a 2D polyline; hf(x, z) gives ground height in the same coords.
  ribbon(pts, width, y, color, hf = null) {
    const hw = width / 2, L = pts.length, side = [];
    for (let i = 0; i < L; i++) {
      const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(L - 1, i + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1]; const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
      side.push([p[0] - dz * hw, p[1] + dx * hw, p[0] + dz * hw, p[1] - dx * hw]);
    }
    const H = (x, z) => (hf ? hf(x, z) : 0) + y;
    for (let i = 0; i < L - 1; i++) {
      const [l0x, l0z, r0x, r0z] = side[i], [l1x, l1z, r1x, r1z] = side[i + 1];
      this.poly([[l0x, H(l0x, l0z), l0z], [r0x, H(r0x, r0z), r0z], [r1x, H(r1x, r1z), r1z], [l1x, H(l1x, l1z), l1z]], color, 'up');
    }
  }
  ring(x, z, r0, r1, y, n, color) {
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      this.poly([[x + Math.cos(a0) * r0, y, z + Math.sin(a0) * r0], [x + Math.cos(a1) * r0, y, z + Math.sin(a1) * r0], [x + Math.cos(a1) * r1, y, z + Math.sin(a1) * r1], [x + Math.cos(a0) * r1, y, z + Math.sin(a0) * r1]], color, 'up');
    }
  }
  disc(x, z, r, y, n, color) { this.poly(Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; }), color, 'up'); }
  // Dark pointed-arch opening on a wall face that looks toward +z (local), at depth z.
  arch(x, y, z, w, h, color) {
    const s = Math.min(w * 0.55, h * 0.4);
    this.poly([[x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h - s, z], [x, y + h, z], [x - w / 2, y + h - s, z]], color, [x, y + h / 2, z - 1]);
  }
  // Two-sided sheet (flags), points in local coords.
  sheet(pts, color) { this.poly(pts, color, 'both'); }

  geometry() {
    const pos = new Float32Array(this.p), col = new Float32Array(this.c), nor = new Float32Array(pos.length);
    for (let i = 0; i < pos.length; i += 9) {
      _a.set(pos[i + 3] - pos[i], pos[i + 4] - pos[i + 1], pos[i + 5] - pos[i + 2]);
      _b.set(pos[i + 6] - pos[i], pos[i + 7] - pos[i + 1], pos[i + 8] - pos[i + 2]);
      _n.crossVectors(_a, _b).normalize();
      for (let k = 0; k < 3; k++) { nor[i + 3 * k] = _n.x; nor[i + 3 * k + 1] = _n.y; nor[i + 3 * k + 2] = _n.z; }
      if (this.ao && _n.y < 0.7) { // soft darkening at the foot of walls: grounds every shape
        for (let k = 0; k < 3; k++) {
          const f = 0.8 + 0.2 * Math.min(1, Math.max(0, pos[i + 3 * k + 1] / 2.2));
          col[i + 3 * k] *= f; col[i + 3 * k + 1] *= f; col[i + 3 * k + 2] *= Math.min(1, f * 1.04);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeBoundingSphere();
    return g;
  }
}

// Seeded PRNG (mulberry32), string hash, smoothstep.
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function hashStr(s) { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
