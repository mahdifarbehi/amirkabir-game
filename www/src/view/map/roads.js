// Roads as ribbons lying on the land. One merged mesh for all sixteen; rebuilt when a road's state or the
// zoom bucket changes (roads are drawn a little wider when the camera is far, so the board stays readable).
import { PAL } from '../palette.js';
import { T, rgb, mix } from './builder.js';
import { ROAD } from './layout.js';

const K = { road: rgb(PAL.road), imp: rgb(PAL.roadImproved), track: rgb(PAL.track), rock: rgb(PAL.rock), plaster: rgb(PAL.plaster), timber: rgb(PAL.timber),
  adobe: rgb(PAL.adobeLight), roof: rgb(PAL.roofEdge), tq: rgb(PAL.turquoise), sand: rgb(PAL.sand), ink: rgb(PAL.ink), gold: rgb(PAL.goldLight) };
const { hypot, max } = Math;

// Walk a road between its gates and call f(i, x, z, nx, nz) with the left-hand normal at every sample.
function walk(r, f) {
  for (let i = r.i0; i <= r.i1; i++) {
    const a = max(r.i0, i - 1), b = Math.min(r.i1, i + 1);
    let tx = r.pts[b * 2] - r.pts[a * 2], tz = r.pts[b * 2 + 1] - r.pts[a * 2 + 1]; const l = hypot(tx, tz) || 1; tx /= l; tz /= l;
    f(i, r.pts[i * 2], r.pts[i * 2 + 1], -tz, tx);
  }
}
function ribbon(B, r, heightAt, hw, lift, col, dash) {
  let px = 0, pz = 0, pnx = 0, pnz = 0, py = 0, has = false;
  walk(r, (i, x, z, nx, nz) => {
    const y = max(heightAt(x, z), heightAt(x + nx * hw, z + nz * hw), heightAt(x - nx * hw, z - nz * hw)) + lift;
    if (has && !(dash && (i % 5) >= 3)) {
      const ax = px + pnx * hw, az = pz + pnz * hw, bx = x + nx * hw, bz = z + nz * hw, cx = x - nx * hw, cz = z - nz * hw, dx = px - pnx * hw, dz = pz - pnz * hw;
      B.tri(ax, py, az, bx, y, bz, cx, y, cz, col); B.tri(ax, py, az, cx, y, cz, dx, py, dz, col);
    }
    px = x; pz = z; pnx = nx; pnz = nz; py = y; has = true;
  });
}

// vis: { [roadId]: { improved, work } }   k: width factor from the zoom bucket (1 = close)
export function buildRoads(B, heightAt, vis, k) {
  B.reset();
  for (const id in ROAD) {
    const r = ROAD[id], v = (vis && vis[id]) || {}, imp = !!v.improved, work = !!v.work && !imp;
    const base = r.kind === 'mountain' ? 0.26 : r.kind === 'desert' ? 0.28 : 0.33;
    const col = r.kind === 'mountain' ? mix(K.road, K.rock, 0.3) : r.kind === 'desert' ? K.track : K.road;
    if (imp) {
      ribbon(B, r, heightAt, (base + 0.3) * k, 0.07, K.track, false);
      ribbon(B, r, heightAt, (base + 0.17) * k, 0.1, K.imp, false);
    } else ribbon(B, r, heightAt, base * k, 0.08, col, r.kind === 'desert');
    // furniture: milestones and a caravanserai on an improved road, survey poles while it is being built, cairns in the desert
    const mid = (r.i0 + r.i1) >> 1, s = Math.pow(k, 0.6);
    walk(r, (i, x, z, nx, nz) => {
      const y = heightAt(x, z), off = (base + 0.55) * k;
      if (imp && i % 6 === 2) { const sd = (i / 6) & 1 ? 1 : -1; B.add(T.box, x + nx * off * sd, y, z + nz * off * sd, 0.16 * s, 0.34 * s, 0.16 * s, 0, K.plaster, K.gold); }
      if (work && i % 3 === 0) { const sd = (i / 3) & 1 ? 1 : -1; B.add(T.box, x + nx * off * sd, y, z + nz * off * sd, 0.05 * s, 0.6 * s, 0.05 * s, 0, K.timber, K.gold); if (i % 9 === 0) B.add(T.cone6, x - nx * off * sd, y, z - nz * off * sd, 0.5 * s, 0.22 * s, 0.5 * s, i, K.sand); }
      if (!imp && r.kind === 'desert' && i % 9 === 4) B.add(T.cone6, x + nx * off, y, z + nz * off, 0.3 * s, 0.26 * s, 0.3 * s, i, mix(K.rock, K.sand, 0.4));
      if (imp && i === mid) {
        const csS = Math.max(1.7, Math.pow(k, 0.8));            // the caravanserai is what gold buys on a road: a visible little building at every zoom
        const cx = x + nx * (off + 1.4 * csS), cz = z + nz * (off + 1.4 * csS), w = 1.6 * csS, ry = Math.atan2(-nz, nx) + Math.PI / 2;
        const cyy = heightAt(cx, cz);
        B.frame(cx, cyy, cz, ry);
        for (const [dx, dz, sx, sz] of [[0, -1, w, 0.36 * csS], [0, 1, w, 0.36 * csS], [-1, 0, 0.36 * csS, w], [1, 0, 0.36 * csS, w]]) B.add(T.box, dx * (w / 2 - 0.18 * csS), 0, dz * (w / 2 - 0.18 * csS), sx, 0.4 * csS, sz, 0, K.adobe, K.roof);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add(T.domeLo, sx * (w / 2 - 0.18 * csS), 0.4 * csS, sz * (w / 2 - 0.18 * csS), 0.36 * csS, 0.22 * csS, 0.36 * csS, 0, K.plaster);
        B.add(T.box, 0, 0, w / 2 - 0.16 * csS, 0.4 * csS, 0.56 * csS, 0.4 * csS, 0, K.plaster, K.tq);
        B.add(T.box, 0, 0, 0, w * 0.5, 0.05 * csS, w * 0.5, 0, K.plaster, K.plaster); B.add(T.cyl6, 0, 0.05 * csS, 0, 0.22 * csS, 0.1 * csS, 0.22 * csS, 0, K.tq, K.tq);
        B.frame();
      }
    });
  }
  return B.toGeometry();
}

// A plain strip over some roads (selection, path preview). ids: [[roadId, fromCity|null]...]
export function buildStrip(B, heightAt, ids, hw, col) {
  B.reset();
  for (const id of ids) { const r = ROAD[id]; if (r) ribbon(B, r, heightAt, hw, 0.16, col, false); }
  return B.toGeometry();
}
