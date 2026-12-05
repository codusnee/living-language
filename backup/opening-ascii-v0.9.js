import {openingGroundGLSL} from './shaders.js';

// 〈말의 일생〉 — a 30-second ASCII opening inside an hourglass.
// 목 0–5: one grain breathes in the dark; we are so close we cannot yet see it is the neck.
// 유리 5–9: the camera draws back and glass larger than the frame curves away in ASCII (\ / ) ().
// 위 칸 9–22: neologisms surface in the upper bulb in their real birth years and shine at their peak.
//   In their death years they lose strokes (syllable → initial → # = + : ·), slide down the glass
//   to the neck and fall through it as one thread of light. The lower bulb fills: a dune.
// 새벽 24–30: the glass scatters into grains, the sky pales, and the dune becomes the ground we walk on.
export const OPENING_LENGTH = 30;
export const STORY = { start: 1990, end: 2026, from: 9, to: 20.5 };
export const BURIAL = { '멘붕': [-1.85, .25], '짱': [1.65, 1.5] };
export const RAMP = ['.', '·', ':', '+', '=', '#'];
const INITIALS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const ATLAS_SIDE = 16, ATLAS_CELL = 64;
const KIND = { word: 0, glass: 1, seed: 2, buried: 3, predicted: 4, visitor: 5 };
export const VISITOR_LIMIT = 6;
const STRIDE = 24;

// The hourglass stands over the field: the lower bulb's floor is the sand the visitor will touch.
export const HOURGLASS = { neck: 5.2, upper: 5.8, lower: 5.0, bulb: 4.4, base: 6.6, waist: .07, cell: .12, dawn: 24 };
export const hourglassWall = (s, lower = false) => {
  const { bulb, base, waist } = HOURGLASS;
  const k = Math.min(1, Math.max(0, s));
  return waist + ((lower ? base : bulb) - waist) * Math.pow(Math.sin(k * Math.PI / 2), .72);
};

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

// Camera: on the grain at the neck → back to see the upper bulb → down the falling thread to the
// dune → onto the live view of the ground. Ends exactly on the live camera.
export function openingShot(time, aspect, eye, target, fov) {
  const fit = Math.max(1, 1.05 / aspect);
  const N = HOURGLASS.neck;
  const keys = [
    { t: 0, eye: [0, N + .05, 2.7], target: [0, N, 0] },
    { t: 4.6, eye: [0, N + .1, 2.5], target: [0, N + .05, 0] },
    { t: 9.6, eye: [0, N + 2.5, 8.6 * fit], target: [0, N + 2.35, 0] },
    { t: 17.5, eye: [.45, N + 2.2, 8.2 * fit], target: [0, N + 2.0, 0] },
    { t: 23.2, eye: [0, N - .4, 10.4 * fit], target: [0, 2.0, 0] },
  ];
  let shot = keys[0];
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1], b = keys[i];
    if (time >= a.t) shot = { eye: blend(a.eye, b.eye, smooth(a.t, b.t, time)), target: blend(a.target, b.target, smooth(a.t, b.t, time)) };
  }
  const land = smooth(23.2, 29.9, time);
  return { eye: blend(shot.eye, eye, land), target: blend(shot.target, target, land), fov: .8 + (fov - .8) * land };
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

// The glass, in ASCII: one line of \ / | ) ( for each wall and a fainter inner line for its thickness.
export function hourglassCells() {
  const { neck, upper, lower, cell } = HOURGLASS;
  const cells = new Map();
  const put = (x, y, ch, order, cov, inner) => {
    const key = Math.round(x / cell) + ',' + Math.round((y - neck) / cell) + (inner ? 'i' : '');
    if (!cells.has(key)) cells.set(key, { x: Math.round(x / cell) * cell, y: neck + Math.round((y - neck) / cell) * cell, ch, order, cov, inner });
  };
  for (const [bulb, height] of [[1, upper], [-1, lower]]) for (const side of [-1, 1]) {
    const lowerBulb = bulb < 0;
    for (let s = .002; s <= 1; s += .002) {
      const w = hourglassWall(s, lowerBulb), x = side * w, y = neck + bulb * s * height;
      if (y < .25) continue;
      const dx = side * (hourglassWall(s + .002, lowerBulb) - hourglassWall(s - .002, lowerBulb)), dy = bulb * height * .004;
      const steep = Math.atan2(Math.abs(dx), Math.abs(dy));
      const ch = s < .035 ? (side < 0 ? ')' : '(') : steep < .36 ? '|' : steep > 1.22 ? '_' : (dx > 0) === (dy > 0) ? '/' : '\\';
      put(x, y, ch, s, 1, false);
      if (s > .08 && s < .97) put(side * Math.max(HOURGLASS.waist, w - .2), y, '·', s + .04, .5, true);
    }
  }
  return [...cells.values()];
}

// Per-cell particles, 24 floats:
// [home x,y,z,coverage | birth,peak,erode,kind | land x,z,seed,detail | glyph,fallback,cell,0
//  | slide,thread,0,0 | 0,0,z,0]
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
  const { neck, upper } = HOURGLASS;
  const rows = [];
  const landAnywhere = () => {
    const angle = random() * Math.PI * 2, radial = Math.sqrt(random());
    return [radial * 5.7 * Math.cos(angle), radial * 4.45 * Math.sin(angle)];
  };
  const tail = [0, 0, 0, 0, 0, 0, 0, 0];
  // The grain that breathes at the neck (index 0, drawn alone for the first seconds).
  rows.push([0, neck, 0, 1, 0, 0, 99, KIND.seed, 0, 0, .5, .5, 1, 1, .06, 0, ...tail]);

  // The glass is drawn outward from that grain; at dawn it scatters, from the neck outward.
  for (const c of hourglassCells()) {
    const g = glyph(c.ch);
    rows.push([c.x, c.y, (random() - .5) * .05, c.cov,
      4.8 + Math.min(1, c.order) * 3.8 + random() * .25, 8.6, HOURGLASS.dawn - 1.1 + Math.min(1, c.order) * 1.7 + random() * .5, KIND.glass,
      0, 0, random(), random(), g, g, HOURGLASS.cell * (c.inner ? .8 : 1), 0, ...tail]);
  }

  // 위 칸: every word surfaces in its birth year somewhere inside the upper bulb.
  const entries = [];
  const list = (words ?? []).filter(w => w?.term && Number.isFinite(w.born)).slice().sort((a, b) => a.born - b.born);
  for (const word of list) {
    const birth = Math.max(STORY.from, yearTime(word.born)) + random() * .35;
    const peak = Math.max(birth + .8, yearTime(word.peakYear ?? word.born + 1));
    let erode;
    if (word.term === '짱') erode = 21.6;
    else if (word.phase === 'settled') erode = 20.6 + random() * .8;
    else if (word.deathPredicted && word.deathYear > STORY.end) erode = 20.5 + Math.min(1, (word.deathYear - 2027) / 19) * .7 + random() * .2;
    else if (Number.isFinite(word.deathYear)) erode = Math.max(peak + .9, yearTime(word.deathYear));
    else erode = 20.6 + random() * .8;
    const spot = BURIAL[word.term];
    entries.push({ term: word.term, birth, peak, erode, spot,
      kind: spot ? KIND.buried : word.deathPredicted && word.deathYear > STORY.end ? KIND.predicted : KIND.word });
  }
  // 순환: what earlier visitors buried returns as the newest words, in their own hand.
  const recent = (visitors ?? []).filter(v => v && Number.isFinite(v.x) && Number.isFinite(v.z) && (v.term || v.handwriting?.length)).slice(-VISITOR_LIMIT);
  recent.forEach((visitor, i) => {
    const birth = yearTime(2024) - .3 + i * (.8 / Math.max(1, recent.length)) + random() * .1;
    const written = visitor.handwriting?.length && strokeMask;
    entries.push({ term: !written || visitor.term !== '손글씨' ? visitor.term || '#' : '#', strokes: written ? visitor.handwriting : null,
      birth, peak: birth + .9, erode: 21.7 + i * .05 + random() * .1, spot: [visitor.x, visitor.z], kind: KIND.visitor });
  });

  const placed = [];
  for (const entry of entries) {
    const { birth, peak, erode, spot, kind } = entry;
    const visitor = kind === KIND.visitor;
    const chars = [...entry.term];
    const rowsTall = (mobile ? 9 : 10) + Math.floor(random() * 4);
    const shape = entry.strokes ? strokeMask(entry.strokes, rowsTall + 3) : mask(entry.term, rowsTall);
    let cell = visitor ? .1 : .088;
    cell = Math.min(cell, 3.3 / shape.cols);
    const w = shape.cols * cell, h = shape.rows * cell;
    let best = null;
    for (let attempt = 0; attempt < 70; attempt++) {
      const y = neck + 1.1 + h / 2 + random() * Math.max(0, upper - 1.55 - h);
      const sLow = (y - h / 2 - neck) / upper, sHigh = (y + h / 2 - neck) / upper;
      const room = Math.min(hourglassWall(sLow), hourglassWall(sHigh)) - .3 - w / 2;
      if (room <= 0) continue;
      const x = (random() * 2 - 1) * room;
      let score = 0;
      for (const p of placed) {
        const ox = Math.max(0, Math.min(x + w / 2, p.x + p.w / 2) - Math.max(x - w / 2, p.x - p.w / 2));
        const oy = Math.max(0, Math.min(y + h / 2, p.y + p.h / 2) - Math.max(y - h / 2, p.y - p.h / 2));
        if (p.birth < erode && birth < p.erode) score += ox * oy;
      }
      if (visitor) score += Math.abs(y - (neck + 2.6)) * .3;
      if (!best || score < best.score) best = { x, y, score };
    }
    if (!best) best = { x: 0, y: neck + 2.5, score: 0 };
    placed.push({ x: best.x, y: best.y, w, h, birth, erode });
    const z = visitor ? .35 + random() * .15 : (random() - .5) * .8;
    for (let r = 0; r < shape.rows; r++) for (let q = 0; q < shape.cols; q++) {
      const cov = shape.cov[r * shape.cols + q];
      if (cov < .1) continue;
      let c = Math.min(chars.length - 1, Math.floor((q + .5) / shape.cols * chars.length));
      while (chars[c] === ' ' && c > 0) c--;
      const ch = chars[c] === ' ' ? chars[c + 1] ?? '#' : chars[c];
      let land;
      if (spot) {
        const a = random() * Math.PI * 2, d = Math.sqrt(random()) * (visitor ? .3 : .42);
        land = [spot[0] + Math.cos(a) * d * 1.25, spot[1] + Math.sin(a) * d * .7];
      } else land = landAnywhere();
      const hx = best.x + (q - shape.cols / 2 + .5) * cell, hy = best.y + (shape.rows / 2 - r - .5) * cell;
      // Time to slide down the glass to the neck: longer from higher and farther out.
      const slide = .7 + Math.hypot(hx, (hy - neck) * .6) * .22 + random() * .25;
      rows.push([hx, hy, z + (random() - .5) * .05, cov,
        birth + random() * .25, peak, erode + (1 - cov) * -.35 + random() * .5, kind, land[0], land[1], random(), random(),
        glyph(ch), glyph(initialOf(ch)), cell, 0, slide, (random() - .5) * .05, 0, 0, 0, 0, z * .2, 0]);
    }
  }
  const data = new Float32Array(rows.length * STRIDE);
  rows.forEach((row, i) => data.set(row, i * STRIDE));
  // One moment per word when it starts to crumble (used by the sound).
  const deaths = entries.map(e => e.erode).sort((a, b) => a - b);
  return { data, glyphs, count: rows.length, visitors: recent.length, deaths };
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
uniform float uGrid,uOpening,uDpr,uPixelHeight,uSpotlight,uDayLook;
out float vAlpha;
out vec3 vColor;
flat out float vGlyph;
${openingGroundGLSL}
const float NECK=${HOURGLASS.neck.toFixed(3)};
const float GRAVITY=6.2;
float finalHeight(vec2 p){
  return texture(uHeight,clamp((p/14.+.5)*(1.-1./uGrid)+.5/uGrid,vec2(.5/uGrid),vec2(1.-.5/uGrid))).r;
}
vec3 bezier(vec3 a,vec3 b,vec3 c,float k){return mix(mix(a,b,k),mix(b,c,k),k);}
void main(){
  float t=uOpening;
  vec3 home=aHome.xyz;
  float cov=aHome.w,birth=aTime.x,peak=aTime.y,erode=aTime.z,kind=aTime.w;
  float seed=aLand.z,detail=aLand.w,cell=aGlyph.z;
  bool isSeed=abs(kind-2.)<.5,isGlass=abs(kind-1.)<.5,isPredicted=abs(kind-4.)<.5,isVisitor=abs(kind-5.)<.5;
  bool isBuried=abs(kind-3.)<.5||isVisitor;
  float dawn=smoothstep(24.,29.,t);
  float dayInk=smoothstep(24.5,28.,t)*uDayLook;
  vec3 gold=vec3(.95,.8,.55),teal=vec3(.62,.86,.84),glassTint=vec3(.84,.86,.86);
  vec3 pos=home;
  float alpha=0.,glyph=1.;
  bool grain=false;
  if(isSeed){
    float breath=.5+.5*sin(t*2.1-1.57);
    alpha=smoothstep(.25,1.3,t)*(1.-smoothstep(5.2,6.4,t))*(.45+.55*breath);
    pos.y+=.012*sin(t*.9);
    vColor=mix(gold,vec3(1.,.95,.84),breath*.6);
    vGlyph=1.;
    vec4 v=uView*vec4(pos,1.);
    gl_Position=uProjection*v;
    gl_PointSize=clamp(cell*1.8*uProjection[1][1]*.5*uPixelHeight/max(.1,-v.z),1.,110.);
    vAlpha=alpha;
    return;
  }
  // Glass grows out of the grain at the neck; words surface out of the dark where they live.
  vec3 origin=isGlass?vec3(0.,NECK,0.):home+vec3((seed-.5)*.3,(detail-.5)*.3,-1.6);
  float travel=smoothstep(birth-1.,birth+.05,t);
  pos=mix(origin,home,travel);
  if(!isGlass)pos.y+=sin(travel*3.14159)*(seed-.5)*.3;
  float rise=smoothstep(birth-.15,birth+.75,t);
  float glow=exp(-pow((t-peak)/1.25,2.));
  float vitality=rise*(.77+.23*glow);
  if(isPredicted)vitality*=1.-.42*step(${STORY.to.toFixed(1)},t)*(.5+.5*sin(t*15.+detail*40.));
  float wear=clamp((t-erode)/1.25,0.,1.);
  float level=cov*vitality*(1.-wear);
  glyph=level>.8?aGlyph.x:level>.66?aGlyph.y:level>.54?5.:level>.43?4.:level>.33?3.:level>.22?2.:level>.1?1.:0.;
  // Glass is only ever its own line: a dot while it grows, then \\ / | ) (.
  if(isGlass)glyph=level>.3?aGlyph.x:1.;
  alpha=smoothstep(birth-1.,birth-.6,t)*min(1.,.42+.9*smoothstep(0.,.85,level));
  vColor=mix(gold,vec3(1.,.95,.83),glow*rise*.8+.15*level);
  if(isVisitor)vColor=mix(teal,vec3(.9,1.,.98),glow*rise*.7+.1*level);
  else if(!isGlass)alpha*=1.-.55*uSpotlight*smoothstep(19.,19.9,t);
  if(isGlass){
    // Glass: faint, cool, with a slow shimmer running along it.
    float shimmer=.5+.5*sin(home.y*1.7-t*1.3+home.x*.4);
    alpha*=(.34+.22*shimmer)*(cov>.9?1.:.55);
    vColor=mix(glassTint,vec3(1.,.96,.88),shimmer*.4);
  }
  float slip=erode+1.25;
  if(t>slip){
    grain=true;
    float age=t-slip;
    if(isGlass){
      // 새벽: the glass lets go and drifts away as dust.
      pos=home+vec3(sign(home.x)*.55*age+(seed-.5)*.7*age,.25*age-.55*age*age,(detail-.5)*.9*age);
      alpha=(1.-smoothstep(0.,1.8,age))*.5;
      vColor=mix(glassTint,vec3(1.,.93,.8),.5);
    }else{
      float slide=aFlow.x,atNeck=slip+slide;
      vec3 neckPoint=vec3(aFlow.y,NECK,0.);
      vec3 light=vec3(1.,.9,.7);
      if(t<atNeck){
        // Down the inside of the glass to the neck, gathering speed.
        float k=(t-slip)/slide;
        pos=bezier(home,vec3(home.x*.6,NECK+(home.y-NECK)*.32,home.z*.5),neckPoint,k*k);
        vColor=mix(isVisitor?teal:gold,light,k);
        alpha=.6+.3*k;
      }else{
        float f=t-atNeck;
        vec2 impact=vec2(aFlow.y*5.+(seed-.5)*.14,(detail-.5)*.14);
        float impactY=openingGround(impact,finalHeight(impact),t)+.03;
        float drop=sqrt(max(.04,2.*(NECK-impactY)/GRAVITY));
        if(f<drop){
          // The thread of light through the neck.
          pos=vec3(aFlow.y*(1.+f*3.),NECK-.5*GRAVITY*f*f,aDrain.z*f);
          vColor=isVisitor?mix(teal,vec3(.9,1.,.98),.5):light;
          alpha=.85;
        }else{
          float landed=f-drop,landAt=atNeck+drop;
          vec2 heap=vec2(cos(detail*6.2832),sin(detail*6.2832)*.75)*(.2+1.15*seed);
          vec2 xz=mix(impact,heap,smoothstep(0.,.8,landed));
          float start=max(24.3,landAt+.5);
          float spill=smoothstep(start,start+(isBuried?2.6:2.8+detail*1.5),t);
          xz=mix(xz,aLand.xy,spill);
          float ground=openingGround(xz,finalHeight(xz),t);
          pos=vec3(xz.x,ground+.021+.08*sin(min(landed,.5)*6.3)*exp(-landed*5.)+sin(spill*3.14159)*(.03+seed*.12),xz.y);
          float lit=.55+seed*.36+detail*.08;
          vec3 sand=mix(vec3(.56,.41,.25),vec3(.95,.8,.55),lit);
          vColor=mix(sand,vec3(.46,.36,.24),dayInk);
          alpha=(.5+seed*.35)*(1.-smoothstep(27.+detail*.8,29.6,t));
          if(isBuried){
            float twinkle=.75+.25*sin(t*3.1+detail*31.);
            alpha=.95*twinkle*(1.-smoothstep(29.3,30.,t));
            vColor=isVisitor?mix(mix(teal,vec3(.9,1.,.98),seed),vec3(.1,.4,.4),dayInk):mix(mix(vec3(1.,.86,.6),vec3(1.,.97,.86),seed),vec3(.42,.26,.1),dayInk);
          }
        }
      }
    }
  }
  vec4 v=uView*vec4(pos,1.);
  gl_Position=uProjection*v;
  if(grain){
    vGlyph=-1.;
    bool shining=isBuried&&t>24.;
    gl_PointSize=clamp(uDpr*(1.+seed*.9)*(shining?17.:11.)/max(1.,-v.z),.75,shining?8.:5.4);
  }else{
    vGlyph=glyph;
    gl_PointSize=clamp(cell*uProjection[1][1]*.5*uPixelHeight/max(.1,-v.z),1.,110.);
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
    this.dayLook = 0;
    this.elapsed = 0;
    this.active = false;
  }

  // Lifecycle data usually arrives a moment after the opening starts; words bloom from 9 s.
  setWords(words) {
    this.words = Array.isArray(words) ? words : [];
    if (this.resources) this.upload();
  }

  // 1 when the work is shown in daylight: grains that rest at dawn turn to ink so they stay legible.
  setDayLook(on) { this.dayLook = on ? 1 : 0; }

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
      const uniform = Object.fromEntries(['uView','uProjection','uHeight','uGrid','uOpening','uDpr','uPixelHeight','uAtlas','uSpotlight','uDayLook']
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
    gl.uniform1f(u.uDayLook, this.dayLook);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(vao);
    gl.enable(gl.BLEND);
    // Additive in the night, so crowded words flood with light; plain alpha once dawn breaks.
    if (this.elapsed < 23.5) gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawArrays(gl.POINTS, 0, this.elapsed < 3.6 ? 1 : count);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.useProgram(null);
  }
}
