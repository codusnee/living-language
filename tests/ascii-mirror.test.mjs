import test from 'node:test';
import assert from 'node:assert/strict';
import {asciiFrame,mirrorStream,MIRROR_RAMP} from '../dist/src/ascii-mirror.js';

test('the word stream runs the terms together without spaces and never comes up empty', () => {
  assert.deepEqual(mirrorStream(['멘붕', '폼 미쳤다', '', null]), [...'멘붕폼미쳤다']);
  assert.deepEqual(mirrorStream([]), ['말']);
});

test('dark stays empty, mid tones use the ramp, and bright cells read the words in order', () => {
  const cols = 10, rows = 2, luma = new Float32Array(cols * rows);
  for (let i = 0; i < cols; i++) { luma[i] = i / (cols - 1); luma[cols + i] = 1; }
  const frame = asciiFrame(luma, cols, rows, mirrorStream(['멘붕', '짱']));
  assert.equal(frame[0][0].ch, ' ');
  assert.ok(frame[0].slice(1, 7).every(c => c.ch === ' ' || MIRROR_RAMP.includes(c.ch)));
  const words = frame.flat().filter(c => !MIRROR_RAMP.includes(c.ch)).map(c => c.ch).join('');
  assert.ok(words.startsWith('멘붕짱멘붕'), words);
});

test('contrast adapts to a dim room: the brightest part still becomes words', () => {
  const luma = new Float32Array(100).fill(.05);
  for (let i = 40; i < 60; i++) luma[i] = .12;
  const frame = asciiFrame(luma, 10, 10, ['짱']);
  assert.ok(frame.flat().filter(c => c.ch === '짱').length >= 10);
});
