// Exhibition idle mode. When nobody touches the work it keeps breathing:
// wind wears the sand smooth and erases handwriting, grains blow across the surface,
// and now and then a word from the data rises out of the sand and crumbles again.
// After a long silence the sand is reset and the opening plays for the next visitor.
import { SIZE } from './field.js';

export const IDLE_DEFAULTS = { wind: 40, reset: 180, every: 9 };

// ?exhibit=0 turns idle mode off; ?idle=SECONDS and ?reset=SECONDS change the timing.
export function idleSettings(search = '') {
  const q = new URLSearchParams(search);
  const num = (key, fallback, min) => {
    const v = Number(q.get(key));
    return q.has(key) && Number.isFinite(v) && v >= min ? v : fallback;
  };
  const wind = num('idle', IDLE_DEFAULTS.wind, 3);
  return { enabled: q.get('exhibit') !== '0', wind, reset: Math.max(wind + 5, num('reset', IDLE_DEFAULTS.reset, 8)), every: IDLE_DEFAULTS.every };
}

export class IdleWatch {
  constructor({ wind = IDLE_DEFAULTS.wind, reset = IDLE_DEFAULTS.reset } = {}) {
    this.wind = wind;
    this.reset = reset;
    this.last = null;
  }
  touch(now) { this.last = now; }
  seconds(now) {
    if (this.last === null) this.last = now;
    return Math.max(0, (now - this.last) / 1000);
  }
  phase(now) {
    const s = this.seconds(now);
    return s >= this.reset ? 'reset' : s >= this.wind ? 'wind' : 'awake';
  }
  // 0 → 1 over the first 6 s of wind, so the gust arrives gently.
  windStrength(now) {
    const s = this.seconds(now) - this.wind;
    return s <= 0 ? 0 : Math.min(1, s / 6);
  }
}

const idleSmooth = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

// A rising word: 2.4 s to rise, holds, then crumbles cell by cell (later cells by `jitter`).
export const GHOST_LENGTH = 9;
export function ghostEnvelope(t, jitter = 0) {
  if (t <= 0 || t >= GHOST_LENGTH) return 0;
  const rise = idleSmooth(0, 2.4, t - jitter * .5);
  const fall = 1 - idleSmooth(5.2 + jitter * 1.8, 6.3 + jitter * 1.8, t);
  return rise * fall;
}

// Where a word may rise: inside the sand, away from the given points (capsules, buried words).
export function pickApparition(words, random, avoid = [], recent = []) {
  const pool = (words ?? []).filter(w => w?.term && !['멘붕', '짱'].includes(w.term) && !recent.includes(w.term));
  const list = pool.length ? pool : (words ?? []).filter(w => w?.term);
  if (!list.length) return null;
  const word = list[Math.floor(random() * list.length) % list.length];
  let best = null;
  for (let i = 0; i < 40; i++) {
    const x = (random() * 2 - 1) * 4.1, z = (random() * 2 - 1) * 2.5;
    const clear = Math.min(9, ...avoid.map(([ax, az, r = 1.4]) => Math.hypot(x - ax, z - az) - r));
    if (!best || clear > best.clear) best = { x, z, clear };
    if (clear > .4) break;
  }
  return { word, x: best.x, z: best.z };
}

// The life of a word as one quiet line: "엽기 · 1999 — 2018 소멸".
export function lifeLine(word) {
  if (!word) return '';
  const end = word.phase === 'settled' ? '정착'
    : word.deathPredicted ? `소멸 예측 ${word.deathYear}`
    : Number.isFinite(word.deathYear) ? `${word.deathYear} 소멸` : '';
  return `${word.term} · ${word.born} — ${end}`.trim();
}

// Rasterise a word onto the field grid: cells (index into the field) with a relief value.
// `mask(text, rows)` returns {cols, rows, cov}; the word lies flat on the sand, about `height` deep.
export function ghostCells(term, mask, x, z, n, { height = 1.25, random = Math.random } = {}) {
  const shape = mask(term, 14);
  const cell = height / shape.rows, width = shape.cols * cell;
  const step = SIZE / (n - 1), out = [];
  const i0 = Math.max(1, Math.floor((x - width / 2 + SIZE / 2) / step)), i1 = Math.min(n - 2, Math.ceil((x + width / 2 + SIZE / 2) / step));
  const j0 = Math.max(1, Math.floor((z - height / 2 + SIZE / 2) / step)), j1 = Math.min(n - 2, Math.ceil((z + height / 2 + SIZE / 2) / step));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const wx = i * step - SIZE / 2, wz = j * step - SIZE / 2;
    const u = (wx - (x - width / 2)) / cell - .5, v = (wz - (z - height / 2)) / cell - .5;
    if (u < 0 || v < 0 || u > shape.cols - 1 || v > shape.rows - 1) continue;
    const a = Math.floor(u), b = Math.floor(v), fu = u - a, fv = v - b;
    const at = (q, r) => shape.cov[Math.min(shape.rows - 1, r) * shape.cols + Math.min(shape.cols - 1, q)];
    const cov = (at(a, b) * (1 - fu) + at(a + 1, b) * fu) * (1 - fv) + (at(a, b + 1) * (1 - fu) + at(a + 1, b + 1) * fu) * fv;
    if (cov > .12) out.push({ k: j * n + i, v: cov, jitter: random() });
  }
  return out;
}

// Wind-blown grains skimming the surface from left to right (world units).
export class WindGrains {
  constructor(count = 150, random = Math.random) {
    this.random = random;
    this.grains = Array.from({ length: count }, () => this.spawn(true));
  }
  spawn(anywhere = false) {
    const r = this.random;
    return { x: anywhere ? -7 + r() * 14 : -7 - r() * 2, z: -4.2 + r() * 8.4, y: .03 + r() * r() * .5,
      speed: 1.4 + r() * 2.4, drift: (r() - .5) * .35, phase: r() * 6.28, life: r() };
  }
  step(dt, strength, time) {
    for (let i = 0; i < this.grains.length; i++) {
      const g = this.grains[i];
      const gust = .55 + .45 * Math.sin(time * .7 + g.phase);
      g.px = g.x; g.pz = g.z; g.py = g.y;
      g.x += g.speed * gust * strength * dt;
      g.z += g.drift * strength * dt;
      g.y = Math.max(.02, g.y + Math.sin(time * 2.1 + g.phase) * .05 * dt);
      g.life = Math.min(1, g.life + dt * .4);
      if (g.x > 7.2 || Math.abs(g.z) > 4.6) { this.grains[i] = this.spawn(); this.grains[i].life = 0; }
    }
  }
}
