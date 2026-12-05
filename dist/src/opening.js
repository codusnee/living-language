import {openingGroundGLSL} from './shaders.js';

// 〈말의 일생〉 — a 31-second opening inside an hourglass made of light (v1.0).
// 0–8   목: from just under the neck we look up through it; threads of light unwind from the neck.
// 8–21  1990→2026: words surface in the upper bulb in their birth years and glow at their peak.
//       In their death years they crumble into grains that are drawn along the threads into the
//       neck and fall as one thread of light to the sand.
// 18–29 Where a word lands, light spreads under the sand as drifting grains — the roots of the
//       language — and spores of light rise from them.
// 24–31 새벽: the glass scatters, the sky pales into the chosen look and the camera settles on the
//       live view. 멘붕 and 짱 and the words earlier visitors buried come to rest where they are dug up.
// The hourglass stands on the field: its lower bulb's floor is the sand the visitor will touch.
export const OPENING_LENGTH = 31;
export const STORY = { start: 1990, end: 2026, from: 8, to: 21 };
export const BURIAL = { '멘붕': [-1.85, .25], '짱': [1.65, 1.5] };
export const VISITOR_LIMIT = 6;
// Half height, neck radius, bulb radii, and how far the neck stands above the field (world y).
export const HOURGLASS = { half: 5, waist: .06, upper: 3.0, lower: 3.4, lift: 5 };
export const DAWN = [24, 29.6];
const SETTLE_FALL = 21.6;
const FALL = { dissolve: .5, delay: .5, travel: 3.6 };
export const landingDelay = FALL.dissolve + FALL.delay / 2 + FALL.travel;
export const ROOT_SPEED = 1.35;

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const yearTime = year => STORY.from + (year - STORY.start) / (STORY.end - STORY.start) * (STORY.to - STORY.from);
export function storyYear(time) {
  const k = clamp((time - STORY.from) / (STORY.to - STORY.from), 0, 1);
  return Math.round(STORY.start + k * (STORY.end - STORY.start));
}
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Radius of the glass at height y (opening coordinates: neck at 0, ±half at the ends).
export function hourglassRadius(y) {
  const { half, waist, upper, lower } = HOURGLASS;
  const t = Math.min(Math.abs(y) / half, 1), R = y > 0 ? upper : lower;
  return waist + (R - waist) * Math.sin(Math.pow(t, .8) * 1.948) / .9298;
}

// ── camera ─────────────────────────────────────────────────────────────────
// World coordinates (the neck at y = lift). Starts under the neck looking up through it, draws back
// to see the whole hourglass, goes down to the sand, then lands exactly on the live camera.
const L = HOURGLASS.lift;
const KEYS = [
  { t: 0, eye: [.12, L - 1.55, .42], target: [0, L + .25, 0], fov: 58, focus: 1.8, aperture: .05 },
  { t: 4.5, eye: [.45, L - 1.05, 1.05], target: [0, L + 1.2, 0], fov: 62, focus: 1.7, aperture: .045 },
  { t: 8.5, eye: [2.6, L + 1.4, 5.6], target: [0, L + 1.8, 0], fov: 52, focus: 6, aperture: .032, fit: true },
  { t: 12.5, eye: [6.4, L + 1.2, 13.4], target: [0, L + .5, 0], fov: 42, focus: 14.6, aperture: .022, fit: true },
  { t: 17, eye: [1.2, L + 1.7, 15], target: [0, L + .6, 0], fov: 41, focus: 14.8, aperture: .022, fit: true },
  { t: 21, eye: [-5.2, L + .2, 12.8], target: [0, L - 1, 0], fov: 42, focus: 13.6, aperture: .022, fit: true },
  { t: 24.5, eye: [-3.4, L - 2.3, 8.2], target: [0, L - 4.2, 0], fov: 46, focus: 8.8, aperture: .03, fit: true },
  { t: 27.5, eye: [-1, L - .9, 7.6], target: [0, L - 4.4, -.2], fov: 48, focus: 8, aperture: .02 },
];
const LAND = 30.9;
function catmull(p0, p1, p2, p3, t) { const t2 = t * t, t3 = t2 * t; return .5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3); }
export function openingShot(time, aspect, eye, target, fov) {
  // A narrow screen steps back so the whole hourglass still fits across it.
  const fit = Math.max(1, 1.25 / aspect) ** .8;
  const live = { t: LAND, eye, target, fov: fov * 180 / Math.PI, focus: Math.hypot(...eye.map((v, i) => v - target[i])), aperture: 0 };
  const keys = [...KEYS.map(k => k.fit && fit > 1 ? { ...k, eye: k.eye.map((v, i) => i === 1 ? v : k.target[i] + (v - k.target[i]) * fit) } : k), live];
  const t = clamp(time, 0, LAND);
  let i = 0; while (i < keys.length - 2 && keys[i + 1].t <= t) i++;
  const a = keys[Math.max(0, i - 1)], b = keys[i], c = keys[i + 1], d = keys[Math.min(keys.length - 1, i + 2)];
  const k = smooth(b.t, c.t, t);
  const mix = f => Array.isArray(b[f]) ? b[f].map((_, j) => catmull(a[f][j], b[f][j], c[f][j], d[f][j], k)) : catmull(a[f], b[f], c[f], d[f], k);
  if (time >= LAND) return { eye: [...eye], target: [...target], fov, focus: live.focus, aperture: 0 };
  return { eye: mix('eye'), target: mix('target'), fov: Math.max(20, mix('fov')) * Math.PI / 180, focus: Math.max(.5, mix('focus')), aperture: Math.max(0, mix('aperture')) };
}

// ── story: who appears, when, where, and where they fall ───────────────────
export const KIND = { faded: 0, waning: 1, settled: 2, visitor: 3 };
export function openingStory(words, { visitors = [], seed = 20261205 } = {}) {
  const random = rng(seed);
  const list = (words ?? []).filter(w => w?.term && Number.isFinite(w.born)).slice().sort((a, b) => a.born - b.born);
  const entries = [];
  list.forEach((word, k) => {
    const tb = Math.max(STORY.from, yearTime(word.born)) + random() * .3;
    const tp = Math.max(tb + .6, yearTime(word.peakYear ?? word.born + 1));
    const settled = word.phase === 'settled';
    const dies = word.phase === 'faded' && Number.isFinite(word.deathYear) && word.deathYear <= STORY.end;
    let td = 99;
    if (dies) td = Math.max(tp + .9, yearTime(word.deathYear));
    else if (BURIAL[word.term]) td = SETTLE_FALL;
    const kind = dies ? KIND.faded : settled ? KIND.settled : KIND.waning;
    const lane = k * 2.39996 + random() * .3, y = .8 + ((k * .618034 + random() * .35) % 1) * 3.6;
    let land = null;
    if (td < 99) {
      const spot = BURIAL[word.term];
      if (spot) land = [...spot];
      else { const a = random() * Math.PI * 2, r = .15 + Math.sqrt(random()) * .75; land = [Math.cos(a) * r, Math.sin(a) * r]; }
    }
    entries.push({ term: word.term, kind, lane, y, tb, tp, td, land, tl: td < 99 ? td + landingDelay : 99 });
  });
  // 순환: what earlier visitors buried returns as the newest words, in their own hand, and goes home.
  const recent = (visitors ?? []).filter(v => v && Number.isFinite(v.x) && Number.isFinite(v.z) && (v.term || v.handwriting?.length)).slice(-VISITOR_LIMIT);
  recent.forEach((v, i) => {
    const tb = yearTime(2024) - .3 + i * (.8 / Math.max(1, recent.length)) + random() * .1;
    const td = SETTLE_FALL + .15 + i * .18;
    entries.push({ term: v.term || '손글씨', strokes: v.handwriting?.length ? v.handwriting : null, kind: KIND.visitor,
      lane: i * 2.39996 + 1.1, y: 2.2 + random() * 1.3, tb, tp: tb + .9, td, land: [v.x, v.z], tl: td + landingDelay });
  });
  const deaths = entries.filter(e => e.td < 99).map(e => e.td).sort((a, b) => a - b);
  return { entries, deaths, visitors: recent.length, roots: growRoots(entries) };
}

// Roots: from each landing spot, branches of light grow outward through the sand.
// Each point carries [x, z, arrival time, distance along the root, weight, random].
export function growRoots(entries, { step = .055 } = {}) {
  const points = [];
  const grow = (x, z, dir, length, t0, d0, depth, weight, r) => {
    let px = x, pz = z, d = dir, dist = d0;
    for (let s = 0; s < length / step; s++) {
      const radial = Math.atan2(pz, px); let diff = radial - d; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      d += diff * .035 + (r() - .5) * .42;
      const nx = px + Math.cos(d) * step, nz = pz + Math.sin(d) * step;
      points.push([px, pz, t0 + dist / ROOT_SPEED, dist, weight, r()]);
      px = nx; pz = nz; dist += step;
      if (depth < 3 && r() < .05) grow(px, pz, d + (r() < .5 ? -1 : 1) * (.5 + r() * .6), length * (.35 + r() * .3) * (1 - s * step / length), t0, dist, depth + 1, weight * .62, r);
      if (Math.abs(px) > 6.8 || Math.abs(pz) > 6.8) break;
    }
  };
  for (const e of entries) {
    if (!e.land) continue;
    const r = rng(Math.floor(e.td * 1000) + e.term.length * 97 + Math.floor((e.land[0] + 9) * 131));
    const n = e.kind === KIND.visitor ? 2 : 3 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) grow(e.land[0], e.land[1], r() * Math.PI * 2, (e.kind === KIND.visitor ? 1.4 : 2.4) + r() * 3.4, e.tl, 0, 0, 1, r);
  }
  return points;
}

// ── canvas helpers (browser only) ──────────────────────────────────────────
const FONT_STACK = '"Apple SD Gothic Neo","Pretendard","Noto Sans KR","Noto Sans CJK KR","Malgun Gothic",sans-serif';
// Coverage grid of `text`, `rows` cells tall. Used by the poster and the idle ghosts.
export function canvasMask(text, rows) {
  const sub = 4, h = rows * sub;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const font = `800 ${Math.round(h * .9)}px "Apple SD Gothic Neo","Noto Sans CJK KR","Noto Sans KR",Pretendard,"Malgun Gothic",sans-serif`;
  ctx.font = font;
  const cols = Math.ceil((ctx.measureText(text).width + sub * 2) / sub);
  canvas.width = cols * sub;
  canvas.height = h;
  ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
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
// Coverage grid of a visitor's handwriting (sand strokes in world x/z), `rows` cells tall.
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
// One cell per word (or visitor's handwriting), white on transparent, plus glyph-shaped grain samples.
const CELL_W = 512, CELL_H = 128, COLS = 4;
export function wordAtlas(entries, { grains = 520 } = {}) {
  const rows = Math.max(1, Math.ceil(entries.length / COLS));
  const canvas = document.createElement('canvas');
  canvas.width = CELL_W * COLS; canvas.height = CELL_H * rows;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  ctx.font = `500 76px ${FONT_STACK}`;
  const random = rng(777);
  const cells = entries.map((e, i) => {
    const cx = (i % COLS) * CELL_W + CELL_W / 2, cy = Math.floor(i / COLS) * CELL_H + CELL_H / 2;
    let tw;
    if (e.strokes && e.term === '손글씨') {
      const pts = e.strokes.flat(), xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
      const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
      const s = 96 / Math.max(.2, maxZ - minZ, (maxX - minX) / 3.6);
      tw = Math.min(CELL_W - 16, (maxX - minX) * s + 40);
      ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const stroke of e.strokes) {
        ctx.beginPath();
        stroke.forEach(([x, z], j) => ctx[j ? 'lineTo' : 'moveTo'](cx + (x - (minX + maxX) / 2) * s, cy + (z - (minZ + maxZ) / 2) * s));
        if (stroke.length === 1) ctx.lineTo(cx + (stroke[0][0] - (minX + maxX) / 2) * s + .5, cy + (stroke[0][1] - (minZ + maxZ) / 2) * s);
        ctx.stroke();
      }
    } else {
      ctx.fillText(e.term, cx, cy + 4);
      tw = Math.min(CELL_W - 16, ctx.measureText(e.term).width + 28);
    }
    return { cx, cy, tw, rect: [(cx - tw / 2) / canvas.width, (cy - CELL_H / 2) / canvas.height, (cx + tw / 2) / canvas.width, (cy + CELL_H / 2) / canvas.height], aspect: tw / CELL_H };
  });
  // Grains for the words that fall: sampled from their own letterforms.
  const samples = entries.map((e, i) => {
    if (!e.land) return [];
    const c = cells[i], w = Math.round(c.tw);
    const img = ctx.getImageData(Math.round(c.cx - c.tw / 2), c.cy - CELL_H / 2, w, CELL_H).data;
    const inside = [];
    for (let y = 0; y < CELL_H; y += 2) for (let x = 0; x < w; x += 2) if (img[(y * w + x) * 4 + 3] > 140) inside.push([(x - w / 2) / CELL_H, -(y - CELL_H / 2) / CELL_H]);
    const out = [];
    for (let n = 0; n < grains && inside.length; n++) out.push(inside[Math.floor(random() * inside.length)]);
    return out;
  });
  return { canvas, cells, samples };
}

// ── shaders ────────────────────────────────────────────────────────────────
const COMMON = `#version 300 es
precision highp float;
uniform mat4 uProj,uView;
uniform vec3 uCamR,uCamU;
uniform sampler2D uHeight;
uniform float uGrid,uTime,uClock,uFlowA,uFocus,uAperture,uPx,uMaxPt,uViewH,uDawn,uReach,uScatter,uLift;
const float H=${HOURGLASS.half.toFixed(1)},WA=${HOURGLASS.waist},RU=${HOURGLASS.upper.toFixed(1)},RL=${HOURGLASS.lower.toFixed(1)};
vec2 sandAt(vec2 p){return texture(uHeight,clamp((p/14.+.5)*(1.-1./uGrid)+.5/uGrid,vec2(.5/uGrid),vec2(1.-.5/uGrid))).rg;}
float heightAt(vec2 p){return sandAt(p).r;}
${openingGroundGLSL}
float radiusAt(float y){float t=min(abs(y)/H,1.0);float R=y>0.0?RU:RL;return WA+(R-WA)*sin(pow(t,0.8)*1.948)/0.9298;}
vec3 strandPoint(float s,float lane,float phase){
  float y=H-2.0*H*s;
  float r=radiusAt(y)*(1.0+0.012*sin(s*25.0+phase+uClock*0.3));
  float a=lane+uFlowA+4.2*s+1.1*atan((s-0.5)*14.0);
  return vec3(cos(a)*r,y,sin(a)*r);
}
vec3 wordAnchor(float lane,float y){float r=radiusAt(y)*0.78;float a=lane+uFlowA*0.6;return vec3(cos(a)*r,y,sin(a)*r);}
// The sand under the hourglass is the live field (with the opening's dune), in opening coordinates.
float floorY(vec2 p){return openingGround(p,heightAt(p),uTime)-uLift;}
vec4 clip(vec3 p){return uProj*uView*vec4(p.x,p.y+uLift,p.z,1.0);}
float cocPx(vec3 p,out float depth){vec4 v=uView*vec4(p.x,p.y+uLift,p.z,1.0);depth=-v.z;return uAperture*abs(depth-uFocus)/max(depth,0.05)*uViewH;}
void pointDOF(vec3 p,float base,out float size,out float energy){
  float d;float c=cocPx(p,d);float b=base*uPx;size=clamp(b+c,1.0,uMaxPt);
  energy=pow(min(1.0,(b*b+1.0)/(size*size+1.0)),0.72);
  if(d<0.08)energy=0.0;
}
float shatter(float key,out vec3 push,vec3 p){
  float n=fract(sin(key*12.9898)*43758.5453);
  float alive=1.0-smoothstep(n*0.75,n*0.75+0.25,uScatter);
  push=normalize(vec3(p.x,0.35+n,p.z)+1e-4)*uScatter*uScatter*(0.6+n)*2.2;
  return alive;
}
`;
const HIDE = 'gl_Position=vec4(2.0,2.0,2.0,1.0);gl_PointSize=0.0;vCol=vec4(0.0);vSize=0.0;return;';
const POINT_FS = `#version 300 es
precision highp float;
in vec4 vCol;in float vSize;out vec4 o;
void main(){vec2 p=gl_PointCoord*2.0-1.0;float d=length(p);if(d>1.0)discard;
  float k=vSize<4.5?exp(-d*d*2.6):smoothstep(1.0,0.84,d)*(0.72+0.38*smoothstep(0.5,0.96,d));
  o=vec4(vCol.rgb*k,vCol.a*k);}`;
const LINE_FS = `#version 300 es
precision highp float;in vec4 vCol;out vec4 o;void main(){o=vCol;}`;
const FULL_VS = `#version 300 es
out vec2 vUv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUv=p;gl_Position=vec4(p*2.0-1.0,0.0,1.0);}`;
const STRAND_VS = COMMON + `
in float aS;in float aLane;in float aSeed;out vec4 vCol;uniform float uGlow;
void main(){
  vec3 p=strandPoint(aS,aLane,aSeed*6.283);
  float e=min(aS/0.07,1.0)*min((1.0-aS)/0.07,1.0);e*=e;
  float fromNeck=abs(aS-0.5)*2.0;
  float tip=1.0-smoothstep(uReach-0.1,uReach,fromNeck);
  vec3 push;float alive=shatter(floor(aS*70.0)+aLane*31.7,push,p);p+=push;
  float d;float c=cocPx(p,d);
  float neck=1.0+0.6*exp(-fromNeck*fromNeck*70.0);
  float a=e*tip*alive*neck*uGlow*(0.8+0.2*sin(uClock*0.35+aSeed*40.0))/(1.0+c*0.07);
  vec3 col=mix(vec3(0.62,0.68,0.82),vec3(0.95,0.84,0.7),exp(-fromNeck*fromNeck*30.0));
  vCol=vec4(col*a,0.0);gl_Position=clip(p);
}`;
const DOT_VS = COMMON + `
in vec4 aA;in vec4 aB;out vec4 vCol;out float vSize;uniform float uGlow;
void main(){
  float s=fract(aA.x+uClock*0.009*aB.z);
  vec3 p=strandPoint(s,aA.y,aA.z);p.xz*=1.0+aB.y;
  vec3 push;float alive=shatter(aA.z*97.0,push,p);p+=push*1.3;
  float e=smoothstep(0.0,0.05,s)*smoothstep(1.0,0.94,s);
  float fromNeck=abs(s-0.5)*2.0;float tip=1.0-smoothstep(uReach-0.12,uReach,fromNeck);
  float tw=0.12+0.88*pow(max(0.0,sin(uClock*aA.w+aA.z*7.0)),2.5);
  float size,en;pointDOF(p,aB.w,size,en);
  float a=aB.x*tw*e*tip*en*alive*uGlow;
  vCol=vec4(vec3(1.0,0.88,0.74)*a,0.0);vSize=size;gl_PointSize=size;gl_Position=clip(p);
}`;
const WORD_VS = COMMON + `
in vec4 iRect;in vec4 iPlace;in vec4 iTime;
out vec2 vUv;out vec4 vCol;out float vBias;uniform float uWordH;
void main(){
  vec2 q=vec2(float(gl_VertexID&1),float(gl_VertexID>>1));
  vec3 c=wordAnchor(iPlace.x,iPlace.y);
  float h=uWordH,w=h*iPlace.z;
  vec3 p=c+uCamR*(q.x-0.5)*w+uCamU*(q.y-0.5)*h;
  vUv=vec2(mix(iRect.x,iRect.z,q.x),mix(iRect.w,iRect.y,q.y));
  float t=uTime,kind=iPlace.w;
  float rise=smoothstep(iTime.x,iTime.x+0.9,t);
  float pk=exp(-pow((t-iTime.y)/0.55,2.0));
  float after=smoothstep(iTime.y,iTime.y+3.0,t);
  float rest=kind<0.5?0.22:(kind<1.5?0.3:(kind<2.5?0.55:0.7));
  float level=mix(0.35+0.5*smoothstep(iTime.x,iTime.y+0.01,t),rest,after);
  float die=1.0-smoothstep(iTime.z,iTime.z+0.3,t);
  vec3 push;float alive=shatter(iPlace.x*53.0+iPlace.y,push,c);p+=push;
  float d;float coc=cocPx(c,d);
  vBias=log2(1.0+coc*0.45);
  float a=rise*die*alive;
  vec3 base=kind>2.5?vec3(0.62,0.92,0.86):vec3(0.95,0.9,0.82);
  vec3 col=base*level+vec3(0.95,0.7,0.45)*pk*1.2;
  vCol=vec4(col*a/(1.0+coc*0.025),0.0);gl_Position=clip(p);
}`;
const WORD_FS = `#version 300 es
precision highp float;uniform sampler2D uAtlas;in vec2 vUv;in vec4 vCol;in float vBias;out vec4 o;
void main(){float m=texture(uAtlas,vUv,vBias).a;o=vec4(vCol.rgb*m,0.0);}`;
const BIT_VS = COMMON + `
in vec4 pA;in vec4 pB;in vec4 pC;in float pK;out vec4 vCol;out float vSize;
void main(){
  float lag=float(gl_InstanceID)*0.05;
  float a=uTime-pB.x-lag;
  if(a<0.0){${HIDE}}
  vec3 anchor=wordAnchor(pA.x,pA.y);
  vec3 off=uCamR*pA.z+uCamU*pA.w;
  float A=${FALL.dissolve.toFixed(2)}+pC.y;
  vec3 drift=vec3(sin(pB.w*31.0),cos(pB.w*17.0),sin(pB.w*7.0))*0.22;
  vec3 diss=anchor+off*(1.0+0.7*min(a,A))+drift*min(a,A);
  vec3 pos;float bright;float fall=0.0;
  if(a<A){pos=diss;bright=(0.75-0.35*a/A)*(gl_InstanceID==0?1.0:0.0);}
  else{
    float p=(a-A)/pC.x;fall=p;
    if(p<0.6){float q=p/0.6;float qe=q*q;
      float s0=(H-pA.y)/(2.0*H);
      float s=mix(s0,0.5,qe);
      vec3 sp=strandPoint(s,pA.x+2.8*qe,pB.w*6.0);
      sp.xz*=mix(0.78,1.0,qe)*(1.0+(pC.z-0.5)*0.2*(1.0-qe));
      pos=mix(diss,sp,smoothstep(0.0,0.3,q));bright=1.0+qe*0.7;
    }else if(p<1.0){float q=(p-0.6)/0.4;
      vec2 land=pB.yz;float y=mix(0.0,floorY(land),q*q);
      vec2 xz=land*smoothstep(0.5,1.0,q)+(pC.zw-0.5)*0.025*(1.0+3.0*q);
      pos=vec3(xz.x,y,xz.y);bright=1.1;
    }else{float q=(p-1.0)*pC.x;
      vec2 land=pB.yz+(pC.zw-0.5)*0.4*min(q*1.5,1.0);
      pos=vec3(land.x,floorY(land)+0.01,land.y);bright=1.0*exp(-q*1.1);
    }
  }
  vec3 warm=pK>2.5?vec3(0.6,0.9,0.84):vec3(0.95,0.66,0.4);
  vec3 col=mix(vec3(0.95,0.88,0.78),warm,smoothstep(0.0,0.5,fall));
  float trail=1.0-float(gl_InstanceID)*0.26;
  float size,en;pointDOF(pos,1.7,size,en);
  float al=bright*trail*en*0.5*(1.0-uDawn);
  vCol=vec4(col*al,0.0);vSize=size;gl_PointSize=size;gl_Position=clip(pos);
}`;
const ROOT_VS = COMMON + `
in vec4 rA;in vec2 rB;out vec4 vCol;out float vSize;uniform float uInk;
void main(){
  float age=uTime-rA.z;if(age<0.0){${HIDE}}
  float lit=smoothstep(0.0,0.25,age);
  float lift=0.05*exp(-age*1.6)*rB.y;
  vec2 xz=rA.xy;vec3 p=vec3(xz.x,floorY(xz)+0.012+lift,xz.y);
  float front=exp(-age*1.8);
  float pulse=pow(0.5+0.5*sin(rA.w*4.0-uClock*1.6+rB.y*6.283),6.0);
  float tw=0.45+0.55*pow(max(0.0,sin(uClock*(0.6+rB.y*2.4)+rB.y*40.0)),2.0);
  float size,en;pointDOF(p,1.05+rB.y*0.6,size,en);
  if(uInk>0.5){float a=lit*(0.3+0.35*rB.x)*0.4*uDawn*en;vCol=vec4(vec3(0.4,0.32,0.24)*a,a);}
  else{float g=lit*(0.16*rB.x*tw+0.9*front+0.22*pulse*rB.x)*en*(1.0-uDawn)*(1.0-uDawn);vCol=vec4(vec3(1.0,0.72,0.46)*g,0.0);}
  vSize=size;gl_PointSize=size;gl_Position=clip(p);
}`;
const SPORE_VS = COMMON + `
in vec4 sA;in vec2 sB;out vec4 vCol;out float vSize;
void main(){
  float life=sB.x;float since=uTime-sA.z-sB.y*2.5;
  if(since<0.0){${HIDE}}
  float age=mod(uClock+sA.w*life,life);float k=age/life;
  vec2 xz=sA.xy;
  vec3 p=vec3(xz.x,floorY(xz),xz.y)+vec3(sin(age*0.8+sA.w*20.0)*0.35*k,age*0.3,cos(age*0.7+sA.w*13.0)*0.35*k);
  float r=age*0.06;p.xz=mat2(cos(r),-sin(r),sin(r),cos(r))*p.xz;
  float size,en;pointDOF(p,1.25,size,en);
  float a=sin(3.14159*k)*0.55*smoothstep(0.0,1.5,since)*en*(1.0-uDawn);
  vCol=vec4(vec3(0.95,0.8,0.62)*a*0.75,0.0);vSize=size;gl_PointSize=size;gl_Position=clip(p);
}`;
const SKY_FS = `#version 300 es
precision highp float;in vec2 vUv;out vec4 o;uniform vec3 uTop,uBot,uGlowC;uniform float uGlowK;
void main(){vec3 c=mix(uBot,uTop,smoothstep(0.0,1.0,vUv.y));c+=uGlowC*uGlowK*exp(-pow((vUv.y-0.42)/0.22,2.0));o=vec4(c,1.0);}`;
const DOWN_FS = `#version 300 es
precision highp float;in vec2 vUv;out vec4 o;uniform sampler2D uSrc;uniform vec2 uHt;uniform float uFirst,uThresh;
void main(){vec4 c=texture(uSrc,vUv)*4.0;
  c+=texture(uSrc,vUv+vec2(-1,-1)*uHt)+texture(uSrc,vUv+vec2(1,-1)*uHt)+texture(uSrc,vUv+vec2(-1,1)*uHt)+texture(uSrc,vUv+vec2(1,1)*uHt);
  c/=8.0;
  if(uFirst>0.5){float l=max(c.r,max(c.g,c.b));float knee=0.25;float soft=clamp(l-uThresh+knee,0.0,2.0*knee);soft=soft*soft/(4.0*knee+1e-4);
    c.rgb*=max(soft,l-uThresh)/max(l,1e-4);}
  o=vec4(c.rgb,1.0);}`;
const UP_FS = `#version 300 es
precision highp float;in vec2 vUv;out vec4 o;uniform sampler2D uSrc;uniform vec2 uHt;
void main(){vec3 c=texture(uSrc,vUv+vec2(-2,0)*uHt).rgb+texture(uSrc,vUv+vec2(2,0)*uHt).rgb+texture(uSrc,vUv+vec2(0,-2)*uHt).rgb+texture(uSrc,vUv+vec2(0,2)*uHt).rgb;
  c+=2.0*(texture(uSrc,vUv+vec2(-1,-1)*uHt).rgb+texture(uSrc,vUv+vec2(1,-1)*uHt).rgb+texture(uSrc,vUv+vec2(-1,1)*uHt).rgb+texture(uSrc,vUv+vec2(1,1)*uHt).rgb);
  o=vec4(c/12.0,1.0);}`;
// Grade fades to nothing at the end, so the last frame is exactly the live scene.
const COMP_FS = `#version 300 es
precision highp float;in vec2 vUv;out vec4 o;uniform sampler2D uScene,uBloom;uniform float uBloomK,uGrade,uTime;uniform vec2 uRes;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 shoulder(vec3 c){vec3 k=0.78+0.22*(1.0-exp(-(c-0.78)/0.22));return mix(c,k,step(0.78,c));}
void main(){vec3 c=texture(uScene,vUv).rgb+texture(uBloom,vUv).rgb*uBloomK;
  c=mix(c,shoulder(c),uGrade);
  float l=dot(c,vec3(0.299,0.587,0.114));c=mix(c,mix(vec3(l),c,0.82)*0.96+0.012,uGrade);
  vec2 d=(vUv-0.5)*vec2(uRes.x/uRes.y,1.0);c*=1.0-0.62*uGrade*smoothstep(0.25,1.05,length(d));
  c+=(hash(gl_FragCoord.xy+fract(uTime*7.0)*91.0)-0.5)*0.018*uGrade;
  o=vec4(c,1.0);}`;

// ── the opening ────────────────────────────────────────────────────────────
const NIGHT_TOP = [.012, .018, .032], NIGHT_BOT = [.022, .024, .03], DAWN_TOP = [.24, .2, .22], DAWN_BOT = [.42, .32, .24];
const mix3 = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const sub3 = (a, b) => a.map((v, i) => v - b[i]);
const crossOf = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };

export class CinematicOpening {
  constructor(gl, makeProgram, mobile, { atlas = wordAtlas } = {}) {
    this.gl = gl; this.makeProgram = makeProgram; this.mobile = mobile; this.atlas = atlas;
    this.words = []; this.visitors = []; this.sky = [.86, .82, .74];
    this.elapsed = 0; this.clock = 0; this.active = false;
    this.story = openingStory([], {});
    this.counts = mobile ? { strands: 120, dots: 12000, grains: 300, spores: 3500 } : { strands: 170, dots: 24000, grains: 520, spores: 7000 };
  }
  setWords(words) { this.words = Array.isArray(words) ? words : []; this.rebuild(); }
  setVisitors(visitors) { this.visitors = Array.isArray(visitors) ? visitors.slice() : []; this.rebuild(); }
  // Kept for the caller: the sky at the end of dawn is the chosen look's own colour.
  setDayLook() {}
  setSky(color) { if (Array.isArray(color) && color.length === 3) this.sky = color.slice(); }
  rebuild() {
    this.story = openingStory(this.words, { visitors: this.visitors });
    if (this.gpu) this.uploadStory();
  }
  start() { this.elapsed = 0; this.clock = 0; this.active = true; }
  advance(seconds) {
    const s = Math.max(0, seconds);
    this.elapsed = Math.min(OPENING_LENGTH, this.elapsed + s); this.clock += Math.min(s, .1);
    return this.elapsed >= OPENING_LENGTH;
  }
  stop() {
    this.active = false;
    if (!this.gpu) return;
    const { gl } = this, g = this.gpu;
    for (const p of Object.values(g.programs)) gl.deleteProgram(p.p);
    for (const b of g.buffers) gl.deleteBuffer(b);
    for (const v of g.vaos) gl.deleteVertexArray(v);
    for (const t of [g.atlas, ...g.targets.map(x => x.t)]) if (t) gl.deleteTexture(t);
    for (const x of g.targets) gl.deleteFramebuffer(x.f);
    if (g.depth) gl.deleteRenderbuffer(g.depth);
    this.gpu = null;
  }

  // ── GPU (built on first draw, freed at the end) ──
  program(vs, fs) {
    const { gl } = this, p = this.makeProgram(vs, fs);
    const u = {}, a = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, info.name); }
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i < n; i++) { const info = gl.getActiveAttrib(p, i); a[info.name] = gl.getAttribLocation(p, info.name); }
    return { p, u, a };
  }
  vao(prog, attrs, instanced = []) {
    const { gl } = this, v = gl.createVertexArray(); gl.bindVertexArray(v);
    for (const [name, [size, data]] of Object.entries(attrs)) {
      const loc = prog.a[name]; if (loc === undefined || loc < 0) continue;
      const b = gl.createBuffer(); this.gpu.buffers.push(b);
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      if (instanced.includes(name)) gl.vertexAttribDivisor(loc, 1);
    }
    gl.bindVertexArray(null); this.gpu.vaos.push(v); return v;
  }
  build() {
    const { gl } = this;
    this.gpu = { buffers: [], vaos: [], targets: [], depth: null, w: 0, h: 0, story: {} };
    const g = this.gpu;
    g.half = !!gl.getExtension('EXT_color_buffer_float');
    g.maxPoint = Math.min(72, gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)?.[1] || 64);
    g.programs = {
      strand: this.program(STRAND_VS, LINE_FS), dot: this.program(DOT_VS, POINT_FS), word: this.program(WORD_VS, WORD_FS),
      bit: this.program(BIT_VS, POINT_FS), root: this.program(ROOT_VS, POINT_FS), spore: this.program(SPORE_VS, POINT_FS),
      sky: this.program(FULL_VS, SKY_FS), down: this.program(FULL_VS, DOWN_FS), up: this.program(FULL_VS, UP_FS), comp: this.program(FULL_VS, COMP_FS),
    };
    const P = g.programs, rand = rng(4049);
    const { strands, dots } = this.counts, SEG = 260;
    const s = [], l = [], e = [];
    for (let k = 0; k < strands; k++) { const lane = k / strands * Math.PI * 2, seed = rand(); for (let i = 0; i < SEG - 1; i++) for (const j of [i, i + 1]) { s.push(j / (SEG - 1)); l.push(lane); e.push(seed); } }
    g.strandVao = this.vao(P.strand, { aS: [1, new Float32Array(s)], aLane: [1, new Float32Array(l)], aSeed: [1, new Float32Array(e)] });
    g.strandCount = s.length;
    const dA = new Float32Array(dots * 4), dB = new Float32Array(dots * 4);
    for (let i = 0; i < dots; i++) {
      const k = Math.floor(rand() * strands);
      dA.set([rand(), k / strands * Math.PI * 2, rand() * 6.283, .15 + rand() * 4.2], i * 4);
      dB.set([.05 + Math.pow(rand(), 1.6) * .95, (rand() - .5) * .07, .6 + rand() * .8, 1 + rand() * 1.3], i * 4);
    }
    g.dotVao = this.vao(P.dot, { aA: [4, dA], aB: [4, dB] });
    g.empty = gl.createVertexArray(); g.vaos.push(g.empty);
    g.atlas = gl.createTexture();
    this.uploadStory();
  }
  uploadStory() {
    const { gl } = this, g = this.gpu, P = g.programs, { entries, roots } = this.story;
    const drop = v => { if (v) { gl.deleteVertexArray(v); g.vaos = g.vaos.filter(x => x !== v); } };
    for (const k of ['wordVao', 'bitVao', 'rootVao', 'sporeVao']) drop(g.story[k]);
    g.story = { words: entries.length, bits: 0, roots: 0, spores: 0 };
    if (!entries.length && !roots.length) return;
    let atlas = null;
    try { atlas = this.atlas(entries, { grains: this.counts.grains }); } catch (error) { console.warn('Opening words unavailable', error); }
    if (atlas) {
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, g.atlas);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas.canvas); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);
      const n = entries.length, iRect = new Float32Array(n * 4), iPlace = new Float32Array(n * 4), iTime = new Float32Array(n * 4);
      entries.forEach((w, k) => { const c = atlas.cells[k]; iRect.set(c.rect, k * 4); iPlace.set([w.lane, w.y, c.aspect, w.kind], k * 4); iTime.set([w.tb, w.tp, w.td, 0], k * 4); });
      g.story.wordVao = this.vao(P.word, { iRect: [4, iRect], iPlace: [4, iPlace], iTime: [4, iTime] }, ['iRect', 'iPlace', 'iTime']);
      const bits = [], rand = rng(91);
      entries.forEach((w, k) => { for (const [ox, oy] of atlas.samples[k] ?? []) bits.push([w.lane, w.y, ox * WORD_H, oy * WORD_H, w.td, w.land[0], w.land[1], rand(), 3.3 + rand() * .7, rand() * FALL.delay, rand(), rand(), w.kind]); });
      const bA = new Float32Array(bits.length * 4), bB = new Float32Array(bits.length * 4), bC = new Float32Array(bits.length * 4), bK = new Float32Array(bits.length);
      bits.forEach((b, i) => { bA.set(b.slice(0, 4), i * 4); bB.set(b.slice(4, 8), i * 4); bC.set(b.slice(8, 12), i * 4); bK[i] = b[12]; });
      g.story.bitVao = this.vao(P.bit, { pA: [4, bA], pB: [4, bB], pC: [4, bC], pK: [1, bK] }); g.story.bits = bits.length;
    }
    // Roots as drifting grains, scattered around each root's path.
    const rand = rng(1205), pts = [];
    for (let i = 0; i + 1 < roots.length; i++) {
      const a = roots[i], b = roots[i + 1]; if (b[2] < a[2] || Math.hypot(b[0] - a[0], b[1] - a[1]) > .1) continue;
      for (let k = 0, n = a[4] > .9 ? 3 : 2; k < n; k++) { const u = rand(), sp = .26 * (.35 + a[4]) * (rand() + rand()) / 2;
        pts.push([a[0] + (b[0] - a[0]) * u + (rand() - .5) * sp, a[1] + (b[1] - a[1]) * u + (rand() - .5) * sp, a[2] + (b[2] - a[2]) * u + rand() * .15, a[3] + (b[3] - a[3]) * u, a[4], rand()]); }
    }
    const rA = new Float32Array(pts.length * 4), rB = new Float32Array(pts.length * 2);
    pts.forEach((v, i) => { rA.set(v.slice(0, 4), i * 4); rB.set(v.slice(4, 6), i * 2); });
    g.story.rootVao = this.vao(P.root, { rA: [4, rA], rB: [2, rB] }); g.story.roots = pts.length;
    const tips = roots.filter((_, i) => i % 3 === 0), spores = Math.min(this.counts.spores, tips.length * 3);
    const sA = new Float32Array(spores * 4), sB = new Float32Array(spores * 2);
    for (let i = 0; i < spores; i++) { const t = tips[Math.floor(rand() * tips.length)]; sA.set([t[0] + (rand() - .5) * .1, t[1] + (rand() - .5) * .1, t[2], rand()], i * 4); sB.set([4 + rand() * 5, rand()], i * 2); }
    g.story.sporeVao = this.vao(P.spore, { sA: [4, sA], sB: [2, sB] }); g.story.spores = spores;
  }
  target(w, h, depth = false) {
    const { gl } = this, g = this.gpu, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (g.half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    if (depth) {
      g.depth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, g.depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, g.depth);
    }
    gl.bindTexture(gl.TEXTURE_2D, null);
    return { t, f, w, h };
  }
  size(w, h) {
    const { gl } = this, g = this.gpu;
    if (g.w === w && g.h === h) return;
    for (const x of g.targets) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); }
    if (g.depth) gl.deleteRenderbuffer(g.depth);
    g.w = w; g.h = h; g.targets = [this.target(w, h, true)];
    let lw = w, lh = h; for (let i = 0; i < 6; i++) { lw = Math.max(1, lw >> 1); lh = Math.max(1, lh >> 1); g.targets.push(this.target(lw, lh)); }
  }
  uniforms(prog, values) {
    const { gl } = this; gl.useProgram(prog.p);
    for (const [k, v] of Object.entries(values)) {
      const loc = prog.u[k]; if (!loc) continue;
      if (v instanceof Float32Array && v.length === 16) gl.uniformMatrix4fv(loc, false, v);
      else if (Array.isArray(v)) (v.length === 3 ? gl.uniform3fv : gl.uniform2fv).call(gl, loc, v);
      else gl.uniform1f(loc, v);
    }
  }
  // 1) Bind the opening's own frame and paint the sky. The caller then draws the sand into it.
  begin(width, height) {
    if (!this.gpu) this.build();
    const { gl } = this, g = this.gpu, t = this.elapsed;
    this.size(width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, g.targets[0].f); gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const dk = smooth(DAWN[0], DAWN[0] + 2.4, t), dd = smooth(DAWN[0] + 2.4, DAWN[1], t);
    const top = mix3(mix3(NIGHT_TOP, DAWN_TOP, dk), this.sky, dd), bot = mix3(mix3(NIGHT_BOT, DAWN_BOT, dk), this.sky, dd);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    this.uniforms(g.programs.sky, { uTop: top, uBot: bot, uGlowC: [1, .62, .32], uGlowK: Math.sin(Math.PI * smooth(DAWN[0] - .5, DAWN[1] + .4, t)) * .1 * (1 - smooth(29.6, 30.6, t)) });
    gl.bindVertexArray(g.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
    gl.enable(gl.DEPTH_TEST);
  }
  // 2) Light over the sand, then bloom and grade onto the screen. Height texture on unit 0.
  draw(shot, view, projection, grid, pixelHeight) {
    const { gl } = this, g = this.gpu, P = g.programs, t = this.elapsed, S = g.story;
    const f = unit(sub3(shot.target, shot.eye)), r = unit(crossOf(f, [0, 1, 0])), u = crossOf(r, f);
    const dawn = smooth(DAWN[0], DAWN[1], t), night = 1 - dawn;
    const common = { uProj: projection, uView: view, uCamR: r, uCamU: u, uTime: t, uClock: this.clock, uFlowA: this.clock * .07,
      uFocus: shot.focus, uAperture: shot.aperture, uPx: pixelHeight / 900, uMaxPt: g.maxPoint, uViewH: pixelHeight, uDawn: dawn,
      uReach: smooth(.3, 7.5, t) * 1.05 + .04, uScatter: smooth(DAWN[0] - .2, DAWN[0] + 3.4, t), uLift: HOURGLASS.lift, uGrid: grid };
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND);
    if (S.rootVao && dawn > 0) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.uniforms(P.root, { ...common, uInk: 1 }); gl.uniform1i(P.root.u.uHeight, 0); gl.bindVertexArray(S.rootVao); gl.drawArrays(gl.POINTS, 0, S.roots); }
    gl.blendFunc(gl.ONE, gl.ONE);
    if (S.rootVao) { this.uniforms(P.root, { ...common, uInk: 0 }); gl.uniform1i(P.root.u.uHeight, 0); gl.bindVertexArray(S.rootVao); gl.drawArrays(gl.POINTS, 0, S.roots); }
    if (night > 0) {
      this.uniforms(P.strand, { ...common, uGlow: .22 * night }); gl.bindVertexArray(g.strandVao); gl.drawArrays(gl.LINES, 0, g.strandCount);
      this.uniforms(P.dot, { ...common, uGlow: .7 * night }); gl.bindVertexArray(g.dotVao); gl.drawArrays(gl.POINTS, 0, this.counts.dots);
      if (S.sporeVao) { this.uniforms(P.spore, common); gl.uniform1i(P.spore.u.uHeight, 0); gl.bindVertexArray(S.sporeVao); gl.drawArrays(gl.POINTS, 0, S.spores); }
      if (S.wordVao) {
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, g.atlas); gl.activeTexture(gl.TEXTURE0);
        this.uniforms(P.word, { ...common, uWordH: WORD_H }); gl.uniform1i(P.word.u.uAtlas, 1);
        gl.bindVertexArray(S.wordVao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, S.words);
      }
      if (S.bitVao) { this.uniforms(P.bit, common); gl.uniform1i(P.bit.u.uHeight, 0); gl.bindVertexArray(S.bitVao); gl.drawArraysInstanced(gl.POINTS, 0, S.bits, 4); }
    }
    // Bloom, then onto the screen.
    gl.disable(gl.BLEND); gl.bindVertexArray(g.empty);
    let src = g.targets[0];
    const levels = g.targets.slice(1);
    levels.forEach((lv, i) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, lv.f); gl.viewport(0, 0, lv.w, lv.h);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, src.t);
      this.uniforms(P.down, { uHt: [.5 / src.w, .5 / src.h], uFirst: i === 0 ? 1 : 0, uThresh: g.half ? .8 : .6 }); gl.uniform1i(P.down.u.uSrc, 2);
      gl.drawArrays(gl.TRIANGLES, 0, 3); src = lv;
    });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = levels.length - 1; i > 0; i--) {
      const from = levels[i], to = levels[i - 1];
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, to.w, to.h);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, from.t);
      this.uniforms(P.up, { uHt: [.5 / from.w, .5 / from.h] }); gl.uniform1i(P.up.u.uSrc, 2);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, g.w, g.h);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, g.targets[0].t);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, levels[0].t);
    const grade = 1 - smooth(DAWN[1] - 1.2, OPENING_LENGTH - .3, t);
    this.uniforms(P.comp, { uBloomK: .42 * night, uGrade: grade, uTime: this.clock, uRes: [g.w, g.h] });
    gl.uniform1i(P.comp.u.uScene, 2); gl.uniform1i(P.comp.u.uBloom, 3);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(null); gl.useProgram(null);
    gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
  }
}
const WORD_H = .38;
