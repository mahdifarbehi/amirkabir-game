// Top bar (five values), objective chip, bottom navigation and the gold "ماه بعد" button.
import { app, el, esc, n, sn, sim, can, st, arr, dateFa, monthFa, cityFa, maxTurns, meter, trustTone, faDigits, BUILD_ORDER, D } from './util.js';
import { ic } from './icons.js';
import { popover, closePop, toast } from './layers.js';
import { sfx } from '../audio.js';
import { suggestHtml, runAction, pointNext } from './panel.js';
import { showDecision } from './turn.js';
import { battlePending, openBattle } from './battle.js';

let top, obj, bottom, ctx;
const NAV = [
  { id: 'court', fa: 'دربار', icon: 'court' },
  { id: 'cities', fa: 'شهرها', icon: 'city' },
  { id: 'armies', fa: 'سپاه', icon: 'army' },
  { id: 'reforms', fa: 'اصلاحات', icon: 'reform' },
  { id: 'settings', fa: 'تنظیمات', icon: 'gear' },
];

export function initHud(game, c) {
  ctx = c;
  top = el('header', 'ui-top bar');
  obj = el('button', 'ui-obj');
  obj.type = 'button';
  obj.dataset.popAnchor = '1';
  obj.dataset.coach = 'objective';
  bottom = el('footer', 'ui-bottom bar');
  bottom.innerHTML = `<nav>${NAV.map(t => `<button type="button" class="nav" data-tab="${t.id}" data-coach="nav-${t.id}">${ic(t.icon)}<span>${t.fa}</span><i class="dot" hidden></i></button>`).join('')}</nav>
    <button type="button" class="next" data-coach="next">${ic('next')}<span>ماه بعد</span><b class="badge" hidden></b></button>`;
  game.append(top, obj, bottom);

  top.addEventListener('click', e => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    sfx('open'); showBreakdown(b.dataset.k, b);
  });
  obj.addEventListener('click', () => { sfx('open'); showObjective(); });
  bottom.addEventListener('click', e => {
    const t = e.target.closest('[data-tab]');
    if (t) { sfx('tap'); ctx.panel.toggleTab(t.dataset.tab); return; }
    const nx = e.target.closest('.next');
    if (nx) {
      if (nx.getAttribute('aria-disabled') === 'true') { toast(nx.dataset.why || '', 'warn'); if (!app.busy && battlePending()) openBattle(); else if (!app.busy && sim('pendingDecision')) showDecision(); return; }
      ctx.endTurn();
    }
  });
}

// ---------------- top bar ----------------
function item(k, icon, label, value, extra = '', cls = '') {
  return `<button type="button" class="stat ${cls}" data-k="${k}" data-pop-anchor="1">${ic(icon)}<span class="sv"><small>${label}</small><b><span class="v">${value}</span>${extra}</b></span></button>`;
}
let lastVals = null;
export function renderHud() {
  const s = st(); if (!s || !top) return;
  const e = sim('economy') || {};
  const gold = e.gold != null ? e.gold : s.gold;
  const grain = e.grain != null ? e.grain : s.grain;
  const soldiers = e.soldiers != null ? e.soldiers : arr(s.armies).filter(a => a.side === 'gov').reduce((t, a) => t + (a.inf || 0) + (a.cav || 0), 0);
  const trust = Math.max(0, Math.min(100, +s.trust || 0));
  const goldLow = e.goldNet < 0 && gold + e.goldNet * 3 < 0;
  const grainLow = (e.grainNet < 0 && grain + e.grainNet * 3 < 0) || (e.grainCap && grain >= e.grainCap * 0.98 && e.grainNet > 0);
  const tt = trustTone(trust);
  top.innerHTML =
    item('date', 'calendar', 'تاریخ', esc(dateFa(s.date))) +
    item('gold', 'coins', 'خزانه', n(gold), sn(e.goldNet), goldLow ? 'low' : '') +
    item('grain', 'wheat', 'غله', n(grain), sn(e.grainNet), grainLow ? 'low' : '') +
    item('army', 'army', 'سپاه', n(soldiers)) +
    `<button type="button" class="stat trust ${tt}" data-k="trust" data-pop-anchor="1">${ic('sun')}<span class="sv"><small>اعتماد شاه</small>${meter(trust / 100, tt)}</span></button>`;
  // a small pulse on values that changed (the reward of an action is visible)
  const now = { gold: Math.round(gold), grain: Math.round(grain), army: Math.round(soldiers) };
  if (lastVals && lastVals.game === app.game) {
    for (const k of ['gold', 'grain', 'army']) {
      if (now[k] !== lastVals[k]) {
        const b = top.querySelector(`[data-k="${k}"]`);
        if (b) { b.classList.add(now[k] > lastVals[k] ? 'pulse-up' : 'pulse-down'); }
      }
    }
  }
  lastVals = { ...now, game: app.game };
  renderObjective();
  renderNav();
}

function fmtLines(lines, kind) {
  const L = lines.filter(l => !l.kind || l.kind === kind);
  if (!L.length) return '';
  return `<ul class="lines">${L.map(l => `<li><span>${esc(l.fa)}</span>${sn(l.amount)}</li>`).join('')}</ul>`;
}
function seasonLine(m) {
  if (!m) return '';
  const se = D.seasonOf ? D.seasonOf(m) : '';
  return { spring: 'بهار: کشتزارها برداشت عادی دارند.', summer: 'تابستان، فصل خرمن: برداشت دو برابر است.', autumn: 'پاییز: کشتزارها برداشت عادی دارند.', winter: 'زمستان: کشتزارها چیزی نمی‌دهند و سپاه کندتر راه می‌رود.' }[se] || '';
}
function showBreakdown(k, anchor) {
  const s = st(); if (!s) return;
  const e = sim('economy') || {};
  const lines = arr(e.lines);
  let h = '';
  if (k === 'date') {
    const turn = s.turn || 1;
    const T = maxTurns(); const left = T - turn;
    h = `<h3>${ic('calendar')} ${esc(dateFa(s.date))}</h3><p>ماه ${n(turn)} از ${n(T)}</p>${meter(turn / T, left < 6 ? 'warn' : '')}
      <p class="mute">${left > 0 ? `${n(left)} ماه فرصت داریم تا مشهد را پس بگیریم.` : 'این آخرین ماه فرصت ماست.'}</p>
      <p class="mute">${seasonLine(s.date && s.date.m)}</p>`;
  } else if (k === 'gold') {
    h = `<h3>${ic('coins')} خزانه: ${n(e.gold != null ? e.gold : s.gold)} تومان</h3>
      ${fmtLines(lines, 'gold')}
      <div class="tot"><span>هر ماه</span>${sn(e.goldNet)}</div>
      ${e.goldNet < 0 ? `<p class="warn">${ic('warn')} خزانه هر ماه کم می‌شود. بازار بیشتر درآمد می‌آورد.</p>` : ''}`;
  } else if (k === 'grain') {
    const cap = e.grainCap, g = e.grain != null ? e.grain : s.grain;
    h = `<h3>${ic('wheat')} غله: ${n(g)} خروار</h3>
      ${cap ? `<p>جای انبارها: ${n(cap)} خروار</p>${meter(g / cap, g / cap > 0.95 ? 'warn' : '')}` : ''}
      ${fmtLines(lines, 'grain')}
      <div class="tot"><span>هر ماه</span>${sn(e.grainNet)}</div>
      ${cap && g >= cap * 0.95 && e.grainNet > 0 ? `<p class="warn">${ic('warn')} انبارها پُرند و غلهٔ اضافه هدر می‌رود. انبار غله بسازید یا ارتقا دهید.</p>` : ''}
      ${e.grainNet < 0 ? `<p class="warn">${ic('warn')} غله هر ماه کم می‌شود. کشتزار بیشتر غله می‌دهد.</p>` : ''}
      <p class="mute">${seasonLine(s.date && s.date.m)}</p>`;
  } else if (k === 'army') {
    const armies = arr(s.armies).filter(a => a.side === 'gov');
    h = `<h3>${ic('army')} سپاه دولت</h3>` + (armies.length ? `<ul class="lines">${armies.map(a => `<li><span>${esc(a.name || 'سپاه')} · ${esc(cityFa(a.at))}</span><b>${n((a.inf || 0) + (a.cav || 0))} نفر${a.art ? ' · ' + n(a.art) + ' توپ' : ''}</b></li>`).join('')}</ul>` : '<p class="mute">هنوز سپاهی نداریم. در سربازخانهٔ تهران سرباز بگیرید.</p>')
      + `<button type="button" class="link" data-go="armies">${ic('army')} فهرست سپاه</button>`;
  } else if (k === 'trust') {
    const t = Math.round(+s.trust || 0), tt = trustTone(t);
    h = `<h3>${ic('sun')} اعتماد شاه: <span class="tone-${tt}">${t >= 55 ? 'استوار' : t >= 30 ? 'نگران' : 'سست'}</span></h3>${meter(t / 100, tt)}
      <p>${n(t)} از ۱۰۰. وزیر تا وقتی بر سر کار است که شاه به او اعتماد دارد.</p>
      <p class="mute">بالا می‌برد: پس گرفتن شهرها، بیعت خان‌ها، اصلاحات.<br>پایین می‌آورد: شکست، از دست دادن شهر، حقوق عقب‌افتاده، گرسنگی، و ماه‌هایی که مشهد در دست سالار می‌ماند.</p>`;
  }
  popover(anchor, h, (ev) => { const g = ev.target.closest('[data-go]'); if (g) { closePop(); ctx.panel.openTab(g.dataset.go); } });
}

// ---------------- objective ----------------
export function objectiveCity(o) {
  if (!o) return null;
  if (o.cityId) return o.cityId;
  if (o.city) return o.city;
  const id = String(o.id || '');
  const map = { treasury: 'tehran', balance: 'tehran', money: 'tehran', army: 'tehran', raise: 'tehran', grain: 'tehran', food: 'tehran', shahrud: 'shahrud', base: 'shahrud', khorasan: 'sabzevar', enter: 'sabzevar', isolate: 'nishapur', mashhad: 'mashhad', take: 'mashhad' };
  for (const k in map) if (id.includes(k)) return map[k];
  return null;
}
function renderObjective() {
  const o = sim('objective');
  if (!o || !o.title) { obj.hidden = true; return; }
  obj.hidden = false;
  const p = Math.max(0, Math.min(1, +o.progress || 0));
  obj.innerHTML = `<span class="medal">${ic('flag')}</span><span class="ot"><small>هدف کنونی</small><b>${esc(o.title)}</b>${meter(p, 'gold')}</span>${ic('back', 'chev')}`;
}
export function showObjective(anchor) {
  const o = sim('objective'); if (!o) return;
  const city = objectiveCity(o);
  const bl = arr(o.blockers);
  const h = `<h3>${ic('flag')} ${esc(o.title || '')}</h3>
    ${meter(+o.progress || 0, 'gold')}
    ${o.why ? `<p class="owhy clamp" data-a="expand-why">${esc(o.why)}</p>` : ''}
    ${suggestHtml(o, 3)}
    ${bl.length ? `<h4>چه چیزی مانده است</h4><ul class="blockers">${bl.map(b => `<li>${ic('dot')}<span>${esc(b)}</span></li>`).join('')}</ul>` : ''}
    <div class="row">${city ? `<button type="button" class="ghost small" data-show="${esc(city)}">${ic('eye')}<span>نشانم بده</span></button>` : ''}
    <button type="button" class="link" data-go="court">${ic('court')} دربار</button></div>`;
  popover(anchor || obj, h, ev => {
    const ex = ev.target.closest('.owhy.clamp'); if (ex) { ex.classList.remove('clamp'); return; }
    const dis = ev.target.closest('[aria-disabled="true"]');
    if (dis) { toast(dis.dataset.why || '', 'warn'); return; }
    const d = ev.target.closest('[data-a="do"]');
    if (d) { let x = null; try { x = JSON.parse(d.dataset.act); } catch (err) { x = null; } closePop(); ctx.coachEvent('suggest'); runAction(x); return; }
    if (ev.target.closest('[data-a="point-next"]')) { closePop(); sfx('tap'); pointNext(); return; }
    const sh = ev.target.closest('[data-show]');
    if (sh) { closePop(); sfx('tap'); ctx.showCity(sh.dataset.show); return; }
    const g = ev.target.closest('[data-go]'); if (g) { closePop(); ctx.panel.openTab(g.dataset.go); }
  });
}

// ---------------- bottom nav ----------------
// idle opportunities: held cities with nothing under construction where some building is affordable now
export function idleCities() {
  const s = st(); if (!s) return [];
  const out = [];
  for (const c of arr(s.cities)) {
    if (c.owner !== 'gov' || c.build) continue;
    if (BUILD_ORDER.some(b => can({ t: 'build', city: c.id, b }).ok)) out.push(c.id);
  }
  return out;
}
function renderNav() {
  const s = st(); if (!s) return;
  const idle = idleCities();
  const badge = bottom.querySelector('.badge');
  badge.hidden = !idle.length || app.busy; badge.textContent = faDigits(idle.length);
  const nx = bottom.querySelector('.next');
  const bt = !app.busy && !s.over && battlePending();
  const dec = !app.busy && !s.over && !bt && sim('pendingDecision');
  const why = app.busy ? 'ماه در حال گذر است.' : s.over ? 'این بازی به پایان رسیده است.'
    : bt ? `نخست نبرد ${bt.at ? cityFa(bt.at) : 'پیش رو'} را به پایان ببرید؛ «نقشهٔ نبرد» باز شد.`
      : dec ? `نخست دربارهٔ «${dec.title || 'نامهٔ دربار'}» تصمیم بگیرید.` : '';
  if (why) { nx.setAttribute('aria-disabled', 'true'); nx.dataset.why = why; } else { nx.removeAttribute('aria-disabled'); delete nx.dataset.why; }
  const adv = arr(sim('advice'));
  const dots = {
    court: adv.some(a => a.tone === 'bad' || a.tone === 'warn') ? 'warn' : '',
    cities: idle.length ? 'info' : '',
    armies: arr(s.armies).some(a => a.side === 'gov' && a.supplied === false) ? 'warn' : '',
  };
  for (const b of bottom.querySelectorAll('.nav')) {
    const d = b.querySelector('.dot'); const t = dots[b.dataset.tab];
    d.hidden = !t; d.className = 'dot ' + (t || '');
    b.classList.toggle('on', ctx.panel.currentTab() === b.dataset.tab);
  }
}
export function hudEls() { return { top, obj, bottom }; }
