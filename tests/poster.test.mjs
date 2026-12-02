import test from 'node:test';
import assert from 'node:assert/strict';
import {posterGlyph,posterText,posterTimeline,POSTER,POSTER_TONES} from '../dist/src/poster.js';

test('coverage becomes ASCII marks; a named word keeps its syllables where it is densest', () => {
  assert.equal(posterGlyph(.95), '#');
  assert.equal(posterGlyph(.6), '=');
  assert.equal(posterGlyph(.4), '+');
  assert.equal(posterGlyph(.25), ':');
  assert.equal(posterGlyph(.12), '·');
  assert.equal(posterGlyph(.05), '');
  assert.equal(posterGlyph(.9, '안'), '안');
  assert.equal(posterGlyph(.75, '안'), '#');
});

test('poster text: name, memory, date, order, and a dated file name', () => {
  const at = new Date(2026, 11, 2, 9, 5);
  const named = posterText({ term: '사랑해', memory: ' 첫 전시 날 ', createdAt: at.toISOString(), x: -2.575, z: 2.3 }, 3);
  assert.deepEqual(named, { title: '사랑해', named: true, memory: '첫 전시 날', date: '2026.12.02', year: 2026, edition: '№ 003', meta: '모래에 묻힌 3번째 말', place: 'x −2.58  z 2.30', file: 'living-language-20261202-0905.png' });
  const plain = posterText({ term: '손글씨', createdAt: at.toISOString() });
  assert.equal(plain.title, '이름 없는 나의 말');
  assert.equal(plain.named, false);
  assert.equal(plain.memory, '');
  assert.match(posterText({ term: '말', createdAt: 'nonsense' }).file, /^living-language-\d{8}-\d{4}\.png$/);
  assert.deepEqual(POSTER, { width: 1080, height: 1350 });
});

test('the timeline spreads the words across the years and keeps their order', () => {
  const words = Array.from({ length: 53 }, (_, i) => ({ term: 'w' + i, born: 1990 + Math.floor(i * 33 / 52) }));
  const line = posterTimeline(words, 15);
  assert.equal(line.length, 15);
  assert.equal(line[0].born, 1990);
  assert.equal(line.at(-1).born, 2023);
  for (let i = 1; i < line.length; i++) assert.ok(line[i].born >= line[i - 1].born);
  assert.deepEqual(posterTimeline([{ term: 'a', born: 2001 }, { term: 'b' }]), [{ term: 'a', born: 2001 }]);
});

test('night and day tones define the same colours', () => {
  const keys = Object.keys(POSTER_TONES.night).sort();
  assert.deepEqual(Object.keys(POSTER_TONES.day).sort(), keys);
  for (const tone of Object.values(POSTER_TONES)) {
    assert.equal(tone.word.length, 3);
    assert.equal(tone.dune.length, 3);
  }
});
