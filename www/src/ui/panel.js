// The right-side contextual panel (a bottom sheet in portrait): navigation tabs and the selected place.
import { app, el, esc, n, sn, sim, can, st, arr, cityFa, cityData, meter, monthsFa, btn, D, ADVISOR, SIDE_FA, ODDS_FA, ODDS_TONE, toneOf, dateFa, trustTone, BUILD_ORDER } from './util.js';
import { ic } from './icons.js';
import { govCity, enemyCity, khanCity, armyPanel, roadPanel, placeTitle, cityKind, banner, costLine, costOf, rowState, letterHtml, minorHtml, remedyBtn, payWarn } from './place.js';
import { toast, sheet, closeSheet, confirmSheet, pushLayer, removeLayer } from './layers.js';
import { idleCities, showObjective, objectiveCity } from './hud.js';
import { battlePending, openBattle, battleOpen, minimizeBattle } from './battle.js';
import { almanacHtml, aboutTown } from './almanac.js';
import { sfx } from '../audio.js';

let P, head, body, ctx;
let mode = null;            // null | { kind:'tab', tab } | { kind:'sel', type, id } | { kind:'pick', army }
let courtTab = 'now', almTab = 'towns';
let flashB = null;
const TAB_TITLE = { court: ['court', 'دربار'], cities: ['city', 'شهرها'], armies: ['army', 'سپاه'], reforms: ['reform', 'اصلاحات'], settings: ['gear', 'تنظیمات'] };

export function initPanel(game, c) {
  ctx = c;
  P = el('aside', 'ui-panel paper');
  P.hidden = true;
  P.innerHTML = `<div class="illum"></div><div class="phead"></div><div class="pbody"></div>`;
  head = P.querySelector('.phead'); body = P.querySelector('.pbody');
  game.append(P);
  P.addEventListener('click', onClick);
  return api;
}

export const api = {
  toggleTab(tab) { if (mode && mode.kind === 'tab' && mode.tab === tab) close(); else openTab(tab); },
  openTab,
  currentTab: () => (mode && mode.kind === 'tab' ? mode.tab : null),
  showSel, close, render, isOpen: () => !P.hidden, el: () => P,
  mode: () => mode,
  startPick,
  flashBuilding(cityId, b) {
    if (!mode || mode.kind !== 'sel' || mode.type !== 'city' || mode.id !== cityId) showSel('city', cityId);
    flashB = b; render(); const card = body.querySelector(`[data-bcard="${b}"]`);
    if (card) { card.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  },
};

function openTab(tab) {
  if (app.pick) app.endPick();
  mode = { kind: 'tab', tab };
  if (tab === 'court') courtTab = courtTab || 'now';
  show(); render(true);
}
function showSel(type, id) {
  if (!type) { if (mode && mode.kind === 'sel') close(); return; }
  mode = { kind: 'sel', type, id };
  show(); render(true);
}
function show() {
  if (battleOpen()) minimizeBattle();          // the battle waits on its chip while the panel is used
  if (P.hidden) { P.hidden = false; P.classList.remove('in'); requestAnimationFrame(() => P.classList.add('in')); }
  pushLayer('panel', () => { close(true); });
  ctx.layout(); ctx.coach();
}
function close(fromBack) {
  if (mode && mode.kind === 'pick' && app.pick) app.endPick();
  mode = null; P.hidden = true; P.classList.remove('in');
  removeLayer('panel');
  if (app.sel && app.sel.type && !fromBack) { /* keep the map selection cleared too */ }
  if (app.sel && app.sel.type) { app.sel = { type: null, id: null }; app.emit('select', app.sel); }
  ctx.layout(); ctx.refreshHud();
}

// ------------------------------------------------------------------ render
function render(resetScroll) {
  if (!mode || P.hidden) return;
  const top = body.scrollTop;
  let t = { icon: '', title: '', sub: '' }, h = '';
  try {
    if (mode.kind === 'tab') {
      const [icn, title] = TAB_TITLE[mode.tab] || ['court', ''];
      t = { icon: ic(icn), title, sub: '' };
      h = { court: courtView, cities: citiesView, armies: armiesView, reforms: reformsView, settings: settingsView }[mode.tab]();
    } else if (mode.kind === 'pick') {
      t = { icon: ic('move'), title: 'مقصد را برگزینید', sub: (st().armies[mode.army] || {}).name || '' };
      h = pickView(mode.army);
    } else if (mode.type === 'city') {
      t = placeTitle('city', mode.id);
      const k = cityKind(mode.id);
      h = (k === 'gov' ? govCity(mode.id) : k === 'khan' ? khanCity(mode.id) : enemyCity(mode.id)) + aboutTown(mode.id, rowState.about === mode.id);
      if (k === 'gov') t.extra = app.cityView === mode.id
        ? `<button type="button" class="hbtn" data-a="leave">${ic('map')}<span>بازگشت به نقشه</span></button>`
        : `<button type="button" class="hbtn" data-a="enter" data-id="${esc(mode.id)}" data-coach="enter">${ic('eye')}<span>نمای نزدیک</span></button>`;
    } else if (mode.type === 'army') { t = placeTitle('army', mode.id); h = armyPanel(mode.id); }
    else if (mode.type === 'road') { t = placeTitle('road', mode.id); h = roadPanel(mode.id); }
  } catch (e) {
    console.error('[ui] panel render failed', e);
    h = `<p class="mute">این بخش اکنون در دسترس نیست.</p>`;
  }
  // «نبرد در پیش است» on the army and the town that fight, with the way back to the battle sheet
  const bt = mode.kind === 'sel' && battlePending();
  if (bt && ((mode.type === 'city' && bt.at === mode.id) || (mode.type === 'army' && bt.ours && bt.ours.army === mode.id))) {
    h = `<div class="battlebar">${ic('swords')}<span>نبرد در پیش است</span><button type="button" class="seal small" data-a="battle">نقشهٔ نبرد</button></div>` + h;
  }
  head.innerHTML = `<span class="picon">${t.icon}</span><span class="ptitle"><b>${esc(t.title)}</b>${t.sub ? `<small>${esc(t.sub)}</small>` : ''}</span>
    ${t.extra || ''}<button type="button" class="x" data-a="close" aria-label="بستن">${ic('close')}</button>`;
  body.innerHTML = h;
  if (flashB) { const c = body.querySelector(`[data-bcard="${flashB}"]`); if (c) c.classList.add('flash'); flashB = null; }
  body.scrollTop = resetScroll ? 0 : top;
}

// ------------------------------------------------------------------ tabs
const letter = (a, i) => (a.minor ? minorHtml(a) : letterHtml(a, i, { open: true }));
function courtView() {
  const tabs = `<div class="subtabs">${[['now', 'اکنون'], ['reports', 'گزارش‌ها'], ['accounts', 'حساب‌ها'], ['almanac', 'دانشنامه']].map(([k, fa]) => `<button type="button" data-a="court-tab" data-t="${k}" class="${courtTab === k ? 'on' : ''}">${fa}</button>`).join('')}</div>`;
  if (courtTab === 'almanac') return tabs + almanacHtml(almTab);
  if (courtTab === 'reports') {
    const hist = ctx.history();
    return tabs + (hist.length ? hist.map(m => `<h3 class="month">${esc(dateFa(m.date))}</h3>${m.reports.map(letter).join('')}`).join('') : '<p class="empty">هنوز گزارشی نرسیده است. پس از هر ماه، مشاوران آنچه را رخ داده می‌نویسند.</p>');
  }
  if (courtTab === 'accounts') {
    const e = sim('economy') || {};
    const L = arr(e.lines);
    const part = (kind, title, icn, net, unit) => {
      const ls = L.filter(l => l.kind === kind);
      return `<section class="sec"><h3>${ic(icn)} ${title}</h3><ul class="lines">${ls.map(l => `<li><span>${esc(l.fa)}</span>${sn(l.amount)}</li>`).join('') || '<li class="mute">—</li>'}</ul><div class="tot"><span>هر ماه</span>${sn(net)}<small>${unit}</small></div></section>`;
    };
    return tabs + part('gold', 'خزانه', 'coins', e.goldNet, 'تومان') + part('grain', 'غله', 'wheat', e.grainNet, 'خروار') +
      (e.grainCap ? `<p class="mute">جای انبارها: ${n(e.grainCap)} خروار؛ اکنون ${n(e.grain)} خروار در انبار است.</p>` : '');
  }
  const o = sim('objective');
  const adv = arr(sim('advice'));
  const city = objectiveCity(o);
  // the tab already says «اکنون»: no section title; objective, its one-sentence reason and the ready actions first
  const objH = o ? `<section class="sec objective">
      <p class="otitle">${ic('flag')}<b>${esc(o.title || '')}</b>${meter(+o.progress || 0, 'gold')}</p>
      ${o.why ? `<p class="owhy clamp" data-a="expand-why">${esc(o.why)}</p>` : ''}
      ${suggestHtml(o, 4, false)}
      ${arr(o.blockers).length ? `<ul class="blockers">${arr(o.blockers).map(b => `<li>${ic('dot')}<span>${esc(b)}</span></li>`).join('')}</ul>` : ''}
      ${city ? `<button type="button" class="link" data-a="show-city" data-city="${esc(city)}">${ic('eye')}<span>نشانم بده</span></button>` : ''}
    </section>` : '';
  const pr = prosperityHtml();
  const steps = arr(o && o.done).length ? `<p class="mute">${ic('check')} ${n(arr(o.done).length)} گام پیشین انجام شده است.</p>` : '';
  const idle = idleCities();
  const idleH = idle.length ? `<section class="sec"><h3>${ic('hourglass')} کارهای این ماه</h3>${idle.map(id => `<button type="button" class="rowbtn" data-a="sel" data-type="city" data-id="${esc(id)}">${ic('city')}<span><b>${esc(cityFa(id))}</b><small>ساختمانی در دست ساخت ندارد و خزانه بس است.</small></span>${ic('back', 'chev')}</button>`).join('')}</section>` : '';
  return tabs + objH + steps + pr + idleH + `<section class="sec"><h3>${ic('scroll')} نظر مشاوران</h3>${adv.length ? adv.map(letter).join('') : '<p class="empty">مشاوران فعلاً نگرانی تازه‌ای ندارند.</p>'}</section>`;
}
// ready one-tap actions toward the objective (sim: objective().suggest [{label, action, meanwhile?, wait?}]):
// the main step's actions as full seals, «در این میان» works as two small tiles side by side; items with no
// action (or wait: true) are information lines with an hourglass; when nothing can be done now, it says
// «ماه بعد» and points at the gold button
const MEANWHILE = /^\s*در این میان\s*[:：]\s*/;
export function suggestHtml(o, max = 3, head = true) {
  const all = arr(o && o.suggest).filter(Boolean);
  const acts = all.filter(x => x.action && !x.wait).slice(0, max);
  const waits = all.filter(x => !x.action || x.wait).slice(0, 3);
  const side = x => x.meanwhile || MEANWHILE.test(x.label || '');
  const main = acts.filter(x => !side(x)), mean = acts.filter(side);
  const tile = x => remedyBtn(x.action, String(x.label || '').replace(MEANWHILE, ''), 'mw', 'در این میان');
  const ready = acts.some(x => can(x.action).ok);
  const next = !ready && o && o.id !== 'peace' ? `<button type="button" class="link nextline" data-a="point-next">${ic('next')}<span>کار این ماه انجام شده؛ «ماه بعد» را بزنید.</span></button>` : '';
  if (!acts.length && !waits.length && !next) return '';
  return `<div class="suggest">${head && acts.length ? `<h4>${ic('target')} همین حالا می‌شود</h4>` : ''}${main.map(x => remedyBtn(x.action, x.label)).join('')}
    ${mean.length ? `<div class="mws">${mean.map(tile).join('')}</div>` : ''}
    ${waits.map(x => `<p class="waitline">${ic('hourglass')}<span>${esc(x.label || x.text || '')}</span></p>`).join('')}${next}</div>`;
}
export function pointNext() {
  const nx = document.querySelector('.ui-bottom .next'); if (!nx) return;
  nx.classList.remove('point'); void nx.offsetWidth; nx.classList.add('point');
  setTimeout(() => nx.classList.remove('point'), 3400);
}
// آبادانی: the realm's prosperity (sim: game.prosperity(); shown only when the sim offers it)
export function prosperityHtml(big) {
  const p = sim('prosperity');
  if (p == null) return '';
  const v = typeof p === 'number' ? p : (p.score != null ? p.score : p.value);
  if (v == null || isNaN(+v)) return '';
  const max = (p && p.max) || 100;
  const frac = Math.max(0, Math.min(1, +v / max));
  const word = p.label || p.fa || (frac >= 0.5 ? 'آباد' : frac >= 0.3 ? 'رو به آبادانی' : 'نخستین سامان');
  const parts = arr(p.parts).slice(0, 4);
  return `<section class="sec prosper${big ? ' big' : ''}"><h3>${ic('sun')} آبادانی <small>${esc(word)}</small></h3>${meter(frac, 'good')}
    ${parts.length ? `<ul class="lines">${parts.map(x => `<li><span>${esc(x.fa || x.label || '')}</span><b>${n(x.value)}${x.max ? ` <small>از ${n(x.max)}</small>` : ''}</b></li>`).join('')}</ul>` : ''}</section>`;
}

function citiesView() {
  const s = st();
  const all = (D.CITIES || []).map(d => ({ d, c: s.cities[d.id] })).filter(x => x.c);
  const ours = all.filter(x => x.c.owner === 'gov');
  const idle = new Set(idleCities());
  const row = ({ d, c }) => {
    let what = '';
    if (c.owner === 'gov') {
      if (c.build) what = `${ic('hourglass')}<span>${esc((D.BUILDINGS[c.build.b] || {}).fa || '')} · ${monthsFa(c.build.left)}</span>`;
      else if (idle.has(d.id)) what = `<span class="idle">${ic('dot')}بیکار؛ می‌شود ساخت</span>`;
      else what = '<span class="mute">بیکار</span>';
    } else if (c.owner === 'khan') {
      const k = s.khans && s.khans[c.khan];
      what = `<span>${esc(k ? ({ hostile: 'خان دشمن', wavering: 'خان دودل', gov: 'خان هوادار' }[k.stance] || '') : '')}</span>`;
    } else {
      what = c.support != null ? `<span class="sup">هواداری شورش</span>${meter(c.support / 100, c.support > 40 ? 'warn' : 'good')}` : '';
      if (c.siege) what = `${ic('siege')}<span>در محاصره</span>`;
    }
    const side = c.owner === 'khan' && s.khans && s.khans[c.khan] && s.khans[c.khan].stance === 'gov' ? 'gov' : c.owner;
    return `<button type="button" class="rowbtn city-row" data-a="sel" data-type="city" data-id="${d.id}">${banner(side)}<span><b>${esc(d.fa)}</b><small class="what">${what}</small></span>${ic('back', 'chev')}</button>`;
  };
  const others = all.filter(x => x.c.owner !== 'gov');
  return `<section class="sec"><h3>${ic('city')} شهرهای ما <small>${n(ours.length)}</small></h3>${ours.map(row).join('')}</section>
    <section class="sec"><h3>${ic('flag')} خراسان</h3>${others.length ? others.map(row).join('') : '<p class="empty">همهٔ شهرها در دست دولت است.</p>'}</section>`;
}

function armiesView() {
  const s = st();
  const ours = arr(s.armies).filter(a => a.side === 'gov');
  if (!ours.length) return `<p class="empty">${ic('army')} هنوز سپاهی نداریم.<br>در سربازخانهٔ تهران سرباز بگیرید؛ ماه بعد آماده می‌شوند.</p>
    <button type="button" class="seal small" data-a="sel" data-type="city" data-id="tehran">${ic('city')}<span>سربازخانهٔ تهران</span></button>`;
  return ours.map(a => {
    const men = (a.inf || 0) + (a.cav || 0);
    const order = a.dest && a.dest !== a.at ? `در راه ${esc(cityFa(a.dest))}` : (s.cities[a.at] && s.cities[a.at].siege && s.cities[a.at].siege.army === a.id) ? `محاصرهٔ ${esc(cityFa(a.at))}` : `در ${esc(cityFa(a.at))}`;
    return `<button type="button" class="rowbtn army-row" data-a="sel" data-type="army" data-id="${esc(a.id)}">${banner('gov')}
      <span><b>${esc(a.name || 'سپاه')}</b><small>${n(men)} نفر${a.art ? ` · ${n(a.art)} توپ` : ''} · ${order}</small>
      <small class="${a.supplied === false ? 'tone-bad' : 'tone-good'}">${a.supplied === false ? 'آذوقه نمی‌رسد' : 'آذوقه می‌رسد'}</small></span>${ic('back', 'chev')}</button>`;
  }).join('') + `<p class="mute">برای حرکت، سپاه را برگزینید و «حرکت» را بزنید.</p>`;
}

let reformsData = null;
export function setReformsData(r) { reformsData = r; }
function reformsView() {
  const s = st();
  const list = arr(sim('reforms')).length ? arr(sim('reforms')) : reformsData ? Object.entries(reformsData).map(([id, r]) => ({ id, ...r })) : [];
  if (!list.length) return '<p class="empty">فهرست اصلاحات هنوز آماده نیست.</p>';
  return `<p class="lead">کارهای ماندگار دولت. هر کدام یک بار، با اثری پایدار و بهایی سیاسی.</p>` + list.map(r => {
    const done = !!(s.reforms && s.reforms[r.id]) || r.done;
    const chk = done ? { ok: false } : can({ t: 'reform', id: r.id });
    const cost = costOf(chk.ok ? chk : null, r.cost);
    return `<article class="reform ${done ? 'done' : ''}">
      <header>${ic('reform')}<b>${esc(r.fa || r.id)}</b>${done ? `<span class="tag good">${ic('check')}انجام شد</span>` : ''}</header>
      <p class="eff">${esc(r.effect || '')}</p>
      ${r.price ? `<p class="price">${ic('warn')}${esc(r.price)}</p>` : ''}
      ${r.note ? `<p class="mute">${esc(r.note)}${r.history === 'abstraction' ? ' (ساده‌سازی بازی)' : ''}</p>` : ''}
      ${done ? '' : `${costLine(cost)}${btn(`${ic('seal')}<span>فرمان بده</span>`, `data-a="reform" data-id="${esc(r.id)}"`, 'seal small', chk.ok ? '' : (chk.reason || 'اکنون ممکن نیست.'))}${chk.ok ? payWarn(chk) : `<p class="why">${ic('info')}${esc(chk.reason || '')}</p>`}`}
    </article>`;
  }).join('');
}

function settingsView() {
  const S = app.settings;
  const seg = (k, opts) => `<div class="seg">${opts.map(([v, fa]) => `<button type="button" data-a="set" data-k="${k}" data-v="${v}" class="${String(S[k]) === String(v) ? 'on' : ''}">${fa}</button>`).join('')}</div>`;
  const tog = (k, fa, icn, on) => `<button type="button" class="toggle ${on ? 'on' : ''}" data-a="toggle" data-k="${k}">${ic(icn)}<span>${fa}</span><i class="sw"></i></button>`;
  return `<section class="sec"><h3>${ic('layers')} کیفیت تصویر</h3>${seg('quality', [['low', 'کم'], ['mid', 'متوسط'], ['high', 'زیاد']])}<p class="mute">روی گوشی‌های ساده‌تر «کم» روان‌تر است.</p></section>
    <section class="sec"><h3>${ic('speed')} سرعت گذر ماه</h3>${seg('speed', [['1', 'آرام'], ['2', 'تند']])}</section>
    <section class="sec"><h3>${ic('sound')} صدا</h3>${tog('sound', 'جلوه‌های صوتی', 'sound', S.sound !== false)}${tog('music', 'نوای زمینه', 'music', S.music !== false)}</section>
    <section class="sec"><h3>${ic('help')} راهنما</h3>${tog('coach', 'راهنمای گام‌به‌گام', 'help', S.coach !== false)}</section>
    <section class="sec"><button type="button" class="ghost wide" data-a="tomenu">${ic('home')}<span>ذخیره و بازگشت به منو</span></button>
      <button type="button" class="ghost wide" data-a="restart">${ic('restart')}<span>شروع دوباره</span></button>
      <p class="mute">بازی پس از هر کار به خودی خود ذخیره می‌شود.</p></section>`;
}

// ------------------------------------------------------------------ move: pick a destination
function startPick(armyId) {
  const s = st(); const a = s && s.armies[armyId]; if (!a) return;
  mode = { kind: 'pick', army: armyId };
  app.startPick(armyId, cityId => {
    // the map (or our list) picked a town
    mode = { kind: 'sel', type: 'army', id: armyId };
    render(true);
    forecastSheet(armyId, cityId);
  });
  show(); render(true);
  ctx.pickBar(true, a);
}
function pickView(armyId) {
  const s = st(); const a = s.armies[armyId];
  if (!a) return '';
  const rows = (D.CITIES || []).filter(c => c.id !== a.at).map(c => {
    const p = sim('path', armyId, c.id);
    return { c, p, t: p && p.turns != null ? p.turns : 99 };
  }).sort((x, y) => x.t - y.t);
  return `<p class="lead">${ic('map')} شهری را روی نقشه لمس کنید یا از این فهرست برگزینید؛ پیش از فرمان، پیش‌بینی را می‌بینید.</p>
    ${rows.map(({ c, p, t }) => {
      const side = s.cities[c.id] ? s.cities[c.id].owner : c.owner;
      const reach = p && p.path ? (t < 99 ? `${monthsFa(Math.max(1, t))} راه` : '') : 'راهی نیست';
      return `<button type="button" class="rowbtn" data-a="pick" data-city="${c.id}" ${p ? '' : 'aria-disabled="true" data-why="از اینجا راهی به این شهر نیست."'}>${banner(side === 'khan' && s.khans[s.cities[c.id].khan] && s.khans[s.cities[c.id].khan].stance === 'gov' ? 'gov' : side)}<span><b>${esc(c.fa)}</b><small>${esc(reach)}${p && p.blockedAt ? ` · بسته در ${esc(cityFa(p.blockedAt))}` : ''}</small></span>${ic('back', 'chev')}</button>`;
    }).join('')}
    <button type="button" class="ghost wide" data-a="end-pick">${ic('close')}<span>انصراف</span></button>`;
}
export function forecastSheet(armyId, cityId, done = () => {}) {
  const s = st(); const a = s.armies[armyId]; if (!a) return;
  if (cityId === a.at) { toast('سپاه همین‌جاست.', 'info'); return; }
  const f = sim('forecast', armyId, cityId) || {};
  const path = arr(f.path).length ? arr(f.path) : (sim('path', armyId, cityId) || {}).path || [];
  const eta = f.etaTurns != null ? f.etaTurns : (sim('path', armyId, cityId) || {}).turns;
  const oddsFa = f.oddsFa || ODDS_FA[f.odds] || '';
  const oddsTone = ODDS_TONE[f.odds] || 'info';
  const kindFa = { battle: 'نبرد در میدان', siege: 'محاصرهٔ شهر', move: 'جابه‌جایی', none: '' }[f.kind] || '';
  const chk = can({ t: 'move', army: armyId, to: cityId });
  const html = `<div class="illum"></div><div class="head">${ic('move')}<h2>${esc(a.name || 'سپاه')} به ${esc(cityFa(cityId))}</h2></div>
    <div class="body">
      ${path.length ? `<p class="path">${[a.at, ...path.filter(x => x !== a.at)].map(id => `<span>${esc(cityFa(id))}</span>`).join(ic('back', 'sep'))}</p>` : '<p class="tone-bad">راهی به این شهر نیست.</p>'}
      <dl class="facts">
        ${eta != null ? `<div><dt>${ic('hourglass')}رسیدن</dt><dd>${eta <= 1 ? 'تا پایان همین ماه' : `در ${monthsFa(eta)}`}</dd></div>` : ''}
        ${f.supplied != null ? `<div class="${f.supplied ? 'ok' : 'bad'}"><dt>${ic('wheat')}آذوقه در مقصد</dt><dd>${f.supplied ? 'می‌رسد' : 'نمی‌رسد'}</dd></div>` : ''}
        ${kindFa ? `<div><dt>${ic('flag')}آنجا</dt><dd>${kindFa}</dd></div>` : ''}
        ${oddsFa && (f.kind === 'battle' || f.kind === 'siege') ? `<div class="wide"><dt>${ic('swords')}بخت نبرد</dt><dd class="odds tone-${oddsTone}"><b>${esc(oddsFa)}</b>${f.walls ? ` · بارو ${n(f.walls)}` : ''}</dd></div>` : ''}
      </dl>
      ${arr(f.notes).map(t => `<p class="note">${ic('info')}${esc(t)}</p>`).join('')}
      ${!f.supplied && f.supplied != null ? `<p class="warn">${ic('warn')}بی‌آذوقه، هر ماه ۸٪ از مردان کم می‌شوند و در نبرد ضعیف‌ترند. انبار غله در شهری نزدیک یا راه هموار کمک می‌کند.</p>` : ''}
      ${chk.ok ? '' : `<p class="why">${ic('info')}${esc(chk.reason || '')}</p>`}
    </div>
    <div class="actions">${btn(`${ic('seal')}<span>فرمان حرکت</span>`, 'data-a="go" data-coach="go"', 'seal', chk.ok ? '' : (chk.reason || 'اکنون ممکن نیست.'))}
      <button type="button" class="ghost" data-a="repick">${ic('map')}<span>مقصد دیگر</span></button>
      <button type="button" class="ghost" data-a="close-sheet">انصراف</button></div>`;
  sheet({
    id: 'forecast', cls: 'forecast', html,
    onClick: (e, el, sh) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.a === 'go') {
        const r = app.act({ t: 'move', army: armyId, to: cityId });
        if (r && r.ok) { sh.close(); sfx('drum'); toast(`${a.name || 'سپاه'} رو به ${cityFa(cityId)} راه افتاد.`, 'good'); ctx.coachEvent('moved'); done(true); }
      } else if (b.dataset.a === 'repick') { sh.close(); startPick(armyId); }
    },
  });
}

function splitSheet(armyId) {
  const s = st(); const a = s.armies[armyId]; if (!a) return;
  const take = { inf: Math.floor((a.inf || 0) / 2 / 100) * 100, cav: Math.floor((a.cav || 0) / 2 / 100) * 100, art: Math.floor((a.art || 0) / 2) };
  const step = { inf: 100, cav: 100, art: 1 };
  const draw = () => `<div class="illum"></div><div class="head">${ic('split')}<h2>جدا کردن از ${esc(a.name || 'سپاه')}</h2></div>
    <div class="body"><p class="mute">دستهٔ تازه در همین شهر می‌ماند و می‌شود جداگانه فرمانش داد.</p>
    ${['inf', 'cav', 'art'].filter(u => a[u]).map(u => `<div class="stepper">${ic(u)}<span>${esc(D.UNITS[u].short)}</span>
      <button type="button" data-a="dec" data-u="${u}" aria-label="کمتر">${ic('minus')}</button><b>${n(take[u])}</b><button type="button" data-a="inc" data-u="${u}" aria-label="بیشتر">${ic('plus')}</button><small>از ${n(a[u])}</small></div>`).join('')}
    </div><div class="actions">${btn(`${ic('seal')}<span>جدا کن</span>`, 'data-a="do-split"', 'seal', take.inf + take.cav + take.art > 0 ? '' : 'چیزی برای جدا کردن برنگزیده‌اید.')}<button type="button" class="ghost" data-a="close-sheet">انصراف</button></div>`;
  const sh = sheet({
    id: 'split', cls: 'split', html: draw(),
    onClick: (e, el, api) => {
      const b = e.target.closest('button'); if (!b) return;
      const u = b.dataset.u;
      if (b.dataset.a === 'inc') { take[u] = Math.min(a[u], take[u] + step[u]); api.set(draw()); sfx('tap'); }
      else if (b.dataset.a === 'dec') { take[u] = Math.max(0, take[u] - step[u]); api.set(draw()); sfx('tap'); }
      else if (b.dataset.a === 'do-split') {
        const r = app.act({ t: 'split', army: armyId, inf: take.inf, cav: take.cav, art: take.art });
        if (r && r.ok) { api.close(); sfx('confirm'); toast('دستهٔ تازه جدا شد.', 'good'); }
      }
    },
  });
  return sh;
}

// ------------------------------------------------------------------ taps
function act(action, okText, sound = 'confirm') {
  const r = app.act(action);
  if (r && r.ok) {
    sfx(sound); if (okText) toast(okText, 'good');
    arr(r.notes).slice(0, 2).forEach((x, i) => setTimeout(() => toast(x.text || x.title, x.tone === 'bad' ? 'warn' : (x.tone || 'info'), 4200), 500 + i * 400));
  }
  return r;
}
// Do one game action with its sound, words and follow-ups. Moves open the forecast first and reforms ask
// for a seal first, so their cost and outcome are seen before anything is committed. done(ok) is called after.
export function runAction(a, done = () => {}, quiet = false) {
  const say = t => (quiet ? '' : t);   // quiet: the letter shows its own «انجام شد» stamp
  if (!a || !a.t) return;
  const s = st();
  // done(ok, reason): the letter shows an «انجام شد» stamp, or the reason it failed
  const fin = r => done(!!(r && r.ok), r && !r.ok ? (r.reason || 'اکنون ممکن نیست.') : '');
  switch (a.t) {
    case 'move': forecastSheet(a.army, a.to, done); return;
    case 'reform': {
      const R = arr(sim('reforms')).find(x => x && x.id === a.id) || (reformsData && reformsData[a.id]) || {};
      confirmSheet({ title: R.fa || 'فرمان اصلاح', text: `${R.effect ? R.effect + ' ' : ''}${R.price ? 'بها: ' + R.price + ' ' : ''}این فرمان یک بار صادر می‌شود و بازگشت ندارد.`, ok: 'مُهر کن',
        onOk: () => { const r = act(a, say('فرمان صادر شد.'), 'taken'); fin(r); } });
      return;
    }
    case 'build': {
      const B = D.BUILDINGS[a.b] || {};
      const r = act(a, say(`ساخت ${B.fa || ''} در ${cityFa(a.city)} آغاز شد.`), 'build');
      if (r && r.ok) { app.emit('city:focus', { city: a.city, b: a.b }); ctx.coachEvent('built'); }
      fin(r); return;
    }
    case 'recruit': {
      const U = D.UNITS[a.u] || {};
      const r = act(a, say(`${n(U.batch)} ${U.short || ''} در ${cityFa(a.city)} گرفته می‌شوند؛ ماه بعد آماده‌اند.`), 'coins');
      if (r && r.ok) ctx.coachEvent('recruited');
      fin(r); return;
    }
    case 'siege': {
      const label0 = { blockade: 'محاصره ادامه می‌یابد.', assault: 'یورش در پایان ماه انجام می‌شود.', terms: '' }[a.mode];
      const r = act(a, say(label0), a.mode === 'assault' ? 'drum' : 'confirm');
      if (r && r.ok && a.mode === 'terms') sfx('taken');
      fin(r); return;
    }
    case 'khan': { const r = act(a, say('خان بیعت کرد.'), 'taken'); fin(r); return; }
    case 'road': { const r = act(a, say('ساخت کاروانسرا و هموار کردن راه آغاز شد.'), 'build'); fin(r); return; }
    default: { const r = act(a, say('فرمان داده شد.')); fin(r); }
  }
}

function onClick(e) {
  const b = e.target.closest('button, [data-bcard], [data-a]');
  if (!b) return;
  if (b.getAttribute('aria-disabled') === 'true') { toast(b.dataset.why || '', 'warn'); sfx('tap'); return; }
  const d = b.dataset; const a = d.a;
  if (!a && d.bcard) {
    // a building row: open or fold its details, and show the building in the city
    if (mode && mode.type === 'city') {
      const k = `${mode.id}:${d.bcard}`;
      rowState.open = rowState.open === k ? '' : k;
      sfx('tap'); render();
      app.emit('city:focus', { city: mode.id, b: d.bcard });
    }
    return;
  }
  if (a === 'expand-why') { b.classList.remove('clamp'); return; }
  if (a === 'point-next') { sfx('tap'); pointNext(); return; }
  if (a === 'do' && b.closest('.suggest')) ctx.coachEvent('suggest');
  switch (a) {
    case 'battle': sfx('open'); openBattle(); break;
    case 'alm-tab': almTab = d.t; sfx('page'); render(true); break;
    case 'about-town': rowState.about = rowState.about === d.id ? '' : d.id; sfx('page'); render(); break;
    case 'do': { let x = null; try { x = JSON.parse(d.act); } catch (err) { x = null; } runAction(x); break; }
    case 'close': sfx('tap'); close(); break;
    case 'sel': sfx('tap'); app.select(d.type, d.id); if (d.type === 'city' || d.type === 'army') ctx.focus(d.type, d.id); break;
    case 'goto':
      sfx('tap');
      if (d.city) { app.select('city', d.city); ctx.focus('city', d.city); } else if (d.army) { app.select('army', d.army); ctx.focus('army', d.army); }
      break;
    case 'show-city': sfx('tap'); ctx.showCity(d.city); break;
    case 'court-tab': courtTab = d.t; sfx('page'); render(true); break;
    case 'enter': sfx('open'); app.openCity(d.id); break;
    case 'leave': sfx('open'); app.closeCity(); break;
    case 'build': runAction({ t: 'build', city: d.city, b: d.b }); break;
    case 'recruit': runAction({ t: 'recruit', city: d.city, u: d.u }); break;
    case 'move': sfx('tap'); startPick(d.army); break;
    case 'pick': sfx('tap'); app.select('city', d.city); break;
    case 'end-pick': sfx('tap'); app.endPick(); break;
    case 'cancel-move': { const s = st(); const ar = s.armies[d.army]; if (ar) act({ t: 'move', army: d.army, to: ar.at }, 'حرکت لغو شد.', 'tap'); break; }
    case 'split': sfx('open'); splitSheet(d.army); break;
    case 'merge': act({ t: 'merge', army: d.army, into: d.into }, 'دو سپاه یکی شدند.'); if (app.game && !st().armies[d.army]) app.select('army', d.into); break;
    case 'siege': runAction({ t: 'siege', army: d.army, mode: d.mode }); break;
    case 'khan': runAction({ t: 'khan', khan: d.khan }); break;
    case 'road': runAction({ t: 'road', road: d.road }); break;
    case 'reform': runAction({ t: 'reform', id: d.id }); break;
    case 'set': {
      const v = d.k === 'speed' ? +d.v : d.v;
      app.setSetting(d.k, v); sfx('tap'); render(); break;
    }
    case 'toggle': {
      const k = d.k; const on = app.settings[k] !== false;
      app.setSetting(k, !on); if (!on) sfx('tap'); render(); break;
    }
    case 'tomenu': sfx('tap'); close(); app.toMenu(); break;
    case 'restart':
      confirmSheet({ title: 'شروع دوباره؟', text: 'این بازی کنار گذاشته می‌شود و از آبان ۱۲۲۷ آغاز می‌کنید.', ok: 'از نو', onOk: () => { const s = st(); close(); app.clearSave(); app.newGame({ difficulty: (s && s.difficulty) || 'normal' }); } });
      break;
    default: break;
  }
}

export { close as closePanel, render as renderPanel };
