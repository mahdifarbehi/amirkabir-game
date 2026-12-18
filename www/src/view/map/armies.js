// Armies: tiny figures at the scale of the houses, drawn instanced, under one tall banner whose SHAPE and
// colour say whose they are (gov swallow-tail emerald and gold, rebel square crimson, khan triangle slate).
import * as THREE from 'three';
import { PAL } from '../palette.js';
import { Builder, T, rgb, mix, mul } from './builder.js';
import { flag, gun } from './towns.js';

const K = {}; for (const k in PAL) K[k] = rgb(PAL[k]);
const SIDES = ['gov', 'rebel', 'khan'];
const LOOK = {
  gov:   { coat: K.gov, hat: K.ink, horse: mix(K.timber, K.adobeDark, 0.3) },
  rebel: { coat: K.rebel, hat: K.plaster, horse: mul(K.timber, 0.6) },
  khan:  { coat: K.khan, hat: K.adobe, horse: K.adobeLight },
};
function infGeo(side) {
  const B = new Builder(200), L = LOOK[side]; B.lo = 0.55;
  B.add(T.box, 0, 0, 0, 0.11, 0.2, 0.08, 0, L.coat, L.coat);
  B.add(T.box, 0, 0.2, 0, 0.075, 0.1, 0.075, 0, L.hat, L.hat);
  B.add(T.box, 0.07, 0.06, 0.02, 0.02, 0.3, 0.02, 0, K.ink, K.ink, 0, -0.15);
  return B.toGeometry();
}
function cavGeo(side) {
  const B = new Builder(400), L = LOOK[side]; B.lo = 0.7;
  B.add(T.box, 0, 0.12, 0, 0.11, 0.13, 0.32, 0, L.horse, L.horse);
  B.add(T.box, 0, 0, 0.11, 0.09, 0.13, 0.04, 0, mul(L.horse, 0.75), L.horse); B.add(T.box, 0, 0, -0.12, 0.09, 0.13, 0.04, 0, mul(L.horse, 0.75), L.horse);
  B.add(T.box, 0, 0.2, 0.14, 0.06, 0.17, 0.07, 0, L.horse, L.horse, 0, 0.45);
  B.add(T.box, 0, 0.25, -0.02, 0.1, 0.16, 0.08, 0, L.coat, L.coat);
  B.add(T.box, 0, 0.41, -0.02, 0.07, 0.09, 0.07, 0, L.hat, L.hat);
  return B.toGeometry();
}
function gunGeo(side) {
  const B = new Builder(300), L = LOOK[side];
  gun(B, 0, 0, 0);
  B.add(T.box, 0.16, 0, -0.1, 0.1, 0.2, 0.08, 0, L.coat, L.coat); B.add(T.box, 0.16, 0.2, -0.1, 0.07, 0.09, 0.07, 0, L.hat, L.hat);
  return B.toGeometry();
}
function bannerGeo(side) {
  const B = new Builder(200);
  B.add(T.box, 0, 0, 0, 0.05, 2.5, 0.05, 0, K.timber, K.timber); B.add(T.cyl6, 0, 2.5, 0, 0.12, 0.12, 0.12, 0, K.gold, K.goldLight);
  flag(B, side, 0.025, 1.72, 0, 1.15, 0.2);
  return B.toGeometry();
}

export function createArmies(material, heightAt) {
  const group = new THREE.Group();
  const cap = { inf: 560, cav: 240, art: 48, ban: 40 };
  const mesh = {};
  for (const s of SIDES) {
    mesh[s] = { inf: new THREE.InstancedMesh(infGeo(s), material, cap.inf), cav: new THREE.InstancedMesh(cavGeo(s), material, cap.cav),
      art: new THREE.InstancedMesh(gunGeo(s), material, cap.art), ban: new THREE.InstancedMesh(bannerGeo(s), material, cap.ban) };
    for (const k in mesh[s]) { const m = mesh[s][k]; m.count = 0; m.frustumCulled = false; m.matrixAutoUpdate = false; group.add(m); }
  }
  const recs = new Map();
  let figCap = { inf: 48, cav: 20, art: 6 }, perFig = 60, bannerScale = 1;

  function put(arr, i, x, y, z, ry, s) {
    const c = Math.cos(ry) * s, sn = Math.sin(ry) * s, o = i * 16;
    arr[o] = c; arr[o + 1] = 0; arr[o + 2] = -sn; arr[o + 3] = 0;
    arr[o + 4] = 0; arr[o + 5] = s; arr[o + 6] = 0; arr[o + 7] = 0;
    arr[o + 8] = sn; arr[o + 9] = 0; arr[o + 10] = c; arr[o + 11] = 0;
    arr[o + 12] = x; arr[o + 13] = y; arr[o + 14] = z; arr[o + 15] = 1;
  }
  // Write one army's instances at its anchor. t > 0 means it is marching (figures bob); grow scales pop-ins.
  function place(id, x, z, ry, t = 0, grow = 1) {
    const r = recs.get(id); if (!r) return;
    r.x = x; r.z = z; r.ry = ry;
    const M = mesh[r.side], c = Math.cos(ry), s = Math.sin(ry);
    const cols = t ? Math.min(4, Math.max(1, r.nI)) : Math.min(8, Math.max(1, Math.ceil(Math.sqrt(r.nI * 2)))), rows = Math.ceil(r.nI / cols);
    const flat = r.flat;
    let a = M.inf.instanceMatrix.array;
    for (let i = 0; i < r.nI; i++) {
      const lx = ((i % cols) - (cols - 1) / 2) * 0.2, lz = -((i / cols) | 0) * 0.24;
      const wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
      put(a, r.oI + i, wx, (flat ? 0.06 : heightAt(wx, wz) + 0.1) + (t ? Math.abs(Math.sin(t * 9 + i * 1.7)) * 0.03 : 0), wz, ry, grow);
    }
    a = M.cav.instanceMatrix.array;
    const back = -rows * 0.24 - 0.2;
    for (let i = 0; i < r.nC; i++) {
      const cc = t ? 2 : 6, lx = ((i % cc) - (Math.min(cc, r.nC) - 1) / 2) * 0.36, lz = back - ((i / cc) | 0) * 0.5;
      const wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
      put(a, r.oC + i, wx, (flat ? 0.06 : heightAt(wx, wz) + 0.1) + (t ? Math.abs(Math.sin(t * 7 + i * 2.1)) * 0.045 : 0), wz, ry, grow);
    }
    a = M.art.instanceMatrix.array;
    for (let i = 0; i < r.nG; i++) {
      const lx = (i - (r.nG - 1) / 2) * 0.5, lz = 0.55, wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
      put(a, r.oG + i, wx, flat ? 0.06 : heightAt(wx, wz) + 0.1, wz, ry, grow);
    }
    const bx = x + (-cols * 0.1 - 0.3) * c + 0.35 * s, bz = z - (-cols * 0.1 - 0.3) * s + 0.35 * c;
    r.bx = bx; r.bz = bz; r.by = flat ? 0.06 : heightAt(bx, bz) + 0.1;
    put(M.ban.instanceMatrix.array, r.oB, bx, r.by, bz, 0, bannerScale * (0.55 + 0.45 * grow));
    M.inf.instanceMatrix.needsUpdate = M.cav.instanceMatrix.needsUpdate = M.art.instanceMatrix.needsUpdate = M.ban.instanceMatrix.needsUpdate = true;
  }
  // Battle stage: each arm at its own spot. o: { ix,iz,iry,iy,line, cx,cz,cry, gx,gz,gry, bx,bz, alive 0..1, spread, scale, t }
  function placeParts(id, o) {
    const r = recs.get(id); if (!r) return;
    const M = mesh[r.side], al = o.alive == null ? 1 : o.alive, sc = o.scale == null ? 1 : o.scale, sp = o.spread || 1, t = o.t || 0;
    let c = Math.cos(o.iry), s = Math.sin(o.iry), a = M.inf.instanceMatrix.array, live = Math.ceil(r.nI * al - 0.001);
    const cols = o.line ? Math.min(Math.max(1, r.nI), o.line) : Math.min(10, Math.max(1, Math.ceil(Math.sqrt(r.nI * 1.7))));
    for (let i = 0; i < r.nI; i++) {
      const lx = ((i % cols) - (cols - 1) / 2) * 0.2 * sp, lz = -((i / cols) | 0) * 0.24 * sp;
      const wx = o.ix + lx * c + lz * s, wz = o.iz - lx * s + lz * c;
      put(a, r.oI + i, wx, (o.iy != null ? o.iy : Math.max(0.06, heightAt(wx, wz) + 0.07)) + (t ? Math.abs(Math.sin(t * 9 + i * 1.7)) * 0.03 : 0), wz, o.iry, i < live ? sc : 0);
    }
    c = Math.cos(o.cry); s = Math.sin(o.cry); a = M.cav.instanceMatrix.array; live = Math.ceil(r.nC * al - 0.001);
    for (let i = 0; i < r.nC; i++) {
      const lx = ((i % 5) - (Math.min(5, r.nC) - 1) / 2) * 0.4 * sp, lz = -((i / 5) | 0) * 0.62 * sp;
      const wx = o.cx + lx * c + lz * s, wz = o.cz - lx * s + lz * c;
      put(a, r.oC + i, wx, Math.max(0.06, heightAt(wx, wz) + 0.07) + (t ? Math.abs(Math.sin(t * 7 + i * 2.1)) * 0.045 : 0), wz, o.cry, i < live ? sc : 0);
    }
    c = Math.cos(o.gry); s = Math.sin(o.gry); a = M.art.instanceMatrix.array; live = Math.ceil(r.nG * al - 0.001);
    for (let i = 0; i < r.nG; i++) { const lx = (i - (r.nG - 1) / 2) * 0.5, wx = o.gx + lx * c, wz = o.gz - lx * s; put(a, r.oG + i, wx, Math.max(0.06, heightAt(wx, wz) + 0.07), wz, o.gry, i < live ? sc : 0); }
    r.x = o.ix; r.z = o.iz; r.bx = o.bx; r.bz = o.bz; r.by = Math.max(0.06, heightAt(o.bx, o.bz) + 0.07);
    put(M.ban.instanceMatrix.array, r.oB, o.bx, r.by, o.bz, 0, sc > 0.05 ? bannerScale : 0);
    M.inf.instanceMatrix.needsUpdate = M.cav.instanceMatrix.needsUpdate = M.art.instanceMatrix.needsUpdate = M.ban.instanceMatrix.needsUpdate = true;
  }
  // list: [{ id, side, inf, cav, art, x, z, ry, flat }]
  function sync(list) {
    recs.clear();
    const n = { gov: { inf: 0, cav: 0, art: 0, ban: 0 }, rebel: { inf: 0, cav: 0, art: 0, ban: 0 }, khan: { inf: 0, cav: 0, art: 0, ban: 0 } };
    for (const a of list) {
      const side = mesh[a.side] ? a.side : 'rebel', c = n[side];
      const nI = a.inf > 0 ? Math.min(figCap.inf, Math.max(1, Math.round(a.inf / perFig)), cap.inf - c.inf) : 0;
      const nC = a.cav > 0 ? Math.min(figCap.cav, Math.max(1, Math.round(a.cav / perFig)), cap.cav - c.cav) : 0;
      const nG = a.art > 0 ? Math.min(figCap.art, Math.max(1, Math.round(a.art)), cap.art - c.art) : 0;
      if (c.ban >= cap.ban) continue;
      recs.set(a.id, { id: a.id, side, nI, nC, nG, oI: c.inf, oC: c.cav, oG: c.art, oB: c.ban, flat: !!a.flat, x: a.x, z: a.z, ry: a.ry || 0, bx: a.x, bz: a.z, by: 0 });
      c.inf += nI; c.cav += nC; c.art += nG; c.ban++;
    }
    for (const s of SIDES) for (const k of ['inf', 'cav', 'art', 'ban']) mesh[s][k].count = n[s][k];
    for (const a of list) place(a.id, a.x, a.z, a.ry || 0, a.col ? 0.001 : 0);
  }
  return {
    group, sync, place, placeParts, recs,
    setFlat(id, flat) { const r = recs.get(id); if (r) r.flat = flat; },
    setBannerScale(s) { if (Math.abs(s - bannerScale) < 0.01) return; bannerScale = s; for (const r of recs.values()) { put(mesh[r.side].ban.instanceMatrix.array, r.oB, r.bx, r.by, r.bz, 0, s); mesh[r.side].ban.instanceMatrix.needsUpdate = true; } },
    bannerScale: () => bannerScale,
    setQuality(q) { figCap = q === 'low' ? { inf: 24, cav: 10, art: 4 } : q === 'high' ? { inf: 64, cav: 28, art: 8 } : { inf: 48, cav: 20, art: 6 }; },
    setShadows(on) { for (const s of SIDES) for (const k in mesh[s]) mesh[s][k].castShadow = on; },
    dispose() { for (const s of SIDES) for (const k in mesh[s]) { mesh[s][k].geometry.dispose(); mesh[s][k].dispose(); } },
  };
}
