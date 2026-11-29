import test from 'node:test';
import assert from 'node:assert/strict';
import {capsuleTimeline,CAPSULE_LENGTH,capMul,capProject} from '../dist/src/capsule.js';
import {normalizeWords} from '../dist/src/words.js';

test('timeline starts closed, ends fully open, and is monotonic (so closing is an exact reverse)',()=>{
  assert.deepEqual(capsuleTimeline(0),{view:0,open:0,spread:0});
  const end=capsuleTimeline(CAPSULE_LENGTH);assert.equal(end.view,1);assert.equal(end.open,1);assert.equal(end.spread,1);
  let prev=capsuleTimeline(0);
  for(let t=0;t<=CAPSULE_LENGTH;t+=.05){const p=capsuleTimeline(t);for(const k of ['view','open','spread'])assert(p[k]>=prev[k]-1e-12,`${k} at ${t}`);prev=p;}
});
test('camera arrives before the lid opens, lid opens before spheres spread',()=>{
  const t=capsuleTimeline(2.6);assert(t.view>.8&&t.open===0&&t.spread===0);
  const u=capsuleTimeline(4.5);assert(u.open>.6&&u.spread===0);
});
test('matrix helpers project the origin to the centre',()=>{
  const id=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
  assert.deepEqual(Array.from(capMul(id,id)),Array.from(id));
  assert.deepEqual(capProject(id,[0,0,0]),[0,0,1]);
});
test('word adapter accepts several shapes and never invents values',()=>{
  const a=normalizeWords({words:[{term:'멘붕',series:[{date:'2011-01',value:0},{date:'2012-01',value:10},{date:'2013-01',value:100},{date:'2020-01',value:3}]}]});
  assert.equal(a[0].term,'멘붕');assert.equal(a[0].born,2012);assert.equal(a[0].peakYear,2013);assert.equal(a[0].phase,'faded');assert.equal(a[0].phaseDerived,true);
  const b=normalizeWords([{word:'갓생',status:'정점'},'오운완',null,{term:''}]);
  assert.equal(b.length,2);assert.equal(b[0].phase,'peak');assert.equal(b[0].phaseDerived,false);assert.equal(b[1].born,null);assert.equal(b[1].vitality,null);
  const c=normalizeWords({'소확행':{counts:{2018:5,2019:9,2020:4}}});
  assert.equal(c[0].term,'소확행');assert.equal(c[0].series.length,3);assert.equal(c[0].peakYear,2019);
  assert.deepEqual(normalizeWords('nonsense'),[]);
});
test('analyze.py RAW rows map to phases without inventing a curve',()=>{
  const w=normalizeWords({meta:{now:2026},RAW:[['멘붕',2011,2012,2021,'d'],['즐',1999,2005,2027,'p'],['헐',2005,2026,null,'s'],['옛말',1990,1995,2020,'p']]});
  assert.deepEqual(w.map(x=>x.phase),['faded','declining','settled','faded']);
  assert.equal(w[1].deathPredicted,true);assert.equal(w[0].deathPredicted,false);assert.equal(w[2].deathYear,null);assert.equal(w[3].deathPredicted,true);
  assert.equal(w[0].vitality,0);assert(w[1].vitality>0&&w[1].vitality<.1);assert.equal(w[2].vitality,null);
  assert(w.every(x=>x.series.length===0));
});
