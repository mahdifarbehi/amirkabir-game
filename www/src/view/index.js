// The campaign map. Entry: initView(canvas) -> { setInsets, focusCity, stats, destroy }.
// Reads app.game.state (the truth) after every 'state' event, plays TurnReports on 'turn:play'.
import * as THREE from 'three';
import { app } from '../app.js';
import { PAL } from './palette.js';
import { CITIES, ROADS, cityById } from '../sim/data.js';
import { Builder, T, rgb, mix } from './map/builder.js';
import { TOWN, ROAD, wallR, toWorld, insideTown, armySlot, roadBetweenIds, roadPoint } from './map/layout.js';
import { buildTerrain, scatterTrees, treeGeometry, saltLines, SUN } from './map/terrain.js';
import { buildTown, siteCentre } from './map/towns.js';
import { buildRoads, buildStrip } from './map/roads.js';
import { createArmies } from './map/armies.js';
import { createLife } from './map/life.js';
import { createParticles, createHaze, createClouds, ringGeometry } from './map/fx.js';
import { createLabels } from './map/labels.js';
import { createPlayback } from './map/playback.js';
import { createBattle } from './map/battle.js';
import { createTownLife } from './map/townlife.js';

const QUALITY = {
  low:  { dpr: 1, shadow: 0, fps: 30, trees: 0.4, clouds: false },
  mid:  { dpr: 1.5, shadow: 1024, fps: 60, trees: 0.75, clouds: true },
  high: { dpr: 2, shadow: 2048, fps: 60, trees: 1, clouds: true },
};
const FOV = 28, D_MIN = 24, D_TOWN = 46, TREES_MAX = 3200;
const { min, max, abs, sin, cos, tan, hypot, exp, PI } = Math;
const clamp = (x, a, b) => min(b, max(a, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function initView(canvas) {
  let qName = QUALITY[app.settings.quality] ? app.settings.quality : 'mid', Q = QUALITY[qName];
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: qName !== 'low', alpha: false, stencil: false, powerPreference: 'high-performance' });
  renderer.info.autoReset = false;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PAL.haze);
  scene.fog = new THREE.Fog(PAL.haze, 100, 1000);
  const camera = new THREE.PerspectiveCamera(FOV, 2, 5, 3000);
  const hemi = new THREE.HemisphereLight(PAL.skyFill, PAL.apricot, 1.9);
  const sun = new THREE.DirectionalLight(PAL.sun, 2.25);
  sun.position.copy(SUN).multiplyScalar(600);
  scene.add(hemi, sun, sun.target);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const matRoad = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

  // ---- static world ---------------------------------------------------------------------------------
  const terr = buildTerrain(), heightAt = terr.heightAt;
  for (const g of terr.geos) { const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.receiveShadow = true; scene.add(m); }
  // countryside trees: two kinds x a 4 x 2 grid of instanced chunks, so a close view draws only its own
  const tr = scatterTrees(heightAt, TREES_MAX), TCX = 4, TCZ = 2;
  const chunkOf = (x, z) => clamp(Math.floor((x + 330) / (660 / TCX)), 0, TCX - 1) + TCX * (z > -10 ? 1 : 0);
  const treeMesh = [];
  for (let kind = 0; kind < 2; kind++) for (let c = 0; c < TCX * TCZ; c++) {
    let cnt = 0; for (let i = 0; i < tr.n; i++) if (tr.list[i * 5 + 3] === kind && chunkOf(tr.list[i * 5], tr.list[i * 5 + 1]) === c) cnt++;
    const m = new THREE.InstancedMesh(treeGeometry(kind), mat, max(1, cnt)); m.count = 0; m.matrixAutoUpdate = false; m.receiveShadow = true;
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(-330 + ((c % TCX) + 0.5) * (660 / TCX), 5, c >= TCX ? 75 : -95), 125);
    scene.add(m); treeMesh.push(m);
  }
  function layTrees(frac) {
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    const n = new Array(treeMesh.length).fill(0), limit = Math.floor(tr.n * frac);
    for (let k = 0; k < limit; k++) {
      const i = tr.order[k], x = tr.list[i * 5], z = tr.list[i * 5 + 1], sc = tr.list[i * 5 + 2], kind = tr.list[i * 5 + 3], tint = tr.list[i * 5 + 4];
      const m = kind * TCX * TCZ + chunkOf(x, z);
      p.set(x, heightAt(x, z) - 0.05, z); q.setFromAxisAngle(up, x * 7.3 + z * 3.1); s.set(sc, sc * (0.9 + 0.2 * Math.abs(Math.sin(x * 13.7 + z * 5.1))), sc);
      M.compose(p, q, s); treeMesh[m].setMatrixAt(n[m], M); treeMesh[m].setColorAt(n[m], col.setScalar(tint)); n[m]++;
    }
    treeMesh.forEach((m, k) => { m.count = n[k]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
  }

  const towns = {};                              // id -> { mesh, sig, sites }
  const townGroup = new THREE.Group(); scene.add(townGroup);
  const roadMesh = new THREE.Mesh(new THREE.BufferGeometry(), matRoad); roadMesh.matrixAutoUpdate = false; roadMesh.receiveShadow = true; roadMesh.frustumCulled = false; scene.add(roadMesh);
  const stripMat = new THREE.MeshBasicMaterial({ color: PAL.goldLight, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const strip = new THREE.Mesh(new THREE.BufferGeometry(), stripMat); strip.visible = false; strip.frustumCulled = false; strip.renderOrder = 1; scene.add(strip);
  const armies = createArmies(mat, heightAt); scene.add(armies.group);
  const life = createLife(mat, heightAt); scene.add(life.group);
  const fx = createParticles(); scene.add(fx.points);
  const haze = createHaze(CITIES.length); scene.add(haze.mesh, haze.lift);
  const clouds = createClouds(); scene.add(clouds);
  const ringGeo = ringGeometry(0.965);
  const ringMat = new THREE.MeshBasicMaterial({ color: PAL.goldLight, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
  const selRing = new THREE.Mesh(ringGeo, ringMat); selRing.visible = false; selRing.renderOrder = 2; scene.add(selRing);
  const pulseRing = new THREE.Mesh(ringGeo, ringMat.clone()); pulseRing.visible = false; pulseRing.renderOrder = 2; scene.add(pulseRing);
  const reachRings = new THREE.InstancedMesh(ringGeometry(0.955), new THREE.MeshBasicMaterial({ color: PAL.govLight, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }), CITIES.length);
  reachRings.count = 0; reachRings.frustumCulled = false; reachRings.renderOrder = 2; scene.add(reachRings);
  const B = new Builder(20000), M4 = new THREE.Matrix4();
  // far view: a soft ring in the owner's colour round every town, so the map reads as territory
  const ownerRings = new THREE.InstancedMesh(ringGeometry(0.8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }), CITIES.length);
  ownerRings.frustumCulled = false; ownerRings.renderOrder = 1; ownerRings.visible = false; scene.add(ownerRings);
  const _col = new THREE.Color(), OWNER = { gov: PAL.govLight, rebel: PAL.rebelLight, khan: PAL.khanLight };
  // the salt crust of the kavir
  const crust = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#c4b08c', transparent: true, opacity: 0.75 }));
  crust.geometry.setAttribute('position', new THREE.BufferAttribute(saltLines(heightAt), 3)); crust.frustumCulled = false; scene.add(crust);
  // two low earth banks with stakes, for a force that holds its ground in a battle
  const stakes = [0, 1].map(() => {
    const b = new Builder(400), earth = mix(rgb(PAL.adobeDark), rgb(PAL.plain), 0.4), wood = rgb(PAL.timber);
    b.add(T.box, 0, 0, 0, 3.4, 0.13, 0.3, 0, earth, mix(earth, rgb(PAL.plain), 0.5));
    for (let i = 0; i < 10; i++) b.add(T.box, -1.5 + i * 0.333, 0.08, 0.12, 0.04, 0.36, 0.04, 0, wood, wood, 0, 0.55);
    const m = new THREE.Mesh(b.toGeometry(), mat); m.visible = false; m.matrixAutoUpdate = false; m.castShadow = true; scene.add(m); return m;
  });
  const townlife = createTownLife(mat, heightAt, fx); scene.add(townlife.group);
  const labels = createLabels(document.getElementById('ui'));

  // ---- the visual model: what is drawn. Normally a copy of the state; during a month it lags behind ----
  const vis = { cities: {}, roads: {}, armies: {}, menu: true };
  function readState() {
    const st = app.game && app.game.state;
    vis.menu = !st;
    const frozen = st && battle.active() ? battle.at() : null;      // the town being fought over changes hands on the map, not behind it
    for (const c of CITIES) {
      if (c.id === frozen && vis.cities[c.id]) continue;
      const s = st && st.cities && st.cities[c.id];
      vis.cities[c.id] = s ? { owner: s.owner || c.owner, b: Object.assign({ bazaar: 0, farm: 0, granary: 0, barracks: 0 }, s.b), build: s.build ? { b: s.build.b } : null,
        siege: s.siege ? { side: (st.armies && st.armies[s.siege.army] && st.armies[s.siege.army].side) || 'gov', army: s.siege.army, n: menAt(st, c.id, s.siege.army) } : null }
        : { owner: c.owner, b: { bazaar: c.tier >= 2 ? 1 : 0, farm: 1, granary: c.tier === 3 ? 1 : 0, barracks: c.tier === 3 ? 1 : 0 }, build: null, siege: null };
    }
    for (const r of ROADS) { const s = st && st.roads && st.roads[r.id]; vis.roads[r.id] = { improved: !!(s && s.improved), work: !!(s && s.work) }; }
    vis.armies = {};
    if (st && st.armies) for (const id in st.armies) { const a = st.armies[id]; if (a && TOWN[a.at]) vis.armies[id] = copyArmy(a); }
  }
  function copyArmy(a) { return { id: a.id, side: a.side, at: a.at, inf: a.inf | 0, cav: a.cav | 0, art: a.art | 0, garrison: !!a.garrison, dest: a.dest || null, path: a.path || [], prog: +a.prog || 0, supplied: a.supplied !== false, x: 0, z: 0, ry: 0, moving: false, onRoad: false, frac: 0, roadTo: null }; }
  function menAt(st, cityId, armyId) {              // everyone of the besieger's side camped at that town
    const lead = st.armies && st.armies[armyId]; let n = 0;
    if (lead) for (const id in st.armies) { const a = st.armies[id]; if (a.at === cityId && a.side === lead.side) n += (a.inf | 0) + (a.cav | 0); }
    return n;
  }
  // How far along the road to its next town a marching army stands between months (0 = still in town).
  function marchFrac(a) {
    if (a.garrison || !a.dest || !a.path || !a.path.length || !(a.prog > 0)) return 0;
    const r = roadBetweenIds(a.at, a.path[0]); if (!r) return 0;
    let cost = 0; try { cost = app.game.roadInfo(r.id).cost; } catch (e) { cost = 0; }
    if (!(cost > 0)) cost = 2;
    const f = clamp(a.prog / cost, 0, 0.9); return f < 0.04 ? 0 : f;
  }

  function townSig(c) { return c.owner + '|' + c.b.bazaar + c.b.farm + c.b.granary + c.b.barracks + '|' + (c.build ? c.build.b : '') + '|' + (c.siege ? c.siege.side + (c.siege.n > 5000 ? 3 : c.siege.n > 2500 ? 2 : 1) : ''); }
  function rebuildTown(id, opt) {
    const t = TOWN[id], c = vis.cities[id]; if (!t || !c) return;
    let e = towns[id];
    if (!e) { e = towns[id] = { mesh: new THREE.Mesh(new THREE.BufferGeometry(), mat), sig: '', sites: {} }; e.mesh.position.set(t.x, 0, t.z); e.mesh.updateMatrix(); e.mesh.matrixAutoUpdate = false; e.mesh.castShadow = true; e.mesh.receiveShadow = true; townGroup.add(e.mesh); }
    const r = buildTown(t, c, opt);
    e.mesh.geometry.dispose(); e.mesh.geometry = r.geo; e.sig = opt ? '' : townSig(c);
    if (!opt || !opt.only) e.sites = r.sites;
    shadowDirty = true;
  }
  const _w = { x: 0, z: 0 };
  const _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _ps = new THREE.Vector3(), _sc = new THREE.Vector3();
  const veilH = t => 0.62 + 0.14 * t.walls;
  function syncHaze() {
    let n = 0;
    for (const c of CITIES) {
      if (vis.cities[c.id].owner === 'gov' || c.id === liftingTown) continue;
      const t = TOWN[c.id];
      M4.compose(_ps.set(t.x, 0.07, t.z), _q.setFromAxisAngle(_up, t.rot), _sc.set(t.R, veilH(t), t.R)); haze.mesh.setMatrixAt(n++, M4);
    }
    haze.mesh.count = n; haze.mesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < CITIES.length; i++) {
      const t = TOWN[CITIES[i].id], r = t.R * 1.32 + 2.2;
      M4.makeScale(r, 1, r); M4.setPosition(t.x, 0.12, t.z); ownerRings.setMatrixAt(i, M4); ownerRings.setColorAt(i, _col.set(OWNER[vis.cities[CITIES[i].id].owner] || PAL.rebelLight));
    }
    ownerRings.instanceMatrix.needsUpdate = true; if (ownerRings.instanceColor) ownerRings.instanceColor.needsUpdate = true;
  }
  let liftingTown = null;
  let roadSig = '', roadK = 1;
  function rebuildRoads(force) {
    let sig = roadK.toFixed(2);
    for (const id in vis.roads) sig += (vis.roads[id].improved ? 'i' : vis.roads[id].work ? 'w' : '-');
    if (sig === roadSig && !force) return;
    roadSig = sig;
    roadMesh.geometry.dispose(); roadMesh.geometry = buildRoads(B, heightAt, vis.roads, roadK);
  }
  // Where each army stands: garrisons on the parade ground inside, field armies in front of the south wall.
  function layoutArmies() {
    const per = {};
    const ids = Object.keys(vis.armies).sort();
    for (const id of ids) {
      const a = vis.armies[id]; if (a.moving) continue;
      const t = TOWN[a.at]; if (!t) continue;
      const f = marchFrac(a);
      if (f) { roadPoint(roadBetweenIds(a.at, a.path[0]), a.at, f, _rp); a.x = _rp.x; a.z = _rp.z; a.ry = _rp.dir; a.onRoad = true; a.frac = f; a.roadTo = a.path[0]; continue; }
      a.onRoad = false;
      const p = per[a.at] || (per[a.at] = { g: 0, f: 0 });
      const c = vis.cities[a.at], besieger = c && c.siege && c.siege.army === id;
      if (a.garrison) { armySlot(t, 0, _w); a.x = _w.x + p.g * 1.6; a.z = _w.z + (p.g ? 0.9 : 0); p.g++; a.ry = 0; }
      else { armySlot(t, besieger ? 1 : 1 + p.f + (c && c.siege && !besieger ? 1 : 0), _w); if (!besieger) p.f++; a.x = _w.x; a.z = _w.z; a.ry = besieger || a.side !== c.owner ? PI : 0; }
    }
  }
  const armyList = [], _rp = { x: 0, z: 0, dir: 0 };
  function syncArmies(skipLayout) {
    if (!skipLayout) layoutArmies();
    armyList.length = 0;
    for (const id in vis.armies) { const a = vis.armies[id]; if (a.hidden) continue; armyList.push({ id, side: a.side, inf: a.inf, cav: a.cav, art: a.art, x: a.x, z: a.z, ry: a.ry, flat: !a.moving && !a.onRoad, col: a.onRoad }); }
    armies.sync(armyList);
    shadowDirty = true; labelsDirty = true;
  }
  function syncSiegeSmoke() {
    fx.clearEmitters('siege:');
    if (vis.menu) return;
    for (const id in vis.cities) if (vis.cities[id].siege) {
      const t = TOWN[id];
      fx.setEmitter('siege:' + id, t.x + t.R * 0.2, 0.8, t.z - t.R * 0.1, 'smoke', 2.2);
      fx.setEmitter('siege:' + id + 'b', t.x - t.R * 0.6, 0.3, t.z + wallR(t, PI / 2) + 2.6, 'smoke', 1.2);
    }
  }
  // Bring everything in line with the state. Cheap when nothing changed.
  function syncAll(force) {
    readState(); battle.inject();
    for (const c of CITIES) { const e = towns[c.id]; if (force || !e || e.sig !== townSig(vis.cities[c.id])) rebuildTown(c.id); }
    syncHaze(); rebuildRoads(force); syncArmies(); life.sync(vis); syncSiegeSmoke(); syncSelection();
    labelsDirty = true;
  }

  // ---- camera ---------------------------------------------------------------------------------------
  const cam = { fx: -246, fz: 38, d: 160, gx: -246, gz: 38, gd: 160, vx: 0, vz: 0, ox: 0, oy: 0, t: 0, gt: 0, moved: true };
  const insets = { top: 0, right: 0, bottom: 0, left: 0 };
  let W = 1, H = 1, dMax = 520, renderScale = 1;
  const pitchOf = d => (41 + 18 * sstep(D_MIN, 420, d) - 14 * cam.t) * PI / 180;      // cam.t: the lower, nearer look of the city view
  const uppOf = d => (2 * d * tan(FOV * PI / 360)) / H;
  function limits() {
    const upp = uppOf(cam.gd), hx = upp * W * 0.5, hz = upp * H * 0.5 / sin(pitchOf(cam.gd));
    const mx = min(250, hx * 0.62), mz = min(90, hz * 0.5);
    cam.gx = clamp(cam.gx, -268 + mx, 272 - mx); cam.gz = clamp(cam.gz, -112 + mz, 92 - mz);
    cam.gd = clamp(cam.gd, cam.gt ? 18 : D_MIN, dMax);
  }
  function resize() {
    W = canvas.clientWidth || window.innerWidth || 800; H = canvas.clientHeight || window.innerHeight || 360;
    renderer.setPixelRatio(min(window.devicePixelRatio || 1, Q.dpr) * renderScale);
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    dMax = clamp(620 / (2 * tan(FOV * PI / 360) * (W / H)), 300, 640);
    limits(); cam.moved = true; labelsDirty = true;
  }
  function applyCamera(dt) {
    const k = 1 - exp(-dt * 9);
    if (!dragging && (abs(cam.vx) > 0.01 || abs(cam.vz) > 0.01)) { cam.gx += cam.vx * dt; cam.gz += cam.vz * dt; const f = exp(-dt * 5); cam.vx *= f; cam.vz *= f; limits(); }
    const ox = (insets.left - insets.right) / 2, oy = (insets.top - insets.bottom) / 2;
    const px = cam.fx, pz = cam.fz, pd = cam.d, pox = cam.ox, poy = cam.oy;
    cam.fx += (cam.gx - cam.fx) * k; cam.fz += (cam.gz - cam.fz) * k; cam.d += (cam.gd - cam.d) * k; cam.ox += (ox - cam.ox) * k; cam.oy += (oy - cam.oy) * k;
    const pt = cam.t; cam.t += (cam.gt - cam.t) * k;
    if (abs(cam.fx - px) + abs(cam.fz - pz) + abs(cam.d - pd) * 0.2 + abs(cam.ox - pox) * 0.01 + abs(cam.oy - poy) * 0.01 + abs(cam.t - pt) < 1e-4 && !cam.moved) return false;
    cam.moved = false;
    const p = pitchOf(cam.d), upp = uppOf(cam.d);
    const tx = cam.fx - cam.ox * upp, tz = cam.fz - cam.oy * upp / sin(p);
    camera.position.set(tx, cam.d * sin(p), tz + cam.d * cos(p));
    camera.lookAt(tx, 0, tz);
    camera.near = max(2, cam.d * 0.2); camera.far = cam.d * 5 + 900; camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    scene.fog.near = cam.d * 0.95; scene.fog.far = cam.d * 3.4 + 220;
    // roads and banners are drawn a little larger from far away, in a few steps
    const k2 = cam.d < 70 ? 1 : cam.d < 120 ? 1.5 : cam.d < 200 ? 2.3 : cam.d < 330 ? 3.6 : cam.d < 480 ? 5.2 : 6.6;
    if (k2 !== roadK) { roadK = k2; rebuildRoads(); syncSelection(); }
    armies.setBannerScale(clamp(cam.d / 60, 1, 5.5));
    labels.setFar(cam.d > 330);
    const ro = 0.5 * sstep(150, 300, cam.d); ownerRings.visible = ro > 0.01 && !vis.menu; ownerRings.material.opacity = ro;
    crust.material.opacity = 0.4 + 0.5 * sstep(60, 260, cam.d);
    if (Q.shadow) {
      const E = clamp(upp * W * 0.7, 26, 420);
      if (shadowDirty || abs(tx - sh.x) + abs(tz - sh.z) > E * 0.15 || abs(E - sh.e) > sh.e * 0.2) {
        sh.x = tx; sh.z = tz; sh.e = E; shadowDirty = false;
        sun.target.position.set(tx, 0, tz); sun.position.set(tx + SUN.x * 600, SUN.y * 600, tz + SUN.z * 600);
        const sc = sun.shadow.camera; sc.left = -E; sc.right = E; sc.top = E; sc.bottom = -E; sc.near = 100; sc.far = 1100; sc.updateProjectionMatrix();
        sun.shadow.normalBias = E * 0.0011; sun.shadow.bias = -0.0005;
        sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
        renderer.shadowMap.needsUpdate = true;
      }
    }
    labelsDirty = true;
    return true;
  }
  const sh = { x: 1e9, z: 1e9, e: 1 };
  let shadowDirty = true, labelsDirty = true;
  const _v = new THREE.Vector3(), _ray = new THREE.Vector3();
  function project(x, y, z, out) {
    _v.set(x, y, z).project(camera);
    out.x = (_v.x * 0.5 + 0.5) * W; out.y = (-_v.y * 0.5 + 0.5) * H; out.ok = _v.z > -1 && _v.z < 1;
    return out;
  }
  function groundAt(sx, sy, out) {                 // screen px -> point on the land
    _v.set((sx / W) * 2 - 1, -(sy / H) * 2 + 1, 0.5).unproject(camera);
    _ray.copy(_v).sub(camera.position).normalize();
    let t = -camera.position.y / (_ray.y || -1e-6);
    for (let i = 0; i < 2; i++) { const hx = camera.position.x + _ray.x * t, hz = camera.position.z + _ray.z * t; t = (heightAt(hx, hz) - camera.position.y) / (_ray.y || -1e-6); }
    out.x = camera.position.x + _ray.x * t; out.z = camera.position.z + _ray.z * t;
    return out;
  }
  function freeRect(out) { out.x0 = insets.left; out.y0 = insets.top; out.x1 = W - insets.right; out.y1 = H - insets.bottom; return out; }
  const _p = { x: 0, y: 0, ok: false }, _fr = { x0: 0, y0: 0, x1: 0, y1: 0 };
  function onScreen(x, z, margin = 50) { project(x, 0, z, _p); freeRect(_fr); return _p.ok && _p.x > _fr.x0 + margin && _p.x < _fr.x1 - margin && _p.y > _fr.y0 + margin * 0.6 && _p.y < _fr.y1 - margin * 0.6; }
  function flyTo(x, z, d) { cam.gx = x; cam.gz = z; if (d) cam.gd = d; cam.vx = cam.vz = 0; limits(); }
  function townDistance(t) {                        // camera distance at which the town and its fields fill the free area
    const fw = max(120, W - insets.left - insets.right), fh = max(100, H - insets.top - insets.bottom), tanH = 2 * tan(FOV * PI / 360);
    const needW = t.R * 2.38 + 7, needH = (t.R * 2.38 + 5) * sin(pitchOf(D_TOWN)) + 3;
    return clamp(max(needW * H / (fw * tanH), needH * H / (fh * tanH)), D_MIN + 6, 150);
  }
  function fit(w, h) {                              // camera distance at which a w x h patch of ground fills the free area
    const fw = max(120, W - insets.left - insets.right), fh = max(100, H - insets.top - insets.bottom), tanH = 2 * tan(FOV * PI / 360);
    return clamp(max(w * H / (fw * tanH), (h * sin(pitchOf(40)) + 2.5) * H / (fh * tanH)), D_MIN, 150);
  }
  const cityDistance = t => max(19, townDistance(t) * 0.62);
  // When the ui opens a panel over a town the player is looking at, step back just enough to keep it whole.
  function refit() {
    if (battle.active()) return battle.frame();
    const s = app.sel || {}, t = s.type === 'city' && TOWN[s.id];
    if (!t || !app.game || hypot(cam.gx - t.x, cam.gz - t.z) > t.R * 1.6) return;
    const need = app.cityView === s.id ? cityDistance(t) : townDistance(t);
    if (cam.gd < need && cam.gd > need * 0.45) flyTo(t.x, t.z, need);
  }
  function focusCity(id, instant) {
    const t = TOWN[id]; if (!t) return;
    flyTo(t.x, t.z, townDistance(t));
    if (instant) { cam.fx = cam.gx; cam.fz = cam.gz; cam.d = cam.gd; cam.moved = true; }
  }

  // ---- selection, pick mode, highlights --------------------------------------------------------------
  let reach = null;                                // null | { [cityId]: turns }
  let hoverCity = null, stripSig = '';
  function pathRoads(from, path) {
    const ids = []; let prev = from;
    for (const c of path || []) { if (c === prev) continue; const r = roadBetweenIds(prev, c); if (r) ids.push(r.id); prev = c; }
    return ids;
  }
  function setStrip(ids, colour) {
    const sig = ids.join(',') + colour + roadK;
    if (sig === stripSig) return; stripSig = sig;
    strip.visible = ids.length > 0;
    if (!ids.length) return;
    strip.geometry.dispose(); strip.geometry = buildStrip(B, heightAt, ids, 0.95 * roadK + 0.25, rgb(PAL.gold));
    stripMat.color.set(colour);
  }
  function syncSelection() {
    const s = app.sel || {}, st = app.game && app.game.state;
    let ids = [], colour = PAL.gold;
    selRing.visible = false;
    if (st && s.type === 'city' && TOWN[s.id]) { const t = TOWN[s.id]; selRing.visible = true; selRing.position.set(t.x, 0.14, t.z); selRing.scale.setScalar(t.R * 1.19 + 1.5); selRing.userData.base = t.R * 1.19 + 1.5; }
    else if (st && s.type === 'army' && vis.armies[s.id] && !vis.armies[s.id].hidden) { const a = vis.armies[s.id]; selRing.visible = true; selRing.position.set(a.x, heightAt(a.x, a.z) + 0.14, a.z - 0.3); selRing.scale.setScalar(1.7); selRing.userData.base = 1.7; if (a.dest && a.path) ids = pathRoads(a.at, a.path); }
    else if (st && s.type === 'road' && ROAD[s.id]) ids = [s.id];
    // pick mode: rings on the towns the army can reach, path preview to the hovered one
    reach = null; reachRings.count = 0;
    if (st && app.pick && app.game.path) {
      reach = {}; let n = 0;
      for (const c of CITIES) {
        let p = null; try { p = app.game.path(app.pick.army, c.id); } catch (e) { p = null; }
        const a = st.armies && st.armies[app.pick.army];
        if (!p || !p.path || (a && a.at === c.id)) continue;
        reach[c.id] = { turns: p.turns || 0, path: p.path };
        const t = TOWN[c.id]; M4.makeScale(t.R * 1.19 + 1.2, 1, t.R * 1.19 + 1.2); M4.setPosition(t.x, 0.16, t.z); reachRings.setMatrixAt(n++, M4);
      }
      reachRings.count = n; reachRings.instanceMatrix.needsUpdate = true;
      const a = st.armies && st.armies[app.pick.army];
      if (hoverCity && reach[hoverCity] && a) { ids = pathRoads(a.at, reach[hoverCity].path); colour = PAL.govLight; }
    }
    setStrip(ids, colour);
    labelsDirty = true; labelSetDirty = true;
  }
  let labelSetDirty = true;
  function refreshLabels() {
    labelSetDirty = false;
    labels.begin();
    if (!vis.menu) {
      const s = app.sel || {}, st = app.game.state;
      for (const c of CITIES) {
        const t = TOWN[c.id], v = vis.cities[c.id];
        let hungry = false;
        for (const id in vis.armies) { const a = vis.armies[id]; if (a.at === c.id && a.side === 'gov' && !a.supplied) hungry = true; }
        labels.city(c.id, { name: c.fa, owner: v.owner, tier: c.tier, x: t.x, y: 0, z: t.z - t.R * 1.04 - 0.8, z2: t.z + t.R * 1.1 + 1, sel: s.type === 'city' && s.id === c.id,
          marks: { build: !!v.build, siege: !!v.siege, hungry }, dim: !!reach && !reach[c.id], reach: !!reach && !!reach[c.id], turns: reach && reach[c.id] ? reach[c.id].turns : 0 });
      }
      for (const id in vis.armies) {
        const a = vis.armies[id], r = armies.recs.get(id); if (!r) continue;
        labels.army(id, { side: a.side, men: a.men != null ? a.men : a.inf + a.cav, guns: a.art, x: r.bx, y: r.by + 2.7 * armies.bannerScale(), z: r.bz, sel: s.type === 'army' && s.id === id, hungry: a.side === 'gov' && !a.supplied, dim: !!reach });
      }
      // standards over the working buildings of government towns, only when the camera is close
      if (cam.d < 105) for (const c of CITIES) {
        const v = vis.cities[c.id], e = towns[c.id], t = TOWN[c.id]; if (v.owner !== 'gov' || !e) continue;
        if (hypot(t.x - cam.fx, t.z - cam.fz) > cam.d * 1.4 + t.R) continue;
        for (const b in e.sites) { const p = e.sites[b]; if (!(v.b[b] > 0) && !(v.build && v.build.b === b)) continue; toWorld(t, p[0], p[2], _w); labels.site(c.id + ':' + b, { city: c.id, b, level: v.b[b] | 0, building: !!(v.build && v.build.b === b), x: _w.x, y: p[1], z: _w.z }); }
      }
      void st;
    }
    nearTown();
    labels.end();
    labelsDirty = true;
  }

  // ---- input -----------------------------------------------------------------------------------------
  const ptrs = new Map();
  let dragging = false, tapOk = false, downX = 0, downY = 0, downT = 0, pinch = 0, lastMoveT = 0;
  const _g = { x: 0, z: 0 };
  function zoomAt(sx, sy, factor) {
    const before = cam.gd; cam.gd = clamp(cam.gd * factor, min(D_MIN, before), dMax); const s = cam.gd / before;
    groundAt(sx, sy, _g);
    cam.gx = _g.x + (cam.gx - _g.x) * s; cam.gz = _g.z + (cam.gz - _g.z) * s; limits();
  }
  function onDown(e) {
    if (vis.menu) return;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* synthetic or lost pointer */ }
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1) { dragging = true; tapOk = true; downX = e.clientX; downY = e.clientY; downT = performance.now(); cam.vx = cam.vz = 0; if (app.pick) hover(e.clientX, e.clientY); }
    else { tapOk = false; pinch = 0; }
  }
  function onMove(e) {
    const p = ptrs.get(e.pointerId);
    if (!p) { if (app.pick && e.pointerType === 'mouse') hover(e.clientX, e.clientY); return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 1) {
      if (hypot(e.clientX - downX, e.clientY - downY) > 9) tapOk = false;
      if (tapOk) return;
      const upp = uppOf(cam.d), sp = sin(pitchOf(cam.d)), wx = -dx * upp, wz = -dy * upp / sp;
      cam.gx += wx; cam.gz += wz; limits(); cam.fx = cam.gx; cam.fz = cam.gz; cam.moved = true;
      const now = performance.now(), dtm = max(8, now - lastMoveT) / 1000; lastMoveT = now;
      cam.vx = cam.vx * 0.5 + (wx / dtm) * 0.5; cam.vz = cam.vz * 0.5 + (wz / dtm) * 0.5;
    } else if (ptrs.size === 2) {
      const it = ptrs.values(), a = it.next().value, b = it.next().value, dist = hypot(a.x - b.x, a.y - b.y) || 1;
      if (pinch) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, pinch / dist);
      pinch = dist; cam.vx = cam.vz = 0;
    }
  }
  function onUp(e) {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (ptrs.size === 0) {
      dragging = false;
      if (performance.now() - lastMoveT > 90) cam.vx = cam.vz = 0;
      if (tapOk && e.type === 'pointerup' && performance.now() - downT < 600) tap(e.clientX, e.clientY);
    }
    pinch = 0;
  }
  function onWheel(e) { if (vis.menu) return; e.preventDefault(); zoomAt(e.clientX, e.clientY, exp(clamp(e.deltaY, -200, 200) * 0.0016)); }
  function hitTown(sx, sy) {
    groundAt(sx, sy, _g);
    let best = null, bd = 1e9;
    for (const id in TOWN) {
      const t = TOWN[id];
      if (insideTown(t, _g.x, _g.z, 1.0)) return id;
      project(t.x, 0, t.z, _p); const d = hypot(_p.x - sx, _p.y - sy);
      if (_p.ok && d < (reach && reach[id] ? 30 : 24) && d < bd) { bd = d; best = id; }
    }
    return best;
  }
  function hitRoad(sx, sy) {
    groundAt(sx, sy, _g);
    const tol = max(1.3, uppOf(cam.d) * 16); let best = null, bd = tol;
    for (const id in ROAD) { const r = ROAD[id]; for (let i = r.i0; i <= r.i1; i++) { const d = hypot(r.pts[i * 2] - _g.x, r.pts[i * 2 + 1] - _g.z); if (d < bd) { bd = d; best = id; } } }
    return best;
  }
  function hitArmy(sx, sy) {
    let best = null, bd = 26;
    for (const r of armies.recs.values()) { project(r.x, r.by + 0.3, r.z, _p); const d = hypot(_p.x - sx, _p.y - sy); if (_p.ok && d < bd) { bd = d; best = r.id; } }
    return best;
  }
  function tap(x, y) {
    if (!app.game || playback.playing() || battle.active()) return;
    const rect = canvas.getBoundingClientRect(), sx = x - rect.left, sy = y - rect.top;
    const lab = labels.hitTest(sx, sy);
    if (lab && lab.type === 'site' && !app.pick) {                // a standard over a working building: tell the ui which one
      const s = app.sel || {}; if (!(s.type === 'city' && s.id === lab.id)) app.select('city', lab.id);
      return app.emit('city:district', { city: lab.id, b: lab.b });
    }
    if (lab && lab.type !== 'army') return app.select('city', lab.id);
    if (lab) { const a = vis.armies[lab.id]; return app.pick ? (a && app.select('city', a.at)) : app.select('army', lab.id); }
    const town = hitTown(sx, sy); if (town) return app.select('city', town);
    const army = hitArmy(sx, sy);
    if (army) { const a = vis.armies[army]; return app.pick ? (a && app.select('city', a.at)) : app.select('army', army); }
    if (app.pick) return app.endPick();                          // a tap on empty land gives up choosing a destination
    const road = hitRoad(sx, sy); if (road) return app.select('road', road);
    app.select(null);
  }
  function hover(x, y) {
    const rect = canvas.getBoundingClientRect(), id = hitTown(x - rect.left, y - rect.top);
    if (id !== hoverCity) { hoverCity = id; syncSelection(); }
  }
  canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('resize', resize);

  // ---- quality ---------------------------------------------------------------------------------------
  function applyQuality() {
    qName = QUALITY[app.settings.quality] ? app.settings.quality : 'mid'; Q = QUALITY[qName];
    const on = !!Q.shadow;
    if (renderer.shadowMap.enabled !== on) { renderer.shadowMap.enabled = on; mat.needsUpdate = true; matRoad.needsUpdate = true; }
    sun.castShadow = on;
    if (on) {
      if (sun.shadow.mapSize.x !== Q.shadow) { sun.shadow.mapSize.set(Q.shadow, Q.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
      sun.shadow.radius = 1.5;
    }
    const hi = qName === 'high';
    for (const m of treeMesh) m.castShadow = hi;
    armies.setShadows(hi); life.setShadows(hi);
    armies.setQuality(qName); life.setQuality(qName); townlife.setQuality(qName); townlife.setShadows(hi);
    clouds.visible = Q.clouds;
    layTrees(Q.trees);
    minFrame = 1000 / Q.fps - 2;
    shadowDirty = true; resize();
  }

  // ---- month playback --------------------------------------------------------------------------------
  const playback = createPlayback({
    vis, TOWN, heightAt, armies, fx, copyArmy, rebuildTown, rebuildRoads, syncArmies, syncHaze, layoutArmies, onScreen, flyTo,
    camDist: () => cam.gd, pulse(x, z, r, colour) { pulseRing.visible = true; pulseRing.position.set(x, 0.18, z); pulseRing.userData.r = r; pulseRing.userData.t = 0; pulseRing.material.color.set(colour || PAL.goldLight); },
    lift(id, on) { liftingTown = on ? id : null; const t = TOWN[id]; haze.lift.visible = on; if (on && t) { haze.lift.position.set(t.x, 0.07, t.z); haze.lift.rotation.y = t.rot; haze.lift.scale.set(t.R, veilH(t), t.R); haze.lift.userData.h = veilH(t); haze.lift.material.opacity = 1; } syncHaze(); },
    liftSet(u) { haze.lift.material.opacity = max(0, 1 - u); haze.lift.position.y = 0.07 + u * 2.6; haze.lift.scale.y = (haze.lift.userData.h || 0.8) * (1 + u * 1.6); },
    popMesh: (() => { const m = new THREE.Mesh(new THREE.BufferGeometry(), mat); m.visible = false; m.castShadow = true; scene.add(m); return m; })(),
    done() { syncAll(); app.turnPlayed(); }, resync() { syncAll(); },
    markLabels() { labelsDirty = true; labelSetDirty = true; }, markShadow() { shadowDirty = true; },
  });

  // ---- the playable battle (DESIGN.md section 8) --------------------------------------------------------
  const battle = createBattle({
    vis, TOWN, armies, fx, stakes, flyTo, fit, syncArmies, resync() { syncAll(); },
    capture(id, by) { const t = TOWN[id]; flyTo(t.x, t.z + t.R * 0.3, max(cam.gd, townDistance(t) * 0.95)); playback.play({ steps: [{ k: 'capture', city: id, by }] }, { silent: true }); },
    markLabels() { labelsDirty = true; labelSetDirty = true; },
  });
  // ---- life in the town the camera is close to: people, camels, builders, and the garrison at drill ----
  let lifeTown = null;
  function nearTown() {
    let best = null, bd = 1e9;
    if (!vis.menu && cam.d < 100) for (const c of CITIES) {
      if (vis.cities[c.id].owner !== 'gov') continue;
      const t = TOWN[c.id], d = hypot(t.x - cam.fx, t.z - cam.fz); if (d < cam.d * 0.9 + t.R && d < bd) { bd = d; best = c.id; }
    }
    if (best !== lifeTown && lifeTown) for (const id in vis.armies) { const a = vis.armies[id]; if (a.at === lifeTown && a.garrison && !a.moving && !a.hidden) armies.place(id, a.x, a.z, a.ry); }
    lifeTown = best;
    townlife.setTown(best ? TOWN[best] : null, best ? vis.cities[best] : null);
  }
  function drill(time) {                              // the garrison marches up and down its parade ground
    if (!lifeTown || playback.playing() || battle.active()) return;
    for (const id in vis.armies) {
      const a = vis.armies[id]; if (a.at !== lifeTown || !a.garrison || a.moving || a.hidden) continue;
      const ph = time * 0.32 + a.x, s = sin(ph), t = TOWN[lifeTown];
      armies.place(id, a.x + cos(t.rot) * s * 0.8, a.z - sin(t.rot) * s * 0.8, t.rot + (cos(ph) > 0 ? PI / 2 : -PI / 2), time + 0.01);
    }
  }
  let cvBack = null;                                  // where the camera was before the city view
  // Choosing a destination: step back until the army's town and everything within about three months is in
  // the free part of the screen; afterwards return, unless the player has moved the camera himself.
  let pickBack = null;
  function framePick() {
    const st = app.game && app.game.state, a = st && st.armies && st.armies[app.pick.army], t0 = a && TOWN[a.at];
    if (!t0 || !reach) return;
    let x0 = t0.x, x1 = t0.x, z0 = t0.z, z1 = t0.z, n = 0;
    for (const lim of [3, 99]) { if (n) break; for (const id in reach) { if (reach[id].turns > lim) continue; const t = TOWN[id]; x0 = min(x0, t.x); x1 = max(x1, t.x); z0 = min(z0, t.z); z1 = max(z1, t.z); n++; } }
    if (!n) return;
    if (!pickBack) pickBack = { x: cam.gx, z: cam.gz, d: cam.gd, t: cam.gt };
    cam.gt = 0;
    // room in pixels for the labels: 75 px at the sides, 130 above (label and the ui's own banner), 20 below
    const fw = max(200, W - insets.left - insets.right), fh = max(140, H - insets.top - insets.bottom), tanH = 2 * tan(FOV * PI / 360), w = x1 - x0 + 16, h = z1 - z0 + 16;
    let d = 220, upp = 0.3;
    for (let i = 0; i < 3; i++) { upp = max(w / (fw - 150), h * sin(pitchOf(d)) / (fh - 150)); d = clamp(upp * H / tanH, 70, dMax); }
    flyTo((x0 + x1) / 2, (z0 + z1) / 2 - 55 * uppOf(d) / sin(pitchOf(d)), d);
    pickBack.tx = cam.gx; pickBack.tz = cam.gz; pickBack.td = cam.gd;
  }
  function endPickCam() {
    const b = pickBack; pickBack = null; if (!b) return;
    cam.gt = app.cityView ? 1 : 0;
    if (abs(cam.gx - b.tx) + abs(cam.gz - b.tz) < 8 && abs(cam.gd - b.td) < b.td * 0.08) flyTo(b.x, b.z, b.d);
  }
  function golden(on) { sun.color.set(on ? '#ffc98a' : PAL.sun); hemi.groundColor.set(on ? '#f0b070' : PAL.apricot); scene.fog.color.set(on ? '#f6d8a8' : PAL.haze); scene.background.set(on ? '#f6d8a8' : PAL.haze); }

  // ---- bus -------------------------------------------------------------------------------------------
  const offs = [
    app.on('game', g => { battle.close(); cvBack = null; cam.gt = 0; golden(!g); syncAll(true); if (g) focusCity('tehran', true); else menuT = 0; labels.setVisible(!!g); }),
    app.on('state', () => { if (!playback.playing()) syncAll(); }),
    app.on('select', () => {
      syncSelection();
      const s = app.sel || {};                                    // keep what was chosen in the part of the screen the ui does not cover
      if (battle.active()) return;
      if (s.type === 'city' && TOWN[s.id] && !onScreen(TOWN[s.id].x, TOWN[s.id].z, 30)) flyTo(TOWN[s.id].x, TOWN[s.id].z);
      else if (s.type === 'city') refit();
      else if (s.type === 'army' && vis.armies[s.id] && !onScreen(vis.armies[s.id].x, vis.armies[s.id].z, 30)) flyTo(vis.armies[s.id].x, vis.armies[s.id].z);
    }),
    app.on('pick', () => { hoverCity = null; syncSelection(); if (app.pick) framePick(); else endPickCam(); }),
    app.on('focus', f => { if (!f) return; if (f.type === 'city') focusCity(f.id); else if (f.type === 'army' && vis.armies[f.id]) flyTo(vis.armies[f.id].x, vis.armies[f.id].z); }),
    app.on('turn:play', report => {
      if (paused) { syncAll(); setTimeout(() => app.turnPlayed(), 0); return; }
      // the sim reports only arrivals; a month's march that ends on the road is derived here from the new state
      const steps = ((report && report.steps) || []).slice(), st = app.game && app.game.state;
      try {
        if (st && st.armies) for (const id in st.armies) {
          const a = st.armies[id], f = TOWN[a.at] ? marchFrac(a) : 0, v = vis.armies[id];
          if (f && !(v && v.onRoad && v.roadTo === a.path[0] && v.at === a.at && Math.abs(v.frac - f) < 0.02)) steps.push({ k: 'advance', army: id, from: a.at, to: a.path[0], f1: f });
        }
      } catch (e) { /* the plain report still plays */ }
      playback.play({ steps });
    }),
    app.on('settings', () => { if (app.settings.quality !== qName) applyQuality(); }),
    // one continuous world: the city view is this map, flown in close and a little lower; closing it flies back
    app.on('cityview', id => {
      const t = id && TOWN[id];
      if (t) { if (!cvBack) cvBack = { x: cam.gx, z: cam.gz, d: cam.gd }; cam.gt = 1; flyTo(t.x, t.z, cityDistance(t)); }
      else { cam.gt = 0; if (cvBack) { if (!battle.active()) flyTo(cvBack.x, cvBack.z, max(cvBack.d, cam.gd)); cvBack = null; } }
      cam.moved = true; labelSetDirty = true;
    }),
    app.on('city:focus', f => {                                    // the ui points at one working building: lean towards it
      const id = (f && f.city) || app.cityView || (app.sel && app.sel.type === 'city' && app.sel.id), t = TOWN[id], e = towns[id];
      if (!f || !t || battle.active()) return;
      const p = e && e.sites[f.b], c = p ? [p[0], p[2]] : siteCentre(t, f.b); toWorld(t, c[0], c[1], _w);
      flyTo(t.x + (_w.x - t.x) * 0.55, t.z + (_w.z - t.z) * 0.55, min(cam.gd, cityDistance(t)));
      pulseRing.visible = true; pulseRing.position.set(_w.x, 0.18, _w.z); pulseRing.userData.r = 2.4; pulseRing.userData.t = 0; pulseRing.material.color.set(PAL.goldLight);
    }),
    app.on('battle', b => { if (b) { playback.finish(); battle.open(b); } else { if (playback.playing()) playback.finish(); battle.close(); } }),
    app.on('battle:round', ev => battle.round(ev)),
  ];

  // ---- loop ------------------------------------------------------------------------------------------
  let raf = 0, last = 0, minFrame = 14, paused = false, time = 0, menuT = 0, fps = 60, calls = 0, tris = 0, frameNo = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const el = now - last;
    if (el < minFrame) return;
    const dt = min(0.1, el / 1000); last = now; time += dt; frameNo++;
    adaptTick(el);
    fps += ((1000 / max(1, el)) - fps) * 0.1;
    if (vis.menu) {                                               // main menu: a slow drift over the country
      menuT += dt; const A = TOWN.tehran, Bm = TOWN.mashhad, u = 0.5 - 0.5 * cos(menuT * 0.014);
      cam.gd = 120; cam.gx = A.x + 10 + (Bm.x - A.x - 20) * u; cam.gz = A.z + (Bm.z - A.z) * u - 14 + 9 * sin(menuT * 0.05); cam.vx = cam.vz = 0;
    }
    applyCamera(dt);
    playback.update(min(0.5, el / 1000), time);
    battle.update(min(0.5, el / 1000), time);
    drill(time); townlife.update(dt, time);
    life.update(dt, time);
    fx.update(dt, H / (2 * tan(FOV * PI / 360)));
    if (strip.visible) stripMat.opacity = 0.72 + 0.26 * sin(time * 3.2);
    if (reachRings.count) reachRings.material.opacity = 0.6 + 0.3 * sin(time * 2.6);
    haze.mesh.scale.y = 1 + 0.07 * sin(time * 0.45);
    if (selRing.visible) selRing.scale.setScalar(selRing.userData.base * (1 + 0.03 * sin(time * 3)));
    if (pulseRing.visible) { const u = (pulseRing.userData.t += dt * 1.6); pulseRing.scale.setScalar(pulseRing.userData.r * (0.7 + 0.5 * u)); pulseRing.material.opacity = max(0, 0.9 * (1 - u)); if (u >= 1) pulseRing.visible = false; }
    if (Q.clouds) {
      for (let i = 0; i < 5; i++) { const x = ((i * 190 + time * (3.5 + i * 0.6)) % 900) - 450, z = -120 + i * 55 + 20 * sin(i * 2.1 + time * 0.02), s = i < 3 ? 58 + i * 16 : 0; M4.makeScale(s, 0.01, s * 0.62); M4.setPosition(x, 9, z); clouds.setMatrixAt(i, M4); }
      clouds.instanceMatrix.needsUpdate = true;
    }
    if (Q.shadow && qName === 'high' && frameNo % 6 === 0) renderer.shadowMap.needsUpdate = true;
    if (labelSetDirty || (frameNo % 20 === 0 && cam.d < 110)) refreshLabels();
    if (labelsDirty && !vis.menu) { labelsDirty = false; labels.layout(project, W, H); }
    renderer.info.reset();
    renderer.render(scene, camera);
    calls = renderer.info.render.calls; tris = renderer.info.render.triangles;
  }
  // Adaptive quality: if the game itself runs slowly on this device, step the quality down (never up again).
  const adapt = { on: !/[?&]noadapt/.test(location.search) && (!navigator.webdriver || /[?&]adapt=1/.test(location.search)), warm: 0, t: 0, n: 0, steps: 0, scaled: false };
  function adaptTick(el) {
    if (!adapt.on || app.settings.autoQuality === false || vis.menu) return;
    if (el > 400) { adapt.warm = 0; adapt.t = 0; adapt.n = 0; return; }           // a hitch or a return from the background: start over
    if (adapt.warm < 2000) { adapt.warm += el; return; }                           // ignore the first two seconds
    adapt.t += el; adapt.n++;
    if (adapt.t < 3000) return;
    const avg = adapt.n * 1000 / adapt.t; adapt.t = 0; adapt.n = 0;
    if (qName !== 'low' && avg < 22 && adapt.steps < 2) {
      adapt.steps++; adapt.warm = 0;
      try { app.setSetting('quality', qName === 'high' ? 'mid' : 'low'); app.emit('toast', { text: 'کیفیت تصویر برای روانی بازی کم شد.', tone: 'info' }); } catch (e) { /* settings are the app's */ }
    } else if (qName === 'low' && avg < 20 && !adapt.scaled) { adapt.scaled = true; adapt.warm = 0; renderScale = 0.75; resize(); }
  }
  function start() { paused = false; adapt.warm = 0; adapt.t = 0; adapt.n = 0; cancelAnimationFrame(raf); last = performance.now() - 20; if (!document.hidden) raf = requestAnimationFrame(frame); }
  function stop() { paused = true; cancelAnimationFrame(raf); raf = 0; }
  function onVis() { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; playback.finish(); } else if (!paused) start(); }
  document.addEventListener('visibilitychange', onVis);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(raf); });
  canvas.addEventListener('webglcontextrestored', () => { shadowDirty = true; start(); });

  applyQuality();
  golden(!app.game);
  syncAll(true);
  labels.setVisible(!!app.game);
  if (app.game) focusCity('tehran', true);
  cam.fx = cam.gx; cam.fz = cam.gz; cam.d = cam.gd; cam.moved = true;
  start();

  return {
    setInsets(i) {
      if (!i) return;
      const before = insets.right - insets.left + (insets.bottom - insets.top) * 2;
      insets.top = +i.top || 0; insets.right = +i.right || 0; insets.bottom = +i.bottom || 0; insets.left = +i.left || 0; cam.moved = true;
      if (abs(before - (insets.right - insets.left + (insets.bottom - insets.top) * 2)) > 20) refit();
    },
    focusCity(id) { focusCity(id, false); },
    stats() { return { fps: Math.round(fps), drawCalls: calls, tris }; },
    destroy() {
      stop(); offs.forEach(f => f && f());
      document.removeEventListener('visibilitychange', onVis); window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onUp); canvas.removeEventListener('wheel', onWheel);
      labels.destroy(); armies.dispose(); life.dispose(); townlife.dispose(); fx.dispose();
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      mat.dispose(); matRoad.dispose(); renderer.dispose();
    },
    // for tests and tuning (not part of the contract)
    _debug: { cam, vis, flyTo, playback, battle, renderer, scene, camera, adapt, scale: () => renderScale, zoom(d) { cam.gd = d; limits(); cam.d = cam.gd; cam.fx = cam.gx; cam.fz = cam.gz; cam.moved = true; } },
  };
}
void cityById;
