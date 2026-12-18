// Plays a TurnReport: the month as a short piece of theatre on the map. Never throws, never hangs:
// unknown steps are skipped, the whole thing is squeezed into about 8 seconds, and done() always runs.
import { app } from '../../app.js';
import { PAL } from '../palette.js';
import { rgb } from './builder.js';
import { roadBetweenIds, roadPoint, armySlot, toWorld, ROAD, wallR } from './layout.js';
import { buildTown, siteCentre } from './towns.js';

const DUR = { advance: 0.95, move: 1.15, retreat: 0.85, battle: 1.35, siege: 0.8, capture: 1.5, built: 0.85, road: 0.85, recruited: 0.65, desert: 0.55 };
const GROW = { built: 1, road: 1, recruited: 1, desert: 1 };
const SIDECOL = { gov: rgb(PAL.govLight), rebel: rgb(PAL.rebelLight), khan: rgb(PAL.khanLight) };
const ease = u => u * u * (3 - 2 * u), back = u => { const s = 1.7, v = u - 1; return v * v * ((s + 1) * v + s) + 1; };

export function createPlayback(C) {
  let groups = [], gi = -1, t = 0, scale = 1, active = false, silent = false;
  const _a = { x: 0, z: 0, dir: 0 }, _b = { x: 0, z: 0 };
  const st = () => (app.game && app.game.state) || {};

  function armyOf(id, at) {                       // the drawn army; made on the spot if the view has not seen it yet
    let a = C.vis.armies[id];
    if (!a) {
      const s = st().armies && st().armies[id]; if (!s) return null;
      a = C.vis.armies[id] = C.copyArmy(s); if (at) a.at = at;
      C.syncArmies();
    }
    return a;
  }
  function refreshCounts(id) {                    // take the true numbers after a fight, a desertion or recruiting
    const s = st().armies && st().armies[id], a = C.vis.armies[id];
    if (!a) return;
    if (!s) { C.fx.burst('puff', a.x, 0.3, a.z, 6); delete C.vis.armies[id]; }
    else { a.inf = s.inf | 0; a.cav = s.cav | 0; a.art = s.art | 0; a.side = s.side; }
  }
  function focusOf(s) {
    const cid = s.at || s.city || s.to || s.from, t = cid && C.TOWN[cid];
    if (t) return t;
    if (s.road && ROAD[s.road]) { const r = ROAD[s.road], m = (r.i0 + r.i1) >> 1; return { x: r.pts[m * 2], z: r.pts[m * 2 + 1] }; }
    const a = s.army && C.vis.armies[s.army]; return a ? { x: a.x, z: a.z } : null;
  }

  // one handler per kind of step: begin(s), tick(s, u 0..1, time, dt), end(s)
  const H = {
    move: {
      begin(s) {
        const a = armyOf(s.army, s.from); if (!a) return (s.skip = true);
        const A = C.TOWN[s.from], Bt = C.TOWN[s.to]; if (!A || !Bt) return (s.skip = true);
        s.r = roadBetweenIds(s.from, s.to);
        s.x0 = a.x; s.z0 = a.z; s.u0 = a.onRoad && a.roadTo === s.to && s.r ? a.frac : 0; a.onRoad = false;
        let k = 1; for (const id in C.vis.armies) { const o = C.vis.armies[id]; if (o !== a && o.at === s.to && !o.garrison) k++; }
        const fin = st().armies && st().armies[s.army];
        armySlot(Bt, fin && fin.garrison && fin.at === s.to ? 0 : k, _b); s.x1 = _b.x; s.z1 = _b.z;
        a.moving = true; C.armies.setFlat(s.army, false);
      },
      tick(s, u, time) {
        if (s.skip) return; const a = C.vis.armies[s.army]; if (!a) return;
        const e = ease(u); let x, z, dir;
        if (s.r) {
          const p = s.u0 ? 0 : 0.14, q = 0.86;
          if (s.u0 && e <= q) { roadPoint(s.r, s.from, s.u0 + (1 - s.u0) * (e / q), _a); x = _a.x; z = _a.z; dir = _a.dir; }
          else if (e < p) { roadPoint(s.r, s.from, 0, _a); const f = e / p; x = s.x0 + (_a.x - s.x0) * f; z = s.z0 + (_a.z - s.z0) * f; dir = Math.atan2(_a.x - s.x0, _a.z - s.z0); }
          else if (e > q) { roadPoint(s.r, s.from, 1, _a); const f = (e - q) / (1 - q); x = _a.x + (s.x1 - _a.x) * f; z = _a.z + (s.z1 - _a.z) * f; dir = Math.atan2(s.x1 - _a.x, s.z1 - _a.z); }
          else { roadPoint(s.r, s.from, (e - p) / (q - p), _a); x = _a.x; z = _a.z; dir = _a.dir; }
        } else { x = s.x0 + (s.x1 - s.x0) * e; z = s.z0 + (s.z1 - s.z0) * e; dir = Math.atan2(s.x1 - s.x0, s.z1 - s.z0); }
        a.x = x; a.z = z; a.ry = dir;
        C.armies.place(s.army, x, z, dir, time + 0.01);
        if (Math.random() < 0.25) C.fx.burst('dust', x, C.heightAt(x, z) + 0.1, z, 1, 0.45, null, 0.5);
        if (s.lead && !C.onScreen(x, z, 40)) C.flyTo(x, z);
        C.markLabels();
      },
      end(s) {
        if (s.skip) return; const a = C.vis.armies[s.army]; if (!a) return;
        a.at = s.to; a.moving = false; a.x = s.x1; a.z = s.z1; C.armies.setFlat(s.army, true); C.armies.place(s.army, a.x, a.z, a.ry); C.markShadow();
      },
    },
    battle: {
      begin(s) {
        const t = C.TOWN[s.at]; if (!t) return (s.skip = true);
        const a = C.vis.armies[s.attacker], d = C.vis.armies[s.defender];
        s.x = a && d ? (a.x + d.x) / 2 : a ? (a.x + t.x) / 2 : t.x; s.z = a && d ? (a.z + d.z) / 2 : a ? a.z - 1.6 : t.z + wallR(t, Math.PI / 2) + 1.5;
        s.acc = 0;
      },
      tick(s, u, time, dt) {
        if (s.skip) return;
        s.acc += dt * 26; while (s.acc > 1) { s.acc -= 1; C.fx.burst(Math.random() < 0.3 ? 'flash' : 'dust', s.x, 0.25, s.z, 1, 1.6, null, 1.1); }
        for (const id of [s.attacker, s.defender]) { const a = C.vis.armies[id]; if (a) C.armies.place(id, a.x + Math.sin(time * 31 + a.x) * 0.05, a.z, a.ry, time + 0.01); }
      },
      end(s) {
        if (s.skip) return;
        for (const id of [s.attacker, s.defender]) { const a = C.vis.armies[id]; if (a) C.armies.place(id, a.x, a.z, a.ry); }
        refreshCounts(s.attacker); refreshCounts(s.defender); C.syncArmies(true);
      },
    },
    siege: {
      begin(s) { const t = C.TOWN[s.city]; if (!t) return (s.skip = true); C.pulse(t.x, t.z, t.R * 1.19 + 2.6, PAL.rebelLight); s.acc = 0; },
      tick(s, u, time, dt) {
        if (s.skip) return; const t = C.TOWN[s.city];
        s.acc += dt * 10; while (s.acc > 1) { s.acc -= 1; const k = (Math.random() - 0.5) * 0.7, a = Math.PI / 2 + k, r = wallR(t, a) + 1.3; toWorld(t, Math.cos(a) * r, Math.sin(a) * r, _b); C.fx.burst('smoke', _b.x, 0.3, _b.z, 1, 0.8); }
      },
      end() {},
    },
    capture: {
      begin(s) {
        const t = C.TOWN[s.city], c = C.vis.cities[s.city]; if (!t || !c) return (s.skip = true);
        let by = s.by; if (by !== 'gov' && by !== 'rebel' && by !== 'khan') { const a = C.vis.armies[by] || (st().armies && st().armies[by]); by = a ? a.side : (st().cities && st().cities[s.city] && st().cities[s.city].owner) || 'gov'; }
        s.was = c.owner; s.now = by; s.opens = by === 'gov' && c.owner !== 'gov';
        c.owner = by; c.siege = null;
        const real = st().cities && st().cities[s.city]; if (real && real.b) Object.assign(c.b, real.b);
        if (s.opens) C.lift(s.city, true);                         // the veil stays for a moment over the town that appears under it
        C.rebuildTown(s.city); C.syncHaze();
        C.fx.clearEmitters('siege:' + s.city);
        C.pulse(t.x, t.z, t.R * 1.19 + 2.2, by === 'gov' ? PAL.goldLight : by === 'khan' ? PAL.khanLight : PAL.rebelLight);
        C.fx.burst('spark', t.x, 1.2, t.z, 20, t.R * 0.9, SIDECOL[by], 0.55); C.fx.burst('spark', t.x, 1.6, t.z, 9, t.R * 0.5, null, 0.55);
        C.markLabels();
      },
      tick(s, u) { if (s.skip || !s.opens) return; C.liftSet(ease(u)); if (Math.random() < 0.3) { const t = C.TOWN[s.city]; C.fx.burst('mist', t.x, 1.2, t.z, 1, t.R * 0.45); } },
      end(s) { if (s.skip) return; if (s.opens) C.lift(s.city, false); C.syncArmies(); },
    },
    built: {
      begin(s) {
        const t = C.TOWN[s.city], c = C.vis.cities[s.city]; if (!t || !c || !(s.b in c.b)) return (s.skip = true);
        c.b[s.b] = s.level | 0; if (c.build && c.build.b === s.b) c.build = null;
        if (c.owner !== 'gov') { C.rebuildTown(s.city); return (s.skip = true); }
        C.rebuildTown(s.city, { skip: s.b });
        const r = buildTown(t, c, { only: s.b });
        C.popMesh.geometry.dispose(); C.popMesh.geometry = r.geo; C.popMesh.visible = true;
        const sc = siteCentre(t, s.b); toWorld(t, sc[0], sc[1], _b); s.x = _b.x; s.z = _b.z;
        // scale about the building's own centre: the geometry is in town coordinates
        s.lx = s.x - t.x; s.lz = s.z - t.z; s.t = t;
        C.fx.burst('dust', s.x, 0.2, s.z, 10, 1.6); C.fx.burst('spark', s.x, 0.6, s.z, 8, 1.3);
      },
      tick(s, u) {
        if (s.skip) return; const k = Math.max(0.02, back(Math.min(1, u * 1.25))), m = C.popMesh;
        m.scale.set(1, k, 1); m.position.set(s.t.x, 0, s.t.z); m.updateMatrix();
      },
      end(s) { if (s.skip) return; C.popMesh.visible = false; C.rebuildTown(s.city); C.markLabels(); },
    },
    road: {
      begin(s) { const r = ROAD[s.road]; if (!r || !C.vis.roads[s.road]) return (s.skip = true); C.vis.roads[s.road].improved = true; C.vis.roads[s.road].work = false; C.rebuildRoads(); s.r = r; s.last = -1; },
      tick(s, u) { if (s.skip) return; const k = Math.floor(u * 14); if (k !== s.last) { s.last = k; roadPoint(s.r, s.r.a, Math.min(1, k / 13), _a); C.fx.burst('spark', _a.x, C.heightAt(_a.x, _a.z) + 0.3, _a.z, 3, 0.8); } },
      end() {},
    },
    recruited: {
      begin(s) {
        const a = armyOf(s.army, s.city); if (!a) return (s.skip = true);
        refreshCounts(s.army); C.syncArmies();
        C.fx.burst('puff', a.x, 0.3, a.z, 6, 1.2);
      },
      tick(s, u) { if (s.skip) return; const a = C.vis.armies[s.army]; if (a) C.armies.place(s.army, a.x, a.z, a.ry, 0, 0.4 + 0.6 * back(u)); },
      end(s) { if (s.skip) return; const a = C.vis.armies[s.army]; if (a) C.armies.place(s.army, a.x, a.z, a.ry); C.markLabels(); },
    },
    desert: {
      begin(s) { const a = C.vis.armies[s.army]; if (!a) return (s.skip = true); C.fx.burst('dust', a.x, 0.2, a.z, 8, 1.4); refreshCounts(s.army); C.syncArmies(true); C.markLabels(); },
      tick() {}, end() {},
    },
  };
  H.retreat = H.move;
  // a month's march that does not reach the next town: the column moves on along the road and halts there
  H.advance = {
    begin(s) {
      const a = armyOf(s.army, s.from); s.r = roadBetweenIds(s.from, s.to); if (!a || !s.r) return (s.skip = true);
      s.x0 = a.x; s.z0 = a.z; s.f0 = a.onRoad && a.roadTo === s.to ? a.frac : 0;
      a.moving = true; a.onRoad = false; C.armies.setFlat(s.army, false);
    },
    tick(s, u, time) {
      if (s.skip) return; const a = C.vis.armies[s.army]; if (!a) return;
      const e = ease(u), p = s.f0 ? 0 : 0.22; let x, z, dir;
      if (e < p) { roadPoint(s.r, s.from, 0, _a); const f = e / p; x = s.x0 + (_a.x - s.x0) * f; z = s.z0 + (_a.z - s.z0) * f; dir = Math.atan2(_a.x - s.x0, _a.z - s.z0); }
      else { roadPoint(s.r, s.from, s.f0 + (s.f1 - s.f0) * ((e - p) / (1 - p)), _a); x = _a.x; z = _a.z; dir = _a.dir; }
      a.x = x; a.z = z; a.ry = dir; C.armies.place(s.army, x, z, dir, time + 0.01);
      if (Math.random() < 0.2) C.fx.burst('dust', x, C.heightAt(x, z) + 0.1, z, 1, 0.45, null, 0.5);
      if (s.lead && !C.onScreen(x, z, 40)) C.flyTo(x, z);
      C.markLabels();
    },
    end(s) {
      if (s.skip) return; const a = C.vis.armies[s.army]; if (!a) return;
      roadPoint(s.r, s.from, s.f1, _a); a.x = _a.x; a.z = _a.z; a.ry = _a.dir; a.moving = false; a.onRoad = true; a.frac = s.f1; a.roadTo = s.to;
      C.armies.place(s.army, a.x, a.z, a.ry, 0.001); C.markShadow();
    },
  };

  function begin(g) {
    const f = focusOf(g.steps[0]);
    if (f && !C.onScreen(f.x, f.z, 60)) C.flyTo(f.x, f.z);
    g.steps[0].lead = true;
    for (const s of g.steps) { try { H[s.k].begin(s); } catch (e) { s.skip = true; console.warn('[map] step skipped', s.k, e); } }
  }
  function finishGroup(g) { for (const s of g.steps) { try { if (!s.skip) H[s.k].end(s); } catch (e) { console.warn('[map] step end', s.k, e); } } }
  function finish() {
    if (!active) return;
    try { if (gi >= 0 && gi < groups.length) finishGroup(groups[gi]); } catch (e) { /* ignore */ }
    active = false; groups = []; gi = -1;
    try { C.popMesh.visible = false; C.lift(null, false); } catch (e) { /* ignore */ }
    for (const id in C.vis.armies) C.vis.armies[id].moving = false;
    const quiet = silent; silent = false;
    try { if (quiet) C.resync(); else C.done(); } catch (e) { console.error('[map] playback end', e); if (!quiet) { try { app.turnPlayed(); } catch (e2) { /* ignore */ } } }
  }
  return {
    playing: () => active,
    // opts.silent: a local flourish (no month is waiting for it): ends with a re-sync only
    play(report, opts) {
      try {
        if (active) finish();
        silent = !!(opts && opts.silent);
        const steps = ((report && report.steps) || []).filter(s => s && H[s.k]).map(s => Object.assign({}, s));
        groups = [];
        for (const s of steps) {
          const g = groups[groups.length - 1];
          const cls = s.k === 'move' || s.k === 'advance' ? 'move' : GROW[s.k] ? 'grow' : s.k;
          const joins = g && g.cls === cls && (cls === 'grow' || (cls === 'move' && !g.steps.some(o => o.army === s.army))) && g.steps.length < 6;
          if (joins) { g.steps.push(s); g.dur = Math.max(g.dur, DUR[s.k]) + (cls === 'grow' ? 0.12 : 0); }
          else groups.push({ cls, steps: [s], dur: DUR[s.k] });
        }
        const total = groups.reduce((a, g) => a + g.dur, 0) + 0.25;
        scale = Math.min(1, 7.4 / total);
        active = true; gi = -1; t = 0;
        if (!groups.length) return finish();
      } catch (e) { console.error('[map] playback', e); active = true; finish(); }
    },
    update(dt, time) {
      if (!active) return;
      try {
        const speed = (app.settings && app.settings.speed === 2 ? 2 : 1) / scale;
        if (gi < 0) { gi = 0; t = 0; begin(groups[0]); }
        let g = groups[gi];
        t += dt * speed;
        const u = Math.min(1, t / g.dur);
        for (let i = 0; i < g.steps.length; i++) {
          const s = g.steps[i]; if (s.skip) continue;
          const lag = g.cls === 'grow' ? Math.min(0.5, i * 0.12 / g.dur) : 0, su = Math.min(1, Math.max(0, (u - lag) / (1 - lag)));
          try { H[s.k].tick(s, su, time, dt * speed); } catch (e) { s.skip = true; }
        }
        if (t >= g.dur) {
          finishGroup(g); gi++; t = 0;
          if (gi >= groups.length) { gi = -1; groups = []; return finish(); }
          begin(groups[gi]);
        }
      } catch (e) { console.error('[map] playback', e); finish(); }
    },
    finish,
  };
}
