import test from 'node:test';
import assert from 'node:assert/strict';
import {CinematicOpening,OPENING_LENGTH,openingStory,openingShot,storyYear,yearTime,hourglassCells,hourglassWall,BURIAL,RAMP,STORY,HOURGLASS,VISITOR_LIMIT} from '../dist/src/opening.js';

// Node has no canvas: a solid block stands in for the rasterised glyphs.
const boxMask = (text, rows) => {
  const cols = [...text].length * rows;
  return { cols, rows, cov: new Float32Array(cols * rows).fill(1) };
};
const word = (term, born, peakYear, deathYear, phase, deathPredicted = false) => ({ term, born, peakYear, deathYear, phase, deathPredicted });
const WORDS = [
  word('멘붕', 2011, 2012, 2021, 'faded'),
  word('짱', 2000, 2014, null, 'settled'),
  word('엽기', 1999, 2001, 2018, 'faded'),
  word('갓생', 2021, 2023, 2035, 'declining', true),
];
const STRIDE = 24;
const rowsOf = story => Array.from({ length: story.count }, (_, i) => story.data.subarray(i * STRIDE, (i + 1) * STRIDE));
const glyphRows = (story, term) => rowsOf(story).filter(r => r[7] !== 1 && r[7] !== 2 && story.glyphs[r[12]] && [...term].includes(story.glyphs[r[12]]));

test('years map onto the story clock in order and back again', () => {
  assert.equal(yearTime(STORY.start), STORY.from);
  assert.equal(yearTime(STORY.end), STORY.to);
  assert.equal(storyYear(0), 1990);
  assert.equal(storyYear(99), 2026);
  assert.equal(storyYear(yearTime(2011)), 2011);
});

test('the dot comes first, the hourglass is drawn before any word, and words follow their own data', () => {
  const story = openingStory(WORDS, boxMask);
  const rows = rowsOf(story);
  assert.equal(rows[0][7], 2);
  assert.deepEqual(story.glyphs.slice(0, RAMP.length), RAMP);
  const glass = rows.filter(r => r[7] === 1);
  assert.ok(glass.length > 100);
  for (const ch of ['\\', '/', '|', ')', '(', '=', '#']) assert.ok(glass.some(r => story.glyphs[r[12]] === ch), ch);
  assert.ok(Math.max(...glass.map(r => r[4])) < STORY.from);
  const words = rows.filter(r => r[7] !== 1 && r[7] !== 2);
  assert.ok(Math.min(...words.map(r => r[4])) >= STORY.from);
  for (const r of words) {
    assert.ok(r[4] < r[5] && r[5] < r[6], 'birth < peak < erosion');
    assert.ok(Math.abs(r[0]) > HOURGLASS.frameX, 'words stay beside the hourglass');
  }
  const erosion = term => Math.min(...glyphRows(story, term).map(r => r[6]));
  // Real death years order the erosion; predicted deaths go after 2026; settled 짱 goes last.
  assert.ok(erosion('엽기') < erosion('멘붕'));
  assert.ok(erosion('멘붕') < STORY.to && erosion('갓생') > STORY.to);
  assert.ok(erosion('짱') > erosion('갓생'));
});

test('dying words fill the upper bulb, run through the neck in order, and pour out after the last drain', () => {
  const story = openingStory(WORDS, boxMask);
  const words = rowsOf(story).filter(r => r[7] !== 1 && r[7] !== 2);
  const inside = (x, y, upper) => {
    const s = (upper ? y - HOURGLASS.neck : HOURGLASS.neck - y) / HOURGLASS.glass;
    return s >= 0 && s <= 1 && Math.abs(x) <= hourglassWall(s);
  };
  const drained = words.filter(r => r[20] < 99).sort((a, b) => a[20] - b[20]);
  assert.ok(drained.length > 0 && drained.length < words.length);
  let last = -1;
  for (const r of words) {
    const arrive = r[6] + 1.25 + 1.5;
    assert.ok(inside(r[16], r[17], true), 'upper bulb slot');
    assert.ok(r[21] >= HOURGLASS.pour && r[21] >= arrive, 'pours after it arrives');
    if (r[20] < 99) {
      assert.ok(r[20] > arrive && r[20] < HOURGLASS.pour, 'drains while time runs');
      assert.ok(inside(r[18], r[19], false), 'lower bulb slot');
    }
  }
  for (const r of drained) { assert.ok(r[20] >= last); last = r[20]; }
  // The pile in the lower bulb grows upward in drain order.
  assert.ok(drained[0][19] < drained[drained.length - 1][19]);
});

test('멘붕 and 짱 grains come to rest where the visitor digs them up; the rest stay on the sand', () => {
  const story = openingStory(WORDS, boxMask);
  for (const [term, [x, z]] of Object.entries(BURIAL)) {
    const rows = glyphRows(story, term);
    assert.ok(rows.length > 0);
    for (const r of rows) {
      assert.equal(r[7], 3);
      assert.ok(Math.hypot((r[8] - x) / 1.25, (r[9] - z) / .7) <= .43);
    }
  }
  for (const r of rowsOf(story)) if (r[7] !== 3) assert.ok(Math.hypot(r[8] / 5.7, r[9] / 4.45) <= 1.0001);
});

test('words buried by earlier visitors return last, in their own hand, and rest where they were buried', () => {
  const strokeMask = (strokes, rows) => ({ cols: rows, rows, cov: new Float32Array(rows * rows).fill(1) });
  const visitors = Array.from({ length: 9 }, (_, i) => ({ id: 'v' + i, term: i % 2 ? '손글씨' : '안녕' + i, x: -4 + i, z: 1.8, createdAt: '2026-11-29T00:00:00Z',
    handwriting: i === 8 ? undefined : [[[0, 0], [.5, .5]], [[.5, 0]]] }));
  const story = openingStory(WORDS, boxMask, { visitors, strokeMask });
  const rows = rowsOf(story), mine = rows.filter(r => r[7] === 5);
  const nearest = r => visitors.reduce((best, v, i) => Math.hypot(v.x - r[8], v.z - r[9]) < Math.hypot(visitors[best].x - r[8], visitors[best].z - r[9]) ? i : best, 0);
  const spots = new Set(mine.map(nearest));
  assert.equal(spots.size, VISITOR_LIMIT, 'only the most recent visitors');
  for (const r of mine) {
    assert.ok(r[4] >= yearTime(2024) - .5 && r[4] < STORY.to + .6, 'born as the newest words');
    const spot = visitors[nearest(r)];
    assert.ok(Math.hypot(spot.x - r[8], spot.z - r[9]) < .4 && spot.id >= 'v3', 'lands where it was buried');
  }
  const others = rows.filter(r => r[7] === 0 || r[7] === 3 || r[7] === 4);
  assert.ok(Math.min(...mine.map(r => r[6])) > Math.max(...others.filter(r => r[7] !== 3).map(r => r[6])) - 1.2);
  // Plain handwriting is drawn in ASCII marks; a named word keeps its own syllables.
  assert.ok(mine.some(r => story.glyphs[r[12]] === '#'));
  assert.ok(mine.some(r => story.glyphs[r[12]] === '안'));
  // No canvas → the visitor's typed word is used instead of the strokes.
  const plain = openingStory([], boxMask, { visitors: [{ term: '안녕', x: 0, z: 0, handwriting: [[[0, 0], [1, 1]]] }] });
  assert.ok(rowsOf(plain).some(r => r[7] === 5 && plain.glyphs[r[12]] === '안'));
});

test('without data the opening still draws the hourglass', () => {
  const story = openingStory([], boxMask);
  assert.ok(story.count > 100);
  assert.ok(rowsOf(story).every(r => r[7] === 1 || r[7] === 2));
  assert.equal(hourglassCells().length, story.count - 1);
});

test('the pullback lands on exactly the live camera in both orientations', () => {
  for (const [aspect, eye, fov] of [[16/9,[0,9,11.5],.74],[9/16,[0,12.8,15.5],1.02]]) {
    for (const time of [29.9,30]) assert.deepEqual(openingShot(time,aspect,eye,[0,0,0],fov),{eye,target:[0,0,0],fov});
  }
});

test('replay resets the 30-second clock and end deletes the GPU resources exactly once', () => {
  const deleted = [];
  const noop = () => {};
  const gl = {
    createBuffer: () => 'buffer', createVertexArray: () => 'vao', createTexture: () => 'texture',
    bindVertexArray: noop, bindBuffer: noop, bufferData: noop, enableVertexAttribArray: noop, vertexAttribPointer: noop,
    bindTexture: noop, texParameteri: noop, texImage2D: noop, generateMipmap: noop, activeTexture: noop,
    getAttribLocation: () => 0, getUniformLocation: () => null,
    deleteVertexArray: x => deleted.push(x), deleteBuffer: x => deleted.push(x), deleteTexture: x => deleted.push(x), deleteProgram: x => deleted.push(x),
  };
  const opening = new CinematicOpening(gl, () => 'program', true, { mask: boxMask, atlas: () => null });
  opening.start();
  opening.setWords(WORDS);
  assert.ok(opening.story.count > 100);
  assert.equal(opening.advance(29.99), false);
  opening.start();
  assert.equal(opening.elapsed, 0);
  assert.equal(opening.advance(OPENING_LENGTH), true);
  opening.stop();
  opening.stop();
  assert.deepEqual(deleted, ['vao','buffer','texture','program']);
  assert.equal(opening.active, false);
  opening.start();
  assert.equal(opening.advance(.1), false);
  opening.stop();
  assert.equal(deleted.length, 8);
});
