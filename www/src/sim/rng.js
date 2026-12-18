// Seeded RNG (mulberry32). Its whole state is one uint32 kept in game state (state.rng), so a saved game
// continues with exactly the same luck. Only battles use it ("small seeded luck").
export function rnd(s) {
  let t = (s.rng = (s.rng + 0x6D2B79F5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function seedOf(x) {
  if (typeof x === 'number' && Number.isFinite(x)) return (Math.floor(x) >>> 0) || 1;
  let h = 2166136261 >>> 0;                       // FNV-1a for string seeds
  for (const ch of String(x ?? 'amir')) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h || 1;
}
