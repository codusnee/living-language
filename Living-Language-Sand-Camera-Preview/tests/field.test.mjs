import test from 'node:test';
import assert from 'node:assert/strict';
import {SandField} from '../dist/src/field.js';
import {ray} from '../dist/src/math.js';
test('gather builds a mound; sweep makes a depression',()=>{for(const mode of ['gather','sweep']){const f=new SandField(80),before=f.sample(0,0);for(let i=0;i<90;i++){f.brush(0,0,mode,0);f.step();}const diff=f.sample(0,0)-before;assert(mode==='gather'?diff>.2:diff<-.2,`${mode}: ${diff}`);}});
test('release settles velocity and leaves a temporary memory',()=>{const f=new SandField(64);for(let i=0;i<60;i++){f.brush(0,0,'gather',8);f.step();}const initial=f.velocity.reduce((s,v)=>s+v*v,0);for(let i=0;i<480;i++)f.step();const after=f.velocity.reduce((s,v)=>s+v*v,0);assert(after<initial*.1);assert(f.sample(0,0)>f.base[Math.floor(64*64/2)]-.5);});
test('long repeated input and edge strokes remain finite and bounded',()=>{const f=new SandField(48);for(let i=0;i<1600;i++){f.brush(Math.sin(i*.04)*6.8,Math.cos(i*.03)*6.8,['gather','draw','sweep'][i%3],20);f.step();}assert(f.height.every(v=>Number.isFinite(v)&&v>=-1.8&&v<=2.4));});
test('reset restores original deterministic terrain',()=>{const f=new SandField(48),original=Array.from(f.height);f.brush(0,0,'draw',10);for(let i=0;i<60;i++)f.step();f.reset();assert.deepEqual(Array.from(f.height),original);assert(f.velocity.every(v=>v===0));});
test('center picking ray hits the intended origin',()=>{const eye=[0,9,11.5],r=ray(0,0,eye,[0,0,0],.74,1.6),t=-eye[1]/r[1];assert(Math.abs(eye[2]+t*r[2])<1e-8);});

test('pending handwriting makes a continuous groove with raised edges and survives settling',()=>{
  for(const size of [128,160]){
    const field=new SandField(size);
    field.engrave(-2,0,2,0);
    const relief=(x,z)=>field.sample(x,z)-field.sample(x,z,field.height,false);
    for(const x of [-1.5,0,1.5])assert.ok(relief(x,0)<-.12);
    assert.ok(relief(0,.22)>.045);
    assert.ok(relief(0,-.22)>.045);
    const before=relief(0,0);
    for(let i=0;i<180;i++)field.step();
    assert.equal(relief(0,0),before);
    assert.ok(field.renderHeights().some((value,i)=>i%2===1&&value>.5));
    field.clearEngraving();
    assert.equal(relief(0,0),0);
  }
});
