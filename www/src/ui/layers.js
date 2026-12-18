// Overlays: toasts, popovers, sheets, the input lock and the Android back button.
// Everything that can be closed registers in one stack; back / Escape closes the top-most one.
import { app, el, esc } from './util.js';
import { ic } from './icons.js';
import { sfx } from '../audio.js';

let root, toastBox, popLayer, sheetLayer, blocker;
const stack = [];   // [{ id, close }]

export function initLayers(r) {
  root = r;
  popLayer = el('div', 'ui-layer ui-pops');
  sheetLayer = el('div', 'ui-layer ui-sheets');
  toastBox = el('div', 'ui-layer ui-toasts');
  blocker = el('div', 'ui-blocker');
  blocker.hidden = true;
  root.append(sheetLayer, popLayer, toastBox, blocker);

  // the Android shell dispatches a cancelable 'backbutton' event; preventDefault = "handled"
  document.addEventListener('backbutton', e => { if (back()) e.preventDefault(); });
  window.addEventListener('keydown', e => { if (e.key === 'Escape') { if (back()) e.preventDefault(); } });
  // tap outside a popover closes it
  document.addEventListener('pointerdown', e => {
    if (!popLayer.firstChild) return;
    if (e.target.closest && (e.target.closest('.ui-pop') || e.target.closest('[data-pop-anchor]'))) return;
    closePop();
  }, true);
}

// ---------- stack ----------
export function pushLayer(id, close) { removeLayer(id); stack.push({ id, close }); }
export function removeLayer(id) { const i = stack.findIndex(s => s.id === id); if (i >= 0) stack.splice(i, 1); }
export function hasLayer(id) { return stack.some(s => s.id === id); }
let onChange = null;                    // called after any sheet opens or closes (the coach re-anchors)
export function onLayersChange(fn) { onChange = fn; }
const changed = () => { if (onChange) setTimeout(onChange, 260); };
let fallback = null;                    // what back does when nothing is open (set by index.js)
export function setBackFallback(fn) { fallback = fn; }
export function back() {
  if (app.busy) return true;            // swallow during the month animation
  const top = stack.pop();
  if (top) { try { top.close(); } catch (e) { console.error(e); } sfx('tap'); return true; }
  return fallback ? !!fallback() : false;
}

// ---------- toasts ----------
export function toast(text, tone = 'info', ms = 3200) {
  if (!text) return;
  const t = el('div', 'ui-toast ' + tone, `${ic(tone === 'bad' || tone === 'warn' ? 'warn' : tone === 'good' ? 'check' : 'info')}<span>${esc(text)}</span>`);
  toastBox.append(t);
  while (toastBox.children.length > 2) toastBox.firstChild.remove();
  requestAnimationFrame(() => t.classList.add('in'));
  setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 300); }, ms);
}

// ---------- popovers (small breakdowns under a tapped value) ----------
export function closePop() { popLayer.innerHTML = ''; removeLayer('pop'); }
export function popover(anchor, html, onClick) {
  closePop();
  const p = el('div', 'ui-pop', html);
  popLayer.append(p);
  const r = anchor.getBoundingClientRect();
  const W = innerWidth, H = innerHeight;
  const w = Math.min(p.offsetWidth || 260, W - 16);
  let left = r.left + r.width / 2 - w / 2;
  left = Math.max(8, Math.min(W - w - 8, left));
  // below the anchor when there is room, else above; never off screen (it scrolls instead)
  let top = r.bottom + 6;
  // never over the bottom bar or «ماه بعد» (anchors in the top half open downwards to the bar's edge)
  const bar = document.querySelector('.ui-bottom');
  const br = bar ? bar.getBoundingClientRect() : null;
  const nx = bar && bar.querySelector('.next');
  const ft = br && br.height > 0 ? Math.min(br.top, nx ? nx.getBoundingClientRect().top : br.top) : H;
  const floor = ft > r.bottom ? ft : H;
  const h = p.offsetHeight, below = floor - top - 8, above = r.top - 14;
  if (h > below && above > below) { top = Math.max(8, r.top - h - 6); p.style.maxHeight = (r.top - 6 - top) + 'px'; }
  else p.style.maxHeight = below + 'px';
  p.style.left = left + 'px'; p.style.top = top + 'px'; p.style.width = w + 'px';
  if (onClick) p.addEventListener('click', e => onClick(e, p));
  pushLayer('pop', () => { popLayer.innerHTML = ''; });
  return p;
}

// ---------- sheets (modal cards; bottom sheet in portrait) ----------
// opts: { id, cls, html, onClick(e, sheetEl), closable=true, dim=true, onClose }
export function sheet(opts) {
  const id = opts.id || 'sheet';
  closeSheet(id, true);
  const wrap = el('div', 'ui-sheetwrap ' + (opts.dim === false ? 'nodim ' : '') + (opts.wrapCls || ''));
  wrap.dataset.sheet = id;
  const s = el('div', 'ui-sheet paper ' + (opts.cls || ''), opts.html);
  wrap.append(s);
  sheetLayer.append(wrap);
  requestAnimationFrame(() => wrap.classList.add('in'));
  const api = {
    el: s, wrap,
    close: () => closeSheet(id),
    set: html => { s.innerHTML = html; },
  };
  s.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b && b.getAttribute('aria-disabled') === 'true') { toast(b.dataset.why, 'warn'); sfx('bad'); return; }
    if (b && b.dataset.a === 'close-sheet') { api.close(); sfx('tap'); return; }
    if (opts.onClick) opts.onClick(e, s, api);
  });
  if (opts.closable !== false) {
    wrap.addEventListener('pointerdown', e => { if (e.target === wrap) api.close(); });
    pushLayer('sheet:' + id, () => doClose(id));
  } else if (opts.onBack) {
    pushLayer('sheet:' + id, opts.onBack);
  }
  wrap._onClose = opts.onClose;
  changed();
  return api;
}
function doClose(id, silent) {
  const w = sheetLayer.querySelector(`[data-sheet="${id}"]`);
  if (!w) return;
  w.removeAttribute('data-sheet');
  w.classList.remove('in');
  w.classList.add('out');
  setTimeout(() => w.remove(), 220);
  changed();
  if (!silent && w._onClose) w._onClose();
}
export function closeSheet(id, silent) { removeLayer('sheet:' + id); doClose(id, silent); }
export function sheetOpen(id) { return !!sheetLayer.querySelector(`[data-sheet="${id}"]`); }

export function confirmSheet({ title, text, ok, cancel = 'نه، بماند', tone = '', onOk }) {
  return sheet({
    id: 'confirm', cls: 'confirm ' + tone,
    html: `<div class="head"><h2>${esc(title)}</h2></div><div class="body"><p>${esc(text)}</p></div>
      <div class="actions"><button class="seal" data-a="ok">${ic('seal')}<span>${esc(ok)}</span></button>
      <button class="ghost" data-a="close-sheet">${esc(cancel)}</button></div>`,
    onClick: (e, s, api) => { const b = e.target.closest('[data-a="ok"]'); if (b) { api.close(); sfx('confirm'); onOk && onOk(); } },
  });
}

// ---------- input lock while the month is played out ----------
export function lock(on) { blocker.hidden = !on; document.documentElement.classList.toggle('ui-busy', !!on); }
