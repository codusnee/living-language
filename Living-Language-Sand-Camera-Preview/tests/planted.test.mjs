import test from 'node:test';
import assert from 'node:assert/strict';
import {PlantStore,validatePlant,plantedAsWords,PLANT_KEY,PLANT_LIMIT} from '../dist/src/planted.js';
const memoryStorage=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),raw:m};};

test('validation trims, strips markup characters and enforces lengths',()=>{
  assert.equal(validatePlant('  ').ok,false);
  assert.deepEqual(validatePlant('  멘붕 <b>  ','  기억\n한 줄 '),{ok:true,term:'멘붕 b',memory:'기억 한 줄'});
  assert.equal(validatePlant('가'.repeat(12)).ok,true);assert.equal(validatePlant('가'.repeat(13)).ok,false);
  assert.equal(validatePlant('말','가'.repeat(81)).ok,false);
});
test('store persists, reloads, ignores corrupt data and clears',()=>{
  const storage=memoryStorage(),a=new PlantStore(storage);
  const r=a.add({term:'오늘의 말',memory:'발표 전날',x:1.23456,z:-.5,now:new Date('2026-11-23T01:00:00Z')});
  assert(r.ok&&r.saved);assert.equal(r.record.x,1.235);
  const b=new PlantStore(storage);assert.equal(b.items.length,1);assert.equal(b.items[0].term,'오늘의 말');
  storage.setItem(PLANT_KEY,'{broken');assert.deepEqual(new PlantStore(storage).items,[]);
  storage.setItem(PLANT_KEY,JSON.stringify([{id:'x',term:'',x:0,z:0,createdAt:'2026-01-01'},{id:'y',term:'ok',memory:'',x:0,z:0,createdAt:'2026-01-01'}]));
  assert.deepEqual(new PlantStore(storage).items.map(i=>i.id),['y']);
  b.clear();assert.deepEqual(new PlantStore(storage).items,[]);
});
test('limit, invalid position and unavailable storage are reported, never thrown',()=>{
  const s=new PlantStore(memoryStorage());for(let i=0;i<PLANT_LIMIT;i++)assert(s.add({term:'말'+i,x:i,z:0}).ok);
  assert.equal(s.add({term:'넘침',x:0,z:0}).ok,false);
  assert.equal(new PlantStore(memoryStorage()).add({term:'말',x:NaN,z:0}).ok,false);
  const broken={getItem:()=>null,setItem:()=>{throw new Error('quota');}},r=new PlantStore(broken).add({term:'말',x:0,z:0});
  assert(r.ok);assert.equal(r.saved,false);
  const none=new PlantStore(null).add({term:'말',x:0,z:0});assert(none.ok);assert.equal(none.saved,false);
});
test('planted words become newborn constellation words',()=>{
  const [w]=plantedAsWords([{id:'a',term:'나의 말',memory:'',x:0,z:0,createdAt:'2026-11-23T00:00:00Z'}]);
  assert.equal(w.phase,'user');assert.equal(w.vitality,1);assert.equal(w.born,2026);assert.equal(w.meaning,null);
});
