// The bus between sim, view and ui. Owned by the lead. See docs/DESIGN.md section 5.
const handlers = new Map();
const SETTINGS_KEY = 'amirkabir.settings.v1';

function loadSettings() {
  const base = { quality: 'mid', autoQuality: true, sound: true, music: true, speed: 1 };
  try { return Object.assign(base, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch (e) { return base; }
}

export const app = {
  game: null,
  sel: { type: null, id: null },
  pick: null,
  busy: false,                 // true while a month is being played out
  settings: loadSettings(),

  on(evt, fn) { if (!handlers.has(evt)) handlers.set(evt, new Set()); handlers.get(evt).add(fn); return () => handlers.get(evt).delete(fn); },
  emit(evt, data) {
    const set = handlers.get(evt); if (!set) return;
    for (const fn of [...set]) { try { fn(data); } catch (e) { console.error('[bus ' + evt + ']', e); } }
  },

  setGame(game) {
    if (this.cityView) this.closeCity();
    this.game = game; this.sel = { type: null, id: null }; this.pick = null; this.busy = false;
    this.emit('game', game); this.emit('state');
  },

  select(type, id) {
    if (this.pick && type === 'city') { const p = this.pick; this.endPick(); p.onPick(id); return; }
    this.sel = { type: type || null, id: type ? id : null };
    this.emit('select', this.sel);
  },
  // The close-up city scene (the Tehran diorama and its sisters). Only government cities can be entered.
  cityView: null,              // null | cityId
  openCity(id) { if (this.cityView === id) return; this.cityView = id; this.endPick(); this.sel = { type: 'city', id }; this.emit('cityview', id); this.emit('select', this.sel); },
  closeCity() { if (!this.cityView) return; this.cityView = null; this.emit('cityview', null); },

  startPick(armyId, onPick) { this.pick = { army: armyId, onPick }; this.emit('pick', this.pick); },
  endPick() { if (this.pick) { this.pick = null; this.emit('pick', null); } },

  act(action) {
    if (!this.game || this.busy) return { ok: false, reason: '' };
    const r = this.game.do(action);
    if (r && r.ok) this.emit('state'); else if (r && r.reason) this.emit('toast', { text: r.reason, tone: 'warn' });
    return r;
  },

  setSetting(key, value) {
    this.settings[key] = value;
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch (e) { /* private mode */ }
    this.emit('settings', this.settings);
  },

  // Month end. The view animates report.steps and calls turnPlayed(); main.js adds a timeout fallback.
  _report: null,
  endTurn() {
    if (!this.game || this.busy || this.game.state.over) return null;
    // A pending battle must be fought first: the sim would refuse the month anyway.
    const pb = this.game.pendingBattle && this.game.pendingBattle();
    if (pb) { this.emit('toast', { text: 'نخست باید تکلیف ' + (pb.title || 'نبرد') + ' روشن شود.', tone: 'warn' }); return null; }
    this.endPick();
    this.busy = true;
    const report = this.game.endTurn();
    this._report = report;
    this.emit('turn:play', report);
    return report;
  },
  turnPlayed() {
    if (!this.busy) return;
    const report = this._report; this._report = null; this.busy = false;
    this.emit('state');
    this.emit('turn:done', report);
  },
};

if (typeof window !== 'undefined') window.app = app;   // for tests and debugging
