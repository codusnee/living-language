import test from 'node:test';
import assert from 'node:assert/strict';
import {CinematicOpening,OPENING_LENGTH,openingStory,openingShot,storyYear,yearTime,hourglassRadius,growRoots,BURIAL,STORY,HOURGLASS,VISITOR_LIMIT,KIND,landingDelay,ROOT_SPEED} from '../dist/src/opening.js';

const word = (term, born, peakYear, deathYear, phase, deathPredicted = false) => ({ term, born, peakYear, deathYear, phase, deathPredicted });
const WORDS = [
  word('멘붕', 2011, 2012, 2021, 'faded'),
  word('짱', 2000, 2014, null, 'settled'),
  word('엽기', 1999, 2001, 2018, 'faded'),
  word('갓생', 2021, 2023, 2035, 'declining', true),
  word('캡숑', 1997, 2005, 2010, 'faded'),
];
const find = (story, term) => story.entries.find(e => e.term === term);

test('years map onto the story clock in order and back again', () => {
  assert.equal(yearTime(STORY.start), STORY.from);
  assert.equal(yearTime(STORY.end), STORY.to);
  assert.equal(storyYear(0), 1990);
  assert.equal(storyYear(99), 2026);
  assert.equal(storyYear(yearTime(2011)), 2011);
});

test('the glass is an hourglass: a narrow neck, wider below than above', () => {
  assert.ok(hourglassRadius(0) < .1);
  assert.ok(hourglassRadius(-HOURGLASS.half) > hourglassRadius(HOURGLASS.half));
  for (let y = .2; y < 3; y += .4) assert.ok(hourglassRadius(y + .2) > hourglassRadius(y));
});

test('words are born in the upper bulb and die in their own years; only the dead fall', () => {
  const story = openingStory(WORDS);
  for (const e of story.entries) {
    assert.ok(e.tb >= STORY.from && e.tb < e.tp, e.term);
    assert.ok(e.y > .5 && e.y < HOURGLASS.half, 'inside the upper bulb');
  }
  assert.ok(find(story, '캡숑').td < find(story, '엽기').td && find(story, '엽기').td < find(story, '멘붕').td);
  assert.ok(find(story, '멘붕').td > find(story, '멘붕').tp);
  assert.equal(find(story, '갓생').td, 99, 'a death still to come does not fall');
  assert.equal(find(story, '갓생').land, null);
  assert.equal(find(story, '캡숑').kind, KIND.faded);
  assert.equal(find(story, '짱').kind, KIND.settled);
  assert.deepEqual(story.deaths, story.entries.filter(e => e.td < 99).map(e => e.td).sort((a, b) => a - b));
});

test('멘붕 and 짱 fall to where the visitor digs them up; the others land on the dune under the neck', () => {
  const story = openingStory(WORDS);
  for (const [term, spot] of Object.entries(BURIAL)) assert.deepEqual(find(story, term).land, spot);
  assert.ok(find(story, '짱').td > STORY.to, '짱 goes down after 2026, when the glass breaks');
  for (const e of story.entries) if (e.land && !BURIAL[e.term]) assert.ok(Math.hypot(...e.land) < 1, e.term);
  for (const e of story.entries) if (e.land) assert.equal(e.tl, e.td + landingDelay);
  assert.ok(Math.max(...story.entries.filter(e => e.land).map(e => e.tl)) < OPENING_LENGTH - 2, 'everything lands before the end');
});

test('words buried by earlier visitors return as the newest words and go home to their own spots', () => {
  const visitors = Array.from({ length: 9 }, (_, i) => ({ id: 'v' + i, term: i % 2 ? '손글씨' : '안녕' + i, x: -4 + i, z: 1.8, createdAt: '2026-11-29T00:00:00Z',
    handwriting: i === 8 ? undefined : [[[0, 0], [.5, .5]], [[.5, 0]]] }));
  const story = openingStory(WORDS, { visitors });
  const mine = story.entries.filter(e => e.kind === KIND.visitor);
  assert.equal(mine.length, VISITOR_LIMIT);
  assert.equal(story.visitors, VISITOR_LIMIT);
  mine.forEach((e, i) => {
    const v = visitors[visitors.length - VISITOR_LIMIT + i];
    assert.deepEqual(e.land, [v.x, v.z]);
    assert.ok(e.tb >= yearTime(2024) - .5 && e.tb < STORY.to);
    assert.equal(!!e.strokes, !!v.handwriting);
  });
  assert.ok(Math.min(...mine.map(e => e.td)) > find(story, '멘붕').td);
});

test('roots grow outward from each landing, arriving only after it lands, and stay on the field', () => {
  const story = openingStory(WORDS);
  assert.ok(story.roots.length > 200);
  const landed = story.entries.filter(e => e.land);
  for (const [x, z, arrival, dist, weight] of story.roots) {
    assert.ok(Math.abs(x) < 7 && Math.abs(z) < 7);
    assert.ok(weight > 0 && weight <= 1);
    const from = landed.find(e => Math.abs(arrival - dist / ROOT_SPEED - e.tl) < 1e-6);
    assert.ok(from, 'every root point belongs to a landing');
  }
  assert.deepEqual(growRoots([]), []);
  assert.deepEqual(openingStory(WORDS).roots, story.roots, 'deterministic');
});

test('the camera starts under the neck looking up and lands exactly on the live camera', () => {
  const start = openingShot(0, 16 / 9, [0, 9, 11.5], [0, 0, 0], .74);
  assert.ok(start.eye[1] < HOURGLASS.lift && start.target[1] > HOURGLASS.lift, 'below the neck, looking up through it');
  assert.ok(start.aperture > 0);
  for (const [aspect, eye, fov] of [[16 / 9, [0, 9, 11.5], .74], [9 / 16, [0, 12.8, 15.5], 1.02], [16 / 9, [0, 6.84, 8.74], .74]]) {
    for (const time of [30.9, 31]) {
      const shot = openingShot(time, aspect, eye, [0, 0, 0], fov);
      assert.deepEqual([shot.eye, shot.target, shot.fov, shot.aperture], [eye, [0, 0, 0], fov, 0]);
    }
    const before = openingShot(30.85, aspect, eye, [0, 0, 0], fov);
    assert.ok(Math.hypot(...before.eye.map((v, i) => v - eye[i])) < .05, 'no jump at the hand-off');
  }
  // A narrow screen stands farther back while the whole hourglass is in view.
  const wide = openingShot(15, 16 / 9, [0, 9, 11.5], [0, 0, 0], .74), tall = openingShot(15, 9 / 16, [0, 12.8, 15.5], [0, 0, 0], 1.02);
  assert.ok(Math.hypot(tall.eye[0], tall.eye[2]) > Math.hypot(wide.eye[0], wide.eye[2]) * 1.5);
});

test('the clock runs 31 seconds, replay resets it, and stop without a frame touches no GPU', () => {
  const opening = new CinematicOpening(null, () => { throw new Error('no GPU in this test'); }, true);
  opening.setWords(WORDS);
  opening.setVisitors([{ term: '안녕', x: 1, z: 1, createdAt: '2026-11-29T00:00:00Z' }]);
  assert.equal(opening.story.visitors, 1);
  opening.start();
  assert.equal(opening.advance(OPENING_LENGTH - .01), false);
  opening.start();
  assert.equal(opening.elapsed, 0);
  assert.equal(opening.advance(OPENING_LENGTH), true);
  opening.stop(); opening.stop();
  assert.equal(opening.active, false);
});
