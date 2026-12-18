// Life inside the one government town the camera is close to: people in the streets and by the bazaar
// (more with every bazaar level), loiterers on the maidan, a camel string coming in through the south
// gate, builders on a site under construction. Two instanced meshes, only filled for the nearest town;
// far away the group is hidden and costs nothing.
import * as THREE from 'three';
import { PAL } from '../palette.js';
import { Builder, T, rgb, mix, mul, rng } from './builder.js';
import { wallR, toWorld } from './layout.js';
import { siteCentre, bazaarBays } from './towns.js';

const K = {}; for (const k in PAL) K[k] = rgb(PAL[k]);
const { PI, sin, cos, min, max, abs, atan2, hypot, floor } = Math;
const ROBES = ['#f4ead4', '#27468f', '#e0a020', '#c9566b', '#2f9a8f', '#8a5a3c', '#f4ead4', '#3d3a52', '#b8c9a0', '#d98a4a'];

function personGeo() {
  const B = new Builder(120), w = [1, 1, 1]; B.lo = 0.62;
  B.add(T.box, 0, 0, 0, 0.1, 0.19, 0.08, 0, w, w);
  B.add(T.box, 0, 0.19, 0, 0.065, 0.06, 0.065, 0, [0.62, 0.42, 0.3], [0.62, 0.42, 0.3]);
  B.add(T.box, 0, 0.25, 0, 0.085, 0.035, 0.085, 0, w, w);
  return B.toGeometry();
}
function camelGeo() {
  const B = new Builder(400), c = mix(K.adobe, K.adobeDark, 0.5); B.lo = 0.7;
  B.add(T.box, 0, 0.14, 0, 0.1, 0.12, 0.28, 0, c, c);
  B.add(T.box, 0, 0, 0.1, 0.08, 0.15, 0.035, 0, mul(c, 0.8), c); B.add(T.box, 0, 0, -0.1, 0.08, 0.15, 0.035, 0, mul(c, 0.8), c);
  B.add(T.box, 0, 0.2, 0.13, 0.05, 0.2, 0.05, 0, c, c, 0, 0.4); B.add(T.box, 0, 0.38, 0.22, 0.055, 0.055, 0.1, 0, c, c);
  B.add(T.box, 0, 0.22, -0.02, 0.17, 0.11, 0.15, 0, K.saffron, K.rose);
  return B.toGeometry();
}

export function createTownLife(material, heightAt, fx) {
  const CAP_P = 72, CAP_C = 8;
  const people = new THREE.InstancedMesh(personGeo(), material, CAP_P), camels = new THREE.InstancedMesh(camelGeo(), material, CAP_C);
  for (const m of [people, camels]) { m.count = 0; m.frustumCulled = false; m.matrixAutoUpdate = false; }
  const group = new THREE.Group(); group.add(people, camels); group.visible = false;
  const agents = [];                               // { camel, ax, az, bx, bz, len, speed, ph, pause, work }
  for (let i = 0; i < CAP_P + CAP_C; i++) agents.push({ camel: false, ax: 0, az: 0, bx: 0, bz: 0, len: 1, speed: 1, ph: 0, pause: 0, work: false });
  let nA = 0, sig = '', dense = 1, siteX = 0, siteZ = 0, building = false, puff = 0;
  const _a = { x: 0, z: 0 }, _b = { x: 0, z: 0 }, _c = new THREE.Color();

  function put(arr, i, x, y, z, ry, s) {
    const c = cos(ry) * s, sn = sin(ry) * s, o = i * 16;
    arr[o] = c; arr[o + 1] = 0; arr[o + 2] = -sn; arr[o + 3] = 0; arr[o + 4] = 0; arr[o + 5] = s; arr[o + 6] = 0; arr[o + 7] = 0;
    arr[o + 8] = sn; arr[o + 9] = 0; arr[o + 10] = c; arr[o + 11] = 0; arr[o + 12] = x; arr[o + 13] = y; arr[o + 14] = z; arr[o + 15] = 1;
  }
  // t: layout town, c: { owner, b, build } as drawn; null clears
  function setTown(t, c) {
    const s = t && c && c.owner === 'gov' ? t.id + '|' + c.b.bazaar + c.b.farm + c.b.granary + c.b.barracks + '|' + (c.build ? c.build.b : '') + '|' + dense : '';
    if (s === sig) return; sig = s;
    nA = 0; people.count = camels.count = 0; group.visible = !!s; building = false;
    if (!s) return;
    const R = t.R, rnd = rng(t.seed + 77), sg = wallR(t, PI / 2), lvl = c.b.bazaar | 0, n = bazaarBays(t, lvl), z0 = 0.17 * R, zEnd = z0 + n * 0.84;
    let nP = 0, nC = 0;
    const walk = (x0, z0_, x1, z1, speed, pause, work) => {
      if (nP >= CAP_P) return null;
      const a = agents[nA++]; toWorld(t, x0, z0_, _a); toWorld(t, x1, z1, _b);
      a.camel = false; a.ax = _a.x; a.az = _a.z; a.bx = _b.x; a.bz = _b.z; a.len = max(0.05, hypot(_b.x - _a.x, _b.z - _a.z)); a.speed = speed; a.pause = pause; a.work = !!work;
      a.ph = rnd() * (2 * a.len + 2 * pause * speed);
      people.setColorAt(nP++, _c.set(work ? '#f4ead4' : ROBES[floor(rnd() * ROBES.length)]));
      return a;
    };
    const many = k => max(1, Math.round(k * dense));
    // the gate road, from the bazaar's south portal out through the gate
    for (let i = 0; i < many(2 + t.tier + lvl); i++) { const x = (i % 2 ? 1 : -1) * (0.14 + rnd() * 0.14); walk(x, zEnd + 0.5 + rnd(), x, sg + 1.5 + rnd() * 2.5, 0.32 + rnd() * 0.16, 1 + rnd() * 3); }
    // shoppers along the awnings on both sides of the arcade, drifting from stall to stall
    if (n) for (let i = 0; i < many(lvl * (2 + t.tier)); i++) {
      const sx = i % 2 ? 1 : -1, x = sx * (1.24 + rnd() * 0.16), za = z0 + rnd() * n * 0.84, zb = min(zEnd, max(z0, za + (rnd() - 0.5) * 3.2));
      walk(x, za, x + (rnd() - 0.5) * 0.1, zb, 0.2 + rnd() * 0.12, 2 + rnd() * 4);
    }
    // the cross street on both sides of the maidan, and the short street to the palace
    for (let i = 0; i < many(t.tier + 1); i++) { const sx = i % 2 ? 1 : -1, z = -0.04 * R + (rnd() - 0.5) * 0.36; walk(sx * 0.21 * R, z, sx * (0.4 * R - rnd()), z, 0.3 + rnd() * 0.14, 1 + rnd() * 3); }
    for (let i = 0; i < many(t.tier - 1); i++) { const x = (i % 2 ? 1 : -1) * 0.14; walk(x, -0.19 * R, x, -0.43 * R, 0.3 + rnd() * 0.1, 2 + rnd() * 3); }
    // people standing about on the maidan
    const mw = 0.36 * R, md = 0.26 * R;
    for (let i = 0; i < many(t.tier + 1); i++) { const a = rnd() * PI * 2, x = cos(a) * mw * 0.38, z = -0.04 * R + sin(a) * md * 0.36; walk(x, z, x + (rnd() - 0.5) * 0.5, z + (rnd() - 0.5) * 0.3, 0.07, 5 + rnd() * 6); }
    // builders round a site under construction
    if (c.build && c.build.b) {
      const sc = siteCentre(t, c.build.b); toWorld(t, sc[0], sc[1], _a); siteX = _a.x; siteZ = _a.z; building = true;
      for (let i = 0; i < 4; i++) { const a = i * 1.7 + rnd(), r = 0.7 + rnd() * 0.5; walk(sc[0] + cos(a) * r, sc[1] + sin(a) * r, sc[0] + cos(a + 1.4) * r, sc[1] + sin(a + 1.4) * r, 0.34, 1.6 + rnd() * 1.6, true); }
    }
    // a camel string coming in to the bazaar through the south gate
    if (lvl > 0) {
      const k = min(CAP_C, 2 + lvl);
      for (let i = 0; i < k; i++) {
        const a = agents[nA++]; toWorld(t, 0.27, sg + 8 + i * 0.5, _a); toWorld(t, 0.27, zEnd + 0.8 + i * 0.5, _b);
        a.camel = true; a.ax = _a.x; a.az = _a.z; a.bx = _b.x; a.bz = _b.z; a.len = hypot(_b.x - _a.x, _b.z - _a.z); a.speed = 0.42; a.pause = 7; a.ph = 0; a.work = false; nC++;
      }
    }
    people.count = nP; camels.count = nC;
    if (people.instanceColor) people.instanceColor.needsUpdate = true;
    update(0, 0);
  }
  function update(dt, time) {
    if (!group.visible || !nA) return;
    const pa = people.instanceMatrix.array, ca = camels.instanceMatrix.array; let ip = 0, ic = 0;
    for (let i = 0; i < nA; i++) {
      const a = agents[i], wait = a.pause * a.speed, cyc = 2 * a.len + 2 * wait;
      let s = (time * a.speed + a.ph) % cyc, u, back = false, still = false;
      if (s < a.len) u = s / a.len;
      else if (s < a.len + wait) { u = 1; still = true; }
      else if (s < 2 * a.len + wait) { u = 1 - (s - a.len - wait) / a.len; back = true; }
      else { u = 0; still = true; back = true; }
      const x = a.ax + (a.bx - a.ax) * u, z = a.az + (a.bz - a.az) * u, ry = atan2(a.bx - a.ax, a.bz - a.az) + (back ? PI : 0);
      const y = max(0.075, heightAt(x, z) + 0.06);
      if (a.camel) put(ca, ic++, x, y + (still ? 0 : abs(sin(time * 5 + i)) * 0.012), z, ry, 1);
      else put(pa, ip++, x, y + (still ? (a.work ? abs(sin(time * 7 + i * 2)) * 0.035 : 0) : abs(sin(time * 8 + i * 1.3)) * 0.018), z, still && !a.work ? ry + sin(time * 0.4 + i) * 0.8 : ry, 1);
    }
    people.instanceMatrix.needsUpdate = true; if (ic) camels.instanceMatrix.needsUpdate = true;
    if (building && fx) { puff += dt; if (puff > 0.8) { puff = 0; fx.burst('dust', siteX + (Math.random() - 0.5), 0.25, siteZ + (Math.random() - 0.5), 2, 0.5, null, 0.5); } }
  }
  return {
    group, setTown, update,
    setQuality(q) { dense = q === 'low' ? 0.55 : q === 'high' ? 1.3 : 1; },
    setShadows(on) { people.castShadow = on; camels.castShadow = on; },
    dispose() { people.geometry.dispose(); camels.geometry.dispose(); people.dispose(); camels.dispose(); },
  };
}
