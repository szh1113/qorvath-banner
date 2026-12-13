// Seeded randomness (mulberry32) so screenshot presets and tests are
// deterministic, while normal play seeds itself from the clock.

export function hashSeed(text) {
  let h = 2166136261;
  for (const ch of String(text)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export class Rng {
  constructor(seed) {
    this.state = (typeof seed === 'number' ? seed : hashSeed(seed ?? 'qorvath')) >>> 0;
    if (this.state === 0) this.state = 0x9e3779b9;
  }
  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(lo, hi) { // inclusive both ends
    return lo + Math.floor(this.next() * (hi - lo + 1));
  }
  chance(percent) {
    return this.next() * 100 < percent;
  }
}
