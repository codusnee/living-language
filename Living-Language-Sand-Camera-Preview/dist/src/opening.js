import {openingGroundGLSL} from './shaders.js';

export const OPENING_LENGTH = 30;
export const WORD_RELEASE = [15.8, 14.1, 12.5, 10.9]; // W, O, R, D

const smooth = (a, b, time) => {
  const t = Math.max(0, Math.min(1, (time - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const blend = (a, b, weight) => a.map((value, i) => value + (b[i] - value) * weight);

export function openingShot(time, aspect, eye, target, fov) {
  const wide = smooth(4.4, 9, time);
  const pullback = smooth(17.6, 29.9, time);
  const framed = 9.0 * Math.max(1, 1.08 / aspect);
  const closeEye = blend([.22, 2.86, 5.25], [.24, 3.3, framed], wide);
  return {
    eye: blend(closeEye, eye, pullback),
    target: blend([0, 2.63, 0], target, pullback),
    fov: .78 + (fov - .78) * pullback,
  };
}

const strokes = [
  [[.06,.91],[.24,.1],[.49,.62],[.73,.1],[.94,.91]],
  null,
  [[.15,.1],[.15,.9],[.58,.9],[.77,.83],[.82,.71],[.8,.59],[.69,.50],[.53,.46],[.15,.46]],
  [[.16,.1],[.16,.9],[.48,.9],[.69,.85],[.83,.72],[.88,.53],[.86,.34],[.77,.19],[.63,.12],[.48,.1],[.16,.1]],
];

function segmentDistance(x, y, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
}

function strokeDistance(letter, x, y) {
  if (letter === 1) return Math.abs(Math.hypot((x - .5) / .37, (y - .5) / .41) - 1) * .39;
  const path = strokes[letter];
  let distance = Infinity;
  for (let k = 1; k < path.length; k++) distance = Math.min(distance, segmentDistance(x, y, path[k-1], path[k]));
  if (letter === 2) distance = Math.min(distance, segmentDistance(x, y, [.46,.46], [.87,.1]));
  return distance;
}

// Each grain retains its identity from the letter through its landing on the shared heightfield.
export function openingGrains(perLetter) {
  const data = new Float32Array((perLetter * 4 + 1) * 8);
  let randomState = 172943;
  const random = () => ((randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0) / 4294967296);
  data.set([0, 2.9, 0, -1, 0, 0, .83, .5]);
  for (let letter = 0; letter < 4; letter++) {
    for (let i = 0; i < perLetter; i++) {
      let x, y, distance;
      do { x = random(); y = random(); distance = strokeDistance(letter, x, y); } while (distance > .078);
      const silhouette = (letter - 1.5) * 1.72 + (x - .5) * 1.60;
      const thickness = .22 * Math.sqrt(1 - (distance / .079) ** 2);
      const angle = random() * Math.PI * 2;
      const radial = Math.sqrt(random());
      const groundX = radial * 5.7 * Math.cos(angle);
      const groundZ = radial * 4.45 * Math.sin(angle);
      const offset = (1 + letter * perLetter + i) * 8;
      data.set([silhouette, 1.86 + y * 1.82, (2 * random() - 1) * thickness, WORD_RELEASE[letter],
        groundX, groundZ, random(), random()], offset);
    }
  }
  return data;
}

const openingVertex = `#version 300 es
precision highp float;
in vec4 aLetter;
in vec4 aLanding;
uniform mat4 uView,uProjection;
uniform sampler2D uHeight;
uniform float uGrid,uOpening,uDpr;
out float vAlpha;
out vec3 vSand;
${openingGroundGLSL}
float finalHeight(vec2 p){
  return texture(uHeight,clamp((p/14.+.5)*(1.-1./uGrid)+.5/uGrid,vec2(.5/uGrid),vec2(1.-.5/uGrid))).r;
}
void main(){
  float t=uOpening, seed=aLanding.z, detail=aLanding.w;
  vec3 shape=aLetter.xyz;
  vec3 pos=shape;
  float opacity=1.;
  float size=1.+seed*.9;
  if(aLetter.w<0.){
    pos=vec3(.075*sin(t*2.3),3.15-t*.17,.16*sin(t*.95));
    opacity=smoothstep(.18,1.18,t)*(1.-smoothstep(5.3,6.15,t));
    size=2.9;
  }else{
    float appear=5.+seed*1.85;
    float collect=smoothstep(appear,9.9,t);
    float theta=detail*6.2831+(1.-collect)*1.1;
    vec3 incoming=vec3(cos(theta)*(3.9+seed*2.2),sin(theta)*2.15+2.45,sin(theta*1.7)*2.8);
    pos=mix(incoming,shape,collect);
    pos.z+=sin(theta+collect*3.14159)*sin(collect*3.14159)*1.25;
    opacity=smoothstep(appear,appear+.7,t);
    float slip=aLetter.w+(1.-(shape.y-1.86)/1.82)*.44+detail*.65;
    float age=max(0.,t-slip);
    vec2 impact=vec2(shape.x+sin(detail*24.)*.56,(seed-.5)*1.58);
    float impactY=openingGround(impact,finalHeight(impact),t)+.027;
    float acceleration=2.3+seed*1.65;
    float drop=sqrt(max(.04,2.*(shape.y-impactY)/acceleration));
    if(t>slip){
      pos.xz=mix(shape.xz,impact,min(1.,age/drop));
      pos.y=max(impactY,shape.y-.5*acceleration*age*age);
      if(age>drop){
        float spill=smoothstep(17.4,24.9,t-.85*detail);
        pos.xz=mix(impact,aLanding.xy,spill);
        float ground=openingGround(pos.xz,finalHeight(pos.xz),t);
        float bounceAge=age-drop;
        pos.y=ground+.021+.13*sin(min(bounceAge,.66)*4.75)*exp(-bounceAge*4.)
          +sin(spill*3.14159)*(.04+seed*.22);
      }
    }
    opacity*=1.-smoothstep(25.0+detail,28.5+detail,t);
    size*=.91+.25*collect;
  }
  vec4 viewPosition=uView*vec4(pos,1.);
  gl_Position=uProjection*viewPosition;
  gl_PointSize=clamp(uDpr*size*9./max(1.,-viewPosition.z),.75,5.2);
  float lit=.55+seed*.36+detail*.08;
  vSand=mix(vec3(.48,.34,.20),vec3(.91,.76,.50),lit);
  vAlpha=opacity*(.36+seed*.37);
  if(aLetter.w<0.)vAlpha=opacity*.96;
}
`;
const openingFragment = `#version 300 es
precision highp float;
in float vAlpha;
in vec3 vSand;
out vec4 color;
void main(){
  float r=length(gl_PointCoord-.5);
  float alpha=(1.-smoothstep(.12,.5,r))*vAlpha;
  if(alpha<.005)discard;
  color=vec4(vSand,alpha);
}
`;

export class CinematicOpening {
  constructor(gl, makeProgram, mobile) {
    this.gl = gl;
    this.makeProgram = makeProgram;
    this.perLetter = mobile ? 2800 : 6200;
    this.elapsed = 0;
    this.active = false;
  }

  start() {
    if (!this.resources) {
      const gl = this.gl;
      const program = this.makeProgram(openingVertex, openingFragment);
      const grains = openingGrains(this.perLetter);
      const buffer = gl.createBuffer();
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, grains, gl.STATIC_DRAW);
      for (const [name, offset] of [['aLetter', 0], ['aLanding', 16]]) {
        const location = gl.getAttribLocation(program, name);
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, 4, gl.FLOAT, false, 32, offset);
      }
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      const uniform = Object.fromEntries(['uView','uProjection','uHeight','uGrid','uOpening','uDpr']
        .map(name => [name, gl.getUniformLocation(program, name)]));
      this.resources = { program, buffer, vao, uniform, count: grains.length / 8 };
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
    const { program, buffer, vao } = this.resources;
    gl.deleteVertexArray(vao);
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    this.resources = null;
  }

  draw(view, projection, grid, dpr) {
    const { gl } = this;
    const { program, vao, uniform: u, count } = this.resources;
    gl.useProgram(program);
    gl.uniformMatrix4fv(u.uView, false, view);
    gl.uniformMatrix4fv(u.uProjection, false, projection);
    gl.uniform1i(u.uHeight, 0);
    gl.uniform1f(u.uGrid, grid);
    gl.uniform1f(u.uOpening, this.elapsed);
    gl.uniform1f(u.uDpr, dpr);
    gl.bindVertexArray(vao);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawArrays(gl.POINTS, 0, this.elapsed < 5 ? 1 : count);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    gl.useProgram(null);
  }
}
