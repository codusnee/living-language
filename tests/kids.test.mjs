import test from 'node:test';
import assert from 'node:assert/strict';
import {KidWorld,KID_AREA,kidShape} from '../dist/src/kids.js';

const inside = k => (k.x / KID_AREA.rx) ** 2 + (k.z / KID_AREA.rz) ** 2 <= 1.0001;
const ink = w => { let n = 0; for (let i = 0; i < w.ink.length / 4; i++) if (w.ink[i * 4 + 2] > -1e8) n++; return n; };
const run = (w, seconds, input = {}) => { for (let t = 0; t < seconds; t += 1 / 30) w.step(1 / 30, typeof input === 'function' ? input(t) : input); };

test('a kid is a lump of sand with eyes, two feet, a stick and a shadow', () => {
  const parts = new Set(kidShape().map(p => p[3]));
  assert.deepEqual([...parts].sort(), [0, 1, 2, 3, 4, 5]);
  assert.ok(kidShape().length > 1500);
});

test('nothing happens until they emerge; then they rise one after another', () => {
  const w = new KidWorld(6);
  run(w, 2);
  assert.ok(w.kids.every(k => k.rise === 0));
  w.emerge();
  run(w, 1);
  const risen = w.kids.filter(k => k.rise > 0).length;
  assert.ok(risen >= 1 && risen < 6, 'staggered');
  run(w, 6);
  assert.ok(w.kids.every(k => k.rise === 1));
});

test('they stay on the visible sand, keep apart, and scribble ink that copies spread', () => {
  const w = new KidWorld(6, 7);
  w.emerge();
  run(w, 90);
  assert.ok(w.kids.every(inside));
  for (const a of w.kids) for (const b of w.kids) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > .5);
  assert.ok(ink(w) > 100, 'they write in the sand');
});

test('a sweeping hand sends nearby kids running and wipes their writing; a resting hand draws them in', () => {
  const w = new KidWorld(6, 11);
  w.emerge(); run(w, 40);
  const k = w.kids[0];
  const before = Math.hypot(k.x - (k.x + .5), 0);
  const hand = { x: k.x + .5, z: k.z, inside: true, down: true, speed: 4, still: false };
  run(w, .2, { pointer: hand });
  assert.equal(k.state, 'flee');
  run(w, 1, { pointer: hand });
  assert.ok(Math.hypot(k.x - hand.x, k.z - hand.z) > before);
  for (let i = 0; i < w.ink.length / 4; i++) if (w.ink[i * 4 + 2] > -1e8) assert.ok(Math.hypot(w.ink[i * 4] - hand.x, w.ink[i * 4 + 1] - hand.z) >= .8);
  const w2 = new KidWorld(1, 3); w2.emerge(); run(w2, 3, { quiet: true });
  const kid = w2.kids[0], rest = { x: kid.x + 1.6, z: kid.z, inside: true, down: false, speed: 0, still: true };
  let came = false; run(w2, 20, t => { if (kid.state === 'curious') came = true; return { pointer: rest, quiet: true }; });
  assert.ok(came);
});

test('while the visitor writes, the kids do not', () => {
  const w = new KidWorld(6, 5);
  w.emerge(); run(w, 60, { quiet: true });
  assert.equal(ink(w), 0);
  assert.ok(w.kids.every(k => k.state !== 'write'));
  w.clearInk(); w.hide();
  assert.ok(w.kids.every(k => k.rise === 0));
});
