// Month end: the new month's banner while the map plays the month, then the advisors' letters,
// then a pending decision, then the end screen when the campaign is over.
import { app, el, esc, n, sim, st, arr, dateFa, monthFa, ADVISOR, toneOf, faDigits } from './util.js';
import { ic } from './icons.js';
import { sheet, closeSheet, sheetOpen, pushLayer, removeLayer, lock, toast } from './layers.js';
import { showEnd } from './screens.js';
import { letterHtml, minorHtml } from './place.js';
import { runAction } from './panel.js';
import { coachWants } from './coach.js';
import { battlePending, openBattle, battleOpen, minimizeBattle } from './battle.js';
import { sfx } from '../audio.js';

let ctx, banner, stack, decChip;
const history = [];          // [{ date, reports }] newest first, kept for the court panel

export function initTurn(game, c) {
  ctx = c;
  banner = el('div', 'ui-month');
  banner.hidden = true;
  stack = el('div', 'ui-letters');
  stack.hidden = true;
  decChip = el('button', 'ui-decchip');
  decChip.type = 'button';
  decChip.hidden = true;
  game.append(banner, stack, decChip);
  stack.addEventListener('click', onStackClick);
  decChip.addEventListener('click', () => { sfx('open'); showDecision(); });
}
export const getHistory = () => history;
export function resetTurn() { finishing = false; history.length = 0; hideLetters(true); decChip.hidden = true; closeSheet('decision', true); }

let playAt = 0, playedFor = null, flow = 0, finishing = false;
// The sim refuses to end the month while a battle waits (or for another reason): no month, no banner.
const refused = r => !!(r && (r.refused || r.ok === false));
export function onTurnPlay(report) {
  if (report && playedFor === report) return;     // already started by an early 'turn:done'
  playedFor = report;
  if (refused(report)) {
    if (report.reason) toast(report.reason, 'warn', 4200);
    if (battlePending() && stack.hidden && !finishing) openBattle(afterLetters);   // else the month's flow opens it
    return;
  }
  flow++;                                          // a newer month: older month-end steps still waiting are dropped
  playAt = performance.now();
  closeSheet('decision', true);
  hideLetters(true);
  const d = (st() && st().date) || (report && report.date);   // the month that begins now
  banner.innerHTML = `<div class="mb"><small>${d ? faDigits(d.y) : ''}</small><b>${esc(monthFa(d && d.m))}</b></div>`;
  banner.hidden = false; banner.classList.remove('out'); banner.classList.add('in');
  lock(true);
  sfx('chime');
  // steps -> small sounds (the map shows them)
  const steps = arr(report && report.steps);
  if (steps.some(s => s.k === 'battle')) setTimeout(() => sfx('battle'), 700);
  else if (steps.some(s => s.k === 'move')) setTimeout(() => sfx('drum'), 600);

}

export function onTurnDone(report) {
  // the map may finish inside the 'turn:play' dispatch, before our own play handler has run
  if (!report || playedFor !== report) onTurnPlay(report);
  if (refused(report)) return;
  // the month's name stays up at least ~1.4 s, even when the map plays a short month
  const wait = Math.max(0, 1400 - (performance.now() - playAt));
  const me = flow;
  finishing = true;
  if (wait > 30) setTimeout(() => finishDone(report, me), wait); else finishDone(report, me);
}
function finishDone(report, me) {
  if (me === flow) finishing = false;
  if (me !== flow) {                               // months ended faster than they could be shown: keep the record only
    const reps = arr(report && report.reports);
    if (reps.length) history.unshift({ date: report.date, reports: reps });
    if (history.length > 12) history.length = 12;
    return;
  }
  lock(false);
  banner.classList.add('out');
  setTimeout(() => { banner.hidden = true; banner.classList.remove('in', 'out'); }, 400);
  const s = st();
  const reps = arr(report && report.reports);
  if (reps.length) history.unshift({ date: (report && report.date) || (s && s.date), reports: reps });
  if (history.length > 12) history.length = 12;
  const steps = arr(report && report.steps);
  if (steps.some(x => x.k === 'capture' && (x.by === 'gov' || (s && s.cities[x.city] && s.cities[x.city].owner === 'gov')))) setTimeout(() => sfx('taken'), 200);
  else if (steps.some(x => x.k === 'built')) setTimeout(() => sfx('build'), 200);
  const d = report && report.delta;
  if (d && (d.gold || d.grain)) ctx.deltaFloat(d);
  if (reps.some(r => !r.minor)) showLetters(reps);
  else {
    reps.slice(0, 2).forEach((r, i) => setTimeout(() => toast(r.title ? `${r.title}: ${r.text || ''}` : r.text, 'info', 4200), 300 + i * 500));
    afterLetters();
  }
}

// ---------------------------------------------------------------- letters
// Full letters for what matters; 'minor' lines are listed small under them. A month with only minor
// news shows no stack at all, just a quiet toast.
let current = [], opened = new Set(), acted = new Set(), failed = new Map(), hint = '';
function drawLetters() {
  const main = current.map((r, i) => [r, i]).filter(([r]) => !r.minor);
  const minor = current.filter(r => r.minor);
  const lb = stack.querySelector('.lbody'); if (!lb) return;
  const top = lb.scrollTop;
  lb.innerHTML = hint + main.map(([r, i]) => letterHtml(r, i, { open: opened.has(i), done: acted.has(i), fail: failed.get(i) })).join('') +
    (minor.length ? `<div class="minors"><h4>دیگر خبرها</h4>${minor.map(minorHtml).join('')}</div>` : '');
  lb.scrollTop = top;
}
function showLetters(reps) {
  current = reps; opened = new Set(); acted = new Set(); failed = new Map();
  const s = st();
  if (battleOpen()) minimizeBattle();              // never two sheets at once: letters first, then the battle
  hint = coachWants('read') ? `<p class="lhint">${ic('eye')}<span>عریضه را بزنید تا جایش را ببینید.</span></p>` : '';
  stack.innerHTML = `<div class="lhead"><span>${ic('scroll')}<b>عریضه‌های ${esc(dateFa(s && s.date))}</b></span>
    <button type="button" class="seal small" data-a="read" data-coach="read">${ic('check')}<span>خواندم</span></button></div>
    <div class="lbody"></div>`;
  drawLetters();
  stack.hidden = false; stack.classList.remove('in'); requestAnimationFrame(() => stack.classList.add('in'));
  pushLayer('letters', () => hideLetters());
  sfx(reps.some(r => r.tone === 'bad' && !r.minor) ? 'bad' : 'page');
  ctx.layout(); ctx.coach();
}
function hideLetters(silent) {
  if (stack.hidden) return;
  stack.hidden = true; stack.classList.remove('in'); removeLayer('letters');
  ctx.layout(); ctx.coach();
  if (!silent) { ctx.coachEvent('read'); afterLetters(); }
}
function onStackClick(e) {
  const b = e.target.closest('button, [data-a]'); if (!b) return;
  if (b.getAttribute('aria-disabled') === 'true') { toast(b.dataset.why || '', 'warn'); sfx('tap'); return; }
  const a = b.dataset.a;
  if (a === 'read') { sfx('tap'); hideLetters(); return; }
  if (a === 'more') { sfx('page'); opened.add(+b.dataset.i); drawLetters(); return; }
  if (a === 'do') {
    const L = b.closest('.letter'); const i = L ? +L.dataset.i : -1;
    let x = null; try { x = JSON.parse(b.dataset.act); } catch (err) { x = null; }
    runAction(x, (ok, why) => {
      if (i >= 0) { if (ok) { acted.add(i); failed.delete(i); } else if (why) failed.set(i, why); }
      if (!stack.hidden) drawLetters();
    }, true);
    return;
  }
  if (a === 'goto') {
    const r = current[+b.dataset.i]; if (!r) return;
    sfx('tap');
    hideLetters();
    if (r.cityId) { app.select('city', r.cityId); ctx.focus('city', r.cityId); }
    else if (r.armyId && st() && st().armies[r.armyId]) { app.select('army', r.armyId); ctx.focus('army', r.armyId); }
  }
}

// ---------------------------------------------------------------- decision, then the end
function afterLetters() {
  if (battlePending()) { openBattle(afterLetters); return; }   // battles first, one at a time
  const dec = sim('pendingDecision');
  if (dec) { showDecision(); return; }
  if (st() && st().over) { showEnd(); return; }
  ctx.coachEvent('turn');
}
export function showDecision() {
  const dec = sim('pendingDecision');
  if (!dec) { decChip.hidden = true; return; }
  decChip.hidden = true;
  const adv = ADVISOR[dec.who] || { fa: '', icon: 'scroll' };
  const html = `<div class="illum"></div><div class="head"><span class="medal">${ic(adv.icon)}</span><div><small>${esc(adv.fa)}</small><h2>${esc(dec.title || 'تصمیم')}</h2></div>
    ${dec.final ? '' : '<button type="button" class="ghost later" data-a="later">بعداً</button>'}</div>
    <div class="body"><p class="dtext">${esc(dec.text || '')}${dec.detail ? ` <button type="button" class="more-btn" data-a="dmore">بیشتر بخوانید</button>` : ''}</p>
    ${dec.source ? `<p class="src">${ic('scroll')}${esc(dec.source)}</p>` : dec.history === 'abstraction' ? '<p class="src">این رویداد ساده‌سازی بازی است، نه تاریخ ثبت‌شده.</p>' : ''}
    <div class="opts">${arr(dec.options).map(o => `<div class="opt ${o.ok === false ? 'off' : ''}">
      <b>${esc(o.label || '')}</b>
      <ul>${arr(o.effects).map(x => `<li>${ic('dot')}<span>${esc(x)}</span></li>`).join('')}</ul>
      ${o.ok === false ? `<p class="why">${ic('info')}${esc(o.reason || '')}</p>` : ''}
      <button type="button" class="seal small" data-opt="${esc(o.id)}" ${o.ok === false ? `aria-disabled="true" data-why="${esc(o.reason || 'اکنون ممکن نیست.')}"` : ''}>${ic('seal')}<span>این را برمی‌گزینم</span></button>
    </div>`).join('')}</div></div>`;
  sheet({
    id: 'decision', cls: 'decision', html, closable: false,
    onBack: () => { if (!dec.final) later(); else showDecision(); },
    onClick: (e, node, api) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.a === 'dmore') { sfx('page'); const p = el('span', 'detail', esc(dec.detail || '')); b.replaceWith(p); return; }
      if (b.dataset.opt) {
        const r = app.act({ t: 'decide', id: dec.id, option: b.dataset.opt });
        if (r && r.ok) {
          api.close(); sfx('confirm');
          setTimeout(() => {
            if (sim('pendingDecision')) showDecision();
            else if (st() && st().over) showEnd();
            else ctx.coachEvent('turn');
          }, 260);
        }
      } else if (b.dataset.a === 'later') later();
    },
  });
  sfx('open');
}
function later() {
  closeSheet('decision', true);
  const dec = sim('pendingDecision');
  if (!dec) return;
  decChip.innerHTML = `${ic('scroll')}<span>تصمیم در انتظار: ${esc(dec.title || '')}</span>`;
  decChip.hidden = false;
  toast('تصمیم می‌ماند؛ پیش از «ماه بعد» یکی را برگزینید.', 'info', 4200);
  ctx.refreshHud();
}
export function refreshDecisionChip() {
  if (decChip.hidden) return;
  if (!sim('pendingDecision')) decChip.hidden = true;
}
