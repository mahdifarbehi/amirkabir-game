// First-game coach: six small steps anchored to real controls and tied to the real state.
// Each step can be dismissed; the whole coach can be switched off; it never blocks play.
import { app, el, esc, st, arr, can } from './util.js';
import { ic } from './icons.js';
import { sfx } from '../audio.js';

const KEY = 'amirkabir.coach.v2';
let bubble, ctx, done = new Set(), startTurn = null, raf = 0, target = null;

// Short words (two lines at most), each step anchored beside the control it names.
const anyBuild = () => { const s = st(); return !!s && arr(s.cities).some(c => c.owner === 'gov' && c.build); };
const anyQueue = () => { const s = st(); return !!s && arr(s.cities).some(c => arr(c.queue).length); };
const objectiveAction = () => arr((app.game && app.game.objective && app.game.objective() || {}).suggest).some(x => x && x.action && can(x.action).ok);
// The coach never names a purchase: what to do comes from the objective; the build and recruit steps
// only show where the controls are and that every price and gain is shown before the order.
const STEPS = [
  { id: 'select', text: 'از تهران آغاز کنیم: تهران را روی نقشه یا در «شهرها» بزنید.',
    anchor: ['.ui-panel .city-row[data-id="tehran"]', '[data-coach="nav-cities"]'],
    done: () => app.sel && app.sel.type === 'city' && app.sel.id === 'tehran' },
  { id: 'objective', text: '«هدف کنونی» را بزنید و نخستین پیشنهادش را برگزینید.',
    anchor: ['.ui-pop .suggest .remedy:not([aria-disabled])', '.ui-obj'],
    when: objectiveAction, skip: true,
    done: () => false },
  { id: 'build', text: 'هر ساختمان بها و سودش را پیش از فرمان نشان می‌دهد.',
    anchor: ['.ui-panel .brow', '[data-coach="nav-cities"]'],
    done: anyBuild },
  { id: 'recruit', text: 'سربازگیری اینجاست؛ بها و نگه‌داری هر دسته پیداست.',
    anchor: ['.ui-panel .utiles'],
    when: () => !!document.querySelector('.ui-panel .utiles'), skip: true,
    done: anyQueue },
  { id: 'next', text: 'کار این ماه بس است. «ماه بعد» را بزنید.',
    anchor: ['[data-coach="next"]'],
    done: () => startTurn != null && st() && st().turn > startTurn },
  { id: 'move', text: 'سپاه را برگزینید، «حرکت» را بزنید و مقصد را نشان دهید.',
    anchor: ['.ui-panel .rowbtn[data-a="pick"]', '[data-coach="move"]', '.ui-panel .army-row', '[data-coach="nav-armies"]'],
    when: () => st() && arr(st().armies).some(a => a.side === 'gov'),
    done: () => false },
];
// the letters teach themselves with a line inside the stack while this is not done
export const coachWants = id => enabled() && !done.has(id);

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
    if (enabled() && STEPS.every(x => done.has(x.id))) { done.clear(); save(); }
    update();
  });
  addEventListener('resize', schedule);
  setInterval(() => { if (bubble && (!bubble.hidden || enabled())) schedule(); }, 700);   // popovers and panels come and go
}
export function coachGame() { const s = st(); startTurn = s ? s.turn : null; update(); }
export function coachEvent(what) {
  const map = { built: 'build', recruited: 'recruit', read: 'read', moved: 'move', suggest: 'objective', turn: null };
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
        const box = e.closest('.brow, .utiles, .rowbtn, .choice, .opt') || e;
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
// the free band between the two bars: the bubble never covers the bars, «ماه بعد» or the target
function band() {
  const tp = document.querySelector('.ui-top'), bt = document.querySelector('.ui-bottom');
  let t = tp ? tp.getBoundingClientRect().bottom : 0, b = innerHeight;
  if (bt) { b = bt.getBoundingClientRect().top; const nx = bt.querySelector('.next'); if (nx) b = Math.min(b, nx.getBoundingClientRect().top); }
  return { t: t + 6, b: b - 10 };
}
const meets = (x, y, w, h, r) => r && x < r.right && x + w > r.left && y < r.bottom && y + h > r.top;
export function update() {
  if (!bubble) return;
  if (target) { target.classList.remove('coach-target'); target = null; }
  const step = current();
  const sheetUp = [...document.querySelectorAll('.ui-sheetwrap')].some(w => !w.classList.contains('out'));
  const lettersUp = !!document.querySelector('.ui-letters:not([hidden]), .ui-battle:not([hidden])');
  const picking = !!document.querySelector('.ui-pickbar:not([hidden])');   // the map's town labels are the targets then
  if (!step || sheetUp || lettersUp || picking || document.querySelector('.ui-menu:not([hidden])')) { bubble.hidden = true; bubble.dataset.step = ''; return; }
  const a = findAnchor(step);
  const i = STEPS.indexOf(step);
  if (bubble.dataset.step !== step.id) {
    bubble.dataset.step = step.id;
    // one small close: it skips this step (the whole coach is switched off in the settings)
    bubble.innerHTML = `<b class="n">${'۱۲۳۴۵۶'[i]}</b><p>${esc(step.text)}</p>
      <button type="button" class="x" data-a="skip" aria-label="فهمیدم، این راهنما بسته شود" title="فهمیدم">${ic('close')}</button><i class="arrow"></i>`;
  }
  bubble.hidden = false;
  const W = innerWidth, H = innerHeight, Z = band();
  const bw = Math.min(240, W - 16); bubble.style.width = bw + 'px';
  const bh = bubble.offsetHeight;
  const P = document.querySelector('.ui-panel:not([hidden])');
  const pr = P ? P.getBoundingClientRect() : null;
  const landscape = W > H;
  const chip = document.querySelector('.ui-obj:not([hidden])');
  const cr = chip ? chip.getBoundingClientRect() : null;
  // the decision and battle chips stay tappable: the bubble never covers them
  const chips = [...document.querySelectorAll('.ui-decchip:not([hidden]), .ui-battlechip:not([hidden]), .ui-cityback:not([hidden])')].map(c => c.getBoundingClientRect());
  const clampY = y => Math.max(Z.t, Math.min(Z.b - bh, y));
  const maxX = pr && landscape ? pr.left - bw - 10 : W - bw - 8;
  const clampX = x => Math.max(8, Math.min(Math.max(8, maxX), x));
  let pos = null;
  if (a) {
    target = a; a.classList.add('coach-target');
    const r = a.getBoundingClientRect();
    const inPanel = !!a.closest('.ui-panel');
    const inBar = !!a.closest('.ui-bottom');
    const pop = a.closest('.ui-pop');
    const cands = [];
    if (pop) {
      // the popover sits above the bubble: put the bubble beside it, level with the button
      const q = pop.getBoundingClientRect();
      const y = clampY(r.top + r.height / 2 - bh / 2);
      const free = x => !(pr && meets(x, y, bw, bh, pr));
      if (q.right + 12 + bw <= W - 4 && free(q.right + 12)) cands.push({ k: 'side-r', x: q.right + 12, y, bar: true });
      else if (q.left - 12 - bw >= 4 && free(q.left - 12 - bw)) cands.push({ k: 'side', x: q.left - 12 - bw, y, bar: true });
      else cands.push({ k: 'above', x: clampX(q.left), y: Math.max(Z.t, q.top - bh - 10), bar: true });
    } else if (inPanel && landscape && pr && pr.left > bw + 20) {
      cands.push({ k: 'side', x: pr.left - bw - 12, y: clampY(r.top + r.height / 2 - bh / 2) });
    } else if (inBar) {
      // hug the bottom bar right above the control, its edge in line with the control's (a corner, not the map's centre)
      const barTop = a.closest('.ui-bottom').getBoundingClientRect().top;
      const rtlX = r.right - bw;
      const x = Math.max(8, Math.min(W - bw - 8, rtlX < 8 ? r.left : rtlX));
      let y = barTop - bh - 9;
      for (const c of chips) if (meets(x, y, bw, bh, c)) y = Math.min(y, c.top - bh - 12);
      cands.push({ k: 'above', x, y, bar: true });
    } else {
      const cx = clampX(r.left + r.width / 2 - bw / 2);
      cands.push({ k: 'below', x: cx, y: r.bottom + 10 }, { k: 'above', x: cx, y: r.top - bh - 10 },
        { k: 'side', x: r.left - bw - 12, y: clampY(r.top + r.height / 2 - bh / 2) }, { k: 'side-r', x: r.right + 12, y: clampY(r.top + r.height / 2 - bh / 2) });
    }
    const fits = c => c.bar || (!chips.some(k => meets(c.x, c.y, bw, bh, k)) && c.y >= Z.t - 0.5 && c.y + bh <= Z.b + 0.5 && c.x >= 4 && c.x + bw <= W - 4 && !meets(c.x, c.y, bw, bh, r)
      && !(pr && !inPanel && meets(c.x, c.y, bw, bh, pr)));
    pos = cands.find(c => fits(c) && !meets(c.x, c.y, bw, bh, cr)) || cands.find(fits) || { ...cands[0], y: clampY(cands[0].y) };
    if (pos.k === 'side' || pos.k === 'side-r') bubble.style.setProperty('--ay', Math.max(12, Math.min(bh - 12, r.top + r.height / 2 - pos.y)) + 'px');
    else bubble.style.setProperty('--ax', Math.max(14, Math.min(bw - 14, r.left + r.width / 2 - pos.x)) + 'px');
  } else {
    pos = { k: 'none', x: clampX(8), y: clampY(cr ? cr.bottom + 8 : Z.t) };
  }
  bubble.classList.remove('above', 'below', 'side', 'side-r', 'none');
  bubble.classList.add(pos.k);
  bubble.style.left = Math.round(pos.x) + 'px'; bubble.style.top = Math.round(pos.y) + 'px';
}
