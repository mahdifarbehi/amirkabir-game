// Body of an async function run by tools/shot.mjs on dev/city.html (`app` and `sleep` are in scope).
// Opens all 13 towns, then taps a tag, plays a finished building, closes, and switches quality.
const { CITIES } = await import('/src/sim/data.js');
const { townSpec } = await import('/src/view/city/towns.js');
const { makeLayout } = await import('/src/view/city/layout.js');
const out = { towns: {}, checks: {} };
const errors = [];
window.addEventListener('error', e => errors.push(String(e.message)));
for (const c of CITIES) {
  app.closeCity();
  await sleep(50);
  app.openCity(c.id);
  await sleep(1300);
  const s = app.city.stats();
  const L = makeLayout(townSpec(c.id));
  out.towns[c.id] = { ok: s.open === c.id, build: s.buildMs, calls: s.drawCalls, tris: s.tris, peakCalls: s.peakCalls, peakTris: s.peakTris,
    houses: s.houses, trees: s.trees, figures: s.figures, lanes: L.dbg.lanes, freePct: Math.round((100 * L.dbg.occ[0]) / L.dbg.cellsInside) };
}
// interaction on the last town opened, then Tehran
app.closeCity(); await sleep(50); dev.open('tehran'); await sleep(1200);
const tag = document.querySelector('#city .cv-tag[data-b="granary"]');
window.lastDistrict = null; tag && tag.click();
out.checks.tagTap = window.lastDistrict;
app.emit('city:focus', { b: 'barracks' }); await sleep(900);
out.checks.afterFocus = app.city.stats().open;
app.closeCity(); await sleep(100);
const host = document.getElementById('city');
out.checks.closed = { on: host.classList.contains('on'), canvases: host.querySelectorAll('canvas').length, tags: host.querySelectorAll('.cv-tag').length };
for (const q of ['low', 'high', 'mid']) {
  app.setSetting('quality', q); app.openCity('tehran'); await sleep(1500);
  const s = app.city.stats();
  out.checks['q_' + q] = { dpr: s.dpr, calls: s.drawCalls, tris: s.tris, peakCalls: s.peakCalls, peakTris: s.peakTris, figures: s.figures, fps: s.fps };
  app.closeCity(); await sleep(60);
}
out.errors = errors;
return out;
