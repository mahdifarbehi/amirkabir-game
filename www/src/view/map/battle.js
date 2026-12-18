// The playable battle, shown on the map (DESIGN.md section 8). While a battle is open the two forces are
// staged by the town as blocks of the same tiny figures, and every round the player orders is acted out
// in about 1.2 s: push = the foot advances, flank = the horse sweeps round in an arc, guns = flashes and
// smoke, hold = the block closes up behind stakes; then both blocks thin out by their losses.
// Calm: dust, smoke and flashes only. Never throws.
import { app } from '../../app.js';
import { PAL } from '../palette.js';
import { rgb } from './builder.js';
import { toWorld, wallR } from './layout.js';

const OURS = '_bo', THEIRS = '_bt';
const SIDECOL = { gov: rgb(PAL.govLight), rebel: rgb(PAL.rebelLight), khan: rgb(PAL.khanLight) };
const { PI, sin, min, max, atan2, hypot } = Math;
const clamp01 = x => min(1, max(0, x));
const ease = u => u * u * (3 - 2 * u);

export function createBattle(C) {
  let S = null;                                   // the open stage, or null
  const _w = { x: 0, z: 0 }, P = {};

  function side(id, colourSide, f, home, fwd, lat, onWall) {
    const fd = [-fwd[0], -fwd[1]];
    const inf = max(0, f.inf | 0), cav = max(0, f.cav | 0), art = max(0, f.art | 0), men = max(1, f.men != null ? f.men | 0 : inf + cav);
    return { id, side: colourSide, inf, cav, art, men0: men, men, alive: 1, aliveFrom: 1, aliveTo: 1, menTo: men, home, fwd, lat, fd, onWall: !!onWall, wallY: 0, order: null, flee: 0, march: false, gone: false, acc: 0, px: 0, pz: 0, py: 0, gunX: 0, gunZ: 0 };
  }
  function open(b) {
    try {
      const t = C.TOWN[b && b.at]; if (!t) return;
      if (S) drop();
      const kind = b.kind || 'field', hW = t.walls ? 0.5 + 0.17 * t.walls : 0.28;
      const theirSide = (b.theirs && b.theirs.side) || 'rebel';
      // open ground clear of gates, fields and the siege gun line, on the side that looks towards the enemy's home
      const home = C.TOWN[theirSide === 'khan' ? 'quchan' : 'mashhad'] || t, far = home === t ? C.TOWN.tehran : home;
      const dx = far.x - t.x, dz = far.z - t.z, cr = Math.cos(t.rot), sr = Math.sin(t.rot);
      let want = atan2(dx * sr + dz * cr, dx * cr - dz * sr); if (home === t) want += PI;
      const off = (a, q) => Math.abs(atan2(sin(a - q), Math.cos(a - q))), wallKind = kind === 'assault';
      let best = 0, bs = 1e9;
      for (let i = 0; i < 24; i += wallKind ? 3 : 1) {               // a line on the wall needs a straight stretch: axes and corners only
        const a = (i / 24) * PI * 2; let sc = off(a, want);
        for (const g of t.gates) if (off(a, g.a) < 0.42) sc += 3;
        for (const f of t.fields) if (off(a, f) < 0.85) sc += 3;
        if (off(a, PI / 2) < 0.5) sc += 2;
        if (sc < bs) { bs = sc; best = a; }
      }
      const wr = wallR(t, best), ox = Math.cos(best), oz = sin(best); let tx = -oz, tz = ox;
      const P2 = (r, k) => [ox * r + tx * k, oz * r + tz * k];
      let o, e;
      if (kind === 'assault') { o = side(OURS, 'gov', b.ours || {}, P2(wr + 4.7, 0), [-ox, -oz], [tx, tz]); e = side(THEIRS, theirSide, b.theirs || {}, P2(wr, 0), [ox, oz], [tx, tz], true); e.wallY = hW; }
      else if (kind === 'sortie') { o = side(OURS, 'gov', b.ours || {}, P2(wr + 9.6, 0), [-ox, -oz], [tx, tz]); e = side(THEIRS, theirSide, b.theirs || {}, P2(wr + 4.6, 0), [ox, oz], [tx, tz]); }
      else if (kind === 'defence') { o = side(OURS, 'gov', b.ours || {}, P2(wr + 2.4, 0), [ox, oz], [tx, tz]); e = side(THEIRS, theirSide, b.theirs || {}, P2(wr + 7.6, 0), [-ox, -oz], [tx, tz]); }
      else {
        const c0 = P2(wr + 9.2, 0);
        toWorld(t, c0[0] - tx, c0[1] - tz, _w); const xa = _w.x; toWorld(t, c0[0] + tx, c0[1] + tz, _w); if (xa > _w.x) { tx = -tx; tz = -tz; }     // ours on the Tehran side
        o = side(OURS, 'gov', b.ours || {}, [c0[0] - tx * 3.3, c0[1] - tz * 3.3], [tx, tz], [ox, oz]); e = side(THEIRS, theirSide, b.theirs || {}, [c0[0] + tx * 3.3, c0[1] + tz * 3.3], [-tx, -tz], [ox, oz]);
      }
      S = { at: b.at, t, kind, o, e, out: [ox, oz], gap: hypot(o.home[0] - e.home[0], o.home[1] - e.home[1]), anim: null, end: null };
      C.stakes[0].visible = C.stakes[1].visible = false;
      inject(); C.syncArmies(); placeAll(0); frame();
      C.markLabels();
    } catch (err) { console.warn('[map] battle open', err); S = null; }
  }
  function frame() {                                  // camera on the two forces, in the part of the screen the sheet leaves free
    if (!S) return;
    const field = S.kind === 'field';
    const k = field ? 0.5 : 1.2;                       // lean towards the town so the wall stays in the picture
    toWorld(S.t, (S.o.home[0] + S.e.home[0]) / 2 - S.out[0] * k, (S.o.home[1] + S.e.home[1]) / 2 - S.out[1] * k, _w);
    C.flyTo(_w.x, _w.z, C.fit(field ? 16 : 13, field ? 9 : 12));
  }
  // Put the two staged forces into the drawn model and hide the real armies standing at that town.
  // Called again after every re-read of the state, which would otherwise wipe them.
  function inject() {
    if (!S) return;
    for (const id in C.vis.armies) { const a = C.vis.armies[id]; if (a.at === S.at && !a.stage) a.hidden = true; }
    for (const s of [S.o, S.e]) {
      toWorld(S.t, s.home[0], s.home[1], _w);
      C.vis.armies[s.id] = { id: s.id, side: s.side, at: S.at, inf: s.inf, cav: s.cav, art: s.art, garrison: false, dest: null, path: [], supplied: true,
        x: _w.x, z: _w.z, ry: 0, moving: true, stage: true, men: s.men, hidden: s.gone };
    }
  }
  function drop() {
    if (!S) return;
    delete C.vis.armies[OURS]; delete C.vis.armies[THEIRS];
    C.stakes[0].visible = C.stakes[1].visible = false;
    S = null;
  }
  function close() { if (!S) return; try { drop(); C.resync(); } catch (err) { S = null; } }

  // Where one side's three arms are at this moment. adv: how far the foot has gone forward; sweep 0..1:
  // the horse's ride round the flank and back.
  function place(s, i, adv, sweep, time, moving) {
    const t = S.t, f = s.fwd, l = s.lat, heading = atan2(f[0], f[1]) + t.rot;
    const back = s.flee, sp = (s.order === 'hold' && !back ? 0.8 : 1) * (1 + (s.march ? 0 : back * 1.6));
    const d = s.fd, away = atan2(d[0], d[1]) + t.rot;
    toWorld(t, s.home[0] + f[0] * adv + d[0] * back * 9, s.home[1] + f[1] * adv + d[1] * back * 9, _w);
    P.ix = _w.x; P.iz = _w.z; P.iry = back ? away : heading; P.iy = s.onWall ? s.wallY : null; P.line = s.onWall ? 16 : 0;
    const sw = sin(PI * sweep), inside = s.onWall ? 1.7 : 0, run = s.onWall ? 0 : (S.gap + 0.6) * sw;
    toWorld(t, s.home[0] + l[0] * (2.7 + 1.5 * sw) + f[0] * (-0.3 + run - inside) + d[0] * back * 10, s.home[1] + l[1] * (2.7 + 1.5 * sw) + f[1] * (-0.3 + run - inside) + d[1] * back * 10, _w);
    P.cx = _w.x; P.cz = _w.z; P.cry = back ? away : (sweep > 0.5 && sweep < 1) ? heading + PI : heading;
    toWorld(t, s.home[0] - l[0] * 2.5 + f[0] * (0.5 - inside) + d[0] * back * 7, s.home[1] - l[1] * 2.5 + f[1] * (0.5 - inside) + d[1] * back * 7, _w);
    P.gx = _w.x; P.gz = _w.z; P.gry = heading; s.gunX = _w.x; s.gunZ = _w.z;
    const bb = s.onWall ? 0.9 : 1.5;
    toWorld(t, s.home[0] - f[0] * bb - l[0] + d[0] * back * 8, s.home[1] - f[1] * bb - l[1] + d[1] * back * 8, _w); P.bx = _w.x; P.bz = _w.z;
    P.alive = s.alive; P.spread = sp; P.t = moving || back ? time + 0.01 : 0; P.scale = s.march ? 1 : max(0, 1 - back * 1.05);
    s.px = P.ix; s.pz = P.iz; s.py = s.onWall ? s.wallY : 0.1;
    C.armies.placeParts(s.id, P);
    const st = C.stakes[i];
    if (st.visible) { toWorld(t, s.home[0] + f[0] * 0.75, s.home[1] + f[1] * 0.75, _w); st.position.set(_w.x, 0.06, _w.z); st.rotation.y = heading; st.updateMatrix(); }
  }
  function advOf(s, foe, b) {                          // forward travel of the foot at the height of the round
    if (s.onWall) return 0;
    const meet = foe.onWall ? S.gap - 0.75 : (foe.order === 'push' ? S.gap * 0.5 - 0.45 : S.gap - 1.5);
    return s.order === 'push' ? meet * b : s.order === 'flank' ? S.gap * 0.12 * b : 0;
  }
  function placeAll(time) {
    const a = S.anim, b = a ? sin(PI * clamp01(a.u / 0.85)) : 0, mv = !!a;
    place(S.o, 0, advOf(S.o, S.e, b), a && S.o.order === 'flank' ? clamp01(a.u / 0.9) : 0, time, mv);
    place(S.e, 1, advOf(S.e, S.o, b), a && S.e.order === 'flank' ? clamp01(a.u / 0.9) : 0, time, mv);
  }
  function menAfter(s, loss) { const l = +loss || 0; return max(0, Math.round(l > 0 && l < 1 ? s.men * (1 - l) : s.men - l)); }

  function round(ev) {
    try {
      if (!S || !ev) return;
      if (S.anim) finishRound();
      const known = { push: 1, flank: 1, guns: 1, hold: 1, withdraw: 1 };
      S.o.order = known[ev.ours] ? ev.ours : 'push'; S.e.order = known[ev.theirs] ? ev.theirs : 'push';
      if (S.e.onWall && S.e.order !== 'guns') S.e.order = 'hold';
      C.stakes[0].visible = S.o.order === 'hold'; C.stakes[1].visible = S.e.order === 'hold' && !S.e.onWall;
      const pair = [[S.o, ev.lossOurs], [S.e, ev.lossTheirs]];
      for (const [s, loss] of pair) { s.aliveFrom = s.alive; s.menTo = menAfter(s, loss); s.aliveTo = clamp01(s.menTo / s.men0); s.acc = 0; }
      S.anim = { u: 0, dur: 1.2, ev };
    } catch (err) { console.warn('[map] battle round', err); }
  }
  function finishRound() {
    const a = S.anim; if (!a) return; S.anim = null;
    for (const s of [S.o, S.e]) { s.alive = s.aliveTo; s.men = s.menTo; const v = C.vis.armies[s.id]; if (v) v.men = s.men; }
    C.markLabels();
    const ev = a.ev, res = ev.result || {};
    if (!ev.done) return;
    // the end: the loser breaks and streams away; a taken town changes its banners and loses its veil
    const loser = S.o.order === 'withdraw' ? S.o : res.winner === 'gov' ? S.e : (res.winner === 'rebel' || res.winner === 'khan') ? S.o : null;
    if (loser) {
      loser.march = loser === S.o && S.o.order === 'withdraw'; S.end = { u: 0, dur: 1.4, loser };
      const to = res.retreatTo && C.TOWN[res.retreatTo], t = S.t;            // flight goes towards the town the sim sends them to
      if (to && to !== t && !(loser.onWall && res.captured)) {
        toWorld(t, loser.home[0], loser.home[1], _w);
        const dx = to.x - _w.x, dz = to.z - _w.z, cr = Math.cos(t.rot), sr = Math.sin(t.rot), lx = dx * cr - dz * sr, lz = dx * sr + dz * cr, n = hypot(lx, lz) || 1;
        loser.fd = [lx / n, lz / n];
      }
    }
    const win = loser === S.e ? S.o : loser === S.o && !loser.march ? S.e : null;
    if (win) C.fx.burst('spark', win.px, 0.8, win.pz, 14, 1.6, SIDECOL[win.side]);
    C.stakes[0].visible = C.stakes[1].visible = false;
    // a town that changed hands is always shown changing hands, whether or not the result names it
    const real = app.game && app.game.state && app.game.state.cities && app.game.state.cities[S.at], seen = C.vis.cities[S.at];
    if (res.captured && C.TOWN[res.captured]) C.capture(res.captured, res.winner === 'gov' ? 'gov' : res.winner);
    else if (real && seen && real.owner && real.owner !== seen.owner) C.capture(S.at, real.owner);
  }
  function fire(s, foe, dt) {                           // one side's noise and dust for this instant of the round
    const u = S.anim.u;
    if (s.order === 'guns' && s.art > 0 && u > 0.08 && u < 0.62) {
      s.acc += dt * 14;
      while (s.acc > 1) {
        s.acc -= 1;
        C.fx.burst('flash', s.gunX, 0.3, s.gunZ, 1, 1.2, null, 0.5); C.fx.burst('puff', s.gunX, 0.35, s.gunZ, 1, 1.0, null, 0.7);
        C.fx.burst(Math.random() < 0.4 ? 'flash' : 'dust', foe.px, foe.py + 0.2, foe.pz, 1, 1.8, null, 0.7);
      }
    } else if ((s.order === 'push' || s.order === 'flank') && u > 0.32 && u < 0.68) {
      s.acc += dt * 12;
      while (s.acc > 1) { s.acc -= 1; C.fx.burst(Math.random() < 0.22 ? 'flash' : 'dust', s.px + (foe.px - s.px) * 0.8, foe.py + 0.15, s.pz + (foe.pz - s.pz) * 0.8, 1, 1.6, null, 0.8); }
    }
  }
  function update(dt, time) {
    if (!S) return;
    try {
      const speed = app.settings && app.settings.speed === 2 ? 2 : 1;
      if (S.anim) {
        const a = S.anim; a.u = min(1, a.u + (dt * speed) / a.dur);
        const k = ease(clamp01((a.u - 0.5) / 0.4));
        S.o.alive = S.o.aliveFrom + (S.o.aliveTo - S.o.aliveFrom) * k; S.e.alive = S.e.aliveFrom + (S.e.aliveTo - S.e.aliveFrom) * k;
        placeAll(time); fire(S.o, S.e, dt * speed); fire(S.e, S.o, dt * speed);
        if (a.u >= 1) finishRound();
      } else if (S.end) {
        const e = S.end; e.u = min(1, e.u + (dt * speed) / e.dur); e.loser.flee = ease(e.u);
        if (Math.random() < 0.3) C.fx.burst('dust', e.loser.px, 0.15, e.loser.pz, 1, 1.2, null, 0.6);
        placeAll(time);
        if (e.u >= 1) { e.loser.gone = true; const v = C.vis.armies[e.loser.id]; if (v) v.hidden = true; S.end = null; C.syncArmies(true); C.markLabels(); }
      } else placeAll(0);
    } catch (err) { console.warn('[map] battle', err); }
  }
  return { open, close, round, update, inject, frame, active: () => !!S, at: () => (S ? S.at : null) };
}
