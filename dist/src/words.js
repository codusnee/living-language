// Read-only adapter for the word lifecycle data produced by analyze.py (words.json).
// The exact schema of the original file is not yet confirmed, so the adapter accepts
// several common shapes and never invents values: missing fields stay null.
const wordNumber=v=>{const n=typeof v==='string'?Number(v.replace(/,/g,'')):v;return Number.isFinite(n)?n:null;};
const wordYear=v=>{if(v==null)return null;if(typeof v==='number')return v>1900&&v<2200?v:null;const m=String(v).match(/(19|20)\d\d/);return m?Number(m[0]):null;};
const WORD_PHASES={
  birth:'birth',born:'birth',emerging:'birth',new:'birth','탄생':'birth','등장':'birth',
  rising:'rising',rise:'rising',growth:'rising',spreading:'rising',spread:'rising','확산':'rising','상승':'rising','성장':'rising',
  peak:'peak',top:'peak',popular:'peak','정점':'peak','전성기':'peak','유행':'peak',
  declining:'declining',decline:'declining',falling:'declining','쇠퇴':'declining','하락':'declining',
  dead:'faded',extinct:'faded',faded:'faded',obsolete:'faded',vanished:'faded','소멸':'faded','사라짐':'faded','사어':'faded',
  settled:'settled',standard:'settled',established:'settled',stable:'settled','정착':'settled','표준어':'settled','안착':'settled'
};
export const PHASE_LABEL={birth:'탄생',rising:'확산',peak:'정점',declining:'쇠퇴',faded:'소멸',settled:'정착',user:'나의 말'};
function wordSeries(item){
  const raw=item.series??item.observations??item.timeline??item.counts??item.values??item.trend??item.monthly??item.yearly??null;
  if(!raw)return [];
  let points=[];
  if(Array.isArray(raw))points=raw.map((p,i)=>{
    if(typeof p==='number'||typeof p==='string')return {date:null,value:wordNumber(p)};
    if(Array.isArray(p))return {date:p[0],value:wordNumber(p[1])};
    return {date:p.date??p.t??p.period??p.month??p.year??null,value:wordNumber(p.value??p.v??p.count??p.ratio??p.score)};
  });
  else if(typeof raw==='object')points=Object.entries(raw).map(([date,value])=>({date,value:wordNumber(value)}));
  return points.filter(p=>p.value!==null);
}
function wordPhaseFromSeries(series){
  // Derived only from observed values; labelled as derived in the UI.
  if(series.length<3)return null;
  const values=series.map(p=>p.value),peak=Math.max(...values);if(!(peak>0))return null;
  const peakAt=values.indexOf(peak),last=values[values.length-1]/peak,position=peakAt/(values.length-1);
  if(last<.08)return 'faded';
  if(position>.9)return last>.85?'peak':'rising';
  if(last>.75)return 'peak';
  return 'declining';
}
// analyze.py output: {meta:{now,rules}, RAW:[[term,birth,peak,death|null,'d'|'p'|'s',searchKey?]]}
// d = 소멸(관측), p = 소멸 예측(death는 모델 추정 연도), s = 정착(death 없음).
function wordsFromRaw(raw){
  const now=wordNumber(raw.meta?.now)??new Date().getFullYear();
  return raw.RAW.map((row,index)=>{
    if(!Array.isArray(row)||!row[0])return null;
    const [term,birth,peak,death,code,key]=row,b=wordYear(birth),p=wordYear(peak),d=wordYear(death);
    const predicted=code==='p'&&d!==null;
    const phase=code==='s'?'settled':code==='d'||(code==='p'&&(!predicted||d<=now))?'faded':code==='p'?'declining':null;
    const vitality=phase==='faded'?0:predicted&&p!==null&&d>p?Math.max(0,Math.min(1,(d-now)/(d-p))):null;
    return {id:String(index),term:String(term),series:[],phase,phaseDerived:false,meaning:null,born:b,peakYear:p,deathYear:d,deathPredicted:predicted,searchKey:key??null,vitality,intensity:null,source:'raw'};
  }).filter(Boolean);
}
export function normalizeWords(raw){
  if(raw&&Array.isArray(raw.RAW))return wordsFromRaw(raw);
  let list=raw;
  if(list&&!Array.isArray(list)&&typeof list==='object'){
    list=list.words??list.data??list.items??list.terms??Object.entries(list).map(([term,v])=>typeof v==='object'&&v?{term,...v}:{term,value:v});
  }
  if(!Array.isArray(list))return [];
  return list.map((item,index)=>{
    if(typeof item==='string')item={term:item};
    if(!item||typeof item!=='object')return null;
    const term=String(item.term??item.word??item.name??item.keyword??item['단어']??'').trim();
    if(!term)return null;
    const series=wordSeries(item);
    const values=series.map(p=>p.value),peak=values.length?Math.max(...values):null;
    const statusRaw=String(item.status??item.stage??item.phase??item.lifecycle??item['상태']??item['단계']??'').trim().toLowerCase();
    const given=WORD_PHASES[statusRaw]??null;
    const derived=given?null:wordPhaseFromSeries(series);
    return {
      id:String(item.id??index),term,series,
      phase:given??derived,phaseDerived:!given&&!!derived,
      meaning:item.meaning??item.definition??item.desc??item.description??item['뜻']??null,
      born:wordYear(item.firstObservedAt??item.first_seen??item.birth??item.born??item.start??item.year??series.find(p=>peak>0&&p.value>=peak*.05)?.date),
      peakYear:wordYear(item.peakObservedAt??item.peak_at??item.peak??(peak!==null?series[values.indexOf(peak)]?.date:null)),
      vitality:peak>0?values[values.length-1]/peak:null,
      intensity:wordNumber(item.peakValue??item.peak_value)??peak
    };
  }).filter(Boolean);
}
export async function loadWords(){
  if(typeof window!=='undefined'&&window.__LIVING_WORDS__)return normalizeWords(window.__LIVING_WORDS__);
  try{const response=await fetch('./data/words.json',{cache:'no-store'});if(!response.ok)return [];return normalizeWords(await response.json());}
  catch{return [];}
}
