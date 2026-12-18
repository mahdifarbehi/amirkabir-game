// QA diagnostic: do taps still work after CDP pinch/drag gestures on the map? (lab box only)
//   NODE_PATH=/srv/tools/node_modules node tests/qa/diag-touch.mjs
import { createRequire } from 'module';
const require = createRequire('/srv/tools/node_modules/');
const { chromium } = require('playwright-core');
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const ctx = await browser.newContext({ viewport: { width: 800, height: 360 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'fa-IR' });
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:8080/index.html?new=normal&seed=7', { waitUntil: 'load' });
await page.waitForFunction('window.app && window.app.booted && window.app.game', null, { timeout: 20000 });
await page.waitForTimeout(1500);
const cdp = await ctx.newCDPSession(page);
const touches = async frames => {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: frames[0] });
  for (const f of frames.slice(1)) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: f }); await page.waitForTimeout(18); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(700);
};
const tryTap = async (label) => {
  const t0 = Date.now();
  try { await page.locator('.ui-bottom [data-tab="cities"]').tap({ timeout: 5000 }); console.log(label, 'tap ok', Date.now() - t0, 'ms; panel', await page.locator('.ui-panel').isVisible()); }
  catch (e) { console.log(label, 'tap FAILED:', e.message.split('\n').slice(0, 12).join(' | ')); }
  await page.waitForTimeout(400);
  try { await page.locator('.ui-panel button[aria-label="بستن"]').tap({ timeout: 5000 }); } catch (e) { console.log(label, 'close failed', e.message.split('\n')[0]); }
  await page.waitForTimeout(400);
};
await tryTap('before gestures:');
const pinch = Array.from({ length: 9 }, (_, i) => { const d = 160 - 120 * i / 8; return [{ x: 300 - d / 2, y: 180, id: 1 }, { x: 300 + d / 2, y: 180, id: 2 }]; });
await touches(pinch);
await tryTap('after pinch:');
await touches(Array.from({ length: 10 }, (_, i) => [{ x: 400 - 100 * i / 9, y: 200, id: 1 }]));
await tryTap('after canvas drag:');
await touches(Array.from({ length: 10 }, (_, i) => [{ x: 650 - 300 * i / 9, y: 30 + 150 * i / 9, id: 1 }]));
await tryTap('after drag starting on the top bar:');
console.log('popover open:', await page.locator('.ui-pop').count(), 'coach visible:', await page.locator('.ui-coach').isVisible());
await browser.close();
