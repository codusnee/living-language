// Geometric gesture classification and filtering; independent from camera/DOM.
const handDistance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,(a.z??0)-(b.z??0));
const handClamp=(x,min,max)=>Math.max(min,Math.min(max,x));
export function classifyHand(landmarks){
  if(!Array.isArray(landmarks)||landmarks.length!==21||landmarks.some(p=>!p||!Number.isFinite(p.x+p.y+(p.z??0))))return null;
  const palm=handDistance(landmarks[0],landmarks[9]);
  if(palm<.035||palm>.6)return null;
  const extended=[5,9,13,17].map(mcp=>{
    const a=landmarks[mcp],b=landmarks[mcp+1],c=landmarks[mcp+3],w=landmarks[0];
    const ab=[a.x-b.x,a.y-b.y,(a.z??0)-(b.z??0)],cb=[c.x-b.x,c.y-b.y,(c.z??0)-(b.z??0)];
    const cosine=ab.reduce((sum,v,i)=>sum+v*cb[i],0)/(Math.hypot(...ab)*Math.hypot(...cb)+1e-8);
    return cosine<-.65&&handDistance(c,w)>handDistance(b,w)*1.12;
  });
  const count=extended.filter(Boolean).length;
  if(count>=3)return 'sweep';
  if(extended[0]&&count===1)return 'draw';
  if(count===0){
    // Require all fingertips near their MCPs; ambiguous side poses are neutral.
    const curled=[5,9,13,17].every(mcp=>handDistance(landmarks[mcp+3],landmarks[mcp])<palm*.85);
    if(curled)return 'gather';
  }
  return null;
}

export class HandInputFilter {
  constructor(){this.reset();}
  reset(){this.candidate=null;this.mode=null;this.since=0;this.last=0;this.position=null;this.motion=false;}
  update(landmarks,now){
    const next=classifyHand(landmarks);
    if(!next){this.reset();return null;}
    if(now-this.last>240&&this.last)this.reset();
    if(next!==this.candidate){this.candidate=next;this.since=now;}
    // Release immediately during transitions; only commit after a stable dwell.
    if(next!==this.mode&&now-this.since>=180){this.mode=next;this.position=null;this.motion=false;}
    const ready=next===this.mode;
    const anchor=next==='draw'?landmarks[8]:{
      x:(landmarks[0].x+landmarks[5].x+landmarks[9].x+landmarks[17].x)/4,
      y:(landmarks[0].y+landmarks[5].y+landmarks[9].y+landmarks[17].y)/4
    };
    // Use the central camera region; mirrored horizontally like a mirror.
    const x=handClamp((1-anchor.x-.16)/.68,0,1),y=handClamp((anchor.y-.16)/.68,0,1);
    const dt=handClamp((now-this.last)/1000,.001,.12);this.last=now;
    let speed=0;
    if(!this.position)this.position={x,y};
    else {const alpha=1-Math.exp(-dt/.065),px=this.position.x,py=this.position.y;
      this.position.x+=(x-px)*alpha;this.position.y+=(y-py)*alpha;
      speed=Math.hypot(this.position.x-px,this.position.y-py)/dt;
    }
    if(this.motion&&speed<.035)this.motion=false;
    else if(!this.motion&&speed>.065)this.motion=true;
    return {x:this.position.x,y:this.position.y,mode:this.mode,ready,active:ready&&(next==='gather'||this.motion),speed};
  }
}

export function cameraErrorMessage(error,phase='장치 연결'){
  const code=error?.name||'Error',constraint=error?.constraint||'브라우저가 항목을 제공하지 않음';
  if(code==='OverconstrainedError')return `${phase} 실패 · ${code} · 조건: ${constraint}. 카메라 목록을 새로고침해 다시 선택해주세요.`;
  const messages={OverconstrainedError:'선택한 카메라에 연결하지 못했어요. 카메라 목록에서 다시 선택해주세요.',NotAllowedError:'카메라 권한이 허용되지 않았어요. 마우스로 계속 참여할 수 있어요.',NotFoundError:'연결된 카메라를 찾지 못했어요. 마우스로 계속 참여할 수 있어요.',NotReadableError:'다른 앱이 카메라를 사용 중이거나 장치에 접근할 수 없어요.',SecurityError:'카메라는 localhost 또는 HTTPS에서 열어주세요.',TimeoutError:'카메라 또는 손 모델 준비가 지연됐어요. 연결을 확인한 뒤 다시 시도해주세요.'};
  return `${phase} · ${code}: ${messages[code]||'손 인식을 준비하지 못했어요. 인터넷 연결을 확인하거나 마우스로 참여해주세요.'}`;
}
