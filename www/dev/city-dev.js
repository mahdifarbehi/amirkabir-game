// Test page for the town close-up alone (CITY team). Not part of the game.
//   dev/city.html?city=tehran&lv=1,1,1,1&build=granary&men=2000&low=1&q=mid&inR=0.4&owner=gov&stats=1
// Uses the real sim for the state, then overrides it from the query. window.dev has helpers for tests.
import { app } from '../src/app.js';
import { createGame } from '../src/sim/index.js';
import { initCityView } from '../src/view/city/index.js';

const q = new URLSearchParams(location.search);
if (q.get('q')) app.settings.quality = q.get('q');
const game = createGame({ seed: 7 });
app.game = game;
const S = game.state;
const KEYS = ['bazaar', 'farm', 'granary', 'barracks'];
const id = q.get('city') || 'tehran';

function apply(cid) {
  const c = S.cities[cid];
  if (q.get('lv')) q.get('lv').split(',').forEach((v, i) => { c.b[KEYS[i]] = +v; });
  if (q.get('build')) c.build = { b: q.get('build'), left: 2 };
  if (q.get('owner')) c.owner = q.get('owner');
  if (q.has('men')) {
    for (const a of Object.values(S.armies)) if (a.side === 'gov' && a.at === cid) a.at = 'nowhere';
    const n = +q.get('men');
    if (n > 0) S.armies.devArmy = { id: 'devArmy', side: 'gov', name: 'dev', at: cid, inf: n, cav: 0, art: 0, dest: null, path: [], garrison: true, supplied: true };
  }
  if (q.get('low')) S.grain = 0;
}
apply(id);

const cv = initCityView(document.getElementById('city'));
app.city = cv;
const inR = +(q.get('inR') || 0), inT = +(q.get('inT') || 0);
if (inR || inT) {
  const p = document.getElementById('dev-panel');
  p.style.display = 'block'; p.style.width = Math.round(innerWidth * inR) + 'px';
  cv.setInsets({ right: Math.round(innerWidth * inR), top: inT });
}
app.on('city:district', e => { window.lastDistrict = e; });

window.dev = {
  S, cv,
  level(b, L, city = app.cityView) { S.cities[city].b[b] = L; app.emit('state'); },
  // a finished building, as the month report brings it
  built(b, city = app.cityView) {
    const c = S.cities[city]; c.b[b] = Math.min(3, c.b[b] + 1); c.build = null;
    app.emit('state'); app.emit('turn:done', { steps: [{ k: 'built', city, b, level: c.b[b] }] });
  },
  build(b, city = app.cityView) { S.cities[city].build = b ? { b, left: 2 } : null; app.emit('state'); },
  open(city) { apply(city); app.openCity(city); },
};

app.openCity(id);
app.booted = true;
if (q.get('stats')) {
  const el = document.getElementById('dev-stats'); el.style.display = 'block';
  setInterval(() => { el.textContent = JSON.stringify(cv.stats()); }, 1000);
}
