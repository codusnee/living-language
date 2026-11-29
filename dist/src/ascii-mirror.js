// ASCII mirror: the camera image rewritten in neologisms. Dark → empty, mid → · : + = #,
// bright → the next syllables of the word stream, so the visitor's silhouette reads as words.
// Frames stay in this browser: drawn to a canvas and discarded, never stored or sent.
export const MIRROR_RAMP = [' ', '·', ':', '+', '=', '#'];
const MIRROR_STEPS = [.14, .3, .42, .54, .65, .75];

// One continuous run of syllables (spaces dropped) taken from the word list.
export function mirrorStream(terms) {
  const text = (terms ?? []).map(t => String(t ?? '').replace(/\s+/g, '')).filter(Boolean).join('');
  return text ? [...text] : ['말'];
}

// Brightness (0..1, already mirrored, row-major) → glyph rows. Contrast is stretched between the
// 5th and 95th percentile so the figure stands out in any room. Word syllables continue along the
// bright cells in reading order, starting at `offset` in the stream.
export function asciiFrame(luma, cols, rows, stream, offset = 0) {
  const sorted = Float32Array.from(luma).sort();
  const low = sorted[Math.floor(sorted.length * .05)] ?? 0;
  const high = Math.max(low + .08, sorted[Math.floor(sorted.length * .95)] ?? 1);
  const out = [];
  let next = Math.max(0, Math.floor(offset));
  for (let r = 0; r < rows; r++) {
    const line = [];
    for (let q = 0; q < cols; q++) {
      const level = Math.max(0, Math.min(1, (luma[r * cols + q] - low) / (high - low)));
      let ch = ' ';
      if (level >= MIRROR_STEPS[5]) ch = stream[next++ % stream.length];
      else for (let k = 4; k >= 0; k--) if (level >= MIRROR_STEPS[k]) { ch = MIRROR_RAMP[k + 1]; break; }
      line.push({ ch, level });
    }
    out.push(line);
  }
  return out;
}

export class AsciiMirror {
  constructor({ canvas, video, cell = 8, fps = 18 }) {
    this.canvas = canvas;
    this.video = video;
    this.cell = cell;
    this.period = 1000 / fps;
    this.stream = mirrorStream([]);
    this.sample = document.createElement('canvas');
    this.sampleContext = this.sample.getContext('2d', { willReadFrequently: true });
    this.frame = null;
    this.last = 0;
    this.started = 0;
  }

  setWords(terms) { this.stream = mirrorStream(terms); }

  start() {
    if (this.frame !== null) return;
    this.started = performance.now();
    const loop = now => {
      this.frame = requestAnimationFrame(loop);
      if (now - this.last >= this.period) { this.last = now; this.draw(now); }
    };
    this.frame = requestAnimationFrame(loop);
  }

  stop() {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
    this.canvas.getContext('2d').clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  draw(now) {
    const { canvas, video, cell } = this;
    if (!video || video.readyState < 2 || !video.videoWidth) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    const cols = Math.max(8, Math.floor(width / cell)), rows = Math.max(6, Math.floor(height / cell));
    // Cover-fit the video into the grid and mirror it, like looking into a glass.
    const s = this.sampleContext, vw = video.videoWidth, vh = video.videoHeight;
    this.sample.width = cols; this.sample.height = rows;
    const scale = Math.max(cols / vw, rows / vh), dw = vw * scale, dh = vh * scale;
    s.save(); s.translate(cols, 0); s.scale(-1, 1);
    s.drawImage(video, (cols - dw) / 2, (rows - dh) / 2, dw, dh);
    s.restore();
    const pixels = s.getImageData(0, 0, cols, rows).data, luma = new Float32Array(cols * rows);
    for (let i = 0; i < luma.length; i++) luma[i] = (pixels[i * 4] * .299 + pixels[i * 4 + 1] * .587 + pixels[i * 4 + 2] * .114) / 255;
    // The text drifts slowly through the figure, so the words keep moving even when you stand still.
    const lines = asciiFrame(luma, cols, rows, this.stream, (now - this.started) / 420);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const ox = (width - cols * cell) / 2 + cell / 2, oy = (height - rows * cell) / 2 + cell / 2;
    // Two passes so the font changes only twice per frame: the ramp, then the words on top.
    for (const word of [false, true]) {
      ctx.font = `${word ? 600 : 400} ${Math.round(cell * (word ? 1.05 : .95))}px "Apple SD Gothic Neo","Noto Sans CJK KR","Noto Sans KR",Pretendard,sans-serif`;
      for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
        const { ch, level } = lines[r][q];
        if (ch === ' ' || (level >= MIRROR_STEPS[5]) !== word) continue;
        ctx.fillStyle = word ? `rgba(246,226,186,${(.62 + .38 * level).toFixed(2)})` : `rgba(214,182,128,${(.2 + .55 * level).toFixed(2)})`;
        ctx.fillText(ch, ox + q * cell, oy + r * cell);
      }
    }
  }
}
