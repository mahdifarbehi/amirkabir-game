// First-game coach: six small steps anchored to real controls and tied to the real state.
// Each step can be dismissed; the whole coach can be switched off; it never blocks play.
import { app, el, esc, st, arr, can } from './util.js';
import { ic } from './icons.js';
import { sfx } from '../audio.js';

const KEY = 'amirkabir.coach.v1';
let bubble, ctx, done = new Set(), startTurn = null, raf = 0, target = null;

const STEPS = [
  { id: 'select', text: 'از تهران آغاز کنیم. تهران را روی نقشه لمس کن، یا از «شهرها» برگزینش.',
    anchor: ['.ui-panel .city-row[data-id="tehran"]', '[data-coach="nav-cities"]'],
    done: () => app.sel && app.sel.type === 'city' && app.sel.id === 'tehran' },
  { id: 'build', text: 'بازار درآمد خزانه را بالا می‌برد. «ساختن بازار» را بزن؛ هزینه و زمانش پیش از فرمان پیداست.',
    anchor: ['[data-coach="build-bazaar"]', '[data-coach="nav-cities"]'],
    done: () => { const c = st() && st().cities.tehran; return !!(c && c.build); } },
  { id: 'recruit', text: 'سپاه از سربازخانه می‌آید. یک دسته پیاده بگیر؛ ماه بعد آماده‌اند.',
    anchor: ['[data-coach="recruit-inf"]', '[data-coach="nav-cities"]'],
    when: () => can({ t: 'recruit', city: 'tehran', u: 'inf' }).ok, skip: true,
    done: () => { const c = st() && st().cities.tehran; return !!(c && arr(c.queue).length); } },
  { id: 'next', text: 'کارهای این ماه انجام شد. «ماه بعد» را بزن تا فرمان‌ها اجرا شوند.',
    anchor: ['[data-coach="next"]'],
    done: () => startTurn != null && st() && st().turn > startTurn },
  { id: 'read', text: 'مشاوران آنچه رخ داده را نوشته‌اند. هر نامه را لمس کنی، جایش را نشانت می‌دهد.',
    anchor: ['[data-coach="read"]'],
    when: () => !!document.querySelector('.ui-letters:not([hidden])'),
    done: () => false },
  { id: 'move', text: 'سپاه آماده است. آن را برگزین و «حرکت» را بزن، سپس مقصد را روی نقشه یا از فهرست انتخاب کن.',
    anchor: ['[data-coach="go"]', '.ui-panel .rowbtn[data-a="pick"]', '[data-coach="move"]', '.ui-panel .army-row', '[data-coach="nav-armies"]'],
    when: () => st() && arr(st().armies).some(a => a.side === 'gov'),
    done: () => false },
];

const enabled = () => app.settings.coach !== false;
function save() { try { localStorage.setItem(KEY, JSON.stringify([...done])); } catch (e) { /* ignore */ } }
function load() { try { done = new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch (e) { done = new Set(); } }

export function initCoach(root, c) {
  ctx = c; load();
  bubble = el('div', 'ui-coach paper');
  bubble.hidden = true;
  root.append(bubble);
  bubble.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    sfx('tap');
    if (b.dataset.a === 'skip') { const s = current(); if (s) { done.add(s.id); save(); } update(); }
    else if (b.dataset.a === 'off') { app.setSetting('coach', false); update(); }
  });
  app.on('settings', () => {
    if (enabled() && done.size >= STEPS.length) { done.clear(); save(); }
    update();
  });
  addEventListener('resize', schedule);
}
export function coachGame() { const s = st(); startTurn = s ? s.turn : null; update(); }
export function coachEvent(what) {
  const map = { built: 'build', recruited: 'recruit', read: 'read', moved: 'move', turn: null };
  if (what === 'turn' && startTurn != null) { done.add('next'); }
  const id = map[what]; if (id) done.add(id);
  save(); schedule();
}
function current() {
  if (!enabled() || !app.game || app.busy) return null;
  const s = st(); if (!s || s.over) return null;
  // a later step already done means the earlier ones were learnt another way
  let last = -1;
  STEPS.forEach((st2, i) => { if (done.has(st2.id)) last = i; });
  for (const [i, step] of STEPS.entries()) {
    if (i < last && step.id !== 'move') continue;
    if (done.has(step.id)) continue;
    if (step.done()) { done.add(step.id); save(); continue; }
    if (step.when && !step.when()) {
      if (step.id === 'read' && startTurn != null && st().turn > startTurn) continue;   // a month with no letters
      if (step.skip) continue;                       // not possible now (e.g. no gold): teach it later
      return null;                                   // wait for its moment, don't skip ahead
    }
    return step;
  }
  return null;
}
export function schedule() { cancelAnimationFrame(raf); raf = requestAnimationFrame(update); }
let scrolledFor = '';
function findAnchor(step) {
  for (const sel of step.anchor) {
    const e = document.querySelector(sel);
    if (!e || e.offsetParent === null) continue;
    // inside a scrolling panel: bring it into view once per step, then use it only if visible
    const sc = e.closest('.pbody, .body, .lbody');
    if (sc) {
      let r = e.getBoundingClientRect(), sr = sc.getBoundingClientRect();
      if ((r.top < sr.top || r.bottom > sr.bottom) && scrolledFor !== step.id + sel) {
        scrolledFor = step.id + sel;
        const box = e.closest('.bcard, .unit, .rowbtn, .choice, .opt') || e;
        const br = box.getBoundingClientRect();
        sc.scrollTop += br.height < sr.height - 8 ? br.top - sr.top - 4 : r.top - sr.top - (sr.height - r.height) / 2;
        r = e.getBoundingClientRect();
      }
      if (r.bottom <= sr.top + 4 || r.top >= sr.bottom - 4) continue;
    }
    const r = e.getBoundingClientRect();
    if (r.width && r.height && r.bottom > 0 && r.top < innerHeight) return e;
  }
  return null;
}
export function update() {
  if (!bubble) return;
  if (target) { target.classList.remove('coach-target'); target = null; }
  const step = current();
  const sheetUp = [...document.querySelectorAll('.ui-sheetwrap')].some(w => !w.classList.contains('out') && !(step && step.id === 'move' && w.dataset.sheet === 'forecast'));
  const lettersUp = !!document.querySelector('.ui-letters:not([hidden])') && !(step && step.id === 'read');
  const blocked = sheetUp || lettersUp;
  if (!step || blocked || document.querySelector('.ui-menu:not([hidden])')) { bubble.hidden = true; bubble.dataset.step = ''; return; }
  const a = findAnchor(step);
  const i = STEPS.indexOf(step);
  if (bubble.dataset.step !== step.id) {
    bubble.dataset.step = step.id;
    bubble.innerHTML = `<p><b>${'۱۲۳۴۵۶'[i]}</b>${esc(step.text)}</p><div class="cb"><button type="button" data-a="skip">${ic('check')}<span>فهمیدم</span></button><button type="button" data-a="off">راهنما را ببند</button></div><i class="arrow"></i>`;
  }
  bubble.hidden = false;
  const W = innerWidth, H = innerHeight;
  const bw = Math.min(280, W - 16); bubble.style.width = bw + 'px';
  const bh = bubble.offsetHeight;
  let x, y, below = true, side = false;
  const panelEl = a && a.closest('.ui-panel');
  if (a && panelEl && W > H && panelEl.getBoundingClientRect().left > bw + 30) {
    // inside the side panel: stand to its left so the card stays readable
    target = a; a.classList.add('coach-target');
    const r = a.getBoundingClientRect(), pr = panelEl.getBoundingClientRect();
    side = true;
    x = pr.left - bw - 12;
    y = Math.max(8, Math.min(H - bh - 8, r.top + r.height / 2 - bh / 2));
    bubble.style.setProperty('--ay', Math.max(12, Math.min(bh - 12, r.top + r.height / 2 - y)) + 'px');
  } else if (a) {
    target = a; a.classList.add('coach-target');
    const r = a.getBoundingClientRect();
    x = r.left + r.width / 2 - bw / 2;
    y = r.bottom + 10;
    if (y + bh > H - 8) { y = r.top - bh - 10; below = false; }
    if (y < 8) { y = Math.max(8, Math.min(H - bh - 8, r.top)); x = r.left - bw - 12; if (x < 8) x = r.right + 12; }
    // keep clear of the open side panel when there is room on the map
    const P = document.querySelector('.ui-panel:not([hidden])');
    if (P && W > H && !a.closest('.ui-panel')) { const pl = P.getBoundingClientRect().left; if (x + bw > pl - 6 && pl - bw - 14 > 8) x = pl - bw - 14; }
    x = Math.max(8, Math.min(W - bw - 8, x));
    const ax = Math.max(14, Math.min(bw - 14, r.left + r.width / 2 - x));
    bubble.style.setProperty('--ax', ax + 'px');
  } else { x = (W - bw) / 2; y = H * 0.3; }
  bubble.classList.toggle('above', !below && !side);
  bubble.classList.toggle('side', side);
  bubble.style.left = x + 'px'; bubble.style.top = y + 'px';
}
