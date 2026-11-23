import {HandCamera,preferredHandCamera,handWithTimeout} from './hand-camera.js';
import {SandField,SIZE} from './field.js';
import {view,perspective,ray} from './math.js';
import {surfaceVertex,surfaceFragment,grainVertex,grainFragment} from './shaders.js';
import {TimeCapsule,capMul} from './capsule.js';
import {loadWords} from './words.js';
const canvas=document.querySelector('#sand'),status=document.querySelector('#state');
const fail=message=>{document.querySelector('#errorMessage').textContent=message;document.querySelector('#error').hidden=false;};
const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'});
if(!gl){fail('WebGL 2를 사용할 수 없습니다. 브라우저의 하드웨어 가속을 켜거나 최신 Safari·Chrome에서 다시 열어주세요.');}
else{try{start();}catch(error){console.error(error);fail('그래픽 초기화에 실패했습니다. '+error.message);}}
function start(){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const mobile=matchMedia('(max-width:700px)').matches;
 const field=new SandField(mobile?128:160),n=field.n;
 let inputSource='pointer',handCamera=null;
 let mode='sweep',width=1,height=1,dpr=1,quality=mobile?1.25:1.7;
 let eye=[0,9,11.5],target=[0,0,0],fov=.74,aspect=1;
 let pointer={x:0,z:0,px:0,pz:0,down:false,inside:false,speed:0,lastMove:0,clientX:0,clientY:0,keyboard:false};
 let pointerId=null,hidden=false,accumulator=0,last=performance.now(),elapsed=0,burstIndex=0,lastBurst=-10,frames=0,frameTime=0,statsTime=0,resetting=false;
 const bursts=new Float32Array(48),directions=new Float32Array(24);for(let i=0;i<12;i++)bursts[i*4+2]=-100;
 function program(vs,fs){const p=gl.createProgram();for(const [type,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));gl.attachShader(p,s);gl.deleteShader(s);}gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;}
 const surface=program(surfaceVertex,surfaceFragment),grain=program(grainVertex,grainFragment);
 const locations=p=>Object.fromEntries(['uHeight','uGrid','uView','uProjection','uEye','uBrush','uRadius','uActive','uBursts[0]','uDirections[0]','uTime','uDpr','uCapsule','uCapsuleGlow'].map(k=>[k,gl.getUniformLocation(p,k)]));
 const su=locations(surface),gu=locations(grain);
 const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.R32F,n,n,0,gl.RED,gl.FLOAT,field.height);
 function attribute(p,data,size){const vao=gl.createVertexArray();gl.bindVertexArray(vao);const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);const a=gl.getAttribLocation(p,'aPosition');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,size,gl.FLOAT,false,0,0);return vao;}
 const vertices=new Float32Array(n*n*2);let k=0;for(let j=0;j<n;j++)for(let i=0;i<n;i++){vertices[k++]=(i/(n-1)-.5)*SIZE;vertices[k++]=(j/(n-1)-.5)*SIZE;}
 const indices=new Uint16Array((n-1)*(n-1)*6);k=0;for(let j=0;j<n-1;j++)for(let i=0;i<n-1;i++){const a=j*n+i;for(const index of [a,a+n,a+1,a+1,a+n,a+n+1])indices[k++]=index;}
 const surfaceVAO=attribute(surface,vertices,2);const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
 const grainCount=mobile?65000:155000;const points=new Float32Array(grainCount*3);let seed=1024;function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}for(let i=0;i<grainCount;i++){points[i*3]=(random()-.5)*SIZE;points[i*3+1]=random();points[i*3+2]=(random()-.5)*SIZE;}
 const grainVAO=attribute(grain,points,3);gl.bindVertexArray(null);
 // Stage 4: time capsule shares this WebGL2 context; data loads asynchronously and is optional.
 const capsule=new TimeCapsule(gl,{field,reduced});let capsuleWords=0,lastVP=null,parallax=[0,0],parallaxTarget=[0,0],capsuleStage='off';
 loadWords().then(words=>{capsuleWords=words.length;if(words.length&&!capsule.engaged)capsule.setWords(words);});
 gl.enable(gl.DEPTH_TEST);gl.clearColor(.043,.047,.046,1);
 function resize(){width=canvas.clientWidth;height=canvas.clientHeight;aspect=width/height;dpr=Math.min(devicePixelRatio||1,quality);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);gl.viewport(0,0,canvas.width,canvas.height);fov=aspect<.8?1.02:.74;eye=aspect<.8?[0,12.8,15.5]:[0,9,11.5];}
 addEventListener('resize',resize);resize();
 function world(clientX,clientY){const rect=canvas.getBoundingClientRect();const r=ray((clientX-rect.left)/width*2-1,1-(clientY-rect.top)/height*2,eye,target,fov,aspect);let t=-eye[1]/r[1];for(let i=0;i<5;i++)t=(field.sample(eye[0]+r[0]*t,eye[2]+r[2]*t)-eye[1])/r[1];return {x:eye[0]+r[0]*t,z:eye[2]+r[2]*t};}
 function updatePointer(e){if(handCamera?.state==='running'||handCamera?.state==='starting')return;pointer.keyboard=false;const p=world(e.clientX,e.clientY),now=performance.now();const delta=(now-pointer.lastMove)/1000;pointer.speed=delta>0&&delta<.15?Math.min(20,Math.hypot(p.x-pointer.x,p.z-pointer.z)/delta):0;pointer.x=p.x;pointer.z=p.z;pointer.inside=Math.hypot(p.x/6.4,p.z/5.3)<.97;pointer.lastMove=now;pointer.clientX=e.clientX;pointer.clientY=e.clientY;}
 function ndc(e){const rect=canvas.getBoundingClientRect();return [(e.clientX-rect.left)/width*2-1,1-(e.clientY-rect.top)/height*2];}
 canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;
   if(capsule.engaged){const [x,y]=ndc(e);if(capsule.exploring&&lastVP){const i=capsule.pick(lastVP,x,y,aspect);capsule.pinned=i;capsule.hover=i;}return;}
   if(lastVP&&pointerId===null){const [x,y]=ndc(e);if(capsule.hits(lastVP,x,y,aspect)){openCapsule();return;}}
   if(pointerId!==null)return;stopHandsForPointer();updatePointer(e);pointer.px=pointer.x;pointer.pz=pointer.z;pointer.down=true;pointerId=e.pointerId;canvas.setPointerCapture(e.pointerId);canvas.focus({preventScroll:true});document.body.classList.add('working');document.querySelector('#arrival').style.display='none';});
 canvas.addEventListener('pointermove',e=>{
   if(capsule.engaged){const [x,y]=ndc(e);parallaxTarget=[x,y];if(capsule.exploring&&lastVP&&handCamera?.state!=='running')capsule.hover=capsule.pick(lastVP,x,y,aspect);canvas.style.cursor=capsule.hover>=0?'pointer':'';return;}
   if(lastVP&&pointerId===null&&handCamera?.state!=='running'){const [x,y]=ndc(e);canvas.style.cursor=capsule.hits(lastVP,x,y,aspect)?'pointer':'';}
   if(pointerId!==null&&e.pointerId!==pointerId)return;updatePointer(e);});
 function release(){pointer.down=false;pointer.speed=0;pointerId=null;document.body.classList.remove('working');}
 canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);canvas.addEventListener('lostpointercapture',release);canvas.addEventListener('pointerleave',()=>{if(!pointer.down)pointer.inside=false;});addEventListener('blur',release);
 function setMode(next){mode=next;document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));document.querySelector('#guidance').textContent=({sweep:'누른 채 움직여 모래를 쓸어보세요',gather:'한곳을 누르고 있으면 모래가 모여듭니다',draw:'누른 채 천천히, 모래 위에 선을 남겨보세요'})[mode];}
 document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{stopHandsForPointer();setMode(b.dataset.mode);});
 function reset(){if(capsule.engaged)return;resetting=true;release();status.textContent='모래가 다시 고르게 놓입니다';setTimeout(()=>{field.reset();bursts.fill(0);for(let i=0;i<12;i++)bursts[i*4+2]=-100;resetting=false;status.textContent=handCamera?.state==='running'?'손으로 참여 중':'순간의 지형 · 4단계 연구';},500);}
 document.querySelector('#reset').onclick=reset;
 const help=document.querySelector('#help'),helpButton=document.querySelector('#helpButton');function toggleHelp(open){help.hidden=!open;helpButton.setAttribute('aria-expanded',String(open));release();if(open)document.querySelector('#closeHelp').focus();else helpButton.focus();}helpButton.onclick=()=>toggleHelp(help.hidden);document.querySelector('#closeHelp').onclick=()=>toggleHelp(false);
 document.querySelector('#fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{status.textContent='브라우저 메뉴에서 전체 화면을 선택해주세요';}};
 document.addEventListener('fullscreenchange',()=>document.querySelector('#fullscreen').textContent=document.fullscreenElement?'전체 화면 나가기':'전체 화면');
 addEventListener('keydown',e=>{if(document.querySelector('#cameraConsent').open)return;if(e.target.tagName==='BUTTON'&&[' ','Enter'].includes(e.key))return;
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
 document.addEventListener('visibilitychange',()=>{hidden=document.hidden;if(hidden&&handCamera?.state!=='off')handCamera?.stop('카메라를 껐어요. 돌아오면 다시 켜주세요.');release();last=performance.now();accumulator=0;});
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();hidden=true;handCamera?.stop();release();fail('그래픽 연결이 중단됐습니다. 다시 열기를 눌러 복구해주세요.');});

 const cameraButton=document.querySelector('#cameraButton'),consent=document.querySelector('#cameraConsent');
 const video=document.querySelector('#handVideo'),preview=document.querySelector('#cameraPreview'),previewToggle=document.querySelector('#previewToggle');
 function stopHandsForPointer(){
   if(handCamera&&(handCamera.state==='starting'||handCamera.state==='running'))handCamera.stop();
   inputSource='pointer';
 }
 function showCameraState(state,message){
   cameraButton.textContent=state==='starting'?'준비 취소':state==='running'?'카메라 끄기':'손으로 참여';
   cameraButton.setAttribute('aria-pressed',String(state==='running'));
   previewToggle.disabled=state!=='running';
   if(state!=='running'){previewToggle.checked=false;preview.classList.remove('visible');}
   status.textContent=message;
   if(state==='off'||state==='error'){inputSource='pointer';release();setMode(mode);}
 }
 handCamera=new HandCamera({video,onState:showCameraState,onSample:sample=>{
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
 previewToggle.onchange=()=>preview.classList.toggle('visible',previewToggle.checked&&handCamera.state==='running');
 addEventListener('pagehide',()=>handCamera.stop());
 addEventListener('blur',()=>{if(handCamera.state==='running')handCamera.stop('창을 벗어나 카메라를 껐어요. 다시 켜서 참여해주세요.');});
 // ── Stage 4: capsule view controls ──
 const capsuleButton=document.querySelector('#capsuleButton'),capsuleLabel=document.querySelector('#capsuleLabel'),capsuleCursor=document.querySelector('#capsuleCursor');
 let dwell={index:-1,since:0},fistSince=0,labelIndex=-2;
 function openCapsule(){if(!help.hidden)toggleHelp(false);release();pointer.inside=false;capsule.open();document.body.classList.add('capsule-view');document.querySelector('#arrival').style.display='none';}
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
   if(next==='off'){status.textContent=hand?'손으로 참여 중':'순간의 지형 · 4단계 연구';setMode(mode);}
   else if(next==='opening')status.textContent='캡슐이 열립니다';
   else if(next==='closing')status.textContent='기억이 캡슐로 돌아갑니다';
   else status.textContent=!capsule.hasData?'단어 데이터가 아직 연결되지 않았습니다 · Esc 닫기':hand?'손끝을 구체 위에 머물러 보세요 · 주먹을 쥐면 닫힙니다':'구체 위에 머물러 보세요 · ← → 탐색 · Esc 닫기';
 }
 function updateCapsuleLabel(){
   const i=capsule.exploring?capsule.selected:-1,info=i>=0?capsule.info(i):null;
   if(!info){if(labelIndex!==-1){capsuleLabel.classList.remove('visible');labelIndex=-1;}return;}
   if(i!==labelIndex){labelIndex=i;
     capsuleLabel.querySelector('h3').textContent=info.term;
     const years=[info.born&&`${info.born} ${info.raw?'탄생':'첫 관측'}`,info.peakYear&&`${info.peakYear} 정점`,info.deathYear&&(info.deathPredicted?`${info.deathYear} 소멸 예측(모델 추정)`:`${info.deathYear} 소멸`)].filter(Boolean).join(' · ');
     capsuleLabel.querySelector('.phase').textContent=[info.phase&&(info.phase+(info.derived?' (추이 기반)':'')),years].filter(Boolean).join('  ·  ');
     capsuleLabel.querySelector('.meaning').textContent=info.meaning||'';
     const svg=capsuleLabel.querySelector('svg'),v=info.series;
     if(v.length>1){const max=Math.max(...v)||1;svg.querySelector('polyline').setAttribute('points',v.map((y,k)=>`${(k/(v.length-1)*120).toFixed(1)},${(26-y/max*24).toFixed(1)}`).join(' '));svg.style.display='';}else svg.style.display='none';
   }
   const s=capProjectScreen(capsule.positions[i]);if(!s)return;
   const flip=s[0]>width-300;capsuleLabel.classList.toggle('flip',flip);capsuleLabel.style.transform=`translate(${Math.round(flip?s[0]-22-capsuleLabel.offsetWidth:s[0]+22)}px,${Math.round(s[1]-14)}px)`;capsuleLabel.classList.add('visible');
 }
 function capProjectScreen(p){if(!lastVP)return null;const m=lastVP,w=m[3]*p[0]+m[7]*p[1]+m[11]*p[2]+m[15];if(w<=0)return null;return [((m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12])/w*.5+.5)*width,(.5-(m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13])/w*.5)*height];}
 function applyBrush(dt){if(!pointer.down||!pointer.inside||resetting||capsule.engaged)return;const distance=Math.hypot(pointer.x-pointer.px,pointer.z-pointer.pz);const steps=Math.min(32,Math.max(1,Math.ceil(distance/(mode==='draw'?.065:.16))));for(let i=1;i<=steps;i++){const t=i/steps;field.brush(pointer.px+(pointer.x-pointer.px)*t,pointer.pz+(pointer.z-pointer.pz)*t,mode,pointer.speed,dt/steps);}
   if(pointer.speed>2.4&&elapsed-lastBurst>.07&&!reduced){const i=burstIndex++%12;bursts.set([pointer.x,pointer.z,elapsed,Math.min(1.5,pointer.speed*.09)],i*4);const d=Math.max(.001,distance);directions.set([(pointer.x-pointer.px)/d,(pointer.z-pointer.pz)/d],i*2);lastBurst=elapsed;}
   pointer.px=pointer.x;pointer.pz=pointer.z;
 }
 function uniforms(p,u,v,projection){gl.useProgram(p);gl.uniform1i(u.uHeight,0);gl.uniform1f(u.uGrid,n);gl.uniformMatrix4fv(u.uView,false,v);gl.uniformMatrix4fv(u.uProjection,false,projection);}
 const diagnostics={renderer:'WebGL2',grid:n,grains:grainCount,fps:0,quality:quality,sample:(x,z)=>field.sample(x,z),get energy(){return field.velocity.reduce((s,v)=>s+v*v,0)},get mode(){return mode},get active(){return pointer.down},get input(){return inputSource},get camera(){return handCamera?.state},get cameraError(){return handCamera?.lastError},capsule,get words(){return capsuleWords}};window.sandStudy=diagnostics;
 function frame(now){requestAnimationFrame(frame);if(hidden)return;const dt=Math.min((now-last)/1000,.05);last=now;elapsed+=dt;accumulator+=dt;
   if(inputSource==='hand'&&now-pointer.lastMove>220)release();
   if(now-pointer.lastMove>80)pointer.speed*=.85;
   // Clamp catch-up to prevent a long pause from destabilizing the solver.
   let count=0;while(accumulator>=1/60&&count++<3){applyBrush(1/60);field.step();accumulator-=1/60;}
   if(!pointer.down){pointer.px=pointer.x;pointer.pz=pointer.z;}
   if(!reduced&&!pointer.down){eye[0]=Math.sin(elapsed*.055)*.10;}
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,n,n,gl.RED,gl.FLOAT,field.height);
   capsule.update(dt,elapsed);capsuleStatus();
   for(let i=0;i<2;i++)parallax[i]+=(parallaxTarget[i]-parallax[i])*Math.min(1,dt*1.2);
   const cam=capsule.camera(eye,target,parallax),shadow=capsule.shadowUniforms();
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);const v=view(cam.eye,cam.target),projection=perspective(fov,aspect,.1,100);lastVP=capMul(projection,v);
   uniforms(surface,su,v,projection);gl.uniform3fv(su.uEye,cam.eye);gl.uniform2f(su.uBrush,pointer.x,pointer.z);gl.uniform1f(su.uRadius,mode==='draw'?.21:mode==='gather'?.7:.84);gl.uniform1f(su.uActive,pointer.inside&&!capsule.engaged?.5:0);gl.uniform4fv(su.uCapsule,shadow.capsule);gl.uniform4fv(su.uCapsuleGlow,shadow.glow);gl.bindVertexArray(surfaceVAO);gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
   capsule.drawOpaque(v,projection,cam.eye);
   uniforms(grain,gu,v,projection);gl.uniform4fv(gu['uBursts[0]'],bursts);gl.uniform2fv(gu['uDirections[0]'],directions);gl.uniform1f(gu.uTime,elapsed);gl.uniform1f(gu.uDpr,dpr);gl.bindVertexArray(grainVAO);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);gl.drawArrays(gl.POINTS,0,grainCount);gl.depthMask(true);gl.disable(gl.BLEND);gl.bindVertexArray(null);
   capsule.drawTransparent(v,projection,cam.eye,{time:elapsed,dpr});updateCapsuleLabel();
   frames++;frameTime+=dt;if(now-statsTime>2500){const fps=frames/frameTime;diagnostics.fps=Math.round(fps);diagnostics.quality=quality;if(fps<35&&quality>1&&elapsed>5){quality=Math.max(1,quality-.25);resize();}frames=0;frameTime=0;statsTime=now;}
 }
 requestAnimationFrame(frame);
}
