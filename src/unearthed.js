const UNEARTHED_DURATION=8;
export const SAND_TRAIL_LANDING=7.65;
// Colours of the dug-up word: gold for the night stage, ink when the work is shown in daylight.
export const UNEARTHED_INK={hint:'#d8bf91',hintAlpha:.28,lit:'#e7c899',dim:'#bda078',shade:'#3e2d1c',trail:'#e2bc85'};
export function setUnearthedInk(day){
  Object.assign(UNEARTHED_INK,day
    ?{hint:'#4a3a26',hintAlpha:.5,lit:'#35271a',dim:'#5e4a30',shade:'#f6ecd8',trail:'#3c2b19'}
    :{hint:'#d8bf91',hintAlpha:.28,lit:'#e7c899',dim:'#bda078',shade:'#3e2d1c',trail:'#e2bc85'});
}
const unearthEase=(a,b,value)=>{
  const t=Math.max(0,Math.min(1,(value-a)/(b-a)));
  return t*t*(3-2*t);
};

export class UnearthedWord {
  constructor(canvas,year,{x,z,reduced}){
    this.canvas=canvas;
    this.ctx=canvas.getContext('2d');
    this.year=year;
    this.x=x;
    this.z=z;
    this.reduced=reduced;
    this.reset();
  }

  setWord(word){
    if(!this.ctx||!word||this.word)return;
    const mask=document.createElement('canvas');
    mask.width=240;
    mask.height=124;
    const ctx=mask.getContext('2d',{willReadFrequently:true});
    ctx.font='700 88px Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.fillText(word.term,120,63);
    const pixels=ctx.getImageData(0,0,240,124).data;
    let seed=912;
    const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    this.grains=[];
    for(let y=1;y<124;y+=2){
      for(let x=1;x<240;x+=2){
        if(pixels[(y*240+x)*4+3]<128)continue;
        this.grains.push({
          x:(x-120+rand()-.5)/64,z:(y-62+rand()-.5)/81,
          size:rand(),dx:(rand()-.35)*2.5,dz:(rand()-.5)*1.8,exposure:0
        });
      }
    }
    if(this.grains.length)this.word=word;
  }

  reset(){
    this.state='buried';
    this.elapsed=0;
    this.covered=0;
    this.year.hidden=true;
    this.canvas.hidden=true;
    for(const grain of this.grains??[])grain.exposure=0;
  }

  sweep(x,z,distance){
    if(!this.word||this.state!=='buried'||distance<=0)return false;
    const dx=x-this.x,dz=z-this.z;
    if(Math.abs(dx)>2.45||Math.abs(dz)>1.55)return false;
    for(const grain of this.grains){
      if(grain.exposure>=1)continue;
      const reach=1-unearthEase(.14,.91,Math.hypot(grain.x-dx,grain.z-dz));
      grain.exposure+=distance*reach*3.3;
      if(grain.exposure>=1)this.covered++;
    }
    if(this.covered<this.grains.length*.63)return false;
    this.state='playing';
    return true;
  }

  render(dt,enabled,width,height,dpr,project,sample,destination=null){
    const settled=this.word?.phase==='settled';
    if(!this.word||!enabled||(this.state==='finished'&&!settled)){
      this.canvas.hidden=true;
      this.year.hidden=true;
      return;
    }
    if(this.state==='playing'){
      this.elapsed+=dt;
      if(this.elapsed>=UNEARTHED_DURATION){
        this.state='finished';
        this.elapsed=UNEARTHED_DURATION;
        if(!settled){
          this.canvas.hidden=true;
          this.year.hidden=true;
          return;
        }
      }
    }
    const y=sample(this.x,this.z)+.025;
    const origin=project([this.x,y,this.z]);
    const right=project([this.x+1,y,this.z]);
    const front=project([this.x,y,this.z+1]);
    const up=project([this.x,y+1,this.z]);
    if(!origin||!right||!front||!up)return;
    const pixelWidth=Math.round(width*dpr),pixelHeight=Math.round(height*dpr);
    if(this.canvas.width!==pixelWidth||this.canvas.height!==pixelHeight){
      this.canvas.width=pixelWidth;
      this.canvas.height=pixelHeight;
    }
    this.canvas.hidden=false;
    const {ctx}=this;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,width,height);
    const [ox,oy]=origin;
    const t=this.elapsed,playing=this.state==='playing';
    const revealed=this.state!=='buried';
    const lift=revealed?unearthEase(.08,2.35,t):0;
    const land=settled?unearthEase(3.8,7.4,t):0;
    const scatter=this.reduced?0:settled?.22*(unearthEase(2.9,4.7,t)-unearthEase(4.7,7.4,t)):unearthEase(3.45,7.65,t);
    const fade=settled?1:1-unearthEase(4.65,7.85,t);
    const rise=this.reduced?0:lift*(1-land);
    if(!revealed&&this.covered<this.grains.length*.23){
      ctx.globalAlpha=UNEARTHED_INK.hintAlpha*(1-this.covered/(this.grains.length*.23));
      ctx.strokeStyle=UNEARTHED_INK.hint;
      ctx.setLineDash([1,6]);
      ctx.beginPath();
      ctx.ellipse(ox,oy,36,13,0,0,Math.PI*2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const rx=right[0]-ox,ry=right[1]-oy;
    const zx=(front[0]-ox)*(1-rise)-(up[0]-ox)*rise;
    const zy=(front[1]-oy)*(1-rise)-(up[1]-oy)*rise;
    const scale=Math.max(.72,Math.min(1.42,Math.abs(rx)/65));
    ctx.fillStyle=revealed?UNEARTHED_INK.lit:UNEARTHED_INK.dim;
    for(const grain of this.grains){
      const exposed=revealed?Math.max(Math.min(1,grain.exposure),lift):Math.min(1,grain.exposure);
      if(exposed<.055)continue;
      const x=grain.x+grain.dx*scatter,z=grain.z+grain.dz*scatter;
      const px=ox+x*rx+z*zx,py=oy+x*ry+z*zy-rise*20;
      const size=scale*(.75+grain.size);
      if(land>0){
        ctx.fillStyle=UNEARTHED_INK.shade;
        ctx.globalAlpha=land*(.22+grain.size*.4);
        ctx.fillRect(px+.8,py+1.5,size,size);
        ctx.fillStyle=UNEARTHED_INK.lit;
      }
      ctx.globalAlpha=exposed*fade*(.26+grain.size*.58)*(.63+.37*lift);
      ctx.fillRect(px,py,size,size);
    }
    if(playing&&destination?.word&&!this.reduced){
      this.drawSandTrail(destination,t,project,sample);
    }
    ctx.globalAlpha=1;
    this.year.hidden=!playing;
    if(playing){
      const [year,label]=t<2.35?[this.word.born,'탄생']:t<4.65?[this.word.peakYear,'정점']:settled?[null,'정착']:[this.word.deathYear,'소멸'];
      const caption=year?year+' · '+label:label;
      if(this.year.textContent!==caption)this.year.textContent=caption;
      this.year.style.left=ox+'px';
      this.year.style.top=(oy+Math.max(41,70*scale-rise*14))+'px';
    }
  }

  drawSandTrail(destination,time,project,sample){
    const {ctx}=this;
    ctx.fillStyle=UNEARTHED_INK.trail;
    for(let i=0;i<24;i++){
      const delay=(i%8)*.14;
      const progress=(time-4.68-delay)/(SAND_TRAIL_LANDING-4.68-delay);
      if(progress<=0||progress>=1)continue;
      const spread=Math.sin(Math.PI*progress);
      const x=this.x+(destination.x-this.x)*progress+Math.sin(i*9.1)*(.55-.38*progress);
      const z=this.z+(destination.z-this.z)*progress+Math.cos(i*4.7)*(.34-.22*progress);
      const lift=.72*(1-progress)+spread*(.42+(i%5)*.13);
      const screen=project([x,sample(x,z)+lift,z]);
      if(!screen)continue;
      ctx.globalAlpha=unearthEase(0,.14,progress)*(1-unearthEase(.9,1,progress))*(.49+(i%4)*.12);
      const size=1.1+(i%3)*.46;
      ctx.fillRect(screen[0],screen[1],size,size);
    }
  }

}
