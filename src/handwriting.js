const INK_LIMIT = 1400;
const STROKE_LIMIT = 90;
const INK_IDLE_MS = 1500;
const svgNS = 'http://www.w3.org/2000/svg';

export function cleanHandwriting(strokes) {
  if (!Array.isArray(strokes)) return [];
  let remaining = INK_LIMIT;
  const clean = [];
  for (const stroke of strokes.slice(0, STROKE_LIMIT)) {
    if (!Array.isArray(stroke) || !remaining) continue;
    const points = stroke.slice(0, remaining)
      .filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 7 && Math.abs(p[1]) <= 7)
      .map(([x,z]) => [Math.round(x*1000)/1000,Math.round(z*1000)/1000]);
    if (points.length) clean.push(points);
    remaining -= points.length;
  }
  return clean;
}

export class SandWriting {
  constructor() { this.clear(); }
  clear() { this.strokes = []; this.stroke = null; this.size = 0; this.finishedAt = Infinity; }
  end(now) {
    if (!this.stroke) return;
    this.stroke = null;
    this.finishedAt = now;
  }
  add(x,z) {
    const previous = this.stroke?.at(-1);
    if (previous && Math.hypot(x-previous[0],z-previous[1]) < .024) return false;
    if (this.size >= INK_LIMIT || (!this.stroke && this.strokes.length >= STROKE_LIMIT)) return false;
    if (!this.stroke) { this.stroke = []; this.strokes.push(this.stroke); }
    this.stroke.push([x,z]); this.size++;
    return true;
  }
  ready(now) { return this.size > 0 && !this.stroke && now-this.finishedAt >= INK_IDLE_MS; }
}

// Relocate stored strokes to the burial spot without stretching or reordering them.
export function writingAtCapsule(strokes, x, z) {
  const clean=cleanHandwriting(strokes);
  const points=clean.flat();
  if(!points.length)return clean;
  const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
  const cx=(Math.min(...xs)+Math.max(...xs))/2;
  const cz=(Math.min(...zs)+Math.max(...zs))/2;
  const radius=Math.max(...points.map(([px,pz])=>Math.hypot(px-cx,pz-cz)));
  const scale=.82/Math.max(.18,radius);
  return clean.map(stroke=>stroke.map(([px,pz])=>[x+(px-cx)*scale,z+(pz-cz)*scale]));
}

export function paintWriting(svg, strokes, {width=180,height=96,project=null,replay=false}={}) {
  svg.replaceChildren();
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  const source = project ? strokes.map(stroke=>stroke.map(project).filter(Boolean)) : strokes;
  const points = source.flat();
  if (!points.length) return;
  const xs=points.map(p=>p[0]), ys=points.map(p=>p[1]);
  const cx=(Math.min(...xs)+Math.max(...xs))/2, cy=(Math.min(...ys)+Math.max(...ys))/2;
  const scale=project?1:Math.min((width-14)/Math.max(.1,Math.max(...xs)-Math.min(...xs)),(height-14)/Math.max(.1,Math.max(...ys)-Math.min(...ys)));
  const group=document.createElementNS(svgNS,'g');
  svg.append(group);
  let delay=0;
  for (const stroke of source) {
    if(!stroke.length)continue;
    const path=document.createElementNS(svgNS,'path');
    const commands=stroke.map(([x,y],i)=>`${i?'L':'M'}${((x-cx)*scale+(project?cx:width/2)).toFixed(2)},${((y-cy)*scale+(project?cy:height/2)).toFixed(2)}`);
    if(stroke.length===1)commands.push('l.1,0');
    path.setAttribute('d',commands.join(' '));
    group.append(path);
    if(replay && !matchMedia('(prefers-reduced-motion: reduce)').matches && typeof path.animate==='function'){
      const length=Math.max(1,path.getTotalLength());
      const duration=Math.min(900,1400*stroke.length/points.length+65);
      path.style.strokeDasharray=String(length);
      path.animate([{strokeDashoffset:length},{strokeDashoffset:0}],{delay,duration,fill:'both'});
      delay+=duration;
    }
  }
  return {group,cx,cy,duration:delay};
}
