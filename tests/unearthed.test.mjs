import test from 'node:test';
import assert from 'node:assert/strict';
import {UnearthedWord,SAND_TRAIL_LANDING} from '../dist/src/unearthed.js';

test('a local sweep uncovers the scene, which ends at eight seconds and resets',()=>{
  const ctx={
    setTransform(){},clearRect(){},fillRect(){},setLineDash(){},
    beginPath(){},ellipse(){},stroke(){}
  };
  const canvas={getContext:()=>ctx}, year={style:{}};
  const scene=new UnearthedWord(canvas,year,{x:-1.45,z:.25,reduced:false});
  scene.word={term:'멘붕',born:2011,peakYear:2012,deathYear:2021};
  scene.grains=[{x:-.2,z:0,exposure:0,size:.5,dx:1,dz:1},{x:.2,z:0,exposure:0,size:.5,dx:1,dz:1}];
  const render=(dt,enabled=true)=>scene.render(dt,enabled,800,600,1,([x,y,z])=>[400+x*60,300-y*60+z*30],()=>0);

  assert.equal(scene.sweep(4,4,2),false);
  assert.equal(scene.sweep(-1.45,.25,.15),false);
  assert.equal(scene.sweep(-1.45,.25,.25),true);
  render(1);
  assert.equal(year.textContent,'2011 · 탄생');
  render(4,false);
  assert.equal(scene.elapsed,1);
  render(2);
  assert.equal(year.textContent,'2012 · 정점');
  render(2);
  assert.equal(year.textContent,'2021 · 소멸');
  render(3);
  assert.equal(scene.state,'finished');
  assert.equal(canvas.hidden,true);
  scene.reset();
  assert.equal(scene.state,'buried');
  assert(scene.grains.every(grain=>grain.exposure===0));
});

test('a settled word finishes on the surface and stays there until reset',()=>{
  let grainsDrawn=0;
  const ctx={setTransform(){},clearRect(){},fillRect(){grainsDrawn++;}};
  const canvas={getContext:()=>ctx},year={style:{}};
  const scene=new UnearthedWord(canvas,year,{x:1.65,z:1.5,reduced:false});
  scene.word={term:'짱',phase:'settled',born:2000,peakYear:2014};
  scene.grains=[{x:0,z:0,exposure:0,size:.5,dx:1,dz:1}];
  const render=dt=>scene.render(dt,true,800,600,1,([x,y,z])=>[400+x*60,300-y*60+z*30],()=>0);

  assert.equal(scene.sweep(-1.85,.25,1),false);
  assert.equal(scene.sweep(1.65,1.5,1),true);
  render(5);
  assert.equal(year.textContent,'정착');
  render(3);
  assert.equal(scene.state,'finished');
  assert.equal(canvas.hidden,false);
  assert.equal(year.hidden,true);
  const before=grainsDrawn;
  render(1);
  assert(grainsDrawn>before);
  scene.reset();
  assert.equal(canvas.hidden,true);
  assert.equal(scene.grains[0].exposure,0);
});

test('the moving grains travel toward the next site and stop at landing',()=>{
  const positions=[];
  const canvas={getContext:()=>({fillRect(x,z){positions.push([x,z]);}})};
  const scene=new UnearthedWord(canvas,{}, {x:-1.85,z:.25,reduced:false});
  const target={x:1.65,z:1.5};
  const draw=time=>{
    positions.length=0;
    scene.drawSandTrail(target,time,([x,y,z])=>[x,z],()=>0);
    return positions.map(([x])=>x);
  };
  assert.deepEqual(draw(4.6),[]);
  assert(Math.max(...draw(5.4))<0);
  assert(Math.min(...draw(7.6))>1);
  assert.deepEqual(draw(SAND_TRAIL_LANDING+.01),[]);
});
