import {HandInputFilter,cameraErrorMessage} from './hand-input.js';

export function handWithTimeout(promise,ms,dispose=()=>{}){
  let expired=false,timer;
  return new Promise((resolve,reject)=>{
    timer=setTimeout(()=>{expired=true;const error=new Error('Timed out');error.name='TimeoutError';reject(error);},ms);
    Promise.resolve(promise).then(value=>{if(expired){dispose(value);return;}clearTimeout(timer);resolve(value);},error=>{clearTimeout(timer);if(!expired)reject(error);});
  });
}
const stopHandStream=stream=>stream?.getTracks().forEach(track=>track.stop());

export function preferredHandCamera(devices){
  return devices.find(device=>device.kind==='videoinput'&&device.deviceId&&
    !/iphone|ipad|continuity|desk\s*view|아이폰|연속성|데스크\s*뷰/i.test(device.label)&&
    /facetime|built[ -]?in|integrated|internal|macbook|내장/i.test(device.label))?.deviceId??'';
}

// Open the chosen camera at its native format; do not impose an FPS ceiling.
// An expired deviceId can be refreshed only when the exact same label is unique.
export async function openSelectedHandCamera({deviceId,label='',getMedia,enumerate=async()=>[],isCurrent=()=>true}){
  const request=id=>handWithTimeout(getMedia({video:{deviceId:{exact:id}},audio:false}),30000,stopHandStream);
  try{return await request(deviceId);}
  catch(error){
    if(error.name!=='OverconstrainedError'||(error.constraint&&error.constraint!=='deviceId')||!label||!isCurrent())throw error;
    let devices;try{devices=await enumerate();}catch{throw error;}
    if(!isCurrent())throw error;
    const same=devices.filter(d=>d.kind==='videoinput'&&d.label===label&&d.deviceId);
    if(same.length!==1||same[0].deviceId===deviceId)throw error;
    return await request(same[0].deviceId);
  }
}

export async function loadHandDetector(){
  // Pin JS and WASM to the same published release. Loaded only on opt-in.
  const base='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const {FilesetResolver,HandLandmarker}=await import(base+'/vision_bundle.mjs');
  const vision=await FilesetResolver.forVisionTasks(base+'/wasm');
  const options={runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.65,minHandPresenceConfidence:.65,minTrackingConfidence:.65,
    baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',delegate:'GPU'}};
  try{return await HandLandmarker.createFromOptions(vision,options);}
  catch{options.baseOptions.delegate='CPU';return await HandLandmarker.createFromOptions(vision,options);}
}

export class HandCamera {
  constructor({video,onState=()=>{},onSample=()=>{},getMedia,enumerate,loadDetector=loadHandDetector,raf,caf,clock}={}){
    this.video=video;this.onState=onState;this.onSample=onSample;
    this.getMedia=getMedia??(constraints=>navigator.mediaDevices.getUserMedia(constraints));
    this.enumerate=enumerate??(()=>navigator.mediaDevices.enumerateDevices());
    this.loadDetector=loadDetector;this.raf=raf??(fn=>requestAnimationFrame(fn));this.caf=caf??(id=>cancelAnimationFrame(id));this.clock=clock??(()=>performance.now());
    this.filter=new HandInputFilter();this.session=0;this.state='off';this.stream=null;this.detector=null;this.frame=null;this.lastVideo=-1;this.lastInference=-Infinity;this.lastSeen=0;this.period=50;
  }
  emit(state,message){this.state=state;this.onState(state,message);}
  async start({deviceId,label=''}={}){
    if(this.state==='starting'||this.state==='running')return;
    if(!deviceId){this.emit('error','연결할 카메라를 먼저 선택해주세요.');return;}
    const token=++this.session;let phase='장치 연결';this.lastError=null;this.emit('starting','카메라 권한을 허용해주세요');
    try{
      const stream=await openSelectedHandCamera({deviceId,label,getMedia:this.getMedia,enumerate:this.enumerate,isCurrent:()=>token===this.session});
      if(token!==this.session){stopHandStream(stream);return;}
      this.stream=stream;this.video.srcObject=stream;
      stream.getVideoTracks().forEach(track=>track.addEventListener('ended',()=>{if(this.stream===stream)this.stop('카메라 연결이 종료됐어요. 마우스로 참여해주세요.');},{once:true}));
      phase='영상 재생';await handWithTimeout(this.video.play(),10000);
      if(token!==this.session)return;
      phase='손 모델 준비';this.emit('starting','손 인식 모델을 불러오는 중 · 다시 누르면 취소');
      const detector=await handWithTimeout(this.loadDetector(),40000,d=>d.close());
      if(token!==this.session){detector.close();return;}
      this.detector=detector;this.filter.reset();this.lastVideo=-1;this.lastInference=-Infinity;this.lastSeen=0;this.period=50;
      this.emit('running','손바닥을 카메라 앞에 보여주세요');
      this.frame=this.raf(now=>this.tick(now,token));
    }catch(error){if(token!==this.session)return;this.lastError={phase,name:error?.name||'Error',constraint:error?.constraint||'',message:error?.message||''};this.stop();this.emit('error',cameraErrorMessage(error,phase));}
  }
  stop(message='마우스로 참여할 수 있어요'){
    ++this.session;if(this.frame!==null)this.caf(this.frame);this.frame=null;
    const stream=this.stream;this.stream=null;stopHandStream(stream);
    this.video.pause();this.video.srcObject=null;
    if(this.detector){try{this.detector.close();}catch{}this.detector=null;}
    this.filter.reset();this.onSample(null);this.emit('off',message);
  }
  tick(now,token){
    if(token!==this.session||this.state!=='running')return;
    try{
      if(this.video.readyState>=2&&this.video.currentTime!==this.lastVideo&&now-this.lastInference>=this.period){
        this.lastVideo=this.video.currentTime;this.lastInference=now;
        const began=this.clock();const result=this.detector.detectForVideo(this.video,now);
        // Synchronous inference runs at 10–20Hz, independent of drawing frequency.
        this.period=Math.max(50,Math.min(100,(this.clock()-began)*2.5));
        const sample=this.filter.update(result.landmarks?.[0],now);
        if(sample)this.lastSeen=now;
        this.onSample(sample);
      }else if(now-this.lastInference>220){this.filter.reset();this.onSample(null);}
      this.frame=this.raf(next=>this.tick(next,token));
    }catch(error){this.stop();this.emit('error','손 추적이 중단됐어요. 마우스로 계속하거나 카메라를 다시 켜주세요.');}
  }
}
