export const normalize=s=>String(s??'').normalize('NFKC').replace(/\u00ad/g,'').replace(/\s+/g,' ').trim().toLowerCase();
export const escapeHTML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function termsFor(query,mode){const q=normalize(query);return mode==='PHRASE'?[q]:q.split(/\s+/).filter(Boolean);}
export function matches(text,query,mode='OR'){const t=normalize(text),qs=termsFor(query,mode);return qs.length>0&&(mode==='AND'||mode==='PHRASE'?qs.every(q=>t.includes(q)):qs.some(q=>t.includes(q)));}
export function extractRectangle(words,bbox){const [x0,y0,x1,y1]=bbox,items=[];words.forEach((w,i)=>{const x=(w[1]+w[3])/2,y=(w[2]+w[4])/2;if(x>=x0&&x<=x1&&y>=y0&&y<=y1)items.push({i,w});});return {text:items.map(x=>x.w[0]).join(' '),indices:items.map(x=>x.i)};}
export function unionRegionText(regions,wordsByPage){const seen=new Set();return regions.map(r=>{const words=wordsByPage[String(r.page)]??[];return r.wordIndices.map(i=>{const key=`${r.page}:${i}`;if(seen.has(key))return '';seen.add(key);return words[i]?.[0]??'';}).filter(Boolean).join(' ');}).filter(Boolean).join('\n');}
export function criteriaOf(evidence){return [...new Set(evidence.flatMap(e=>e.criteria??[]))].sort();}
export function calculatedLabel(evidence,noDisclosureConfirmed=false){if(!evidence.length)return noDisclosureConfirmed?'NOT_DISCLOSED':null;const n=criteriaOf(evidence).length;return n===0?'VAGUE_DISCLOSURE':n<3?'PARTIAL_DISCLOSURE':'SUBSTANTIVE_DISCLOSURE';}
export function makeTask(initial,versions={}){return {...(versions.lexicon_version?{lexicon_version:versions.lexicon_version}:{}),...(versions.normalization_version?{normalization_version:versions.normalization_version}:{}),queue:[...initial],decisions:{},evidence:[],queries:[],draft:{unitId:null,regions:[],criteria:[],indicators:[],note:''},attributes:{},confidence:'',override:'',overrideReason:'',judgmentNote:'',noDisclosureConfirmed:false};}
export function candidatePending(t,id){return !t.decisions[id]||t.decisions[id].pending===true;}
export function evidenceContentKey(e){
 const {id,created_at,updated_at,revision,...content}=e;
 content.criteria=[...(content.criteria??[])].sort();content.indicators=[...(content.indicators??[])].sort();
 content.fragments=(content.fragments??[]).map(({id,...fragment})=>fragment);
 // Ignore record/fragment identity, but retain source, geometry, corrections and assessment.
 const ordered=value=>Array.isArray(value)?value.map(ordered):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,ordered(value[key])])):value;
 return JSON.stringify(ordered(content));
}
export function rejectCandidate(t,id,{note='',signature,updatedAt=new Date().toISOString()}={}){
 const removed=t.evidence.filter(e=>e.unitId===id).length;
 t.evidence=t.evidence.filter(e=>e.unitId!==id);
 if(!t.queue.includes(id))t.queue.push(id);
 t.decisions[id]={value:'not_relevant',pending:false,note,reviewedQueries:[...new Set([...(t.decisions[id]?.reviewedQueries??[]),...(signature?[signature]:[])])],updated_at:updatedAt};
 t.draft={unitId:id,regions:[],criteria:[],indicators:[],note:''};
 return removed;
}
export const ATTRIBUTES=[['quantitative','Quantitative','Numerical metrics, percentages or measured quantities tied to this concept. A year alone does not qualify.'],['methodology_disclosed','Methodology disclosed','Measurement, calculation or assessment methods. Committee structure or meeting frequency alone does not qualify.'],['forward_looking','Forward-looking','A target or commitment with an explicit future endpoint beyond the reporting period.'],['target_linked','Target-linked','Evidence explicitly linked to a named target.'],['trend_disclosed','Trend disclosed','Data for the anchor year and at least two preceding years.'],['assured','Assured','An assurance provider or standard explicitly applicable to this concept.'],['uncertainty_discussed','Uncertainty discussed','Specific sources of estimation, measurement or scenario uncertainty.'],['scenario_linked','Scenario-linked','Explicit reference to a named climate scenario on the annotation scheme’s allowed list.']];
export const LABELS={NOT_DISCLOSED:'Not disclosed',VAGUE_DISCLOSURE:'Vague disclosure',PARTIAL_DISCLOSURE:'Partial disclosure',SUBSTANTIVE_DISCLOSURE:'Substantive disclosure'};
