import test from 'node:test';
import assert from 'node:assert/strict';
import {CinematicOpening,OPENING_LENGTH,openingGrains,openingShot} from '../dist/src/opening.js';

test('each particle group collapses from D through W with the formation window intact', () => {
  const perLetter = 100;
  const grains = openingGrains(perLetter);
  assert.equal(grains.length, (perLetter * 4 + 1) * 8);
  assert.ok(grains[3] < 0);
  let previousRelease = 18;
  for (let letter = 0; letter < 4; letter++) {
    const first = (letter * perLetter + 1) * 8;
    const release = grains[first + 3];
    assert.ok(release > 10 && release + 1.09 < previousRelease);
    for (let i = first; i < first + perLetter * 8; i += 8) {
      assert.equal(grains[i + 3], release);
      assert.ok(Math.hypot(grains[i + 4] / 5.7, grains[i + 5] / 4.45) <= 1);
    }
    previousRelease = release;
  }
});

test('the pullback lands on exactly the live camera in both orientations', () => {
  for (const [aspect, eye, fov] of [[16/9,[0,9,11.5],.74],[9/16,[0,12.8,15.5],1.02]]) {
    for (const time of [29.9,30]) assert.deepEqual(openingShot(time,aspect,eye,[0,0,0],fov),{eye,target:[0,0,0],fov});
  }
});

test('replay resets the 30-second clock and end deletes the GPU resources exactly once', () => {
  const deleted = [];
  const gl = {
    createBuffer: () => 'buffer', createVertexArray: () => 'vao',
    bindVertexArray(){}, bindBuffer(){}, bufferData(){}, enableVertexAttribArray(){}, vertexAttribPointer(){},
    getAttribLocation: () => 0, getUniformLocation: () => null,
    deleteVertexArray: x => deleted.push(x), deleteBuffer: x => deleted.push(x), deleteProgram: x => deleted.push(x),
  };
  const opening = new CinematicOpening(gl, () => 'program', true);
  opening.start();
  assert.equal(opening.advance(29.99), false);
  opening.start();
  assert.equal(opening.elapsed, 0);
  assert.equal(opening.advance(OPENING_LENGTH), true);
  opening.stop();
  opening.stop();
  assert.deepEqual(deleted, ['vao','buffer','program']);
  assert.equal(opening.active, false);
  opening.start();
  assert.equal(opening.advance(.1), false);
  opening.stop();
  assert.equal(deleted.length, 6);
});
