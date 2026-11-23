// Stage 4 — 3D time capsule. Raw WebGL2 sharing the sand context (no Three.js/CDN).
// Translucent glass body, brushed-silver lid, thin seam, constellation spheres.
// One master timeline (seconds) drives camera → opening → release; closing plays it backwards.
import {PHASE_LABEL} from './words.js';

export const CAPSULE_LENGTH=9.4;
const CAP_R=.38,CAP_SEAM=.88,CAP_WALL=.016,CAP_GAP=.0035,CAP_CYL=CAP_SEAM-CAP_R;
const capClamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const capSmooth=x=>{x=capClamp(x);return x*x*x*(x*(x*6-15)+10);};
const capInOut=x=>{x=capClamp(x);return x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;};
const capMix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);

// Pure timeline: camera approach, lid opening and sphere release overlap like a single camera move.
export function capsuleTimeline(t){
  return {view:capInOut(t/3.4),open:capSmooth((t-2.6)/2.8),spread:capClamp((t-4.5)/4.9)};
}

// Column-major 4×4 helpers (same layout as math.js view/perspective).
export function capMul(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+r]*b[c*4+k];o[c*4+r]=s;}return o;}
const capTranslate=(x,y,z)=>new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1]);
const capRotY=a=>{const c=Math.cos(a),s=Math.sin(a);return new Float32Array([c,0,-s,0,0,1,0,0,s,0,c,0,0,0,0,1]);};
const capRotZ=a=>{const c=Math.cos(a),s=Math.sin(a);return new Float32Array([c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1]);};
const capScale=k=>new Float32Array([k,0,0,0,0,k,0,0,0,0,k,0,0,0,0,1]);
export const MINI_SCALE=.36,MINI_HEIGHT=1.76*MINI_SCALE;
const capRotX=a=>{const c=Math.cos(a),s=Math.sin(a);return new Float32Array([1,0,0,0,0,c,s,0,0,-s,c,0,0,0,0,1]);};
export function capProject(m,p){const x=m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12],y=m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13],w=m[3]*p[0]+m[7]*p[1]+m[11]*p[2]+m[15];return w>0?[x/w,y/w,w]:null;}

// Surface of revolution. profile rows: [r,y,nr,ny]; duplicate rows to make hard edges.
function capLathe(profile,seg=112){
  const cols=seg+1,pos=new Float32Array(profile.length*cols*3),nor=new Float32Array(profile.length*cols*3);let k=0;
  for(const [r,y,nr,ny] of profile)for(let i=0;i<cols;i++){const a=i/seg*Math.PI*2,c=Math.cos(a),s=Math.sin(a);pos.set([r*c,y,r*s],k);nor.set([nr*c,ny,nr*s],k);k+=3;}
  const idx=[];for(let j=0;j<profile.length-1;j++)for(let i=0;i<seg;i++){const a=j*cols+i,b=a+cols;idx.push(a,b,a+1,a+1,b,b+1);}
  return {pos,nor,idx:new Uint16Array(idx)};
}
const capArc=(cx,cy,radius,from,to,steps,inward=false)=>Array.from({length:steps+1},(_,i)=>{const t=from+(to-from)*i/steps,c=Math.cos(t),s=Math.sin(t);return [Math.max(0,cx+radius*c),cy+radius*s,inward?-c:c,inward?-s:s];});
function capProfiles(){
  const R=CAP_R,W=CAP_WALL,top=CAP_SEAM-.05;
  // Glass body: outer bowl → cylinder → rim → inner wall → inner bowl.
  const body=[...capArc(0,R,R,-Math.PI/2,0,28),[R,top,1,0],[R,top,0,1],[R-W,top,0,1],[R-W,top,-1,0],[R-W,R,-1,0],...capArc(0,R,R-W,0,-Math.PI/2,28,true)];
  // Silver collar on the glass rim — the lower lip of the seam.
  const y0=top-.012,y1=CAP_SEAM-CAP_GAP,Ro=R+.006,Ri=R-W-.004;
  const collar=[[Ri,y0,0,-1],[Ro,y0,0,-1],[Ro,y0,1,0],[Ro,y1,1,0],[Ro,y1,0,1],[Ri,y1,0,1],[Ri,y1,-1,0],[Ri,y0,-1,0]];
  // Lid: closed metal shell (outer, dome, inner) so it reads as solid once lifted.
  const b=CAP_SEAM+CAP_GAP,c=CAP_SEAM+CAP_CYL;
  const lid=[[Ri,b,0,-1],[Ro,b,0,-1],[Ro,b,1,0],[Ro,b+.022,1,0],[R,b+.03,1,0],[R,c,1,0],...capArc(0,c,R,0,Math.PI/2,30),...capArc(0,c,R-W*1.6,Math.PI/2,0,30,true),[R-W*1.6,c,-1,0],[Ri,b+.01,-1,0],[Ri,b,-1,0]];
  return {body,collar,lid};
}

const capHashString=t=>{let h=2166136261;for(const ch of String(t)){h^=ch.codePointAt(0);h=Math.imul(h,16777619);}return h>>>0;};
function capRandom(seed){let s=seed>>>0||1;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
const CAP_PHASE_COLOR={birth:[1,.9,.7],rising:[1,.83,.55],peak:[1,.95,.82],declining:[.86,.62,.4],faded:[.74,.7,.64],settled:[.74,.8,.86],user:[.84,.96,.93]};
const CAP_PHASE_GLOW={birth:.8,rising:1,peak:1.25,declining:.65,faded:.42,settled:.7,user:1.35};
const CAP_PHASE_VITALITY={birth:.55,rising:.8,peak:1,declining:.45,faded:.06,settled:.68,user:1};

const capEnv=`
vec3 env(vec3 d){
 vec3 c=mix(vec3(.016,.018,.018),vec3(.05,.05,.048),smoothstep(-.1,.9,d.y));
 c=mix(vec3(.17,.14,.1),c,smoothstep(-.32,.04,d.y));
 vec3 L=normalize(vec3(-.8,.55,-.45));float k=max(dot(d,L),0.);
 c+=vec3(1.,.92,.78)*(pow(k,120.)*6.+pow(k,10.)*.16);
 float strip=exp(-pow((d.x*.85+d.z*.35)*6.,2.))*smoothstep(.3,.95,d.y);c+=vec3(.72,.76,.8)*strip*.5;
 c+=vec3(.45,.5,.56)*pow(max(dot(d,normalize(vec3(.6,.25,.75))),0.),24.)*.5;
 return c;}
float capHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
`;
const capMeshVertex=`#version 300 es
precision highp float;
in vec3 aPosition;in vec3 aNormal;
uniform mat4 uModel,uView,uProjection;
out vec3 vWorld;out vec3 vNormal;out vec3 vLocal;out vec3 vTangent;
void main(){vec4 w=uModel*vec4(aPosition,1.);vWorld=w.xyz;vNormal=mat3(uModel)*aNormal;vLocal=aPosition;
 vTangent=mat3(uModel)*normalize(vec3(-aPosition.z,0.,aPosition.x)+vec3(1e-5,0.,0.));gl_Position=uProjection*uView*w;}
`;
const capMetalFragment=`#version 300 es
precision highp float;
${capEnv}
in vec3 vWorld;in vec3 vNormal;in vec3 vLocal;in vec3 vTangent;
uniform vec3 uEye;uniform float uGlow;uniform vec3 uGlowAt;
out vec4 color;
void main(){vec3 n=normalize(vNormal);if(!gl_FrontFacing)n=-n;vec3 v=normalize(uEye-vWorld);
 float brushed=capHash(vec2(floor(vLocal.y*1400.),3.));
 vec3 r=reflect(-v,n);vec3 e=mix(env(r),env(normalize(n+vec3(0.,.25,0.)))*.8,.42);
 float f=.72+.28*pow(1.-max(dot(n,v),0.),5.);
 vec3 L=normalize(vec3(-.8,.55,-.45)),h=normalize(L+v),t=normalize(vTangent);
 float th=dot(t,h),aniso=pow(sqrt(max(0.,1.-th*th)),260.)*max(dot(n,L)+.25,0.);
 vec3 silver=vec3(.8,.805,.81);
 float sky=.5+.5*n.y;
 vec3 c=silver*e*f*1.7*(.9+.2*brushed)+vec3(1.,.95,.86)*aniso*.9+silver*(max(dot(n,L),0.)*.14+.085*sky+.035);
 float engraved=1.-.55*exp(-pow((vLocal.y-1.31)/.0016,2.))-.55*exp(-pow((vLocal.y-1.33)/.0016,2.));c*=engraved;
 float inside=gl_FrontFacing?0.:1.;
 float gw=uGlow*exp(-pow(length(vWorld-uGlowAt)/.9,2.));
 c=mix(c,c*.22+vec3(1.,.8,.55)*gw*.5,inside)+vec3(1.,.82,.56)*gw*.12*(1.-inside);
 c=c/(1.+c*.55);c=pow(max(c,vec3(0.)),vec3(.86));color=vec4(c,1.);}
`;
const capGlassFragment=`#version 300 es
precision highp float;
${capEnv}
in vec3 vWorld;in vec3 vNormal;in vec3 vLocal;in vec3 vTangent;
uniform vec3 uEye;uniform float uGlow,uSeam,uTime;
out vec4 color;
void main(){vec3 n=normalize(vNormal);bool front=gl_FrontFacing;if(!front)n=-n;vec3 v=normalize(uEye-vWorld);
 float ndv=max(dot(n,v),0.),fres=.04+.96*pow(1.-ndv,5.);
 float frost=capHash(floor(vWorld.xy*900.)+floor(vWorld.z*900.));
 vec3 L=normalize(vec3(-.8,.55,-.45)),h=normalize(L+v);
 float spec=pow(max(dot(n,h),0.),280.)*3.2+pow(max(dot(n,h),0.),40.)*.06;
 vec3 refl=env(reflect(-v,n));
 float inner=uGlow*exp(-pow((vLocal.y-.42)/.42,2.));
 float seam=uSeam*exp(-pow((vLocal.y-(${(CAP_SEAM-.06).toFixed(3)}))/.03,2.));
 float edge=pow(1.-ndv,2.6);
 vec3 c=refl*fres*1.5+vec3(1.)*spec+vec3(.55,.6,.6)*edge*.12+vec3(1.,.8,.52)*(inner*.08+seam*.9)+vec3(.6,.62,.6)*(frost-.5)*.012;
 float a=clamp(.055+fres*.6+edge*.16+spec*.5+inner*.05,0.,.9)*(front?1.:.6);
 c=pow(max(c,vec3(0.)),vec3(.9));color=vec4(c,a);}
`;
// Instanced impostor spheres (core) and soft halos (additive).
const capSphereVertex=`#version 300 es
precision highp float;
in vec2 aCorner;in vec4 aSphere;in vec4 aLook;
uniform mat4 uView,uProjection;uniform float uScale;
out vec2 vCorner;out vec3 vColor;out float vGlow;
void main(){vec4 c=uView*vec4(aSphere.xyz,1.);vec3 p=c.xyz+vec3(aCorner*aSphere.w*uScale,0.);
 vCorner=aCorner;vColor=aLook.rgb;vGlow=aLook.a;gl_Position=uProjection*vec4(p,1.);}
`;
const capSphereFragment=`#version 300 es
precision highp float;
in vec2 vCorner;in vec3 vColor;in float vGlow;
uniform float uHalo;
out vec4 color;
void main(){float d2=dot(vCorner,vCorner);
 if(uHalo>.5){if(d2>1.)discard;float win=1.-smoothstep(.45,1.,d2);float a=(exp(-d2*9.)*.5+exp(-d2*3.)*.07)*vGlow*win;color=vec4(vColor*a,0.);return;}
 if(d2>1.)discard;vec3 n=vec3(vCorner,sqrt(1.-d2));vec3 l=normalize(vec3(-.45,.6,.65));
 float diff=max(dot(n,l),0.),spec=pow(max(dot(reflect(-l,n),vec3(0.,0.,1.)),0.),40.),rim=pow(1.-n.z,2.);
 float core=pow(n.z,3.);
 vec3 c=vColor*(.08+diff*.42)+vColor*vGlow*(.18+core*.62)+vec3(1.)*spec*.5+vec3(.95,.97,1.)*rim*.32*(.4+.6*vGlow);
 c=c/(1.+c*.35);color=vec4(pow(c,vec3(.88)),1.);}
`;
const capLineVertex=`#version 300 es
precision highp float;in vec4 aPosition;uniform mat4 uView,uProjection;out float vAlpha;
void main(){vAlpha=aPosition.w;gl_Position=uProjection*uView*vec4(aPosition.xyz,1.);}
`;
const capLineFragment=`#version 300 es
precision highp float;in float vAlpha;out vec4 color;void main(){color=vec4(vec3(.92,.84,.66)*vAlpha,0.);}
`;
const capDustVertex=`#version 300 es
precision highp float;in vec4 aPosition;uniform mat4 uView,uProjection;uniform float uTime,uDpr,uAmount;uniform vec3 uCenter;
out float vAlpha;
void main(){float s=aPosition.w;vec3 p=uCenter+aPosition.xyz+vec3(sin(uTime*.07+s*40.)*.35,mod(uTime*(.03+s*.05)+s*7.,4.)-1.,cos(uTime*.05+s*21.)*.35);
 vec4 mv=uView*vec4(p,1.);gl_Position=uProjection*mv;gl_PointSize=clamp((1.+s)*uDpr*9./(-mv.z),.6,2.6);
 float life=fract(uTime*(.03+s*.05)/4.+s*7./4.);vAlpha=uAmount*(.15+s*.35)*sin(life*3.14159);}
`;
const capDustFragment=`#version 300 es
precision highp float;in float vAlpha;out vec4 color;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;float a=(1.-smoothstep(.1,.5,d))*vAlpha;color=vec4(vec3(.85,.76,.58)*a,0.);}
`;

export class TimeCapsule {
  constructor(gl,{field,anchor=[3.05,-1.55],reduced=false}={}){
    this.gl=gl;this.field=field;this.anchor=anchor;this.reduced=reduced;
    this.t=0;this.direction=-1;this.phase=capsuleTimeline(0);this.ground=field?field.sample(anchor[0],anchor[1])-.12:0;
    this.hover=-1;this.pinned=-1;this.words=[];this.count=0;this.idle=0;
    const compile=(vs,fs)=>{const p=gl.createProgram();for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('capsule shader: '+gl.getShaderInfoLog(s));gl.attachShader(p,s);gl.deleteShader(s);}gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
      const u={};const total=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);for(let i=0;i<total;i++){const name=gl.getActiveUniform(p,i).name;u[name]=gl.getUniformLocation(p,name);}return {p,u};};
    this.metal=compile(capMeshVertex,capMetalFragment);this.glass=compile(capMeshVertex,capGlassFragment);
    this.sphere=compile(capSphereVertex,capSphereFragment);this.line=compile(capLineVertex,capLineFragment);this.dust=compile(capDustVertex,capDustFragment);
    const profiles=capProfiles();
    this.bodyMesh=this.mesh(this.glass.p,capLathe(profiles.body));this.collarMesh=this.mesh(this.metal.p,capLathe(profiles.collar));this.lidMesh=this.mesh(this.metal.p,capLathe(profiles.lid));
    // Billboard quad + per-instance buffer (x,y,z,radius,r,g,b,glow).
    this.sphereVAO=gl.createVertexArray();gl.bindVertexArray(this.sphereVAO);
    const quad=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    let a=gl.getAttribLocation(this.sphere.p,'aCorner');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
    this.instanceBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.instanceBuffer);
    for(const [name,offset] of [['aSphere',0],['aLook',16]]){a=gl.getAttribLocation(this.sphere.p,name);gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,4,gl.FLOAT,false,32,offset);gl.vertexAttribDivisor(a,1);}
    this.extraBuffer=gl.createBuffer();this.extraVAO=gl.createVertexArray();gl.bindVertexArray(this.extraVAO);gl.bindBuffer(gl.ARRAY_BUFFER,quad);
    a=gl.getAttribLocation(this.sphere.p,'aCorner');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ARRAY_BUFFER,this.extraBuffer);
    for(const [name,offset] of [['aSphere',0],['aLook',16]]){a=gl.getAttribLocation(this.sphere.p,name);gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,4,gl.FLOAT,false,32,offset);gl.vertexAttribDivisor(a,1);}
    this.lineVAO=gl.createVertexArray();gl.bindVertexArray(this.lineVAO);this.lineBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.lineBuffer);
    a=gl.getAttribLocation(this.line.p,'aPosition');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,4,gl.FLOAT,false,0,0);
    const rand=capRandom(77),dust=new Float32Array(900*4);for(let i=0;i<900;i++)dust.set([(rand()-.5)*9,rand()*3.4,(rand()-.5)*5,rand()],i*4);
    this.dustVAO=gl.createVertexArray();gl.bindVertexArray(this.dustVAO);const db=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,db);gl.bufferData(gl.ARRAY_BUFFER,dust,gl.STATIC_DRAW);
    a=gl.getAttribLocation(this.dust.p,'aPosition');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,4,gl.FLOAT,false,0,0);gl.bindVertexArray(null);
    this.setWords([]);
  }
  mesh(program,{pos,nor,idx}){const gl=this.gl,vao=gl.createVertexArray();gl.bindVertexArray(vao);
    for(const [name,data] of [['aPosition',pos],['aNormal',nor]]){const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);const a=gl.getAttribLocation(program,name);if(a>=0){gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,3,gl.FLOAT,false,0,0);}}
    const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,idx,gl.STATIC_DRAW);gl.bindVertexArray(null);return {vao,count:idx.length};}

  // Words → constellation. Without data the spheres stay anonymous (no invented values).
  setWords(words){
    this.words=words.slice(0,140);const hasData=this.words.length>0,n=hasData?this.words.length:34;this.count=n;this.hasData=hasData;
    const rand=capRandom(2026),home=[],star=[],look=[];
    // Inside: a loose constellation in the lower glass body (Poisson-ish rejection).
    for(let i=0;i<n;i++){let best=null,bestD=-1;for(let tries=0;tries<24;tries++){const ang=rand()*Math.PI*2,rad=Math.sqrt(rand())*(CAP_R-.085),y=.13+rand()*(CAP_SEAM-.26);const p=[Math.cos(ang)*rad,y,Math.sin(ang)*rad];let d=9;for(const q of home)d=Math.min(d,Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]));if(d>bestD){bestD=d;best=p;}}home.push(best);}
    const years=this.words.map(w=>w.born).filter(Number.isFinite),minY=Math.min(...years),maxY=Math.max(...years);
    // Peak intensity rank (log-scaled data differ wildly between words) adds vertical breathing room.
    const peaks=this.words.map(w=>Number.isFinite(w.intensity)&&w.intensity>0?Math.log(w.intensity):null),sorted=peaks.filter(v=>v!==null).sort((a,b)=>a-b);
    const rank=v=>v===null||sorted.length<2||sorted[0]===sorted[sorted.length-1]?null:sorted.indexOf(v)/(sorted.length-1);
    for(let i=0;i<n;i++){
      const w=this.words[i],phase=w?.phase??null,wr=w?capRandom(capHashString(w.id+w.term)):rand,seed=wr();
      const vitality=w?(w.vitality??CAP_PHASE_VITALITY[phase]??.5):.25+wr()*.7;
      const order=w&&Number.isFinite(w.born)&&maxY>minY?(w.born-minY)/(maxY-minY):(i+.5)/n;
      // Time runs left→right; living words float high, fading words sink back toward the sand.
      const lift=rank(w?peaks[i]:null)??wr();
      const x=(order-.5)*5.7+(wr()-.5)*.5,y=1.2+(capClamp(vitality)*.6+lift*.4)*2.7+(wr()-.5)*.25,z=(wr()-.5)*2.6;
      star.push([x,y,z]);
      look.push({color:w?(CAP_PHASE_COLOR[phase]??[.95,.9,.8]):[.95,.9,.8],glow:w?(CAP_PHASE_GLOW[phase]??.7):.55+wr()*.4,size:w?.055+.05*capClamp(vitality):.05+wr()*.04,seed,delay:wr()*.42});
    }
    for(let k=0;k<40;k++)for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){const a=star[i],b=star[j],d=Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);if(d<.42){const push=(.42-d)*.5/(d+1e-4);for(const c of [0,2]){const m=(a[c]-b[c])*push;a[c]+=m;b[c]-=m;}}}
    // Constellation lines: nearest neighbours in the released layout.
    const edges=new Set();for(let i=0;i<n;i++){const near=star.map((p,j)=>[j,Math.hypot(p[0]-star[i][0],p[1]-star[i][1],p[2]-star[i][2])]).filter(([j])=>j!==i).sort((a,b)=>a[1]-b[1]).slice(0,2);for(const [j,d] of near)if(d<1.35)edges.add(i<j?i+'-'+j:j+'-'+i);}
    this.edges=[...edges].map(e=>e.split('-').map(Number));this.home=home;this.star=star;this.look=look;
    this.positions=Array.from({length:n},()=>[0,0,0]);this.radii=new Float32Array(n);this.instances=new Float32Array(n*8);this.lines=new Float32Array(this.edges.length*8);
    this.order=[...Array(n).keys()].sort((a,b)=>star[a][0]-star[b][0]);
  }
  get engaged(){return this.t>0||this.direction>0;}
  get exploring(){return this.direction>0&&this.t>=CAPSULE_LENGTH-.05;}
  get opening(){return this.direction>0&&!this.exploring;}
  get closing(){return this.direction<0&&this.t>0;}
  open(){this.direction=1;}
  close(){this.direction=-1;this.hover=-1;this.pinned=-1;}
  toggle(){this.direction>0?this.close():this.open();}
  get selected(){return this.pinned>=0?this.pinned:this.hover;}
  base(){return [this.anchor[0],this.ground,this.anchor[1]];}
  center(){const b=this.base();return [b[0]-2.05,b[1],b[2]+.3];}

  update(dt,elapsed){
    const speed=this.reduced?3.2:this.direction>0?1:1.15;
    this.t=capClamp(this.t+dt*speed*this.direction,0,CAPSULE_LENGTH);this.phase=capsuleTimeline(this.t);this.elapsed=elapsed;
    // The capsule rests in the sand and follows the terrain if the sand is reshaped beneath it.
    if(this.field){const target=this.field.sample(this.anchor[0],this.anchor[1])-.12;this.ground+=(target-this.ground)*Math.min(1,dt*1.5);}
    const {open,spread}=this.phase,b=this.base(),c=this.center(),drift=this.reduced?0:1,sel=this.selected;
    for(let i=0;i<this.count;i++){
      const L=this.look[i],h=this.home[i],s=this.star[i];
      const local=capSmooth((spread-L.delay)/.58);
      const hover=open*.035*Math.sin(elapsed*.9+L.seed*20)*drift;
      const p0=[b[0]+h[0],b[1]+h[1]+hover+open*.05,b[2]+h[2]];
      const p3=[c[0]+s[0]+Math.sin(elapsed*.21+L.seed*9)*.05*drift,c[1]+s[1]+Math.sin(elapsed*.33+L.seed*13)*.06*drift,c[2]+s[2]+Math.cos(elapsed*.17+L.seed*7)*.05*drift];
      const p1=[p0[0],p0[1]+1.5+L.seed*.7,p0[2]],p2=[p3[0]*.5+p1[0]*.5,Math.max(p1[1],p3[1])+.45,p3[2]*.5+p1[2]*.5];
      const u=local,iu=1-u,w0=iu*iu*iu,w1=3*iu*iu*u,w2=3*iu*u*u,w3=u*u*u;
      const p=this.positions[i];for(let k=0;k<3;k++)p[k]=w0*p0[k]+w1*p1[k]+w2*p2[k]+w3*p3[k];
      const focus=i===sel?1:0;
      const radius=(.022+(L.size-.022)*local)*(1+focus*.55);this.radii[i]=radius;
      const twinkle=1+.12*Math.sin(elapsed*(1.3+L.seed)+L.seed*30)*drift;
      const glow=(L.glow*(.35+.65*Math.max(open*.7,local))*twinkle+focus*.6)*(sel>=0&&!focus?.55:1);
      this.instances.set([p[0],p[1],p[2],radius,...L.color,glow],i*8);
    }
    const lineAlpha=.03+.2*capSmooth((spread-.55)/.45);
    this.edges.forEach(([i,j],e)=>{const a=this.positions[i],q=this.positions[j],hi=(i===sel||j===sel)?2.4:sel>=0?.5:1;const al=lineAlpha*hi*(open>.01?1:.6);this.lines.set([...a,al,...q,al],e*8);});
  }
  // Camera path: slow arc toward the capsule, then a dolly back to frame the released constellation.
  camera(eye,target,parallax=[0,0]){
    const {view:v,spread:s}=this.phase;if(v<=0)return {eye,target};
    const b=this.base(),c=this.center(),pull=capInOut(s*1.15);
    const closeEye=[b[0]-.75,b[1]+1.7,b[2]+3.7],closeTarget=[b[0]+.1,b[1]+1.08,b[2]];
    const wideEye=[c[0]+.35,c[1]+2.75,c[2]+7.3],wideTarget=[c[0]+.05,c[1]+1.85,c[2]-.4];
    let e=capMix(eye,closeEye,v);e[1]+=Math.sin(Math.PI*v)*1.1;e[0]-=Math.sin(Math.PI*v)*.6;
    let t=capMix(target,closeTarget,capSmooth(v*1.08));
    e=capMix(e,wideEye,pull);t=capMix(t,wideTarget,pull);
    const sway=this.reduced?0:v;const time=this.elapsed||0;
    e[0]+=(Math.sin(time*.07)*.35+parallax[0]*.45)*sway;e[1]+=(Math.sin(time*.05)*.12+parallax[1]*.25)*sway;
    return {eye:e,target:t};
  }
  lidMatrix(){
    const {open}=this.phase,b=this.base();
    const twist=capSmooth(open/.28),lift=capSmooth((open-.18)/.82),bob=this.reduced?0:Math.sin((this.elapsed||0)*.6)*.025*lift;
    // Unscrew a quarter turn, then lift up and away, tipping outward.
    let m=capTranslate(b[0]+lift*.9,b[1]+lift*.72+bob,b[2]-lift*.3);
    m=capMul(m,capTranslate(0,CAP_SEAM,0));m=capMul(m,capRotZ(-lift*.62));m=capMul(m,capRotX(lift*.12));m=capMul(m,capTranslate(0,-CAP_SEAM,0));
    return capMul(m,capRotY(twist*.9+lift*.4));
  }
  shadowUniforms(){const {open,spread}=this.phase,b=this.base(),c=this.center();
    return {capsule:[b[0],b[2],1.75-open*.8,.62],glow:[c[0]+.4,c[2]-.3,2.6,.11*capSmooth(spread*1.3)]};}
  glowCenter(){const b=this.base();return [b[0],b[1]+.45,b[2]];}

  drawMesh(prog,mesh,model,V,P,eye,extra){const gl=this.gl;gl.useProgram(prog.p);gl.uniformMatrix4fv(prog.u.uModel,false,model);gl.uniformMatrix4fv(prog.u.uView,false,V);gl.uniformMatrix4fv(prog.u.uProjection,false,P);gl.uniform3fv(prog.u.uEye,eye);extra?.();gl.bindVertexArray(mesh.vao);gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0);}
  drawOpaque(V,P,eye){
    const gl=this.gl,b=this.base(),{open}=this.phase,glow=.25+open*.9;
    const metalExtra=()=>{gl.uniform1f(this.metal.u.uGlow,glow);gl.uniform3fv(this.metal.u.uGlowAt,this.glowCenter());};
    gl.disable(gl.CULL_FACE);
    this.drawMesh(this.metal,this.collarMesh,capTranslate(...b),V,P,eye,metalExtra);
    this.drawMesh(this.metal,this.lidMesh,this.lidMatrix(),V,P,eye,metalExtra);
    gl.useProgram(this.sphere.p);gl.uniformMatrix4fv(this.sphere.u.uView,false,V);gl.uniformMatrix4fv(this.sphere.u.uProjection,false,P);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.instanceBuffer);gl.bufferData(gl.ARRAY_BUFFER,this.instances,gl.DYNAMIC_DRAW);
    gl.uniform1f(this.sphere.u.uScale,1);gl.uniform1f(this.sphere.u.uHalo,0);gl.bindVertexArray(this.sphereVAO);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,this.count);gl.bindVertexArray(null);
  }
  drawTransparent(V,P,eye,{time=0,dpr=1}={}){
    const gl=this.gl,b=this.base(),{open,view:v,spread}=this.phase;
    gl.enable(gl.BLEND);gl.depthMask(false);
    // Glass: premultiplied; far faces first, then near faces.
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.enable(gl.CULL_FACE);
    const glassExtra=()=>{gl.uniform1f(this.glass.u.uGlow,.35+open*.9);gl.uniform1f(this.glass.u.uSeam,Math.sin(Math.PI*capClamp(open/.35))*.9+.05*(1-open));};
    for(const face of [gl.FRONT,gl.BACK]){gl.cullFace(face);this.drawMesh(this.glass,this.bodyMesh,capTranslate(...b),V,P,eye,glassExtra);}
    gl.disable(gl.CULL_FACE);
    // Additive light: halos, constellation lines, drifting dust.
    gl.blendFunc(gl.ONE,gl.ONE);
    gl.useProgram(this.sphere.p);gl.uniform1f(this.sphere.u.uScale,7.);gl.uniform1f(this.sphere.u.uHalo,1);gl.bindVertexArray(this.sphereVAO);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,this.count);
    if(open>.02&&this.edges.length){gl.useProgram(this.line.p);gl.uniformMatrix4fv(this.line.u.uView,false,V);gl.uniformMatrix4fv(this.line.u.uProjection,false,P);gl.bindVertexArray(this.lineVAO);gl.bindBuffer(gl.ARRAY_BUFFER,this.lineBuffer);gl.bufferData(gl.ARRAY_BUFFER,this.lines,gl.DYNAMIC_DRAW);gl.drawArrays(gl.LINES,0,this.edges.length*2);}
    if(v>.01){gl.useProgram(this.dust.p);gl.uniformMatrix4fv(this.dust.u.uView,false,V);gl.uniformMatrix4fv(this.dust.u.uProjection,false,P);gl.uniform1f(this.dust.u.uTime,time);gl.uniform1f(this.dust.u.uDpr,dpr);gl.uniform1f(this.dust.u.uAmount,v*(.5+.5*spread));gl.uniform3fv(this.dust.u.uCenter,this.center());gl.bindVertexArray(this.dustVAO);gl.drawArrays(gl.POINTS,0,900);}
    gl.bindVertexArray(null);gl.depthMask(true);gl.disable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  }
  // ── Visitor capsules: small copies of the same meshes. m = {x,y,z,open,seal,glow}
  miniModels(m){const base=capMul(capTranslate(m.x,m.y,m.z),capScale(MINI_SCALE)),lift=capSmooth(m.open??0);
    return {base,lid:capMul(base,capMul(capTranslate(0,lift*1.05,0),capRotY(lift*.7+(m.twist??0))))};}
  drawMinisOpaque(V,P,eye,minis){const gl=this.gl;gl.disable(gl.CULL_FACE);
    for(const m of minis){const {base,lid}=this.miniModels(m),extra=()=>{gl.uniform1f(this.metal.u.uGlow,m.glow??.3);gl.uniform3fv(this.metal.u.uGlowAt,[m.x,m.y+.14,m.z]);};
      this.drawMesh(this.metal,this.collarMesh,base,V,P,eye,extra);this.drawMesh(this.metal,this.lidMesh,lid,V,P,eye,extra);}}
  drawMinisGlass(V,P,eye,minis){if(!minis.length)return;const gl=this.gl;gl.enable(gl.BLEND);gl.depthMask(false);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.enable(gl.CULL_FACE);
    for(const m of minis){const {base}=this.miniModels(m),extra=()=>{gl.uniform1f(this.glass.u.uGlow,m.glow??.3);gl.uniform1f(this.glass.u.uSeam,m.seal??0);};
      for(const face of [gl.FRONT,gl.BACK]){gl.cullFace(face);this.drawMesh(this.glass,this.bodyMesh,base,V,P,eye,extra);}}
    gl.disable(gl.CULL_FACE);gl.depthMask(true);gl.disable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);}
  // Extra light spheres: list of [x,y,z,radius,r,g,b,glow]. core=false draws only a soft halo.
  drawLights(V,P,lights,{core=true,halo=true,through=false}={}){
    if(!lights.length)return;const gl=this.gl;gl.useProgram(this.sphere.p);gl.uniformMatrix4fv(this.sphere.u.uView,false,V);gl.uniformMatrix4fv(this.sphere.u.uProjection,false,P);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.extraBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(lights.flat()),gl.DYNAMIC_DRAW);gl.bindVertexArray(this.extraVAO);
    if(core){gl.uniform1f(this.sphere.u.uScale,1);gl.uniform1f(this.sphere.u.uHalo,0);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,lights.length);}
    if(halo){if(through)gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.depthMask(false);gl.blendFunc(gl.ONE,gl.ONE);gl.uniform1f(this.sphere.u.uScale,7.);gl.uniform1f(this.sphere.u.uHalo,1);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,lights.length);
      gl.depthMask(true);gl.disable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.enable(gl.DEPTH_TEST);}
    gl.bindVertexArray(null);}
  // Screen-space picking of released spheres. vp = projection×view.
  pick(vp,ndcX,ndcY,aspect){
    if(this.phase.spread<.85)return -1;let best=-1,bestD=Infinity;
    for(let i=0;i<this.count;i++){const s=capProject(vp,this.positions[i]);if(!s)continue;const d=Math.hypot((s[0]-ndcX)*aspect,s[1]-ndcY),limit=Math.max(.045,this.radii[i]*3.2/s[2]);if(d<limit&&d<bestD){best=i;bestD=d;}}
    return best;
  }
  // Is a screen point over the closed capsule? (click-to-open in the sand view)
  hits(vp,ndcX,ndcY,aspect){const b=this.base();const lo=capProject(vp,[b[0],b[1]+.1,b[2]]),hi=capProject(vp,[b[0],b[1]+1.7,b[2]]),side=capProject(vp,[b[0]+CAP_R,b[1]+.9,b[2]]),mid=capProject(vp,[b[0],b[1]+.9,b[2]]);
    if(!lo||!hi||!side||!mid)return false;const half=Math.abs(side[0]-mid[0])*1.5+.01;return Math.abs(ndcX-mid[0])<half&&ndcY>lo[1]-.02&&ndcY<hi[1]+.02;}
  step(delta){const n=this.count;if(!n)return;const at=this.order.indexOf(this.selected);this.pinned=this.order[((at<0?(delta>0?-1:0):at)+delta+n)%n];}
  info(i){const w=this.words[i];if(!w)return null;return {term:w.term,phase:w.phase?PHASE_LABEL[w.phase]:null,derived:w.phaseDerived,born:w.born,peakYear:w.peakYear,deathYear:w.deathYear??null,deathPredicted:!!w.deathPredicted,raw:w.source==='raw',plantedAt:w.plantedAt??null,meaning:w.meaning,handwriting:w.handwriting,series:w.series.map(p=>p.value)};}
}
