export const openingGroundGLSL = `
float openingGround(vec2 p,float natural,float time){
  float spread=smoothstep(23.5,28.,time);
  float settle=smoothstep(23.6,29.4,time);
  // The dune in the lower bulb, grown by the thread of falling words; at dawn it spreads into the ground.
  float deposits=exp(-dot(p*vec2(.82,1.02),p*vec2(.82,1.02)))*.62*smoothstep(12.,24.,time)*(1.-smoothstep(24.6,28.6,time));
  float crest=.23*exp(-dot(p*vec2(.32,.76),p*vec2(.32,.76)));
  float ripples=.046*sin(length(p*vec2(.9,1.35))*7.5-time*2.0);
  vec2 fromLeft=(p-vec2(-.96,.34))*vec2(2.7,3.6);
  vec2 fromRight=(p-vec2(.96,.11))*vec2(2.7,3.6);
  float left=.30*exp(-dot(fromLeft,fromLeft))*smoothstep(27.25,28.55,time)*(1.-smoothstep(29.2,30.75,time));
  float right=.30*exp(-dot(fromRight,fromRight))*smoothstep(27.8,29.1,time)*(1.-smoothstep(29.8,30.95,time));
  return mix(-.24,natural,spread)+(deposits+(crest+ripples)*spread)*(1.-settle)+left+right;
}
`;

const common=`
precision highp float;
uniform sampler2D uHeight;
uniform float uGrid;
vec2 sandAt(vec2 p){return texture(uHeight,clamp((p/14.+.5)*(1.-1./uGrid)+.5/uGrid,vec2(.5/uGrid),vec2(1.-.5/uGrid))).rg;}
float heightAt(vec2 p){
  float extent=max(abs(p.x),abs(p.y));
  if(extent<=7.)return sandAt(p).r;
  float envelope=smoothstep(7.,19.,extent)*(1.-smoothstep(46.,80.,extent));
  float dune=.85*sin(p.x*.23+p.y*.26+.6*sin(p.y*.14))
    +.46*cos(p.y*.44-p.x*.18)+.25*sin(p.x*.47+p.y*.36);
  float distant=.10+dune*envelope;
  return extent>=10.?distant:mix(sandAt(p).r,distant,smoothstep(7.,10.,extent));
}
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
uniform vec4 uFootprints[13];
uniform int uFootprintCount;
uniform float uOpening;
// Look: 0 = the original night stage; 1 = day (sand to the horizon, low sun); 2 = dusk (dark, full frame).
uniform float uLook,uWindTime;uniform vec3 uHaze;
out vec4 color;
void main(){vec2 p=vPosition.xz;
 // dawn: 0 = the night stage, 1 = the chosen look (reached at the end of the opening).
 float dawn=uLook<.5?0.:uOpening<0.?1.:smoothstep(24.,29.6,uOpening);
 bool day=uLook>.5&&uLook<1.5;
 float revealWorld=uOpening<0.?1.:smoothstep(25.4,30.78,uOpening);
 float mask=mix(edge(p),1.,revealWorld);
 if(mask<.002)discard;
 // Filter details against the pixel footprint so distant ripples do not shimmer.
 vec2 pixel=fwidth(p);
 float footprint=max(pixel.x,pixel.y);
 float grainDetail=1.-smoothstep(.002,.014,footprint);
 float grains=hash(floor(p*320.)),micro=hash(floor(p*680.));
 float furrow=dot(p,vec2(16.,32.))+1.7*sin(dot(p,vec2(1.8,-2.6)))+.65*sin(dot(p,vec2(7.,1.5)));
 float ribbon=sin(dot(p,vec2(3.5,6.))+sin(p.x*2.));
 float ripple=cos(furrow)+.36*cos(furrow*2.);
 float relief=(1.-smoothstep(.023,.081,footprint))*(.58+.42*ribbon);
 vec2 slope=vec2(.039,.074)*ripple*relief+(vec2(grains,micro)-.5)*.18*grainDetail;
 // Indentations use the same sand colour and lighting as the surrounding dune.
 float packedSand=0.;
 if(uFootprintCount>0&&abs(p.x)<1.35&&p.y>-.1&&p.y<2.05){
   for(int i=0;i<13;i++){
     if(i>=uFootprintCount)break;
     vec4 mark=uFootprints[i];
     vec2 delta=p-mark.xy;
     if(dot(delta,delta)>.025||mark.w<.005)continue;
     vec2 forward=vec2(cos(mark.z),sin(mark.z));
     vec2 side=vec2(-forward.y,forward.x);
     float along=dot(delta,forward)/.116;
     float across=dot(delta,side)/(.065+.010*clamp(along,-1.,1.));
     float distanceToRim=length(vec2(along,across))+(micro-.5)*.14;
     float bowl=1.-smoothstep(.36,1.12,distanceToRim);
     float wall=smoothstep(.29,.61,distanceToRim)*(1.-smoothstep(.77,1.15,distanceToRim));
     slope=mix(slope,slope*.33,mark.w*bowl);
     slope+=mark.w*wall*(forward*along*.21+side*across*.31);
     packedSand=max(packedSand,mark.w*bowl);
   }
 }
 vec3 n=normalize(vNormal-vec3(slope.x,0.,slope.y));
 vec3 l=normalize(mix(vec3(-.8,.55,-.45),day?vec3(-.86,.3,-.41):vec3(-.8,.55,-.45),dawn)),r=normalize(vec3(.5,.3,.8));
 float diffuse=max(0.,dot(n,l));float rim=max(0.,dot(n,r));
 float shadow=1.;for(int i=1;i<=6;i++){float t=float(i)*.2;float blocker=heightAt(p+l.xz*t)-vPosition.y-l.y*t;shadow*=1.-clamp(blocker*1.3,0.,.17);}
 float ao=clamp(.95+vPosition.y*.13,.65,1.);
 grains=mix(.5,grains,grainDetail);micro=mix(.5,micro,grainDetail);
 vec3 sand=mix(vec3(.31,.275,.21),vec3(.61,.55,.43),grains*.62+micro*.12);
 vec3 c=sand*(.18+diffuse*1.45*shadow+rim*.13)*ao;
 vec3 lookC=day?mix(vec3(.74,.64,.5),vec3(.95,.87,.72),grains*.6+micro*.14)*(.62+diffuse*.62*mix(1.,shadow,.7)+rim*.04)*ao
   :sand*(.3+diffuse*1.5*shadow+rim*.16)*ao*vec3(1.06,1.,.92);
 c=mix(c,lookC,uLook>.5?dawn:0.);
 c*=1.-packedSand*.29;
 vec3 hv=normalize(l+normalize(uEye-vPosition));float sparkle=pow(max(dot(n,hv),0.),60.)*step(.982,grains)*.26;
 float windSheet=.5+.5*sin(dot(p,vec2(1.65,4.5))+sin(p.x*2.1)-max(0.,uWindTime)*.85);
 c+=vec3(.76,.67,.45)*(sparkle+pow(windSheet,6.)*.024*relief*diffuse);
 if(uOpening<0.&&max(abs(p.x),abs(p.y))<7.)c*=1.-sandAt(p).g*(.42+.13*micro);
 // Stage 4: soft cast shadow of the time capsule (light from -x,-z) and the warm pool of released light.
 vec2 cs=p-uCapsule.xy;float along=clamp(dot(cs,vec2(.872,.49)),0.,uCapsule.z);float cd=length(cs-vec2(.872,.49)*along);
 c*=1.-uCapsule.w*exp(-pow(cd/.36,2.))*(1.-.55*along/max(uCapsule.z,.001))-uCapsule.w*.35*exp(-pow(length(cs)/.5,2.));
 c+=vec3(.62,.5,.32)*uCapsuleGlow.w*exp(-pow(length(p-uCapsuleGlow.xy)/uCapsuleGlow.z,2.));
 float dist=length(p-uBrush);float ring=(1.-smoothstep(.012,.03,abs(dist-uRadius)))*uActive;
 c+=ring*vec3(.15,.135,.10);
 c=pow(max(c,vec3(0.)),vec3(.86));
 // Night ground fades into night; the chosen look fades into its own haze (a horizon, not a stage).
 vec3 rim2=mix(mix(vec3(.056,.062,.06),vec3(.42,.31,.24),smoothstep(0.,.55,dawn)),uHaze,smoothstep(.45,1.,dawn));
 float range=length(uEye-vPosition);
 float distanceFog=1.-exp(-.026*pow(max(0.,range-8.),1.7));
 c=mix(c,mix(vec3(.056,.062,.06),uHaze,dawn),distanceFog*mix(.42,.83,dawn));
 vec3 horizon=uLook<.5?vec3(.043,.047,.046):uHaze;
 c=mix(c,horizon,smoothstep(19.,43.,range));
 c=mix(uOpening<0.?horizon:rim2,c,mask);
 if(uOpening>=0.){
   float radius=length(p/vec2(6.6,5.5));
   float reveal=smoothstep(25.8,29.45,uOpening);
   float sandFront=mix(.045,1.55,reveal);
   float exposed=(1.-smoothstep(max(0.,sandFront-.18),sandFront,radius))*smoothstep(25.55,26.15,uOpening);
   float advancingEdge=exp(-pow((radius-sandFront+.085)/.046,2.));
   float edgeLight=advancingEdge*smoothstep(25.8,26.2,uOpening)*(1.-smoothstep(28.3,29.25,uOpening));
   c+=vec3(.28,.16,.065)*edgeLight;
   // Dawn: night blue → warm first light → the day's haze.
   float d=smoothstep(24.,29.6,uOpening)*step(.5,uLook);
   vec3 sky=mix(mix(vec3(.018,.024,.045),vec3(.42,.31,.24),smoothstep(0.,.55,d)),uHaze,smoothstep(.45,1.,d));
   float landscape=smoothstep(28.45,30.78,uOpening);
   c=mix(sky,c,mix(exposed,1.,landscape));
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
uniform float uTime,uDpr,uWindTime;
uniform float uOpening;
out float vLight;out float vAlpha;out float vDawnLight;
${openingGroundGLSL}
void main(){vec2 p=aPosition.xz;float seed=aPosition.y;float lift=0.;vec2 drift=vec2(0.);
 for(int i=0;i<12;i++){vec4 b=uBursts[i];float age=uTime-b.z;float d=length(p-b.xy);float affect=(1.-smoothstep(.1,1.1,d))*b.w;
 if(age>0.&&age<1.8&&affect>.01){float duration=.7+seed*.8;float t=age/duration;float flight=max(0.,4.*t*(1.-t));lift+=flight*affect*(.2+seed*.55);drift+=uDirections[i]*age*affect*.17+normalize(p-b.xy+vec2(.001))*.22*flight*affect;}}
 // A small share of the existing grains travels near the ground.
 // Opacity drops at the ends of each flight to hide the wrapped motion.
 float airborne=step(.985,seed)*step(0.,uWindTime);
 float flight=fract(uWindTime*(.19+fract(seed*231.)*.13)+fract(seed*1297.));
 float envelope=smoothstep(0.,.2,flight)*(1.-smoothstep(.68,1.,flight));
 vec2 wind=vec2(.86,-.43);
 vec2 grainPosition=p+drift+airborne*(flight-.5)*wind*2.5;
 float floating=airborne*envelope*(.11+.29*fract(seed*471.));
 vec3 pos=vec3(grainPosition.x,heightAt(p)+.012+lift+floating,grainPosition.y);
 // A last group of grains falls beneath the neck, then rides the spreading dune.
 vDawnLight=0.;
 float landingAlpha=0.;
 bool isFalling=uOpening>=24.2&&uOpening<30.95&&seed>=.94;
 if(isFalling){
   bool lastShower=seed<.973;
   float side=fract(seed*541.)<.5?-1.:1.;
   vec2 mound=vec2(side*.96,side<0.?.34:.11);
   float seedPhase=fract(seed*1019.);
   float speed=fract(seed*743.);
   float delay=lastShower?26.03:24.25;
   float landingAge=uOpening-delay-seedPhase*(lastShower?1.38:1.15);
   float fallDuration=mix(1.05,1.65,speed);
   float fall=clamp(landingAge/fallDuration,0.,1.);
   float spread=smoothstep(fallDuration,fallDuration+1.22,landingAge);
   // Both deposits come from the same spill. Grains fan out only at ground level.
   vec2 landingPoint=lastShower
     ?mound*(.1*fall+.9*spread)+p*(.013+.021*fall+.044*spread)
     :p*(.018+.39*spread);
   float floor=openingGround(landingPoint,heightAt(landingPoint),uOpening);
   float arc=sin(spread*3.14159)*(.08+.25*speed);
   float drop=(1.-fall*fall)*mix(2.85,3.55,seedPhase);
   vec3 falling=vec3(landingPoint.x,floor+.025+drop+arc,landingPoint.y);
   pos=mix(falling,pos,smoothstep(29.8,30.95,uOpening));
   float sunlight=exp(-abs(dot(pos.xz,vec2(.85,.48))-(uOpening-26.3)*.46)*1.9);
   vDawnLight=.33+.54*sunlight;
   float settle=1.-smoothstep(fallDuration+.58,fallDuration+1.65,landingAge);
   landingAlpha=smoothstep(0.,.32,landingAge)*settle*(.22+.55*sunlight)*mix(.55,1.,speed);
 }
 vec4 mv=uView*vec4(pos,1.);gl_Position=uProjection*mv;
 gl_PointSize=clamp((1.+seed*.7+floating*.65)*uDpr*13./(-mv.z),.65,3.3);
 float distanceFade=1.-smoothstep(9.,21.,-mv.z)*.82;
 float density=mix(.24+seed*.46,envelope*.46,airborne);
 vLight=.48+seed*.52+lift*.13+floating*.65;
 vAlpha=edge(pos.xz)*density*distanceFade*(uOpening<0.?1.:smoothstep(27.,29.75,uOpening));
 if(isFalling){
   float ambientReturn=smoothstep(29.8,30.95,uOpening);
   vAlpha=mix(landingAlpha,vAlpha,ambientReturn);
 }
 gl_PointSize+=vDawnLight*uDpr*1.25;
}
`;
export const grainFragment=`#version 300 es
precision highp float;in float vLight;in float vAlpha;in float vDawnLight;out vec4 color;
void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;float a=(1.-smoothstep(.2,.5,d))*vAlpha;color=vec4(mix(vec3(.71,.64,.49)*vLight,vec3(1.,.79,.47),vDawnLight),a);}
`;
