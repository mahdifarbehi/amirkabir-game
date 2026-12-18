// Calm town life: very simple people (a body and a head, colours by role), camel trains, drilling soldiers.
// Three instanced meshes in all. Counts follow the live state; nothing here changes the game.
import * as THREE from 'three';
import { PAL } from '../palette.js';
import { bodyGeo, headGeo, camelGeo } from './models.js';
import { rng } from './kit.js';

const ROLE = {
  town: [[PAL.rose, PAL.plaster], [PAL.turquoiseDeep, PAL.ink], [PAL.adobeDark, PAL.plaster], [PAL.lapis, PAL.mudWhite], [PAL.roseDeep, PAL.ink], [PAL.plaster, PAL.ink]],
  soldier: [[PAL.indigo, PAL.ink]],
  merchant: [[PAL.saffron, PAL.mudWhite], [PAL.roseDeep, PAL.mudWhite]],
  farmer: [[PAL.fieldDark, PAL.wheat]],
};

function track(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const len = cum[cum.length - 1];
  return {
    len,
    at(d, out) {
      d = Math.max(0, Math.min(len, d));
      let i = 1; while (i < cum.length - 1 && cum[i] < d) i++;
      const t = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1), a = pts[i - 1], b = pts[i];
      out[0] = a[0] + (b[0] - a[0]) * t; out[1] = a[1] + (b[1] - a[1]) * t; out[2] = Math.atan2(b[0] - a[0], b[1] - a[1]);
      return out;
    },
  };
}

export function makeLife(L, material, { lite = false, hf = () => 0 } = {}) {
  const rand = rng(L.spec.seed ^ 0x77);
  const MAXP = 190, MAXC = 16;
  const bodies = new THREE.InstancedMesh(bodyGeo(), material, MAXP), heads = new THREE.InstancedMesh(headGeo(), material, MAXP), camels = new THREE.InstancedMesh(camelGeo(), material, MAXC);
  for (const m of [bodies, heads, camels]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  let np = 0, nc = 0;
  function person(x, z, yaw, role, idx, bob = 0, y = 0) {
    if (np >= MAXP) return;
    const pal = ROLE[role][idx % ROLE[role].length];
    Q.setFromAxisAngle(Y, yaw); P.set(x, y + bob, z); M.compose(P, Q, S);
    bodies.setMatrixAt(np, M); heads.setMatrixAt(np, M);
    bodies.setColorAt(np, col.set(pal[0])); heads.setColorAt(np, col.set(pal[1]));
    np++;
  }
  function camel(x, z, yaw, bob, y = 0) {
    if (nc >= MAXC) return;
    Q.setFromAxisAngle(Y, yaw); P.set(x, y + bob, z); M.compose(P, Q, S); camels.setMatrixAt(nc++, M);
  }

  const R = L.R, tier = L.spec.tier;
  const walkTracks = L.walks.map(track).filter(t => t.len > 10);
  const nWalk = Math.round({ 1: 14, 2: 22, 3: 32 }[tier] * (lite ? 0.5 : 1));
  const walkers = Array.from({ length: nWalk }, (_, i) => ({ t: walkTracks[Math.floor(rand() * walkTracks.length)], ph: rand() * 1000, v: 0.9 + rand() * 0.5, lat: (rand() - 0.5) * 1.1, role: 'town', idx: i }));
  const caravan = track(L.caravan);
  const B = L.sites.bazaar, G = L.sites.granary, K = L.sites.barracks, Fm = L.sites.farm;
  const out = [0, 0, 0];
  let state = { bazaar: 1, farm: 1, granary: 1, barracks: 1, men: 0, low: false };

  function update(t) {
    np = 0; nc = 0;
    for (const w of walkers) {
      const L2 = w.t.len * 2, d = (t * w.v + w.ph) % L2, fwd = d < w.t.len;
      w.t.at(fwd ? d : L2 - d, out);
      const yaw = out[2] + (fwd ? 0 : Math.PI);
      person(out[0] + Math.cos(out[2]) * w.lat, out[1] - Math.sin(out[2]) * w.lat, yaw, w.role, w.idx, Math.abs(Math.sin(t * 6 * w.v + w.ph)) * 0.06);
    }
    // bazaar: merchants under the awnings and shoppers along them
    const lb = state.bazaar;
    if (lb > 0) {
      const x0 = B.x1 - B.Lb[lb] + 1, x1 = B.x1 - 1, n = [0, 4, 8, 12][lb];
      for (let i = 0; i < n; i++) {
        const s = i % 2 ? 1 : -1, x = x0 + ((i * 0.618) % 1) * (x1 - x0);
        person(x, s * (B.bw / 2 + 0.9), s > 0 ? 0 : Math.PI, 'merchant', i, 0);
        const span = x1 - x0, d = (t * 0.8 + i * 7.3) % (2 * span), xx = x0 + (d < span ? d : 2 * span - d);
        person(xx, s * (B.bw / 2 + 2.2), d < span ? Math.PI / 2 : -Math.PI / 2, 'town', i + 3, Math.abs(Math.sin(t * 5 + i)) * 0.05);
      }
      // camel trains come in through the main gate and unload in the bazaar
      const trains = lb, loop = caravan.len + 40;
      for (let k = 0; k < trains; k++) {
        const d0 = (t * 1.3 + k * (loop / trains) + 13) % loop;
        for (let j = 0; j < 4; j++) {
          const d = d0 - j * 2.6;
          if (d < 0 || d > caravan.len) continue;
          caravan.at(d, out);
          const y = hf(out[0], out[1]);
          if (j === 0) person(out[0], out[1], out[2], 'merchant', k, Math.abs(Math.sin(t * 5 + k)) * 0.05, y);
          else camel(out[0], out[1], out[2], Math.abs(Math.sin(t * 3.2 + j)) * 0.05, y);
        }
      }
    }
    // soldiers drill in the barracks yard, in proportion to the men in town
    // the block fits the parade ground left free by the tents (north row, east column) and marches up and down it
    const lk = state.barracks, size = K.size[Math.max(1, lk)], sp = 1.2;
    const cols = Math.max(3, Math.min(8, Math.floor((size - 7.5) / sp) + 1)), roomZ = size - 7.5;
    const rowsMax = Math.max(2, Math.floor((roomZ - 2) / sp) + 1);
    const cap = Math.min(cols * rowsMax, Math.round([12, 24, 36, 48][lk] * (lite ? 0.6 : 1)));
    const ns = state.men > 0 ? Math.min(cap, Math.max(4, Math.round(state.men / 100))) : 0;
    if (ns) {
      const rows = Math.ceil(ns / cols), depth = (rows - 1) * sp, travel = Math.max(0, roomZ - depth - 1);
      const cycle = t % 16, phase = cycle < 6 ? cycle / 6 : cycle < 8 ? 1 : cycle < 14 ? 1 - (cycle - 8) / 6 : 0;
      const march = (cycle < 6 || (cycle >= 8 && cycle < 14)), dir = cycle < 8 ? 0 : Math.PI;
      const xc = K.x - 1.3, zc = K.z + 1.6 + (phase - 0.5) * travel;
      for (let i = 0; i < ns; i++) {
        const c = i % cols, r = Math.floor(i / cols);
        person(xc - ((cols - 1) * sp) / 2 + c * sp, zc - depth / 2 + r * sp, dir, 'soldier', 0, march ? Math.abs(Math.sin(t * 6.5)) * 0.06 : 0);
      }
    }
    // a queue at the granary gate when the country is short of grain
    if (state.low) {
      const r3 = G.rects[Math.max(1, state.granary)], gx = r3[0] + r3[2] / 2 + 1.2, gz = r3[1];
      for (let i = 0; i < 9; i++) person(gx + 0.6 + i * 1.05, gz + Math.sin(i * 1.7) * 0.3, -Math.PI / 2, 'town', i, Math.max(0, Math.sin(t * 1.3 + i)) * 0.03);
    }
    // farmers in the fields
    const lf = state.farm, nf = Math.min(L.fields.length, [0, 3, 5, 8][lf] * (lite ? 0.5 : 1));
    for (let i = 0; i < nf; i++) {
      const p = L.fields[i % Math.max(1, Fm.counts[lf])];
      if (!p) break;
      const u = (Math.sin(t * 0.12 + i * 2.1) * 0.5 + 0.5) * (p.w - 2) - (p.w - 2) / 2;
      person(p.x + u, p.z + ((i % 3) - 1) * p.d * 0.25, Math.PI / 2, 'farmer', 0, Math.abs(Math.sin(t * 1.6 + i)) * 0.08);
    }
    bodies.count = heads.count = np; camels.count = nc;
    for (const m of [bodies, heads, camels]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
  return {
    meshes: [bodies, heads, camels],
    update,
    set(s) { state = s; },
    count: () => np + nc,
  };
}
