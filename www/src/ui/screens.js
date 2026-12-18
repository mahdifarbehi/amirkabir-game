// Full screens: main menu, new-game choice, campaign introduction, about, and the end of a campaign.
import { app, el, esc, n, st, sim, arr, dateFa, MAX_TURNS, maxTurns, meter, trustTone, D } from './util.js';
import { ic } from './icons.js';
import { sheet, closeSheet, pushLayer, removeLayer, toast } from './layers.js';
import { sfx } from '../audio.js';
import { almanacSheet } from './almanac.js';

let menu, ctx;

// Text the sim may provide (DISCLAIMER, INTRO, DIFFICULTIES); our own short placeholders until it does.
const simX = k => (app.sim && app.sim[k]) || (D && D[k]) || null;
const DIFFS = () => {
  const d = arr(simX('DIFFICULTIES'));
  if (d.length) return d.map(x => ({ id: x.id, fa: x.fa, blurb: x.blurb || x.text || '' }));
  return [
    { id: 'easy', fa: 'آرام', blurb: 'خزانهٔ پُرتر و سالارِ آرام‌تر؛ برای ساختن و تماشا کردن بی‌شتاب.' },
    { id: 'normal', fa: 'متعادل', blurb: 'همان‌گونه که بازی طراحی شده: هر تصمیم بهایی دارد، اما فرصت جبران هست.' },
    { id: 'hard', fa: 'دشوار', blurb: 'خزانهٔ تنگ‌تر، سپاه سالار نیرومندتر و دربار کم‌حوصله‌تر.' },
  ];
};
const DISCLAIMER = () => simX('DISCLAIMER') || 'این بازی از تاریخ الهام گرفته و آن را ساده کرده است؛ همهٔ رویدادها و عددهایش دقیقاً مطابق تاریخ نیست.';
const INTRO = () => {
  const c = arr(simX('INTRO'));
  if (c.length) return c.map(x => (typeof x === 'string' ? { title: '', text: x } : { title: x.title || x.fa || '', text: x.text || x.body || '' }));
  return [
    { icon: 'seal', title: 'صدراعظم تازه', text: 'آبان ۱۲۲۷. ناصرالدین‌شاه جوان، میرزا تقی‌خان امیرکبیر را صدراعظم کرده است. شما امیرکبیر هستید.' },
    { icon: 'coins', title: 'خزانهٔ تهی', text: 'دولت کسری بزرگی دارد. بازار درآمد می‌آورد، کشتزار غله می‌دهد، انبار آذوقه نگه می‌دارد و سربازخانه سپاه می‌سازد.' },
    { icon: 'flag', title: 'خراسان در شورش', text: 'حسن‌خان سالار مشهد را در دست دارد و برخی خان‌های خراسان با اویند. راه تهران تا مشهد دراز است.' },
    { icon: 'map', title: 'کار شما', text: `${n(MAX_TURNS)} ماه فرصت دارید: خزانه را سامان دهید، سپاه بسازید و آذوقه‌اش را برسانید، و مشهد را پس بگیرید؛ با نبرد، با محاصره یا با دل مردم.` },
  ];
};
const DIFF_FA = id => (DIFFS().find(d => d.id === id) || {}).fa || '';

export function initScreens(root, c) {
  ctx = c;
  menu = el('div', 'ui-menu');
  menu.hidden = true;
  root.append(menu);
  menu.addEventListener('click', onMenuClick);
}

// ------------------------------------------------------------------ menu
export function showMenu() {
  menu.hidden = false;
  const info = app.hasSave && app.hasSave() ? (app.saveInfo && app.saveInfo()) : null;
  const cont = info && !info.over;
  menu.innerHTML = `
    <div class="mpaper paper">
      <div class="illum"></div>
      <div class="mtitle"><h1>امیرکبیر</h1><p>شورش خراسان · ${'۱۲۲۷'}</p></div>
      <div class="mbtns">
        ${cont ? `<button type="button" class="seal big" data-a="continue">${ic('next')}<span><b>ادامه</b><small>${esc(dateFa(info.date))} · ماه ${n(info.turn)}${info.difficulty ? ' · ' + esc(DIFF_FA(info.difficulty)) : ''}</small></span></button>` : ''}
        <button type="button" class="${cont ? 'ghost' : 'seal big'}" data-a="new">${ic('seal')}<span><b>بازی تازه</b></span></button>
        <div class="mrow"><button type="button" class="ghost" data-a="almanac">${ic('scroll')}<span>دانشنامه</span></button>
        <button type="button" class="ghost" data-a="settings">${ic('gear')}<span>تنظیمات</span></button>
        <button type="button" class="ghost" data-a="about">${ic('info')}<span>درباره</span></button></div>
      </div>
      <p class="disc">${esc(DISCLAIMER())}</p>
    </div>`;
}
export function hideMenu() { menu.hidden = true; menu.innerHTML = ''; ['sheet:diff', 'sheet:intro', 'sheet:about', 'sheet:msettings', 'sheet:almanac'].forEach(removeLayer); }

function onMenuClick(e) {
  const b = e.target.closest('button'); if (!b) return;
  const a = b.dataset.a;
  sfx('tap');
  if (a === 'continue') { app.continueGame(); }
  else if (a === 'new') diffSheet();
  else if (a === 'about') aboutSheet();
  else if (a === 'almanac') almanacSheet();
  else if (a === 'settings') menuSettings();
}

function diffSheet() {
  let pick = 'normal';
  const draw = () => `<div class="illum"></div><div class="head">${ic('seal')}<h2>بازی تازه</h2></div>
    <div class="body"><div class="diffs">${DIFFS().map(d => `<button type="button" class="diff ${pick === d.id ? 'on' : ''}" data-d="${esc(d.id)}"><b>${esc(d.fa)}</b><span>${esc(d.blurb)}</span></button>`).join('')}</div></div>
    <div class="actions"><button type="button" class="seal" data-a="go">${ic('seal')}<span>آغاز</span></button><button type="button" class="ghost" data-a="close-sheet">بازگشت</button></div>`;
  sheet({
    id: 'diff', cls: 'diffsheet', html: draw(),
    onClick: (e, s, api) => {
      const d = e.target.closest('[data-d]');
      if (d) { pick = d.dataset.d; api.set(draw()); sfx('tap'); return; }
      if (e.target.closest('[data-a="go"]')) { api.close(); sfx('confirm'); introCards(pick); }
    },
  });
}

function introCards(difficulty) {
  const cards = INTRO(); let i = 0;
  const start = () => { closeSheet('intro'); app.newGame({ difficulty }); };
  const draw = () => {
    const c = cards[i];
    return `<div class="illum"></div><div class="body intro">
      <div class="medal big">${ic(c.icon || ['flag', 'city', 'seal', 'map'][i % 4])}</div>
      ${c.title ? `<h2>${esc(c.title)}</h2>` : ''}<p>${esc(c.text)}</p>
      <div class="dots">${cards.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div></div>
      <div class="actions">${i < cards.length - 1
        ? `<button type="button" class="seal" data-a="next">${ic('next')}<span>بعدی</span></button><button type="button" class="ghost" data-a="skip">رد شدن</button>`
        : `<button type="button" class="seal" data-a="start">${ic('seal')}<span>به کار بپردازیم</span></button>`}</div>`;
  };
  sheet({
    id: 'intro', cls: 'introsheet', html: draw(), closable: false, onBack: () => closeSheet('intro'),
    onClick: (e, s, api) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.a === 'next') { i++; api.set(draw()); sfx('page'); }
      else if (b.dataset.a === 'skip' || b.dataset.a === 'start') { sfx('confirm'); start(); }
    },
  });
}

function aboutSheet() {
  sheet({
    id: 'about', cls: 'about', html: `<div class="illum"></div><div class="head">${ic('scroll')}<h2>درباره</h2></div>
    <div class="body">
      <h3>تاریخ</h3>
      <p>در سال ۱۲۲۵ خورشیدی (۱۸۴۶ میلادی) حسن‌خان سالار در خراسان سر به شورش برداشت. در شهریور ۱۲۲۷ مردم مشهد بر سپاه دولت شوریدند و در پاییز همان سال میرزا تقی‌خان امیرکبیر صدراعظم ناصرالدین‌شاه شد. سپاه دولت به سرداری سلطان‌مراد میرزا در ۱۲۲۸ مشهد را محاصره کرد و نزدیک نوروز ۱۲۲۹، پس از حدود نُه ماه، شهر از درون گشوده شد.</p>
      <p class="mute">${esc(DISCLAIMER())}</p>
      <h3>سازندگان</h3>
      <p>طراحی و ساخت: گروه کوچک بازی‌سازی امیرکبیر.</p>
      <h3>مجوزها</h3>
      <ul class="lic"><li><b>Vazirmatn</b> قلم فارسی، از صابر راستی‌کردار، با مجوز SIL Open Font License 1.1</li>
      <li><b>three.js</b> با مجوز MIT</li>
      <li>صداها همه در خود بازی ساخته می‌شوند و فایل صوتی ندارند.</li></ul>
    </div><div class="actions"><button type="button" class="ghost" data-a="close-sheet">بستن</button></div>`,
  });
}

function menuSettings() {
  const S = app.settings;
  const draw = () => `<div class="illum"></div><div class="head">${ic('gear')}<h2>تنظیمات</h2></div><div class="body">
    <h3>کیفیت تصویر</h3><div class="seg">${[['low', 'کم'], ['mid', 'متوسط'], ['high', 'زیاد']].map(([v, fa]) => `<button type="button" data-k="quality" data-v="${v}" class="${S.quality === v ? 'on' : ''}">${fa}</button>`).join('')}</div>
    <h3>صدا</h3>
    <button type="button" class="toggle ${S.sound !== false ? 'on' : ''}" data-t="sound">${ic('sound')}<span>جلوه‌های صوتی</span><i class="sw"></i></button>
    <button type="button" class="toggle ${S.music !== false ? 'on' : ''}" data-t="music">${ic('music')}<span>نوای زمینه</span><i class="sw"></i></button>
    <button type="button" class="toggle ${S.coach !== false ? 'on' : ''}" data-t="coach">${ic('help')}<span>راهنمای گام‌به‌گام</span><i class="sw"></i></button>
    </div><div class="actions"><button type="button" class="ghost" data-a="close-sheet">بستن</button></div>`;
  sheet({
    id: 'msettings', cls: 'msettings', html: draw(),
    onClick: (e, s, api) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.k) { app.setSetting(b.dataset.k, b.dataset.v); api.set(draw()); sfx('tap'); }
      else if (b.dataset.t) { const k = b.dataset.t; app.setSetting(k, S[k] === false); api.set(draw()); sfx('tap'); }
    },
  });
}

// ------------------------------------------------------------------ end of the campaign
export function showEnd() {
  const s = st(); if (!s || !s.over) return;
  const o = s.over;
  const R = {
    victory: { icon: 'sun', title: 'مشهد گشوده شد', tone: 'good' },
    dismissed: { icon: 'scroll', title: 'برکناری', tone: 'warn' },
    timeout: { icon: 'hourglass', title: 'فرصت به سر رسید', tone: 'warn' },
  }[o.result] || { icon: 'scroll', title: 'پایان', tone: 'info' };
  const held = arr(s.cities).filter(c => c.owner === 'gov').length;
  const pr = sim('prosperity');
  // four facts at most, «آبادانی» first; the epilogue scrolls in its own box so the screen fits 800x360
  const stats = [];
  if (pr && pr.score != null) stats.push(['آبادانی', `${pr.label ? pr.label + ' · ' : ''}${n(pr.score)} از ${n(pr.max || 100)}`, Math.max(0, Math.min(1, pr.score / (pr.max || 100)))]);
  stats.push(['ماه‌ها', `${n(Math.min(o.months || s.turn || 0, maxTurns()))} از ${n(maxTurns())}`]);
  stats.push(['اعتماد شاه', n(s.trust)]);
  stats.push(o.score != null ? ['امتیاز', n(o.score)] : ['شهرهای دولت', n(held)]);
  const epi = [o.rankText, ...arr([].concat(o.epilogue || o.text || []))].filter(Boolean);
  // after victory the player may keep building in peace (sim: game.continuePeace())
  const peace = o.result === 'victory' && app.game && typeof app.game.continuePeace === 'function';
  const html = `<div class="illum"></div><div class="body end">
      <header class="ehead"><div class="medal big tone-${R.tone}">${ic(R.icon)}</div>
        <div><h1>${esc(o.title || R.title)}</h1>${o.rankFa || o.rank ? `<p class="rank">${esc(o.rankFa || o.rank)}</p>` : ''}</div></header>
      <div class="ecols">
        <dl class="stats">${stats.slice(0, 4).map(([k, v, f]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd>${f != null ? meter(f, 'good') : ''}</div>`).join('')}</dl>
        ${epi.length ? `<div class="epibox">${epi.map(p => `<p class="epi">${esc(p)}</p>`).join('')}</div>` : ''}
      </div>
    </div>
    <div class="actions">${peace
      ? `<button type="button" class="seal" data-a="peace">${ic('sun')}<span>ادامه در صلح</span></button>`
      : `<button type="button" class="seal" data-a="again">${ic('restart')}<span>بازی دوباره</span></button>`}
      <button type="button" class="ghost" data-a="menu">${ic('home')}<span>منو</span></button></div>`;
  sfx(o.result === 'victory' ? 'taken' : 'bad');
  sheet({
    id: 'end', cls: 'endsheet', html, closable: false, onBack: () => {},
    onClick: (e, el, api) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.a === 'peace') {
        let r = null; try { r = app.game.continuePeace(); } catch (err) { console.warn('[ui] continuePeace', err); }
        if (r && r.ok === false) { toast(r.reason || 'اکنون ممکن نیست.', 'warn'); return; }
        api.close(); sfx('confirm'); app.emit('state');
        toast('کشور در صلح است؛ هر چه بخواهید بسازید.', 'good', 4200);
      } else if (b.dataset.a === 'again') { api.close(); app.clearSave(); diffSheetFromEnd(s.difficulty); }
      else if (b.dataset.a === 'menu') { api.close(); app.clearSave(); app.toMenu(); }
    },
  });
}
function diffSheetFromEnd(diff) { app.toMenu(); setTimeout(() => diffSheet(), 50); }
export { diffSheet };
