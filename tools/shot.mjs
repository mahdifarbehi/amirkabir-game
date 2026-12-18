// Screenshots and scripted play in headless Chromium. Runs INSIDE the lab box only.
//   NODE_PATH=/srv/tools/node_modules node tools/shot.mjs OUTDIR 'name|WxH|path?query|js-or-@file|waitMs' ...
// Each spec opens http://127.0.0.1:8080/<path>, waits for window.app.booted, runs the js (an async function
// body; `app` and `sleep(ms)` are in scope; its return value is printed), waits, saves OUTDIR/name.png.
// Add `touch` after the size (e.g. 800x360touch) for a phone context. Prints console errors per shot.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('/srv/tools/node_modules/');
const { chromium } = require('playwright-core');

const [out, ...specs] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
let failed = 0;
for (const spec of specs) {
  const [name, size = '800x360', path = '', js = '', wait = '1200'] = spec.split('|');
  const touch = size.endsWith('touch');
  const [w, h] = size.replace('touch', '').split('x').map(Number);
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch, locale: 'fa-IR' });
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text().slice(0, 300)); });
  page.on('pageerror', e => logs.push('PAGEERROR: ' + String(e).slice(0, 400)));
  try {
    await page.goto((process.env.BASE || 'http://127.0.0.1:8080/') + path, { waitUntil: 'load' });
    await page.waitForFunction('window.app && window.app.booted', null, { timeout: 15000 }).catch(() => logs.push('BOOT TIMEOUT'));
    let result;
    if (js) {
      const body = js.startsWith('@') ? fs.readFileSync(js.slice(1), 'utf8') : js;
      result = await page.evaluate(`(async()=>{const sleep=ms=>new Promise(r=>setTimeout(r,ms));const app=window.app;${body}})()`).catch(e => { logs.push('JS: ' + String(e).slice(0, 400)); });
    }
    await page.waitForTimeout(+wait);
    await page.screenshot({ path: `${out}/${name}.png` });
    const errs = await page.evaluate('window.app && window.app.bootErrors || []').catch(() => []);
    if (logs.some(l => l.startsWith('PAGEERROR') || l.startsWith('JS:') || l.startsWith('BOOT')) || errs.length) failed++;
    console.log(`[${name}] ${w}x${h}`, result !== undefined ? 'result=' + JSON.stringify(result) : '', errs.length ? 'bootErrors=' + JSON.stringify(errs) : '', logs.length ? '\n  ' + logs.slice(0, 8).join('\n  ') : 'clean');
  } catch (e) { failed++; console.log(`[${name}] FAILED`, String(e).slice(0, 300)); }
  await ctx.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
