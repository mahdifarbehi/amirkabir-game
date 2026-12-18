// Battle flow test: reaches a battle and fights it through REAL taps at 800x360 (touch).
// Runs INSIDE the lab box only:  NODE_PATH=/srv/tools/node_modules node tests/e2e/battle-flow.mjs [baseUrl]
// Setup drives the sim directly (page JS) month by month along the objective's own suggestions until the
// month that brings contact, then rewinds to the month before. From there everything is a tap: «ماه بعد»,
// the letters, one battle order, «به سردار بسپار», the result card, and the next month. Fails on any
// console error, page error or failed request. Screenshots go to out/flow/ (prefix b-).
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('/srv/tools/node_modules/');
const { chromium } = require('playwright-core');

const BASE = process.argv[2] || 'http://127.0.0.1:8080/';
const OUT = 'out/flow';
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) if (f.startsWith('b-')) fs.rmSync(`${OUT}/${f}`);

const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const ctx = await browser.newContext({ viewport: { width: 800, height: 360 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'fa-IR' });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 300)); });
page.on('pageerror', e => errors.push('pageerror: ' + String(e).slice(0, 400)));
page.on('response', r => { if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url()}`); });

let n = 0;
const log = [];
const shot = async name => { n++; const f = `${OUT}/b-${String(n).padStart(2, '0')}-${name}.png`; await page.screenshot({ path: f }); return f; };
const step = msg => { log.push(msg); console.log('  ' + msg); };
const visible = async sel => (await page.locator(sel).count()) > 0 && await page.locator(sel).first().isVisible();
const tap = async (sel, what) => {
  const l = page.locator(sel).first();
  await l.waitFor({ state: 'visible', timeout: 8000 });
  await l.scrollIntoViewIfNeeded();
  await l.tap({ timeout: 8000 });
  await page.waitForTimeout(260);
  if (what) step('tap ' + what);
};
const sim = fn => page.evaluate(fn);

let failed = null;
try {
  await page.goto(BASE + 'index.html?new=normal&seed=7', { waitUntil: 'load' });
  await page.waitForFunction('window.app && window.app.booted && window.app.game', null, { timeout: 20000 });
  await page.waitForTimeout(600);
  if (!(await sim(() => typeof window.app.game.pendingBattle === 'function'))) throw new Error('the sim has no pendingBattle() yet');

  // ---- setup: play the objective's suggestions by script until contact, then rewind one month ----
  const setup = await sim(() => {
    const app = window.app; let g = app.game;
    app.setSetting('coach', false);
    for (let m = 0; m < 48; m++) {
      for (let k = 0; k < 6; k++) {
        const o = g.objective(); let did = false;
        for (const x of (o.suggest || [])) if (g.can(x.action).ok) { g.do(x.action); did = true; break; }
        if (!did) break;
      }
      let d; while ((d = g.pendingDecision()) && !g.state.over) { const opt = d.options.find(o => o.ok !== false) || d.options[0]; g.do({ t: 'decide', id: d.id, option: opt.id }); }
      if (g.state.over) return { ok: false, why: 'campaign ended before any battle' };
      const snap = g.serialize();
      g.endTurn();
      if (g.pendingBattle()) {
        const b = g.pendingBattle();
        app.setGame(app.sim.loadGame(snap));         // back to the month before contact
        return { ok: true, turn: app.game.state.turn, kind: b.kind, at: b.at };
      }
    }
    return { ok: false, why: 'no battle in 48 months' };
  });
  if (!setup.ok) throw new Error('setup: ' + setup.why);
  step(`setup: month ${setup.turn}; next month brings a ${setup.kind} battle at ${setup.at}`);
  await page.waitForTimeout(700);
  await shot('before');
  // watch the whole run: the letters and the battle sheet must never be on screen together
  await page.evaluate(() => {
    window.__overlap = 0;
    const up = sel => { const e = document.querySelector(sel); return !!(e && !e.hidden && e.getBoundingClientRect().width > 0); };
    setInterval(() => { if (up('.ui-letters') && up('.ui-battle')) window.__overlap++; }, 40);
  });

  // ---- the month that brings contact, by tap ----
  const t0 = await sim(() => window.app.game.state.turn);
  await tap('.ui-bottom .next:not([aria-disabled])', 'ماه بعد');
  await page.waitForFunction(() => !window.app.busy, null, { timeout: 30000 });
  await page.waitForTimeout(1800);
  if (await sim(() => window.app.game.state.turn) !== t0 + 1) throw new Error('month did not advance');
  if (await visible('.ui-letters')) { await shot('letters'); await tap('.ui-letters [data-a="read"]', 'خواندم'); }
  await page.waitForTimeout(500);
  if (!(await visible('.ui-battle'))) throw new Error('battle sheet did not open after the letters');
  await shot('battle');
  // at 800x360 everything that decides a round is on screen without scrolling, and half the map stays free
  const fit = await page.evaluate(() => {
    const S = document.querySelector('.ui-battle'), body = S.querySelector('.bbody').getBoundingClientRect();
    const need = ['.order[data-order="push"]', '.order[data-order="flank"]', '.order[data-order="guns"]', '.order[data-order="hold"]', '[data-order="withdraw"]', '[data-order="auto"]'];
    const out = need.filter(sel => { const e = S.querySelector(sel); if (!e) return true; const r = e.getBoundingClientRect(); return r.top < body.top - 1 && !e.closest('.bhead') || r.bottom > Math.max(body.bottom, 0) + 1; });
    return { out, share: S.getBoundingClientRect().width / innerWidth };
  });
  if (fit.out.length) throw new Error('not visible without scrolling: ' + fit.out.join(', '));
  if (fit.share > 0.5) throw new Error(`battle sheet takes ${Math.round(fit.share * 100)}% of the width`);
  step(`all orders, withdraw and auto visible; sheet ${Math.round(fit.share * 100)}% of the width`);
  const why = await page.locator('.ui-bottom .next').getAttribute('data-why');
  if (!why) throw new Error('«ماه بعد» is not disabled with a reason while a battle is pending');
  step('ماه بعد disabled: ' + why);

  for (let fight = 1; fight <= 3; fight++) {
    // one round by tapping an order (the sardar's pick if it is enabled)
    const sel = (await visible('.ui-battle .order.rec:not([aria-disabled])')) ? '.ui-battle .order.rec:not([aria-disabled])' : '.ui-battle .order:not([aria-disabled])';
    const label = await page.locator(sel).first().locator('b').textContent();
    const r0 = await sim(() => (window.app.game.pendingBattle() || {}).round || 0);
    await tap(sel, `order «${label}»`);
    if (!(await page.locator('.ui-battle.locked').count())) throw new Error('order buttons were not locked while the round played');
    await page.waitForFunction(() => !document.querySelector('.ui-battle.locked'), null, { timeout: 8000 });
    await page.waitForTimeout(300);
    await shot(`round-${fight}`);
    if (!(await visible('.ui-battle .bresult'))) {
      const r1 = await sim(() => (window.app.game.pendingBattle() || {}).round || 0);
      if (r1 <= r0) throw new Error('the round did not advance');
      if (!(await visible('.ui-battle .bstat .st.round'))) throw new Error('no one-line round result in the status line');
      // the rest with auto
      await tap('.ui-battle .hbtn[data-order="auto"]', 'به سردار بسپار');
      await page.waitForFunction(() => !document.querySelector('.ui-battle.locked'), null, { timeout: 12000 });
      await page.waitForTimeout(300);
    }
    if (!(await visible('.ui-battle .bresult'))) throw new Error('no result card after the battle');
    step('result: ' + (await page.locator('.ui-battle .bresult h2').textContent()));
    await shot(`result-${fight}`);
    await tap('.ui-battle .bresult [data-a="done"]', 'باشد');
    await page.waitForTimeout(500);
    if (!(await visible('.ui-battle'))) break;
    step('another battle is queued');
  }
  if (await sim(() => !!window.app.game.pendingBattle())) throw new Error('a battle is still pending after the result cards');

  // ---- the flow goes on: decision (if any), then the next month by tap ----
  for (let k = 0; k < 3 && await visible('.ui-sheet.decision'); k++) { await tap('.ui-sheet.decision [data-opt]:not([aria-disabled])', 'decision'); await page.waitForTimeout(500); }
  const over = await sim(() => !!window.app.game.state.over);
  if (!over) {
    const t1 = await sim(() => window.app.game.state.turn);
    await tap('.ui-bottom .next:not([aria-disabled])', 'ماه بعد (after the battle)');
    await page.waitForFunction(() => !window.app.busy, null, { timeout: 30000 });
    await page.waitForTimeout(1500);
    if (await sim(() => window.app.game.state.turn) !== t1 + 1) throw new Error('month after the battle did not advance');
    await shot('after');
  } else step('campaign over after the battle');

  // ---- scripted months (as a lead or a test drives it): end the month three times at once, with and
  // without the map's animation. The letters must come first, then the battle; never both on screen.
  for (const anim of [true, false]) {
    if (!anim) {
      await page.goto(BASE + 'index.html?new=normal&seed=7&noanim', { waitUntil: 'load' });
      await page.waitForFunction('window.app && window.app.booted && window.app.game', null, { timeout: 20000 });
      await page.waitForTimeout(600);
      await page.evaluate(() => {
        window.__overlap = 0;
        const up = sel => { const e = document.querySelector(sel); return !!(e && !e.hidden && e.getBoundingClientRect().width > 0); };
        setInterval(() => { if (up('.ui-letters') && up('.ui-battle')) window.__overlap++; }, 40);
      });
    }
    const again = await sim(() => {
      const app = window.app; const g = app.game;
      app.setSetting('coach', false);
      for (let m = 0; m < 40 && !g.state.over; m++) {
        while (g.pendingBattle()) g.do({ t: 'battle', order: 'auto' });   // any battle already waiting is fought by script
        let d; while ((d = g.pendingDecision())) { const opt = d.options.find(o => o.ok !== false) || d.options[0]; g.do({ t: 'decide', id: d.id, option: opt.id }); }
        for (let k = 0; k < 6; k++) { const o = g.objective(); const x = (o.suggest || []).find(y => g.can(y.action).ok); if (!x) break; g.do(x.action); }
        const snap = g.serialize(); g.endTurn();
        if (g.pendingBattle()) { app.setGame(app.sim.loadGame(snap)); return { ok: true, turn: app.game.state.turn }; }
      }
      return { ok: false };
    });
    const tag = anim ? 'animated' : 'noanim';
    if (!again.ok) { step(`${tag}: no battle found for the scripted check`); continue; }
    await page.waitForTimeout(600);
    await page.evaluate(() => {
      const app = window.app, seq = window.__seq = [], t0 = performance.now(), T = () => Math.round(performance.now() - t0);
      app.on('turn:play', r => seq.push(`${T()} play${r && r.refused ? ' (refused)' : ''}`));
      let last = '';
      const up = sel => { const e = document.querySelector(sel); return !!(e && !e.hidden); };
      const iv = setInterval(() => { const k = `letters ${up('.ui-letters') ? 'up' : '-'}, battle ${up('.ui-battle') ? 'up' : '-'}`; if (k !== last) { seq.push(`${T()} ${k}`); last = k; } if (T() > 5000) clearInterval(iv); }, 50);
      app.endTurn(); setTimeout(() => app.endTurn(), 30); setTimeout(() => app.endTurn(), 400);
    });
    await page.waitForTimeout(anim ? 4000 : 2500);
    step(`${tag} sequence: ` + (await page.evaluate(() => window.__seq.join(' | '))));
    if (await visible('.ui-letters')) {
      await shot(`${tag}-letters`);
      await tap('.ui-letters [data-a="read"]', 'خواندم'); await page.waitForTimeout(500);
    }
    if (!(await visible('.ui-battle'))) throw new Error(`${tag}: battle sheet did not open after scripted months`);
    await shot(`${tag}-battle`);
    const ov = await page.evaluate(() => window.__overlap || 0);
    if (ov) throw new Error(`${tag}: letters and battle sheet were on screen together (${ov} samples)`);
  }
  const overlap = await page.evaluate(() => window.__overlap || 0);
  if (overlap) throw new Error(`letters and battle sheet were on screen together (${overlap} samples)`);
} catch (e) {
  failed = String(e && e.message || e);
  await shot('failure').catch(() => {});
}
const bootErrors = await page.evaluate('window.app && window.app.bootErrors || []').catch(() => []);
await browser.close();
const result = { ok: !failed && !errors.length && !bootErrors.length, failed, errors, bootErrors, steps: log.length, screenshots: n };
console.log(JSON.stringify(result, null, 1));
process.exit(result.ok ? 0 : 1);
