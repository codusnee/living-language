import {cleanHandwriting} from './handwriting.js';
// Visitor-planted capsules. Stored only in this browser (localStorage); the store object
// is the single seam to replace with a server API later. No network, no personal data.
export const PLANT_KEY='living-language.planted.v1';
export const PLANT_LIMIT=60;
const PLANT_TERM_MAX=12,PLANT_MEMORY_MAX=80;
const plantClean=v=>String(v??'').replace(/[\t\n\r]/g,' ').replace(/[\u0000-\u001f\u007f<>]/g,'').replace(/\s+/g,' ').trim();

export function validatePlant(term,memory=''){
  const t=plantClean(term),m=plantClean(memory);
  if(!t)return {ok:false,error:'남길 말을 적어주세요'};
  if([...t].length>PLANT_TERM_MAX)return {ok:false,error:`말은 ${PLANT_TERM_MAX}자까지 묻을 수 있어요`};
  if([...m].length>PLANT_MEMORY_MAX)return {ok:false,error:`기억은 ${PLANT_MEMORY_MAX}자까지 적을 수 있어요`};
  return {ok:true,term:t,memory:m};
}
function plantValid(r){return r&&typeof r==='object'&&typeof r.id==='string'&&validatePlant(r.term,r.memory).ok&&Number.isFinite(r.x)&&Number.isFinite(r.z)&&!Number.isNaN(Date.parse(r.createdAt));}

export class PlantStore {
  constructor(storage=(()=>{try{return globalThis.localStorage??null;}catch{return null;}})()){this.storage=storage;this.persistent=!!storage;this.items=this.read();}
  read(){
    if(!this.storage)return [];
    try{const list=JSON.parse(this.storage.getItem(PLANT_KEY)||'[]');return Array.isArray(list)?list.filter(plantValid).slice(-PLANT_LIMIT).map(record=>{const handwriting=cleanHandwriting(record.handwriting);return handwriting.length?{...record,handwriting}:record;}):[];}
    catch{return [];}
  }
  write(){if(!this.storage){this.persistent=false;return false;}try{this.storage.setItem(PLANT_KEY,JSON.stringify(this.items));this.persistent=true;return true;}catch{this.persistent=false;return false;}}
  get full(){return this.items.length>=PLANT_LIMIT;}
  add({term,memory,x,z,handwriting,now=new Date()}){
    const strokes=cleanHandwriting(handwriting);
    const v=validatePlant(term||(strokes.length?'손글씨':''),memory);if(!v.ok)return {ok:false,error:v.error};
    if(this.full)return {ok:false,error:`이 기기에는 ${PLANT_LIMIT}개까지 묻을 수 있어요`};
    if(!Number.isFinite(x)||!Number.isFinite(z))return {ok:false,error:'묻을 자리를 다시 골라주세요'};
    const id=globalThis.crypto?.randomUUID?.()??`p${now.getTime().toString(36)}${Math.random().toString(36).slice(2,8)}`;
    const record={id,term:v.term,memory:v.memory,x:+x.toFixed(3),z:+z.toFixed(3),createdAt:now.toISOString()};
    if(strokes.length)record.handwriting=strokes;
    this.items.push(record);const saved=this.write();
    return {ok:true,record,saved};
  }
  clear(){this.items=[];return this.write();}
}

// Planted words join the constellation as newborn words.
export function plantedAsWords(items){
  return items.map(r=>({id:'plant-'+r.id,term:r.term,series:[],phase:'user',phaseDerived:false,meaning:r.memory||null,born:new Date(r.createdAt).getFullYear(),peakYear:null,deathYear:null,deathPredicted:false,vitality:1,intensity:null,source:'plant',plantedAt:r.createdAt,handwriting:r.handwriting}));
}
export function plantDate(iso){const d=new Date(iso);return `${d.getFullYear()}.${String(d.getMonth()+1).padStart(2,'0')}.${String(d.getDate()).padStart(2,'0')}`;}
