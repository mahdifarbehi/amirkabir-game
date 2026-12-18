// UI entry: builds the layers and wires them to the bus. See docs/DESIGN.md sections 5-6 and docs/ui-notes.md.
import { app, el, esc, n, sim, st, cityFa, faDigits } from './util.js';
import { ic } from './icons.js';
import { initLayers, toast, closePop, closeSheet, confirmSheet, setBackFallback, pushLayer, removeLayer, lock, onLayersChange } from './layers.js';
import { initHud, renderHud, hudEls } from './hud.js';
import { initPanel, setReformsData, forecastSheet } from './panel.js';
import { initTurn, onTurnPlay, onTurnDone, getHistory, resetTurn, showDecision, refreshDecisionChip } from './turn.js';
import { initScreens, showMenu, hideMenu, showEnd } from './screens.js';
import { initCoach, coachGame, coachEvent, schedule as coachSchedule } from './coach.js';
import { initBattle, battleEl, battlePending, openBattle, resetBattle, refreshBattleChip } from './battle.js';
import { initAudio, sfx } from '../audio.js';

let root, game, panel, pickbar, cityBack, screen = 'menu', raf = 0;

export function initUI(r) {
  root = r;
  root.classList.add('ui-root');
  initAudio();
  game = el('div', 'ui-layer ui-game');
  game.hidden = true;
  root.append(game);
  initLayers(root);

  const ctx = {
    panel: null, layout, refreshHud: refresh, focus, showCity, endTurn, pickBar, coachEvent,
    history: getHistory, deltaFloat, coach: () => coachSchedule(),
  };
  initHud(game, ctx);
  panel = ctx.panel = initPanel(game, ctx);
  initTurn(game, ctx);
  initBattle(game, ctx);
  initScreens(root, ctx);
  initCoach(game, ctx);              // in the game layer, under the decision and battle chips
  onLayersChange(() => coachSchedule());

  pickbar = el('div', 'ui-pickbar bar');
  pickbar.hidden = true;
  cityBack = el('button', 'ui-cityback bar');
  cityBack.type = 'button';
  cityBack.hidden = true;
  cityBack.innerHTML = `${ic('map')}<span>بازگشت به نقشه</span>`;
  game.append(pickbar, cityBack);
  pickbar.addEventListener('click', e => { if (e.target.closest('button')) { sfx('tap'); app.endPick(); } });
  cityBack.addEventListener('click', () => { sfx('open'); app.closeCity(); });

  // reform list fallback if the game object does not list them
  if (app.sim && app.sim.REFORMS) setReformsData(app.sim.REFORMS);

  // ---------------- bus ----------------
  app.on('screen', s => {
    screen = s;
    if (s === 'menu') { game.hidden = true; panel.close(); resetTurn(); resetBattle(); showMenu(); }
    else { hideMenu(); game.hidden = false; refresh(); }
    layout(); coachSchedule();
  });
  app.on('game', g => {
    closePop(); panel.close(); resetTurn(); resetBattle(); lock(false);
    if (!g) return;
    coachGame();
    // a loaded game may stop on a battle, a decision or the end
    const rest = () => { if (!app.game) return; if (sim('pendingDecision')) showDecision(); else if (st() && st().over) showEnd(); };
    setTimeout(() => { if (!app.game) return; if (battlePending()) openBattle(rest); else rest(); }, 300);
  });
  app.on('state', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(refresh); });
  app.on('select', sel => {
    if (screen !== 'game') return;
    closePop();
    if (sel && sel.type) panel.showSel(sel.type, sel.id); else if (panel.mode() && panel.mode().kind === 'sel') panel.close();
    coachSchedule();
  });
  app.on('cityview', id => { cityBack.hidden = !id || panel.isOpen(); panel.render(); layout(); });
  app.on('city:district', d => { if (d && d.city) panel.flashBuilding(d.city, d.b); });
  app.on('pick', p => {
    if (!p) { pickBar(false); const m = panel.mode(); if (m && m.kind === 'pick') panel.showSel('army', m.army); }
    else { const a = st() && st().armies[p.army]; pickBar(true, a); }
    layout();
  });
  app.on('turn:play', rep => { closePop(); closeSheet('forecast', true); refresh(); onTurnPlay(rep); });
  app.on('turn:done', rep => { refresh(); onTurnDone(rep); coachSchedule(); });
  app.on('toast', t => { if (t && t.text) toast(t.text, t.tone || 'info'); });
  app.on('settings', () => { if (panel.currentTab() === 'settings') panel.render(); });

  setBackFallback(() => {
    if (screen !== 'game' || !app.game) return false;
    if (app.cityView) { app.closeCity(); return true; }
    confirmSheet({ title: 'بازگشت به منو؟', text: 'بازی ذخیره می‌شود و هر وقت بخواهید از همین‌جا ادامه می‌دهید.', ok: 'ذخیره و منو', cancel: 'ادامهٔ بازی', onOk: () => app.toMenu() });
    return true;
  });

  addEventListener('resize', () => { layout(); });
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(() => layout());
    const { top, bottom } = hudEls();
    ro.observe(top); ro.observe(bottom); ro.observe(panel.el());
  }
}

function refresh() {
  if (screen !== 'game' || !app.game) return;
  try { renderHud(); } catch (e) { console.error('[ui] hud', e); }
  try { panel.render(); } catch (e) { console.error('[ui] panel', e); }
  refreshDecisionChip();
  refreshBattleChip();
  cityBack.hidden = !app.cityView || panel.isOpen();
  coachSchedule();
}

// ---------------- helpers given to the parts ----------------
function focus(type, id) {
  app.emit('focus', { type, id });          // the map listens and flies there
}
function showCity(id) {
  if (app.cityView && app.cityView !== id) app.closeCity();
  app.select('city', id); focus('city', id);
}
function endTurn() {
  if (app.busy || !app.game) return;
  closePop(); closeSheet('forecast', true); closeSheet('split', true);
  sfx('confirm');
  app.endTurn();
}
function pickBar(on, army) {
  document.documentElement.classList.toggle('ui-picking', !!on);
  if (!on) { pickbar.hidden = true; removeLayer('pick'); layout(); coachSchedule(); return; }
  pickbar.innerHTML = `${ic('move')}<span>مقصد ${esc((army && army.name) || 'سپاه')} را روی نقشه لمس کنید</span><button type="button" class="ghost small">${ic('close')}<span>انصراف</span></button>`;
  pickbar.hidden = false;
  pushLayer('pick', () => app.endPick());
  layout(); coachSchedule();
}
function deltaFloat(d) {
  const { top } = hudEls();
  for (const k of ['gold', 'grain']) {
    const v = Math.round(d[k] || 0); if (!v) continue;
    const anchor = top.querySelector(`[data-k="${k}"]`); if (!anchor) continue;
    const r = anchor.getBoundingClientRect();
    const f = el('div', 'ui-float ' + (v > 0 ? 'up' : 'down'), `<span dir="ltr">${v > 0 ? '+' : '−'}${n(Math.abs(v))}</span>`);
    // inside the top bar, just beside its value; it fades in place and never drifts over the letters
    f.style.left = (r.left - 6) + 'px'; f.style.top = (r.top + r.height / 2) + 'px';
    game.append(f);
    setTimeout(() => f.remove(), 1800);
  }
  if ((d.gold || 0) > 0) sfx('coins');
}

// ---------------- insets: tell the scenes what part of the screen the ui covers ----------------
let lastIns = '';
function layout() {
  // one «بازگشت به نقشه» at a time: the panel header's when the panel is open, else this small floating one
  if (cityBack) cityBack.hidden = screen !== 'game' || !app.cityView || panel.isOpen();
  const W = innerWidth, H = innerHeight;
  const portrait = H > W;
  root.classList.toggle('portrait', portrait);
  let ins = { top: 0, right: 0, bottom: 0, left: 0 };
  if (screen === 'menu') {
    const m = root.querySelector('.ui-menu .mpaper');
    if (m && !portrait) { const r = m.getBoundingClientRect(); ins.right = Math.max(0, W - r.left); }
    else if (m) { const r = m.getBoundingClientRect(); ins.bottom = Math.max(0, H - r.top); }
  } else {
    const { top, bottom } = hudEls();
    ins.top = Math.round(top.getBoundingClientRect().bottom);
    // in pick mode the banner under the top bar covers the map too: the view keeps town labels clear of it
    if (pickbar && !pickbar.hidden) ins.top = Math.max(ins.top, Math.round(pickbar.getBoundingClientRect().bottom));
    ins.bottom = Math.round(H - bottom.getBoundingClientRect().top);
    const P = !battleEl().hidden ? battleEl() : panel.el();
    if (!P.hidden) {
      const r = P.getBoundingClientRect();
      if (portrait) ins.bottom = Math.max(ins.bottom, Math.round(H - r.top));
      else ins.right = Math.round(W - r.left);
    }
    root.style.setProperty('--ins-r', ins.right + 'px');
    root.style.setProperty('--ins-b', ins.bottom + 'px');
  }
  const key = JSON.stringify(ins);
  if (key === lastIns) return;
  lastIns = key;
  try { app.view && app.view.setInsets && app.view.setInsets(ins); } catch (e) { /* view not ready */ }
  coachSchedule();
}
