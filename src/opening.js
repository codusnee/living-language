import {openingGroundGLSL} from './shaders.js';

// 〈말의 일생〉 — a 30-second ASCII opening driven by the word lifecycle data.
// 침묵 0–4 (a dot) · 모래시계 4–9 (an ASCII hourglass is drawn from the dot)
// · 유행 9–20.5 (1990→2026, words bloom in their real birth/peak years)
// · 소멸 (real death years): a word loses strokes (syllable → initial → # = + : ·) and its dots
//   are drawn into the hourglass, run through the neck, and pile in the lower bulb
// · 퇴적 24–30: the hourglass crumbles, the sand pours onto the floor and spreads into the terrain.
// 멘붕 and 짱 come to rest where the visitor later digs them up.
export const OPENING_LENGTH = 30;
export const STORY = { start: 1990, end: 2026, from: 9, to: 20.5 };
export const BURIAL = { '멘붕': [-1.85, .25], '짱': [1.65, 1.5] };
export const RAMP = ['.', '·', ':', '+', '=', '#'];
const INITIALS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const ATLAS_SIDE = 16, ATLAS_CELL = 64;
const KIND = { word: 0, origin: 1, seed: 2, buried: 3, predicted: 4, visitor: 5 };
export const VISITOR_LIMIT = 6;
const STRIDE = 24;
const CENTER_Y = 2.65;

const smooth = (a, b, time) => {
  const t = Math.max(0, Math.min(1, (time - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const blend = (a, b, weight) => a.map((value, i) => value + (b[i] - value) * weight);

export const yearTime = year => STORY.from + (year - STORY.start) / (STORY.end - STORY.start) * (STORY.to - STORY.from);
export function storyYear(time) {
  const k = Math.max(0, Math.min(1, (time - STORY.from) / (STORY.to - STORY.from)));
  return Math.round(STORY.start + k * (STORY.end - STORY.start));
}

export function openingShot(time, aspect, eye, target, fov) {
  const fit = Math.max(1, 1.08 / aspect);
  const widen = smooth(8.6, 16.8, time);
  const pullback = smooth(17.6, 29.9, time);
  const close = [0, 2.68, (6.5 - .4 * smooth(0, 8.6, time)) * Math.max(1, .9 / aspect)];
  const wide = [.2, 3.1, 7.5 * fit];
  const storyEye = blend(close, wide, widen);
  const storyTarget = blend([0, CENTER_Y, 0], [0, 2.9, 0], widen);
  return {
    eye: blend(storyEye, eye, pullback),
    target: blend(storyTarget, target, pullback),
    fov: .78 + (fov - .78) * pullback,
  };
}

const initialOf = ch => {
  const code = ch.codePointAt(0) - 0xAC00;
  return code >= 0 && code < 11172 ? INITIALS[Math.floor(code / 588)] : ch;
};

// Coverage grid of `text`, `rows` cells tall: the ASCII-art raster. Browser only.
export function canvasMask(text, rows) {
  const sub = 4, h = rows * sub;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const font = `800 ${Math.round(h * .9)}px "Apple SD Gothic Neo","Noto Sans CJK KR","Noto Sans KR",Pretendard,"Malgun Gothic",sans-serif`;
  ctx.font = font;
  const cols = Math.ceil((ctx.measureText(text).width + sub * 2) / sub);
  canvas.width = cols * sub;
  canvas.height = h;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.fillText(text, canvas.width / 2, h * .54);
  const pixels = ctx.getImageData(0, 0, canvas.width, h).data;
  const cov = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
    let sum = 0;
    for (let y = 0; y < sub; y++) for (let x = 0; x < sub; x++) sum += pixels[((r * sub + y) * canvas.width + q * sub + x) * 4 + 3];
    cov[r * cols + q] = sum / (sub * sub * 255);
  }
  return { cols, rows, cov };
}

// Coverage grid of a visitor's handwriting (sand strokes in world x/z), `rows` cells tall. Browser only.
export function canvasStrokeMask(strokes, rows) {
  const sub = 4, h = rows * sub, points = strokes.flat();
  const xs = points.map(p => p[0]), zs = points.map(p => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const scale = (h - sub * 3) / Math.max(.2, maxZ - minZ);
  const cols = Math.max(4, Math.ceil(((maxX - minX) * scale + sub * 3) / sub));
  const canvas = document.createElement('canvas');
  canvas.width = cols * sub; canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff';
  ctx.lineWidth = sub * 1.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const ox = (canvas.width - (maxX - minX) * scale) / 2, oy = (h - (maxZ - minZ) * scale) / 2;
  for (const stroke of strokes) {
    ctx.beginPath();
    stroke.forEach(([x, z], i) => ctx[i ? 'lineTo' : 'moveTo'](ox + (x - minX) * scale, oy + (z - minZ) * scale));
    if (stroke.length === 1) ctx.lineTo(ox + (stroke[0][0] - minX) * scale + .1, oy + (stroke[0][1] - minZ) * scale);
    ctx.stroke();
  }
  const pixels = ctx.getImageData(0, 0, canvas.width, h).data;
  const cov = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
    let sum = 0;
    for (let y = 0; y < sub; y++) for (let x = 0; x < sub; x++) sum += pixels[((r * sub + y) * canvas.width + q * sub + x) * 4 + 3];
    cov[r * cols + q] = Math.min(1, sum / (sub * sub * 255) * 1.6);
  }
  return { cols, rows, cov };
}

// Glyph atlas (white on transparent), 16×16 cells of 64px. Browser only.
export function canvasAtlas(glyphs) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ATLAS_SIDE * ATLAS_CELL;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  glyphs.forEach((glyph, i) => {
    const big = glyph === '·' || glyph === '.';
    ctx.font = `${big ? 700 : 500} ${big ? 58 : 46}px "Apple SD Gothic Neo","Noto Sans CJK KR","Noto Sans KR",Pretendard,"Malgun Gothic",sans-serif`;
    const x = (i % ATLAS_SIDE + .5) * ATLAS_CELL, y = (Math.floor(i / ATLAS_SIDE) + .5) * ATLAS_CELL;
    ctx.fillText(glyph === '.' ? '·' : glyph, x, y + (glyph === '.' ? 6 : 2));
  });
  return canvas;
}

// Hourglass geometry (world units). The neck sits where the first dot breathes.
export const HOURGLASS = { neck: CENTER_Y, glass: 1.42, bulb: 1.0, waist: .06, frameY: 1.55, frameX: 1.3, cell: .072, pour: 24.0 };
const ABSORB = 1.5;
export const hourglassWall = s => {
  const { bulb, waist } = HOURGLASS;
  return waist + (bulb - waist) * Math.pow(Math.sin(Math.min(1, Math.max(0, s)) * Math.PI / 2), .8);
};
// s at which the bulb holds `fraction` of its area, counted from the neck outward.
const bulbArea = (() => {
  const table = [0];
  for (let i = 1; i <= 200; i++) table.push(table[i - 1] + hourglassWall((i - .5) / 200));
  const total = table[200];
  return fraction => {
    const goal = Math.max(0, Math.min(1, fraction)) * total;
    let i = 1;
    while (i < 200 && table[i] < goal) i++;
    return (i - 1 + (goal - table[i - 1]) / Math.max(1e-6, table[i] - table[i - 1])) / 200;
  };
})();

// The ASCII hourglass: glass walls drawn with \ / | ) ( and a frame of # = |.
export function hourglassCells() {
  const { neck, glass, frameY, frameX, cell } = HOURGLASS;
  const cells = new Map();
  const put = (x, y, ch, order, cov = 1) => {
    const key = Math.round(x / cell) + ',' + Math.round((y - neck) / cell);
    if (!cells.has(key) || cells.get(key).order > order) cells.set(key, { x: Math.round(x / cell) * cell, y: neck + Math.round((y - neck) / cell) * cell, ch, order, cov });
  };
  for (const bulb of [1, -1]) for (const side of [-1, 1]) {
    for (let s = .004; s <= 1; s += .004) {
      const x = side * hourglassWall(s), y = neck + bulb * s * glass;
      const dx = side * (hourglassWall(s + .004) - hourglassWall(s - .004)), dy = bulb * glass * .008;
      const steep = Math.atan2(Math.abs(dx), Math.abs(dy));
      const ch = s < .07 ? (side < 0 ? ')' : '(') : steep < .38 ? '|' : steep > 1.2 ? '_' : (dx > 0) === (dy > 0) ? '/' : '\\';
      put(x, y, ch, s);
    }
  }
  for (const bar of [1, -1]) for (let x = -frameX; x <= frameX + 1e-6; x += cell) {
    put(x, neck + bar * frameY, '=', 1.1 + Math.abs(x) / frameX * .4);
    put(x, neck + bar * (frameY + cell), '#', 1.2 + Math.abs(x) / frameX * .4);
  }
  for (const side of [-1, 1]) for (let y = -frameY + cell; y < frameY - 1e-6; y += cell) put(side * frameX, neck + y, '|', 1.5 + (frameY - Math.abs(y)) / frameY * .3, .82);
  return [...cells.values()];
}

// Per-cell particles, 24 floats:
// [home x,y,z,coverage | birth,peak,erode,kind | land x,z,seed,detail | glyph,fallback,cell,0
//  | top-bulb x,y, bottom-bulb x,y | drain,pour,z,0]
export function openingStory(words, mask, { mobile = false, visitors = [], strokeMask = null } = {}) {
  let state = 172943;
  const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
  const glyphs = [...RAMP], index = new Map(glyphs.map((g, i) => [g, i]));
  const glyph = g => {
    if (index.has(g)) return index.get(g);
    if (glyphs.length >= ATLAS_SIDE * ATLAS_SIDE) return 5;
    index.set(g, glyphs.length); glyphs.push(g);
    return glyphs.length - 1;
  };
  const { neck, glass, frameY, frameX, pour: POUR } = HOURGLASS;
  const rows = [];
  const landAnywhere = () => {
    const angle = random() * Math.PI * 2, radial = Math.sqrt(random());
    return [radial * 5.7 * Math.cos(angle), radial * 4.45 * Math.sin(angle)];
  };
  const blank = [0, 0, 0, 0, 99, 99, 0, 0];
  // The dot that breathes in the dark, at the hourglass neck (drawn alone for the first seconds).
  rows.push([0, neck, 0, 1, 0, 0, 99, KIND.seed, 0, 0, .5, .5, 1, 1, .07, 0, ...blank]);

  // 탄생: the hourglass is drawn outward from the dot — glass first, then its frame.
  for (const c of hourglassCells()) {
    const [lx, lz] = landAnywhere();
    const height = (c.y - (neck - frameY)) / (2 * frameY);
    const g = glyph(c.ch);
    rows.push([c.x, c.y, (random() - .5) * .06, c.cov,
      4.3 + c.order * 2.3 + random() * .25, 7.9, POUR - .9 + height * 1.3 + random() * .4, KIND.origin,
      lx, lz, random(), random(), g, g, HOURGLASS.cell, 0, ...blank]);
  }

  // 유행 → 소멸: words bloom on both sides in their birth year and erode in their death year.
  const placed = [], wordRows = [];
  const entries = [];
  const list = (words ?? []).filter(w => w?.term && Number.isFinite(w.born)).slice().sort((a, b) => a.born - b.born);
  for (const word of list) {
    const birth = Math.max(STORY.from, yearTime(word.born)) + random() * .35;
    const peak = Math.max(birth + .8, yearTime(word.peakYear ?? word.born + 1));
    let erode;
    if (word.term === '짱') erode = 21.7;
    else if (word.phase === 'settled') erode = 20.7 + random() * .8;
    else if (word.deathPredicted && word.deathYear > STORY.end) erode = 20.6 + Math.min(1, (word.deathYear - 2027) / 19) * .7 + random() * .2;
    else if (Number.isFinite(word.deathYear)) erode = Math.max(peak + .9, yearTime(word.deathYear));
    else erode = 20.7 + random() * .8;
    const spot = BURIAL[word.term];
    entries.push({ term: word.term, birth, peak, erode, spot,
      kind: spot ? KIND.buried : word.deathPredicted && word.deathYear > STORY.end ? KIND.predicted : KIND.word });
  }
  // 순환: what earlier visitors buried returns as the newest words of 2025–26, in their own hand,
  // runs through the hourglass with everything else and comes back to rest where it was buried.
  const recent = (visitors ?? []).filter(v => v && Number.isFinite(v.x) && Number.isFinite(v.z) && (v.term || v.handwriting?.length)).slice(-VISITOR_LIMIT);
  recent.forEach((visitor, i) => {
    const birth = yearTime(2024) - .3 + i * (.8 / Math.max(1, recent.length)) + random() * .1;
    const written = visitor.handwriting?.length && strokeMask;
    entries.push({ term: !written || visitor.term !== '손글씨' ? visitor.term || '#' : '#', strokes: written ? visitor.handwriting : null,
      birth, peak: birth + .9, erode: 21.8 + i * .05 + random() * .1, spot: [visitor.x, visitor.z], kind: KIND.visitor });
  });
  for (const entry of entries) {
    const { birth, peak, erode, spot, kind } = entry;
    const chars = [...entry.term];
    const visitor = kind === KIND.visitor;
    const rowsTall = (mobile ? 9 : 10) + Math.floor(random() * 4), cell = visitor ? .08 : .064;
    const shape = entry.strokes ? strokeMask(entry.strokes, rowsTall + 3) : mask(entry.term, rowsTall);
    const w = shape.cols * cell, h = shape.rows * cell;
    let best = null;
    for (let attempt = 0; attempt < 60; attempt++) {
      const side = random() < .5 ? -1 : 1;
      const inner = frameX + .3 + w / 2, outer = (visitor ? 3.6 : 4.7) - w / 2;
      const x = side * (inner + random() * Math.max(0, outer - inner)), y = (visitor ? 1.5 : 1.05) + h / 2 + random() * Math.max(0, (visitor ? 2.8 : 3.7) - h);
      let score = 0;
      for (const p of placed) {
        const ox = Math.max(0, Math.min(x + w / 2, p.x + p.w / 2) - Math.max(x - w / 2, p.x - p.w / 2));
        const oy = Math.max(0, Math.min(y + h / 2, p.y + p.h / 2) - Math.max(y - h / 2, p.y - p.h / 2));
        if (p.birth < erode && birth < p.erode) score += ox * oy;
      }
      if (!best || score < best.score) best = { x, y, score };
    }
    placed.push({ x: best.x, y: best.y, w, h, birth, erode });
    // Visitors' words stand a little in front of the others.
    const z = visitor ? .55 + random() * .2 : (random() - .5) * 1.1;
    for (let r = 0; r < shape.rows; r++) for (let q = 0; q < shape.cols; q++) {
      const cov = shape.cov[r * shape.cols + q];
      if (cov < .1) continue;
      let c = Math.min(chars.length - 1, Math.floor((q + .5) / shape.cols * chars.length));
      while (chars[c] === ' ' && c > 0) c--;
      const ch = chars[c] === ' ' ? chars[c + 1] ?? '#' : chars[c];
      let land;
      if (spot) {
        const a = random() * Math.PI * 2, d = Math.sqrt(random()) * (kind === KIND.visitor ? .3 : .42);
        land = [spot[0] + Math.cos(a) * d * 1.25, spot[1] + Math.sin(a) * d * .7];
      } else land = landAnywhere();
      const row = [best.x + (q - shape.cols / 2 + .5) * cell, best.y + (shape.rows / 2 - r - .5) * cell, z + (random() - .5) * .05, cov,
        birth + random() * .25, peak, erode + cov * .55 + random() * .5, kind, land[0], land[1], random(), random(),
        glyph(ch), glyph(initialOf(ch)), cell, 0, 0, 0, 0, 0, 99, POUR, (random() - .5) * .3, 0];
      rows.push(row);
      wordRows.push(row);
    }
  }

  // The hourglass keeps time: grains collect in the upper bulb in the order words die,
  // run through the neck at a steady rate, pile in the lower bulb, and pour out at the end.
  const flow = wordRows.map(row => ({ row, arrive: row[6] + 1.25 + ABSORB })).sort((a, b) => a.arrive - b.arrive);
  const rate = Math.max(1, flow.length / 8.5), lastDrain = POUR - .9;
  let previous = -Infinity;
  for (const f of flow) {
    const t = Math.max(f.arrive + .4, previous + 1 / rate);
    if (t <= lastDrain) { f.drain = t; previous = t; } else f.drain = 99;
  }
  const drains = flow.filter(f => f.drain < 99).map(f => f.drain);
  let drained = 0, most = 1;
  flow.forEach((f, i) => { while (drained < drains.length && drains[drained] <= f.arrive) drained++; f.present = i - drained; most = Math.max(most, f.present); });
  let order = 0;
  for (const f of flow) {
    const sTop = .04 + bulbArea(f.present / most * .9) * .92;
    const topY = neck + sTop * (glass - .08);
    f.row[16] = (random() * 2 - 1) * Math.max(0, hourglassWall(sTop) - .09);
    f.row[17] = topY;
    f.row[20] = f.drain;
    if (f.drain < 99) {
      const sBot = 1 - bulbArea(order++ / Math.max(1, drains.length) * .9) * .96;
      f.row[18] = (random() * 2 - 1) * Math.max(0, hourglassWall(sBot) - .09);
      f.row[19] = neck - sBot * (glass - .06);
      f.row[21] = Math.max(POUR + .25 + (f.row[19] - (neck - glass)) / glass * .5, f.arrive + .3);
    } else {
      f.row[21] = Math.max(POUR + .7 + (topY - neck) / glass * .7, f.arrive + .3);
    }
  }
  const data = new Float32Array(rows.length * STRIDE);
  rows.forEach((row, i) => data.set(row, i * STRIDE));
  return { data, glyphs, count: rows.length, visitors: recent.length };
}

const openingVertex = `#version 300 es
precision highp float;
in vec4 aHome;
in vec4 aTime;
in vec4 aLand;
in vec4 aGlyph;
in vec4 aFlow;
in vec4 aDrain;
uniform mat4 uView,uProjection;
uniform sampler2D uHeight;
uniform float uGrid,uOpening,uDpr,uPixelHeight,uSpotlight;
out float vAlpha;
out vec3 vColor;
flat out float vGlyph;
${openingGroundGLSL}
const float NECK=${HOURGLASS.neck.toFixed(3)};
float finalHeight(vec2 p){
  return texture(uHeight,clamp((p/14.+.5)*(1.-1./uGrid)+.5/uGrid,vec2(.5/uGrid),vec2(1.-.5/uGrid))).r;
}
// Where a dying word's grain is at time tau: drawn into the upper bulb, waiting, through the neck, piled below.
vec3 hourglassPath(float tau,vec3 home,float slip){
  float arrive=slip+${ABSORB.toFixed(2)};
  vec3 top=vec3(aFlow.xy,aDrain.z);
  if(tau<arrive){
    float k=smoothstep(slip,arrive,tau);
    vec3 p=mix(home,top,k);
    p.y+=sin(k*3.14159)*(.35+aLand.z*.5);
    p.z+=sin(k*3.14159)*(aLand.w-.5)*.9;
    return p;
  }
  float d=tau-aDrain.x;
  if(d<0.)return top;
  vec3 waist=vec3(0.,NECK,0.);
  if(d<.32)return mix(top,waist,smoothstep(0.,.32,d));
  float f=d-.32;
  vec3 bottom=vec3(aFlow.zw,aDrain.z*.5);
  float landAt=sqrt(2.*(NECK-bottom.y)/7.);
  if(f<landAt)return vec3((aLand.z-.5)*.03,NECK-3.5*f*f,0.);
  return mix(vec3(0.,bottom.y,0.),bottom,smoothstep(0.,.35,f-landAt));
}
void main(){
  float t=uOpening;
  vec3 home=aHome.xyz;
  float cov=aHome.w,birth=aTime.x,peak=aTime.y,erode=aTime.z,kind=aTime.w;
  float seed=aLand.z,detail=aLand.w,cell=aGlyph.z;
  bool isSeed=abs(kind-2.)<.5,isGlass=abs(kind-1.)<.5,isPredicted=abs(kind-4.)<.5,isVisitor=abs(kind-5.)<.5;
  bool isBuried=abs(kind-3.)<.5||isVisitor;
  vec3 teal=vec3(.62,.86,.84);
  vec3 gold=vec3(.93,.78,.53);
  vec3 pos=home;
  float alpha=0.,glyph=1.;
  bool grain=false;
  if(isSeed){
    float breath=.5+.5*sin(t*2.1-1.57);
    alpha=smoothstep(.25,1.3,t)*(1.-smoothstep(4.5,5.4,t))*(.42+.58*breath);
    pos.y+=.02*sin(t*.9);
    vColor=mix(gold,vec3(1.,.93,.8),breath*.6);
    vGlyph=1.;
    vec4 v=uView*vec4(pos,1.);
    gl_Position=uProjection*v;
    gl_PointSize=clamp(cell*1.7*uProjection[1][1]*.5*uPixelHeight/max(.1,-v.z),1.,96.);
    vAlpha=alpha;
    return;
  }
  // The hourglass is drawn out of the dot; words surface from the dark where they live.
  vec3 origin=isGlass?vec3(0.,NECK,0.):home+vec3((seed-.5)*.3,(detail-.5)*.3,-1.6);
  float travel=smoothstep(birth-1.1,birth+.05,t);
  pos=mix(origin,home,travel);
  if(!isGlass)pos.y+=sin(travel*3.14159)*(seed-.5)*.3;
  float rise=smoothstep(birth-.15,birth+.75,t);
  float glow=exp(-pow((t-peak)/1.25,2.));
  float vitality=rise*(.77+.23*glow);
  if(isPredicted)vitality*=1.-.42*step(${STORY.to.toFixed(1)},t)*(.5+.5*sin(t*15.+detail*40.));
  float wear=clamp((t-erode)/1.25,0.,1.);
  float level=cov*vitality*(1.-wear);
  glyph=level>.8?aGlyph.x:level>.66?aGlyph.y:level>.54?5.:level>.43?4.:level>.33?3.:level>.22?2.:level>.1?1.:0.;
  alpha=smoothstep(birth-1.1,birth-.7,t)*min(1.,.42+.9*smoothstep(0.,.85,level));
  vColor=mix(gold,vec3(1.,.95,.83),glow*rise*.8+.15*level);
  if(isVisitor)vColor=mix(teal,vec3(.9,1.,.98),glow*rise*.7+.1*level);
  // When visitors' words arrive, the others step back so the newest words shine.
  else if(!isGlass)alpha*=1.-.55*uSpotlight*smoothstep(19.,19.9,t);
  float slip=erode+1.25;
  if(t>slip){
    grain=true;
    // Words travel through the hourglass; the hourglass itself simply crumbles.
    float released=isGlass?slip:aDrain.y;
    vec3 start=isGlass?home:hourglassPath(min(t,released),home,slip);
    pos=start;
    float lit=.55+seed*.36+detail*.08;
    vColor=mix(vec3(.56,.41,.25),vec3(.95,.8,.55),lit);
    alpha=isGlass?.5+seed*.3:.55+seed*.35;
    if(t>released){
      // 퇴적: poured onto the floor beneath the hourglass, then spread out into the terrain.
      float age=t-released;
      vec2 impact=start.xz+vec2(seed-.5,detail-.5)*(isGlass?.5:.9);
      float impactY=openingGround(impact,finalHeight(impact),t)+.027;
      float acceleration=4.2+seed*2.;
      float drop=sqrt(max(.02,2.*(start.y-impactY)/acceleration));
      pos.xz=mix(start.xz,impact,min(1.,age/drop));
      pos.y=max(impactY,start.y-.5*acceleration*age*age);
      if(age>drop){
        float spill=smoothstep(released+drop,released+drop+(isVisitor?2.2:isBuried?3.:2.8+detail*1.8),t);
        pos.xz=mix(impact,aLand.xy,spill);
        float ground=openingGround(pos.xz,finalHeight(pos.xz),t);
        float bounce=age-drop;
        pos.y=ground+.021+.1*sin(min(bounce,.66)*4.75)*exp(-bounce*4.)+sin(spill*3.14159)*(.04+seed*.16);
      }
      float fade=isBuried?1.-smoothstep(29.3,30.,t):1.-smoothstep(27.+detail,29.6,t);
      float twinkle=isBuried?.75+.25*sin(t*3.1+detail*31.):1.;
      alpha*=fade*twinkle;
      if(isBuried){alpha=fade*twinkle*.95;vColor=isVisitor?mix(teal,vec3(.9,1.,.98),seed):mix(vec3(1.,.86,.6),vec3(1.,.97,.86),seed);}
    }
  }
  vec4 v=uView*vec4(pos,1.);
  gl_Position=uProjection*v;
  if(grain){
    vGlyph=-1.;
    bool shining=isBuried&&t>aDrain.y;
    gl_PointSize=clamp(uDpr*(1.+seed*.9)*(shining?17.:10.)/max(1.,-v.z),.75,shining?8.:5.2);
  }else{
    vGlyph=glyph;
    gl_PointSize=clamp(cell*uProjection[1][1]*.5*uPixelHeight/max(.1,-v.z),1.,96.);
  }
  vAlpha=alpha;
}
`;
const openingFragment = `#version 300 es
precision highp float;
in float vAlpha;
in vec3 vColor;
flat in float vGlyph;
uniform sampler2D uAtlas;
out vec4 color;
void main(){
  float alpha;
  if(vGlyph<0.){
    float r=length(gl_PointCoord-.5);
    alpha=(1.-smoothstep(.12,.5,r))*vAlpha;
  }else{
    vec2 slot=vec2(mod(vGlyph,${ATLAS_SIDE}.),floor(vGlyph/${ATLAS_SIDE}.));
    alpha=texture(uAtlas,(slot+gl_PointCoord)/${ATLAS_SIDE}.).a*vAlpha;
  }
  if(alpha<.004)discard;
  color=vec4(vColor,alpha);
}
`;

export class CinematicOpening {
  constructor(gl, makeProgram, mobile, { mask = canvasMask, atlas = canvasAtlas, strokeMask = canvasStrokeMask } = {}) {
    this.gl = gl;
    this.makeProgram = makeProgram;
    this.mobile = mobile;
    this.mask = mask;
    this.atlas = atlas;
    this.strokeMask = strokeMask;
    this.words = [];
    this.visitors = [];
    this.elapsed = 0;
    this.active = false;
  }

  // Lifecycle data usually arrives a moment after the opening starts; words bloom from 9 s.
  setWords(words) {
    this.words = Array.isArray(words) ? words : [];
    if (this.resources) this.upload();
  }

  // Words buried by earlier visitors (this browser only) return in the next opening.
  setVisitors(visitors) {
    this.visitors = Array.isArray(visitors) ? visitors.slice() : [];
    if (this.resources) this.upload();
  }

  upload() {
    const { gl } = this;
    const { buffer, texture } = this.resources;
    const story = openingStory(this.words, this.mask, { mobile: this.mobile, visitors: this.visitors, strokeMask: this.strokeMask });
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, story.data, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.atlas(story.glyphs));
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
    this.resources.count = story.count;
    this.story = story;
  }

  start() {
    if (!this.resources) {
      const gl = this.gl;
      const program = this.makeProgram(openingVertex, openingFragment);
      const buffer = gl.createBuffer();
      const vao = gl.createVertexArray();
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      for (const [name, offset] of [['aHome', 0], ['aTime', 16], ['aLand', 32], ['aGlyph', 48], ['aFlow', 64], ['aDrain', 80]]) {
        const location = gl.getAttribLocation(program, name);
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, 4, gl.FLOAT, false, STRIDE * 4, offset);
      }
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      const uniform = Object.fromEntries(['uView','uProjection','uHeight','uGrid','uOpening','uDpr','uPixelHeight','uAtlas','uSpotlight']
        .map(name => [name, gl.getUniformLocation(program, name)]));
      this.resources = { program, buffer, vao, texture, uniform, count: 0 };
      this.upload();
    }
    this.elapsed = 0;
    this.active = true;
  }

  advance(seconds) {
    this.elapsed = Math.min(OPENING_LENGTH, this.elapsed + Math.max(0, seconds));
    return this.elapsed >= OPENING_LENGTH;
  }

  stop() {
    this.active = false;
    if (!this.resources) return;
    const { gl } = this;
    const { program, buffer, vao, texture } = this.resources;
    gl.deleteVertexArray(vao);
    gl.deleteBuffer(buffer);
    gl.deleteTexture(texture);
    gl.deleteProgram(program);
    this.resources = null;
  }

  draw(view, projection, grid, dpr, pixelHeight) {
    const { gl } = this;
    const { program, vao, texture, uniform: u, count } = this.resources;
    gl.useProgram(program);
    gl.uniformMatrix4fv(u.uView, false, view);
    gl.uniformMatrix4fv(u.uProjection, false, projection);
    gl.uniform1i(u.uHeight, 0);
    gl.uniform1i(u.uAtlas, 1);
    gl.uniform1f(u.uGrid, grid);
    gl.uniform1f(u.uOpening, this.elapsed);
    gl.uniform1f(u.uDpr, dpr);
    gl.uniform1f(u.uPixelHeight, pixelHeight);
    gl.uniform1f(u.uSpotlight, this.story?.visitors ? 1 : 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(vao);
    gl.enable(gl.BLEND);
    // Additive: where many living words overlap the screen floods with light (정점).
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    gl.drawArrays(gl.POINTS, 0, this.elapsed < 4.2 ? 1 : count);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.useProgram(null);
  }
}
