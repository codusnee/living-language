import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyHand,HandInputFilter} from '../dist/src/hand-input.js';
export function fixture(mode){
 const points=Array.from({length:21},()=>({x:.5,y:.75,z:0}));points[0]={x:.5,y:.9,z:0};
 for(const [j,mcp] of [5,9,13,17].entries()){
   const x=.36+j*.09,extended=mode==='sweep'||(mode==='draw'&&j===0)||(mode==='neutral'&&j<2);
   points[mcp]={x,y:.65,z:0};points[mcp+1]={x,y:.49,z:0};points[mcp+2]={x,y:extended?.37:.59,z:0};points[mcp+3]={x,y:extended?.25:.7,z:0};
 }return points;
}
test('three gestures and neutral pose distinguishable',()=>{for(const mode of ['sweep','gather','draw'])assert.equal(classifyHand(fixture(mode)),mode);assert.equal(classifyHand(fixture('neutral')),null);assert.equal(classifyHand(null),null);});
test('gesture survives mirror, scale, and in-plane rotation',()=>{for(const mode of ['sweep','gather','draw']){
 const pose=fixture(mode).map(p=>({x:.5+(p.y-.5)*.7,y:.5-(p.x-.5)*.7,z:0}));assert.equal(classifyHand(pose),mode);
 const mirror=fixture(mode).map(p=>({...p,x:1-p.x}));assert.equal(classifyHand(mirror),mode);
}});
test('switch requires dwell and immediately releases old gesture',()=>{const f=new HandInputFilter();assert.equal(f.update(fixture('gather'),100).active,false);assert.equal(f.update(fixture('gather'),290).active,true);assert.equal(f.update(fixture('draw'),310).active,false);assert.equal(f.update(fixture('draw'),480).ready,false);assert.equal(f.update(fixture('draw'),500).mode,'draw');});
test('stationary open palm does not excavate; moving palm activates',()=>{const f=new HandInputFilter();f.update(fixture('sweep'),100);assert.equal(f.update(fixture('sweep'),290).active,false);const moving=fixture('sweep').map(p=>({...p,x:p.x+.08}));assert.equal(f.update(moving,340).active,true);for(let t=390;t<1800;t+=50)f.update(moving,t);assert.equal(f.update(moving,1800).active,false);});
test('tracking loss releases and reacquisition requires fresh dwell',()=>{const f=new HandInputFilter();f.update(fixture('gather'),100);assert(f.update(fixture('gather'),300).active);assert.equal(f.update([],330),null);assert.equal(f.update(fixture('gather'),360).active,false);});
test('mirrored hand moving right maps left, with bounded filtered positions',()=>{const f=new HandInputFilter();f.update(fixture('draw'),100);const before=f.update(fixture('draw'),300);const moved=f.update(fixture('draw').map(p=>({...p,x:p.x+.2})),350);assert(moved.x<before.x);assert(moved.x>=0&&moved.x<=1&&moved.y>=0&&moved.y<=1);});
