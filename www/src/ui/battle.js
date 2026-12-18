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
  if (result) { show(); render(); return; }          // a result card not yet closed
  const b = battlePending();
  if (!b) { finish(); return; }
  B = b;
  show();
  if (announced !== String(b.id)) {
    announced = String(b.id); lastLine = '';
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
export function refreshBattleChip() {
  if (!chip) return;
  if (!(battlePending() || result) || !S.hidden) { chip.hidden = true; return; }
  chip.innerHTML = `${ic('swords')}<span>نبرد در پیش است · نقشهٔ نبرد</span>`;
  chip.hidden = false;
}
export function resetBattle() {
  if (!S) return;
  S.hidden = true; chip.hidden = true; S.classList.remove('locked'); removeLayer('battle');
  B = null; onDone = null; announced = ''; lastLine = ''; result = null; locked = false;
}

// ---------------------------------------------------------------- drawing
const mWord = m => (m >= 60 ? 'استوار' : m >= 30 ? 'لرزان' : 'در آستانهٔ شکست');
const mTone = m => (m >= 60 ? 'good' : m >= 30 ? 'warn' : 'bad');
// the sim gives walls as a strength factor (1 = none; a town's walls 2-3, less as our guns breach them)
const wallsFa = w => (!(+w > 1.05) ? '' : w < 1.75 ? 'باروی رخنه‌خورده' : w < 2.25 ? 'باروی سست' : w < 2.75 ? 'باروی محکم' : 'باروی بسیار محکم');
// one line per force: banner, name, men by arm (the army panel's glyphs), morale in words and a bar
function force(f, side, mine, walls) {
  if (!f) return '';
  const est = f.estimate ? '~' : '';
  const arms = [['inf', f.inf], ['cav', f.cav], ['art', f.art]].filter(([, v]) => v > 0)
    .map(([u, v]) => `<span>${ic(u)}${est}${n(v)}</span>`).join('');
  const m = Math.max(0, Math.min(100, +f.morale || 0));
  return `<div class="force">
    <span class="fn">${banner(side || 'rebel')}<b>${esc(f.name || (mine ? 'سپاه ما' : 'دشمن'))}</b>${f.estimate ? '<span class="tag">برآورد</span>' : ''}</span>
    <span class="arms">${arms || `<span>${n(f.men || 0)} نفر</span>`}${wallsFa(walls) ? `<span class="walls">${ic('city')}${wallsFa(walls)}</span>` : ''}</span>
    <span class="fm"><small>روحیه ${mWord(m)}</small>${meter(m / 100, mTone(m))}</span></div>`;
}
const moraleFa = d => (d == null || isNaN(d) ? '' : d <= -20 ? 'سخت افتاد' : d <= -8 ? 'افتاد' : d < 0 ? 'کمی افتاد' : d > 0 ? 'بالا رفت' : 'بر جا ماند');
// the round in one line (two short rows): both orders; then losses and how morale moved, in words
function roundLine(rd, prev, full) {
  if (!rd) return '';
  const what = `دور ${n(rd.round)}: «${ORDER_FA[rd.ours] || ''}» در برابر «${ORDER_FA[rd.theirs] || ''}»`;
  const parts = [`کشته: ما ${n(rd.lossOurs || 0)}، آنها ${n(rd.lossTheirs || 0)}`];
  if (prev && rd.moraleOurs != null && prev.ours != null) {
    const dO = rd.moraleOurs - prev.ours, dT = rd.moraleTheirs - prev.theirs;
    if (dT <= -8 || dO > -8) parts.push(`روحیهٔ آنها ${moraleFa(dT)}`);
    if (dO <= -8) parts.push(`روحیهٔ ما ${moraleFa(dO)}`);
  }
  // the sim's own sentence names both orders; in the log it replaces ours
  if (full && rd.text) return `<b>دور ${n(rd.round)}:</b> ${esc(rd.text)}<small>${parts.join(' · ')}</small>`;
  return `<b>${esc(what)}</b><small>${parts.join(' · ')}</small>`;
}
// morale before each logged round (the first from the battle's opening values)
function withPrev(log, start) {
  let p = start;
  return log.map(rd => { const line = roundLine(rd, p, true); if (rd.moraleOurs != null) p = { ours: rd.moraleOurs, theirs: rd.moraleTheirs }; return line; });
}
let startMorale = null;       // morale when the battle opened, for the words of the first round
function render() {
  const b = B || (result && result.before);
  if (!b) return;
  const rounds = b.maxRounds || 3;
  const orders = arr(b.orders);
  const auto = orders.find(o => o.id === 'auto') || { id: 'auto', ok: true };
  const autoBtn = result ? '' : `<button type="button" class="hbtn" data-order="auto"${auto.ok === false ? ` aria-disabled="true" data-why="${esc(auto.reason || 'اکنون ممکن نیست.')}"` : ''}>${ic('seal')}<span>به سردار بسپار</span></button>`;
  head.innerHTML = `<span class="picon">${ic('swords')}</span><span class="ptitle"><b>${esc(b.title || 'نقشهٔ نبرد')}</b>
    <small>${esc(KIND_FA[b.kind] || '')}${result ? '' : ` · دور ${n(Math.min(b.round || 1, rounds))} از ${n(rounds)}`}</small></span>
    ${autoBtn}<button type="button" class="x" data-a="min" aria-label="کنار بگذار؛ نبرد می‌ماند">${ic('close')}</button>`;
  if (result) { const fresh = !body.querySelector('.bresult'); body.innerHTML = resultHtml(); if (fresh) body.scrollTop = 0; return; }
  if (!startMorale || startMorale.id !== b.id) startMorale = { id: b.id, ours: b.ours ? +b.ours.morale : null, theirs: b.theirs ? +b.theirs.morale : null };
  const main = orders.filter(o => o.id !== 'withdraw' && o.id !== 'auto');
  const wd = orders.find(o => o.id === 'withdraw') || { id: 'withdraw', ok: true };
  const orderBtn = o => {
    const dis = o.ok === false;
    const tone = OUT_TONE[o.outlook] || 'info';
    const rec = b.recommend === o.id && !dis;
    return `<button type="button" class="order out-${tone}${rec ? ' rec' : ''}" data-order="${esc(o.id)}"${dis ? ` aria-disabled="true" data-why="${esc(o.reason || 'اکنون ممکن نیست.')}"` : ''}>
      <span class="ol"><b>${esc(o.label || ORDER_FA[o.id] || o.id)}</b>${o.outlook && !dis ? `<i>${OUT_FA[o.outlook] || ''}</i>` : ''}</span>
      <small>${esc(dis ? (o.reason || '') : (o.desc || ''))}</small>${rec ? '<em>پیشنهاد سردار</em>' : ''}</button>`;
  };
  const log = arr(b.log);
  const lines = withPrev(log, startMorale);
  body.innerHTML = `<div class="forces">${force(b.ours, 'gov', true, b.kind === 'defence' ? b.walls : 0)}${force(b.theirs, b.theirs && b.theirs.side, false, b.kind === 'assault' || b.kind === 'sortie' ? b.walls : 0)}</div>
    ${b.scout && b.scout.text ? `<p class="bnote scout">${ic('eye')}<span>${esc(b.scout.text)}</span></p>` : ''}
    <div class="orders">${main.map(orderBtn).join('')}</div>
    ${locked ? `<p class="bround live">${ic('swords')}<span>دور ${n(b.round || 1)} در جریان است…</span></p>` : log.length ? `<p class="bround">${ic('flag')}<span>${roundLine(log[log.length - 1], log.length > 1 ? { ours: log[log.length - 2].moraleOurs, theirs: log[log.length - 2].moraleTheirs } : startMorale)}</span></p>` : ''}
    <div class="bsec"><button type="button" class="ghost small" data-order="withdraw"${wd.ok === false ? ` aria-disabled="true" data-why="${esc(wd.reason || 'اکنون ممکن نیست.')}"` : ''}>${ic('back')}<span>عقب‌نشینی</span></button>
      ${wd.ok === false && wd.reason ? `<small class="why">${esc(wd.reason)}</small>` : ''}</div>
    ${b.intro ? `<p class="bintro">${esc(b.intro)}</p>` : ''}
    ${lines.length > 1 ? `<ul class="blog">${lines.slice(0, -1).map(l => `<li>${l}</li>`).join('')}</ul>` : ''}`;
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
function onClick(e) {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.a === 'min') { sfx('tap'); minimize(); return; }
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
    if (rd && !r.done) toast(`دور ${n(rd.round)}: کشته، ما ${n(rd.lossOurs || 0)} و آنها ${n(rd.lossTheirs || 0)}.`, 'info', 3200);
    if (r.done || !battlePending()) {
      result = { r, before, rounds };
      sfx(r.result && r.result.winner === 'gov' ? 'win' : 'setback');
    } else B = battlePending();
    if (S.hidden) refreshBattleChip(); else render();
    ctx.refreshHud();
  }, Math.max(1, rounds.length) * dur);
}
