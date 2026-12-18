// Contents of the right-side panel for a selected place: government city, rebel city, khan city, army, road.
// Pure rendering to HTML strings; taps are handled by panel.js through data-a attributes.
import { app, esc, n, sn, sim, can, st, arr, cityFa, cityData, meter, monthsFa, btn, D, ADVISOR, SIDE_FA, STANCE_FA, ODDS_FA, ODDS_TONE, BUILD_ORDER, UNIT_ORDER, toneOf, pct } from './util.js';
import { ic } from './icons.js';

const BCOLOR = { bazaar: 'saffron', farm: 'field', granary: 'mud', barracks: 'indigo' };
const TIER_FA = { 1: 'شهرک', 2: 'شهر', 3: 'شهر بزرگ' };
const WALLS_FA = ['بی‌بارو', 'باروی سست', 'باروی محکم', 'باروی بسیار محکم'];
const KIND_FA = { road: 'راه چاپاری', desert: 'منزل بی‌آب کویر', mountain: 'گردنهٔ کوهستانی' };

export function banner(side) {
  const shape = { gov: 'M5 3h14l-4 5 4 5H5z', rebel: 'M5 3h14v10H5z', khan: 'M5 3l14 5-14 5z', neutral: 'M5 3l14 5-14 5z' }[side] || 'M5 3h14v10H5z';
  return `<svg class="banner side-${side}" viewBox="0 0 22 24" aria-hidden="true"><path d="M5 2v21" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="${shape}" class="cloth"/></svg>`;
}
const pips = (lv, max) => `<span class="pips" aria-label="سطح ${n(lv)} از ${n(max)}">${Array.from({ length: max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</span>`;
const costLine = (c, turns) => {
  if (!c && !turns) return '';
  const parts = [];
  if (c && c.gold) parts.push(`${ic('coins')}${n(c.gold)} تومان`);
  if (c && c.grain) parts.push(`${ic('wheat')}${n(c.grain)} خروار`);
  if (turns) parts.push(`${ic('hourglass')}${monthsFa(turns)}`);
  return `<span class="cost">${parts.map(p => `<span>${p}</span>`).join('')}</span>`;
};
const costOf = (r, fallbackGold) => {
  if (r && r.cost) return typeof r.cost === 'number' ? { gold: r.cost } : r.cost;
  return fallbackGold != null ? { gold: fallbackGold } : null;
};

// ---------------------------------------------------------------- city
export function cityModel(id) {
  const s = st(); const c = s && s.cities[id]; const d = cityData(id) || {};
  const info = sim('cityInfo', id) || {};
  return { s, c: c || {}, d, info };
}

// which building row is opened for details ('city:b'); kept across re-renders
export const rowState = { open: '', about: '' };
const shortText = t => String(t || '').split(/ \(|؛/)[0].trim();

// a spend the sim allows but that leaves next month's pay short (can().payShort): said before the tap, in warn colour
export const payWarn = chk => (chk && chk.ok && chk.payShort > 0
  ? `<p class="paywarn">${ic('warn')}<span>پس از این خرج، مواجب ماه بعد ${n(chk.payShort)} تومان کم می‌آید.</span></p>` : '');
function buildingCards(id, m) {
  const { s, c, d, info } = m;
  const maxL = d.tier === 1 ? 2 : 3;
  const infoB = info.buildings;
  const get = b => (Array.isArray(infoB) ? infoB.find(x => x && (x.b === b || x.id === b)) : infoB && infoB[b]) || {};
  return BUILD_ORDER.map(b => {
    const B = (D.BUILDINGS && D.BUILDINGS[b]) || { fa: b, job: '' };
    const bi = get(b);
    const level = bi.level != null ? bi.level : (c.b && c.b[b]) || 0;
    const max = bi.max != null ? bi.max : maxL;
    const building = c.build && c.build.b === b ? c.build : null;
    const chk = can({ t: 'build', city: id, b });
    const nx = bi.next || null;
    const cost = costOf(chk.ok ? chk : nx, level < max && B.cost ? B.cost[level] : null);
    const turns = (nx && (nx.turns || nx.months)) || (level < max && B.turns ? B.turns[level] : null);
    const effect = (nx && (nx.effect || nx.fa)) || bi.effect || bi.nextEffect || (chk.info && chk.info.effect) || '';
    const now = bi.now || bi.current || '';
    const open = rowState.open === `${id}:${b}`;
    let right = '', meta = '', why = '';
    if (building) {
      const left = building.left != null ? building.left : building.turns;
      right = `<span class="bstate">${ic('hourglass')}<span>${left > 1 ? monthsFa(left) : 'ماه بعد'}</span></span>`;
      meta = `<span class="mbusy">در حال ساخت: درجهٔ ${n(level + 1)}${effect ? ` · ${esc(shortText(effect))}` : ''}</span>`;
    } else if (level >= max) {
      right = `<span class="bstate done">${ic('check')}</span>`;
      meta = '<span>به بالاترین درجه رسیده است.</span>';
    } else {
      const label = level === 0 ? 'بساز' : 'ارتقا';
      const reason = chk.ok ? '' : (chk.reason || 'اکنون ممکن نیست.');
      right = btn(`${ic('seal')}<span>${label}</span>`, `data-a="build" data-city="${id}" data-b="${b}" data-coach="build-${b}"`, 'seal tiny', reason);
      const parts = [];
      if (effect) parts.push(`<span class="eff">${esc(shortText(effect))}</span>`);
      if (cost && cost.gold) parts.push(`<span class="c">${ic('coins')}${n(cost.gold)} تومان</span>`);
      if (turns) parts.push(`<span class="c">${ic('hourglass')}${monthsFa(turns)}</span>`);
      meta = parts.join('');
      // "one build at a time" is said once above the rows; other reasons are said on the row
      if (!chk.ok && !c.build) {
        const short = cost && cost.gold && s && s.gold < cost.gold ? `خزانه ${n(cost.gold - s.gold)} تومان کم دارد.` : shortText(reason);
        why = `<p class="why">${ic('lock')}<span>${esc(short)}</span></p>`;
      }
    }
    const more = open ? `<div class="more">
        ${B.job || bi.job ? `<p><b>کارش:</b> ${esc(bi.job || B.job)}</p>` : ''}
        ${now ? `<p><b>اکنون:</b> ${esc(now)}</p>` : ''}
        ${effect && level < max ? `<p><b>درجهٔ بعد:</b> ${esc(effect)}</p>` : ''}
        ${!chk.ok && !building && level < max && chk.reason ? `<p class="why">${ic('info')}<span>${esc(chk.reason)}</span></p>` : ''}
      </div>` : '';
    return `<article class="brow ${BCOLOR[b]}${building ? ' busy' : ''}${open ? ' open' : ''}" data-bcard="${b}" aria-expanded="${open}">
      <span class="bicon">${ic(b)}</span>
      <span class="bt"><b>${esc(B.fa)}</b>${pips(level, max)}${ic('back', 'tog')}</span>
      ${right}
      <p class="meta">${meta}</p>${why}${building || level >= max ? '' : payWarn(chk)}${more}</article>`;
  }).join('');
}

function recruitBlock(id, m) {
  const { s, c, info } = m;
  const opts = arr(info.recruit);
  const bar = (c.b && c.b.barracks) || 0;
  const tiles = UNIT_ORDER.map(u => {
    const U = (D.UNITS && D.UNITS[u]) || { fa: u, batch: 0 };
    const o = opts.find(x => x && (x.u === u || x.id === u)) || {};
    const chk = can({ t: 'recruit', city: id, u });
    const cost = costOf(chk.ok ? chk : o, U.cost);
    const batch = o.n || o.batch || U.batch;
    const up = o.upkeep != null ? o.upkeep : Math.round(batch * (U.upkeep || 0));
    const eats = o.eats != null ? o.eats : Math.round(batch * (U.grain || 0));
    const why = chk.ok ? '' : (chk.reason || o.reason || 'اکنون ممکن نیست.');
    const needs = o.needs != null ? o.needs : U.needs;
    let short = '';
    if (why) {
      if (needs && bar < needs) short = bar === 0 ? 'سربازخانه ندارد' : `سربازخانهٔ درجهٔ ${n(needs)}`;
      else if (arr(c.queue).length >= bar && bar > 0) short = 'این ماه پر است';
      else if (cost && cost.gold && s && s.gold < cost.gold) short = `${n(cost.gold - s.gold)} تومان کم`;
      else short = shortText(why);
    }
    return `<button type="button" class="utile${why ? ' off' : ''}" data-a="recruit" data-city="${id}" data-u="${u}" data-coach="recruit-${u}"${why ? ` aria-disabled="true" data-why="${esc(why)}"` : ''}>
      <span class="un">${ic(u)}<b>${n(batch)} ${esc(U.short || U.fa)}</b></span>
      <span class="uc">${cost && cost.gold ? `${n(cost.gold)} تومان` : ''}</span>
      <small class="uu">ماهی ${ic('coins')}${n(up)} ${ic('wheat')}${n(eats)}</small>
      ${why ? `<small class="ur">${ic('lock')}${esc(short)}</small>` : chk.payShort > 0 ? `<small class="ur pay">${ic('warn')}مواجب ${n(chk.payShort)} کم</small>` : `<small class="ug">${ic('plus')}بگیر</small>`}
    </button>`;
  }).join('');
  const q = arr(c.queue);
  const queue = q.length ? `<p class="queue">${ic('hourglass')}<span>ماه بعد آماده می‌شوند: ${q.map(x => `${n(x.n)} ${esc((D.UNITS[x.u] || {}).short || x.u)}`).join('، ')}</span></p>` : '';
  return `<section class="sec"><h3>${ic('barracks')} سربازگیری <small>یک‌جا · نگه‌داری ماهانه</small></h3><div class="utiles">${tiles}</div>${queue}</section>`;
}

// ---------------------------------------------------------------- advisors' letters (month end and court)
// r: { who, tone, title, text, detail?, minor?, action?, actionLabel?, cityId?, armyId? }
// A letter: one line of title (with the advisor's glyph and name), one sentence, «بیشتر بخوان» in place,
// and the one-tap remedy. After the remedy: an «انجام شد» stamp; if it failed, the reason under it.
export function letterHtml(r, i, opt = {}) {
  const adv = ADVISOR[r.who] || { fa: r.who || 'دربار', icon: 'scroll' };
  const where = r.cityId ? `data-city="${esc(r.cityId)}"` : r.armyId ? `data-army="${esc(r.armyId)}"` : '';
  let act = '';
  if (r.action && r.action.t) {
    act = opt.done ? `<span class="stamp">${ic('check')}<span>انجام شد</span></span>` : remedyBtn(r.action, r.label || r.actionLabel);
    const why = opt.done ? '' : opt.fail || (can(r.action).ok ? '' : can(r.action).reason || '');
    if (why) act += `<p class="why">${ic('info')}<span>${esc(why)}</span></p>`;
  }
  const det = r.detail ? (opt.open ? `<span class="detail">${esc(r.detail)}</span>` : ` <button type="button" class="more-btn" data-a="more" data-i="${i}">بیشتر بخوانید</button>`) : '';
  return `<div class="letter tone-${toneOf(r.tone)}${where ? ' has-place' : ''}" data-i="${i}" ${where ? `data-a="goto" ${where} role="button" tabindex="0"` : ''} style="--i:${i}">
    <div class="lt"><p class="lh">${ic(adv.icon)}<b>${esc(r.title || adv.role || '')}</b><small>${esc(adv.fa)}</small></p>
    <p class="ltx">${esc(r.text || '')}${det}</p>${act ? `<div class="lact">${act}</div>` : ''}</div>
    ${where ? `<span class="go" aria-hidden="true">${ic('eye')}</span>` : ''}</div>`;
}
export function minorHtml(r) {
  const adv = ADVISOR[r.who] || { fa: '', icon: 'scroll' };
  return `<p class="minor tone-${toneOf(r.tone)}">${ic(adv.icon)}<span>${r.title ? `<b>${esc(r.title)}:</b> ` : ''}${esc(r.text || '')}</span></p>`;
}

// ---------------------------------------------------------------- one-tap remedies
// A sim item (advice, report, objective suggestion) may carry a ready action. We show it as a seal
// that does it; the label comes from the sim when given, else we name it here. Cost is shown before the tap.
export function actionLabel(a) {
  if (!a) return '';
  if (a.label) return a.label;
  const s = st() || { cities: {}, armies: {} };
  switch (a.t) {
    case 'build': { const B = D.BUILDINGS[a.b] || {}; const lv = ((s.cities[a.city] || {}).b || {})[a.b] || 0; return `${lv ? 'ارتقای' : 'ساختن'} ${B.fa || ''} ${cityFa(a.city)}`; }
    case 'recruit': { const U = D.UNITS[a.u] || {}; return `${n(U.batch)} ${U.short || ''} در ${cityFa(a.city)}`; }
    case 'reform': { const R = ((app.sim && app.sim.REFORMS) || {})[a.id] || {}; return R.fa || 'فرمان اصلاح'; }
    case 'road': { const r = sim('roadInfo', a.road) || {}; return r.aFa ? `کاروانسرای راه ${r.aFa} و ${r.bFa}` : 'ساخت کاروانسرا'; }
    case 'khan': { const k = (D.KHANS || {})[a.khan] || {}; return `پیشکش به ${k.fa || 'خان'}`; }
    case 'siege': return { terms: 'فرستادن امان‌نامه', assault: 'فرمان یورش', blockade: 'ادامهٔ محاصره' }[a.mode] || 'محاصره';
    case 'move': { const ar = s.armies[a.army]; return `${(ar && ar.name) || 'سپاه'} رو به ${cityFa(a.to)}`; }
    default: return 'انجامش بده';
  }
}
export function remedyBtn(action, label, extra = '', kicker = '') {
  if (!action || !action.t) return '';
  const chk = can(action);
  const text = String(label || actionLabel(action));
  const g = chk.cost && (typeof chk.cost === 'number' ? chk.cost : chk.cost.gold);
  const cost = g && !/تومان/.test(text) ? ` · ${n(g)} تومان` : '';
  return btn(`${ic(action.t === 'move' ? 'move' : 'seal')}<span>${kicker ? `<small>${esc(kicker)}</small>` : ''}${esc(text)}${cost}</span>`,
    `data-a="do" data-act="${esc(JSON.stringify(action))}"`, `seal small remedy${extra ? ' ' + extra : ''}`, chk.ok ? '' : (chk.reason || 'اکنون ممکن نیست.'))
    + (extra === 'mw' ? '' : payWarn(chk));
}

function armiesHere(id) {
  const s = st();
  const list = arr(s.armies).filter(a => a.at === id);
  if (!list.length) return '';
  return `<section class="sec"><h3>${ic('army')} سپاه در این شهر</h3><div class="chips">${list.map(a =>
    `<button type="button" class="chip side-${a.side}" data-a="sel" data-type="army" data-id="${esc(a.id)}">${banner(a.side)}<span>${esc(a.name || SIDE_FA[a.side])}</span><b>${n((a.inf || 0) + (a.cav || 0))}</b></button>`).join('')}</div></section>`;
}

function supplyRole(id, m) {
  const { c, info } = m;
  const sr = info.supply || info.supplyRole || '';
  const txt = typeof sr === 'string' ? sr : (sr && sr.text) || '';
  const has = c.b && c.b.granary >= 1;
  const line = txt ? txt : has
    ? 'انبار این شهر به سپاهیانی که تا چهار منزل راه دارند آذوقه می‌رساند.'
    : 'این شهر انبار غله ندارد و به سپاه آذوقه نمی‌رساند.';
  return `<section class="sec supply ${has ? 'yes' : 'no'}"><h3>${ic('granary')} آذوقهٔ سپاه</h3><p>${esc(line)}</p></section>`;
}

function roadsBlock(id, m) {
  const rs = arr(m.info.roads);
  if (!rs.length) return '';
  return `<section class="sec"><h3>${ic('road')} راه‌ها</h3>${rs.map(r => {
    const state = r.improved ? 'کاروانسرا دارد' : r.work ? `در دست ساخت · ${monthsFa(r.work.left)}` : r.can && r.can.ok ? 'می‌شود کاروانسرا ساخت' : 'بی‌کاروانسرا';
    return `<button type="button" class="rowbtn" data-a="sel" data-type="road" data-id="${esc(r.road)}">${ic('road')}<span><b>به ${esc(r.toFa || cityFa(r.to))}</b><small>${esc(KIND_FA[r.kind] || '')} · ${esc(state)}</small></span>${ic('back', 'chev')}</button>`;
  }).join('')}</section>`;
}

export function govCity(id) {
  const m = cityModel(id);
  const notes = '';
  const bz = m.c.build;
  const busy = bz ? `<p class="busyline">${ic('lock')}<span>هر شهر هر بار یک ساخت؛ ${esc((D.BUILDINGS[bz.b] || {}).fa || '')} در کار است.</span></p>` : '';
  return `${notes}
    <section class="sec"><h3>${ic('city')} ساختمان‌ها${bz ? '' : ' <small>هر شهر، هر بار یک ساخت</small>'}</h3>${busy}<div class="brows">${buildingCards(id, m)}</div></section>
    ${recruitBlock(id, m)}
    ${armiesHere(id)}
    ${supplyRole(id, m)}
    ${roadsBlock(id, m)}`;
}

// ---------------------------------------------------------------- enemy city (an intelligence report)
function siegeArmy(id) {
  const s = st(); const c = s.cities[id];
  if (c && c.siege && c.siege.army && s.armies[c.siege.army]) return s.armies[c.siege.army];
  return arr(s.armies).find(a => a.side === 'gov' && a.at === id) || null;
}
export function siegeChoices(id, armyId) {
  const s = st(); const c = s.cities[id] || {};
  const info = sim('cityInfo', id) || {};
  const si = info.siege || {};
  const fc = sim('forecast', armyId, id) || {};
  const mode = (c.siege && c.siege.mode) || 'blockade';
  const terms = can({ t: 'siege', army: armyId, mode: 'terms' });
  const assault = can({ t: 'siege', army: armyId, mode: 'assault' });
  const blockade = can({ t: 'siege', army: armyId, mode: 'blockade' });
  const odds = (si.assault && (si.assault.odds || si.assault.oddsFa)) ? si.assault : fc;
  const oddsFa = odds.oddsFa || ODDS_FA[odds.odds] || '';
  const oddsTone = ODDS_TONE[odds.odds] || 'info';
  const giftC = terms.ok && terms.cost ? costOf(terms) : si.terms && si.terms.gift ? { gold: si.terms.gift } : null;
  const termsWhy = terms.ok ? '' : ((si.terms && si.terms.reason) || terms.reason || '');
  const months = c.siege && c.siege.months;
  const row = (m, icon, title, body, chk, extra = '') => `
    <div class="choice ${mode === m ? 'on' : ''}">
      <header>${ic(icon)}<b>${title}</b>${mode === m ? '<span class="tag">دستور کنونی</span>' : ''}</header>
      <p>${body}</p>${extra}
      ${mode === m && m !== 'terms' ? '' : btn(`${ic('seal')}<span>${title}</span>`, `data-a="siege" data-army="${esc(armyId)}" data-mode="${m}"`, 'seal small', chk.ok ? '' : (chk.reason || 'اکنون ممکن نیست.'))}
      ${chk.ok || (mode === m && m !== 'terms') ? '' : `<p class="why">${ic('info')}${esc(chk.reason || '')}</p>`}
    </div>`;
  return `<section class="sec siege"><h3>${ic('siege')} محاصره ${months ? `<small>ماه ${n(months)}</small>` : ''}</h3>
    ${row('blockade', 'hourglass', 'محاصره', esc(si.drop ? `راه‌ها بسته می‌ماند: هر ماه یک ماه از آذوقهٔ شهر کم می‌شود (${n(si.stores != null ? si.stores : c.stores)} ماه مانده) و هواداری شورش ${n(si.drop)} واحد سست‌تر.${si.isolated ? ' شهر از یاران سالار جدا افتاده است.' : ''}` : 'راه‌ها بسته می‌ماند: هر ماه آذوقهٔ شهر کم می‌شود و هواداری شورش سست‌تر.'), blockade)}
    ${row('assault', 'swords', 'یورش', esc(si.assaultText || 'حمله به بارو در پایان ماه. سریع است اما پرتلفات؛ سواره پشت بارو کاری از پیش نمی‌برد و توپ بارو را می‌شکند.'), assault,
      oddsFa ? `<p class="odds tone-${oddsTone}">${ic('swords')}پیش‌بینی: <b>${esc(oddsFa)}</b></p>` : '')}
    ${row('terms', 'scroll', 'امان‌نامه', esc(si.termsText || `اگر هواداری شورش به ${n((si.terms && si.terms.at) || 40)} یا کمتر برسد، شهر در برابر پیشکشی دروازه را باز می‌کند؛ بی‌خونریزی.`), termsWhy ? { ok: false, reason: termsWhy } : terms,
      giftC ? `<p class="odds">${costLine(giftC)}</p>` : '')}
  </section>`;
}

export function enemyCity(id) {
  const m = cityModel(id); const { c, d, info, s } = m;
  const walls = d.walls || 0;
  const garrison = info.garrison != null ? info.garrison : arr(s.armies).filter(a => a.at === id && a.side !== 'gov').reduce((t, a) => t + (a.inf || 0) + (a.cav || 0), 0);
  const est = garrison > 0 ? Math.max(100, Math.round(garrison / 100) * 100) : 0;
  const support = info.support != null ? info.support : c.support;
  const stores = info.stores != null ? info.stores : c.stores;
  const army = siegeArmy(id);
  const sTone = support >= 60 ? 'bad' : support > 40 ? 'warn' : 'good';
  const notes = c.siege ? '' : arr(info.notes).map(t => `<p class="note">${ic('info')}${esc(t)}</p>`).join('');
  return `<p class="intel">${ic('scroll')}<span>گزارش جاسوسان؛ شهری که در دست ما نیست را از نزدیک نمی‌بینیم.</span></p>
    <dl class="facts">
      <div><dt>${ic('siege')}بارو</dt><dd>${WALLS_FA[walls] || ''} ${pips(walls, 3)}</dd></div>
      <div><dt>${ic('army')}پادگان</dt><dd>${est ? `حدود ${n(est)} نفر` : 'بی‌پادگان'}</dd></div>
      ${support != null ? `<div class="wide"><dt>${ic('flag')}هواداری شورش</dt><dd>${meter(support / 100, sTone)}<small>${support > 40 ? 'هنوز پای سالار ایستاده‌اند' : 'آمادهٔ گفت‌وگو'}</small></dd></div>` : ''}
      ${stores != null ? `<div><dt>${ic('wheat')}آذوقهٔ شهر</dt><dd>${stores > 0 ? `${monthsFa(stores)}` : 'تمام شده'}</dd></div>` : ''}
    </dl>${notes}
    ${army && army.side === 'gov' ? siegeChoices(id, army.id) : `<p class="hint">${ic('info')}برای محاصره، سپاهی را به این شهر بفرستید. ${support != null && support <= 40 ? 'هواداری شورش سست است: امان‌نامه ممکن است.' : ''}</p>`}
    ${armiesHere(id)}`;
}

// ---------------------------------------------------------------- khan city
export function khanCity(id) {
  const m = cityModel(id); const { d, info, s } = m;
  const kid = (m.c && m.c.khan) || d.khan;
  const K = (D.KHANS && D.KHANS[kid]) || {};
  const ks = (s.khans && s.khans[kid]) || {};
  const stance = ks.stance || K.stance;
  const ki = info.khan || {};
  const chk = can({ t: 'khan', khan: kid });
  const gift = costOf(chk.ok ? chk : ki, ki.gift != null ? ki.gift : K.gift);
  const cond = ki.need || ki.condition || (stance === 'wavering'
    ? 'یکی از سپاهیان ما با دست‌کم ۱٬۰۰۰ نفر در همسایگی او باشد.'
    : 'سپاهی از ما، دست‌کم به نیروی سواران او، در شهر او یا شهر همسایه باشد.');
  const seat = K.seat && K.seat !== id ? `<p class="note">${ic('info')}این شهر از آنِ ${esc(K.fa || '')} است؛ نشیمن او ${esc(cityFa(K.seat))} است.</p>` : '';
  const stTone = stance === 'gov' ? 'good' : stance === 'wavering' ? 'warn' : 'bad';
  return `<div class="khan">
      <p class="who"><b>${esc(K.fa || '')}</b><small>${esc(K.tribe || '')}</small></p>
      <p class="stance tone-${stTone}">${banner(stance === 'gov' ? 'gov' : 'khan')}<span>${esc(ki.stanceFa || STANCE_FA[stance] || '')}</span></p>
      ${ki.riders ? `<p class="note">${ic('cav')}سواران خان: حدود ${n(Math.round(ki.riders / 100) * 100)} نفر</p>` : ''}
      ${seat}
    </div>
    ${stance !== 'gov' ? `<section class="sec"><h3>${ic('scroll')} شرط بیعت</h3>
      <p>${esc(cond)}</p>
      ${costLine(gift)}
      ${btn(`${ic('seal')}<span>پیشکش بفرست</span>`, `data-a="khan" data-khan="${esc(kid)}"`, 'seal', chk.ok ? '' : (chk.reason || 'اکنون ممکن نیست.'))}${payWarn(chk)}
      ${chk.ok ? '<p class="ok">' + ic('check') + 'شرط فراهم است. خان بیعت می‌کند و سوارانش به ما می‌پیوندند.</p>' : `<p class="why">${ic('info')}${esc(chk.reason || '')}</p>`}
      <p class="mute">راه دیگر: محاصره، مانند هر شهر دیگر.</p>
    </section>` : ''}
    ${stance === 'hostile' || m.c.owner === 'rebel' ? enemyFacts(id, m) : ''}
    ${armiesHere(id)}`;
}
function enemyFacts(id, m) {
  const army = siegeArmy(id);
  return army && army.side === 'gov' ? siegeChoices(id, army.id) : '';
}

// ---------------------------------------------------------------- army
export function armyPanel(id) {
  const s = st(); const a = s && s.armies[id];
  if (!a) return '<p class="mute">این سپاه دیگر نیست.</p>';
  const info = sim('armyInfo', id) || {};
  const ours = a.side === 'gov';
  const men = (a.inf || 0) + (a.cav || 0);
  const comp = UNIT_ORDER.filter(u => a[u]).map(u => `<span class="comp">${ic(u)}<b>${n(a[u])}</b><small>${esc((D.UNITS[u] || {}).short || u)}</small></span>`).join('') || '<span class="mute">خالی</span>';
  if (!ours) {
    const est = Math.max(100, Math.round(men / 100) * 100);
    return `<p class="intel">${ic('scroll')}<span>گزارش جاسوسان</span></p><dl class="facts"><div><dt>${ic('army')}نیرو</dt><dd>حدود ${n(est)} نفر${a.art ? ` و ${n(a.art)} توپ` : ''}</dd></div>
      <div><dt>${ic('city')}جا</dt><dd>${esc(cityFa(a.at))}</dd></div></dl>${arr(info.notes).map(t => `<p class="note">${ic('info')}${esc(t)}</p>`).join('')}`;
  }
  const supplied = info.supplied != null ? info.supplied : a.supplied;
  const from = info.supplyFrom ? cityFa(info.supplyFrom) : '';
  const upkeep = info.upkeep != null ? info.upkeep : Math.round((a.inf || 0) * 0.09 + (a.cav || 0) * 0.13 + (a.art || 0) * 10);
  const eats = info.eats != null ? info.eats : Math.round((a.inf || 0) * 0.1 + (a.cav || 0) * 0.14 + (a.art || 0));
  const c = s.cities[a.at] || {};
  const besieging = c.siege && c.siege.army === id;
  const enemyHere = c.owner === 'rebel' || (c.owner === 'khan' && s.khans && c.khan && s.khans[c.khan] && s.khans[c.khan].stance === 'hostile');
  const eta = info.order && info.order.eta;
  const order = a.dest && a.dest !== a.at
    ? `در راه ${esc(cityFa(a.dest))}${eta ? ` · ${monthsFa(eta)} دیگر` : ''}`
    : besieging ? `محاصرهٔ ${esc(cityFa(a.at))}` : `ایستاده در ${esc(cityFa(a.at))}`;
  const others = arr(s.armies).filter(o => o.id !== id && o.side === 'gov' && o.at === a.at);
  const canMove = can({ t: 'move', army: id, to: a.at });
  const moveWhy = app.busy ? 'ماه در حال گذر است.' : '';
  return `
    <div class="comps">${comp}</div>
    <dl class="facts">
      <div><dt>${ic('swords')}توان</dt><dd>${n(info.power != null ? info.power : men)}</dd></div>
      <div><dt>${ic('city')}جا</dt><dd>${esc(cityFa(a.at))}</dd></div>
      <div class="wide ${supplied ? 'ok' : 'bad'}"><dt>${ic('wheat')}آذوقه</dt><dd>${supplied ? `می‌رسد${from ? ' از ' + esc(from) : ''}` : 'نمی‌رسد: هر ماه ۸٪ از مردان را از دست می‌دهد و ضعیف‌تر می‌جنگد'}</dd></div>
      <div class="wide"><dt>${ic('coins')}هزینهٔ ماهانه</dt><dd>${n(upkeep)} تومان و ${n(eats)} خروار غله</dd></div>
      <div class="wide"><dt>${ic('flag')}دستور</dt><dd>${order}</dd></div>
    </dl>
    ${arr(info.notes).map(t => `<p class="note">${ic('info')}${esc(t)}</p>`).join('')}
    <div class="actions">
      ${btn(`${ic('move')}<span>حرکت</span>`, `data-a="move" data-army="${esc(id)}" data-coach="move"`, 'seal', moveWhy)}
      ${a.dest && a.dest !== a.at ? btn(`${ic('close')}<span>لغو حرکت</span>`, `data-a="cancel-move" data-army="${esc(id)}"`, 'ghost', canMove && canMove.ok === false && canMove.reason ? '' : '') : ''}
      ${btn(`${ic('split')}<span>جدا کردن</span>`, `data-a="split" data-army="${esc(id)}"`, 'ghost', men + (a.art || 0) < 2 ? 'برای جدا کردن، سپاه باید بیش از یک دسته داشته باشد.' : '')}
      ${others.length ? others.map(o => btn(`${ic('merge')}<span>یکی شدن با ${esc(o.name || 'سپاه')}</span>`, `data-a="merge" data-army="${esc(id)}" data-into="${esc(o.id)}"`, 'ghost')).join('') : ''}
    </div>
    ${enemyHere || besieging ? siegeChoices(a.at, id) : ''}`;
}

// ---------------------------------------------------------------- road
export function roadPanel(id) {
  const s = st(); const r = (D.roadById && D.roadById[id]) || {}; const rs = (s && s.roads[id]) || {};
  const ri = sim('roadInfo', id) || {};
  const chk = can({ t: 'road', road: id });
  const state = rs.improved ? 'کاروانسرا دارد و هموار است' : rs.work ? `در دست ساخت · ${monthsFa(rs.work.left)} مانده` : 'بی‌کاروانسرا';
  const cost = costOf(chk.ok ? chk : null, ri.workCost);
  const effect = `کاروانسرا و راه هموار: بهای گذر و آذوقه‌رسانی از ${n(r.cost)} به ۱ می‌رسد؛ سپاه تندتر می‌رود و آذوقه دورتر می‌رسد.`;
  return `<dl class="facts">
      <div class="wide"><dt>${ic('road')}راه</dt><dd>${esc(cityFa(r.a))} تا ${esc(cityFa(r.b))}</dd></div>
      <div><dt>${ic('map')}گونه</dt><dd>${esc(KIND_FA[r.kind] || '')}</dd></div>
      <div><dt>${ic('flag')}وضع</dt><dd>${esc(state)}</dd></div>
      <div><dt>${ic('move')}بهای گذر</dt><dd>${n(rs.improved ? 1 : r.cost)}</dd></div>
    </dl>
    ${rs.improved || rs.work ? '' : `<section class="sec"><h3>${ic('road')} ${esc(ri.workFa || 'هموار کردن راه')}</h3><p class="eff">${esc(effect)}</p>
      ${costLine(cost, r.len)}
      ${btn(`${ic('seal')}<span>هموار کن</span>`, `data-a="road" data-road="${esc(id)}"`, 'seal', chk.ok ? '' : (chk.reason || 'اکنون ممکن نیست.'))}${payWarn(chk)}
      ${chk.ok ? '' : `<p class="why">${ic('info')}${esc(chk.reason || '')}</p>`}</section>`}`;
}

// ---------------------------------------------------------------- titles
export function placeTitle(type, id) {
  const s = st();
  if (type === 'city') {
    const d = cityData(id) || {}; const c = (s && s.cities[id]) || {};
    let side = c.owner || d.owner;
    if (side === 'khan' && s.khans && c.khan && s.khans[c.khan] && s.khans[c.khan].stance === 'gov') side = 'gov';
    const sub = `${TIER_FA[d.tier] || ''} · ${side === 'gov' ? 'دولت' : side === 'rebel' ? 'سالار' : 'خان'}`;
    return { icon: banner(side), title: d.fa || id, sub, note: d.note || '' };
  }
  if (type === 'army') {
    const a = s && s.armies[id];
    return { icon: banner(a ? a.side : 'gov'), title: (a && a.name) || 'سپاه', sub: a ? `${SIDE_FA[a.side] || ''} · ${n((a.inf || 0) + (a.cav || 0))} نفر` : '' };
  }
  if (type === 'road') {
    const r = (D.roadById && D.roadById[id]) || {};
    return { icon: ic('road'), title: `راه ${cityFa(r.a)} و ${cityFa(r.b)}`, sub: KIND_FA[r.kind] || '' };
  }
  return { icon: '', title: '', sub: '' };
}
export function cityKind(id) {
  const s = st(); const c = s && s.cities[id]; if (!c) return 'none';
  if (c.owner === 'gov') return 'gov';
  if (c.owner === 'khan') return 'khan';
  return 'rebel';
}
export { costLine, costOf, pips };
