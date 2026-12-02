import test from 'node:test';
import assert from 'node:assert/strict';
import {idleSettings,IdleWatch,ghostEnvelope,GHOST_LENGTH,pickApparition,lifeLine,ghostCells,WindGrains,IDLE_DEFAULTS} from '../dist/src/idle.js';
import {SandField,SIZE} from '../dist/src/field.js';

test('settings come from the address: defaults, custom timing, and off for rehearsals', () => {
  assert.deepEqual(idleSettings(''), { enabled: true, wind: IDLE_DEFAULTS.wind, reset: IDLE_DEFAULTS.reset, every: IDLE_DEFAULTS.every });
  const fast = idleSettings('?idle=5&reset=20');
  assert.equal(fast.wind, 5); assert.equal(fast.reset, 20);
  assert.equal(idleSettings('?exhibit=0').enabled, false);
  assert.ok(idleSettings('?idle=60&reset=10').reset > 60, 'reset always comes after the wind');
  assert.equal(idleSettings('?idle=abc').wind, IDLE_DEFAULTS.wind);
});

test('silence turns into wind, then a reset; any touch wakes it', () => {
  const idle = new IdleWatch({ wind: 40, reset: 180 });
  idle.touch(0);
  assert.equal(idle.phase(39_000), 'awake');
  assert.equal(idle.phase(41_000), 'wind');
  assert.ok(idle.windStrength(41_000) > 0 && idle.windStrength(41_000) < .5, 'the first gust is gentle');
  assert.equal(idle.windStrength(60_000), 1);
  assert.equal(idle.phase(181_000), 'reset');
  idle.touch(181_000);
  assert.equal(idle.phase(182_000), 'awake');
  assert.equal(idle.windStrength(182_000), 0);
});

test('a rising word rises, holds, crumbles cell by cell, and is gone', () => {
  assert.equal(ghostEnvelope(0), 0);
  assert.ok(ghostEnvelope(4, 0) > .95);
  assert.ok(ghostEnvelope(5.8, 0) < ghostEnvelope(5.8, 1), 'later cells hold longer');
  assert.equal(ghostEnvelope(GHOST_LENGTH), 0);
});

test('apparitions skip the two buried words and recent ones, and keep clear of capsules', () => {
  const words = [{ term: '멘붕' }, { term: '짱' }, { term: '엽기' }, { term: '갓생' }];
  let s = 1; const random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 30; i++) {
    const pick = pickApparition(words, random, [[0, 0, 1.5]], ['갓생']);
    assert.equal(pick.word.term, '엽기');
    assert.ok(Math.hypot(pick.x, pick.z) > 1.5);
  }
  assert.equal(pickApparition([], random), null);
});

test('a word’s life reads as one line', () => {
  assert.equal(lifeLine({ term: '엽기', born: 1999, deathYear: 2018, phase: 'faded' }), '엽기 · 1999 — 2018 소멸');
  assert.equal(lifeLine({ term: '헐', born: 2005, phase: 'settled' }), '헐 · 2005 — 정착');
  assert.equal(lifeLine({ term: '갓생', born: 2021, deathYear: 2035, deathPredicted: true, phase: 'declining' }), '갓생 · 2021 — 소멸 예측 2035');
});

test('the word is laid onto the field grid around its place', () => {
  const mask = (text, rows) => ({ cols: rows * 2, rows, cov: new Float32Array(rows * rows * 2).fill(1) });
  const n = 160, cells = ghostCells('엽기', mask, 1, -.5, n);
  assert.ok(cells.length > 100);
  const step = SIZE / (n - 1);
  for (const c of cells) {
    const x = (c.k % n) * step - SIZE / 2, z = Math.floor(c.k / n) * step - SIZE / 2;
    assert.ok(Math.abs(x - 1) <= 1.3 && Math.abs(z + .5) <= .7, 'inside the word box');
  }
});

test('wind wears sculpted sand and handwriting away; the ghost layer shows in the surface', () => {
  const field = new SandField(160);
  field.engrave(-1, 0, 1, 0);
  field.brush(0, 0, 'gather'); field.brush(0, 0, 'gather');
  const before = field.engravingLeft(), sculpt = Math.max(...field.sculpt);
  assert.ok(before > .5 && sculpt > 0);
  for (let i = 0; i < 60 * 30; i++) field.weather(1 / 60, 1);
  assert.ok(field.engravingLeft() < .05, 'strokes are gone after half a minute of wind');
  assert.ok(Math.max(...field.sculpt) < sculpt * .2);
  assert.equal(field.weather(1, 0), field.engravingLeft(), 'no wind, no change');
  const k = 80 * 160 + 80, gx = (80 / 159 - .5) * SIZE, flat = field.sample(gx, gx);
  field.ghost[k] = .2;
  assert.ok(field.sample(gx, gx) > flat + .19);
  assert.ok(field.renderHeights()[k * 2] > field.height[k]);
  field.reset();
  assert.equal(field.ghost[k], 0);
});

test('grains blow from left to right and come back round', () => {
  let s = 7; const random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const wind = new WindGrains(40, random);
  const x0 = wind.grains.map(g => g.x);
  wind.step(.1, 1, 0);
  assert.ok(wind.grains.every((g, i) => g.x >= x0[i] || g.x < -6.9));
  for (let i = 0; i < 400; i++) wind.step(.05, 1, i * .05);
  assert.ok(wind.grains.every(g => g.x <= 7.3 && Math.abs(g.z) <= 4.7));
  const still = wind.grains.map(g => g.x); wind.step(.1, 0, 0);
  assert.deepEqual(wind.grains.map(g => g.x), still, 'no wind, no movement');
});
