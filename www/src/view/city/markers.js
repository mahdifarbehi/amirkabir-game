// District tags over the town: small ivory-on-lapis tags with a gold hairline, a line glyph, the name and
// level pips; a hammer badge while something is being built. Tapping one emits 'city:district'.
import { PAL } from '../palette.js';

const CSS = `
#city canvas.cv-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none}
#city .cv-tags{position:absolute;inset:0;pointer-events:none;overflow:hidden}
#city .cv-tag{position:absolute;left:0;top:0;pointer-events:auto;display:flex;align-items:center;gap:4px;direction:rtl;
  font:600 12px/1 Vazirmatn,system-ui,sans-serif;color:${PAL.mudWhite};background:${PAL.lapis};border:1px solid ${PAL.gold};
  border-radius:7px;padding:4px 7px 4px 6px;box-shadow:0 2px 6px ${PAL.ink}55;cursor:pointer;touch-action:manipulation;
  white-space:nowrap;transition:opacity .2s;margin:0;-webkit-tap-highlight-color:transparent}
#city .cv-tag::before{content:"";position:absolute;left:50%;bottom:-6px;width:8px;height:8px;margin-left:-4px;background:${PAL.lapis};
  border-right:1px solid ${PAL.gold};border-bottom:1px solid ${PAL.gold};transform:rotate(45deg)}
#city .cv-tag::after{content:"";position:absolute;left:50%;top:50%;width:max(100%,46px);height:46px;transform:translate(-50%,-50%)}
#city .cv-tag svg{width:16px;height:16px;flex:none;stroke:${PAL.mudWhite};fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
#city .cv-tag .pips{display:flex;gap:2px;margin-inline-start:2px}
#city .cv-tag .pips i{width:5px;height:5px;border-radius:50%;border:1px solid ${PAL.gold};box-sizing:border-box}
#city .cv-tag .pips i.on{background:${PAL.gold}}
#city .cv-tag .ham{display:none;position:absolute;top:-8px;left:-8px;width:17px;height:17px;border-radius:50%;background:${PAL.saffron};
  border:1px solid ${PAL.ink};align-items:center;justify-content:center}
#city .cv-tag .ham svg{width:11px;height:11px;stroke:${PAL.ink};stroke-width:2.2}
#city .cv-tag.building .ham{display:flex}
#city .cv-tag.sel{background:${PAL.gold};color:${PAL.ink}}
#city .cv-tag.sel svg{stroke:${PAL.ink}}
#city .cv-tag.sel::before{background:${PAL.gold}}
#city .cv-tag.sel .pips i{border-color:${PAL.ink}}#city .cv-tag.sel .pips i.on{background:${PAL.ink}}
#city .cv-tag:focus-visible{outline:2px solid ${PAL.goldLight};outline-offset:2px}
@media (max-height:430px){#city .cv-tag{font-size:11px;padding:3px 5px}#city .cv-tag svg{width:15px;height:15px}
  #city .cv-tag .nm{display:none}#city .cv-tag.sel .nm{display:inline}}
`;

const GLYPH = {
  bazaar: '<path d="M3 20V12a9 6 0 0 1 18 0v8M2 20h20M8 20v-4a4 4 0 0 1 8 0v4M6 7.5a2 2 0 0 1 4 0M14 7.5a2 2 0 0 1 4 0"/>',
  farm: '<path d="M12 21V8M12 14c-3.5 0-5.5-2-5.5-5 3.5 0 5.5 2 5.5 5zm0 0c3.5 0 5.5-2 5.5-5-3.5 0-5.5 2-5.5 5zM12 8c-1.8 0-3-1.6-3-4 1.8 0 3 1.6 3 4zm0 0c1.8 0 3-1.6 3-4-1.8 0-3 1.6-3 4zM4 21h16"/>',
  granary: '<path d="M2 20h20M3.5 20c0-6 2-9.5 4.5-9.5s4.5 3.5 4.5 9.5M11.5 20c0-7.5 2.3-12 4.8-12s4.7 4.5 4.7 12M7 20v-2.6a1 1 0 0 1 2 0V20"/>',
  barracks: '<path d="M6 21V3M6 3h10l-2.5 3L16 9H6M10.5 21l4.5-8 4.5 8M3 21h18"/>',
  court: '<path d="M3 21h18M5 21v-8h14v8M9 13V9.5a3 3 0 0 1 6 0V13M12 6.5V3.5M10 21v-3a2 2 0 0 1 4 0v3"/>',
};
const HAMMER = '<path d="M14.5 5.5l4 4M4 20l9.5-9.5M12 4l6.5 6.5-2.2 2.2L9.8 6.2z"/>';

export function makeTags(container, { onTap }) {
  if (!document.getElementById('cv-css')) {
    const st = document.createElement('style'); st.id = 'cv-css'; st.textContent = CSS; document.head.append(st);
  }
  const layer = document.createElement('div'); layer.className = 'cv-tags';
  container.append(layer);
  const tags = new Map();
  function add(b, label, maxLevel) {
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'cv-tag'; el.dataset.b = b;
    el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${GLYPH[b]}</svg><span class="nm">${label}</span>` +
      (b === 'court' ? '' : `<span class="pips">${'<i></i>'.repeat(maxLevel)}</span>`) + `<span class="ham"><svg viewBox="0 0 24 24">${HAMMER}</svg></span>`;
    el.setAttribute('aria-label', label);
    el.addEventListener('click', e => { e.stopPropagation(); onTap(b); });
    el.addEventListener('pointerdown', e => e.stopPropagation());
    layer.append(el);
    tags.set(b, { el, label, x: 0, y: 0, vis: true, w: 0, h: 0 });
  }
  const measure = t => { t.w = t.el.offsetWidth; t.h = t.el.offsetHeight; };
  return {
    add,
    set(b, level, building) {
      const t = tags.get(b); if (!t) return;
      t.el.classList.toggle('building', !!building);
      t.el.querySelectorAll('.pips i').forEach((p, i) => p.classList.toggle('on', i < level));
      t.el.setAttribute('aria-label', t.label + (b === 'court' ? '' : ' ' + level) + (building ? ' ...' : ''));
    },
    select(b) { for (const [k, t] of tags) { t.el.classList.toggle('sel', k === b); t.w = 0; } },
    // entries: [{ b, x, y, visible }] with x, y the anchor on the building. Tags never overlap: a tag that
    // would cover one lower on the screen moves up above it (its pointer still stands over its building).
    placeAll(entries) {
      const list = entries.map(e => ({ ...e, t: tags.get(e.b) })).filter(e => e.t);
      for (const e of list) {
        if (e.t.vis !== e.visible) { e.t.vis = e.visible; e.t.el.style.visibility = e.visible ? '' : 'hidden'; }
        if (e.visible && !e.t.w) measure(e.t);
      }
      const shown = list.filter(e => e.visible).sort((a, b) => b.y - a.y), done = [];
      for (const e of shown) {
        for (let guard = 0; guard < 6; guard++) {
          const hit = done.find(o => Math.abs(o.x - e.x) < (o.t.w + e.t.w) / 2 + 3 && Math.abs(o.y - o.t.h / 2 - (e.y - e.t.h / 2)) < (o.t.h + e.t.h) / 2 + 3);
          if (!hit) break;
          e.y = hit.y - hit.t.h - 4;
        }
        done.push(e);
        const t = e.t;
        if (Math.abs(t.x - e.x) > 0.3 || Math.abs(t.y - e.y) > 0.3) { t.x = e.x; t.y = e.y; t.el.style.transform = `translate(${Math.round(e.x)}px,${Math.round(e.y)}px) translate(-50%,calc(-100% - 7px))`; }
      }
    },
    dispose() { layer.remove(); tags.clear(); },
  };
}
