// Salar. Garrisons hold their walls; one field army may act. Every plan is announced by the sardar one month
// ahead and is checked again before it starts, so a player who reacts (a garrison, a bigger army) stops it.
// Difficulty decides how active he is (DIFF.ai): none / once (one counter-move per campaign) / active.
import { CITIES } from './data.js';
import {
  DIFF, KHORASAN, armiesAt, sumPower, power, findPath, etaTurns, wallMult, militiaOf, men, oddsOf,
} from './rules.js';
import { cname, faNum, menFa, ODDS_FA, forceFa } from './text.js';
import { newArmy } from './state.js';
import { engaged } from './battle.js';

export function fieldArmy(s) { const a = s.armies[s.ai.fieldId]; return a && a.side === 'rebel' ? a : null; }

export function townDefence(s, id) {
  return (sumPower(s, armiesAt(s, id, 'gov')) + militiaOf(s, id)) * wallMult(s, id, 0);
}
const govMenAt = (s, id) => armiesAt(s, id, 'gov').reduce((t, a) => t + men(a), 0);
export const GARRISON_ENOUGH = 500;     // on «متعادل» this many men in a town always stops the counter-move

function viable(s, fa, kind, target, strict) {
  const fp = power(s, fa);
  if (kind === 'retake') {
    if (s.cities[target].owner !== 'gov') return false;
    if (DIFF[s.difficulty].ai === 'once' && govMenAt(s, target) >= GARRISON_ENOUGH) return false;
    return fp > townDefence(s, target) * (strict ? 1.3 : 1.1);
  }
  if (kind === 'relief') {
    const st = s.cities[target];
    if (!st.siege || st.owner === 'gov') return false;
    if (DIFF[s.difficulty].ai === 'once') return true;   // on «متعادل» Salar rides out once to break a siege: a battle, announced
    return fp > sumPower(s, armiesAt(s, target, 'gov')) * (strict ? 1.1 : 1.0);
  }
  return false;
}

function candidates(s, fa) {
  const mode = DIFF[s.difficulty].ai, out = [];
  for (const id of KHORASAN) {
    if (s.cities[id].owner !== 'gov' || id === fa.at) continue;
    const p = findPath(s, 'rebel', fa.at, id);
    if (!p || p.blockedAt) continue;
    const t = etaTurns(s, fa, p.path);
    if (t > 3) continue;
    if (viable(s, fa, 'retake', id, true)) out.push({ kind: 'retake', target: id, score: 50 - t * 5 });
  }
  if (mode === 'active' || mode === 'once') {
    for (const c of CITIES) {
      const st = s.cities[c.id];
      if (!st.siege || st.owner === 'gov' || c.id === fa.at) continue;
      const p = findPath(s, 'rebel', fa.at, c.id);
      if (!p || p.blockedAt) continue;
      const t = etaTurns(s, fa, p.path);
      if (t > 3) continue;
      if (viable(s, fa, 'relief', c.id, true)) out.push({ kind: 'relief', target: c.id, score: 70 + (c.id === 'mashhad' ? 20 : 0) - t * 5 });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

// month end, before movement: a plan announced last month starts now, if it still makes sense
export function activatePlans(s, ctx) {
  const plan = s.ai.plan;
  if (!plan) return;
  const fa = s.armies[plan.army];
  if (!fa) { s.ai.plan = null; return; }
  if (plan.active) { if (!fa.dest) s.ai.plan = null; return; }
  if (plan.turn >= s.turn) return;
  if (!viable(s, fa, plan.kind, plan.target, false)) {
    s.ai.plan = null;
    ctx.notes.push({ who: 'sardar', tone: 'good', title: 'سالار پا پس کشید', prio: 70, cityId: plan.target,
      text: `سواران سالار از ${cname(plan.target)} چشم پوشیدند.`,
      detail: plan.kind === 'retake'
        ? `پادگانی که در ${cname(plan.target)} گذاشتید کارش را کرد.`
        : `اردوی ما بزرگ‌تر از آن است که بشود به آن زد.` });
    return;
  }
  const p = findPath(s, 'rebel', fa.at, plan.target);
  if (!p) { s.ai.plan = null; return; }
  fa.dest = plan.target; fa.path = p.path.slice(1); fa.prog = 0; plan.active = true;
}

// month end, after everything: Salar's men regrow a little, and he may announce a plan for next month
export function planAI(s, ctx) {
  const d = DIFF[s.difficulty];
  const mashhadHeld = s.cities.mashhad.owner === 'rebel';
  let fa = fieldArmy(s);
  if (mashhadHeld && d.regen > 0) {
    if (fa && !fa.dest) {
      const cap = Math.round(3000 * d.enemy);
      const add = Math.min(Math.round(100 * d.regen), Math.max(0, cap - men(fa)));
      if (add > 0) { const c = Math.round(add * 0.6); fa.cav += c; fa.inf += add - c; }
    } else if (!fa && d.ai === 'active' && s.cities.mashhad.support >= 40 && s.turn % 4 === 0) {
      fa = newArmy(s, { side: 'rebel', name: 'سواران تازه سالار', at: 'mashhad', cav: Math.round(600 * d.enemy) });
      s.ai.fieldId = fa.id;
      ctx.notes.push({ who: 'sardar', tone: 'warn', title: 'سواران تازه سالار', prio: 55, cityId: 'mashhad',
        text: `سالار در مشهد ${menFa(men(fa))} سوار تازه گرد آورده است.`,
        detail: 'تا وقتی مشهد هوادار اوست، این چشمه خشک نمی‌شود.' });
    }
  }
  if (d.ai === 'none' || s.ai.plan || s.turn < 3 || s.flags.peace) return;
  if (d.ai === 'once' && s.ai.used) return;
  if (!fa || fa.dest || s.cities[fa.at].siege || engaged(s, fa.id)) return;
  const best = candidates(s, fa)[0];
  if (!best) {
    // the active Salar goes home when idle and away from his towns
    if (d.ai === 'active' && s.cities[fa.at].owner !== 'rebel' && mashhadHeld) {
      const p = findPath(s, 'rebel', fa.at, 'mashhad');
      if (p && !p.blockedAt) { fa.dest = 'mashhad'; fa.path = p.path.slice(1); fa.prog = 0; }
    }
    return;
  }
  s.ai.plan = { kind: best.kind, target: best.target, army: fa.id, turn: s.turn };
  s.ai.lastPlan = s.turn;
  if (d.ai === 'once') s.ai.used = true;
  const ours = best.kind === 'retake' ? townDefence(s, best.target) : sumPower(s, armiesAt(s, best.target, 'gov'));
  const odds = oddsOf(ours / Math.max(1, power(s, fa)));
  const fix = best.kind === 'retake'
    ? (d.ai === 'once' ? `اگر تا پایان ماه دست‌کم ${menFa(GARRISON_ENOUGH)} در ${cname(best.target)} بگذارید، از حمله دست می‌کشند.` : `پادگان ${cname(best.target)} را پر کنید یا اردو را به آنجا برگردانید.`)
    : `اردوی ${cname(best.target)} را پر کنید، یا پیش از رسیدنشان عقب بکشید.`;
  ctx.notes.push({ who: 'sardar', tone: 'warn', title: `سالار رو به ${cname(best.target)}`, prio: 92, cityId: best.target, armyId: fa.id,
    text: `سواران سالار ماه بعد رو به ${cname(best.target)} راه می‌افتند، قربان.`,
    detail: `نیرویشان ${forceFa(fa)} است. برآورد نبرد اگر امروز برسند: ${ODDS_FA[odds]}. ${fix}` });
}

export function planText(s) {
  const p = s.ai.plan;
  if (!p) return null;
  const fa = s.armies[p.army];
  if (!fa) return null;
  return p.active ? `${fa.name} در راه ${cname(p.target)} است.` : `${fa.name} ماه بعد رو به ${cname(p.target)} راه می‌افتد.`;
}
export { faNum };
