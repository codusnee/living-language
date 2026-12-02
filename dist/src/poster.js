// 나의 말 포스터: the visitor's buried word as a gallery print (1080×1350 PNG, made in this browser).
// The word is drawn in teal ASCII; toward its lower edge it loses strokes (# = + : ·) and falls as
// grains into a dune. A timeline of neologisms runs down the left and ends with the visitor's word.
export const POSTER = { width: 1080, height: 1350 };
const UNNAMED = '손글씨';

// Coverage → ASCII mark; a named word keeps its own syllables in the densest cells.
export function posterGlyph(cov, syllable = null) {
  if (cov >= .82 && syllable) return syllable;
  return cov >= .72 ? '#' : cov >= .52 ? '=' : cov >= .34 ? '+' : cov >= .2 ? ':' : cov >= .1 ? '·' : '';
}

const pad = v => String(v).padStart(2, '0');

// Everything the poster says, decided apart from drawing (so it can be tested).
export function posterText(record, index = 1) {
  const named = record?.term && record.term !== UNNAMED;
  const at = new Date(record?.createdAt ?? Date.now());
  const when = Number.isNaN(at.getTime()) ? new Date() : at;
  const fixed = v => (Number.isFinite(v) ? (v < 0 ? '−' : '') + Math.abs(v).toFixed(2) : '—');
  return {
    title: named ? record.term : '이름 없는 나의 말',
    named: !!named,
    memory: (record?.memory ?? '').trim(),
    date: `${when.getFullYear()}.${pad(when.getMonth() + 1)}.${pad(when.getDate())}`,
    year: when.getFullYear(),
    edition: `№ ${String(Math.max(1, index)).padStart(3, '0')}`,
    meta: `모래에 묻힌 ${index}번째 말`,
    place: `x ${fixed(record?.x)}  z ${fixed(record?.z)}`,
    file: `living-language-${when.getFullYear()}${pad(when.getMonth() + 1)}${pad(when.getDate())}-${pad(when.getHours())}${pad(when.getMinutes())}.png`,
  };
}

// The left-hand timeline: a few words spread across the years, ending with the visitor's.
export function posterTimeline(words, count = 15) {
  const list = (words ?? []).filter(w => w?.term && Number.isFinite(w.born)).slice().sort((a, b) => a.born - b.born || a.term.localeCompare(b.term));
  if (list.length <= count) return list;
  return Array.from({ length: count }, (_, i) => list[Math.round(i * (list.length - 1) / (count - 1))]);
}

const SANS = '"Apple SD Gothic Neo","Noto Sans CJK KR","Noto Sans KR",Pretendard,"Malgun Gothic",sans-serif';
// One gothic face throughout; the ASCII marks keep a fixed width only for the handwriting grid.
const SERIF = SANS;
const MONO = SANS;
const GRID = '"SF Mono",Menlo,"JetBrains Mono","DejaVu Sans Mono",monospace';
// Two tones: night (the opening) and day (the sand the visitor walks on).
export const POSTER_TONES = {
  night: { bg: '#0B0C0A', glow: ['rgba(70,58,38,.42)', 'rgba(36,30,21,.18)', 'rgba(0,0,0,0)'], dune: [217, 183, 126], duneAlpha: 1,
    word: [159, 214, 207], wordGlow: .5, ink: '#ECE4D2', soft: '#A9A291', dim: '#6C675B', rule: 'rgba(217,183,126,.28)',
    settled: 'rgba(236,228,210,.78)', gone: 'rgba(169,162,145,.42)', alive: 'rgba(169,162,145,.66)', strike: 'rgba(169,162,145,.5)',
    colophon: 'rgba(236,228,210,.62)', colophonShadow: '#000', grainLight: .045, grainDark: .12 },
  day: { bg: '#E7DDCB', glow: ['rgba(255,248,232,.7)', 'rgba(246,236,214,.3)', 'rgba(231,221,203,0)'], dune: [118, 90, 56], duneAlpha: .9,
    word: [24, 92, 88], wordGlow: .12, ink: '#2A241C', soft: '#5E5545', dim: '#8C8170', rule: 'rgba(90,70,45,.3)',
    settled: 'rgba(42,36,28,.86)', gone: 'rgba(94,85,69,.45)', alive: 'rgba(94,85,69,.72)', strike: 'rgba(94,85,69,.55)',
    colophon: 'rgba(42,36,28,.72)', colophonShadow: 'rgba(231,221,203,.9)', grainLight: .05, grainDark: .07 },
};

// Seeded noise so the same record always prints the same poster.
function seeded(seed) {
  let s = (seed >>> 0) || 1;
  return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 >>> 0) / 4294967296);
}
const hash = text => [...String(text)].reduce((h, c) => Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0, 2166136261);

// Draws the poster onto `canvas`. `mask(text, rows)` and `strokeMask(strokes, rows)` give coverage grids.
export function drawPoster(canvas, record, { index = 1, words = [], terms = [], mask, strokeMask, tone = 'night', edits = null } = {}) {
  const { width: W, height: H } = POSTER;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const P = POSTER_TONES[tone] ?? POSTER_TONES.night;
  const INK = P.ink, SOFT = P.soft, DIM = P.dim, TEAL = P.word;
  // Name and memory can be changed in the preview without touching the buried capsule.
  if (edits) record = { ...record, term: edits.term?.trim() || '손글씨', memory: edits.memory ?? record?.memory };
  const text = posterText(record, index);
  const random = seeded(hash(`${record?.id ?? ''}${record?.createdAt ?? ''}${text.title}`));

  // Ground: warm black, a low light from where the word stands.
  ctx.fillStyle = P.bg;
  ctx.fillRect(0, 0, W, H);
  const light = ctx.createRadialGradient(650, 520, 30, 650, 600, 820);
  light.addColorStop(0, P.glow[0]);
  light.addColorStop(.55, P.glow[1]);
  light.addColorStop(1, P.glow[2]);
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, W, H);

  // The dune at the foot of the print, drawn grain by grain with the work's ripples.
  const surface = x => 1050 + 36 * Math.sin(x * .0058 + .8) + 14 * Math.sin(x * .017 + 2.1);
  for (let y = 990; y < H; y += 5) for (let x = 2; x < W; x += 5) {
    const top = surface(x);
    if (y < top) continue;
    const depth = Math.min(1, (y - top) / 220);
    const crest = Math.exp(-(y - top) / 10) * .35;
    const stripe = .5 + .5 * Math.sin(x * .045 + (y - top) * .11 + 2.6 * Math.sin(x * .006));
    const a = Math.min(.85, (.1 + .52 * stripe * stripe + crest) * (1 - depth * .5) * (.7 + random() * .6));
    ctx.fillStyle = `rgba(${P.dune},${(a * P.duneAlpha).toFixed(3)})`;
    const s = 1.3 + random() * 1.5;
    ctx.fillRect(x + (random() - .5) * 4, y + (random() - .5) * 4, s, s);
  }

  // The word. Handwriting keeps its strokes; a typed word uses its own letters.
  const strokes = record?.handwriting?.length ? record.handwriting : null;
  const shape = strokes && strokeMask ? strokeMask(strokes, 46) : mask ? mask(text.named ? record.term : '말', 24) : null;
  if (shape) {
    const box = { x: 330, y: 190, w: 650, h: 600 };
    const cell = Math.min(box.w / shape.cols, box.h / shape.rows, 34);
    const gw = cell * shape.cols, gh = cell * shape.rows;
    const ox = box.x + (box.w - gw) / 2, oy = box.y + (box.h - gh) / 2;
    const chars = !strokes && text.named ? [...record.term.replace(/\s+/g, '')] : [];
    const grains = [];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${Math.round(cell * .9)}px ${strokes ? GRID : SANS}`;
    for (let r = 0; r < shape.rows; r++) for (let q = 0; q < shape.cols; q++) {
      const cov = shape.cov[r * shape.cols + q];
      if (cov < .1) continue;
      // Lower in the word, more of it has already turned to sand.
      const fall = Math.max(0, Math.min(1, (r / shape.rows - .4) / .6 + (random() - .5) * .3));
      const level = cov * (1 - .95 * fall);
      const syllable = chars.length ? chars[Math.min(chars.length - 1, Math.floor((q + .5) / shape.cols * chars.length))] : null;
      const ch = posterGlyph(level, syllable);
      const x = ox + (q + .5) * cell, y = oy + (r + .5) * cell;
      if (ch) {
        const a = .38 + .62 * Math.min(1, level / .8);
        ctx.shadowColor = `rgba(${TEAL},${(P.wordGlow * a).toFixed(3)})`;
        ctx.shadowBlur = cell * .7;
        ctx.fillStyle = `rgba(${TEAL},${a.toFixed(3)})`;
        ctx.fillText(ch, x, y);
      }
      if (fall > .06 && random() < .3 + fall) grains.push({ x, y, fall });
    }
    ctx.shadowBlur = 0;
    // What has let go drifts down into the dune: teal at first, sand by the time it lands.
    for (const g of grains) {
      const n = 2 + Math.floor(random() * 6 * g.fall);
      for (let i = 0; i < n; i++) {
        const t = Math.pow(random(), 1.25);
        const x = g.x + (random() - .5) * 26 * t + 40 * t * t;
        const ground = surface(x) - 4;
        const y = g.y + (ground - g.y) * t;
        const sand = Math.min(1, t * 1.4);
        const rgb = TEAL.map((c, k) => Math.round(c + (P.dune[k] - c) * sand));
        ctx.fillStyle = `rgba(${rgb},${((.7 - .38 * t) * (.5 + .5 * g.fall)).toFixed(3)})`;
        const s = 1.5 + random() * 1.8 * (1 - t);
        ctx.fillRect(x, y, s, s);
      }
    }
  }

  // Header: the print's number and date.
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'right';
  ctx.fillStyle = INK;
  ctx.font = `300 44px ${SANS}`;
  ctx.fillText(text.edition, W - 72, 96);
  ctx.fillStyle = SOFT;
  ctx.font = `400 16px ${MONO}`;
  ctx.fillText(text.date, W - 72, 126);
  ctx.strokeStyle = P.rule;
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(72, 150); ctx.lineTo(W - 72, 150); ctx.stroke();

  // Timeline down the left: born, and struck through once gone; the visitor's word closes it.
  const line = posterTimeline(words.length ? words : terms.map((term, i) => ({ term, born: 1990 + i })), 15);
  let y = 214;
  ctx.textAlign = 'left';
  for (const w of line) {
    const gone = !w.deathPredicted && Number.isFinite(w.deathYear) && w.deathYear <= text.year;
    const settled = w.phase === 'settled';
    ctx.fillStyle = DIM;
    ctx.font = `400 15px ${MONO}`;
    ctx.fillText(String(w.born), 72, y);
    ctx.fillStyle = settled ? P.settled : gone ? P.gone : P.alive;
    ctx.font = `400 19px ${SANS}`;
    ctx.fillText(w.term, 130, y);
    if (gone) {
      const width = ctx.measureText(w.term).width;
      ctx.strokeStyle = P.strike;
      ctx.beginPath(); ctx.moveTo(128, y - 6); ctx.lineTo(132 + width, y - 6); ctx.stroke();
    }
    y += 38;
  }
  ctx.fillStyle = `rgba(${TEAL},.9)`;
  ctx.font = `500 15px ${MONO}`;
  ctx.fillText(String(text.year), 72, y + 10);
  ctx.font = `600 19px ${SANS}`;
  ctx.fillText(text.named ? text.title : '나의 말', 130, y + 10, 180);
  ctx.strokeStyle = `rgba(${TEAL},.55)`;
  ctx.beginPath(); ctx.moveTo(72, y + 26); ctx.lineTo(118, y + 26); ctx.stroke();

  // The word's caption, above the dune.
  ctx.textAlign = 'left';
  ctx.fillStyle = text.named ? INK : `rgb(${TEAL})`;
  ctx.font = `600 ${text.named ? 60 : 44}px ${SANS}`;
  ctx.fillText(text.title, 330, 890, W - 330 - 90);
  let cy = 890;
  if (text.memory) {
    cy += 48;
    ctx.fillStyle = SOFT;
    ctx.font = `400 23px ${SANS}`;
    ctx.fillText(`“${text.memory}”`, 332, cy, W - 330 - 90);
  }
  cy += 40;
  ctx.fillStyle = DIM;
  ctx.font = `400 17px ${SANS}`;
  ctx.fillText('언젠가 모래가 되어, 다음 사람에게 발견될 말', 332, cy);

  // Colophon over the sand.
  ctx.font = `400 15px ${MONO}`;
  ctx.fillStyle = P.colophon;
  ctx.shadowColor = P.colophonShadow; ctx.shadowBlur = 8;
  ctx.fillText(`${text.meta}   ·   묻힌 자리 ${text.place}`, 72, H - 62);
  ctx.textAlign = 'right';
  ctx.fillText('codusnee.github.io/living-language', W - 72, H - 62);
  ctx.shadowBlur = 0;

  // Film grain over everything, so it reads as a print rather than a screen.
  for (let i = 0; i < 26000; i++) {
    const light = random() < .5;
    ctx.fillStyle = light ? `rgba(255,240,215,${(random() * P.grainLight).toFixed(3)})` : `rgba(0,0,0,${(random() * P.grainDark).toFixed(3)})`;
    ctx.fillRect(random() * W, random() * H, 1, 1);
  }
  return text;
}

// Hands a drawn poster canvas to the browser as a PNG download. Nothing leaves this device.
export function downloadPoster(canvas, file) {
  return new Promise(resolve => canvas.toBlob(blob => {
    if (!blob) return resolve(null);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = file;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    resolve(file);
  }, 'image/png'));
}

// Draws the poster and downloads it in one step.
export function savePoster(record, options) {
  const canvas = document.createElement('canvas');
  const text = drawPoster(canvas, record, options);
  return new Promise(resolve => canvas.toBlob(blob => {
    if (!blob) return resolve(null);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = text.file;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    resolve(text.file);
  }, 'image/png'));
}
