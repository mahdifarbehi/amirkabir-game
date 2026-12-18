// Sound for امیرکبیر: everything is synthesised with WebAudio at run time. No sound files.
// sfx(name) plays a short effect; the ambient bed is a sparse plucked melody in a Shur-like mode over a
// soft drone. Both obey app.settings.sound / app.settings.music, start only after the first touch, and
// suspend when the page is hidden.
import { app } from './app.js';

let ctx = null, master = null, sfxBus = null, musicBus = null, noiseBuf = null;
let musicOn = false, schedTimer = 0, nextPhraseAt = 0, drone = null;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { return null; }
  master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.55; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = 0; musicBus.connect(master);
  // one second of white noise, shared by every noisy sound
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); let seed = 7;
  for (let i = 0; i < d.length; i++) { seed = (seed * 16807) % 2147483647; d[i] = (seed / 2147483647) * 2 - 1; }
  return ctx;
}

// ---- building blocks ----
function env(g, t, a, peak, decay) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + decay);
}
function tone(freq, t, { type = 'triangle', a = 0.004, peak = 0.2, decay = 0.4, bus = sfxBus, glide = 0, cutoff = 0 } = {}) {
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (glide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * glide), t + a + decay);
  let node = o;
  if (cutoff) {
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(cutoff, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(200, cutoff * 0.25), t + a + decay);
    o.connect(f); node = f;
  }
  node.connect(g); g.connect(bus); env(g, t, a, peak, decay);
  o.start(t); o.stop(t + a + decay + 0.05);
}
function noise(t, { dur = 0.15, peak = 0.2, type = 'bandpass', freq = 1000, q = 1, bus = sfxBus } = {}) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  s.connect(f); f.connect(g); g.connect(bus); env(g, t, 0.004, peak, dur);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
}
// a plucked string (tar / santur-like): bright attack, filter closing, two slightly detuned partials
function pluck(freq, t, peak = 0.12, decay = 1.2, bus = sfxBus) {
  tone(freq, t, { type: 'triangle', peak, decay, bus, cutoff: 3200 });
  tone(freq * 2.003, t, { type: 'sine', peak: peak * 0.35, decay: decay * 0.5, bus });
}
function drum(t, { f = 95, peak = 0.5, decay = 0.32 } = {}) {
  tone(f, t, { type: 'sine', peak, decay, glide: 0.55 });
  noise(t, { dur: 0.05, peak: peak * 0.25, freq: 900, q: 0.8 });
}

// Shur-like mode on D: the second degree is about a quarter-tone flat (koron)
const D4 = 293.66;
const cents = c => D4 * Math.pow(2, c / 1200);
const SHUR = [-500, -350, -200, 0, 150, 300, 500, 700, 800, 1000, 1200].map(cents); // A3 Bb-ish C D Ek F G A Bb C D

const SFX = {
  tap(t) { tone(1100, t, { type: 'sine', peak: 0.06, decay: 0.05, glide: 0.7 }); },
  confirm(t) { pluck(SHUR[3], t, 0.13, 0.5); pluck(SHUR[7], t + 0.09, 0.12, 0.7); },
  build(t) { for (let i = 0; i < 3; i++) { noise(t + i * 0.13, { dur: 0.06, peak: 0.28, freq: 700 + i * 60, q: 3 }); tone(190 - i * 12, t + i * 0.13, { type: 'sine', peak: 0.18, decay: 0.08 }); } },
  coins(t) { [2637, 3136, 2794, 3520].forEach((f, i) => tone(f, t + i * 0.06, { type: 'triangle', peak: 0.05, decay: 0.18 })); },
  drum(t) { [0, 0.3, 0.45, 0.75].forEach((d, i) => drum(t + d, { f: i % 2 ? 120 : 85, peak: 0.45 })); },
  battle(t) {
    noise(t, { dur: 0.6, peak: 0.25, type: 'lowpass', freq: 600 });
    [0, 0.18, 0.36, 0.5, 0.64].forEach(d => drum(t + d, { f: 70, peak: 0.55, decay: 0.3 }));
    tone(110, t + 0.1, { type: 'sawtooth', peak: 0.06, decay: 0.8, cutoff: 900 });
    tone(116.5, t + 0.1, { type: 'sawtooth', peak: 0.05, decay: 0.8, cutoff: 900 });
  },
  taken(t) { [3, 5, 6, 7, 10].forEach((k, i) => pluck(SHUR[k], t + i * 0.12, 0.13, 0.9)); drum(t, { f: 90 }); drum(t + 0.48, { f: 90 }); },
  bad(t) { tone(SHUR[2] / 2, t, { type: 'triangle', peak: 0.16, decay: 0.5, cutoff: 1200 }); tone(SHUR[1] / 2, t + 0.22, { type: 'triangle', peak: 0.16, decay: 0.8, cutoff: 1000 }); },
  chime(t) { [1, 2.76, 5.4].forEach((m, i) => tone(SHUR[7] * m, t, { type: 'sine', peak: 0.07 / (i + 1), decay: 1.4 / (i + 1) })); },
  open(t) { tone(420, t, { type: 'sine', peak: 0.05, decay: 0.12, glide: 1.4 }); },
  page(t) { noise(t, { dur: 0.12, peak: 0.08, type: 'highpass', freq: 2500, q: 0.5 }); },
  // battles: a short clash per round; a rising phrase for a victory, a quiet falling one for a setback
  clash(t) {
    noise(t, { dur: 0.22, peak: 0.2, type: 'lowpass', freq: 700 });
    drum(t, { f: 75, peak: 0.45, decay: 0.25 }); drum(t + 0.16, { f: 95, peak: 0.35, decay: 0.2 });
    noise(t + 0.05, { dur: 0.07, peak: 0.06, type: 'highpass', freq: 3800, q: 2 });
  },
  win(t) { drum(t, { f: 90 }); [3, 5, 7, 8, 10].forEach((k, i) => pluck(SHUR[k], t + 0.1 + i * 0.14, 0.12, 1.1)); drum(t + 0.8, { f: 85, peak: 0.35 }); },
  setback(t) { [7, 5, 4, 3].forEach((k, i) => pluck(SHUR[k] / 2, t + i * 0.2, 0.11, 1.2)); },
};

export function sfx(name) {
  if (!ctx || !app.settings || app.settings.sound === false) return;
  if (ctx.state !== 'running') return;
  const f = SFX[name]; if (!f) return;
  try { f(ctx.currentTime + 0.01); } catch (e) { /* never break the game for a sound */ }
}

// ---- ambient bed ----
function startDrone() {
  if (drone) return;
  const t = ctx.currentTime;
  const g = ctx.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(0.035, t + 4); g.connect(musicBus);
  const lfo = ctx.createOscillator(); const lg = ctx.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 0.012;
  lfo.connect(lg); lg.connect(g.gain); lfo.start();
  const oscs = [D4 / 2, D4 * 0.75].map((f, i) => { const o = ctx.createOscillator(); o.type = i ? 'sine' : 'triangle'; o.frequency.value = f; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; o.connect(lp); lp.connect(g); o.start(); return o; });
  drone = { g, oscs, lfo };
}
function stopDrone() {
  if (!drone) return;
  const d = drone; drone = null; const t = ctx.currentTime;
  d.g.gain.cancelScheduledValues(t); d.g.gain.setValueAtTime(d.g.gain.value, t); d.g.gain.linearRampToValueAtTime(0, t + 1.5);
  setTimeout(() => { d.oscs.forEach(o => o.stop()); d.lfo.stop(); d.g.disconnect(); }, 1700);
}
let deg = 3;
function phrase(t) {
  // a short stepwise line that leans on the mode's tonic and fourth, then a long breath
  const len = 3 + Math.floor(Math.random() * 4);
  let at = t;
  for (let i = 0; i < len; i++) {
    const step = [-1, -1, 1, 1, 0, 2, -2][Math.floor(Math.random() * 7)];
    deg = Math.max(0, Math.min(SHUR.length - 1, deg + step));
    if (i === len - 1) deg = [3, 6, 3, 7][Math.floor(Math.random() * 4)];
    pluck(SHUR[deg], at, 0.05 + Math.random() * 0.03, 1.6, musicBus);
    if (Math.random() < 0.25) pluck(SHUR[deg], at + 0.09, 0.025, 0.8, musicBus);   // santur-like double strike
    at += [0.35, 0.5, 0.7, 0.9][Math.floor(Math.random() * 4)];
  }
  return at + 3 + Math.random() * 5;
}
function scheduler() {
  if (!ctx || !musicOn) return;
  const now = ctx.currentTime;
  if (now + 0.5 >= nextPhraseAt) nextPhraseAt = phrase(Math.max(now + 0.1, nextPhraseAt));
}
function applyMusic() {
  const want = !!(ctx && app.settings && app.settings.music !== false && !document.hidden);
  if (want === musicOn) return;
  musicOn = want;
  if (!ctx) return;
  const t = ctx.currentTime;
  musicBus.gain.cancelScheduledValues(t); musicBus.gain.setValueAtTime(musicBus.gain.value, t);
  if (want) {
    musicBus.gain.linearRampToValueAtTime(0.8, t + 2);
    startDrone(); nextPhraseAt = t + 1.5;
    clearInterval(schedTimer); schedTimer = setInterval(scheduler, 300);
  } else {
    musicBus.gain.linearRampToValueAtTime(0, t + 1);
    stopDrone(); clearInterval(schedTimer);
  }
}

let inited = false;
export function initAudio() {
  if (inited) return; inited = true;
  const unlock = () => {
    if (!ensure()) return;
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    applyMusic();
  };
  window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
  window.addEventListener('keydown', unlock, { capture: true });
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) { applyMusic(); ctx.suspend().catch(() => {}); }
    else { ctx.resume().catch(() => {}); applyMusic(); }
  });
  app.on('settings', () => { if (ctx) applyMusic(); });
}
