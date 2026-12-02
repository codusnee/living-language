import test from 'node:test';
import assert from 'node:assert/strict';
import { streamLevel, deathsBetween, sweepLevel, SandSound } from '../dist/src/sound.js';

test('the falling thread is loud only while grains of a dead word pass the neck', () => {
  const deaths = [10, 10.5, 11];
  assert.equal(streamLevel(deaths, 5), 0);
  assert.ok(streamLevel(deaths, 13) > .5);
  assert.ok(streamLevel(deaths, 13.2) > streamLevel([10], 13.2));
  assert.equal(streamLevel(deaths, 20), 0);
  assert.equal(streamLevel(undefined, 3), 0);
});

test('one crumble per word that dies between frames', () => {
  const deaths = [10, 10.5, 11];
  assert.equal(deathsBetween(deaths, 9.9, 10.6), 2);
  assert.equal(deathsBetween(deaths, 10, 10.4), 0);
  assert.equal(deathsBetween(null, 0, 99), 0);
});

test('scrape follows hand speed and stays in range', () => {
  assert.equal(sweepLevel(0), 0);
  assert.ok(sweepLevel(3) > 0 && sweepLevel(3) < 1);
  assert.equal(sweepLevel(40), 1);
});

test('without audio support the sound stays silent instead of throwing', () => {
  const sound = new SandSound(() => { throw new Error('no audio'); });
  assert.equal(sound.enable(), false);
  sound.update({ opening: 3, deaths: [] });
  sound.crumble(); sound.reveal(); sound.bury(); sound.setMuted(true);
});
