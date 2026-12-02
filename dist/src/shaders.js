export const openingGroundGLSL = `
float openingGround(vec2 p,float natural,float time){
  float spread=smoothstep(23.5,28.,time);
  float settle=smoothstep(23.6,29.4,time);
  float deposits=0.;
  // Where 멘붕 and 짱 sink at the end of the opening (see BURIAL in opening.js).
  vec2 graves[2]=vec2[2](vec2(-1.85,.25),vec2(1.65,1.5));
  vec2 graveTimes=vec2(25.8,26.2);
  for(int i=0;i<2;i++){
    vec2 d=(p-graves[i])*vec2(1.9,2.9);
    deposits+=exp(-dot(d,d))*.16*smoothstep(graveTimes[i],graveTimes[i]+2.2,time);
  }
  // The dune in the lower bulb, grown by the thread of falling words; at dawn it spreads into the ground.
  deposits+=exp(-dot(p*vec2(.82,1.02),p*vec2(.82,1.02)))*.62*smoothstep(12.,24.,time)*(1.-smoothstep(24.6,28.6,time));
  float crest=.23*exp(-dot(p*vec2(.32,.76),p*vec2(.32,.76)));
  float ripples=.046*sin(length(p*vec2(.9,1.35))*7.5-time*2.0);
  return mix(-.24,natural,spread)+(deposits+(crest+ripples)*spread)*(1.-settle);
}
`;

const common=`
precision highp float;
uniform sampler2D uHeight;
uniform float uGrid;
vec2 sandAt(vec2 p){return texture(uHeight,clamp((p/14.+.5)*(1.-1./uGrid)+.5/uGrid,vec2(.5/uGrid),vec2(1.-.5/uGrid))).rg;}
float heightAt(vec2 p){return sandAt(p).r;}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
float edge(vec2 p){return 1.-smoothstep(.68,1.,length(p/vec2(6.6,5.5)));}
`;
export const surfaceVertex=`#version 300 es
${common}
in vec2 aPosition;
uniform mat4 uView,uProjection;
uniform float uOpening;
${openingGroundGLSL}
float surfaceHeight(vec2 p){ return uOpening<0.?heightAt(p):openingGround(p,heightAt(p),uOpening); }
out vec3 vPosition;out vec3 vNormal;
void main(){vec2 p=aPosition;float e=14./(uGrid-1.);float h=surfaceHeight(p);vPosition=vec3(p.x,h,p.y);vNormal=normalize(vec3(surfaceHeight(p-vec2(e,0))-surfaceHeight(p+vec2(e,0)),2.*e,surfaceHeight(p-vec2(0,e))-surfaceHeight(p+vec2(0,e))));gl_Position=uProjection*uView*vec4(vPosition,1.);}
`;
export const surfaceFragment=`#version 300 es
${common}
in vec3 vPosition;in vec3 vNormal;
uniform vec3 uEye;uniform vec2 uBrush;uniform float uRadius,uActive;
uniform vec4 uCapsule,uCapsuleGlow;
uniform float uOpening;
// Look: 0 = the original night stage; 1 = day (sand to the horizon, low sun); 2 = dusk (dark, full frame).
uniform float uLook;uniform vec3 uHaze;
out vec4 color;
void main(){vec2 p=vPosition.xz;
 // dawn: 0 = the night stage, 1 = the chosen look (reached at the end of the opening).
 float dawn=uLook<.5?0.:uOpening<0.?1.:smoothstep(24.,29.6,uOpening);
 bool day=uLook>.5&&uLook<1.5;
 float wide=(1.-smoothstep(.8,1.,abs(p.x)/7.))*(1.-smoothstep(.62,1.,-p.y/7.))*(1.-smoothstep(.85,1.,p.y/7.));
 float mask=mix(edge(p),wide,dawn);if(mask<.002)discard;
 vec3 n=normalize(vNormal);float grains=hash(floor(p*470.));float micro=hash(floor(p*980.));
 n=normalize(n+vec3((grains-.5)*.19,0.,(micro-.5)*.19));
 vec3 l=normalize(mix(vec3(-.8,.55,-.45),day?vec3(-.86,.3,-.41):vec3(-.8,.55,-.45),dawn)),r=normalize(vec3(.5,.3,.8));
 float diffuse=max(0.,dot(n,l));float rim=max(0.,dot(n,r));
 float shadow=1.;for(int i=1;i<=6;i++){float t=float(i)*.2;float blocker=heightAt(p+l.xz*t)-vPosition.y-l.y*t;shadow*=1.-clamp(blocker*1.3,0.,.17);}
 float ao=clamp(.95+vPosition.y*.13,.65,1.);
 vec3 sand=mix(vec3(.31,.275,.21),vec3(.61,.55,.43),grains*.62+micro*.12);
 vec3 c=sand*(.18+diffuse*1.45*shadow+rim*.13)*ao;
 vec3 lookC=day?mix(vec3(.74,.64,.5),vec3(.95,.87,.72),grains*.6+micro*.14)*(.62+diffuse*.62*mix(1.,shadow,.7)+rim*.04)*ao
   :sand*(.3+diffuse*1.5*shadow+rim*.16)*ao*vec3(1.06,1.,.92);
 c=mix(c,lookC,uLook>.5?dawn:0.);
 vec3 hv=normalize(l+normalize(uEye-vPosition));float sparkle=pow(max(dot(n,hv),0.),60.)*step(.982,grains)*.26;
 c+=vec3(.76,.67,.45)*sparkle;
 if(uOpening<0.)c*=1.-sandAt(p).g*(.42+.13*micro);
 // Stage 4: soft cast shadow of the time capsule (light from -x,-z) and the warm pool of released light.
 vec2 cs=p-uCapsule.xy;float along=clamp(dot(cs,vec2(.872,.49)),0.,uCapsule.z);float cd=length(cs-vec2(.872,.49)*along);
 c*=1.-uCapsule.w*exp(-pow(cd/.36,2.))*(1.-.55*along/max(uCapsule.z,.001))-uCapsule.w*.35*exp(-pow(length(cs)/.5,2.));
 c+=vec3(.62,.5,.32)*uCapsuleGlow.w*exp(-pow(length(p-uCapsuleGlow.xy)/uCapsuleGlow.z,2.));
 float dist=length(p-uBrush);float ring=(1.-smoothstep(.012,.03,abs(dist-uRadius)))*uActive;
 c+=ring*vec3(.15,.135,.10);
 c=pow(max(c,vec3(0.)),vec3(.86));
 // Night ground fades into night; the chosen look fades into its own haze (a horizon, not a stage).
 vec3 rim2=mix(mix(vec3(.056,.062,.06),vec3(.42,.31,.24),smoothstep(0.,.55,dawn)),uHaze,smoothstep(.45,1.,dawn));
 c=mix(uOpening<0.?mix(vec3(.056,.062,.06),uHaze,dawn):rim2,c,mask);
 if(uOpening>=0.){
   float radius=length(p/vec2(6.6,5.5));
   float sandFront=mix(.08,1.38,smoothstep(24.3,28.6,uOpening));
   float exposed=(1.-smoothstep(sandFront-.29,sandFront,radius))*smoothstep(24.1,25.3,uOpening);
   float pools=0.;
   vec2 graves[2]=vec2[2](vec2(-1.85,.25),vec2(1.65,1.5));
   vec2 graveTimes=vec2(25.8,26.2);
   for(int i=0;i<2;i++){
     vec2 d=(p-graves[i])*vec2(1.25,1.9);
     pools=max(pools,exp(-dot(d,d))*.3*smoothstep(graveTimes[i],graveTimes[i]+2.,uOpening));
   }
   // Dawn: night blue → warm first light → the day's haze.
   float d=smoothstep(24.,29.6,uOpening)*step(.5,uLook);
   vec3 sky=mix(mix(vec3(.018,.024,.045),vec3(.42,.31,.24),smoothstep(0.,.55,d)),uHaze,smoothstep(.45,1.,d));
   c=mix(sky,c,max(exposed,pools));
   // A faint warm pool where 멘붕 and 짱 sank, so the eye keeps the place.
   for(int i=0;i<2;i++){
     vec2 d=(p-graves[i])*vec2(1.5,2.3);
     c+=vec3(.17,.12,.065)*exp(-dot(d,d))*smoothstep(graveTimes[i],graveTimes[i]+2.4,uOpening)*(1.-smoothstep(29.,30.,uOpening));
   }
 }
 color=vec4(c,1.);
}
`;
export const grainVertex=`#version 300 es
${common}
in vec3 aPosition;
uniform mat4 uView,uProjection;
uniform vec4 uBursts[12];
uniform vec2 uDirections[12];
uniform float uTime,uDpr;
uniform float uOpening;
out float vLight;out float vAlpha;
void main(){vec2 p=aPosition.xz;float seed=aPosition.y;float lift=0.;vec2 drift=vec2(0.);
 for(int i=0;i<12;i++){vec4 b=uBursts[i];float age=uTime-b.z;float d=length(p-b.xy);float affect=(1.-smoothstep(.1,1.1,d))*b.w;
 if(age>0.&&age<1.8&&affect>.01){float duration=.7+seed*.8;float t=age/duration;float flight=max(0.,4.*t*(1.-t));lift+=flight*affect*(.2+seed*.55);drift+=uDirections[i]*age*affect*.17+normalize(p-b.xy+vec2(.001))*.22*flight*affect;}}
 vec3 pos=vec3(p.x+drift.x,heightAt(p)+.012+lift,p.y+drift.y);
 vec4 mv=uView*vec4(pos,1.);gl_Position=uProjection*mv;
 gl_PointSize=clamp((1.+seed*.7)*uDpr*13./(-mv.z),.65,3.3);
 vLight=.48+seed*.52+lift*.13;vAlpha=edge(pos.xz)*(.32+seed*.5)*(uOpening<0.?1.:smoothstep(24.2,29.75,uOpening));
}
`;
export const grainFragment=`#version 300 es
precision highp float;in float vLight;in float vAlpha;out vec4 color;
void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;float a=(1.-smoothstep(.2,.5,d))*vAlpha;color=vec4(vec3(.71,.64,.49)*vLight,a);}
`;
