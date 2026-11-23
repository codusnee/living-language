export const sub=(a,b)=>a.map((v,i)=>v-b[i]);
export const norm=a=>{const l=Math.hypot(...a);return a.map(v=>v/l)};
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export function cameraBasis(eye,target){const forward=norm(sub(target,eye)),right=norm(cross(forward,[0,1,0])),up=cross(right,forward);return {forward,right,up};}
export function view(eye,target){const {forward:f,right:r,up:u}=cameraBasis(eye,target);return new Float32Array([r[0],u[0],-f[0],0,r[1],u[1],-f[1],0,r[2],u[2],-f[2],0,-dot(r,eye),-dot(u,eye),dot(f,eye),1]);}
export function perspective(fov,aspect,near,far){const f=1/Math.tan(fov/2),nf=1/(near-far);return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*nf,-1,0,0,2*far*near*nf,0]);}
export function ray(ndcX,ndcY,eye,target,fov,aspect){const b=cameraBasis(eye,target),s=Math.tan(fov/2);return norm(b.forward.map((v,i)=>v+b.right[i]*ndcX*s*aspect+b.up[i]*ndcY*s));}
