// Cheap life that shows the country getting better: camel caravans between government towns that have a
// bazaar (more bazaar levels, more caravans) and a few farmers on the fields. Two instanced meshes.
import * as THREE from 'three';
import { PAL } from '../palette.js';
import { Builder, T, rgb, mul, mix, rng } from './builder.js';
import { ROAD, TOWN, roadPoint, toWorld } from './layout.js';
import { fieldPlots } from './towns.js';

const K = {}; for (const k in PAL) K[k] = rgb(PAL[k]);
function camelGeo() {
  const B = new Builder(400), c = mix(K.adobe, K.adobeDark, 0.5); B.lo = 0.7;
  B.add(T.box, 0, 0.14, 0, 0.1, 0.12, 0.28, 0, c, c);
  B.add(T.box, 0, 0, 0.1, 0.08, 0.15, 0.035, 0, mul(c, 0.8), c); B.add(T.box, 0, 0, -0.1, 0.08, 0.15, 0.035, 0, mul(c, 0.8), c);
  B.add(T.box, 0, 0.2, 0.13, 0.05, 0.2, 0.05, 0, c, c, 0, 0.4); B.add(T.box, 0, 0.38, 0.22, 0.055, 0.055, 0.1, 0, c, c);
  B.add(T.box, 0, 0.22, -0.02, 0.17, 0.11, 0.15, 0, K.saffron, K.rose);                                  // the load
  return B.toGeometry();
}
function farmerGeo() {
  const B = new Builder(100); B.lo = 0.6;
  B.add(T.box, 0, 0, 0, 0.1, 0.19, 0.08, 0, K.plaster, K.plaster); B.add(T.cyl6, 0, 0.19, 0, 0.16, 0.035, 0.16, 0, K.wheat, K.wheat); B.add(T.box, 0, 0.21, 0, 0.06, 0.05, 0.06, 0, K.wheat, K.wheat);
  return B.toGeometry();
}

export function createLife(material, heightAt) {
  const CAP_C = 96, CAP_F = 48;
  const camels = new THREE.InstancedMesh(camelGeo(), material, CAP_C), farmers = new THREE.InstancedMesh(farmerGeo(), material, CAP_F);
  for (const m of [camels, farmers]) { m.count = 0; m.frustumCulled = false; m.matrixAutoUpdate = false; }
  const group = new THREE.Group(); group.add(camels, farmers);
  let strings = [], hands = [], maxStrings = 10, perString = 5, maxHands = 24;
  const o = { x: 0, z: 0, dir: 0 };
  function put(arr, i, x, y, z, ry) {
    const c = Math.cos(ry), s = Math.sin(ry), k = i * 16;
    arr[k] = c; arr[k + 1] = 0; arr[k + 2] = -s; arr[k + 3] = 0; arr[k + 4] = 0; arr[k + 5] = 1; arr[k + 6] = 0; arr[k + 7] = 0;
    arr[k + 8] = s; arr[k + 9] = 0; arr[k + 10] = c; arr[k + 11] = 0; arr[k + 12] = x; arr[k + 13] = y; arr[k + 14] = z; arr[k + 15] = 1;
  }
  // vis.cities[id] = { owner, b }, as in view/index.js
  function sync(vis) {
    strings = []; hands = [];
    const rnd = rng(4242);
    const cand = [];
    for (const id in ROAD) {
      const r = ROAD[id], a = vis.cities[r.a], b = vis.cities[r.b];
      if (!a || !b || a.owner !== 'gov' || b.owner !== 'gov') continue;
      const la = a.b.bazaar | 0, lb = b.b.bazaar | 0; if (!la || !lb) continue;
      const n = Math.max(1, Math.min(3, Math.floor((la + lb) / 2)));
      for (let i = 0; i < n; i++) cand.push({ r, u: rnd(), dir: i % 2 ? 1 : -1, speed: (1.1 + rnd() * 0.5) / Math.max(20, r.len[r.i1] - r.len[r.i0]), n: perString });
    }
    for (let i = 0; i < cand.length && strings.length < maxStrings; i++) strings.push(cand[i]);
    for (const id in TOWN) {
      const t = TOWN[id], c = vis.cities[id]; if (!c || c.owner !== 'gov' || !(c.b.farm > 0)) continue;
      const plots = fieldPlots(t, c.b.farm | 0).filter(p => !p.edge);
      for (let i = 0; i < Math.min(plots.length, c.b.farm * 2) && hands.length < maxHands; i++) {
        const p = plots[(i * 3 + 1) % plots.length]; toWorld(t, p.x, p.z, o);
        hands.push({ x: o.x, z: o.z, ph: rnd() * 6, a: p.a + t.rot });
      }
    }
    camels.count = Math.min(CAP_C, strings.reduce((s, c) => s + c.n, 0)); farmers.count = hands.length;
    update(0, 0);
  }
  function update(dt, time) {
    let k = 0; const a = camels.instanceMatrix.array;
    for (const s of strings) {
      s.u += s.dir * s.speed * dt;
      if (s.u > 1) { s.u = 1; s.dir = -1; } else if (s.u < 0) { s.u = 0; s.dir = 1; }
      const span = s.r.len[s.r.i1] - s.r.len[s.r.i0];
      for (let i = 0; i < s.n && k < CAP_C; i++, k++) {
        const u = Math.min(1, Math.max(0, s.u - s.dir * (i * 0.46) / span));
        roadPoint(s.r, s.r.a, u, o);
        const side = 0.22;                                      // keep to one side of the road
        const x = o.x + Math.cos(o.dir) * side * s.dir, z = o.z - Math.sin(o.dir) * side * s.dir;
        put(a, k, x, heightAt(x, z) + 0.1 + Math.abs(Math.sin(time * 5 + i)) * 0.012, z, s.dir > 0 ? o.dir : o.dir + Math.PI);
      }
    }
    if (k) camels.instanceMatrix.needsUpdate = true;
    const f = farmers.instanceMatrix.array;
    for (let i = 0; i < hands.length; i++) {
      const h = hands[i], w = Math.sin(time * 0.35 + h.ph) * 0.55;
      put(f, i, h.x - Math.sin(h.a) * w, 0.08, h.z + Math.cos(h.a) * w, h.a + (Math.cos(time * 0.35 + h.ph) > 0 ? 0 : Math.PI));
    }
    if (hands.length) farmers.instanceMatrix.needsUpdate = true;
  }
  return {
    group, sync, update,
    setQuality(q) { maxStrings = q === 'low' ? 5 : q === 'high' ? 16 : 10; perString = q === 'low' ? 4 : 5; maxHands = q === 'low' ? 10 : q === 'high' ? 40 : 24; },
    setShadows(on) { camels.castShadow = on; },
    dispose() { camels.geometry.dispose(); farmers.geometry.dispose(); camels.dispose(); farmers.dispose(); },
  };
}
