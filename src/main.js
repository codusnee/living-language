import {SandWriting,cleanHandwriting,paintWriting,writingAtCapsule} from './handwriting.js';
import {CinematicOpening,openingShot,storyYear,canvasMask,canvasStrokeMask} from './opening.js?v=1.1.0';
import {idleSettings,IdleWatch,WindGrains,ghostCells,ghostEnvelope,pickApparition,lifeLine,GHOST_LENGTH} from './idle.js';
import {drawPoster,downloadPoster,posterText} from './poster.js';
import {HandCamera,preferredHandCamera,handWithTimeout} from './hand-camera.js';
import {SandField,SIZE} from './field.js';
import {view,perspective,ray} from './math.js';
import {surfaceVertex,surfaceFragment,grainVertex,grainFragment} from './shaders.js?v=1.1.0';
import {TimeCapsule,capMul,MINI_HEIGHT} from './capsule.js';
import {PlantStore,plantedAsWords,plantDate,validatePlant} from './planted.js';
import {loadWords} from './words.js';
import {AsciiMirror} from './ascii-mirror.js';
import {SandSound,SOUND_KEY,deathsBetween} from './sound.js';
import {SandKids} from './kids.js';
const canvas=document.querySelector('#sand'),status=document.querySelector('#state');
const fail=message=>{document.querySelector('#errorMessage').textContent=message;document.querySelector('#error').hidden=false;};
const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'});
if(!gl){fail('WebGL 2를 사용할 수 없습니다. 브라우저의 하드웨어 가속을 켜거나 최신 Safari·Chrome에서 다시 열어주세요.');}
else{try{start();}catch(error){console.error(error);fail('그래픽 초기화에 실패했습니다. '+error.message);}}
function start(){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 // Look: daylight by default (the opening is night and dawn breaks into it); ?look=dusk or ?look=night.
 const LOOKS={day:{id:1,haze:[.86,.82,.74],clear:[.86,.82,.74]},dusk:{id:2,haze:[.105,.092,.074],clear:[.105,.092,.074]},night:{id:0,haze:[.035,.039,.038],clear:[.043,.047,.046]}};
 const LOOK=LOOKS[new URLSearchParams(location.search).get('look')]??LOOKS.day;
 if(LOOK.id)document.body.classList.add('quiet-ui',LOOK.id===1?'look-day':'look-dusk');
 const mobile=matchMedia('(max-width:700px)').matches;
 const writing=new SandWriting();
 const field=new SandField(mobile?128:160),n=field.n;
 let inputSource='pointer',handCamera=null;
 let mode='sweep',width=1,height=1,dpr=1,quality=mobile?1.25:1.7;
 let eye=[0,9,11.5],target=[0,0,0],fov=.74,aspect=1;
 let pointer={x:0,z:0,px:0,pz:0,down:false,inside:false,speed:0,lastMove:0,clientX:0,clientY:0,keyboard:false};
 // Sound: synthesised live; starts on the first touch or key (browsers allow audio only after a gesture).
 const sound=new SandSound(),soundButton=document.querySelector('#soundButton');
 const openingScore=document.querySelector('#openingScore');
 const openingSound=document.querySelector('#openingSound');
 const openingStart=document.querySelector('#openingStart');
 let scoreEnabled=false,scoreStarting=false,openingWaiting=false;
 let waitingWidth=0,waitingHeight=0;
 let soundOff=false;try{soundOff=localStorage.getItem(SOUND_KEY)==='off';}catch{}
 function showSound(){
   soundButton.textContent=soundOff?'소리 켜기':'소리 끄기';
   soundButton.setAttribute('aria-pressed',String(!soundOff));
   const active=scoreEnabled&&!soundOff;
   openingSound.textContent=active?'음악 끄기':'음악 켜기';
   openingSound.setAttribute('aria-pressed',String(active));
 }
 function setSound(off){
   soundOff=off;sound.setMuted(off);
   try{localStorage.setItem(SOUND_KEY,off?'off':'on');}catch{}
   if(off)openingScore.pause();
   showSound();
 }
 function syncOpeningScore(forceSeek=false){
   if(!opening.active||openingWaiting||!scoreEnabled||soundOff||document.hidden){
     openingScore.pause();
     return;
   }
   const time=opening.elapsed+kidStoryTime;
   const end=31+(reduced?0:kidStoryLength);
   const fade=Math.min(1,Math.max(0,(end-time)/2.6));
   openingScore.volume=.64*fade;
   if(forceSeek||Math.abs(openingScore.currentTime-time)>.7)openingScore.currentTime=time;
   if(openingScore.paused&&!scoreStarting){
     scoreStarting=true;
     openingScore.play().catch(error=>{
       if(error.name==='AbortError')return;
       scoreEnabled=false;
       showSound();
     }).finally(()=>{scoreStarting=false;});
   }
 }
 sound.setMuted(soundOff);showSound();
 for(const type of ['pointerdown','keydown','touchstart'])addEventListener(type,()=>sound.enable(),{capture:true,passive:true});
 soundButton.onclick=()=>setSound(!soundOff);
 openingSound.onclick=()=>{
   scoreEnabled=!(scoreEnabled&&!soundOff);
   if(scoreEnabled)setSound(false);
   showSound();
   syncOpeningScore(true);
 };
 function beginOpening(withMusic){
   if(!openingWaiting)return;
   scoreEnabled=withMusic;
   setSound(!withMusic);
   openingWaiting=false;
   openingStart.hidden=true;
   openingSound.hidden=false;
   introSkip.hidden=false;
   canvas.focus({preventScroll:true});
   last=performance.now();
   syncOpeningScore(true);
 }
 document.querySelector('#startWithMusic').onclick=()=>beginOpening(true);
 document.querySelector('#startSilently').onclick=()=>beginOpening(false);
 let soundOpeningT=0;
 let pointerId=null,hidden=document.hidden,accumulator=0,last=performance.now(),elapsed=0,burstIndex=0,lastBurst=-10,frames=0,frameTime=0,statsTime=0,resetting=false;
 const bursts=new Float32Array(48),directions=new Float32Array(24);for(let i=0;i<12;i++)bursts[i*4+2]=-100;
 function program(vs,fs){const p=gl.createProgram();for(const [type,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));gl.attachShader(p,s);gl.deleteShader(s);}gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;}
 const surface=program(surfaceVertex,surfaceFragment),grain=program(grainVertex,grainFragment);
 const locations=p=>Object.fromEntries(['uHeight','uGrid','uView','uProjection','uEye','uBrush','uRadius','uActive','uBursts[0]','uDirections[0]','uTime','uWindTime','uDpr','uCapsule','uCapsuleGlow','uOpening','uLook','uHaze','uFootprintCount','uFootprints[0]'].map(k=>[k,gl.getUniformLocation(p,k)]));
 const su=locations(surface),gu=locations(grain);
 const opening=new CinematicOpening(gl,program,mobile);
 // 모래 아이들: they rise out of the sand when the opening lands and live on the field from then on.
 const kids=new SandKids(gl,program,{mobile});
 const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RG32F,n,n,0,gl.RG,gl.FLOAT,field.renderHeights());
 function attribute(p,data,size){const vao=gl.createVertexArray();gl.bindVertexArray(vao);const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);const a=gl.getAttribLocation(p,'aPosition');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,size,gl.FLOAT,false,0,0);return vao;}
 // Keep every simulation vertex, then extend its grid with wider cells toward the horizon.
 const outerDunes=[7.32,7.72,8.22,8.85,9.65,10.66,11.94,13.57,15.64,18.28,21.63,25.89,31.3,38.16,46.87,57.93,72,88];
 const axis=[...outerDunes.map(value=>-value).reverse(),
   ...Array.from({length:n},(_,i)=>(i/(n-1)-.5)*SIZE),...outerDunes];
 const side=axis.length;
 const vertices=new Float32Array(side*side*2);
 let k=0;
 for(const z of axis)for(const x of axis){vertices[k++]=x;vertices[k++]=z;}
 const indices=new Uint16Array((side-1)*(side-1)*6);
 k=0;
 for(let j=0;j<side-1;j++)for(let i=0;i<side-1;i++){
   const a=j*side+i;
   for(const index of [a,a+side,a+1,a+1,a+side,a+side+1])indices[k++]=index;
 }
 const surfaceVAO=attribute(surface,vertices,2);const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
 const grainCount=mobile?65000:155000;const points=new Float32Array(grainCount*3);let seed=1024;function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}for(let i=0;i<grainCount;i++){points[i*3]=(random()-.5)*SIZE;points[i*3+1]=random();points[i*3+2]=(random()-.5)*SIZE;}
 const grainVAO=attribute(grain,points,3);gl.bindVertexArray(null);
 // Stage 4: time capsule shares this WebGL2 context; data loads asynchronously and is optional.
 const capsule=new TimeCapsule(gl,{field,reduced});let capsuleWords=0,lastVP=null,parallax=[0,0],parallaxTarget=[0,0],capsuleStage='off';
 // Stage 4.1: visitor capsules join the analysed words as newborn words.
 const plants=new PlantStore();let baseWords=[],wordsDirty=false;
 function refreshWords(){const all=[...baseWords,...plantedAsWords(plants.items)];if(capsule.engaged){wordsDirty=true;return;}capsule.setWords(all);capsuleWords=all.length;wordsDirty=false;}
 opening.setDayLook(LOOK.id===1);opening.setSky(LOOK.clear);
 loadWords().then(words=>{baseWords=words;opening.setWords(words);mirror.setWords([...words.map(w=>w.term),...plants.items.map(r=>r.term).filter(t=>t!=='손글씨')]);refreshWords();});
 gl.enable(gl.DEPTH_TEST);gl.clearColor(.043,.047,.046,1);
 function resize(){width=canvas.clientWidth;height=canvas.clientHeight;aspect=width/height;dpr=Math.min(devicePixelRatio||1,quality);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);gl.viewport(0,0,canvas.width,canvas.height);fov=aspect<.8?1.02:.74;target=[0,0,0];eye=(aspect<.8?[0,12.8,15.5]:[0,9,11.5]).map(v=>v*(LOOK.id?.76:1));}
 addEventListener('resize',resize);resize();
 function world(clientX,clientY){const rect=canvas.getBoundingClientRect();const r=ray((clientX-rect.left)/width*2-1,1-(clientY-rect.top)/height*2,eye,target,fov,aspect);let t=-eye[1]/r[1];for(let i=0;i<5;i++)t=(field.sample(eye[0]+r[0]*t,eye[2]+r[2]*t)-eye[1])/r[1];return {x:eye[0]+r[0]*t,z:eye[2]+r[2]*t};}
 function updatePointer(e){if(opening.active)return;if(handCamera?.state==='running'||handCamera?.state==='starting')return;pointer.keyboard=false;const p=world(e.clientX,e.clientY),now=performance.now();const delta=(now-pointer.lastMove)/1000;pointer.speed=delta>0&&delta<.15?Math.min(20,Math.hypot(p.x-pointer.x,p.z-pointer.z)/delta):0;pointer.x=p.x;pointer.z=p.z;pointer.inside=Math.hypot(p.x/6.4,p.z/5.3)<.97;pointer.lastMove=now;pointer.clientX=e.clientX;pointer.clientY=e.clientY;}
 function ndc(e){const rect=canvas.getBoundingClientRect();return [(e.clientX-rect.left)/width*2-1,1-(e.clientY-rect.top)/height*2];}
 canvas.addEventListener('pointerdown',e=>{if(opening.active||e.button!==0)return;
   if(plant.state==='placing'){const p=world(e.clientX,e.clientY);commitPlant(p.x,p.z);return;}
   if(plant.state==='animating')return;
   if(capsule.engaged){const [x,y]=ndc(e);if(capsule.exploring&&lastVP){const i=capsule.pick(lastVP,x,y,aspect);capsule.pinned=i;capsule.hover=i;}return;}
   if(lastVP&&pointerId===null&&mode!=='draw'){const [x,y]=ndc(e);if(capsule.hits(lastVP,x,y,aspect)){openCapsule();return;}}
   if(pointerId!==null)return;stopHandsForPointer();updatePointer(e);pointer.px=pointer.x;pointer.pz=pointer.z;pointer.down=true;pointerId=e.pointerId;canvas.setPointerCapture(e.pointerId);canvas.focus({preventScroll:true});document.body.classList.add('working');document.querySelector('#arrival').style.display='none';});
 canvas.addEventListener('pointermove',e=>{
   if(opening.active)return;
   if(capsule.engaged){const [x,y]=ndc(e);parallaxTarget=[x,y];if(capsule.exploring&&lastVP&&handCamera?.state!=='running')capsule.hover=capsule.pick(lastVP,x,y,aspect);canvas.style.cursor=capsule.hover>=0?'pointer':'';return;}
   if(lastVP&&pointerId===null&&handCamera?.state!=='running'){const [x,y]=ndc(e);canvas.style.cursor=plant.state==='placing'?'crosshair':capsule.hits(lastVP,x,y,aspect)?'pointer':'';plantHover=plant.state==='idle'?pickPlant(e.clientX,e.clientY):-1;}
   if(pointerId!==null&&e.pointerId!==pointerId)return;updatePointer(e);});
 function release(){writing.end(performance.now());pointer.down=false;pointer.speed=0;pointerId=null;document.body.classList.remove('working');}
 canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);canvas.addEventListener('lostpointercapture',release);canvas.addEventListener('pointerleave',()=>{if(!pointer.down)pointer.inside=false;});addEventListener('blur',release);
 function setMode(next){mode=next;document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));document.querySelector('#guidance').textContent=({sweep:'누른 채 움직여 모래를 쓸어보세요',gather:'한곳을 누르고 있으면 모래가 모여듭니다',draw:'모래에 손글씨를 쓰고 잠시 멈춰보세요'})[mode];}
 document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{stopHandsForPointer();setMode(b.dataset.mode);});
 function reset(){if(capsule.engaged)return;clearGhost();showPoster(null);clearWritingReplay();setMode(mode);writing.clear();field.clearEngraving();resetting=true;release();status.textContent='모래가 다시 고르게 놓입니다';setTimeout(()=>{field.reset();restoreBurialMounds();bursts.fill(0);for(let i=0;i<12;i++)bursts[i*4+2]=-100;resetting=false;status.textContent=handCamera?.state==='running'?'손으로 참여 중':'';},500);}
 document.querySelector('#reset').onclick=reset;
 const help=document.querySelector('#help'),helpButton=document.querySelector('#helpButton');function toggleHelp(open){help.hidden=!open;helpButton.setAttribute('aria-expanded',String(open));release();if(open)document.querySelector('#closeHelp').focus();else helpButton.focus();}helpButton.onclick=()=>toggleHelp(help.hidden);document.querySelector('#closeHelp').onclick=()=>toggleHelp(false);
 document.querySelector('#fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{status.textContent='브라우저 메뉴에서 전체 화면을 선택해주세요';}};
 document.addEventListener('fullscreenchange',()=>document.querySelector('#fullscreen').textContent=document.fullscreenElement?'전체 화면 나가기':'전체 화면');
 addEventListener('keydown',e=>{if(document.querySelector('#cameraConsent').open||composer.open||document.querySelector('#posterPreview').open)return;
   if(e.key.toLowerCase()==='m'&&!e.repeat&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&e.target.tagName!=='INPUT'&&e.target.tagName!=='TEXTAREA'){if(openingWaiting){beginOpening(true);}else if(opening.active){openingSound.click();}else{setSound(!soundOff);}return;}
   if(opening.active){
     if(e.key==='Escape'){e.preventDefault();finishOpening();}
     else if(e.key.toLowerCase()==='r'&&!e.repeat){e.preventDefault();playOpening();}
     return;
   }
   if(e.shiftKey&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&e.key.toLowerCase()==='r'&&!e.repeat&&!capsule.engaged&&plant.state==='idle'){
     e.preventDefault();playOpening();return;
   }
   if(plant.state==='animating')return;
   if(plant.state==='placing'){
     if(e.key==='Escape')cancelPlacing();
     else if((e.key==='Enter'||e.code==='Space')&&!e.repeat){e.preventDefault();commitPlant(pointer.x,pointer.z);}
     else if(e.key.startsWith('Arrow')){e.preventDefault();pointer.inside=true;pointer.x=Math.max(-5,Math.min(5,pointer.x+(e.key==='ArrowLeft'?-.15:e.key==='ArrowRight'?.15:0)));pointer.z=Math.max(-4,Math.min(4,pointer.z+(e.key==='ArrowUp'?-.15:e.key==='ArrowDown'?.15:0)));}
     return;
   }if(e.target.tagName==='BUTTON'&&[' ','Enter'].includes(e.key))return;
   if(capsule.engaged){
     if(e.key==='Escape'||(e.key.toLowerCase()==='c'&&!e.repeat)){e.preventDefault();closeCapsule();}
     else if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();if(capsule.exploring)capsule.step(e.key==='ArrowRight'?1:-1);}
     else if(e.key.toLowerCase()==='h'&&!e.repeat)document.body.classList.toggle('quiet');
     return;
   }
   if(e.key.toLowerCase()==='c'&&!e.repeat&&help.hidden){openCapsule();return;}if(e.key==='Escape'){if(handCamera?.state==='running'||handCamera?.state==='starting')stopHandsForPointer();document.body.classList.remove('quiet');if(!help.hidden)toggleHelp(false);release();}if(!help.hidden)return;
   if(['1','2','3','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)||e.code==='Space')stopHandsForPointer();
   if(['1','2','3'].includes(e.key))setMode(['sweep','gather','draw'][Number(e.key)-1]);
   if(e.key.toLowerCase()==='r'&&!e.repeat)reset();if(e.key.toLowerCase()==='h'&&!e.repeat)document.body.classList.toggle('quiet');
   if(e.key.startsWith('Arrow')){e.preventDefault();pointer.keyboard=true;pointer.inside=true;const dx=e.key==='ArrowLeft'?-.12:e.key==='ArrowRight'?.12:0,dz=e.key==='ArrowUp'?-.12:e.key==='ArrowDown'?.12:0;pointer.x=Math.max(-5,Math.min(5,pointer.x+dx));pointer.z=Math.max(-4,Math.min(4,pointer.z+dz));pointer.speed=2;pointer.lastMove=performance.now();}
   if(e.code==='Space'){e.preventDefault();pointer.keyboard=true;pointer.inside=true;if(!pointer.down){pointer.px=pointer.x;pointer.pz=pointer.z;}pointer.down=true;document.querySelector('#arrival').style.display='none';}
 });addEventListener('keyup',e=>{if(e.code==='Space')release();});
 document.addEventListener('visibilitychange',()=>{hidden=document.hidden;if(hidden)openingScore.pause();if(hidden&&handCamera?.state!=='off')handCamera?.stop('카메라를 껐어요. 돌아오면 다시 켜주세요.');release();last=performance.now();accumulator=0;});
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();hidden=true;finishOpening();handCamera?.stop();release();fail('그래픽 연결이 중단됐습니다. 다시 열기를 눌러 복구해주세요.');});

 const cameraButton=document.querySelector('#cameraButton'),consent=document.querySelector('#cameraConsent');
 const video=document.querySelector('#handVideo'),preview=document.querySelector('#cameraPreview'),previewToggle=document.querySelector('#previewToggle');
 function stopHandsForPointer(){
   if(handCamera&&(handCamera.state==='starting'||handCamera.state==='running'))handCamera.stop();
   inputSource='pointer';
 }
 const mirror=new AsciiMirror({canvas:document.querySelector('#asciiMirror'),video});
 function setCameraPreview(visible){
   if(visible)mirror.start();else mirror.stop();
   preview.classList.toggle('visible',visible);
   preview.setAttribute('aria-hidden',String(!visible));
   previewToggle.setAttribute('aria-expanded',String(visible));
   previewToggle.textContent=visible?'카메라 화면 숨기기':'카메라 화면 보기';
 }
 function showCameraState(state,message){
   cameraButton.textContent=state==='starting'?'준비 취소':state==='running'?'카메라 끄기':'손으로 참여';
   cameraButton.setAttribute('aria-pressed',String(state==='running'));
   const running=state==='running';
   previewToggle.hidden=!running;
   if(!running)setCameraPreview(false);
   status.textContent=message;
   if(state==='off'||state==='error'){inputSource='pointer';release();setMode(mode);}
 }
 handCamera=new HandCamera({video,onState:showCameraState,onSample:sample=>{
   if(plant.state==='placing'){plantHand(sample);return;}
   if(plant.state==='animating'){if(inputSource==='hand')release();return;}
   if(capsule.engaged){capsuleHand(sample);return;}
   if(!sample||!sample.ready||!help.hidden||resetting){if(inputSource==='hand')release();if(handCamera.state==='running')status.textContent=!help.hidden?'안내를 닫으면 손으로 참여할 수 있어요':sample?'손 모양을 잠깐 유지해주세요':'손바닥을 카메라 앞에 보여주세요';return;}
   const previousMode=mode,wasActive=pointer.down&&inputSource==='hand';
   if(sample.mode!==mode)setMode(sample.mode);
   inputSource='hand';pointer.keyboard=false;
   const x=(sample.x-.5)*11,z=(sample.y-.5)*8.4,now=performance.now();
   const dt=Math.max(.001,(now-pointer.lastMove)/1000);
   const speed=wasActive&&previousMode===mode?Math.min(20,Math.hypot(x-pointer.x,z-pointer.z)/dt):0;
   pointer.x=x;pointer.z=z;pointer.inside=Math.hypot(x/6.4,z/5.3)<.97;
   pointer.speed=speed;pointer.lastMove=now;pointer.down=sample.active&&pointer.inside;
   plantHover=sample.mode!=='draw'?pickPlantWorld(x,z):-1;
   if(!pointer.down||previousMode!==mode)writing.end(now);
   if(!wasActive||previousMode!==mode){pointer.px=x;pointer.pz=z;}
   document.body.classList.toggle('working',pointer.down);
   document.querySelector('#arrival').style.display='none';
   document.querySelector('#guidance').textContent=({sweep:'펼친 손바닥으로 천천히 쓸어보세요',gather:'주먹을 쥔 자리에 모래가 모여듭니다',draw:'검지 끝으로 선을 그려보세요'})[mode];
   status.textContent=pointer.inside?({sweep:'손바닥 · 쓸기',gather:'주먹 · 모으기',draw:'검지 · 새기기'})[mode]:'손을 화면 중앙 쪽으로 움직여주세요';
 }});

 const cameraSelect=document.querySelector('#cameraSelect'),cameraNote=document.querySelector('#cameraNote');
 const cameraStart=document.querySelector('#cameraStart'),cameraUnlock=document.querySelector('#cameraUnlock');
 let cameraListSerial=0,cameraProbeSerial=0;
 async function refreshCameras(){
   const serial=++cameraListSerial,selected=cameraSelect.value;
   cameraStart.disabled=true;
   if(!navigator.mediaDevices?.enumerateDevices){cameraNote.textContent='localhost 또는 HTTPS에서 열어주세요.';return;}
   try{
     const devices=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput'&&d.deviceId);
     if(serial!==cameraListSerial||!consent.open)return;
     const named=devices.filter(d=>d.label);
     cameraSelect.replaceChildren(new Option('연결할 카메라 선택',''));
     for(const d of named)cameraSelect.add(new Option(d.label,d.deviceId));
     cameraSelect.value=named.some(d=>d.deviceId===selected)?selected:preferredHandCamera(named);
     cameraStart.disabled=!cameraSelect.value;
     cameraUnlock.hidden=named.length>0;
     cameraNote.textContent=cameraSelect.value?'선택된 카메라만 연결합니다. 다른 장치로 자동 전환하지 않아요.':named.length?'목록에서 FaceTime HD 카메라 또는 맥북 내장 카메라를 골라주세요.':'처음에는 권한을 허용해야 이름을 볼 수 있어요. 아래 이름 확인을 누르면 브라우저 기본 카메라가 잠깐 켜졌다 꺼질 수 있습니다.';
   }catch{cameraNote.textContent='카메라 목록을 읽지 못했어요. 브라우저 권한을 확인해주세요.';}
 }
 cameraSelect.onchange=()=>{cameraStart.disabled=!cameraSelect.value;};
 document.querySelector('#cameraRefresh').onclick=refreshCameras;
 cameraUnlock.onclick=async()=>{
   if(!navigator.mediaDevices?.getUserMedia)return;
   const token=++cameraProbeSerial;cameraUnlock.disabled=true;
   cameraNote.textContent='권한을 허용하면 카메라 이름을 확인하고 즉시 끕니다.';
   try{
     const temporary=await handWithTimeout(navigator.mediaDevices.getUserMedia({video:true,audio:false}),30000,s=>s.getTracks().forEach(t=>t.stop()));
     temporary.getTracks().forEach(t=>t.stop());
     if(token===cameraProbeSerial&&consent.open)await refreshCameras();
   }catch{if(token===cameraProbeSerial&&consent.open)cameraNote.textContent='권한을 허용하지 않았거나 카메라에 접근할 수 없어요. 마우스로 계속할 수 있습니다.';}
   finally{cameraUnlock.disabled=false;}
 };
 consent.addEventListener('close',()=>{++cameraListSerial;++cameraProbeSerial;});
 navigator.mediaDevices?.addEventListener('devicechange',()=>{if(consent.open)refreshCameras();});
 cameraButton.onclick=()=>{
   if(handCamera.state==='running'||handCamera.state==='starting'){handCamera.stop();return;}
   release();consent.showModal();refreshCameras();
 };
 document.querySelector('#cameraCancel').onclick=()=>consent.close();
 document.querySelector('#cameraStart').onclick=()=>{
   const deviceId=cameraSelect.value;
   if(!deviceId){cameraNote.textContent='맥북 카메라를 선택해주세요.';return;}
   consent.close();
   if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){showCameraState('error','카메라는 localhost 또는 HTTPS에서 열어주세요. README의 실행 방법을 확인해주세요.');return;}
   handCamera.start({deviceId,label:cameraSelect.selectedOptions[0]?.textContent||''});
 };
 previewToggle.onclick=()=>{if(handCamera.state==='running')setCameraPreview(!preview.classList.contains('visible'));};
 addEventListener('pagehide',()=>handCamera.stop());
 addEventListener('blur',()=>{if(handCamera.state==='running')handCamera.stop('창을 벗어나 카메라를 껐어요. 다시 켜서 참여해주세요.');});
 // ── Stage 4: capsule view controls ──
 const capsuleButton=document.querySelector('#capsuleButton'),capsuleLabel=document.querySelector('#capsuleLabel'),capsuleCursor=document.querySelector('#capsuleCursor');
 let dwell={index:-1,since:0},fistSince=0,labelKey='';
 function openCapsule(){if(plant.state!=='idle')return;if(!help.hidden)toggleHelp(false);release();pointer.inside=false;capsule.open();document.body.classList.add('capsule-view');document.querySelector('#arrival').style.display='none';}
 function closeCapsule(){capsule.close();fistSince=0;dwell={index:-1,since:0};capsuleCursor.classList.remove('visible');}
 capsuleButton.onclick=()=>capsule.direction>0?closeCapsule():openCapsule();
 function capsuleHand(sample){
   const now=performance.now();
   if(!sample||!sample.ready){capsuleCursor.classList.remove('visible');dwell={index:-1,since:now};fistSince=0;if(capsule.pinned<0)capsule.hover=-1;return;}
   const x=sample.x*2-1,y=1-sample.y*2;parallaxTarget=[x,y];
   capsuleCursor.style.transform=`translate(${sample.x*width}px,${sample.y*height}px)`;capsuleCursor.classList.add('visible');
   if(sample.mode==='gather'){fistSince||=now;const p=Math.min(1,(now-fistSince)/1400);capsuleCursor.style.setProperty('--p',p);capsuleCursor.dataset.mode='close';status.textContent='주먹을 유지하면 캡슐이 닫힙니다';if(p>=1)closeCapsule();return;}
   fistSince=0;capsuleCursor.dataset.mode='point';
   const i=capsule.exploring&&lastVP?capsule.pick(lastVP,x,y,aspect):-1;capsule.hover=i;
   if(i!==dwell.index)dwell={index:i,since:now};else if(i>=0&&now-dwell.since>650)capsule.pinned=i;
   capsuleCursor.style.setProperty('--p',i>=0?Math.min(1,(now-dwell.since)/650):0);
 }
 function capsuleStatus(){
   const next=!capsule.engaged?'off':capsule.closing?'closing':capsule.exploring?'exploring':'opening';
   if(next===capsuleStage)return;capsuleStage=next;
   capsuleButton.textContent=capsule.direction>0?'캡슐 닫기':'캡슐 보기';capsuleButton.setAttribute('aria-pressed',String(capsule.direction>0));
   const hand=handCamera?.state==='running';
   document.body.classList.toggle('capsule-view',next!=='off');
   if(next==='off'){if(wordsDirty)refreshWords();status.textContent=hand?'손으로 참여 중':'';setMode(mode);}
   else if(next==='opening')status.textContent='캡슐이 열립니다';
   else if(next==='closing')status.textContent='기억이 캡슐로 돌아갑니다';
   else status.textContent=!capsule.hasData?'단어 데이터가 아직 연결되지 않았습니다 · Esc 닫기':hand?'손끝을 구체 위에 머물러 보세요 · 주먹을 쥐면 닫힙니다':'구체 위에 머물러 보세요 · ← → 탐색 · Esc 닫기';
 }
 function updateLifeTimeline(info){
   const timeline=capsuleLabel.querySelector('.life-timeline');
   const axis=timeline.querySelector('.life-axis');
   const list=timeline.querySelector('.life-events');
   const events=[
     {year:info.born,label:info.raw?'탄생':'첫 관측'},
     {year:info.peakYear,label:'정점'},
     {year:info.deathYear,label:info.deathPredicted?'소멸 예측':'소멸',predicted:info.deathPredicted}
   ].filter(event=>Number.isFinite(event.year)).sort((a,b)=>a.year-b.year);
   timeline.hidden=events.length===0;
   axis.replaceChildren();
   list.replaceChildren();
   if(!events.length)return;
   const first=events[0].year,last=events[events.length-1].year;
   for(const event of events){
     const mark=document.createElement('span');
     mark.className=event.predicted?'predicted':'';
     mark.style.left=(last===first?50:100*(event.year-first)/(last-first))+'%';
     axis.append(mark);
     const item=document.createElement('li'),year=document.createElement('time');
     year.dateTime=String(event.year);
     year.textContent=String(event.year);
     item.append(year,' '+event.label);
     list.append(item);
   }
 }
 function updateCapsuleLabel(){
   let key=null,info=null,pos=null;
   if(capsule.exploring&&capsule.selected>=0){const i=capsule.selected;info=capsule.info(i);pos=capsule.positions[i];key='c'+i;}
   else if(!capsule.engaged&&plant.state==='idle'&&mode!=='draw'&&plants.items[plantHover]&&canReadPlant(plants.items[plantHover])){const r=plants.items[plantHover];info={term:r.term,phase:'나의 말 · 모래 아래',plantedAt:r.createdAt,meaning:r.memory,handwriting:r.handwriting,series:[]};pos=[r.x,field.sample(r.x,r.z)+.08,r.z];key='p'+r.id;}
   if(!info){if(labelKey!==null){capsuleLabel.classList.remove('visible');labelKey=null;}return;}
   if(key!==labelKey){labelKey=key;
     capsuleLabel.querySelector('h3').textContent=info.term;
     const phase=info.phase&&(info.phase+(info.derived?' (추이 기반)':info.deathPredicted&&info.phase==='소멸'?' 추정':''));
     const date=info.plantedAt?plantDate(info.plantedAt)+' 묻음':null;
     capsuleLabel.querySelector('.phase').textContent=[phase,date].filter(Boolean).join(' · ');
     updateLifeTimeline(info);
     capsuleLabel.querySelector('.meaning').textContent=info.meaning||'';
     const replay=capsuleLabel.querySelector('.ink-replay');
     const strokes=cleanHandwriting(info.handwriting);
     replay.toggleAttribute('hidden',!strokes.length);
     paintWriting(replay,strokes,{replay:true});
     const svg=capsuleLabel.querySelector('svg:not(.ink-replay)'),v=info.series;
     if(v.length>1){const max=Math.max(...v)||1;svg.querySelector('polyline').setAttribute('points',v.map((y,k)=>`${(k/(v.length-1)*120).toFixed(1)},${(26-y/max*24).toFixed(1)}`).join(' '));svg.style.display='';}else svg.style.display='none';
   }
   const s=capProjectScreen(pos);if(!s)return;
   const labelWidth=capsuleLabel.offsetWidth,labelHeight=capsuleLabel.offsetHeight;
   const flip=s[0]+labelWidth+44>width;
   const x=Math.max(22,Math.min(width-labelWidth+12,flip?s[0]-22-labelWidth:s[0]+22));
   const y=Math.max(24,Math.min(height-labelHeight+8,s[1]-14));
   capsuleLabel.classList.toggle('flip',flip);capsuleLabel.style.transform=`translate(${Math.round(x)}px,${Math.round(y)}px)`;capsuleLabel.classList.add('visible');
 }
 function capProjectScreen(p){if(!lastVP)return null;const m=lastVP,w=m[3]*p[0]+m[7]*p[1]+m[11]*p[2]+m[15];if(w<=0)return null;return [((m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12])/w*.5+.5)*width,(.5-(m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13])/w*.5)*height];}
 // ── Stage 4.1: visitor capsules (write a word → choose a spot → it is sealed and buried) ──
 const composer=document.querySelector('#plantComposer'),plantForm=document.querySelector('#plantForm'),plantTerm=document.querySelector('#plantTerm'),plantMemory=document.querySelector('#plantMemory'),plantNote=document.querySelector('#plantNote'),plantButton=document.querySelector('#plantButton'),plantClear=document.querySelector('#plantClear');
 const PLANT_NOTE='이 기기의 브라우저에만 보관됩니다 · 서버로 보내지 않습니다',BIG_CAPSULE=[3.05,-1.55];
 let plant={state:'idle'},plantHover=-1,clearArmed=0,draftWriting=[];
 const inkPrompt=document.querySelector('#inkPrompt'),inkPreview=document.querySelector('#inkPreview'),inkTransfer=document.querySelector('#inkTransfer');
 let transfer=null;
 const buriedWriting=document.querySelector('#buriedWriting');
 let writingReplay=null;
 const sweepProgress=new Map();

 function clearWritingReplay(){
   writingReplay=null;
   sweepProgress.clear();
   // <svg> has no .hidden property; toggle the attribute so the CSS [hidden] rule actually lifts.
   buriedWriting.toggleAttribute('hidden',true);
   buriedWriting.replaceChildren();
 }

 function uncoverWriting(x,z,distance){
   if(writingReplay||distance<=0)return;
   let nearest=null,range=.76;
   for(const record of plants.items){
     if(!record.handwriting?.length)continue;
     const offset=Math.hypot(record.x-x,record.z-z);
     if(offset<range){nearest=record;range=offset;}
   }
   if(!nearest)return;
   const progress=(sweepProgress.get(nearest.id)??0)+distance*(1-range/.76);
   sweepProgress.set(nearest.id,progress);
   if(progress>=.72){
     sweepProgress.delete(nearest.id);
     writingReplay={record:nearest,paint:null};sound.replay();
   }
 }

 function renderWritingReplay(now,available){
   if(!available){
     if(writingReplay)clearWritingReplay();
     return;
   }
   if(!writingReplay)return;
   if(!writingReplay.paint){
     const {record}=writingReplay;
     buriedWriting.toggleAttribute('hidden',false);
     const strokes=writingAtCapsule(record.handwriting,record.x,record.z);
     writingReplay.paint=paintWriting(buriedWriting,strokes,{
       width,height,replay:true,
       project:([x,z])=>capProjectScreen([x,field.sample(x,z)+.035,z])
     });
     if(!writingReplay.paint){clearWritingReplay();return;}
     writingReplay.fadeAt=now+writingReplay.paint.duration+4000;
   }
   const opacity=1-Math.max(0,now-writingReplay.fadeAt)/650;
   if(opacity<=0){clearWritingReplay();return;}
   writingReplay.paint.group.style.opacity=String(opacity);
 }
 document.querySelector('#inkSave').onclick=()=>openComposer(cleanHandwriting(writing.strokes));
 document.querySelector('#inkDiscard').onclick=()=>{writing.clear();field.clearEngraving();inkPrompt.hidden=true;canvas.focus();};
 function updateWriting(now){
   if(!pointer.down||!pointer.inside||mode!=='draw'||capsule.engaged||plant.state!=='idle'||!help.hidden)writing.end(now);
   inkPrompt.hidden=mode!=='draw'||!writing.ready(now)||capsule.engaged||plant.state!=='idle'||composer.open||!help.hidden;
 }
 function animateWritingTransfer(){
   if(!transfer)return;
   if(plant.state!=='animating'||plant.t>=2.5){inkTransfer.toggleAttribute('hidden',true);transfer=null;return;}
   const progress=plantEase((plant.t-.25)/1.9);
   const point=capProjectScreen([plant.x,plant.ground+.3,plant.z]);
   if(!point)return;
   const {cx,cy,group}=transfer;
   // Take the actual strokes off the sand and guide them into the capsule mouth.
   group.setAttribute('transform',`translate(${(point[0]-cx)*progress} ${(point[1]-cy)*progress-55*Math.sin(progress*Math.PI)}) translate(${cx} ${cy}) scale(${1-.96*progress}) translate(${-cx} ${-cy})`);
   group.style.opacity=String((1-progress)*.93);
 }
 const plantEase=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
 function baseHeight(x,z){return field.sample(x,z,field.base);}
 // Buried capsules rest just below the original terrain: sweeping the sand away reveals them.
 const buriedY=(x,z)=>baseHeight(x,z)-.1-MINI_HEIGHT;
 function idleStatus(){return handCamera?.state==='running'?'손으로 참여 중':'';}
 function openComposer(strokes=[]){
   if(capsule.engaged||plant.state!=='idle'){status.textContent='캡슐을 닫은 뒤 묻을 수 있어요';return;}
   if(plants.full){status.textContent='이 기기에 묻을 수 있는 캡슐이 가득 찼어요';return;}
   if(!help.hidden)toggleHelp(false);release();draftWriting=strokes;inkPreview.toggleAttribute('hidden',!strokes.length);paintWriting(inkPreview,strokes);plantTerm.placeholder=strokes.length?'단어 이름 (선택)':'남기고 싶은 말';plantNote.textContent=PLANT_NOTE;plantNote.classList.remove('error');composer.showModal();plantTerm.focus();
 }
 plantButton.onclick=()=>plant.state==='placing'?cancelPlacing():openComposer();
 document.querySelector('#plantCancel').onclick=()=>composer.close();
 plantForm.addEventListener('submit',e=>{e.preventDefault();const v=validatePlant(plantTerm.value.trim()||(draftWriting.length?'손글씨':''),plantMemory.value);
   if(!v.ok){plantNote.textContent=v.error;plantNote.classList.add('error');return;}
   composer.close();plantTerm.value='';plantMemory.value='';
   plant={state:'placing',draft:{...v,handwriting:draftWriting},fist:0};document.body.classList.add('planting');plantButton.setAttribute('aria-pressed','true');plantButton.textContent='묻기 취소';
   if(!pointer.inside){pointer.x=-1.6;pointer.z=.9;pointer.inside=true;}
   status.textContent=handCamera?.state==='running'?`「${v.term}」 · 손바닥으로 자리를 고르고 주먹을 잠시 쥐세요`:`「${v.term}」 · 모래 위 묻을 자리를 누르세요 · Esc 취소`;
 });
 function endPlantMode(message){plantButton.disabled=false;document.body.classList.remove('planting');plantButton.setAttribute('aria-pressed','false');plantButton.textContent='캡슐 묻기';capsuleCursor.classList.remove('visible');status.textContent=message;}
 function cancelPlacing(){plant={state:'idle'};endPlantMode(idleStatus());}
 function commitPlant(x,z){
   if(plant.state!=='placing')return;
   if(!Number.isFinite(x+z)||Math.hypot(x/6.4,z/5.3)>.82){status.textContent='모래 안쪽을 골라주세요';return;}
   if(Math.hypot(x-BIG_CAPSULE[0],z-BIG_CAPSULE[1])<1.1){status.textContent='큰 캡슐과 조금 떨어진 자리를 골라주세요';return;}
   if(plants.items.some(r=>Math.hypot(r.x-x,r.z-z)<.42)){status.textContent='이미 다른 캡슐이 묻힌 자리예요';return;}
   const res=plants.add({...plant.draft,x,z});if(!res.ok){status.textContent=res.error;return;}
   sound.bury();plant={state:'animating',record:res.record,saved:res.saved,x:res.record.x,z:res.record.z,t:0,ground:field.sample(x,z),bottom:buriedY(x,z),lastBurst:0};
   if(res.record.handwriting?.length){
     transfer=paintWriting(inkTransfer,res.record.handwriting,{width,height,project:([px,pz])=>capProjectScreen([px,field.sample(px,pz)+.025,pz])});
     if(transfer)inkTransfer.toggleAttribute('hidden',false);
     writing.clear();field.clearEngraving();
   }
   clearWritingReplay();release();capsuleCursor.classList.remove('visible');plantButton.disabled=true;plantButton.textContent='묻는 중';status.textContent=`「${res.record.term}」을 캡슐에 담습니다`;
 }
 function plantHand(sample){
   const now=performance.now();
   if(!sample||!sample.ready){plant.fist=0;capsuleCursor.classList.remove('visible');return;}
   pointer.x=(sample.x-.5)*11;pointer.z=(sample.y-.5)*8.4;pointer.inside=Math.hypot(pointer.x/6.4,pointer.z/5.3)<.97;pointer.down=false;pointer.lastMove=now;
   capsuleCursor.style.transform=`translate(${sample.x*width}px,${sample.y*height}px)`;capsuleCursor.classList.add('visible');capsuleCursor.dataset.mode='point';
   if(sample.mode==='gather'){plant.fist||=now;const p=Math.min(1,(now-plant.fist)/1000);capsuleCursor.style.setProperty('--p',p);if(p>=1){plant.fist=0;commitPlant(pointer.x,pointer.z);}}
   else{plant.fist=0;capsuleCursor.style.setProperty('--p',0);}
 }
 // Choreography (s): descend open 0–1.6 · word light falls in .4–2.0 · lid seals 2.0–3.0 · sinks 3.2–5.6 · settles to 6.4
 function updatePlanting(dt){
   if(plant.state!=='animating')return null;
   plant.t+=dt*(reduced?2.4:1);const t=plant.t,{x,z}=plant;
   const arrive=1-Math.pow(1-Math.min(1,t/1.6),3),sink=plantEase((t-3.2)/2.4),rest=plant.ground-.03;
   const y=sink>0?rest+(plant.bottom-rest)*sink:plant.ground+2.2*(1-arrive)-.03;
   const fall=plantEase((t-.4)/1.6),wy=plant.ground+3.4+(y+.14-(plant.ground+3.4))*fall;
   const seal=Math.sin(Math.PI*Math.max(0,Math.min(1,(t-2.5)/1)));
   if(t>3.2&&t<5.6){field.brush(x,z,'gather',0,1/60*Math.min(1,dt*60));
     if(!reduced&&elapsed-plant.lastBurst>.16){const i=burstIndex++%12;bursts.set([x,z,elapsed,.35+.25*(1-sink)],i*4);const a=Math.random()*6.28;directions.set([Math.cos(a),Math.sin(a)],i*2);plant.lastBurst=elapsed;}}
   if(t>=6.4){const r=plant.record,saved=plant.saved;plant={state:'idle'};refreshWords();showPoster(r);
     endPlantMode(saved?`「${r.term}」을 모래에 묻었습니다 · ${r.handwriting?.length?'묻은 자리를 다시 쓸어보세요':'캡슐 보기에서 별자리로 만날 수 있어요'}`:`「${r.term}」을 묻었지만 이 브라우저에 저장되지 않아 새로고침하면 사라집니다`);return null;}
   const env=plantEase(t/1.6)*(1-plantEase((t-5.0)/1.4));
   return {mini:{x,y,z,open:1-plantEase((t-2.0)/1.0),seal,glow:.35+.9*fall*(1-sink*.8),twist:-.5*plantEase((t-2.0)/1.0)},
     light:t<5.8?[x,wy,z,.045,.84,.96,.93,1.3*(1-sink)]:null,focus:[x,plant.ground,z],env};
 }
 function restoreBurialMounds(){
   for(const record of plants.items){
     if(!record.handwriting?.length)continue;
     for(let i=0;i<7;i++)field.brush(record.x,record.z,'gather');
   }
 }
 function plantScene(active){
   const minis=[],markers=[];
   plants.items.forEach((r,i)=>{if(active&&r.id===plant.record.id)return;const h=field.sample(r.x,r.z);
     const reveal=Math.max(0,Math.min(1,(baseHeight(r.x,r.z)-h)*3.5)),hover=i===plantHover?1:0;
     minis.push({x:r.x,y:buriedY(r.x,r.z),z:r.z,open:0,seal:0,glow:.2+reveal*.6});
     if(!r.handwriting?.length||canReadPlant(r))markers.push([r.x,h+.03,r.z,.05,.84,.96,.93,.13+.05*Math.sin(elapsed*.8+i*1.7)*(reduced?0:1)+reveal*.35+hover*.4]);});
   if(active)minis.push(active.mini);
   return {minis,markers};
 }
 function canReadPlant(record){return !record.handwriting?.length||baseHeight(record.x,record.z)-field.sample(record.x,record.z,field.height,false)>.095;}
 function pickPlantWorld(x,z){
   let nearest=-1,distance=.56;
   plants.items.forEach((record,i)=>{const d=Math.hypot(record.x-x,record.z-z);if(d<distance&&canReadPlant(record)){nearest=i;distance=d;}});
   return nearest;
 }
 function pickPlant(clientX,clientY){if(!lastVP)return -1;const rect=canvas.getBoundingClientRect();let best=-1,bestD=20;
   plants.items.forEach((r,i)=>{if(!canReadPlant(r))return;const s=capProjectScreen([r.x,field.sample(r.x,r.z)+.03,r.z]);if(!s)return;const d=Math.hypot(s[0]-(clientX-rect.left),s[1]-(clientY-rect.top));if(d<bestD){best=i;bestD=d;}});return best;}
 function refreshClear(){const n=plants.items.length;plantClear.hidden=n===0;plantClear.textContent=`이 기기에 묻은 캡슐 모두 지우기 (${n})`;clearArmed=0;}
 helpButton.addEventListener('click',refreshClear);refreshClear();
 plantClear.onclick=()=>{if(plant.state!=='idle')return;const now=performance.now();if(now-clearArmed>4000){clearArmed=now;plantClear.textContent='한 번 더 누르면 모두 지워집니다';return;}
   plants.clear();clearWritingReplay();plantHover=-1;refreshClear();refreshWords();status.textContent='이 기기에 묻은 캡슐을 모두 지웠습니다';};
 function applyBrush(dt){
   if(!pointer.down||!pointer.inside||resetting||capsule.engaged||plant.state!=='idle')return;
   const distance=Math.hypot(pointer.x-pointer.px,pointer.z-pointer.pz);
   const drawing=mode==='draw';
   const steps=Math.min(32,Math.max(1,Math.ceil(distance/(drawing?.059:.16))));
   for(let i=1;i<=steps;i++){
     const t=i/steps,x=pointer.px+(pointer.x-pointer.px)*t,z=pointer.pz+(pointer.z-pointer.pz)*t;
     if(drawing){
       const previous=writing.stroke?.at(-1);
       if(writing.add(x,z))field.engrave(previous?.[0]??x,previous?.[1]??z,x,z);
     }else{
       field.brush(x,z,mode,pointer.speed,dt/steps);
       if(mode==='sweep'){
         uncoverWriting(x,z,Math.min(distance/steps,.18));
       }
     }
   }
   if(pointer.speed>2.4&&elapsed-lastBurst>.07&&!reduced){const i=burstIndex++%12;bursts.set([pointer.x,pointer.z,elapsed,Math.min(1.5,pointer.speed*.09)],i*4);const d=Math.max(.001,distance);directions.set([(pointer.x-pointer.px)/d,(pointer.z-pointer.pz)/d],i*2);lastBurst=elapsed;}
   pointer.px=pointer.x;pointer.pz=pointer.z;
 }
 function uniforms(p,u,v,projection){gl.useProgram(p);gl.uniform1i(u.uHeight,0);gl.uniform1f(u.uGrid,n);gl.uniformMatrix4fv(u.uView,false,v);gl.uniformMatrix4fv(u.uProjection,false,projection);}
 const introSkip=document.querySelector('#openingSkip');
 const introUI=document.querySelectorAll('header,footer');
 const openingYear=document.querySelector('#openingYear');
 const invitation=document.querySelector('#openingInvitation');
 const kidStoryLength=11;
 const kidStoryWalks=[
   {start:1.55,end:5.45,from:[-.96,.34],to:[-.09,1.72],steps:5},
   {start:5.0,end:8.55,from:[.96,.11],to:[.89,1.37],steps:4}
 ];
 const footprintUniforms=new Float32Array(13*4);
 let kidStoryTime=0;
 const storyEase=(start,end,t)=>{
   const u=Math.max(0,Math.min(1,(t-start)/(end-start)));
   return u*u*(3-2*u);
 };
 function storyWalkProgress(walk,t){
   return storyEase(walk.start,walk.end,t);
 }
 function poseNewbornKids(t){
   kids.world.visible=true;
   const sceneTime=t-2.2;
   for(let i=0;i<2;i++){
     const k=kids.world.kids[i];
     const walk=kidStoryWalks[i];
     const progress=storyWalkProgress(walk,sceneTime);
     const lift=storyEase(.35+i*.64,2.25+i*.67,t);
     const heading=Math.atan2(walk.to[1]-walk.from[1],walk.to[0]-walk.from[0]);
     const rest=Math.atan2(1.05-walk.to[1],.53-walk.to[0]);
     const turn=Math.atan2(Math.sin(rest-heading),Math.cos(rest-heading));
     const glance=storyEase(walk.end,walk.end+.85,sceneTime);
     k.x=walk.from[0]+(walk.to[0]-walk.from[0])*progress;
     k.z=walk.from[1]+(walk.to[1]-walk.from[1])*progress;
     k.h=heading+turn*glance;
     k.wait=0;
     k.rise=lift;
     k.walk=storyEase(walk.start,walk.start+.46,sceneTime)*(1-storyEase(walk.end-.42,walk.end,sceneTime));
     k.crouch=.55*lift*(1-lift)+.24*glance*(1-storyEase(9.3,10.4,sceneTime));
     k.ph=progress*walk.steps*Math.PI;
     k.arm=-.35+.13*Math.sin(k.ph)*k.walk;
   }
 }
 function setStoryFootprints(t){
   let offset=0;
   kidStoryWalks.forEach((walk,i)=>{
     const count=storyWalkProgress(walk,t)*walk.steps;
     const dx=walk.to[0]-walk.from[0],dz=walk.to[1]-walk.from[1];
     const heading=Math.atan2(dz,dx);
     for(let step=0;step<walk.steps;step++){
       const u=(step+.58)/walk.steps;
       const side=(step%2===0?-1:1)*.084;
       const x=walk.from[0]+dx*u-Math.sin(heading)*side;
       const z=walk.from[1]+dz*u+Math.cos(heading)*side;
       const visible=storyEase(step+.45,step+.84,count);
       const worn=i===0?storyEase(4.75+step*.19,6.8+step*.23,t)*.67:0;
       const depth=visible*(1-worn)*(1-storyEase(10.45,11,t));
       if(depth<=0)continue;
       footprintUniforms[offset++]=x;
       footprintUniforms[offset++]=z;
       footprintUniforms[offset++]=heading+(step%2===0?-.15:.15);
       footprintUniforms[offset++]=depth;
     }
   });
   gl.uniform1i(su.uFootprintCount,offset/4);
   if(offset)gl.uniform4fv(su['uFootprints[0]'],footprintUniforms.subarray(0,offset));
 }
 function drawKidStory(t){
   const focus=storyEase(.65,3.05,t)*(1-storyEase(8.7,10.8,t))*.35;
   const shotTarget=[target[0],target[1],target[2]+.43*focus/.35];
   const shotEye=eye.map((value,i)=>value+(shotTarget[i]-value)*focus);
   const v=view(shotEye,shotTarget),projection=perspective(fov,aspect,.1,100);
   lastVP=capMul(projection,v);
   gl.activeTexture(gl.TEXTURE0);
   gl.bindTexture(gl.TEXTURE_2D,texture);
   gl.clearColor(...LOOK.clear,1);
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   uniforms(surface,su,v,projection);
   gl.uniform1f(su.uOpening,-1);
   gl.uniform1f(su.uWindTime,t);
   setStoryFootprints(t);
   gl.uniform1f(su.uLook,LOOK.id);
   gl.uniform3fv(su.uHaze,LOOK.haze);
   gl.uniform3fv(su.uEye,shotEye);
   gl.uniform1f(su.uActive,0);
   gl.uniform4f(su.uCapsule,0,0,1,0);
   gl.uniform4f(su.uCapsuleGlow,0,0,1,0);
   gl.bindVertexArray(surfaceVAO);
   gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
   drawGrains(v,projection,-1,t+storyEase(4.5,6.8,t)*2.6,Math.ceil(grainCount*.24));
   poseNewbornKids(t+2.2);
   const breeze=storyEase(4.3,5.2,t)*(1-storyEase(6.45,7.15,t));
   sound.update({opening:null,wind:breeze*.46});
   kids.draw(v,projection,n,canvas.height,fov);
   invitation.hidden=t<8.95;
   invitation.style.opacity=storyEase(8.95,9.7,t).toFixed(3);
 }
 // The year runs with the data (1990→2026).
 function storyText(t){
   const yearAlpha=Math.min(1,Math.max(0,(t-8.2)/.8))*(1-Math.min(1,Math.max(0,(t-21.3)/1.1)));
   openingYear.hidden=yearAlpha<=0;
   if(yearAlpha>0){const y=String(storyYear(t));if(openingYear.textContent!==y)openingYear.textContent=y;openingYear.style.opacity=yearAlpha.toFixed(3);}
 }
 function finishOpening(keepStoryPoses=false){
   opening.stop();
   openingWaiting=false;
   openingStart.hidden=true;
   openingScore.pause();
   openingSound.hidden=true;
   document.body.classList.remove('opening-daylight');
   if(keepStoryPoses===true){
     kids.world.kids.slice(2).forEach(k=>{k.wait=k.delay;});
   }else kids.emerge();
   openingYear.hidden=true;
   invitation.hidden=true;
   document.body.classList.remove('opening-active');
   document.body.classList.add('opening-landed');
   introUI.forEach(element=>{element.inert=false;});
   introSkip.hidden=true;
   if(document.activeElement===introSkip)canvas.focus({preventScroll:true});
 }
 function playOpening(from=0,waitForChoice=false){
   openingWaiting=waitForChoice;
   waitingWidth=0;waitingHeight=0;
   soundOpeningT=from;
   kidStoryTime=0;
   kids.hide();
   opening.setVisitors(plants.items);
   try{opening.start();opening.elapsed=from;opening.clock=from;}catch(error){console.error('Opening unavailable',error);finishOpening();return;}
   if(!help.hidden)toggleHelp(false);
   clearWritingReplay();setMode(mode);
   stopHandsForPointer();release();pointer.inside=false;
   document.body.classList.remove('quiet','opening-landed');
   document.body.classList.add('opening-active');
   introUI.forEach(element=>{element.inert=true;});
   openingStart.hidden=!openingWaiting;
   introSkip.hidden=openingWaiting;
   openingSound.hidden=openingWaiting;
   syncOpeningScore(true);
   last=performance.now();
 }
 introSkip.onclick=finishOpening;
 function drawGrains(v,projection,openingTime,windTime=elapsed,pointCount=grainCount){
   uniforms(grain,gu,v,projection);
   gl.uniform4fv(gu['uBursts[0]'],bursts);
   gl.uniform2fv(gu['uDirections[0]'],directions);
   gl.uniform1f(gu.uTime,elapsed);
   gl.uniform1f(gu.uWindTime,reduced?-1:windTime);
   gl.uniform1f(gu.uDpr,dpr);
   gl.uniform1f(gu.uOpening,openingTime);
   gl.bindVertexArray(grainVAO);gl.enable(gl.BLEND);
   gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
   gl.drawArrays(gl.POINTS,0,pointCount);
   gl.depthMask(true);gl.disable(gl.BLEND);gl.bindVertexArray(null);
 }
 function drawOpening(){
   const t=opening.elapsed;
   document.body.classList.toggle('opening-daylight',t>27.8);
   const deaths=opening.story?.deaths;
   if(t>soundOpeningT){const n=Math.min(3,deathsBetween(deaths,soundOpeningT,t));for(let i=0;i<n;i++)sound.crumble();}
   soundOpeningT=t;sound.update({opening:t,deaths});
   const shot=openingShot(t,aspect,eye,target,fov);
   const v=view(shot.eye,shot.target),projection=perspective(shot.fov,aspect,.1,100);
   // The opening paints the night sky into its own frame; the sand is drawn into it, then light,
   // bloom and the dawn grade go onto the screen. The last frame is exactly the live view.
   opening.begin(canvas.width,canvas.height);
   gl.activeTexture(gl.TEXTURE0);
   gl.bindTexture(gl.TEXTURE_2D,texture);
   if(t>=12.1){
     uniforms(surface,su,v,projection);
     gl.uniform1i(su.uFootprintCount,0);
     gl.uniform1f(su.uOpening,t);
     gl.uniform1f(su.uWindTime,reduced?-1:elapsed);
     gl.uniform1f(su.uLook,LOOK.id);gl.uniform3fv(su.uHaze,LOOK.haze);
     gl.uniform3fv(su.uEye,shot.eye);
     gl.uniform1f(su.uActive,0);
     gl.uniform4f(su.uCapsule,0,0,1,0);
     gl.uniform4f(su.uCapsuleGlow,0,0,1,0);
     gl.bindVertexArray(surfaceVAO);
     gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
     if(t>=24.2)drawGrains(v,projection,t);
   }
   if(!reduced&&t>=28.8){
     poseNewbornKids(t-28.8);
     kids.draw(v,projection,n,canvas.height,shot.fov);
   }
   opening.draw(shot,v,projection,n,canvas.height);
   storyText(t);
 }
 const artworkMenu=document.querySelector('#artworkMenu');
 document.addEventListener('pointerdown',event=>{
   if(artworkMenu.open&&!artworkMenu.contains(event.target))artworkMenu.open=false;
 });
 artworkMenu.addEventListener('keydown',event=>{
   if(event.key==='Escape'&&artworkMenu.open){
     event.stopPropagation();
     artworkMenu.open=false;
     artworkMenu.querySelector('summary').focus();
   }
 });
 canvas.addEventListener('pointerdown',()=>{if(!opening.active)document.body.classList.remove('opening-landed');});
 addEventListener('keydown',e=>{if(!opening.active&&['1','2','3','ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(e.key))document.body.classList.remove('opening-landed');});
 document.querySelector('footer').addEventListener('click',()=>document.body.classList.remove('opening-landed'));
 const diagnostics={renderer:'WebGL2',grid:n,grains:grainCount,fps:0,quality:quality,sample:(x,z)=>field.sample(x,z),get energy(){return field.velocity.reduce((s,v)=>s+v*v,0)},get mode(){return mode},get active(){return pointer.down},get input(){return inputSource},get camera(){return handCamera?.state},get cameraError(){return handCamera?.lastError},capsule,get words(){return capsuleWords},get opening(){return {active:opening.active,seconds:opening.elapsed}},get kids(){return kids.world.kids.map(k=>({x:+k.x.toFixed(2),z:+k.z.toFixed(2),state:k.state,rise:+k.rise.toFixed(2)}))},plants,get plantState(){return plant.state},plantSeek(t){if(plant.state==='animating')plant.t=t;return plant.t}};window.sandStudy=diagnostics;
 function frame(now){requestAnimationFrame(frame);if(hidden)return;
   const wallDelta=Math.max(0,(now-last)/1000);last=now;
   if(opening.active){
     idle.touch(performance.now());
     if(openingWaiting||scoreStarting&&opening.elapsed===0){
       if(waitingWidth!==canvas.width||waitingHeight!==canvas.height){
         waitingWidth=canvas.width;waitingHeight=canvas.height;
         drawOpening();
       }
       return;
     }
     if(!opening.advance(wallDelta)){syncOpeningScore();drawOpening();return;}
     if(!reduced&&kidStoryTime<kidStoryLength){
       syncOpeningScore();
       drawKidStory(kidStoryTime);
       kidStoryTime+=wallDelta;
       return;
     }
     if(!reduced){
       drawKidStory(kidStoryLength);
       setMode('draw');
     }
     finishOpening(!reduced);
   }
   const dt=Math.min(wallDelta,.05);elapsed+=dt;accumulator+=dt;
   if(inputSource==='hand'&&now-pointer.lastMove>220)release();
   updateWriting(now);
   if(now-pointer.lastMove>80)pointer.speed*=.85;
   // Clamp catch-up to prevent a long pause from destabilizing the solver.
   let count=0;while(accumulator>=1/60&&count++<3){applyBrush(1/60);field.step();accumulator-=1/60;}
   updateIdle(now,Math.min(wallDelta,.25));
   sound.update({opening:null,sweep:pointer.down&&pointer.inside&&plant.state==='idle'&&!capsule.engaged?pointer.speed:0,drawing:mode==='draw',wind:windPower});
   if(!pointer.down){pointer.px=pointer.x;pointer.pz=pointer.z;}
   // Hold the same view for rendering and ray casting throughout an interaction.
   const steady=reduced||pointer.down||pointer.inside||['starting','running'].includes(handCamera?.state)
     ||capsule.engaged||plant.state!=='idle'||composer.open;
   if(!steady){
     const ease=1-Math.exp(-dt*1.25);
     eye[0]+=(Math.sin(elapsed*.15)*.18-eye[0])*ease;
     target[0]+=(Math.sin(elapsed*.15)*.07-target[0])*ease;
   }
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,n,n,gl.RG,gl.FLOAT,field.renderHeights());
   capsule.update(dt,elapsed);capsuleStatus();const planting=updatePlanting(dt),garden=plantScene(planting);
   for(let i=0;i<2;i++)parallax[i]+=(parallaxTarget[i]-parallax[i])*Math.min(1,dt*1.2);
   const cam=capsule.camera(eye,target,parallax),shadow=capsule.shadowUniforms();
   if(planting){const f=planting.focus,k=planting.env;cam.eye=cam.eye.map((v,i)=>v+([f[0]-.35,f[1]+1.75,f[2]+2.9][i]-v)*.82*k);cam.target=cam.target.map((v,i)=>v+([f[0],f[1]+.3,f[2]][i]-v)*k);}
   gl.clearColor(...LOOK.clear,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);const v=view(cam.eye,cam.target),projection=perspective(fov,aspect,.1,100);lastVP=capMul(projection,v);
   uniforms(surface,su,v,projection);gl.uniform1i(su.uFootprintCount,0);gl.uniform1f(su.uOpening,-1);gl.uniform1f(su.uWindTime,reduced?-1:elapsed);gl.uniform1f(su.uLook,LOOK.id);gl.uniform3fv(su.uHaze,LOOK.haze);gl.uniform3fv(su.uEye,cam.eye);gl.uniform2f(su.uBrush,pointer.x,pointer.z);gl.uniform1f(su.uRadius,plant.state==='placing'?.42:mode==='draw'?.21:mode==='gather'?.7:.84);gl.uniform1f(su.uActive,pointer.inside&&!capsule.engaged&&plant.state!=='animating'?(plant.state==='placing'?1.1:.5):0);gl.uniform4fv(su.uCapsule,shadow.capsule);gl.uniform4fv(su.uCapsuleGlow,shadow.glow);gl.bindVertexArray(surfaceVAO);gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
   capsule.drawOpaque(v,projection,cam.eye);capsule.drawMinisOpaque(v,projection,cam.eye,garden.minis);if(planting?.light)capsule.drawLights(v,projection,[planting.light],{halo:false});
   drawGrains(v,projection,-1);
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
   kids.step(dt,{pointer:{...pointer,still:!pointer.down&&now-pointer.lastMove>600},quiet:mode==='draw'||composer.open||plant.state!=='idle'||capsule.engaged});
   kids.draw(v,projection,n,canvas.height,fov);
   capsule.drawTransparent(v,projection,cam.eye,{time:elapsed,dpr});capsule.drawMinisGlass(v,projection,cam.eye,garden.minis);capsule.drawLights(v,projection,garden.markers,{core:false,through:true});if(planting?.light)capsule.drawLights(v,projection,[planting.light],{core:false});updateCapsuleLabel();animateWritingTransfer();
   drawWind(Math.min(wallDelta,.25),now);
   const writingReplayAvailable=!capsule.engaged&&plant.state==='idle'&&help.hidden&&!composer.open&&!consent.open&&!posterDialogOpen()&&!resetting;
   renderWritingReplay(now,writingReplayAvailable&&mode!=='draw');
   frames++;frameTime+=dt;if(now-statsTime>2500){const fps=frames/frameTime;diagnostics.fps=Math.round(fps);diagnostics.quality=quality;if(fps<35&&quality>1&&elapsed>5){quality=Math.max(1,quality-.25);resize();}frames=0;frameTime=0;statsTime=now;}
 }

 // ── 전시 대기 모드 ─────────────────────────────────────────────
 // No input for a while: wind wears the sand and handwriting smooth, grains blow across,
 // and words from the data rise out of the sand and crumble. After a long silence the sand
 // is reset and the opening plays again for the next visitor (with the words left so far).
 const idleConfig=idleSettings(location.search),idle=new IdleWatch(idleConfig);
 const windLayer=document.querySelector('#windLayer'),windContext=windLayer.getContext('2d'),ghostYear=document.querySelector('#ghostYear');
 const windGrains=new WindGrains(mobile?80:120);
 let idleState='awake',windPower=0,windDrawn=false,ghost=null,ghostRecent=[],nextGhostAt=0,seenMove=0,exhibitResetting=false;
 const wakeUp=()=>idle.touch(performance.now());
 for(const type of ['pointerdown','pointermove','keydown','wheel','touchstart'])addEventListener(type,wakeUp,{capture:true,passive:true});
 function clearGhost(){
   if(ghost)for(const c of ghost.cells)field.ghost[c.k]=0;
   ghost=null;ghostYear.hidden=true;
 }
 function spawnGhost(now){
   const avoid=[[BIG_CAPSULE[0],BIG_CAPSULE[1],1.7],...plants.items.map(r=>[r.x,r.z,1.1])];
   const pick=pickApparition(baseWords,Math.random,avoid,ghostRecent);
   if(!pick)return;
   ghost={...pick,cells:ghostCells(pick.word.term,canvasMask,pick.x,pick.z,n),t:0};
   ghostRecent=[...ghostRecent,pick.word.term].slice(-8);
   ghostYear.textContent=lifeLine(pick.word);
 }
 function updateGhost(dt,awake){
   if(!ghost)return;
   // Waking up hurries the word back into the sand.
   ghost.t+=dt*(awake?3:1);
   if(ghost.t>=GHOST_LENGTH){clearGhost();return;}
   for(const c of ghost.cells)field.ghost[c.k]=c.v*.15*ghostEnvelope(ghost.t,c.jitter);
   const at=capProjectScreen([ghost.x,field.sample(ghost.x,ghost.z+.95)+.05,ghost.z+.95]);
   const alpha=ghostEnvelope(ghost.t,.15);
   ghostYear.hidden=!at||alpha<.02;
   if(at){ghostYear.style.left=`${at[0]}px`;ghostYear.style.top=`${at[1]}px`;ghostYear.style.opacity=(alpha*.85).toFixed(3);}
 }
 function updateIdle(frameNow,dt){
   if(!idleConfig.enabled)return;
   // One clock for every idle decision: input handlers stamp performance.now() too.
   const now=performance.now();
   if(pointer.lastMove>seenMove){seenMove=pointer.lastMove;idle.touch(now);}
   const busy=plant.state==='animating'||pointer.down||resetting||exhibitResetting||posterDialogOpen();
   if(busy)idle.touch(now);
   const phase=idle.phase(now),target=phase==='awake'?0:idle.windStrength(now);
   windPower+=(target-windPower)*Math.min(1,dt*(target>windPower?.9:3.5));
   if(phase!=='awake'&&idleState==='awake'){
     idleState='wind';nextGhostAt=now+3500;
     document.body.classList.add('idle');
     document.querySelector('#guidance').textContent='손을 뻗어 모래를 쓸어보세요';
   }else if(phase==='awake'&&idleState!=='awake'){
     idleState='awake';document.body.classList.remove('idle');setMode(mode);
   }
   if(windPower>.01){
     const left=field.weather(dt,windPower);
     // An unfinished handwriting the wind has erased is let go.
     if(left<.03&&writing.strokes.length&&plant.state==='idle'&&!composer.open)writing.clear();
   }
   if(phase!=='awake'&&!ghost&&now>=nextGhostAt){spawnGhost(now);nextGhostAt=now+(GHOST_LENGTH+idleConfig.every-GHOST_LENGTH*.5)*1000;}
   updateGhost(dt,phase==='awake');
   if(phase==='reset'&&!exhibitResetting)exhibitReset();
 }
 function exhibitReset(){
   exhibitResetting=true;
   if(composer.open)composer.close();
   if(posterDialog.open)posterDialog.close();
   if(!help.hidden)toggleHelp(false);
   if(plant.state==='placing')cancelPlacing();
   if(capsule.engaged)capsule.close();
   const settle=()=>{
     if(capsule.engaged){setTimeout(settle,300);return;}
     clearGhost();reset();
     setTimeout(()=>{exhibitResetting=false;document.body.classList.remove('idle');idleState='awake';windPower=0;playOpening();idle.touch(performance.now());},700);
   };
   settle();
 }
 function drawWind(dt,now){
   const show=windPower>.01&&!reduced;
   if(!show){if(windDrawn){windContext.clearRect(0,0,windLayer.width,windLayer.height);windDrawn=false;}return;}
   if(windLayer.width!==Math.round(width*dpr)||windLayer.height!==Math.round(height*dpr)){windLayer.width=Math.round(width*dpr);windLayer.height=Math.round(height*dpr);}
   windGrains.step(dt,windPower,now/1000);
   const ctx=windContext;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);ctx.lineCap='round';
   for(const g of windGrains.grains){
     if(g.px===undefined)continue;
     const a=capProjectScreen([g.px,field.sample(g.px,g.pz)+g.py,g.pz]),b=capProjectScreen([g.x,field.sample(g.x,g.z)+g.y,g.z]);
     if(!a||!b)continue;
     // Grains live over the sand: fade out toward the rim of the lit ellipse.
     const edge=Math.min(1,(1.02-Math.hypot(g.x/6.4,g.z/5.3))/.3);
     const alpha=windPower*g.life*Math.max(0,edge)*(.2+.28*Math.min(1,g.y*4));
     if(alpha<.01)continue;
     ctx.strokeStyle=LOOK.id===1?`rgba(96,74,46,${(alpha*.9).toFixed(3)})`:`rgba(232,208,164,${alpha.toFixed(3)})`;ctx.lineWidth=.8+g.y*1.6;
     ctx.beginPath();ctx.moveTo(a[0]-(b[0]-a[0])*2,a[1]-(b[1]-a[1])*2);ctx.lineTo(b[0],b[1]);ctx.stroke();
   }
   windDrawn=true;
 }

 // ── 나의 말 포스터 ────────────────────────────────────────────
 const posterDialogOpen=()=>document.querySelector('#posterPreview').open;
 const posterButton=document.querySelector('#posterButton');
 let posterRecord=null;
 function showPoster(record){
   posterRecord=record??null;
   posterButton.hidden=!posterRecord;
 }
 // Preview first: the visitor sees the print, can rename it, pick night or day, then save.
 const posterDialog=document.querySelector('#posterPreview'),posterCanvas=document.querySelector('#posterCanvas');
 const posterTerm=document.querySelector('#posterTerm'),posterMemory=document.querySelector('#posterMemory');
 const posterTones=[...document.querySelectorAll('.poster-tone button')];
 let posterTone='night',posterFrame=0;
 const posterIndex=()=>Math.max(1,plants.items.findIndex(r=>r.id===posterRecord?.id)+1);
 const posterEdits=()=>({term:posterTerm.value,memory:posterMemory.value});
 function renderPoster(){
   posterFrame=0;
   if(!posterRecord)return;
   drawPoster(posterCanvas,posterRecord,{index:posterIndex(),words:baseWords,mask:canvasMask,strokeMask:canvasStrokeMask,tone:posterTone,edits:posterEdits()});
 }
 const queuePoster=()=>{if(!posterFrame)posterFrame=requestAnimationFrame(renderPoster);};
 function setPosterTone(tone){posterTone=tone;for(const b of posterTones)b.setAttribute('aria-pressed',String(b.dataset.tone===tone));queuePoster();}
 posterButton.onclick=()=>{
   if(!posterRecord)return;
   posterTerm.value=posterRecord.term&&posterRecord.term!=='손글씨'?posterRecord.term:'';
   posterMemory.value=posterRecord.memory??'';
   setPosterTone(LOOK.id===1?'day':'night');
   renderPoster();
   posterDialog.showModal();
   posterTerm.focus();
 };
 posterTerm.addEventListener('input',queuePoster);
 posterMemory.addEventListener('input',queuePoster);
 for(const b of posterTones)b.onclick=()=>setPosterTone(b.dataset.tone);
 document.querySelector('#posterClose').onclick=()=>posterDialog.close();
 document.querySelector('#posterForm').addEventListener('submit',async e=>{
   e.preventDefault();
   if(!posterRecord)return;
   if(posterFrame){cancelAnimationFrame(posterFrame);renderPoster();}
   const edited={...posterRecord,term:posterTerm.value.trim()||'손글씨',memory:posterMemory.value};
   const file=await downloadPoster(posterCanvas,posterText(edited,posterIndex()).file);
   status.textContent=file?`나의 말 포스터를 저장했어요 · ${file}`:'포스터를 만들지 못했어요';
   posterDialog.close();
 });
 addEventListener('resize',clearWritingReplay);
 restoreBurialMounds();
 const previewTransition=new URLSearchParams(location.search).has('transition');
 playOpening(previewTransition?23.8:0,!previewTransition);
 requestAnimationFrame(frame);
}
