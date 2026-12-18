// QA playtest (QA lead): plays the game through the REAL interface by touch, like a phone player.
// Runs INSIDE the lab box only (never on claude-dev):
//   NODE_PATH=/srv/tools/node_modules node tests/qa/play.mjs MODE [maxMonths]
// MODE  main      800x360 touch, landscape phone: menu -> intro -> a whole campaign to an ending, plus
//                 settings, the Android back button, save + reload + continue, peace / menu / new game.
//       portrait  390x844 touch, first 3 months.      wide  1280x720, first 3 months.
//       defeat    both defeat endings; the months before the last are driven through window.app.game
//                 (setup only), the last month and the end screen are tapped.
// How it plays: each month it reads what is on screen (the coach bubble, the objective chip and its
// suggestions, the advisors' letters with their one-tap seals, the battle sheet, decisions) and taps visible
// controls found by their Persian text (a CSS class only as a fallback, which is logged). If a control cannot
// be found or is covered, it logs where and why, takes a screenshot, and does that one step through
// window.app (logged as [APP]) so the rest of the campaign still gets tested. State is read only to measure.
// Output: out/qa/<prefix>NN-name.png, out/qa/<mode>.log, out/qa/<mode>.json
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('/srv/tools/node_modules/');
const { chromium } = require('playwright-core');

const MODE = process.argv[2] || 'main';
const MAXM = +(process.argv[3] || (MODE === 'main' ? 40 : 3));
const BASE = process.env.BASE || 'http://127.0.0.1:8080/';
const OUT = 'out/qa';
const PREFIX = { main: '', portrait: 'p-', wide: 'w-', defeat: 'd-' }[MODE] ?? MODE + '-';
const [VW, VH, PHONE] = { main: [800, 360, true], portrait: [390, 844, true], wide: [1280, 720, false], defeat: [800, 360, true] }[MODE] || [800, 360, true];
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) if (f.endsWith('.png') && (PREFIX ? f.startsWith(PREFIX) : /^\d/.test(f))) fs.rmSync(`${OUT}/${f}`);

const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: PHONE ? 2 : 1, hasTouch: true, isMobile: PHONE, locale: 'fa-IR' });
const page = await ctx.newPage();

// ------------------------------------------------------------------ records
const slowTaps = [];
const LOG = [], issues = [], errors = [], months = [], audits = [], appSteps = [], battles = [], decisions = [], captures = [], tests = [];
let curMonth = 0, phase = 'setup', totalTaps = 0, N = 0, ending = null, seed = null;
const seen = new Set();
const shots = [];
let rec = { month: 0, taps: 0 };
const log = m => { const line = `[m${curMonth} ${phase}] ${m}`; LOG.push(line); console.log(line); };
page.on('console', m => { const t = m.type(); if (t === 'error' || t === 'warning') errors.push({ month: curMonth, phase, type: t, text: m.text().slice(0, 300) }); });
page.on('pageerror', e => errors.push({ month: curMonth, phase, type: 'pageerror', text: String(e).slice(0, 400) }));
page.on('response', r => { if (r.status() >= 400) errors.push({ month: curMonth, phase, type: 'http', text: r.status() + ' ' + r.url() }); });

const slug = s => String(s).replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 40) || 'x';
async function shot(name) {
  N++;
  const f = `${OUT}/${PREFIX}${String(N).padStart(2, '0')}-${slug(name)}.png`;
  try { await page.screenshot({ path: f }); shots.push(f); log('shot ' + f); } catch (e) { log('shot failed ' + e.message.split('\n')[0]); }
  return f;
}
const test = (name, ok, detail = '') => { tests.push({ name, ok, detail, month: curMonth }); log(`TEST ${ok ? 'PASS' : 'FAIL'} ${name} ${detail}`); };
async function issue(what, why, takeShot = true) {
  const f = takeShot ? await shot('stuck-' + what) : '';
  issues.push({ month: curMonth, phase, what, why, shot: f });
  log(`STUCK ${what}: ${why}`);
}
const wait = ms => page.waitForTimeout(ms);
const ev = (fn, arg) => page.evaluate(fn, arg);
async function vis(sel) { const l = page.locator(sel); return (await l.count()) > 0 && await l.first().isVisible().catch(() => false); }

// a visible button in `scope` whose text matches `re`; else the CSS fallback (logged); else null
async function btn(scope, re, css) {
  const l = page.locator(`${scope} :is(button,[role="button"]):visible`, { hasText: re });
  if (await l.count()) return l.first();
  if (css) {
    const l2 = page.locator(`${css}:visible`);
    if (await l2.count()) { log(`note: no visible button with text ${re} in ${scope}; used selector ${css}`); issues.push({ month: curMonth, phase, what: 'text-miss', why: `${re} not found by text in ${scope}; selector ${css} worked`, shot: '' }); return l2.first(); }
  }
  return null;
}
// who is on top of the element's centre (empty string = the element itself)
async function coverInfo(loc) {
  return loc.evaluate(el => {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return 'zero size';
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return `off screen at ${Math.round(x)},${Math.round(y)}`;
    const top = document.elementFromPoint(x, y);
    if (!top) return 'nothing at point';
    if (el === top || el.contains(top)) return '';
    const d = e => (e ? e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).slice(0, 3).join('.') : '') : '');
    const anc = top.closest('.ui-coach,.ui-toast,.ui-pop,.ui-sheetwrap,.ui-panel,.ui-letters,.ui-battle,.ui-blocker,.ui-top,.ui-bottom,.ui-obj,.ui-pickbar,.ui-month,.ui-battlechip,.ui-decchip');
    return `covered by ${d(top)}${anc && anc !== top ? ' inside ' + d(anc) : ''}`;
  }).catch(e => 'n/a: ' + e.message.split('\n')[0]);
}
async function tap(loc, what, after = 330) {
  if (!loc) { await issue(what, 'control not found on screen'); return false; }
  try {
    await loc.scrollIntoViewIfNeeded({ timeout: 2500 }).catch(() => {});
    let cov = await coverInfo(loc);
    if (cov && !cov.startsWith('n/a')) { await wait(700); cov = await coverInfo(loc); }
    if (cov && /ui-toast/.test(cov)) {                       // a toast sits on the control: note it, wait it out
      issues.push({ month: curMonth, phase, what: 'toast-over-control', why: `${what}: ${cov}`, shot: await shot('toast-over-' + what) });
      await wait(3200); cov = await coverInfo(loc);
    }
    if (cov && !cov.startsWith('n/a')) { await issue(what, cov); return false; }
    try { await loc.tap({ timeout: 9000 }); }
    catch (e1) {                                             // the box renders in software and is shared: one slow retry
      const c2 = await coverInfo(loc);
      if (c2) throw e1;
      slowTaps.push({ month: curMonth, what, err: (e1.message || '').split('\n').slice(0, 4).join(' | ').slice(0, 300) });
      await loc.tap({ timeout: 15000 });
    }
    rec.taps++; totalTaps++;
    log('tap ' + what);
    await wait(after);
    return true;
  } catch (e) {
    const cov = await coverInfo(loc);
    await issue(what, (e.message || '').split('\n').slice(0, 5).join(' | ').slice(0, 400) + (cov ? ' | ' + cov : ''));
    return false;
  }
}
async function back(what) {
  const handled = await ev(() => { const e = new Event('backbutton', { cancelable: true }); document.dispatchEvent(e); return e.defaultPrevented; });
  rec.taps++; totalTaps++;
  log(`backbutton (${what}) handled=${handled}`);
  await wait(450);
  return handled;
}
async function appDo(what, fnBody, arg) {
  const r = await ev(([b, a]) => { try { return { ok: true, r: (new Function('app', 'arg', b))(window.app, a) }; } catch (e) { return { ok: false, err: String(e) }; } }, [fnBody, arg ?? null]);
  appSteps.push({ month: curMonth, phase, what, r: JSON.stringify(r).slice(0, 300) });
  log(`[APP] ${what}: ${JSON.stringify(r).slice(0, 200)}`);
  return r;
}
const appAct = (what, action) => appDo(what, 'const r = app.act(arg); return r && { ok: r.ok, reason: r.reason };', action);
const mark = () => ev(() => { window.__fp = window.app.game ? window.app.game.serialize() : ''; });
const changed = () => ev(() => (window.app.game ? window.app.game.serialize() : '') !== window.__fp);
const S = () => ev(() => { const g = window.app.game; if (!g) return null; const s = g.state; return { turn: s.turn, date: s.date, gold: Math.round(s.gold), grain: Math.round(s.grain), trust: s.trust, over: s.over ? s.over.result : null, seed: s.seed, diff: s.difficulty, gov: Object.values(s.cities).filter(c => c.owner === 'gov').map(c => c.id), armies: Object.values(s.armies).filter(a => a.side === 'gov').map(a => ({ id: a.id, name: a.name, at: a.at, dest: a.dest, men: a.inf + a.cav, art: a.art })), sieges: Object.values(s.cities).filter(c => c.siege).map(c => ({ city: c.id, army: c.siege.army, mode: c.siege.mode, months: c.siege.months })), battle: !!(g.pendingBattle && g.pendingBattle()), busy: window.app.busy }; });
const cityFa = id => ev(i => (window.app.sim.CITIES.find(c => c.id === i) || {}).fa || i, id);

// ------------------------------------------------------------------ on-screen checks
async function audit(where) {
  const r = await ev(() => {
    const visEl = e => { const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return false; const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth; };
    const root = document.getElementById('ui');
    const txt = (root ? root.innerText : '') + '\n' + ((document.getElementById('map-labels') || {}).innerText || '');
    const latinDigits = [...new Set(txt.match(/\S*[0-9]\S*/g) || [])].slice(0, 8);
    const latinWords = [...new Set(txt.match(/[A-Za-z]{3,}/g) || [])].slice(0, 8);
    const bidi = /[\u200E\u200F]/.test(document.body.innerText);
    const small = {}; let smallN = 0, btnN = 0;
    for (const b of root.querySelectorAll('button,[role="button"]')) {
      if (!visEl(b)) continue; btnN++;
      const r = b.getBoundingClientRect();
      if (r.height < 44 || r.width < 44) { smallN++; const key = (typeof b.className === 'string' && b.className.trim() ? b.className.trim().split(/\s+/)[0] : b.tagName.toLowerCase()) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + (b.innerText.trim() ? ' «' + b.innerText.trim().replace(/\s+/g, ' ').slice(0, 18) + '»' : ''); small[key] = (small[key] || 0) + 1; }
    }
    const clipped = [];
    for (const e of root.querySelectorAll('b,span,small,p,h1,h2,h3,h4,button,dd,dt,li,em,i')) {
      if (!visEl(e) || !e.clientWidth) continue;
      const cs = getComputedStyle(e);
      const hid = cs.overflowX === 'hidden' || cs.overflowX === 'clip' || cs.textOverflow === 'ellipsis';
      if (hid && e.scrollWidth > e.clientWidth + 2) clipped.push(`«${(e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40)}» ${e.tagName.toLowerCase()}.${(typeof e.className === 'string' ? e.className : '').split(' ')[0]} ${e.scrollWidth}>${e.clientWidth}`);
      if ((cs.overflowY === 'hidden' || cs.overflowY === 'clip') && e.scrollHeight > e.clientHeight + 3 && e.clientHeight > 0 && e.clientHeight < 120) clipped.push(`(v) «${(e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40)}» ${e.tagName.toLowerCase()}.${(typeof e.className === 'string' ? e.className : '').split(' ')[0]} ${e.scrollHeight}>${e.clientHeight}`);
    }
    let minFont = 99, minFontText = '', tinyText = 0;
    for (const e of root.querySelectorAll('*')) {
      if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
      if (!visEl(e)) continue;
      const fs = parseFloat(getComputedStyle(e).fontSize);
      if (fs < 11) tinyText++;
      if (fs < minFont) { minFont = fs; minFontText = e.textContent.trim().slice(0, 30); }
    }
    // numbers on screen (a rough count of numerals the player sees right now)
    const numerals = (txt.match(/[۰-۹0-9][۰-۹0-9٬,]*/g) || []).length;
    return { latinDigits, latinWords, bidi, btnN, smallN, small, clipped: clipped.slice(0, 10), minFont, minFontText, tinyText, numerals };
  }).catch(e => ({ err: e.message.split('\n')[0] }));
  audits.push({ where, month: curMonth, ...r });
  return r;
}

// ------------------------------------------------------------------ measuring a month
async function available() {
  return ev(() => {
    const g = window.app.game, s = g.state, k = {};
    const add = (kind, a) => { try { if (g.can(a).ok) k[kind] = (k[kind] || 0) + 1; } catch (e) { /* */ } };
    for (const c of Object.values(s.cities)) if (c.owner === 'gov') {
      for (const b of ['bazaar', 'farm', 'granary', 'barracks']) add('build', { t: 'build', city: c.id, b });
      for (const u of ['inf', 'cav', 'art']) add('recruit', { t: 'recruit', city: c.id, u });
    }
    for (const r of Object.keys(s.roads)) add('road', { t: 'road', road: r });
    for (const r of (g.reforms ? g.reforms() : [])) add('reform', { t: 'reform', id: r.id });
    for (const kh of (g.khans ? g.khans() : [])) add('khan', { t: 'khan', khan: kh.id });
    for (const a of Object.values(s.armies)) if (a.side === 'gov') { k.move = (k.move || 0) + 1; for (const m of ['terms', 'assault']) add('siege', { t: 'siege', army: a.id, mode: m }); }
    const o = g.objective() || {}; const adv = g.advice() || [];
    const total = Object.values(k).reduce((t, v) => t + v, 0);
    return { kinds: k, kindsN: Object.keys(k).length, total, suggest: (o.suggest || []).filter(x => g.can(x.action).ok).length, advActions: adv.filter(a => a.action && g.can(a.action).ok).length, objective: o.title || '', objId: o.id, urgent: o.urgent || null };
  });
}

// ------------------------------------------------------------------ sheets that confirm an action
async function handleSheets() {
  for (let k = 0; k < 3; k++) {
    await wait(260);
    if (await vis('.ui-sheet.forecast')) {
      if (!seen.has('forecast')) { seen.add('forecast'); await shot('forecast-sheet'); await audit('forecast sheet'); }
      const go = await btn('.ui-sheet.forecast', /فرمان حرکت/, '.ui-sheet.forecast [data-a="go"]');
      if (go && (await go.getAttribute('aria-disabled')) === 'true') {
        await issue('forecast-go-disabled', 'go is disabled: ' + await go.getAttribute('data-why'));
        await tap(await btn('.ui-sheet.forecast', /انصراف/, '.ui-sheet.forecast [data-a="close-sheet"]'), 'انصراف');
        continue;
      }
      if (!(await tap(go, 'فرمان حرکت'))) await back('close forecast after a failed tap');
      continue;
    }
    if (await vis('.ui-sheet.confirm')) {
      if (!seen.has('confirm')) { seen.add('confirm'); await shot('confirm-seal-sheet'); await audit('confirm sheet'); }
      const ok = await btn('.ui-sheet.confirm', /مُهر کن|مهر کن/, '.ui-sheet.confirm [data-a="ok"]');
      if (!(await tap(ok, 'مُهر کن'))) await back('close confirm after a failed tap');
      continue;
    }
    break;
  }
}

// ------------------------------------------------------------------ the map: tap a town's name
// Two-finger pinch and one-finger drag, as a player does when the town is not in view (CDP touch events).
let cdp = null;
async function touches(frames) {
  if (!cdp) cdp = await ctx.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: frames[0] });
  for (const f of frames.slice(1)) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: f }); await wait(18); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  rec.taps++; totalTaps++; rec.gestures = (rec.gestures || 0) + 1;
  await wait(700);
}
async function freeArea() {
  return ev(() => {
    const W = innerWidth, H = innerHeight, q = s => document.querySelector(s);
    let t = (q('.ui-top') || { getBoundingClientRect: () => ({ bottom: 50 }) }).getBoundingClientRect().bottom, b = (q('.ui-bottom') || { getBoundingClientRect: () => ({ top: H - 50 }) }).getBoundingClientRect().top, l = 0, r = W;
    const P = [...document.querySelectorAll('.ui-panel, .ui-battle')].find(e => !e.hidden && e.getBoundingClientRect().width);
    if (P) { const pr = P.getBoundingClientRect(); if (H > W) b = Math.min(b, pr.top); else r = Math.min(r, pr.left); }
    return { x: (l + r) / 2, y: (t + b) / 2, w: r - l, h: b - t };
  });
}
const pinchOut = (c, from = 160, to = 40) => touches(Array.from({ length: 9 }, (_, i) => { const d = from + (to - from) * i / 8; return [{ x: c.x - d / 2, y: c.y, id: 1 }, { x: c.x + d / 2, y: c.y, id: 2 }]; }));
const drag = (x1, y1, x2, y2) => touches(Array.from({ length: 10 }, (_, i) => [{ x: x1 + (x2 - x1) * i / 9, y: y1 + (y2 - y1) * i / 9, id: 1 }]));
async function labelAt(fa) {
  const lab = page.locator('#map-labels .ml.city:not(.off)', { hasText: fa }).first();
  if (!(await lab.count())) return null;
  const box = await lab.boundingBox(); if (!box) return null;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const top = await ev(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? (e.id || (typeof e.className === 'string' ? e.className : e.tagName)) : null; }, [x, y]);
  return { x, y, top, on: x > 4 && y > 4 && x < VW - 4 && y < VH - 4 && top === 'map' };
}
async function tapMapCity(id, allowGestures = true) {
  const fa = await cityFa(id);
  let L = await labelAt(fa), tried = [];
  for (let k = 0; allowGestures && k < 4 && !(L && L.on); k++) {
    const c = await freeArea();
    if (!L) { tried.push('pinch'); await pinchOut(c); }                       // not drawn: zoom out
    else {                                                                   // under a panel or off screen: pull it into view
      tried.push('drag');
      const cl = (v, a, b) => Math.max(a, Math.min(b, v));
      const sx = cl(L.x, c.x - c.w / 2 + 12, c.x + c.w / 2 - 12), sy = cl(L.y, c.y - c.h / 2 + 12, c.y + c.h / 2 - 12);
      await drag(sx, sy, cl(sx + (c.x - L.x), c.x - c.w / 2 + 6, c.x + c.w / 2 - 6), cl(sy + (c.y - L.y), c.y - c.h / 2 + 6, c.y + c.h / 2 - 6));
    }
    L = await labelAt(fa);
  }
  if (tried.length) issues.push({ month: curMonth, phase, what: 'map-gestures', why: `to reach «${fa}» on the map: ${tried.join(', ')} -> ${L && L.on ? 'visible' : 'still not tappable'}`, shot: await shot('map-after-gestures-' + id) });
  if (!L) return { ok: false, why: `the label «${fa}» is not shown on the map${tried.length ? ' (after ' + tried.join(', ') + ')' : ''}` };
  if (!L.on) return { ok: false, why: `label «${fa}» at ${Math.round(L.x)},${Math.round(L.y)} is under ${L.top}` };
  await page.touchscreen.tap(L.x, L.y);
  rec.taps++; totalTaps++;
  log(`tap map label «${fa}» at ${Math.round(L.x)},${Math.round(L.y)}${tried.length ? ' after ' + tried.join(', ') : ''}`);
  await wait(450);
  return { ok: true, gestures: tried.length };
}
// close-ups of one element (2x on the phone contexts) to judge Persian shaping and digits
async function closeup(sel, name) {
  const l = page.locator(sel + ':visible').first();
  if (!(await l.count())) return;
  N++; const f = `${OUT}/${PREFIX}${String(N).padStart(2, '0')}-zoom-${slug(name)}.png`;
  try { await l.screenshot({ path: f, timeout: 3000 }); shots.push(f); log('shot ' + f); } catch (e) { log('closeup failed ' + e.message.split('\n')[0]); }
}
async function closePanel(why = '') {
  if (!(await vis('.ui-panel'))) return;
  const l = page.locator('.ui-panel button[aria-label="بستن"]:visible');
  const x = (await l.count()) ? l.first() : await btn('.ui-panel', /^$/, '.ui-panel .phead [data-a="close"]');
  if (!(await tap(x, 'close panel ' + why)) && await vis('.ui-panel')) await back('close panel');
}

// ------------------------------------------------------------------ an army move through the map
async function moveViaMap(armyId, dest) {
  const st = await S(); const a = st.armies.find(x => x.id === armyId); if (!a) return false;
  const destFa = await cityFa(dest);
  log(`--- first army move: ${a.name} (${a.men} men) from ${a.at} to ${dest}, through the map`);
  await mark();
  if (!(await tap(await btn('.ui-bottom', /سپاه/, '.ui-bottom [data-tab="armies"]'), 'سپاه (bottom bar)'))) return false;
  if (!seen.has('armies-tab')) { seen.add('armies-tab'); await shot('armies-tab'); await audit('armies tab'); }
  const esc = String(a.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await tap(await btn('.ui-panel', new RegExp(esc), '.ui-panel .army-row'), 'army row ' + a.name);
  if (!seen.has('army-panel')) { seen.add('army-panel'); await shot('army-panel'); await audit('army panel'); }
  if (!(await tap(await btn('.ui-panel', /^\s*حرکت\s*$/, '.ui-panel [data-a="move"]'), 'حرکت'))) return false;
  await wait(1200);                                         // the map frames the reachable towns
  await shot('pick-destination-on-map'); await audit('pick mode');
  const pickbar = await vis('.ui-pickbar');
  test('pick mode shows the «touch the destination on the map» bar', pickbar);
  let r = await tapMapCity(dest);
  if (!r.ok) {
    await issue('map-pick', r.why);
    await tap(await btn('.ui-panel', new RegExp(destFa), `.ui-panel [data-a="pick"][data-city="${dest}"]`), 'destination list row ' + destFa);
  }
  await wait(400);
  if (await vis('.ui-sheet.forecast')) {
    await shot('forecast-after-map-pick'); seen.add('forecast'); await audit('forecast sheet');
    await tap(await btn('.ui-sheet.forecast', /فرمان حرکت/, '.ui-sheet.forecast [data-a="go"]'), 'فرمان حرکت');
  } else {
    await issue('forecast-missing', 'no forecast sheet after picking the destination');
    await appAct('move army', { t: 'move', army: armyId, to: dest });
  }
  await wait(600);
  await shot('move-ordered');
  const ok = await changed();
  test('first army move through the map was ordered', ok, `${a.name} -> ${dest}`);
  await closePanel('after the move');
  return ok;
}

// ------------------------------------------------------------------ guidance: the coach
async function followCoach(maxSteps = 6) {
  for (let i = 0; i < maxSteps; i++) {
    await wait(350);
    if (!(await vis('.ui-coach'))) return;
    const text = (await page.locator('.ui-coach').innerText()).replace(/\s+/g, ' ').trim();
    const t = page.locator('.coach-target');
    if (!(await t.count()) || !(await t.first().isVisible().catch(() => false))) { log('coach without a visible target: ' + text); if (!seen.has('coach-notarget')) { seen.add('coach-notarget'); await shot('coach-no-target'); } return; }
    const info = await t.first().evaluate(e => ({ next: e.matches('.ui-bottom .next'), coach: e.dataset.coach || '', cls: typeof e.className === 'string' ? e.className : '' }));
    const key = 'coach:' + text;
    if (!seen.has(key)) { seen.add(key); await shot('coach-' + (info.coach || i)); log('coach says: ' + text); rec.coach = (rec.coach || []).concat(text); }
    if (info.next) return;                                       // "press next month": the month loop does that
    if (/حرکت|مقصد/.test(text)) return 'move';                   // the move step: done through the map
    if (!(await tap(t.first(), `coach target (${info.coach || info.cls.split(' ')[0]})`))) return;
    await handleSheets();
  }
}

// ------------------------------------------------------------------ guidance: the objective chip
let mapMoveDone = false;
async function followObjective(maxSteps = 6) {
  const tried = new Set();
  for (let i = 0; i < maxSteps; i++) {
    if ((await S()).over) return;
    const chip = await btn('body', /هدف کنونی/, '.ui-obj');
    if (!chip) { await issue('objective-chip', 'not visible'); return; }
    const chipText = (await chip.innerText()).replace(/\s+/g, ' ').trim();
    if (!rec.objective) rec.objective = chipText.replace(/^هدف کنونی\s*/, '');
    if (!(await tap(chip, 'هدف کنونی'))) {
      // do the first ready suggestion through the app so the campaign goes on
      const r = await appDo('objective suggestion (chip not tappable)', 'const g = app.game; const o = g.objective(); const x = (o.suggest || []).find(s => g.can(s.action).ok); if (!x) return null; const r = app.act(x.action); return { label: x.label, ok: r && r.ok };');
      if (!r.r) return; continue;
    }
    await wait(250);
    if (!(await vis('.ui-pop'))) { await issue('objective-popover', 'tapping the chip opened nothing'); return; }
    if (!seen.has('objective-pop')) { seen.add('objective-pop'); await shot('objective-popover'); await audit('objective popover'); }
    const info = await page.locator('.ui-pop').first().evaluate(p => ({
      title: (p.querySelector('h3') || {}).innerText || '',
      text: p.innerText.replace(/\s+/g, ' ').trim().slice(0, 400),
      sugg: [...p.querySelectorAll('.suggest button')].map(b => ({ t: b.innerText.replace(/\s+/g, ' ').trim(), dis: b.getAttribute('aria-disabled') === 'true', why: b.dataset.why || '', act: b.dataset.act || '' })),
    }));
    if (i === 0) rec.objectiveText = info.text;
    const k = info.sugg.findIndex(s => !s.dis && !tried.has(s.t + s.act));
    if (k < 0) {
      rec.objectiveWaiting = info.sugg.length ? info.sugg.map(s => s.t + (s.dis ? ' (disabled: ' + s.why + ')' : '')).join(' | ') : 'no suggestion';
      await back('close the objective popover');
      return;
    }
    const s = info.sugg[k]; tried.add(s.t + s.act);
    let action = null; try { action = JSON.parse(s.act); } catch (e) { /* */ }
    if (action && action.t === 'move' && !mapMoveDone) {
      await back('close the popover: do the first move on the map');
      mapMoveDone = await moveViaMap(action.army, action.to);
      rec.did.push('move (map) ' + action.to);
      continue;
    }
    await mark();
    const b = page.locator('.ui-pop .suggest button').nth(k);
    if (!(await tap(b, `suggestion «${s.t}»`))) { if (action) await appAct('suggestion ' + s.t, action); }
    await handleSheets();
    if (await changed()) rec.did.push(s.t); else { log(`suggestion «${s.t}» changed nothing`); issues.push({ month: curMonth, phase, what: 'suggestion-no-effect', why: s.t, shot: '' }); }
  }
}

// the ماه بعد badge says some towns could build: a guided player taps the court's "this month's tasks"
async function idleBuild() {
  if (!(await vis('.ui-bottom .next .badge'))) return;
  const n = (await page.locator('.ui-bottom .next .badge').innerText()).trim();
  if (!(await tap(await btn('.ui-bottom', /دربار/, '.ui-bottom [data-tab="court"]'), 'دربار (idle badge ' + n + ')'))) return;
  if (!seen.has('court')) { seen.add('court'); await shot('court-tab'); await audit('court tab'); }
  const row = await btn('.ui-panel', /در دست ساخت ندارد/, '.ui-panel .rowbtn[data-type="city"]');
  if (!row) { log('badge shows ' + n + ' but the court lists no idle town'); await closePanel(); return; }
  const town = (await row.innerText()).split('\n')[0].trim();
  await tap(row, 'idle town ' + town);
  if (!seen.has('gov-city')) { seen.add('gov-city'); await shot('city-panel-gov'); await audit('gov city panel'); await closeup('.ui-panel .brows', 'building-rows'); await closeup('.ui-panel .utiles', 'recruit-tiles'); }
  const b = page.locator('.ui-panel .brow button:visible:not([aria-disabled])', { hasText: /بساز|ارتقا/ }).first();
  if (await b.count()) {
    await mark();
    const name = await b.evaluate(e => { const r = e.closest('.brow'); return r ? (r.querySelector('.bt b') || {}).innerText : ''; });
    await tap(b, `build ${name} in ${town}`);
    if (await changed()) rec.did.push(`build ${name} in ${town}`);
    if (!seen.has('built')) { seen.add('built'); await shot('after-build'); }
  } else log('idle town has no enabled build button');
  await closePanel('after the idle build');
}

// ------------------------------------------------------------------ the month end
async function endMonth() {
  const st0 = await S();
  const nx = await btn('.ui-bottom', /ماه بعد/, '.ui-bottom .next');
  if (!nx) { await issue('next-month', 'button not found'); await appDo('end turn', 'app.endTurn(); return true;'); }
  else {
    if ((await nx.getAttribute('aria-disabled')) === 'true') log('ماه بعد is disabled: ' + await nx.getAttribute('data-why'));
    await ev(() => { if (!window.__qaHook) { window.__qaHook = true; window.app.on('turn:play', () => { window.__playAt = performance.now(); }); window.app.on('turn:done', () => { window.__doneAt = performance.now(); }); } window.__doneAt = 0; });
    const t0 = Date.now();
    const moving = st0.armies.some(a => a.dest && a.dest !== a.at) || st0.sieges.length;
    if (!(await tap(nx, 'ماه بعد', 0))) await appDo('end turn', 'app.endTurn(); return true;');
    if (moving && [...seen].filter(x => x.startsWith('mid:')).length < 6) {
      await wait(1400); seen.add('mid:' + curMonth); await shot(`m${curMonth}-month-playing`);
    }
    await page.waitForFunction(() => window.app && !window.app.busy, null, { timeout: 45000 }).catch(() => log('month still busy after 45 s'));
    rec.animMs = await ev(() => (window.__doneAt && window.__playAt ? Math.round(window.__doneAt - window.__playAt) : null));
    rec.waitMs = Date.now() - t0;
    await page.waitForFunction(() => document.querySelector('.ui-letters:not([hidden]), .ui-battle:not([hidden]), .ui-sheet.decision, .ui-sheet.endsheet'), null, { timeout: 2600 }).catch(() => {});
    rec.flowMs = Date.now() - t0;
  }
  const st1 = await S();
  if (st1.turn === st0.turn && !st1.over) log(`turn did not advance (${st0.turn})${st1.battle ? ': a battle is pending' : ''}`);
  return { st0, st1 };
}

async function handleLetters() {
  const data = await page.locator('.ui-letters').evaluate(st => ({
    head: ((st.querySelector('.lhead') || {}).innerText || '').trim(),
    letters: [...st.querySelectorAll('.letter')].map(l => ({ text: l.innerText.replace(/\s+/g, ' ').trim().slice(0, 220), tone: (l.className.match(/tone-(\w+)/) || [])[1], remedy: !!l.querySelector('.remedy'), remedyOn: !!l.querySelector('.remedy:not([aria-disabled])'), more: !!l.querySelector('[data-a="more"]'), place: l.classList.contains('has-place') })),
    minors: [...st.querySelectorAll('.minor')].map(m => m.innerText.trim()),
    hint: ((st.querySelector('.lhint') || {}).innerText || '').trim(),
  }));
  rec.letters = data.letters.length; rec.minors = data.minors.length; rec.letterTexts = data.letters.map(l => `[${l.tone}] ${l.text}`).concat(data.minors.map(m => '(minor) ' + m));
  await shot(`m${curMonth}-letters`);
  if (!seen.has('letters')) { seen.add('letters'); await audit('first letters'); await closeup('.ui-letters', 'letters'); }
  if (!seen.has('more') && data.letters.some(l => l.more)) {
    seen.add('more');
    if (await tap(await btn('.ui-letters', /بیشتر بخوان/, '.ui-letters [data-a="more"]'), 'بیشتر بخوان')) await shot(`m${curMonth}-letter-more`);
  }
  // one-tap seals in the letters
  for (let k = 0; k < 2; k++) {
    const r = page.locator('.ui-letters .remedy:visible:not([aria-disabled])').first();
    if (!(await r.count())) break;
    const label = (await r.innerText()).replace(/\s+/g, ' ').trim();
    await mark();
    if (!(await tap(r, `letter seal «${label}»`))) break;
    await handleSheets();
    if (await changed()) { rec.did.push('letter: ' + label); rec.remedies = (rec.remedies || 0) + 1; if (!seen.has('remedy')) { seen.add('remedy'); await shot(`m${curMonth}-letter-remedy-done`); } }
    if (!(await vis('.ui-letters'))) return;
  }
  // once: tap a letter that names a place (it should show the place on the map)
  if (!seen.has('goto') && curMonth >= 2 && data.letters.some(l => l.place)) {
    seen.add('goto');
    const L = page.locator('.ui-letters .letter.has-place').first();
    if (await tap(L, 'a letter with a place')) { await wait(1200); await shot(`m${curMonth}-letter-goto-place`); test('tapping a letter with a place closes the letters and selects the place', !(await vis('.ui-letters')) && await vis('.ui-panel')); await closePanel('after goto'); return; }
  }
  // once: the Android back button closes the letters and the month flow goes on
  if (!seen.has('back-letters') && curMonth >= 3) {
    seen.add('back-letters');
    await back('letters open');
    test('back button closes the letters', !(await vis('.ui-letters')));
    if (!(await vis('.ui-letters'))) return;
  }
  if (!(await tap(await btn('.ui-letters', /خواندم/, '.ui-letters [data-a="read"]'), 'خواندم'))) await back('close letters');
}

async function handleBattle() {
  const b = await ev(() => { const b = window.app.game.pendingBattle(); return b && { id: b.id, kind: b.kind, kindFa: b.kindFa, at: b.at, atFa: b.atFa, title: b.title, intro: b.intro, ours: b.ours && b.ours.men, theirs: b.theirs && b.theirs.men, scout: b.scout && b.scout.text, sure: b.scout && b.scout.sure, rec: b.recommend }; });
  if (!b) { if (await vis('.ui-battle .bresult')) { await tap(await btn('.ui-battle', /باشد/, '.ui-battle [data-a="done"]'), 'باشد'); } return; }
  const first = !seen.has('battle');
  const firstKind = !seen.has('battle-' + b.kind);
  seen.add('battle'); seen.add('battle-' + b.kind);
  const B = { month: curMonth, ...b, rounds: [], orders: [] };
  battles.push(B);
  log(`--- battle ${b.kind} at ${b.at}: ours ${b.ours} vs ${b.theirs}; scout: ${b.scout}`);
  await wait(900);                                               // the map frames the two forces
  if (firstKind) { await shot(`m${curMonth}-battle-${b.kind}-open`); await audit('battle sheet ' + b.kind); }
  if (first) {
    await back('battle sheet open');
    const chip = await vis('.ui-battlechip');
    test('back button puts the battle aside on a chip', !(await vis('.ui-battle')) && chip);
    await shot(`m${curMonth}-battle-put-aside`);
    const nx = await btn('.ui-bottom', /ماه بعد/, '.ui-bottom .next');
    test('ماه بعد is disabled with a reason while a battle is pending', !!nx && (await nx.getAttribute('aria-disabled')) === 'true', nx ? await nx.getAttribute('data-why') : '');
    if (chip) await tap(await btn('body', /نبرد در پیش است/, '.ui-battlechip'), 'battle chip');
    test('the chip brings the battle sheet back', await vis('.ui-battle'));
  }
  for (let r = 0; r < 6; r++) {
    if (!(await vis('.ui-battle'))) { if (await vis('.ui-battlechip')) await tap(await btn('body', /نبرد در پیش است/, '.ui-battlechip'), 'battle chip'); else break; }
    if (await vis('.ui-battle .bresult')) break;
    const orders = await page.locator('.ui-battle .order').evaluateAll(os => os.map(o => ({ id: o.dataset.order, t: (o.querySelector('b') || {}).innerText, out: (o.className.match(/out-(\w+)/) || [])[1], rec: o.classList.contains('rec'), dis: o.getAttribute('aria-disabled') === 'true' })));
    B.orders.push(orders.map(o => `${o.t}${o.rec ? '*' : ''}(${o.out}${o.dis ? ',off' : ''})`).join(' '));
    let loc, what;
    if (r >= 2 || !orders.length) { loc = await btn('.ui-battle', /به سردار بسپار/, '.ui-battle [data-order="auto"]'); what = 'به سردار بسپار'; }
    else if (r === 1 && orders.some(o => o.out === 'good' && !o.dis && !o.rec)) { const o = orders.find(o => o.out === 'good' && !o.dis && !o.rec); loc = page.locator(`.ui-battle .order[data-order="${o.id}"]`); what = `order «${o.t}» (scout says good)`; }
    else { loc = await btn('.ui-battle', /پیشنهاد سردار/, '.ui-battle .order.rec'); what = 'order recommended by the sardar'; if (!loc) { loc = page.locator('.ui-battle .order:not([aria-disabled])').first(); what = 'first enabled order'; } }
    if (!(await tap(loc, what, 150))) { await appAct('battle order auto', { t: 'battle', order: 'auto' }); break; }
    await page.waitForFunction(() => !document.querySelector('.ui-battle.locked'), null, { timeout: 15000 }).catch(() => log('battle sheet stayed locked'));
    await wait(350);
    const line = await page.locator('.ui-battle .bround').first().innerText().catch(() => '');
    B.rounds.push(line.replace(/\s+/g, ' ').trim());
    if (firstKind || battles.length <= 2) await shot(`m${curMonth}-battle-${b.kind}-round${r + 1}`);
  }
  if (await vis('.ui-battle .bresult')) {
    const res = await page.locator('.ui-battle .bresult').evaluate(e => ({ h: (e.querySelector('h2') || {}).innerText, p: [...e.querySelectorAll('p')].map(p => p.innerText.trim()).join(' / ') }));
    B.result = res;
    log(`battle result: ${res.h} — ${res.p}`);
    await shot(`m${curMonth}-battle-${b.kind}-result`);
    if (firstKind) await audit('battle result');
    await tap(await btn('.ui-battle', /باشد/, '.ui-battle [data-a="done"]'), 'باشد');
  } else {
    await issue('battle-result', 'no result card');
    await appDo('finish battle', 'const g = app.game; let n = 0; while (g.pendingBattle() && n++ < 5) app.act({ t: "battle", order: "auto" }); return !g.pendingBattle();');
  }
  await wait(500);
}

async function handleDecision() {
  const d = await page.locator('.ui-sheet.decision').first().evaluate(s => ({
    title: (s.querySelector('h2') || {}).innerText, who: (s.querySelector('.head small') || {}).innerText, text: (s.querySelector('.dtext') || {}).innerText, src: (s.querySelector('.src') || {}).innerText || '',
    opts: [...s.querySelectorAll('.opt')].map(o => ({ label: (o.querySelector('b') || {}).innerText, effects: [...o.querySelectorAll('li')].map(l => l.innerText.trim()), dis: !!o.querySelector('[aria-disabled="true"]') })),
  }));
  const first = !seen.has('decision');
  seen.add('decision');
  const D = { month: curMonth, ...d };
  decisions.push(D);
  log(`--- decision «${d.title}»: ${d.opts.map(o => o.label).join(' | ')}`);
  await shot(`m${curMonth}-decision`);
  if (first) {
    await audit('decision sheet');
    await back('decision open');
    const chip = await vis('.ui-decchip');
    test('back button on a decision puts it aside on a chip ("later")', chip && !(await vis('.ui-sheet.decision')));
    await shot(`m${curMonth}-decision-later-chip`);
    if (chip) await tap(await btn('body', /تصمیم در انتظار/, '.ui-decchip'), 'decision chip');
    test('the decision chip reopens the decision', await vis('.ui-sheet.decision'));
    if (!(await vis('.ui-sheet.decision'))) return;
  }
  const k = Math.max(0, d.opts.findIndex(o => !o.dis));
  D.chose = d.opts[k] && d.opts[k].label;
  const b = page.locator('.ui-sheet.decision .opt').nth(k).locator('button');
  if (!(await tap(b, `decision option «${D.chose}»`))) await appDo('decide', 'const d = app.game.pendingDecision(); const o = d.options.find(o => o.ok !== false); return app.act({ t: "decide", id: d.id, option: o.id }).ok;');
  await wait(500);
}

async function handleEnd() {
  await wait(600);
  const e = await page.locator('.ui-sheet.endsheet').first().evaluate(s => ({
    title: (s.querySelector('h1') || {}).innerText, rank: (s.querySelector('.rank') || {}).innerText || '', epi: [...s.querySelectorAll('.epi')].map(p => p.innerText.trim()),
    stats: [...s.querySelectorAll('.stats div')].map(d => d.innerText.replace(/\s+/g, ' ').trim()), buttons: [...s.querySelectorAll('button')].map(b => b.innerText.trim()),
  }));
  const st = await S();
  ending = { month: curMonth, result: st.over, ...e };
  log(`=== ENDING ${st.over}: ${e.title} ${e.rank}`);
  await shot(`m${curMonth}-ending-${st.over}`);
  await audit('end screen');
  const scrolled = await page.locator('.ui-sheet.endsheet .body').first().evaluate(b => { const h = b.scrollHeight > b.clientHeight + 4; b.scrollTop = b.scrollHeight; return h; }).catch(() => false);
  if (scrolled) { await wait(300); await shot(`m${curMonth}-ending-scrolled`); }
  return st.over;
}

// everything that can follow ماه بعد: letters, battles, a decision, the end
async function stray() {
  if (await vis('.ui-sheet.confirm')) {
    const t = await page.locator('.ui-sheet.confirm').first().innerText();
    if (/بازگشت به منو/.test(t)) { log('a «back to menu?» question is open: answering «ادامهٔ بازی»'); await tap(await btn('.ui-sheet.confirm', /ادامهٔ بازی|ادامه بازی/, '.ui-sheet.confirm [data-a="close-sheet"]'), 'ادامهٔ بازی'); }
  }
}
async function afterMonth() {
  for (let k = 0; k < 16; k++) {
    await wait(350);
    await stray();
    if (await vis('.ui-letters')) { await handleLetters(); continue; }
    if (await vis('.ui-battle')) { await handleBattle(); continue; }
    if (await vis('.ui-sheet.decision')) { await handleDecision(); continue; }
    if (await vis('.ui-sheet.endsheet')) return handleEnd();
    if (await vis('.ui-battlechip')) { await tap(await btn('body', /نبرد در پیش است/, '.ui-battlechip'), 'battle chip'); continue; }
    if (await vis('.ui-decchip')) { await tap(await btn('body', /تصمیم در انتظار/, '.ui-decchip'), 'decision chip'); continue; }
    const st = await S();
    if (st.over) { await wait(900); if (await vis('.ui-sheet.endsheet')) return handleEnd(); await issue('end-screen', 'state is over but no end screen is shown'); return st.over; }
    if (st.battle) { await issue('battle-hidden', 'a battle is pending but neither the sheet nor its chip is visible'); await appDo('open battle', 'return null;'); }
    return null;
  }
  return null;
}

// ------------------------------------------------------------------ one-off checks
async function settingsTest() {
  phase = 'settings';
  await tap(await btn('.ui-bottom', /تنظیمات/, '.ui-bottom [data-tab="settings"]'), 'تنظیمات');
  await shot('settings-tab'); await audit('settings tab');
  const e0 = errors.length;
  for (const [fa, name] of [['کم', 'low'], ['زیاد', 'high'], ['متوسط', 'mid']]) {
    await tap(page.locator('.ui-panel .seg button:visible', { hasText: new RegExp('^\\s*' + fa + '\\s*$') }).first(), 'quality ' + fa, 1500);
    const q = await ev(() => window.app.settings.quality);
    test(`quality ${name} is set`, q === name, q);
    if (name !== 'mid') { await closePanel('to see the map at quality ' + name); await wait(1200); await shot('quality-' + name); await tap(await btn('.ui-bottom', /تنظیمات/, '.ui-bottom [data-tab="settings"]'), 'تنظیمات'); }
  }
  for (const fa of ['تند', 'آرام']) await tap(page.locator('.ui-panel .seg button:visible', { hasText: new RegExp('^\\s*' + fa + '\\s*$') }).first(), 'speed ' + fa);
  test('speed back to 1', await ev(() => window.app.settings.speed) === 1);
  for (const fa of ['جلوه‌های صوتی', 'نوای زمینه']) { const t = page.locator('.ui-panel .toggle:visible', { hasText: fa }).first(); await tap(t, fa + ' off'); await tap(t, fa + ' on'); }
  test('sound and music back on', await ev(() => window.app.settings.sound !== false && window.app.settings.music !== false));
  test('no console error while changing settings', errors.length === e0, errors.slice(e0).map(e => e.text).join(' | '));
  await back('settings panel open');
  test('back button closes the panel', !(await vis('.ui-panel')));
  phase = 'play';
}
async function backTests() {
  phase = 'back-button';
  await tap(await btn('.ui-bottom', /شهرها/, '.ui-bottom [data-tab="cities"]'), 'شهرها');
  if (!seen.has('cities-tab')) { seen.add('cities-tab'); await shot('cities-tab'); await audit('cities tab'); }
  await back('cities tab open'); test('back closes the cities panel', !(await vis('.ui-panel')));
  await tap(await btn('body', /هدف کنونی/, '.ui-obj'), 'هدف کنونی');
  await back('objective popover open'); test('back closes the objective popover', !(await vis('.ui-pop')));
  await back('nothing open');
  const conf = await vis('.ui-sheet.confirm');
  test('back with nothing open asks «بازگشت به منو؟»', conf);
  if (conf) await shot('back-to-menu-confirm');
  await back('menu confirm open');
  test('back again closes that question and the game stays', !(await vis('.ui-sheet.confirm')) && !(await vis('.ui-menu')));
  phase = 'play';
}
async function explore() {
  phase = 'explore';
  // the court and its sub-tabs
  await tap(await btn('.ui-bottom', /دربار/, '.ui-bottom [data-tab="court"]'), 'دربار');
  if (!seen.has('court')) { seen.add('court'); await shot('court-tab'); await audit('court tab'); }
  for (const t of ['گزارش‌ها', 'حساب‌ها', 'دانشنامه']) { if (await tap(page.locator('.ui-panel .subtabs button:visible', { hasText: t }).first(), 'court: ' + t)) await shot('court-' + { 'گزارش‌ها': 'reports', 'حساب‌ها': 'accounts', 'دانشنامه': 'almanac' }[t]); }
  await tap(page.locator('.ui-panel .subtabs button:visible', { hasText: 'اکنون' }).first(), 'court: اکنون');
  await closePanel();
  await tap(await btn('.ui-bottom', /اصلاحات/, '.ui-bottom [data-tab="reforms"]'), 'اصلاحات');
  await shot('reforms-tab'); await audit('reforms tab'); await closePanel();
  // an enemy town and a khan's town, as a player would: by touching their names on the map, else the list
  for (const id of ['sabzevar', 'bojnurd']) {
    let r = await tapMapCity(id);
    if (!r.ok) { log('map: ' + r.why + ' -> using the cities list'); await tap(await btn('.ui-bottom', /شهرها/, '.ui-bottom [data-tab="cities"]'), 'شهرها'); await tap(await btn('.ui-panel', new RegExp(await cityFa(id)), `.ui-panel .city-row[data-id="${id}"]`), 'row ' + id); }
    await wait(700);
    await shot('city-panel-' + id); await audit('city panel ' + id);
    await closePanel();
  }
  // a road, from Tehran's panel
  await tap(await btn('.ui-bottom', /شهرها/, '.ui-bottom [data-tab="cities"]'), 'شهرها');
  await tap(await btn('.ui-panel', /تهران/, '.ui-panel .city-row[data-id="tehran"]'), 'تهران');
  const road = page.locator('.ui-panel .rowbtn[data-type="road"]:visible').first();
  if (await road.count()) { await tap(road, 'a road of Tehran'); await shot('road-panel'); await audit('road panel'); }
  await closePanel();
  // the close view of a town
  await tap(await btn('.ui-bottom', /شهرها/, '.ui-bottom [data-tab="cities"]'), 'شهرها');
  await tap(await btn('.ui-panel', /تهران/, '.ui-panel .city-row[data-id="tehran"]'), 'تهران');
  if (await tap(await btn('.ui-panel', /نمای نزدیک/, '.ui-panel [data-a="enter"]'), 'نمای نزدیک', 2500)) { await shot('tehran-close-view'); await tap(await btn('.ui-panel', /بازگشت به نقشه/, '.ui-panel [data-a="leave"]'), 'بازگشت به نقشه', 1500); }
  await closePanel();
  phase = 'play';
}
async function sawSiege(st) {
  const sg = st.sieges.find(x => st.armies.some(a => a.id === x.army));
  if (!sg || seen.has('siege-panel')) return;
  seen.add('siege-panel');
  phase = 'siege';
  let r = await tapMapCity(sg.city);
  if (!r.ok) { await issue('map-siege-town', r.why); await tap(await btn('.ui-bottom', /شهرها/, '.ui-bottom [data-tab="cities"]'), 'شهرها'); await tap(await btn('.ui-panel', new RegExp(await cityFa(sg.city)), `.ui-panel .city-row[data-id="${sg.city}"]`), 'row ' + sg.city); }
  await wait(600);
  await shot('siege-panel-' + sg.city); await audit('siege panel');
  const more = await page.locator('.ui-panel .pbody').first().evaluate(b => { const h = b.scrollHeight > b.clientHeight + 4; b.scrollTop = b.scrollHeight; return h; }).catch(() => false);
  if (more) { await wait(250); await shot('siege-panel-scrolled'); }
  await closePanel();
  phase = 'play';
}
async function saveContinueTest() {
  phase = 'save-continue';
  const before = await S();
  await wait(900);                                              // the save is debounced 400 ms after a change
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction('window.app && window.app.booted', null, { timeout: 20000 });
  await wait(800);
  await shot('reload-menu');
  const cont = await btn('.ui-menu', /ادامه/, '.ui-menu [data-a="continue"]');
  test('menu offers «ادامه» after a reload', !!cont, cont ? (await cont.innerText()).replace(/\s+/g, ' ') : '');
  if (!(await tap(cont, 'ادامه', 1500))) await appDo('continue', 'return app.continueGame();');
  const after = await S();
  test('continue restores the same month, treasury and armies', !!after && after.turn === before.turn && after.gold === before.gold && after.armies.length === before.armies.length, `turn ${before.turn}->${after && after.turn}, gold ${before.gold}->${after && after.gold}`);
  await shot('after-continue');
  phase = 'play';
}

// ------------------------------------------------------------------ menu -> game
async function menuToGame(diffFa = 'متعادل', firstTime = true) {
  phase = 'menu';
  if (firstTime) {
    await shot('first-screen-menu'); await audit('menu');
    if (MODE === 'main') {
      for (const [fa, nm] of [['دانشنامه', 'almanac'], ['درباره', 'about'], ['تنظیمات', 'menu-settings']]) {
        if (await tap(await btn('.ui-menu', new RegExp(fa)), 'menu ' + fa, 500)) { await shot('menu-' + nm); await audit('menu ' + nm); await back('menu sheet ' + nm); test(`back closes the menu sheet ${nm}`, !(await vis('.ui-sheetwrap .ui-sheet'))); }
      }
    }
  }
  if (!(await vis('.diffsheet'))) await tap(await btn('.ui-menu', /بازی تازه/, '.ui-menu [data-a="new"]'), 'بازی تازه');
  if (firstTime) { await shot('difficulty'); await audit('difficulty sheet'); }
  await tap(page.locator('.diffsheet button:visible', { hasText: diffFa }).first(), 'difficulty ' + diffFa);
  await tap(await btn('.diffsheet', /آغاز/, '.diffsheet [data-a="go"]'), 'آغاز', 500);
  for (let i = 0; i < 6; i++) {
    if (!(await vis('.introsheet'))) break;
    if (firstTime) { await shot('intro-' + (i + 1)); if (i === 0) await audit('intro'); }
    const start = await btn('.introsheet', /به کار بپردازیم/);
    if (start) { await tap(start, 'به کار بپردازیم', 600); break; }
    if (!firstTime) { await tap(await btn('.introsheet', /رد شدن/, '.introsheet [data-a="skip"]'), 'رد شدن', 600); break; }
    await tap(await btn('.introsheet', /بعدی/, '.introsheet [data-a="next"]'), 'بعدی', 350);
  }
  await page.waitForFunction(() => window.app.game && !document.querySelector('.ui-game').hidden, null, { timeout: 10000 }).catch(() => log('game did not start'));
  await wait(1800);
  const st = await S(); seed = st && st.seed;
  log(`game started: difficulty ${st && st.diff}, seed ${seed}, turn ${st && st.turn}`);
  phase = 'play';
  return st;
}

// ------------------------------------------------------------------ the campaign
async function campaign(maxMonths) {
  for (let m = 0; m < maxMonths; m++) {
    const st = await S();
    if (!st || st.over) break;
    curMonth = st.turn;
    rec = { month: st.turn, date: st.date, gold: st.gold, grain: st.grain, trust: st.trust, taps: 0, did: [] };
    months.push(rec);
    phase = 'play';
    if (m === 0) { await shot('game-start'); await audit('game start'); await closeup('.ui-top', 'top-bar'); await closeup('.ui-obj', 'objective-chip'); }
    rec.avail = await available();
    await stray();
    let coachMove = null;
    if (await vis('.ui-coach')) coachMove = await followCoach();
    if (MODE === 'main' && m === 1) { await settingsTest(); await explore(); }
    if (MODE !== 'main' && m === 1) await explore();
    if (MODE === 'main' && m === 2) await backTests();
    if (MODE === 'main' && m === 5) await saveContinueTest();
    if (coachMove === 'move' && !mapMoveDone) {
      // the coach asks for a first march; the destination is the objective's own move if it has one, else the
      // gate of Khorasan (Shahrud), which is the chain's step "base at Shahrud"
      const o = await ev(() => { const g = window.app.game; const x = (g.objective().suggest || []).find(s => s.action && s.action.t === 'move'); return x ? x.action : null; });
      const st2 = await S();
      const army = (o && o.army) || (st2.armies.sort((a, b) => b.men - a.men)[0] || {}).id;
      if (army) { mapMoveDone = await moveViaMap(army, (o && o.to) || 'shahrud'); rec.did.push('move (coach, map)'); }
    }
    await followObjective();
    await idleBuild();
    const mid = await S();
    await sawSiege(mid);
    rec.after = { gold: mid.gold, grain: mid.grain };
    const govBefore = new Set(mid.gov);
    phase = 'month-end';
    await endMonth();
    phase = 'after-month';
    const over = await afterMonth();
    const st3 = await S();
    for (const c of st3.gov) if (!govBefore.has(c)) { captures.push({ month: curMonth, city: c }); log('captured ' + c); await shot(`m${curMonth}-captured-${c}`); }
    for (const c of govBefore) if (!st3.gov.includes(c)) { captures.push({ month: curMonth, city: c, lost: true }); log('LOST ' + c); await shot(`m${curMonth}-lost-${c}`); }
    rec.trustAfter = st3.trust;
    log(`month ${rec.month} done: taps ${rec.taps}, did ${rec.did.length}, offered ${rec.avail.suggest}+${rec.avail.advActions}, valid ${rec.avail.total} in ${rec.avail.kindsN} kinds, anim ${rec.animMs} ms`);
    if (over || st3.over) return st3.over || over;
  }
  return null;
}

// ------------------------------------------------------------------ the two defeats (setup through window.app)
async function defeat(kind) {
  phase = 'defeat-setup-' + kind;
  const diff = kind === 'dismissed' ? 'hard' : 'easy';
  await page.goto(BASE + `index.html?new=${diff}&seed=${kind === 'dismissed' ? 3 : 5}`, { waitUntil: 'load' });
  await page.waitForFunction('window.app && window.app.booted && window.app.game', null, { timeout: 20000 });
  await wait(800);
  const r = await appDo(`drive the sim toward «${kind}»`, `
    app.setSetting('coach', false);
    const g = app.game, s = g.state, trust = [];
    let snap = null;
    for (let m = 0; m < 70 && !s.over; m++) {
      if (arg === 'dismissed') {
        for (const c of Object.values(s.cities)) if (c.owner === 'gov') for (const u of ['inf', 'cav', 'art']) for (let k = 0; k < 3; k++) if (g.can({ t: 'recruit', city: c.id, u }).ok) g.do({ t: 'recruit', city: c.id, u });
        for (const a of Object.values(s.armies)) if (a.side === 'gov' && a.inf + a.cav > 0) g.do({ t: 'move', army: a.id, to: 'sabzevar' });
      }
      let n = 0; while (g.pendingBattle && g.pendingBattle() && n++ < 10) g.do({ t: 'battle', order: arg === 'dismissed' ? 'push' : 'auto' });
      snap = g.serialize();
      g.endTurn();
      n = 0; while (g.pendingBattle && g.pendingBattle() && !s.over && n++ < 10) { snap = null; g.do({ t: 'battle', order: 'auto' }); }
      trust.push(s.trust);
    }
    window.__snap = snap;
    return { over: s.over && s.over.result, turn: s.turn, trust: trust.join(','), haveSnap: !!snap };
  `, kind);
  const res = r.r || {};
  if (res.over !== kind) { test(`defeat «${kind}» reached by driving the sim`, false, JSON.stringify(res)); return; }
  if (!res.haveSnap) { test(`defeat «${kind}»: snapshot of the month before`, false, 'the last month ended inside a battle'); return; }
  await appDo('load the month before the end', 'app.setGame(app.sim.loadGame(window.__snap)); return app.game.state.turn;');
  await wait(1500);
  curMonth = (await S()).turn;
  rec = { month: curMonth, taps: 0, did: [] }; months.push(rec);
  phase = 'defeat-' + kind;
  await afterMonth();                                          // a decision may be waiting from the snapshot
  await shot(`${kind}-month-before`);
  await endMonth();
  const over = await afterMonth();
  test(`defeat «${kind}»: the end screen is reached by tapping ماه بعد`, over === kind, String(over));
  if (kind === 'timeout') {
    // leave to the menu and start a new game from the end screen («بازی دوباره»)
    phase = 'new-game-from-end';
    if (await tap(await btn('.ui-sheet.endsheet', /بازی دوباره/), 'بازی دوباره', 600)) {
      const st = await menuToGame('آرام', false);
      test('«بازی دوباره» starts a fresh game at month 1 on the chosen difficulty', !!st && st.turn === 1 && st.diff === 'easy', JSON.stringify(st && { turn: st.turn, diff: st.diff }));
      await shot('new-game-after-defeat');
    }
  }
}

// ------------------------------------------------------------------ run
let fatal = null;
try {
  if (MODE === 'defeat') {
    await defeat('timeout');
    await defeat('dismissed');
  } else {
    await page.goto(BASE + 'index.html', { waitUntil: 'load' });
    await page.waitForFunction('window.app && window.app.booted', null, { timeout: 20000 });
    await ev(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction('window.app && window.app.booted', null, { timeout: 20000 });
    await wait(1200);
    await menuToGame('متعادل', true);
    const res = await campaign(MAXM);
    log('campaign result: ' + res);
    if (MODE === 'main') {
      phase = 'after-end';
      if (res === 'victory' && await vis('.ui-sheet.endsheet')) {
        if (await tap(await btn('.ui-sheet.endsheet', /ادامه در صلح/), 'ادامه در صلح', 1200)) {
          await shot('peace-mode'); await audit('peace mode');
          const o = await ev(() => { const o = window.app.game.objective(); return o && o.title; });
          log('peace objective: ' + o);
          await tap(await btn('body', /هدف کنونی/, '.ui-obj'), 'هدف کنونی (peace)'); await shot('peace-objective'); await back('close popover');
        }
      }
      if (await vis('.ui-sheet.endsheet')) await tap(await btn('.ui-sheet.endsheet', /منو/), 'منو', 800);
      else {
        await back('nothing open (to the menu)');
        const ok = await btn('.ui-sheet.confirm', /ذخیره و منو/, '.ui-sheet.confirm [data-a="ok"]');
        await tap(ok, 'ذخیره و منو', 900);
      }
      test('left to the menu', await vis('.ui-menu'));
      await shot('menu-after-campaign');
      const st = await menuToGame('متعادل', false);
      test('a new game from the menu starts at month 1', !!st && st.turn === 1, JSON.stringify(st && { turn: st.turn, gold: st.gold }));
      await shot('new-game-from-menu');
    }
  }
} catch (e) {
  fatal = String(e && e.stack || e).slice(0, 800);
  log('FATAL ' + fatal);
  await shot('fatal').catch(() => {});
}
const bootErrors = await ev(() => (window.app && window.app.bootErrors) || []).catch(() => []);
await browser.close();
const summary = { mode: MODE, viewport: `${VW}x${VH}`, seed, fatal, ending, totalTaps, slowTaps, months, issues, errors, bootErrors, tests, battles, decisions, captures, appSteps, audits, shots };
fs.writeFileSync(`${OUT}/${MODE}.json`, JSON.stringify(summary, null, 1));
fs.writeFileSync(`${OUT}/${MODE}.log`, LOG.join('\n'));
console.log(`\n== ${MODE}: months ${months.length}, ending ${ending && ending.result}, taps ${totalTaps}, issues ${issues.length}, errors ${errors.length}, tests ${tests.filter(t => !t.ok).length} failed of ${tests.length}, app steps ${appSteps.length}, fatal ${!!fatal}`);
process.exit(0);
