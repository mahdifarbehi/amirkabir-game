// UI flow test: plays the first six months through REAL taps at 800x360 (touch), like a player would.
// Runs INSIDE the lab box only:  NODE_PATH=/srv/tools/node_modules node tests/e2e/ui-flow.mjs [baseUrl]
// Fails on any console error, page error, or a step that cannot be done by tapping. One screenshot per
// step goes to out/flow/. State is read (page.evaluate) only to check results, never to act.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('/srv/tools/node_modules/');
const { chromium } = require('playwright-core');

const BASE = process.argv[2] || 'http://127.0.0.1:8080/';
const OUT = 'out/flow';
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const ctx = await browser.newContext({ viewport: { width: 800, height: 360 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'fa-IR' });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 300)); });
page.on('pageerror', e => errors.push('pageerror: ' + String(e).slice(0, 400)));
page.on('response', r => { if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url()}`); });

let n = 0;
const log = [];
const shot = async name => { n++; const f = `${OUT}/${String(n).padStart(2, '0')}-${name}.png`; await page.screenshot({ path: f }); return f; };
const step = (msg) => { log.push(msg); console.log('  ' + msg); };
const visible = async sel => (await page.locator(sel).count()) > 0 && await page.locator(sel).first().isVisible();
const tap = async (sel, what) => {
  const l = page.locator(sel).first();
  await l.waitFor({ state: 'visible', timeout: 6000 });
  await l.scrollIntoViewIfNeeded();
  await l.tap({ timeout: 6000 });
  await page.waitForTimeout(260);
  if (what) step('tap ' + what);
};
const state = () => page.evaluate(() => { const s = window.app.game && window.app.game.state; return s ? { turn: s.turn, gold: s.gold, over: !!s.over, armies: Object.values(s.armies).filter(a => a.side === 'gov').map(a => ({ id: a.id, at: a.at, dest: a.dest })), tehran: s.cities.tehran } : null; });
const waitMonth = async () => { await page.waitForFunction(() => window.app && !window.app.busy, null, { timeout: 30000 }); await page.waitForTimeout(700); };

// recruit infantry in Tehran if the button is enabled; if not, the row must say why (a visible reason)
async function tryRecruit(when) {
  if (!(await visible('.ui-panel [data-a="recruit"][data-u="inf"]'))) {
    await tap('.ui-bottom [data-tab="cities"]', 'شهرها');
    await tap('.ui-panel .city-row[data-id="tehran"]', 'تهران');
  }
  const sel = '.ui-panel [data-a="recruit"][data-u="inf"]';
  await page.locator(sel).first().scrollIntoViewIfNeeded();
  if (await page.locator(sel + ':not([aria-disabled])').count()) {
    const q0 = (await state()).tehran.queue.length;
    await tap(sel, 'گرفتن پیاده');
    if ((await state()).tehran.queue.length <= q0) throw new Error('recruit was not queued');
    return true;
  }
  const why = await page.locator(sel).first().getAttribute('data-why');
  const shown = await page.locator('.ui-panel .utile[data-u="inf"] .ur').first().textContent().catch(() => '');
  if (!why || !shown) throw new Error('recruit is disabled but no reason is shown');
  await page.locator(sel).first().tap({ force: true });   // aria-disabled: still tappable, answers with its reason
  await page.waitForTimeout(300);
  if (!(await visible('.ui-toast'))) throw new Error('tapping a disabled button gave no reason toast');
  step(`recruit disabled (${when}): ${why}`);
  return false;
}

let failed = null;
try {
  // ---- menu, new game, difficulty, intro ----
  await page.goto(BASE + 'index.html', { waitUntil: 'load' });
  await page.waitForFunction('window.app && window.app.booted', null, { timeout: 20000 });
  await page.evaluate(() => { localStorage.clear(); });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction('window.app && window.app.booted', null, { timeout: 20000 });
  await page.waitForTimeout(500);
  await shot('menu');
  await tap('.ui-menu [data-a="new"]', 'بازی تازه');
  await shot('difficulty');
  await tap('.diffsheet .diff[data-d="normal"]', 'متعادل');
  await tap('.diffsheet [data-a="go"]', 'آغاز');
  await shot('intro');
  for (let i = 0; i < 6 && await visible('.introsheet [data-a="next"]'); i++) await tap('.introsheet [data-a="next"]');
  await shot('intro-last');
  await tap('.introsheet [data-a="start"]', 'به کار بپردازیم');
  await page.waitForFunction(() => window.app.game && !document.querySelector('.ui-game').hidden, null, { timeout: 8000 });
  await page.waitForTimeout(500);
  await shot('game-start');
  if (!(await visible('.ui-coach'))) throw new Error('the first-game coach did not appear');

  // ---- month 1: select Tehran, build, recruit, move the army ----
  await tap('.ui-bottom [data-tab="cities"]', 'شهرها');
  await tap('.ui-panel .city-row[data-id="tehran"]', 'تهران');
  await shot('tehran');
  // a building row opens its details on tap (and folds again)
  await tap('.ui-panel .brow[data-bcard="farm"] .bt', 'کشتزار: جزئیات');
  if (!(await visible('.ui-panel .brow[data-bcard="farm"] .more'))) throw new Error('building row did not open its details');
  await shot('row-open');
  await tap('.ui-panel .brow[data-bcard="farm"] .bt', 'کشتزار: بستن');
  // the objective chip explains itself
  await tap('.ui-obj', 'هدف کنونی');
  if (!(await visible('.ui-pop'))) throw new Error('objective popover did not open');
  step(`objective offers ${await page.locator('.ui-pop .remedy').count()} one-tap action(s)`);
  await shot('objective');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  const before = await state();
  await tap('.ui-panel [data-a="build"][data-b="bazaar"]:not([aria-disabled])', 'ساختن بازار');
  let s = await state();
  if (!s.tehran.build) throw new Error('bazaar was not started');
  await shot('built');
  s = await state();
  if (s.gold >= before.gold) throw new Error('gold did not drop after the build');
  const recruitDone = await tryRecruit('month 1');
  await shot(recruitDone ? 'recruited' : 'recruit-disabled');

  // move the field army through the pick flow (list of destinations; the map pick uses the same callback)
  await tap('.ui-bottom [data-tab="armies"]', 'سپاه');
  await tap('.ui-panel .army-row', 'army row');
  await tap('.ui-panel [data-a="move"]', 'حرکت');
  await shot('pick');
  await tap('.ui-panel .rowbtn[data-a="pick"][data-city="semnan"]', 'سمنان');
  if (!(await visible('.ui-sheet.forecast'))) throw new Error('forecast sheet did not open');
  await shot('forecast');
  await tap('.ui-sheet.forecast [data-a="go"]', 'فرمان حرکت');
  s = await state();
  if (!s.armies.some(a => a.dest === 'semnan')) throw new Error('army has no destination after the move order');
  await shot('moved');

  // ---- months 1..6 ----
  for (let m = 1; m <= 6; m++) {
    const t0 = (await state()).turn;
    await tap('.ui-bottom .next:not([aria-disabled])', `ماه بعد (${m})`);
    await waitMonth();
    s = await state();
    if (s.turn !== t0 + 1) throw new Error(`turn did not advance (${t0} -> ${s.turn})`);
    await shot(`month${m}`);
    if (await visible('.ui-letters')) {
      const count = await page.locator('.ui-letters .letter').count();
      const fixes = await page.locator('.ui-letters .remedy:not([aria-disabled])').count();
      step(`${count} letter(s), ${fixes} one-tap remedy(ies)`);
      if (fixes) {
        const g0 = (await state()).gold;
        await tap('.ui-letters .remedy:not([aria-disabled])', 'remedy in a letter');
        if (await visible('.ui-sheet.forecast')) await tap('.ui-sheet.forecast [data-a="go"]', 'فرمان حرکت');
        else if (await visible('.ui-sheet.confirm [data-a="ok"]')) await tap('.ui-sheet.confirm [data-a="ok"]', 'مُهر کن');
        const g1 = (await state()).gold;
        await page.waitForTimeout(300);
        const stamped = await page.locator('.ui-letters .stamp').count(), why = await page.locator('.ui-letters .lact .why').count();
        if (!stamped && !why && await visible('.ui-letters')) throw new Error('the remedy said neither «انجام شد» nor why it failed');
        step(`remedy done: gold ${g0} -> ${g1}${stamped ? ', stamped «انجام شد»' : why ? ', reason shown' : ''}`);
        await shot(`remedy${m}`);
      }
      await tap('.ui-letters [data-a="read"]', 'خواندم');
    } else step('no letters this month');
    await page.waitForTimeout(400);
    for (let k = 0; k < 3 && await visible('.ui-sheet.decision'); k++) {
      await shot(`decision${m}`);
      await tap('.ui-sheet.decision [data-opt]:not([aria-disabled])', 'decision option');
      await page.waitForTimeout(500);
    }
    if (s.over) { await shot('end'); step('campaign over'); break; }
    if (m === 1) {
      // the coach is switched off in the settings
      await tap('.ui-bottom [data-tab="settings"]', 'تنظیمات');
      await tap('.ui-panel .toggle[data-k="coach"]', 'راهنما: خاموش');
      if (await visible('.ui-coach')) throw new Error('coach still shown after switching it off');
      await tap('.ui-panel .x', 'close panel');
    }
    if (m <= 3) await tryRecruit('month ' + (m + 1));
    // something to do each month: the court lists idle cities; build the first thing we can afford there
    await tap('.ui-bottom [data-tab="court"]', 'دربار');
    if (await visible('.ui-panel .rowbtn[data-type="city"]')) {
      await tap('.ui-panel .rowbtn[data-type="city"]', 'idle city');
      if (await visible('.ui-panel [data-a="build"]:not([aria-disabled])')) {
        await tap('.ui-panel [data-a="build"]:not([aria-disabled])', 'build');
      }
    }
    if (await visible('.ui-panel .x')) await tap('.ui-panel .x', 'close panel');
  }
  await shot('final');
  s = await state();
  if (s.turn < 7 && !s.over) throw new Error('did not reach month 7');
} catch (e) {
  failed = String(e && e.message || e);
  await shot('failure').catch(() => {});
}
const bootErrors = await page.evaluate('window.app && window.app.bootErrors || []').catch(() => []);
await browser.close();
const result = { ok: !failed && !errors.length && !bootErrors.length, failed, errors, bootErrors, steps: log.length, screenshots: n };
console.log(JSON.stringify(result, null, 1));
process.exit(result.ok ? 0 : 1);
