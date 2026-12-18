// Boot, save/load and the month-end flow. Owned by the lead.
import { app } from './app.js';

const SAVE_KEY = 'amirkabir.save.v1';
const params = new URLSearchParams(location.search);
let sim = null;

// ---- save / load -------------------------------------------------------------------------------
app.hasSave = () => { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } };
app.saveInfo = () => {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); return s && s.meta ? s.meta : null; } catch (e) { return null; }
};
app.save = () => {
  if (!app.game) return;
  try {
    const st = app.game.state;
    localStorage.setItem(SAVE_KEY, JSON.stringify({ meta: { turn: st.turn, date: st.date, trust: st.trust, difficulty: st.difficulty, over: !!st.over, at: Date.now() }, data: app.game.serialize() }));
  } catch (e) { console.warn('save failed', e); }
};
app.clearSave = () => { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ } };
app.newGame = (opts = {}) => {
  const seed = opts.seed != null ? opts.seed : (Date.now() % 2147483647);
  app.setGame(sim.createGame({ seed, difficulty: opts.difficulty || 'normal' }));
  app.save();
  app.emit('screen', 'game');
};
app.continueGame = () => {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    app.setGame(sim.loadGame(s.data));
    app.emit('screen', 'game');
    return true;
  } catch (e) { console.warn('load failed', e); app.emit('toast', { text: 'بازی ذخیره‌شده خوانده نشد.', tone: 'bad' }); return false; }
};
app.toMenu = () => { app.save(); if (app.cityView) app.closeCity(); app.game = null; app.emit('game', null); app.emit('screen', 'menu'); };

let saveTimer = 0;
app.on('state', () => { clearTimeout(saveTimer); saveTimer = setTimeout(app.save, 400); });
app.on('turn:done', () => app.save());
document.addEventListener('visibilitychange', () => { if (document.hidden) app.save(); });

// ---- month end: the view plays the report, then calls app.turnPlayed(). Never hang if it does not. ----
let playTimer = 0;
app.on('turn:play', report => {
  clearTimeout(playTimer);
  const steps = report && report.steps ? report.steps.length : 0;
  const budget = app.settings.speed === 2 ? 1500 + steps * 350 : 2500 + steps * 900;
  playTimer = setTimeout(() => app.turnPlayed(), Math.min(budget, 20000));
  if (!app.viewReady || params.has('noanim')) { clearTimeout(playTimer); setTimeout(() => app.turnPlayed(), 30); }
});
app.on('turn:done', () => clearTimeout(playTimer));

// ---- boot ----------------------------------------------------------------------------------------
async function boot() {
  const fail = (what, e) => { console.error(what + ' failed to load', e); app.bootErrors = (app.bootErrors || []).concat(what + ': ' + (e && e.message)); };
  sim = await import('./sim/index.js');
  app.sim = sim;
  try { const v = await import('./view/index.js'); app.view = v.initView(document.getElementById('map')); app.viewReady = true; } catch (e) { fail('view', e); }
  try { const c = await import('./view/city/index.js'); app.city = c.initCityView(document.getElementById('city')); } catch (e) { fail('city', e); }
  try { const u = await import('./ui/index.js'); u.initUI(document.getElementById('ui')); } catch (e) { fail('ui', e); }
  document.getElementById('boot').classList.add('off');
  // test hooks: ?new=normal starts at once, ?seed=N fixes the seed, ?continue=1 loads the save
  if (params.has('new')) app.newGame({ difficulty: params.get('new') || 'normal', seed: params.has('seed') ? +params.get('seed') : undefined });
  else if (params.has('continue') && app.hasSave()) app.continueGame();
  else app.emit('screen', 'menu');
  app.booted = true;
}
boot().catch(e => { console.error(e); document.getElementById('boot').textContent = 'خطا در بارگذاری بازی'; });
