// Renders tools/apk/icon.svg to out/icon/icon.png (1024x1024). Runs inside the lab box only.
import { createRequire } from 'module'; import fs from 'fs';
const require = createRequire('/srv/tools/node_modules/'); const { chromium } = require('playwright-core');
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1024, height: 1024 } });
await p.setContent('<body style="margin:0">' + fs.readFileSync('tools/apk/icon.svg', 'utf8') + '</body>');
fs.mkdirSync('out/icon', { recursive: true }); await p.screenshot({ path: 'out/icon/icon.png' }); await b.close(); console.log('icon ok');
