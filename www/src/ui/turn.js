// Month end: the new month's banner while the map plays the month, then the advisors' letters,
// then a pending decision, then the end screen when the campaign is over.
import { app, el, esc, n, sim, st, arr, dateFa, monthFa, ADVISOR, toneOf, faDigits } from './util.js';
import { ic } from './icons.js';
import { sheet, closeSheet, sheetOpen, pushLayer, removeLayer, lock, toast } from './layers.js';
import { showEnd } from './screens.js';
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
export function resetTurn() { history.length = 0; hideLetters(true); decChip.hidden = true; closeSheet('decision', true); }

let playAt = 0;
export function onTurnPlay(report) {
  playAt = performance.now();
  closeSheet('decision', true);
  hideLetters(true);
  const d = (report && report.date) || (st() && st().date);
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
  // the month's name stays up at least ~1.4 s, even when the map plays a short month
  const wait = Math.max(0, 1400 - (performance.now() - playAt));
  if (wait > 30) { setTimeout(() => onTurnDone(report), wait); playAt = 0; return; }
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
  if (reps.length) showLetters(reps);
  else afterLetters();
}

// ---------------------------------------------------------------- letters
function letterHtml(r, i) {
  const adv = ADVISOR[r.who] || { fa: r.who || 'دربار', icon: 'scroll' };
  const where = r.cityId || r.armyId;
  return `<button type="button" class="letter tone-${toneOf(r.tone)}" data-i="${i}" style="--i:${i}">
    <span class="medal">${ic(adv.icon)}</span>
    <span class="lt"><small>${esc(adv.fa)}${adv.role ? ` · ${esc(adv.role)}` : ''}</small>${r.title ? `<b>${esc(r.title)}</b>` : ''}<span>${esc(r.text || '')}</span></span>
    ${where ? `<span class="go">${ic('eye')}</span>` : ''}</button>`;
}
let current = [];
function showLetters(reps) {
  current = reps;
  const s = st();
  stack.innerHTML = `<div class="lhead"><span>${ic('scroll')}<b>عریضه‌های ${esc(dateFa(s && s.date))}</b></span>
    <button type="button" class="seal small" data-a="read" data-coach="read">${ic('check')}<span>خواندم</span></button></div>
    <div class="lbody">${reps.map(letterHtml).join('')}</div>`;
  stack.hidden = false; stack.classList.remove('in'); requestAnimationFrame(() => stack.classList.add('in'));
  pushLayer('letters', () => hideLetters());
  sfx(reps.some(r => r.tone === 'bad') ? 'bad' : 'page');
  ctx.layout();
}
function hideLetters(silent) {
  if (stack.hidden) return;
  stack.hidden = true; stack.classList.remove('in'); removeLayer('letters');
  ctx.layout();
  if (!silent) { ctx.coachEvent('read'); afterLetters(); }
}
function onStackClick(e) {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.a === 'read') { sfx('tap'); hideLetters(); return; }
  if (b.dataset.i != null) {
    const r = current[+b.dataset.i]; if (!r) return;
    sfx('tap');
    hideLetters();
    if (r.cityId) { app.select('city', r.cityId); ctx.focus('city', r.cityId); }
    else if (r.armyId && st() && st().armies[r.armyId]) { app.select('army', r.armyId); ctx.focus('army', r.armyId); }
  }
}

// ---------------------------------------------------------------- decision, then the end
function afterLetters() {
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
    <div class="body"><p class="dtext">${esc(dec.text || '')}</p>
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
    onClick: (e, el, api) => {
      const b = e.target.closest('button'); if (!b) return;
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
  toast('اگر تا پایان ماه تصمیمی نگیری، راه کم‌خطرتر برگزیده می‌شود.', 'info', 4200);
}
export function refreshDecisionChip() {
  if (decChip.hidden) return;
  if (!sim('pendingDecision')) decChip.hidden = true;
}
