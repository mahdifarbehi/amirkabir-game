// Small shared helpers for the ui. No game rules here: everything the player is told comes from the sim,
// the ui only formats, lays out and forwards taps to app.act().
import { app } from '../app.js';
import * as D from '../sim/data.js';

export { app, D };

const FA = '۰۱۲۳۴۵۶۷۸۹';
export const faDigits = s => String(s).replace(/[0-9]/g, d => FA[d]);

// Persian number with thousands separator. (data.js faNum groups after converting the digits, so its
// separator never appears; we group first.)
export function n(v) {
  if (v == null || v === '' || !Number.isFinite(+v)) return '—';
  const x = Math.round(+v);
  const s = String(Math.abs(x)).replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
  return (x < 0 ? '−' : '') + faDigits(s);
}
// signed, isolated left-to-right so the sign sits on the left of the digits; class gives the colour
export function sn(v, cls = '') {
  if (v == null || !Number.isFinite(+v)) return '';
  const x = Math.round(+v);
  const tone = x > 0 ? 'up' : x < 0 ? 'down' : 'flat';
  return `<span class="num ${tone} ${cls}" dir="ltr">${x > 0 ? '+' : x < 0 ? '−' : '±'}${n(Math.abs(x))}</span>`;
}
export const pct = v => faDigits(Math.round(v)) + '٪';

// HTML escape for every string that comes from the sim or the save
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = s => (s == null ? '' : String(s).replace(/[&<>"']/g, c => ESC[c]).replace(/[\u200E\u200F]/g, ''));

export const monthFa = m => (D.MONTHS && D.MONTHS[(m - 1 + 12) % 12]) || '';
export const dateFa = d => (d ? `${monthFa(d.m)} ${faDigits(d.y)}` : '');
export const cityFa = id => (D.cityById && D.cityById[id] ? D.cityById[id].fa : String(id || ''));
export const cityData = id => (D.cityById && D.cityById[id]) || null;
export const MAX_TURNS = D.MAX_TURNS || 36;
export const maxTurns = () => (app.game && app.game.state && app.game.state.maxTurns) || MAX_TURNS;

export const SIDE_FA = { gov: 'دولت', rebel: 'سالار', khan: 'خان' };
export const STANCE_FA = { hostile: 'دشمن', wavering: 'دودل', gov: 'هوادار دولت' };
export const ADVISOR = {
  mostowfi: { fa: 'میرزا یوسف مستوفی', role: 'خزانه', icon: 'coins' },
  sardar: { fa: 'سردار', role: 'سپاه', icon: 'swords' },
  anbardar: { fa: 'انباردار', role: 'غله', icon: 'wheat' },
  monshi: { fa: 'منشی', role: 'وقایع', icon: 'quill' },
};
export const ODDS_TONE = { crushing: 'good', good: 'good', even: 'warn', poor: 'bad', hopeless: 'bad' };
export const ODDS_FA = { crushing: 'برتری قاطع', good: 'برتری', even: 'برابر', poor: 'ضعف', hopeless: 'ضعف سخت' };
export const UNIT_ORDER = ['inf', 'cav', 'art'];
export const BUILD_ORDER = ['bazaar', 'farm', 'granary', 'barracks'];

// Call into the sim defensively: a missing method or a throw never breaks a screen. Warn once per key.
const warned = new Set();
export function sim(name, ...args) {
  const g = app.game;
  if (!g || typeof g[name] !== 'function') return undefined;
  try { return g[name](...args); } catch (e) {
    const k = name + ':' + e.message;
    if (!warned.has(k)) { warned.add(k); console.warn('[ui] game.' + name + ' threw', e); }
    return undefined;
  }
}
export const can = action => sim('can', action) || { ok: false, reason: '' };
export const st = () => (app.game && app.game.state) || null;
export const arr = v => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []);

// tiny DOM helpers
export function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// a button string. A disabled button stays tappable (aria-disabled) so a tap can say why.
export function btn(label, attrs = '', cls = '', why = '') {
  const dis = why ? ` aria-disabled="true" data-why="${esc(why)}"` : '';
  return `<button type="button" class="${cls}"${dis} ${attrs}>${label}</button>`;
}

// tone class from a sim tone
export const toneOf = t => (t === 'good' || t === 'warn' || t === 'bad' ? t : 'info');

// a horizontal meter 0..1
export const meter = (v, tone = '') => `<span class="meter ${tone}"><i style="width:${Math.max(0, Math.min(1, +v || 0)) * 100}%"></i></span>`;

export function trustTone(t) { return t >= 55 ? 'good' : t >= 30 ? 'warn' : 'bad'; }

// short months text: "۲ ماه"
export const monthsFa = k => (k == null ? '' : `${n(k)} ماه`);
