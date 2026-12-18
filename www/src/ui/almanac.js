// «دانشنامه»: the in-game almanac (www/src/sim/almanac.js). Four paper tabs: شهرها، کسان، واژه‌ها، گاه‌شمار.
// Shown as a sheet from the main menu and as a sub-tab of the court; each town panel has «درباره این شهر».
import { esc, arr, cityFa } from './util.js';
import { ic } from './icons.js';
import { sheet } from './layers.js';
import { sfx } from '../audio.js';
import { ALMANAC } from '../sim/almanac.js';

const A = ALMANAC || {};
export const ALM_TABS = [['towns', 'شهرها'], ['people', 'کسان'], ['terms', 'واژه‌ها'], ['timeline', 'گاه‌شمار']];
const unsure = e => (e && e.sure === false ? '<span class="unsure">روایت نامطمئن</span>' : '');

function entries(tab) {
  if (tab === 'towns') return Object.entries(A.towns || {}).map(([id, t]) => ({ id, title: t.title || cityFa(id), text: t.text, sure: t.sure }));
  if (tab === 'timeline') return arr(A.timeline).map(t => ({ title: t.when, text: t.text, sure: t.sure }));
  return arr(A[tab]);
}
// the body of a tab (shared by the sheet and the court sub-tab)
export function almanacHtml(tab) {
  const list = entries(tab);
  return `<div class="alm-tabs seg">${ALM_TABS.map(([k, fa]) => `<button type="button" data-a="alm-tab" data-t="${k}" class="${k === tab ? 'on' : ''}">${fa}</button>`).join('')}</div>
    ${A.note ? `<p class="alm-note">${ic('info')}<span>${esc(A.note)}</span></p>` : ''}
    <div class="alm-list${tab === 'timeline' ? ' tl' : ''}">${list.length ? list.map(e => `<article class="alm">
      <h4>${esc(e.title || '')}${e.role ? ` <small>${esc(e.role)}</small>` : ''}${unsure(e)}</h4><p>${esc(e.text || '')}</p></article>`).join('') : '<p class="empty">این بخش هنوز نوشته نشده است.</p>'}</div>`;
}

let tabNow = 'towns';
export function almanacSheet() {
  const draw = () => `<div class="illum"></div><div class="head">${ic('scroll')}<h2>دانشنامه</h2></div><div class="body">${almanacHtml(tabNow)}</div>
    <div class="actions"><button type="button" class="ghost" data-a="close-sheet">بستن</button></div>`;
  sheet({
    id: 'almanac', cls: 'almanac', html: draw(),
    onClick: (e, el, api) => {
      const b = e.target.closest('[data-a="alm-tab"]'); if (!b) return;
      tabNow = b.dataset.t; sfx('page'); api.set(draw());
    },
  });
  sfx('open');
}

// «درباره این شهر»: one tap opens the town's entry in its panel
export function aboutTown(id, open) {
  const t = A.towns && A.towns[id];
  if (!t || !t.text) return '';
  return `<section class="sec about-town"><button type="button" class="link" data-a="about-town" data-id="${esc(id)}" aria-expanded="${!!open}">${ic('scroll')}<span>درباره این شهر</span>${ic('back', 'tog' + (open ? ' open' : ''))}</button>
    ${open ? `<p class="atext">${esc(t.text)}${unsure(t)}</p>` : ''}</section>`;
}
