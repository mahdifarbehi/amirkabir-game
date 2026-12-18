// «نقشه نبرد»: a playable battle (docs/DESIGN.md section 8). A paper sheet on the right (a bottom sheet in
// portrait) that leaves the map visible: the two forces, the scout's line, the orders as seals,
// «به سردار بسپار» and «عقب‌نشینی». Each order plays one round; the map animates it from 'battle:round'.
// Defensive: if the sim has no pendingBattle() yet, nothing here shows.
import { app, el, esc, n, arr, cityFa, meter } from './util.js';
import { ic } from './icons.js';
import { banner } from './place.js';
import { toast, pushLayer, removeLayer } from './layers.js';
import { sfx } from '../audio.js';

const KIND_FA = { field: 'نبرد در دشت', assault: 'یورش به شهر', sortie: 'پادگان بیرون تاخته است', defence: 'دفاع از شهر' };
const ORDER_FA = { push: 'پیشروی پیاده', flank: 'دور زدن با سواره', guns: 'آتش توپخانه', hold: 'سنگر گرفتن', withdraw: 'عقب‌نشینی', auto: 'به سردار بسپار' };
const OUT_FA = { good: 'بخت خوب', even: 'برابر', poor: 'دشوار' };
const OUT_TONE = { good: 'good', even: 'warn', poor: 'bad' };

let ctx, S, head, body, chip;
let B = null;                 // the pending battle on show
let onDone = null;            // the rest of the month-end flow, run when no battle is left
let locked = false, lastLine = '', announced = '', result = null;

export function initBattle(game, c) {
  ctx = c;
  S = el('aside', 'ui-battle paper');
  S.hidden = true;
  S.innerHTML = '<div class="illum"></div><div class="bhead"></div><div class="bbody"></div>';
  head = S.querySelector('.bhead'); body = S.querySelector('.bbody');
  chip = el('button', 'ui-battlechip');
  chip.type = 'button'; chip.hidden = true;
  game.append(S, chip);
  S.addEventListener('click', onClick);
  S.addEventListener('pointerdown', onHold);
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) S.addEventListener(ev, unhold);
  S.addEventListener('contextmenu', e => e.preventDefault());
  chip.addEventListener('click', () => { sfx('open'); openBattle(); });
}
export const battleEl = () => S;
export const battleOpen = () => !!S && !S.hidden;
export function minimizeBattle() { minimize(); }

// the sim's pending battle, or null (also when the sim does not offer battles yet)
export function battlePending() {
  const g = app.game;
  if (!g || typeof g.pendingBattle !== 'function') return null;
  try { return g.pendingBattle() || null; } catch (e) { console.warn('[ui] pendingBattle', e); return null; }
}

// Show the pending battle; when none is left, run `done` (the rest of the month-end flow).
export function openBattle(done) {
  if (done) onDone = done;
  // never over the month's letters: closing them runs the flow that opens the battle
  if (lettersUp()) { refreshBattleChip(); return; }
  if (result) { show(); render(); return; }          // a result card not yet closed
  const b = battlePending();
  if (!b) { finish(); return; }
  B = b;
  show();
  if (announced !== String(b.id)) {
    announced = String(b.id); lastLine = ''; help = false; setStatus(null);
    sfx('drum');
    app.emit('battle', b);
  }
  render();
  ctx.refreshHud();
}
function show() {
  if (S.hidden) {
    S.hidden = false; S.classList.remove('in'); requestAnimationFrame(() => S.classList.add('in'));
    pushLayer('battle', () => minimize());
  }
  chip.hidden = true;
  if (ctx.panel.isOpen()) ctx.panel.close();
  ctx.layout(); ctx.coach();
}
function minimize() {
  if (S.hidden) return;
  S.hidden = true; S.classList.remove('in'); removeLayer('battle');
  refreshBattleChip();
  ctx.layout(); ctx.coach();
}
function finish() {
  S.hidden = true; S.classList.remove('in'); removeLayer('battle');
  chip.hidden = true;
  ctx.layout(); ctx.coach(); ctx.refreshHud();
  const f = onDone; onDone = null;
  if (f) f();
}
// a battle waiting while its sheet is put away (or after loading) keeps a chip on screen
const lettersUp = () => { const l = document.querySelector('.ui-letters'); return !!(l && !l.hidden); };
export function refreshBattleChip() {
  if (!chip) return;
  if (!(battlePending() || result) || !S.hidden || lettersUp()) { chip.hidden = true; return; }
  chip.innerHTML = `${ic('swords')}<span>نبرد در پیش است · نقشهٔ نبرد</span>`;
  chip.hidden = false;
}
export function resetBattle() {
  if (!S) return;
  S.hidden = true; chip.hidden = true; S.classList.remove('locked'); removeLayer('battle');
  B = null; onDone = null; announced = ''; lastLine = ''; result = null; locked = false; help = false; status = null; clearTimeout(statusTimer);
}

// ---------------------------------------------------------------- drawing
// Everything that decides a round fits on a 800x360 phone without scrolling: two one-line forces, one
// status line (the scout, or for a moment the last round), the four orders as a 2x2 grid of seals, and
// «عقب‌نشینی» / «به سردار بسپار». An order's long description sits behind a long press or «؟».
const mTone = m => (m >= 60 ? 'good' : m >= 30 ? 'warn' : 'bad');
const mWord = m => (m >= 60 ? 'استوار' : m >= 30 ? 'لرزان' : 'در آستانهٔ شکست');
// the sim gives walls as a strength factor (1 = none; a town's walls 2-3, less as our guns breach them)
const wallsFa = w => (!(+w > 1.05) ? '' : w < 1.75 ? 'باروی رخنه‌خورده' : w < 2.25 ? 'باروی سست' : w < 2.75 ? 'باروی محکم' : 'باروی بسیار محکم');
const firstClause = t => String(t || '').split(/[؛.]/)[0].trim();
// what an order beats, in a few words, read from the sim's own sentence so it cannot go stale
// («... در برابر توپ کارساز است ...» -> «کارساز برابر توپ»); else the sentence's first clause
function shortOf(desc) {
  const m = String(desc || '').match(/در برابر\s+([^؛.]+?)\s+کارساز/);
  return m ? `کارساز برابر ${m[1].trim()}` : firstClause(desc);
}
let help = false;             // «؟»: show every order's full description
let status = null;            // { html, tone } shown instead of the scout for a moment
let statusTimer = 0;

// one line per force: banner, name, men by arm (the army panel's glyphs), a morale bar
function force(f, side, mine) {
  if (!f) return '';
  const est = f.estimate ? '~' : '';
  const arms = [['inf', f.inf, 'پیاده'], ['cav', f.cav, 'سواره'], ['art', f.art, 'توپ']].filter(([, v]) => v > 0)
    .map(([u, v, w]) => `<span aria-label="${w}">${ic(u)}${est}${n(v)}</span>`).join('');
  const m = Math.max(0, Math.min(100, +f.morale || 0));
  return `<div class="force">${banner(side || 'rebel')}<b>${esc(f.name || (mine ? 'سپاه ما' : 'دشمن'))}</b>${f.estimate ? '<span class="tag">برآورد</span>' : ''}
    <span class="arms">${arms || `<span>${n(f.men || 0)} نفر</span>`}</span>
    <span class="fm" aria-label="روحیه ${mWord(m)}">${meter(m / 100, mTone(m))}</span></div>`;
}
const moraleFa = d => (d == null || isNaN(d) ? '' : d <= -20 ? 'سخت افتاد' : d <= -8 ? 'افتاد' : d < 0 ? 'کمی افتاد' : d > 0 ? 'بالا رفت' : 'بر جا ماند');
// a round for the log: the sim's sentence (it names both orders), then losses and how morale moved
function roundLine(rd, prev) {
  if (!rd) return '';
  const parts = [`کشته: ما ${n(rd.lossOurs || 0)}، آنها ${n(rd.lossTheirs || 0)}`];
  if (prev && rd.moraleOurs != null && prev.ours != null) {
    const dO = rd.moraleOurs - prev.ours, dT = rd.moraleTheirs - prev.theirs;
    if (dT <= -8 || dO > -8) parts.push(`روحیهٔ آنها ${moraleFa(dT)}`);
    if (dO <= -8) parts.push(`روحیهٔ ما ${moraleFa(dO)}`);
  }
  const what = rd.text || `«${ORDER_FA[rd.ours] || ''}» در برابر «${ORDER_FA[rd.theirs] || ''}»`;
  return `<b>دور ${n(rd.round)}:</b> ${esc(what)}<small>${parts.join(' · ')}</small>`;
}
// the same round in one short line, for the status line
const roundShort = rd => `دور ${n(rd.round)}: «${ORDER_FA[rd.ours] || ''}» برابر «${ORDER_FA[rd.theirs] || ''}» · کشته ما ${n(rd.lossOurs || 0)}، آنها ${n(rd.lossTheirs || 0)}`;
function withPrev(log, start) {
  let p = start;
  return log.map(rd => { const line = roundLine(rd, p); if (rd.moraleOurs != null) p = { ours: rd.moraleOurs, theirs: rd.moraleTheirs }; return line; });
}
function setStatus(html, tone, ms) {
  clearTimeout(statusTimer);
  status = html ? { html, tone } : null;
  drawStatus();
  if (html && ms) statusTimer = setTimeout(() => { status = null; drawStatus(); }, ms);
}
function statusHtml(b) {
  if (locked) return `<span class="st live">${ic('swords')}<span>دور ${n(b.round || 1)} در جریان است…</span></span>`;
  if (status) return `<span class="st ${status.tone || ''}" data-a="status">${status.html}</span>`;
  const sc = b.scout && b.scout.text;
  return sc ? `<span class="st scout" data-a="scout" role="button" tabindex="0">${ic('eye')}<span>${esc(firstClause(sc))}</span></span>` : '<span class="st"></span>';
}
function drawStatus() {
  const row = body && body.querySelector('.bstat .st');
  const b = B;
  if (!row || !b) return;
  row.outerHTML = statusHtml(b);
}
let startMorale = null;       // morale when the battle opened, for the words of the first round
function render() {
  const b = B || (result && result.before);
  if (!b) return;
  const rounds = b.maxRounds || 3;
  const orders = arr(b.orders);
  const auto = orders.find(o => o.id === 'auto') || { id: 'auto', ok: true };
  const wf = wallsFa(b.walls);
  head.innerHTML = `<span class="picon">${ic('swords')}</span><span class="ptitle"><b>${esc(b.title || 'نقشهٔ نبرد')}</b>
    <small>${result ? esc(KIND_FA[b.kind] || '') : `دور ${n(Math.min(b.round || 1, rounds))} از ${n(rounds)} · ${esc(KIND_FA[b.kind] || '')}${wf ? ` · ${wf}` : ''}`}</small></span>
    ${result ? '' : `<button type="button" class="qhelp${help ? ' on' : ''}" data-a="help" aria-pressed="${help}" aria-label="شرح فرمان‌ها">؟</button>
      <button type="button" class="hbtn" data-order="auto"${auto.ok === false ? ` aria-disabled="true" data-why="${esc(auto.reason || 'اکنون ممکن نیست.')}"` : ''}>${ic('seal')}<span>به سردار بسپار</span></button>`}
    <button type="button" class="x" data-a="min" aria-label="کنار بگذارید؛ نبرد می‌ماند">${ic('close')}</button>`;
  if (result) { const fresh = !body.querySelector('.bresult'); body.innerHTML = resultHtml(); if (fresh) body.scrollTop = 0; return; }
  if (!startMorale || startMorale.id !== b.id) startMorale = { id: b.id, ours: b.ours ? +b.ours.morale : null, theirs: b.theirs ? +b.theirs.morale : null };
  const main = orders.filter(o => o.id !== 'withdraw' && o.id !== 'auto');
  const wd = orders.find(o => o.id === 'withdraw') || { id: 'withdraw', ok: true };
  const dis = o => (o.ok === false ? ` aria-disabled="true" data-why="${esc(o.reason || 'اکنون ممکن نیست.')}"` : '');
  const orderBtn = o => {
    const off = o.ok === false;
    const tone = OUT_TONE[o.outlook] || 'info';
    const rec = b.recommend === o.id && !off;
    const line = off ? (o.reason || '') : help ? (o.desc || '') : shortOf(o.desc);
    return `<button type="button" class="order out-${tone}${rec ? ' rec' : ''}" data-order="${esc(o.id)}"${dis(o)}>
      <span class="ol"><b>${esc(o.label || ORDER_FA[o.id] || o.id)}</b>${o.outlook && !off ? `<i>${OUT_FA[o.outlook] || ''}</i>` : ''}</span>
      <small>${esc(line)}</small>${rec ? '<em>پیشنهاد سردار</em>' : ''}</button>`;
  };
  const log = arr(b.log);
  const lines = withPrev(log, startMorale);
  body.classList.toggle('helpon', help);
  body.innerHTML = `<div class="forces">${force(b.ours, 'gov', true)}${force(b.theirs, b.theirs && b.theirs.side, false)}</div>
    <div class="bstat">${statusHtml(b)}
      <button type="button" class="ghost tiny" data-order="withdraw"${dis(wd)}>${ic('back')}<span>عقب‌نشینی</span></button></div>
    <div class="orders">${main.map(orderBtn).join('')}</div>
    ${b.intro ? `<p class="bintro">${esc(b.intro)}</p>` : ''}
    ${b.scout && b.scout.text ? `<p class="bnote">${ic('eye')}<span>${esc(b.scout.text)}</span></p>` : ''}
    ${lines.length ? `<ul class="blog">${lines.map(l => `<li>${l}</li>`).join('')}</ul>` : ''}`;
}
function resultHtml() {
  const { r, before, rounds } = result;
  const res = r.result || {};
  const win = res.winner === 'gov', draw = res.winner === 'draw' || !res.winner;
  const title = win ? 'پیروزی' : draw ? 'نبرد بی‌نتیجه ماند' : 'این بار عقب نشستیم';
  const lines = [];
  if (res.captured) lines.push(`${ic('flag')}<span>${esc(cityFa(res.captured))} گشوده شد.</span>`);
  if (res.retreatTo) lines.push(`${ic('back')}<span>سپاه به ${esc(cityFa(res.retreatTo))} بازگشت.</span>`);
  const log = withPrev([...arr(before.log), ...arr(rounds)], startMorale);
  const more = !win && !draw ? '<p class="mute">سپاه هنوز هست. با سرباز تازه و آذوقهٔ بس، دوباره می‌شود رفت.</p>' : '';
  return `<div class="bresult tone-${win ? 'good' : draw ? 'info' : 'warn'}">
      <div class="medal big">${ic(win ? 'sun' : draw ? 'hourglass' : 'flag')}</div>
      <h2>${title}</h2>${res.text ? `<p>${esc(res.text)}</p>` : ''}${res.detail ? `<p class="mute">${esc(res.detail)}</p>` : ''}
      ${lines.map(l => `<p class="bnote">${l}</p>`).join('')}${more}
      <button type="button" class="seal wide" data-a="done">${ic('seal')}<span>باشد</span></button>
      ${log.length ? `<ul class="blog">${log.map(l => `<li>${l}</li>`).join('')}</ul>` : ''}</div>`;
}

// ---------------------------------------------------------------- orders
let held = false, holdTimer = 0;
function onHold(e) {
  const o = e.target.closest('[data-order]'); if (!o || locked) return;
  clearTimeout(holdTimer);
  holdTimer = setTimeout(() => {
    const x = arr(B && B.orders).find(y => y.id === o.dataset.order);
    if (!x) return;
    held = true; sfx('page');
    setStatus(`${ic('info')}<span><b>${esc(x.label || '')}:</b> ${esc(x.ok === false ? x.reason || '' : x.desc || '')}</span>`, 'help', 6000);
  }, 480);
}
const unhold = () => clearTimeout(holdTimer);
function onClick(e) {
  if (held) { held = false; return; }               // a long press shows the description, it does not order
  const t = e.target.closest('[data-a="scout"], [data-a="status"]');
  if (t) { sfx('tap'); if (t.dataset.a === 'scout' && B && B.scout) setStatus(`${ic('eye')}<span>${esc(B.scout.text)}</span>`, 'scout full', 7000); else setStatus(null); return; }
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.a === 'min') { sfx('tap'); minimize(); return; }
  if (b.dataset.a === 'help') { sfx('tap'); help = !help; render(); return; }
  if (b.dataset.a === 'done') {
    sfx('tap');
    result = null; B = null; lastLine = '';
    app.emit('battle', null);
    openBattle();                                   // the next queued battle, or the rest of the flow
    return;
  }
  if (b.getAttribute('aria-disabled') === 'true') { toast(b.dataset.why || '', 'warn'); sfx('tap'); return; }
  if (b.dataset.order) choose(b.dataset.order);
}
function choose(order) {
  if (locked || !B) return;
  const before = B;
  const r = app.act({ t: 'battle', order });
  if (!r || !r.ok) return;                           // app.act has already said why
  const rounds = arr(r.rounds).length ? arr(r.rounds) : r.round ? [r.round] : [];
  const dur = +app.settings.speed === 2 ? 600 : 1200;
  locked = true; S.classList.add('locked'); render();
  rounds.forEach((rd, i) => setTimeout(() => {
    const last = i === rounds.length - 1;
    app.emit('battle:round', { at: before.at, kind: before.kind, round: rd.round, ours: rd.ours, theirs: rd.theirs,
      lossOurs: rd.lossOurs, lossTheirs: rd.lossTheirs, done: !!(r.done && last), result: last ? r.result || null : null });
    sfx('clash');
  }, i * dur));
  setTimeout(() => {
    locked = false; S.classList.remove('locked');
    const rd = rounds[rounds.length - 1];
    if (r.done || !battlePending()) {
      result = { r, before, rounds };
      sfx(r.result && r.result.winner === 'gov' ? 'win' : 'setback');
    } else B = battlePending();
    status = null;
    if (S.hidden) refreshBattleChip(); else render();
    if (rd && !result) setStatus(`${ic('flag')}<span>${esc(roundShort(rd))}</span>`, 'round', 4500);
    ctx.refreshHud();
  }, Math.max(1, rounds.length) * dur);
}
