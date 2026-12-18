// The town close-up (CITY team). Contract: docs/DESIGN.md "Update after reading the owner's handoff".
//   const city = initCityView(document.getElementById('city'));
//   city.open(id) / city.close() / city.setInsets({top,right,bottom,left}) / city.stats()
// Listens to the bus: 'cityview' (id|null), 'state', 'turn:done', 'settings', 'city:focus' ({b}).
// Emits 'city:district' ({city, b}) when a district tag or the building itself is tapped.
// One generator and one kit for all 13 towns (towns.js, layout.js, models.js); our own design.
import * as THREE from 'three';
import { app } from '../../app.js';
import { PAL } from '../palette.js';
import { townSpec } from './towns.js';
import { makeLayout } from './layout.js';
import { makeGround } from './terrain.js';
import { Geo, C } from './kit.js';
import * as Mo from './models.js';
import { makeLife } from './life.js';
import { makeTags } from './markers.js';

const DISTRICTS = ['bazaar', 'farm', 'granary', 'barracks'];
const PITCH = 0.8, YAW = -0.3, DIST = 700;
const QUALITY = {
  low: { dpr: 1, shadows: 0, fps: 30, aa: false, lite: true },
  mid: { dpr: 1.5, shadows: 1024, fps: 30, aa: true },
  high: { dpr: 2, shadows: 2048, fps: 60, aa: true, liveShadows: true },
};
const TINTS = [[1, 1, 1], [1.07, 1.05, 1.01], [0.93, 0.9, 0.87], [1.03, 0.97, 0.93]];
const LABEL = { bazaar: 'بازار', farm: 'کشتزار', granary: 'انبار غله', barracks: 'سربازخانه' };
const STANDARD_H = { bazaar: 12.5, granary: 11, barracks: 14, farm: 9 };

function dense(pts, step) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return out;
}

// Everything that does not change with the state: roads, water, wall, squares, gardens, mosques, landmark.
function staticTown(g, L, hf, side, T) {
  // the town's own ground: a clean disc that ends under the wall (the terrain mesh is coarser than the wall line)
  const wet = L.spec.setting === 'gorgan', n = L.rw.length, fr = [0, 0.3, 0.55, 0.78, 1];
  const ca = wet ? C(PAL.meadow, 1, PAL.plainWarm, 0.45) : C(PAL.plainWarm, 1, PAL.adobeLight, 0.5), cb = wet ? C(PAL.oasis, 1, PAL.plainWarm, 0.4) : C(PAL.apricot, 1, PAL.adobeLight, 0.35);
  for (let i = 0; i < n; i++) {
    const a0 = -Math.PI + (i / n) * Math.PI * 2, a1 = -Math.PI + ((i + 1) / n) * Math.PI * 2, r0 = L.rw[i] + 0.3, r1 = L.rw[(i + 1) % n] + 0.3;
    for (let k = 0; k < fr.length - 1; k++) {
      const P = (a, r, f) => [Math.cos(a) * r * f, 0.012, Math.sin(a) * r * f];
      const p = [P(a0, r0, fr[k]), P(a1, r1, fr[k]), P(a1, r1, fr[k + 1]), P(a0, r0, fr[k + 1])];
      const cx = (p[0][0] + p[2][0]) / 2, cz = (p[0][2] + p[2][2]) / 2;
      const t = 0.5 + 0.25 * Math.sin(cx * 0.13 + 2 * Math.sin(cz * 0.09)) + 0.25 * Math.sin(cz * 0.11 + cx * 0.05);
      const c = new THREE.Color().copy(ca).lerp(cb, t).multiplyScalar(0.975 + 0.05 * t);
      g.poly(k ? p : [p[0], p[2], p[3]], c, 'up');
    }
  }
  const col = { main: C(PAL.roadImproved, 1, PAL.plaster, 0.25), street: C(PAL.roadImproved, 0.98, PAL.road, 0.22), lane: C(PAL.roadImproved, 0.97, PAL.plainWarm, 0.45) };
  for (const r of L.roads) g.ribbon(r.pts, r.w, r.kind === 'lane' ? 0.03 : r.kind === 'street' ? 0.045 : 0.06, col[r.kind]);
  const B = L.sites.bazaar, mp = L.roads[0].pts, mw = L.roads[0].w, xEnd = B.x1 - B.Lb[3] - 2;
  for (const s of [-1, 1]) g.ribbon([[mp[0][0] + 4, s * (mw / 2 + 0.45)], [xEnd, s * (mw / 2 + 0.45)]], 0.42, 0.075, C(PAL.river));
  for (const r of L.outRoads) g.ribbon(dense(r, 4), 3.0, 0.06, C(PAL.road, 1.06, PAL.plainWarm, 0.35), hf);
  for (const [x, z, w, d] of L.squares) g.rect(x, z, w, d, 0.05, C(PAL.plaster, 0.97));
  if (L.sq) { g.rect(L.sq.x, 0, 4.4, 3.0, 0.08, C(PAL.mudWhite)); g.rect(L.sq.x, 0, 3.6, 2.2, 0.13, C(PAL.pool)); }
  if (L.ring) g.disc(L.ring.x, 0, L.ring.r - 1.4, 0.035, 28, C(PAL.plaster, 0.95));
  if (L.stream) {
    g.ribbon(L.stream, 5.6, 0.05, C(PAL.meadow, 0.92, PAL.oasis, 0.4), hf);
    g.ribbon(L.stream, 2.5, 0.1, C(PAL.river), hf);
    if (L.bridge) { const [x, z] = L.bridge, y = hf(x, z); g.box(x, y, z, 6.2, 0.55, 3.6, C(PAL.adobeLight), C(PAL.plaster)); for (const s of [-1, 1]) g.box(x, y + 0.55, z + s * 1.65, 6.2, 0.45, 0.3, C(PAL.adobe)); }
  }
  for (const [x, z] of L.qanat) { const y = hf(x, z); g.lathe(x, y, z, [[1.2, 0], [0.85, 0.42], [0.45, 0.52], [0, 0.52]], 8, C(PAL.adobeDark, 1.05, PAL.fallow, 0.4)); g.disc(x, z, 0.34, y + 0.54, 6, C(PAL.ink, 1.4)); }
  g.ribbon(L.channel, 0.8, 0.08, C(PAL.river));
  Mo.wallGeo(g, L.wall, side);
  for (const gd of L.gardens) Mo.gardenGeo(g, gd);
  for (const m of L.mosques) Mo.mosque(g, m.x, m.z, m.ry, m.s, m.minaret);
  Mo.landmarkGeo(g, L.lm, side, T);
  if (L.gov) Mo.landmarkGeo(g, L.gov, side, T);
}

export function initCityView(container) {
  const layouts = new Map(), grounds = new Map();
  let S = null;
  let insets = { top: 0, right: 0, bottom: 0, left: 0 };
  const stat = { fps: 0, drawCalls: 0, tris: 0, peakCalls: 0, peakTris: 0, buildMs: 0 };
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), SC = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), TC = new THREE.Color();

  function cityState() { const st = app.game && app.game.state; return (st && st.cities && S && st.cities[S.id]) || null; }

  function build(id) {
    const t0 = performance.now();
    const spec = townSpec(id);
    if (!spec) return null;
    let L = layouts.get(id);
    if (!L) { L = makeLayout(spec); layouts.set(id, L); }
    let G = grounds.get(id);
    if (!G) { const gr = makeGround(L); G = { gr, arrays: gr.build(), trees: gr.hillTrees() }; grounds.set(id, G); }
    const cs = (app.game && app.game.state && app.game.state.cities && app.game.state.cities[id]) || null;
    const side = cs && cs.owner ? cs.owner : 'gov';
    const q = QUALITY[app.settings && app.settings.quality] || QUALITY.mid;

    const renderer = new THREE.WebGLRenderer({ antialias: q.aa, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.dpr));
    renderer.shadowMap.enabled = !!q.shadows;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = !!q.liveShadows;
    const canvas = renderer.domElement;
    canvas.className = 'cv-canvas';
    canvas.setAttribute('aria-label', spec.fa);
    container.prepend(canvas);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(PAL.haze);
    scene.fog = new THREE.Fog(PAL.haze, DIST + L.R * 0.8, DIST + L.R * 0.8 + 200);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const cast = (m, c = true) => { m.castShadow = c && !!q.shadows; m.receiveShadow = !!q.shadows; return m; };

    // ground (world space)
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.BufferAttribute(G.arrays.pos, 3));
    gg.setAttribute('color', new THREE.BufferAttribute(G.arrays.col, 3));
    gg.computeVertexNormals();
    const ground = cast(new THREE.Mesh(gg, mat), false);
    scene.add(ground);

    // the town plan lives in its own (possibly mirrored, slightly turned) frame
    const town = new THREE.Group();
    town.scale.x = spec.mirror ? -1 : 1;
    town.rotation.y = spec.rot;
    scene.add(town);
    town.updateMatrixWorld(true);
    const hf = (x, z) => { const [X, Z] = G.gr.F.toWorld(x, z); return G.gr.H(X, Z); };

    const extraTrees = [];
    const g = new Geo();
    staticTown(g, L, hf, side, (k, x, z, s) => extraTrees.push([k, x, z, s]));
    town.add(cast(new THREE.Mesh(g.geometry(), mat)));

    // houses (and courtyard trees) standing where a district will grow are hidden once it does
    const movable = [];
    const byV = [[], [], [], [], []];
    for (const h of L.houses) byV[h[0]].push(h);
    byV.forEach((list, v) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(Mo.houseGeo(v), mat, list.length);
      list.forEach((h, i) => {
        M.compose(P.set(h[1], 0, h[2]), Q.setFromAxisAngle(Y, h[3]), SC.setScalar(h[4]));
        im.setMatrixAt(i, M); im.setColorAt(i, TC.setRGB(...TINTS[h[5]]));
        if (h[7]) movable.push({ m: im, i, M: M.clone(), d: DISTRICTS[h[6]], L: h[7], shown: true });
      });
      town.add(cast(im));
    });
    const treeList = [[], [], []];
    for (const [k, x, z, s, dd, dl] of L.trees.concat(extraTrees)) treeList[k].push([x, Math.hypot(x, z) > L.R ? hf(x, z) : 0, z, s, dd, dl]);
    for (const [X, y, Z, k, s] of G.trees) { const [x, z] = G.gr.F.toLocal(X, Z); treeList[k].push([x, y, z, s]); }
    let nTrees = 0;
    treeList.forEach((list, k) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(Mo.treeGeo(k), mat, list.length);
      list.forEach(([x, y, z, s, dd, dl], i) => {
        const j = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453, f = j - Math.floor(j);
        M.compose(P.set(x, y, z), Q.setFromAxisAngle(Y, f * 6.28), SC.set(s, s * (0.92 + f * 0.16), s));
        im.setMatrixAt(i, M); im.setColorAt(i, TC.setRGB(0.92 + f * 0.14, 0.95 + f * 0.1, 0.92 + f * 0.08));
        if (dl) movable.push({ m: im, i, M: M.clone(), d: DISTRICTS[dd], L: dl, shown: true });
      });
      nTrees += list.length;
      town.add(cast(im));
    });

    // districts: one mesh per level (0 = marked plot), a scaffold while building, a tall standard
    const D = {};
    for (const b of DISTRICTS) {
      const site = L.sites[b], r1 = site.rects[1];
      const levels = [0, 1, 2, 3].map(lv => {
        const geo = lv === 0 ? Mo.plotGeo(r1[2], r1[3], b === 'farm')
          : b === 'bazaar' ? Mo.bazaarGeo(site, lv) : b === 'granary' ? Mo.granaryGeo(site, lv) : b === 'barracks' ? Mo.barracksGeo(site, lv) : Mo.fieldsGeo(site, L.fields, lv);
        const m = cast(new THREE.Mesh(geo, mat), b !== 'farm' || lv === 0);
        if (lv === 0) m.position.set(r1[0], 0, r1[1]); else m.position.set(site.x, 0, site.z);
        m.visible = false; town.add(m);
        return m;
      });
      let sp;
      if (b === 'bazaar') sp = [site.x1 - 2.2, -(site.bw / 2 + 2.7)];
      else if (b === 'granary') { const r3 = site.rects[3]; sp = [r3[0] - r3[2] / 2 - 1.1, r3[1] - r3[3] / 2 - 1.1]; }
      else if (b === 'barracks') sp = [site.x, site.z - site.size[1] / 2 + 4.4];
      else sp = L.fieldAnchor;
      const std = cast(new THREE.Mesh(Mo.standardGeo(b, STANDARD_H[b]), mat));
      std.position.set(sp[0], b === 'farm' ? hf(sp[0], sp[1]) : 0, sp[1]);
      std.scale.set(spec.mirror ? -1.6 : 1.6, 1.6, 1.6);   // keep the glyph readable when the town is mirrored
      town.add(std);
      D[b] = { site, levels, std, scaffold: null, scaffoldKey: '', level: undefined, grownAt: -1e9 };
    }

    const life = makeLife(L, mat, { lite: !!q.lite, hf });
    for (const m of life.meshes) town.add(m);

    // light: warm sun from the south-east, cool sky fill (blue shadows), pale gold haze
    scene.add(new THREE.HemisphereLight(PAL.skyFill, PAL.apricot, 1.3));
    scene.add(new THREE.AmbientLight(PAL.shadowTint, 0.3));
    const sun = new THREE.DirectionalLight(PAL.sun, 2.4);
    sun.position.set(80, 150, 95);
    if (q.shadows) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(q.shadows, q.shadows);
      const e = L.R * 1.35 + 42;
      Object.assign(sun.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 20, far: 520 });
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06;
    }
    scene.add(sun, sun.target);

    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, DIST * 3);
    const viewDir = new THREE.Vector3(Math.sin(YAW) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(YAW) * Math.cos(PITCH));
    camera.position.copy(viewDir).multiplyScalar(DIST);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();

    const tags = makeTags(container, { onTap: b => tapDistrict(b) });
    for (const b of DISTRICTS) tags.add(b, LABEL[b], spec.maxLevel);
    tags.add('court', spec.landmark === 'arg' ? 'ارگ' : 'دارالحکومه', 0);

    stat.buildMs = Math.round(performance.now() - t0);
    return {
      id, spec, L, G, renderer, canvas, scene, camera, viewDir, town, mat, D, life, tags, sun, q, nTrees, movable,
      target: new THREE.Vector3(), home: null, u0: 1, zmax: 4, t: 0, last: 0, raf: 0, fly: null, anims: [],
      interval: 1000 / q.fps, frames: 0, fpsT: 0, sel: null,
    };
  }

  // ---- camera framing (whole town in the part of the screen the UI leaves free) ----
  function avail() {
    const w = container.clientWidth || window.innerWidth, h = container.clientHeight || window.innerHeight;
    return { w, h, aw: Math.max(120, w - insets.left - insets.right), ah: Math.max(100, h - insets.top - insets.bottom) };
  }
  function reframe(resetView) {
    if (!S) return;
    const { w, h, aw, ah } = avail();
    S.renderer.setSize(w, h, false);
    const { camera, town, L } = S;
    camera.position.copy(S.viewDir).multiplyScalar(DIST); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const pts = [];
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; pts.push([Math.cos(a) * L.R * 1.04, 0, Math.sin(a) * L.R * 1.04], [Math.cos(a) * L.R, 5, Math.sin(a) * L.R]); }
    const fb = L.sites.farm.rects[1];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) pts.push([fb[0] + (sx * fb[2]) / 2, 0, fb[1] + (sz * fb[3]) / 2]);
    pts.push([L.lm.x, L.lm.h + 4, L.lm.z]);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    const v = new THREE.Vector3();
    const add = () => { const px = v.dot(right), py = v.dot(up); x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); };
    for (const p of pts) { v.set(...p).applyMatrix4(town.matrixWorld); add(); }
    // the backdrop (mountain foot, hills) belongs in the picture: the town sits under it
    const [fd, fh] = S.G.gr.cfg.frame;
    v.set(0, fh, -(L.R + fd)); add();
    S.u0 = Math.max((x1 - x0) / aw, (y1 - y0 + 6) / ah) * 1.04;
    S.zmax = Math.max(3, S.u0 / 0.045);
    camera.left = (-S.u0 * w) / 2; camera.right = (S.u0 * w) / 2; camera.top = (S.u0 * h) / 2; camera.bottom = (-S.u0 * h) / 2;
    camera.setViewOffset(w, h, (insets.right - insets.left) / 2, (insets.bottom - insets.top) / 2, w, h);
    const c = right.multiplyScalar((x0 + x1) / 2).add(up.multiplyScalar((y0 + y1) / 2));
    c.addScaledVector(S.viewDir, -c.y / S.viewDir.y);
    S.home = c.clone();
    if (resetView || !S.placed) { camera.zoom = 1; setTarget(c); S.placed = true; }
    else setTarget(S.target);
    camera.updateProjectionMatrix();
  }
  function setTarget(t) {
    const { camera, home, L } = S;
    const d = new THREE.Vector3(t.x - home.x, 0, t.z - home.z), lim = L.R * 1.15;
    if (d.length() > lim) d.setLength(lim);
    S.target.set(home.x + d.x, 0, home.z + d.z);
    camera.position.copy(S.target).addScaledVector(S.viewDir, DIST);
    camera.updateMatrixWorld();
  }
  function setZoom(z) { S.camera.zoom = Math.min(S.zmax, Math.max(0.72, z)); S.camera.updateProjectionMatrix(); }

  // ---- touch / mouse: drag to pan, pinch / wheel to zoom, tap a building ----
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ndc = new THREE.Vector2();
  function groundAt(px, py) {
    const r = S.canvas.getBoundingClientRect();
    ndc.set(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, S.camera);
    return ray.ray.intersectPlane(plane, new THREE.Vector3());
  }
  const ptrs = new Map();
  let drag = null, pinch = null;
  function onDown(e) {
    if (!S) return;
    S.canvas.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    S.fly = null;
    if (ptrs.size === 1) drag = { g0: groundAt(e.clientX, e.clientY), x0: e.clientX, y0: e.clientY, t0: performance.now(), moved: false };
    else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: S.camera.zoom, gm: groundAt(mx, my) };
      if (drag) drag.moved = true;
    }
  }
  function onMove(e) {
    if (!S || !ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size >= 2 && pinch) {
      const [a, b] = [...ptrs.values()], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      setZoom((pinch.z0 * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.d0);
      const g1 = groundAt(mx, my);
      if (g1 && pinch.gm) setTarget(S.target.clone().add(pinch.gm).sub(g1));
    } else if (drag && drag.g0) {
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 6) drag.moved = true;
      if (!drag.moved) return;
      const g1 = groundAt(e.clientX, e.clientY);
      if (g1) setTarget(S.target.clone().add(drag.g0).sub(g1));
    }
  }
  function onUp(e) {
    if (!S) return;
    const was = ptrs.size;
    ptrs.delete(e.pointerId);
    if (was === 1 && drag && !drag.moved && performance.now() - drag.t0 < 450) tapAt(e.clientX, e.clientY);
    if (ptrs.size === 1) { const [p] = [...ptrs.values()]; drag = { g0: groundAt(p.x, p.y), x0: p.x, y0: p.y, t0: 0, moved: true }; pinch = null; }
    if (!ptrs.size) { drag = null; pinch = null; }
  }
  function onWheel(e) {
    if (!S) return;
    e.preventDefault();
    S.fly = null;
    const gm = groundAt(e.clientX, e.clientY);
    setZoom(S.camera.zoom * Math.exp(-e.deltaY * 0.0015));
    const g1 = groundAt(e.clientX, e.clientY);
    if (gm && g1) setTarget(S.target.clone().add(gm).sub(g1));
  }
  function rectOf(b) {
    if (b === 'court') { const c = S.L.gov || S.L.lm; return [c.x, c.z, c.w, c.d]; }
    const d = S.D[b]; return d.site.rects[Math.max(1, d.level || 0)];
  }
  function tapAt(px, py) {
    const g = groundAt(px, py); if (!g) return;
    const p = S.town.worldToLocal(g.clone());
    for (const b of [...DISTRICTS, 'court']) {
      const [x, z, w, d] = rectOf(b);
      if (Math.abs(p.x - x) < w / 2 + 1.5 && Math.abs(p.z - z) < d / 2 + 1.5) return tapDistrict(b);
    }
  }
  function tapDistrict(b) {
    if (!S) return;
    S.tags.select(b); S.sel = b;
    app.emit('city:district', { city: S.id, b });
    focus(b);
  }
  function focus(b) {
    if (!S || !(b in S.D || b === 'court')) return;
    const [x, z, w, d] = rectOf(b);
    const c = S.town.localToWorld(new THREE.Vector3(x, 0, z));
    const { aw, ah } = avail();
    const needW = Math.max(w, d) + 16, needH = Math.max(w, d) * Math.sin(PITCH) + 14;
    const zoom = Math.min(S.zmax, Math.max(1.15, Math.min(aw / needW, ah / needH) * S.u0));
    S.fly = { from: S.target.clone(), to: c, z0: S.camera.zoom, z1: zoom, t0: S.t, dur: 0.75 };
    S.tags.select(b); S.sel = b;
  }

  // ---- state sync ----
  function scaffold(b, nextLevel) {
    const d = S.D[b], key = nextLevel ? b + nextLevel : '';
    if (key === d.scaffoldKey) return;
    if (d.scaffold) { S.town.remove(d.scaffold); d.scaffold.geometry.dispose(); d.scaffold = null; }
    d.scaffoldKey = key;
    if (!nextLevel) return;
    const r = d.site.rects[nextLevel], h = { bazaar: 4.6, granary: 4.4, barracks: 2.8, farm: 1 }[b];
    const m = new THREE.Mesh(Mo.scaffoldGeo(r[2], r[3], h, b === 'farm'), S.mat);
    m.castShadow = !!S.q.shadows; m.receiveShadow = !!S.q.shadows;
    m.position.set(r[0], 0, r[1]);
    S.town.add(m); d.scaffold = m;
  }
  function grow(b) {
    const d = S.D[b], m = d.levels[d.level];
    if (!m || S.t - d.grownAt < 3) return;
    d.grownAt = S.t;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: PAL.goldLight, transparent: true, opacity: 0.7, depthWrite: false, fog: false }));
    const r = d.site.rects[Math.max(1, d.level)];
    ring.position.set(r[0], 0.2, r[1]);
    S.town.add(ring);
    S.anims.push({ m, ring, size: Math.max(r[2], r[3]) * 0.6, t0: S.t, dur: 1.1, farm: b === 'farm' });
  }
  function sync(report) {
    if (!S) return;
    const cs = cityState();
    const cur = cs ? cs.b : { bazaar: 1, farm: 1, granary: 1, barracks: 1 };
    const taken = {};   // how far each district reaches now (a building site clears its plot first)
    for (const b of DISTRICTS) {
      const d = S.D[b], lv = Math.max(0, Math.min(3, cur[b] | 0));
      d.levels.forEach((m, k) => { m.visible = k === lv; });
      const prev = d.level; d.level = lv;
      if (prev !== undefined && lv > prev) grow(b);
      const building = !!(cs && cs.build && cs.build.b === b);
      scaffold(b, building ? Math.min(3, lv + 1) : 0);
      d.std.visible = lv > 0 || building;
      S.tags.set(b, lv, building);
      taken[b] = building ? lv + 1 : lv;
    }
    const Z0 = new THREE.Matrix4().makeScale(0, 0, 0), dirty = new Set();
    for (const mv of S.movable) {
      const show = taken[mv.d] < mv.L;
      if (show !== mv.shown) { mv.shown = show; mv.m.setMatrixAt(mv.i, show ? mv.M : Z0); dirty.add(mv.m); }
    }
    for (const m of dirty) m.instanceMatrix.needsUpdate = true;
    if (report && report.steps) for (const s of report.steps) if (s.k === 'built' && s.city === S.id && S.D[s.b] && S.D[s.b].level === s.level) grow(s.b);
    let men = 0, low = false;
    const st = app.game && app.game.state;
    if (st && st.armies) { for (const a of Object.values(st.armies)) if (a && a.side === 'gov' && a.at === S.id) men += (a.inf | 0) + (a.cav | 0); }
    else men = 1200;
    try {
      const e = app.game && app.game.economy && app.game.economy();
      if (e) low = e.grain < Math.max(120, 2 * (e.grainOut || 0)) || (e.grainNet < 0 && e.grain + 3 * e.grainNet < 0);
    } catch (err) { /* economy not ready */ }
    S.life.set({ bazaar: S.D.bazaar.level, farm: S.D.farm.level, granary: S.D.granary.level, barracks: S.D.barracks.level, men, low });
    S.shadowDirty = true;
  }

  // ---- loop ----
  const ease = k => 1 - Math.pow(1 - k, 3);
  const back = k => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };
  const v3 = new THREE.Vector3();
  function placeTags() {
    const { w, h } = avail(), { L, town, camera, tags } = S;
    const anchors = {
      bazaar: [L.sites.bazaar.x, 7.2, 0], granary: [L.sites.granary.x, 6.4, L.sites.granary.z], barracks: [L.sites.barracks.x, 4.6, L.sites.barracks.z],
      farm: [L.sites.farm.x, 1.5, L.sites.farm.z], court: L.gov ? [L.gov.x, 7, L.gov.z] : [L.lm.x, L.lm.h + 1, L.lm.z],
    };
    const list = [];
    for (const [b, a] of Object.entries(anchors)) {
      v3.set(...a); town.localToWorld(v3); v3.project(camera);
      const x = ((v3.x + 1) / 2) * w, y = ((1 - v3.y) / 2) * h;
      list.push({ b, x, y, visible: x > insets.left + 20 && x < w - insets.right - 20 && y > insets.top + 34 && y < h - insets.bottom - 4 });
    }
    tags.placeAll(list);
  }
  function frame(now) {
    if (!S) return;
    S.raf = requestAnimationFrame(frame);
    if (document.hidden || now - S.last < S.interval - 1.5) return;
    const dt = Math.min(0.1, (now - (S.last || now)) / 1000);
    S.last = now; S.t += dt;
    if (S.fly) {
      const k = Math.min(1, (S.t - S.fly.t0) / S.fly.dur), e = ease(k);
      setTarget(v3.copy(S.fly.from).lerp(S.fly.to, e)); setZoom(S.fly.z0 + (S.fly.z1 - S.fly.z0) * e);
      if (k >= 1) S.fly = null;
    }
    for (let i = S.anims.length - 1; i >= 0; i--) {
      const a = S.anims[i], k = Math.min(1, (S.t - a.t0) / a.dur), s = back(k);
      if (a.farm) a.m.scale.set(0.8 + 0.2 * s, Math.max(0.02, s), 0.8 + 0.2 * s); else a.m.scale.set(1, Math.max(0.02, s), 1);
      a.ring.scale.setScalar(a.size * (0.5 + ease(k)));
      a.ring.material.opacity = 0.7 * (1 - k);
      S.shadowDirty = true;
      if (k >= 1) { a.m.scale.set(1, 1, 1); S.town.remove(a.ring); a.ring.geometry.dispose(); a.ring.material.dispose(); S.anims.splice(i, 1); }
    }
    let i = 0;
    for (const b of DISTRICTS) S.D[b].std.rotation.y = Math.sin(S.t * 0.6 + i++ * 1.7) * 0.12;
    S.life.update(S.t);
    if (S.shadowDirty && S.q.shadows && !S.q.liveShadows) { S.renderer.shadowMap.needsUpdate = true; }
    S.shadowDirty = false;
    S.renderer.render(S.scene, S.camera);
    placeTags();
    const info = S.renderer.info.render;
    stat.drawCalls = info.calls; stat.tris = info.triangles;
    stat.peakCalls = Math.max(stat.peakCalls, info.calls); stat.peakTris = Math.max(stat.peakTris, info.triangles);
    S.frames++;
    if (now - S.fpsT > 1000) { stat.fps = Math.round((S.frames * 1000) / (now - S.fpsT)); S.frames = 0; S.fpsT = now; }
  }

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => S && reframe(false)) : null;
  function open(id) {
    if (!id) return close();
    if (S && S.id === id) return;
    if (S) teardown();
    container.classList.add('on');
    stat.peakCalls = 0; stat.peakTris = 0;
    try { S = build(id); } catch (e) { console.error('[city] build failed', e); S = null; }
    if (!S) { container.classList.remove('on'); return; }
    const c = S.canvas;
    c.addEventListener('pointerdown', onDown); c.addEventListener('pointermove', onMove);
    c.addEventListener('pointerup', onUp); c.addEventListener('pointercancel', onUp);
    c.addEventListener('wheel', onWheel, { passive: false });
    c.addEventListener('webglcontextlost', e => e.preventDefault());
    reframe(true);
    sync();
    if (ro) ro.observe(container); else window.addEventListener('resize', onResize);
    S.renderer.shadowMap.needsUpdate = true;
    S.fpsT = performance.now();
    S.raf = requestAnimationFrame(frame);
  }
  function onResize() { if (S) reframe(false); }
  function teardown() {
    cancelAnimationFrame(S.raf);
    if (ro) ro.disconnect(); else window.removeEventListener('resize', onResize);
    ptrs.clear(); drag = null; pinch = null;
    S.scene.traverse(o => {
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry) o.geometry.dispose();
      if (o.material) [].concat(o.material).forEach(m => m.dispose());
      if (o.isLight && o.dispose) o.dispose();
    });
    for (const b of DISTRICTS) if (S.D[b].scaffold) S.D[b].scaffold.geometry.dispose();
    S.renderer.renderLists.dispose();
    S.renderer.dispose();
    S.renderer.forceContextLoss();
    S.canvas.remove();
    S.tags.dispose();
    S = null;
  }
  function close() {
    if (S) teardown();
    container.classList.remove('on');
  }

  app.on('cityview', id => (id ? open(id) : close()));
  app.on('state', () => S && sync());
  app.on('turn:done', rep => S && sync(rep));
  app.on('settings', () => { if (S) { const id = S.id; teardown(); open(id); } });
  app.on('city:focus', e => { if (S && e && (!e.city || e.city === S.id)) focus(e.b); });
  app.on('game', g => { if (!g && S) close(); });

  return {
    open, close,
    setInsets(i) { insets = { top: 0, right: 0, bottom: 0, left: 0, ...(i || {}) }; if (S) reframe(false); },
    stats() {
      return S ? { open: S.id, ...stat, quality: app.settings && app.settings.quality, dpr: S.renderer.getPixelRatio(), houses: S.L.houses.length, trees: S.nTrees, figures: S.life.count() }
        : { open: null, buildMs: stat.buildMs };
    },
  };
}
