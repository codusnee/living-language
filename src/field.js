// Deterministic, fixed-step heightfield. No DOM/WebGL dependency.
export const SIZE=14;
export class SandField {
  constructor(n=160){this.n=n;this.base=new Float32Array(n*n);this.height=new Float32Array(n*n);this.velocity=new Float32Array(n*n);this.next=new Float32Array(n*n);this.sculpt=new Float32Array(n*n);this.time=0;this.cut=new Float32Array(n*n);this.ghost=new Float32Array(n*n);this.ridge=new Float32Array(n*n);this.textureData=new Float32Array(n*n*2);this.reset();}
  reset(){const n=this.n;for(let z=0;z<n;z++)for(let x=0;x<n;x++){
    const u=(x/(n-1)-.5)*SIZE,v=(z/(n-1)-.5)*SIZE;
    const envelope=Math.exp(-.014*(u*u+v*v));
    const dunes=.33*Math.sin(u*.61+v*.34)+.21*Math.sin(v*.83-u*.29)+.09*Math.cos(u*1.32+v*.72);
    const ripples=.035*Math.sin(u*13+v*3+2*Math.sin(v*.71)+dunes*7);
    this.base[z*n+x]=.1+(dunes+ripples)*envelope;
  }this.height.set(this.base);this.velocity.fill(0);this.next.fill(0);this.sculpt.fill(0);this.ghost.fill(0);this.clearEngraving();}
  sample(x,z,heights=this.height,engraving=heights===this.height){
    const n=this.n;
    const u=Math.max(0,Math.min(n-1.001,(x/SIZE+.5)*(n-1)));
    const v=Math.max(0,Math.min(n-1.001,(z/SIZE+.5)*(n-1)));
    const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=j*n+i;
    const read=index=>heights[index]+(engraving?this.ghost[index]+this.ridge[index]*(1-this.cut[index])-.24*this.cut[index]:0);
    return (read(k)*(1-a)+read(k+1)*a)*(1-b)+(read(k+n)*(1-a)+read(k+n+1)*a)*b;
  }
  clearEngraving(){this.cut.fill(0);this.ridge.fill(0);}
  engrave(x0,z0,x1,z1){
    if(!Number.isFinite(x0+z0+x1+z1))return;
    const n=this.n,cell=SIZE/(n-1),limit=.36;
    const grid=value=>(value+SIZE/2)/cell;
    const dx=x1-x0,dz=z1-z0,length2=dx*dx+dz*dz;
    const startX=Math.max(1,Math.floor(grid(Math.min(x0,x1)-limit)));
    const endX=Math.min(n-2,Math.ceil(grid(Math.max(x0,x1)+limit)));
    const startZ=Math.max(1,Math.floor(grid(Math.min(z0,z1)-limit)));
    const endZ=Math.min(n-2,Math.ceil(grid(Math.max(z0,z1)+limit)));
    for(let j=startZ;j<=endZ;j++)for(let i=startX;i<=endX;i++){
      const px=i*cell-SIZE/2-x0,pz=j*cell-SIZE/2-z0;
      const t=length2?Math.max(0,Math.min(1,(px*dx+pz*dz)/length2)):0;
      const d=Math.hypot(px-t*dx,pz-t*dz);
      if(d>=limit)continue;
      const k=j*n+i;
      const groove=Math.max(0,1-(d/.18)**2)**2;
      const edge=Math.max(0,1-((d-.215)/.106)**2)**2;
      const clumps=.58+.42*(.5+.5*Math.sin(i*34.13+j*71.71));
      this.cut[k]=Math.max(this.cut[k],groove);
      this.ridge[k]=Math.max(this.ridge[k],edge*.14*clumps);
    }
  }
  // Wind: sculpted sand and engraved strokes relax back toward the dunes over `seconds`.
  // Returns how much engraving is left (0 = the wind has erased every stroke).
  weather(seconds,strength=1){
    if(!(seconds>0)||!(strength>0))return this.engravingLeft();
    const sand=Math.exp(-seconds*strength/14),marks=Math.exp(-seconds*strength/9);
    for(let i=0;i<this.sculpt.length;i++){this.sculpt[i]*=sand;this.cut[i]*=marks;this.ridge[i]*=marks;}
    return this.engravingLeft();
  }
  engravingLeft(){let most=0;for(let i=0;i<this.cut.length;i++)if(this.cut[i]>most)most=this.cut[i];return most;}
  renderHeights(){
    for(let i=0;i<this.height.length;i++){
      this.textureData[i*2]=this.height[i]+this.ghost[i]+this.ridge[i]*(1-this.cut[i])-.24*this.cut[i];
      this.textureData[i*2+1]=this.cut[i];
    }
    return this.textureData;
  }
  brush(x,z,mode,speed=0,dt=1/60){
    if(!Number.isFinite(x+z+speed+dt))return;
    const n=this.n,r=mode==='draw'?.19:mode==='gather'?.68:.8;
    const cx=(x/SIZE+.5)*(n-1),cz=(z/SIZE+.5)*(n-1),extent=Math.ceil(r*3*(n-1)/SIZE);
    const strength=Math.min(1,Math.max(0,dt)*60),boost=1+Math.min(speed,12)*.045;
    for(let j=Math.max(1,Math.floor(cz-extent));j<Math.min(n-1,cz+extent);j++)for(let i=Math.max(1,Math.floor(cx-extent));i<Math.min(n-1,cx+extent);i++){
      const dx=(i-cx)*SIZE/(n-1),dz=(j-cz)*SIZE/(n-1),q=(dx*dx+dz*dz)/(r*r),core=Math.exp(-q*2),rim=Math.exp(-q*.55)*.275;
      const k=j*n+i;const sign=mode==='gather'?1:-1;
      const amount=(core-rim)*sign*(mode==='draw'?.027:.016)*strength*boost;
      this.sculpt[k]=Math.max(-1,Math.min(1.65,this.sculpt[k]+amount));
      this.velocity[k]+=(core-rim)*sign*.002*strength*boost;
    }
  }
  step(){const n=this.n;for(let j=1;j<n-1;j++)for(let i=1;i<n-1;i++){
    const k=j*n+i,h=this.height[k]-this.base[k],lap=(this.height[k-1]-this.base[k-1])+(this.height[k+1]-this.base[k+1])+(this.height[k-n]-this.base[k-n])+(this.height[k+n]-this.base[k+n])-4*h;
    this.sculpt[k]*=.99972;
    const v=(this.velocity[k]+lap*.19+(this.sculpt[k]-h)*.024)*.91;
    this.next[k]=Math.max(-1.8,Math.min(2.4,this.height[k]+v));this.velocity[k]=v;
  }for(let j=1;j<n-1;j++)for(let i=1;i<n-1;i++)this.height[j*n+i]=this.next[j*n+i];this.time+=1/60;}
}
