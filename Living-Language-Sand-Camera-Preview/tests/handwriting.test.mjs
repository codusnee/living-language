import test from 'node:test';
import assert from 'node:assert/strict';
import {SandWriting} from '../dist/src/handwriting.js';
import {PlantStore,plantedAsWords,PLANT_KEY} from '../dist/src/planted.js';

test('idle confirmation is postponed whenever a new stroke begins',()=>{
  const ink=new SandWriting();
  ink.add(0,0);ink.add(.4,.2);ink.end(100);
  assert.equal(ink.ready(1599),false);
  assert.equal(ink.ready(1600),true);
  ink.add(.4,.8);
  assert.equal(ink.ready(4000),false);
  ink.end(4000);
  assert.equal(ink.ready(5500),true);
  assert.deepEqual(ink.strokes,[[[0,0],[.4,.2]],[[.4,.8]]]);
});

test('new handwriting round trips without a title beside old capsules',()=>{
  const old={id:'old',term:'안녕',memory:'',x:0,z:0,createdAt:'2025-01-01T00:00:00Z'};
  const data=new Map([[PLANT_KEY,JSON.stringify([old])]]);
  const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  const strokes=[[[0,0],[1,2]],[[1,0]]];
  assert.equal(new PlantStore(storage).add({x:1,z:1,handwriting:strokes}).saved,true);
  const records=new PlantStore(storage).items;
  assert.deepEqual(records[0],old);
  assert.deepEqual(plantedAsWords(records)[1].handwriting,strokes);
  assert.equal(records[1].term,'손글씨');
});
