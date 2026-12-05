// 모래 아이들 — small creatures of sand who live on the field after the opening.
// They rise out of the sand, wander, crouch and scribble in the sand with a stick, copy whoever
// is writing near them (that is how a word spreads), run from a sweeping hand and come to look
// when the hand rests. Their scribbles are ink grains on the sand that fade with time and that the
// visitor's sweeping brushes away. No DOM; the simulation is plain JS and testable without WebGL.
import {rng} from './opening.js';

export const KID_SCALE = 1.45;
// Where they may walk: inside the visible field (an ellipse a little smaller than the sand's edge).
export const KID_AREA = { rx: 5.1, rz: 4.1 };
const INK_MAX = 9000, INK_LIFE = 55;

export function kidShape(seed = 777) {
  const r = rng(seed), pts = [];
  const push = (x, y, z, part, shade) => pts.push([x, y, z, part, r(), shade]);
  // Body: a round lump of sand, wider at the bottom, grains mostly on its surface.
  for (let i = 0; i < 1900; i++) {
    const u = r() * 2 - 1, th = r() * 6.283, rr = Math.pow(r(), .25), q = Math.sqrt(1 - u * u);
    let x = q * Math.cos(th) * rr, y = u * rr, z = q * Math.sin(th) * rr;
    const w = 1.12 - .2 * (y + 1) / 2; x *= .21 * w; z *= .2 * w; y = .2 + y * .2;
    if (y < .015) continue;
    push(x, y, z, 0, Math.max(0, Math.min(1, .55 + .45 * (x * -.3 + (y - .2) * 2.2 + z * -.6) / .3)));
  }
  // A drop of sand that slid to the top of its head.
  for (let i = 0; i < 140; i++) { const a = r() * 6.283, b = r(), rad = .045 * Math.sqrt(b); push(-.02 + Math.cos(a) * rad, .41 + r() * .05 * (1 - b), Math.sin(a) * rad, 0, .85); }
  for (const side of [1, -1]) for (let i = 0; i < 60; i++) { const a = r() * 6.283, rad = .016 * Math.sqrt(r()); push(.175, .25 + Math.cos(a) * rad * 1.3, side * .065 + Math.sin(a) * rad, 1, 0); }
  for (const [part, side] of [[2, 1], [3, -1]]) for (let i = 0; i < 120; i++) { const a = r() * 6.283, rad = .05 * Math.sqrt(r()); push(.04 + Math.cos(a) * rad, .02 + r() * .025, side * .09 + Math.sin(a) * rad * .8, part, .45); }
  for (let i = 0; i < 90; i++) push(.02 + r() * .32, 0, 0, 4, 0);
  for (let i = 0; i < 260; i++) { const a = r() * 6.283, rad = .26 * Math.sqrt(r()); push(Math.cos(a) * rad + .03, 0, Math.sin(a) * rad * .8, 5, 0); }
  return pts;
}

const inside = (x, z, k = 1) => (x / (KID_AREA.rx * k)) ** 2 + (z / (KID_AREA.rz * k)) ** 2 < 1;

// The simulation: positions, moods and the ink they leave. `sample(x,z)` gives the sand height.
export class KidWorld {
  constructor(count = 6, seed = 4242) {
    this.r = rng(seed); this.clock = 0;
    this.ink = new Float32Array(INK_MAX * 4); for (let i = 0; i < INK_MAX; i++) this.ink[i * 4 + 2] = -1e9;
    this.inkHead = 0; this.inkDirty = true;
    this.kids = Array.from({ length: count }, (_, i) => this.spawn(i, count));
    this.visible = false;
  }
  spawn(i, count) {
    const r = this.r, a = i / count * 6.283 + r() * .6, d = .35 + r() * .5;
    return { x: Math.cos(a) * KID_AREA.rx * d, z: Math.sin(a) * KID_AREA.rz * d, h: r() * 6.283, ph: r() * 6, walk: 0, crouch: 0, arm: -.35,
      state: 'idle', timer: .5 + r() * 2, pen: 0, stroke: 0, rise: 0, delay: i * .55 + r() * .4, speed: .4 + r() * .1, size: .9 + r() * .22 };
  }
  // Out of the sand, one after another.
  emerge() { this.visible = true; for (const k of this.kids) { k.rise = 0; k.wait = k.delay; } }
  hide() { this.visible = false; for (const k of this.kids) k.rise = 0; }
  addInk(x, z) { this.ink.set([x, z, this.clock, 0], this.inkHead * 4); this.inkHead = (this.inkHead + 1) % INK_MAX; this.inkDirty = true; }
  // A sweep wipes the ink under the brush.
  wipe(x, z, radius) {
    let any = false;
    for (let i = 0; i < INK_MAX; i++) { const o = i * 4; if (this.ink[o + 2] < -1e8) continue;
      if (Math.hypot(this.ink[o] - x, this.ink[o + 1] - z) < radius) { this.ink[o + 2] = -1e9; any = true; } }
    if (any) this.inkDirty = true;
  }
  clearInk() { for (let i = 0; i < INK_MAX; i++) this.ink[i * 4 + 2] = -1e9; this.inkDirty = true; }
  // pointer: {x,z,inside,down,speed,still} in world units; quiet: no writing (the visitor is writing).
  step(dt, { pointer = null, quiet = false } = {}) {
    if (!this.visible || !(dt > 0)) return;
    dt = Math.min(dt, .1); this.clock += dt;
    const r = this.r, sweeping = pointer?.inside && pointer.down && pointer.speed > .4;
    if (sweeping) this.wipe(pointer.x, pointer.z, .8);
    for (const k of this.kids) {
      if (k.wait > 0) { k.wait -= dt; continue; }
      k.rise = Math.min(1, k.rise + dt / 1.6);
      const near = pointer?.inside ? Math.hypot(pointer.x - k.x, pointer.z - k.z) : 99;
      // A hand sweeping close: run. A hand resting nearby: come and look.
      if (sweeping && near < 1.6 && k.state !== 'flee') { k.state = 'flee'; k.timer = 1.1 + r() * .6; k.h = Math.atan2(k.z - pointer.z, k.x - pointer.x); }
      else if (!sweeping && pointer?.inside && pointer.still && near < 2.4 && near > .8 && (k.state === 'idle' || k.state === 'walk') && r() < dt * .8) { k.state = 'curious'; k.timer = 3 + r() * 2; }
      k.timer -= dt;
      if (k.timer <= 0) {
        // Writing is catching: a kid near another who writes is likelier to start writing too.
        const writers = this.kids.filter(o => o !== k && o.state === 'write' && Math.hypot(o.x - k.x, o.z - k.z) < 1.4).length;
        const write = !quiet && r() < (k.state === 'walk' ? .45 + writers * .3 : .15 + writers * .4);
        if (k.state === 'walk' || k.state === 'curious' || k.state === 'flee') { k.state = write ? 'write' : 'idle'; k.timer = write ? 3 + r() * 3 : 1 + r() * 1.5; }
        else { k.state = write && k.state !== 'write' ? 'write' : 'walk'; k.timer = k.state === 'write' ? 3 + r() * 3 : 2 + r() * 3; k.h += (r() - .5) * 2; }
        k.pen = r() * 6.283; k.stroke = 0;
      }
      if (quiet && k.state === 'write') { k.state = 'idle'; k.timer = 1; }
      const moving = k.state === 'walk' || k.state === 'flee' || (k.state === 'curious' && near > 1);
      k.walk += ((moving ? 1 : 0) - k.walk) * Math.min(1, dt * 5);
      k.crouch += ((k.state === 'write' ? 1 : 0) - k.crouch) * Math.min(1, dt * 4);
      if (moving) {
        let want = k.h;
        if (k.state === 'curious') want = Math.atan2(pointer.z - k.z, pointer.x - k.x);
        if (!inside(k.x, k.z, .92)) want = Math.atan2(-k.z, -k.x);
        const diff = Math.atan2(Math.sin(want - k.h), Math.cos(want - k.h));
        k.h += (k.state === 'walk' && inside(k.x, k.z, .92) ? (r() - .5) * 1.6 : diff * 3) * dt;
        const sp = k.speed * k.walk * (k.state === 'flee' ? 2.3 : k.state === 'curious' ? .7 : 1);
        k.x += Math.cos(k.h) * sp * dt; k.z += Math.sin(k.h) * sp * dt; k.ph += dt * 9 * k.walk * (k.state === 'flee' ? 1.6 : 1);
        k.arm = -.35 + Math.sin(k.ph * .5) * .12;
      } else if (k.state === 'write') {
        k.arm += (.95 + Math.sin(this.clock * 7) * .08 - k.arm) * Math.min(1, dt * 5);
        if (k.crouch > .7) {
          k.stroke += dt; k.pen += dt * (2.4 + Math.sin(k.stroke * 3.1) * 1.6);
          const s = KID_SCALE * k.size, reach = (.36 + .08 * Math.sin(k.stroke * 2.3)) * s, lat = (-.2 + .16 * Math.sin(k.pen) + .05 * Math.sin(k.stroke * 9)) * s, fwd = reach + .05 * s * Math.cos(k.pen * 1.7);
          const c = Math.cos(k.h), sn = Math.sin(k.h);
          if (Math.sin(k.stroke * 5.3) > -.6) this.addInk(k.x + c * fwd - sn * lat, k.z + sn * fwd + c * lat);
        }
      } else {
        k.arm += (-.2 - k.arm) * Math.min(1, dt * 3);
        if (k.state === 'curious' && pointer) { const want = Math.atan2(pointer.z - k.z, pointer.x - k.x); k.h += Math.atan2(Math.sin(want - k.h), Math.cos(want - k.h)) * Math.min(1, dt * 4); }
        else k.h += Math.sin(this.clock * 1.3 + k.delay * 7) * dt * .6;
      }
      // Keep a little room between them.
      for (const o of this.kids) if (o !== k) { const dx = k.x - o.x, dz = k.z - o.z, d = Math.hypot(dx, dz), want = .55 * KID_SCALE; if (d < want && d > 0) { k.x += dx / d * (want - d) * .5; k.z += dz / d * (want - d) * .5; } }
      if (!inside(k.x, k.z, 1)) { const f = 1 / Math.sqrt((k.x / KID_AREA.rx) ** 2 + (k.z / KID_AREA.rz) ** 2); k.x *= f; k.z *= f; }
    }
  }
}

const KID_VS = `#version 300 es
precision highp float;
uniform mat4 uView,uProjection;uniform sampler2D uHeight;uniform float uGrid,uScale,uPx;
in vec4 kA;in vec2 kB;in vec4 iPos;in vec4 iPose;in float iSize;
out vec4 vCol;
vec2 sandAt(vec2 p){return texture(uHeight,clamp((p/14.+.5)*(1.-1./uGrid)+.5/uGrid,vec2(.5/uGrid),vec2(1.-.5/uGrid))).rg;}
void main(){
  vec3 l=kA.xyz;float part=kA.w;float walk=iPose.x,crouch=iPose.y,arm=iPose.z,rise=iPose.w;
  if(part>3.5&&part<4.5){vec3 sh=vec3(0.06,0.19,-0.2);float len=l.x;l=sh+vec3(cos(arm),-sin(arm),0.0)*len+vec3(0.0,0.0,-0.01*sin(len*40.0));}
  else if(part>1.5&&part<3.5){float side=part<2.5?1.0:-1.0;float ph=iPos.w+(side>0.0?0.0:3.14159);l.x+=sin(ph)*0.05*walk;l.y+=max(0.0,cos(ph))*0.03*walk;}
  else if(part<1.5){l.y+=abs(sin(iPos.w))*0.018*walk;l.y*=1.0-0.22*crouch;l.xz*=1.0+0.1*crouch;l.x+=0.04*crouch*l.y;}
  if(part>4.5)l.y=0.0;
  l.y*=rise;l*=mix(0.6,1.0,rise)*uScale*iSize;
  float h=iPos.z;mat2 R=mat2(cos(h),sin(h),-sin(h),cos(h));
  vec2 xz=iPos.xy+R*l.xz;
  // Feet on the sand under the kid; the shadow follows the sand under each grain.
  float ground=part>4.5?sandAt(xz).r:sandAt(iPos.xy).r;
  vec3 p=vec3(xz.x,ground+l.y+0.01,xz.y);
  vec3 col;float a;
  if(part>0.5&&part<1.5){col=vec3(0.16,0.12,0.09);a=0.95;}
  else if(part>3.5&&part<4.5){col=vec3(0.36,0.27,0.19);a=0.9;}
  else if(part>4.5){col=vec3(0.36,0.3,0.22);a=0.18;}
  else{col=mix(vec3(0.56,0.46,0.35),vec3(0.86,0.77,0.63),kB.y)*(0.92+0.16*kB.x);a=0.92;}
  a*=smoothstep(0.0,0.35,rise);
  vCol=vec4(col*a,a);
  gl_Position=uProjection*uView*vec4(p,1.0);
  gl_PointSize=clamp(uPx*(part>0.5&&part<1.5?0.028:0.02)*uScale/max(gl_Position.w,0.1),1.0,6.0);
}`;
const INK_VS = `#version 300 es
precision highp float;
uniform mat4 uView,uProjection;uniform sampler2D uHeight;uniform float uGrid,uClock,uPx;
in vec4 nA;out vec4 vCol;
vec2 sandAt(vec2 p){return texture(uHeight,clamp((p/14.+.5)*(1.-1./uGrid)+.5/uGrid,vec2(.5/uGrid),vec2(1.-.5/uGrid))).rg;}
void main(){vec3 p=vec3(nA.x,sandAt(nA.xy).r+0.006,nA.y);
  float age=uClock-nA.z;float a=0.62*smoothstep(0.0,0.2,age)*(1.0-smoothstep(${INK_LIFE - 15}.0,${INK_LIFE}.0,age));
  vCol=vec4(vec3(0.33,0.26,0.19)*a,a);gl_Position=uProjection*uView*vec4(p,1.0);
  gl_PointSize=clamp(uPx*0.028/max(gl_Position.w,0.1),1.0,4.0);
  if(a<=0.0)gl_Position=vec4(2.0,2.0,2.0,1.0);}`;
const FS = `#version 300 es
precision highp float;in vec4 vCol;out vec4 o;
void main(){vec2 p=gl_PointCoord*2.0-1.0;float d=dot(p,p);if(d>1.0)discard;o=vCol*exp(-d*1.6);}`;

// GPU side: drawn into the live scene after the sand, depth-tested against it.
export class SandKids {
  constructor(gl, makeProgram, { mobile = false } = {}) {
    this.gl = gl; this.world = new KidWorld(mobile ? 4 : 6);
    const prog = (vs, fs) => {
      const p = makeProgram(vs, fs), u = {}, a = {};
      for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
      for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i < n; i++) { const info = gl.getActiveAttrib(p, i); a[info.name] = gl.getAttribLocation(p, info.name); }
      return { p, u, a };
    };
    this.kid = prog(KID_VS, FS); this.inkProg = prog(INK_VS, FS);
    const shape = kidShape(), kA = new Float32Array(shape.length * 4), kB = new Float32Array(shape.length * 2);
    shape.forEach((v, i) => { kA.set(v.slice(0, 4), i * 4); kB.set(v.slice(4, 6), i * 2); });
    this.points = shape.length; this.count = this.world.kids.length;
    this.inst = new Float32Array(this.count * 9);
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    for (const [name, size, data] of [['kA', 4, kA], ['kB', 2, kB]]) { const loc = this.kid.a[name], b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0); }
    this.instBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf); gl.bufferData(gl.ARRAY_BUFFER, this.inst.byteLength, gl.DYNAMIC_DRAW);
    for (const [name, size, off] of [['iPos', 4, 0], ['iPose', 4, 16], ['iSize', 1, 32]]) { const loc = this.kid.a[name]; gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 36, off); gl.vertexAttribDivisor(loc, 1); }
    this.inkVao = gl.createVertexArray(); gl.bindVertexArray(this.inkVao);
    this.inkBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.inkBuf); gl.bufferData(gl.ARRAY_BUFFER, this.world.ink, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(this.inkProg.a.nA); gl.vertexAttribPointer(this.inkProg.a.nA, 4, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }
  emerge() { this.world.emerge(); }
  hide() { this.world.hide(); this.world.clearInk(); }
  step(dt, input) { this.world.step(dt, input); }
  draw(view, projection, grid, pixelHeight, fov) {
    const { gl, world } = this; if (!world.visible) return;
    const px = pixelHeight / (2 * Math.tan(fov / 2));
    world.kids.forEach((k, i) => this.inst.set([k.x, k.z, k.h, k.ph, k.walk, k.crouch, k.arm, k.wait > 0 ? 0 : k.rise, k.size], i * 9));
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.inst);
    if (world.inkDirty) { gl.bindBuffer(gl.ARRAY_BUFFER, this.inkBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, world.ink); world.inkDirty = false; }
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    for (const [p, vao, n, inst] of [[this.inkProg, this.inkVao, world.ink.length / 4, 0], [this.kid, this.vao, this.points, this.count]]) {
      gl.useProgram(p.p);
      gl.uniformMatrix4fv(p.u.uView, false, view); gl.uniformMatrix4fv(p.u.uProjection, false, projection);
      gl.uniform1i(p.u.uHeight, 0); gl.uniform1f(p.u.uGrid, grid); gl.uniform1f(p.u.uPx, px);
      if (p.u.uClock) gl.uniform1f(p.u.uClock, world.clock); if (p.u.uScale) gl.uniform1f(p.u.uScale, KID_SCALE);
      gl.bindVertexArray(vao);
      if (inst) gl.drawArraysInstanced(gl.POINTS, 0, n, inst); else gl.drawArrays(gl.POINTS, 0, n);
    }
    gl.bindVertexArray(null); gl.depthMask(true); gl.disable(gl.BLEND); gl.useProgram(null);
  }
}
