// Persian names and numbers as DOM over the canvas (the browser shapes Persian; WebGL does not).
// A town: ivory name on a lapis pill with a gold hairline, the owner's banner glyph, tiny status marks.
// An army: a small chip in its side's colour with its strength. A working building, when the camera is
// close: a hanging standard in the building's accent colour with a line glyph and level pips.
// The layer never takes pointer events: the map's own tap handler asks hitTest(), so drags still pan.
import { PAL } from '../palette.js';
import { faNum } from '../../sim/data.js';

const CSS = `
#map-labels{position:fixed;inset:0;pointer-events:none;overflow:hidden;font-family:"Vazirmatn","Noto Naskh Arabic",Tahoma,sans-serif;direction:rtl;contain:strict}
#map-labels.off{display:none}
#map-labels .ml{position:absolute;left:0;top:0;white-space:nowrap;display:flex;align-items:center;will-change:transform;transition:opacity .25s}
#map-labels .ml.off{display:none}
#map-labels .city{gap:4px;background:rgba(39,70,143,.93);color:#fbf6e9;border:1px solid rgba(230,178,60,.8);border-radius:999px;padding:1px 9px 1px 7px;font-size:12px;font-weight:600;line-height:19px;box-shadow:0 1px 4px rgba(43,33,24,.4)}
#map-labels .city.t3{font-size:14px;line-height:22px;padding:1px 11px 1px 8px;font-weight:700}
#map-labels .city.t1{font-size:11px;line-height:17px;font-weight:500}
#map-labels .city.sel{border-color:${PAL.goldLight};box-shadow:0 0 0 1.5px ${PAL.gold},0 2px 6px rgba(43,33,24,.5)}
#map-labels .city.reach{border-color:${PAL.goldLight};box-shadow:0 0 0 1.5px ${PAL.goldLight};animation:mlp 1.4s ease-in-out infinite}
#map-labels.far .city{font-size:11px;line-height:17px;padding:0 7px 0 5px}
#map-labels.far .city.t3{font-size:12.5px;line-height:19px}
#map-labels.far .army{font-size:10px;line-height:15px;padding:0 4px 0 3px}
#map-labels .dim{opacity:.4}
#map-labels .ml svg{flex:none;display:block}
#map-labels .mk{display:inline-flex;align-items:center;justify-content:center;width:15px;height:15px;border-radius:50%;background:rgba(251,246,233,.16)}
#map-labels .mk.bad{background:${PAL.rebel}}
#map-labels .tn{font-size:10px;font-weight:500;color:${PAL.goldLight};margin-inline-start:2px}
#map-labels .army{gap:3px;color:#fbf6e9;border:1px solid rgba(246,214,122,.85);border-radius:5px;padding:0 5px 0 4px;font-size:11px;font-weight:600;line-height:17px;box-shadow:0 1px 3px rgba(43,33,24,.45)}
#map-labels .army.gov{background:${PAL.gov}} #map-labels .army.rebel{background:${PAL.rebel}} #map-labels .army.khan{background:${PAL.khan}}
#map-labels .army.sel{box-shadow:0 0 0 2px ${PAL.goldLight}}
#map-labels .site{flex-direction:column;justify-content:flex-start;width:24px;height:31px;padding-top:3px;clip-path:polygon(0 0,100% 0,100% 76%,50% 100%,0 76%);box-shadow:inset 0 0 0 1px rgba(43,33,24,.35)}
#map-labels .site .pp{display:flex;gap:2px;margin-top:1px;height:4px}
#map-labels .site .pp i{width:3.5px;height:3.5px;border-radius:50%;background:currentColor}
#map-labels .site.wip{animation:mlp 1.2s ease-in-out infinite}
@keyframes mlp{50%{filter:brightness(1.25)}}
`;
const INK = PAL.ink, IVORY = '#fbf6e9';
const BAN = {
  gov: `<svg width="12" height="13" viewBox="0 0 12 13"><path d="M2 1v11.5" stroke="${PAL.goldLight}" stroke-width="1.3"/><path d="M2.8 1.4h8.4L8.4 4.2l2.8 2.8H2.8z" fill="${PAL.govLight}" stroke="${PAL.goldLight}" stroke-width=".7"/><circle cx="5.4" cy="4.2" r="1.1" fill="${PAL.goldLight}"/></svg>`,
  rebel: `<svg width="12" height="13" viewBox="0 0 12 13"><path d="M2 1v11.5" stroke="${IVORY}" stroke-width="1.3"/><path d="M2.8 1.4h7.8v5.6H2.8z" fill="${PAL.rebelLight}" stroke="${IVORY}" stroke-width=".7"/></svg>`,
  khan: `<svg width="12" height="13" viewBox="0 0 12 13"><path d="M2 1v11.5" stroke="${IVORY}" stroke-width="1.3"/><path d="M2.8 1.2l8.6 3-8.6 3z" fill="${PAL.khanLight}" stroke="${IVORY}" stroke-width=".7"/></svg>`,
};
const g = (d, c = PAL.goldLight) => `<svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="${c}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const MARK = {
  build: g('<path d="M2.5 10l4.2-4.2M5.2 3.2l3.6 3.6M6.6 1.8l3.6 3.6"/>'),
  siege: g('<circle cx="6" cy="6" r="4.2" stroke-dasharray="2.2 1.9"/><circle cx="6" cy="6" r=".9" fill="' + PAL.goldLight + '"/>'),
  hungry: g('<path d="M6 2.2v7.6M3.8 4.2L6 6.2l2.2-2M3.8 7L6 9l2.2-2"/><path d="M2 2l8 8"/>', IVORY),
};
const sg = (d, c) => `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="${c}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const SITE = {
  bazaar: { bg: PAL.saffron, fg: INK, svg: '<path d="M2 13V8.5a2 2 0 014 0V13M6 8.5a2 2 0 014 0V13M10 8.5a2 2 0 014 0V13M1.5 13h13"/><path d="M3 4.5h10"/>' },
  farm: { bg: PAL.fieldGreen, fg: INK, svg: '<path d="M8 14V4.5M8 8C6 8 5 7 5 5c2 0 3 1 3 3zM8 8c2 0 3-1 3-3-2 0-3 1-3 3zM8 12c-2 0-3-1-3-3 2 0 3 1 3 3zM8 12c2 0 3-1 3-3-2 0-3 1-3 3z"/>' },
  granary: { bg: PAL.mudWhite, fg: INK, svg: '<path d="M3 13V9a5 5 0 0110 0v4zM7 13v-3h2v3M8 4V2.5"/>' },
  barracks: { bg: PAL.indigo, fg: IVORY, svg: '<path d="M3.5 3.5l9 9M12.5 3.5l-9 9M3 10.5L5.5 13M10.5 13l2.5-2.5"/>' },
};

export function createLabels(beforeEl) {
  if (!document.getElementById('map-labels-style')) { const st = document.createElement('style'); st.id = 'map-labels-style'; st.textContent = CSS; document.head.appendChild(st); }
  const layer = document.createElement('div'); layer.id = 'map-labels';
  if (beforeEl && beforeEl.parentNode) beforeEl.parentNode.insertBefore(layer, beforeEl); else document.body.appendChild(layer);
  const items = [];                 // { key, type, id, el, wx, wy, wz, w, h, prio, sig, on, sx, sy, hit, dy }
  const byKey = new Map();
  let order = [], orderDirty = true;
  function item(key, type, id, cls) {
    let it = byKey.get(key);
    if (!it) {
      const el = document.createElement('div'); el.className = 'ml ' + cls; layer.appendChild(el);
      it = { key, type, id, el, cls, wx: 0, wy: 0, wz: 0, w: 0, h: 0, prio: 0, sig: '', on: true, live: true, sx: -1e5, sy: -1e5, x0: 0, y0: 0, x1: 0, y1: 0, shown: false, measure: true, dy: 0, extra: '' };
      byKey.set(key, it); items.push(it); orderDirty = true;
    }
    it.live = true;
    return it;
  }
  function setHtml(it, sig, html, cls) {
    if (it.sig === sig) return;
    it.sig = sig; it.el.innerHTML = html; it.el.className = 'ml ' + it.cls + ' ' + cls + (it.shown ? '' : ' off'); it.extra = cls; it.measure = true;
  }
  const api = {
    layer,
    begin() { for (const it of items) it.live = false; },
    // o: { name, owner, tier, x, y, z, marks:{build,siege,hungry}, sel, dim, reach, turns }
    city(id, o) {
      const it = item('c:' + id, 'city', id, 'city');
      it.wx = o.x; it.wy = o.y; it.wz = o.z; it.az = o.z2; it.alt = o.z2 !== undefined; it.prio = (o.sel ? 100 : 0) + (o.reach ? 200 : 0) + 30 + o.tier * 10; it.force = !!o.reach;
      const m = o.marks || {};
      const sig = [o.name, o.owner, o.tier, m.build ? 1 : 0, m.siege ? 1 : 0, m.hungry ? 1 : 0, o.sel ? 1 : 0, o.dim ? 1 : 0, o.reach ? 1 : 0, o.turns || 0].join('|');
      setHtml(it, sig, (BAN[o.owner] || BAN.rebel) + '<span>' + o.name + '</span>' + (o.turns ? '<span class="tn">' + faNum(o.turns) + ' ماه</span>' : '') +
        (m.build ? '<span class="mk">' + MARK.build + '</span>' : '') + (m.siege ? '<span class="mk bad">' + MARK.siege + '</span>' : '') + (m.hungry ? '<span class="mk bad">' + MARK.hungry + '</span>' : ''),
        't' + o.tier + (o.sel ? ' sel' : '') + (o.dim ? ' dim' : '') + (o.reach ? ' reach' : ''));
    },
    // o: { side, men, guns, x, y, z, sel, hungry, dim }
    army(id, o) {
      const it = item('a:' + id, 'army', id, 'army');
      it.wx = o.x; it.wy = o.y; it.wz = o.z; it.prio = (o.sel ? 90 : 0) + (o.side === 'gov' ? 22 : 16) + Math.min(5, o.men / 2000);
      const sig = [o.side, o.men, o.guns, o.sel ? 1 : 0, o.hungry ? 1 : 0, o.dim ? 1 : 0].join('|');
      setHtml(it, sig, '<span>' + faNum(o.men) + '</span>' + (o.guns ? '<span style="opacity:.85;font-weight:500">+' + faNum(o.guns) + '</span>' : '') + (o.hungry ? MARK.hungry : ''),
        (o.side || 'rebel') + (o.sel ? ' sel' : '') + (o.dim ? ' dim' : ''));
    },
    // o: { city, b, level, building, x, y, z }
    site(key, o) {
      const it = item('s:' + key, 'site', o.city, 'site'); it.b = o.b;
      it.wx = o.x; it.wy = o.y; it.wz = o.z; it.prio = 5; it.dy = 4;
      const S = SITE[o.b]; if (!S) return;
      const sig = o.b + o.level + (o.building ? 'w' : '');
      if (it.sig !== sig) { it.el.style.background = S.bg; it.el.style.color = S.fg; }
      setHtml(it, sig, sg(S.svg, S.fg) + '<span class="pp">' + '<i></i>'.repeat(Math.max(0, o.level)) + '</span>', o.building ? 'wip' : '');
    },
    end() {
      for (let i = items.length - 1; i >= 0; i--) if (!items[i].live) { items[i].el.remove(); byKey.delete(items[i].key); items.splice(i, 1); orderDirty = true; }
    },
    // project(x,y,z,out) -> out.x, out.y (css px), out.ok. W,H viewport. Hides lower-priority labels that would overlap.
    layout(project, W, H) {
      if (orderDirty) { order = items.slice(); orderDirty = false; }
      order.sort((a, b) => b.prio - a.prio);
      let placed = 0;
      for (let k = 0; k < order.length; k++) {
        const it = order[k];
        if (it.measure) { it.el.classList.remove('off'); it.w = it.el.offsetWidth; it.h = it.el.offsetHeight; it.measure = false; if (!it.shown) it.el.classList.add('off'); }
        project(it.wx, it.wy, it.wz, P);
        let show = P.ok && P.x > -40 && P.x < W + 40 && P.y > -10 && P.y < H + 40;
        let x0 = P.x - it.w / 2, y1 = P.y + it.dy, y0 = y1 - it.h, x1 = x0 + it.w;
        if (show && it.type !== 'site') {
          let hit = false;
          for (let j = 0; j < placed; j++) { const o = R[j]; if (x0 < o.x1 + 3 && x1 > o.x0 - 3 && y0 < o.y1 + 2 && y1 > o.y0 - 2) { hit = true; break; } }
          if (hit && it.alt) {                                   // second chance: under the town instead of over it
            project(it.wx, it.wy, it.az, P);
            x0 = P.x - it.w / 2; y0 = P.y + 2; y1 = y0 + it.h; x1 = x0 + it.w; hit = false;
            for (let j = 0; j < placed; j++) { const o = R[j]; if (x0 < o.x1 + 3 && x1 > o.x0 - 3 && y0 < o.y1 + 2 && y1 > o.y0 - 2) { hit = true; break; } }
          }
          if (hit && !it.force) show = false;               // a town the army can reach always keeps its label
        }
        if (show) {
          it.x0 = x0; it.y0 = y0; it.x1 = x1; it.y1 = y1;
          if (it.type !== 'site') { if (placed >= R.length) R.push({ x0: 0, y0: 0, x1: 0, y1: 0 }); const o = R[placed++]; o.x0 = x0; o.y0 = y0; o.x1 = x1; o.y1 = y1; }
          const rx = Math.round(x0 * 2) / 2, ry = Math.round(y0 * 2) / 2;
          if (rx !== it.sx || ry !== it.sy) { it.sx = rx; it.sy = ry; it.el.style.transform = 'translate3d(' + rx + 'px,' + ry + 'px,0)'; }
        }
        if (show !== it.shown) { it.shown = show; it.el.classList.toggle('off', !show); }
      }
    },
    // Tap test with a 40 px minimum target. Returns the item or null. Towns first, then armies, then sites.
    hitTest(x, y) {
      let best = null, bd = 1e9;
      for (const type of ['site', 'city', 'army']) {
        for (const it of items) {
          if (!it.shown || it.type !== type) continue;
          const m = it.force ? 24 : 20, cx = (it.x0 + it.x1) / 2, cy = (it.y0 + it.y1) / 2, hw = Math.max(m, (it.x1 - it.x0) / 2 + 3), hh = Math.max(m, (it.y1 - it.y0) / 2 + 3);
          if (Math.abs(x - cx) <= hw && Math.abs(y - cy) <= hh) { const d = Math.hypot(x - cx, y - cy); if (d < bd) { bd = d; best = it; } }
        }
        if (best) return best;
      }
      return null;
    },
    setVisible(v) { layer.classList.toggle('off', !v); },
    setFar(f) { if (layer.classList.contains('far') === f) return; layer.classList.toggle('far', f); for (const it of items) it.measure = true; },
    destroy() { layer.remove(); },
  };
  const P = { x: 0, y: 0, ok: false }, R = [];
  return api;
}
