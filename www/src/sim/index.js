// The sim API (DESIGN.md section 4, plus the additions listed at the end of DESIGN.md).
// Pure ES module: no DOM, no dependencies, deterministic, JSON state.
import { createState, STATE_VERSION } from './state.js';
import { can as canAct, act } from './actions.js';
import { endTurn as runTurn, checkVictory, continuePeace } from './turn.js';
import { economy, cityInfo, armyInfo, forecast, pathInfo, roadInfo, reformsInfo, khansInfo } from './info.js';
import { objective, advice, issues } from './advisor.js';
import { pendingDecision } from './events.js';
import { pendingBattle, clearBattles } from './battle.js';
import { chronicle } from './world.js';
import { supplyAt, govArmies, prosperityOf } from './rules.js';

export { faNum, faDigits, DISCLAIMER, INTRO, ADVISORS, ODDS_FA } from './text.js';
export { DIFFICULTIES, MONTHS, CITIES, ROADS, BUILDINGS, UNITS, KHANS } from './data.js';
export { REFORMS } from './rules.js';

class Game {
  constructor(state) { this.state = state; }
  can(action) { try { return canAct(this.state, action); } catch (e) { return { ok: false, reason: 'فرمان نادرست است.' }; } }
  do(action) {
    const s = this.state;
    const ctx = { steps: [], notes: [] };
    let r;
    try { r = act(s, action, ctx); } catch (e) { return { ok: false, reason: 'فرمان نادرست است.' }; }
    if (r.ok) {
      for (const a of govArmies(s)) a.supplied = supplyAt(s, a.at).ok;
      checkVictory(s, ctx);
      if (s.over) clearBattles(s);
      for (const n of ctx.notes) chronicle(s, n.who, n.text);
      if (ctx.notes.length) r.notes = ctx.notes.map(n => { const o = { who: n.who, tone: n.tone, title: n.title, text: n.text }; if (n.detail) o.detail = n.detail; return o; });
    }
    return r;
  }
  forecast(armyId, cityId) { return forecast(this.state, armyId, cityId); }
  path(armyId, cityId) { return pathInfo(this.state, armyId, cityId); }
  endTurn() { return runTurn(this.state); }
  economy() { return economy(this.state); }
  cityInfo(id) { return cityInfo(this.state, id); }
  armyInfo(id) { return armyInfo(this.state, id); }
  roadInfo(id) { return roadInfo(this.state, id); }
  reforms() { return reformsInfo(this.state); }
  khans() { return khansInfo(this.state); }
  objective() { return objective(this.state); }
  advice() { return advice(this.state); }
  pendingDecision() { return pendingDecision(this.state); }
  pendingBattle() { return pendingBattle(this.state); }
  prosperity() { return prosperityOf(this.state); }
  continuePeace() { return continuePeace(this.state); }
  serialize() { return JSON.stringify(this.state); }
  _issues() { return issues(this.state); }
}

export function createGame(opts = {}) { return new Game(createState(opts)); }

export function loadGame(str) {
  const state = typeof str === 'string' ? JSON.parse(str) : JSON.parse(JSON.stringify(str));
  if (!state || state.v !== STATE_VERSION || !state.cities || !state.armies) throw new Error('save is not a game of this version');
  return new Game(state);
}
