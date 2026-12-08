import {confirmedEvidence,setCandidateEvidenceStatus} from './evidence-status.mjs';
export {confirmedEvidence,withdrawnEvidence,setCandidateEvidenceStatus,validateEvidenceStatuses} from './evidence-status.mjs';
export const normalize=s=>String(s??'').normalize('NFKC').replace(/\u00ad/g,'').replace(/\s+/g,' ').trim().toLowerCase();
export const escapeHTML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function termsFor(query,mode){const q=normalize(query);return mode==='PHRASE'?[q]:q.split(/\s+/).filter(Boolean);}
export function matches(text,query,mode='OR'){const t=normalize(text),qs=termsFor(query,mode);return qs.length>0&&(mode==='AND'||mode==='PHRASE'?qs.every(q=>t.includes(q)):qs.some(q=>t.includes(q)));}
export function extractRectangle(words,bbox){const [x0,y0,x1,y1]=bbox,items=[];words.forEach((w,i)=>{const x=(w[1]+w[3])/2,y=(w[2]+w[4])/2;if(x>=x0&&x<=x1&&y>=y0&&y<=y1)items.push({i,w});});return {text:items.map(x=>x.w[0]).join(' '),indices:items.map(x=>x.i)};}
export function unionRegionText(regions,wordsByPage){const seen=new Set();return regions.map(r=>{const words=wordsByPage[String(r.page)]??[];return r.wordIndices.map(i=>{const key=`${r.page}:${i}`;if(seen.has(key))return '';seen.add(key);return words[i]?.[0]??'';}).filter(Boolean).join(' ');}).filter(Boolean).join('\n');}
export function criteriaOf(evidence){return [...new Set(confirmedEvidence(evidence).flatMap(e=>e.criteria??[]))].sort();}
export function calculatedLabel(evidence,noDisclosureConfirmed=false){if(!confirmedEvidence(evidence).length)return noDisclosureConfirmed?'NOT_DISCLOSED':null;const n=criteriaOf(evidence).length;return n===0?'VAGUE_DISCLOSURE':n<3?'PARTIAL_DISCLOSURE':'SUBSTANTIVE_DISCLOSURE';}
export function makeTask(initial,versions={}){return {...(versions.lexicon_version?{lexicon_version:versions.lexicon_version}:{}),...(versions.normalization_version?{normalization_version:versions.normalization_version}:{}),candidate_provenance:Object.fromEntries(initial.map(id=>[id,[versions.lexicon_version?{source:'lexicon',lexicon_version:versions.lexicon_version}:{source:'unknown'}]])),events:[],status:'in_progress',submission_id:null,submitted_at:null,submitted_by:null,reopen_history:[],queue:[...initial],decisions:{},evidence:[],queries:[],draft:{unitId:null,regions:[],criteria:[],indicators:[],attributes:[],note:''},attributes:{},attribute_manual:{},confidence:'',override:'',overrideReason:'',judgmentNote:'',noDisclosureConfirmed:false};}
export function candidatePending(t,id){return !t.decisions[id]||t.decisions[id].pending===true;}
export function evidenceContentKey(e){
 // Compare the source selection, independently of its criteria, indicators and notes.
 // Geometry and ordered evidence/context text keep distinct regions and combinations separate.
 const content={concept:e.concept,fragments:(e.fragments??[]).map(r=>({page:r.page,bbox:r.bbox,role:r.role,raw:r.raw,text:r.text}))};
 const ordered=value=>Array.isArray(value)?value.map(ordered):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,ordered(value[key])])):value;
 return JSON.stringify(ordered(content));
}
export function rejectCandidate(t,id,{note='',signature,annotatorId='',updatedAt=new Date().toISOString()}={}){
 const {withdrawn_ids}=setCandidateEvidenceStatus(t,id,'not_relevant',{annotatorId,note,timestamp:updatedAt});
 if(!t.queue.includes(id))t.queue.push(id);
 t.decisions[id]={value:'not_relevant',pending:false,note,reviewedQueries:[...new Set([...(t.decisions[id]?.reviewedQueries??[]),...(signature?[signature]:[])])],updated_at:updatedAt};
 t.draft={unitId:id,regions:[],criteria:[],indicators:[],attributes:[],note:''};
 return withdrawn_ids.length;
}
export const ATTRIBUTES=[['quantitative','Quantitative','Numerical metrics, percentages or measured quantities tied to this concept. A year alone does not qualify.'],['methodology_disclosed','Methodology disclosed','Measurement, calculation or assessment methods. Committee structure or meeting frequency alone does not qualify.'],['forward_looking','Forward-looking','A target or commitment with an explicit future endpoint beyond the reporting period.'],['target_linked','Target-linked','Evidence explicitly linked to a named target.'],['trend_disclosed','Trend disclosed','Data for the anchor year and at least two preceding years.'],['assured','Assured','An assurance provider or standard explicitly applicable to this concept.'],['uncertainty_discussed','Uncertainty discussed','Specific sources of estimation, measurement or scenario uncertainty.'],['scenario_linked','Scenario-linked','Explicit reference to a named climate scenario on the annotation scheme’s allowed list.']];
export const LABELS={NOT_DISCLOSED:'Not disclosed',VAGUE_DISCLOSURE:'Vague disclosure',PARTIAL_DISCLOSURE:'Partial disclosure',SUBSTANTIVE_DISCLOSURE:'Substantive disclosure'};

// Page-review anchors are navigation placeholders, never source owners.
const regionArea=b=>Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)?Math.max(0,b[2]-b[0])*Math.max(0,b[3]-b[1]):0;
const overlapArea=(a,b)=>regionArea(a)&&regionArea(b)?Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1])):0;
export function resolveRegion(units,page,bbox){
 const area=regionArea(bbox),hits=units.filter(u=>u.page===page&&u.type!=='page_region').map(u=>({unit:u,area:overlapArea(bbox,u.bbox)})).filter(x=>x.area>0).sort((a,b)=>b.area-a.area||String(a.unit.id).localeCompare(String(b.unit.id),'en'));
 const parent=hits[0]?.unit;
 // Cross-unit selections and body-text extensions retain their entire drawn geometry.
 const clip=parent?.type==='table_page'&&hits.length===1&&hits[0].area/area>=.85;
 return {kind:parent?'unit_region':'flag_region',parentUnit:parent?.id??null,overlap_unit_ids:hits.map(x=>x.unit.id),bbox:clip?[Math.max(bbox[0],parent.bbox[0]),Math.max(bbox[1],parent.bbox[1]),Math.min(bbox[2],parent.bbox[2]),Math.min(bbox[3],parent.bbox[3])]:[...bbox]};
}
export function historicalFragmentCount(state,units){
 let count=0;for(const t of Object.values(state.tasks??{}))for(const e of t.evidence??[])for(const r of e.fragments??[]){
  if(!['flag_region','unit_region'].includes(r.kind)||!regionArea(r.bbox))continue;
  const resolved=resolveRegion(units,r.page,r.bbox);
  if(r.kind!==resolved.kind||(r.parentUnit??null)!==resolved.parentUnit)count++;
 }
 return count;
}
export function regionsBeyondCandidate(e,units){
 const candidate=units.find(u=>u.id===e.unitId&&u.type!=='page_region');
 return (e.fragments??[]).filter(r=>['unit_region','flag_region'].includes(r.kind)&&regionArea(r.bbox)).flatMap(r=>{
  const area=regionArea(r.bbox),overlap=candidate?.page===r.page?overlapArea(r.bbox,candidate.bbox):0;
  if(candidate&&Math.abs(area-overlap)<1e-6)return [];
  return [{fragment_id:r.id,candidate_unit_id:e.unitId,parentUnit:r.parentUnit??null,overlap_unit_ids:resolveRegion(units,r.page,r.bbox).overlap_unit_ids,role:r.role,relation:!candidate?'no_candidate_unit':overlap>0?'beyond':'outside'}];
 });
}
export function validateFragmentOverlaps(state,unitById){
 for(const t of Object.values(state.tasks??{}))for(const r of [...(t.evidence??[]).flatMap(e=>e.fragments??[]),...(t.draft?.regions??[])]){
  if(r.auto_included!==undefined&&typeof r.auto_included!=='boolean')throw Error('Invalid auto-included fragment marker.');
  if(r.overlap_unit_ids!==undefined&&(!Array.isArray(r.overlap_unit_ids)||r.overlap_unit_ids.some(id=>typeof id!=='string'||!unitById.has(id)||unitById.get(id).type==='page_region'||unitById.get(id).page!==r.page)||new Set(r.overlap_unit_ids).size!==r.overlap_unit_ids.length))throw Error('Invalid fragment overlap unit IDs.');
 }
}

export const AUTO_ADVANCE_KEY='ogsdop.preferences.auto-advance.v1';
export function readAutoAdvance(storage){try{return storage.getItem(AUTO_ADVANCE_KEY)!=='false';}catch{return true;}}
export function nextPendingCandidate(t,selected,filter='all'){
 if(filter==='reviewed')return null;
 const at=t.queue.indexOf(selected),ordered=at<0?t.queue:[...t.queue.slice(at+1),...t.queue.slice(0,at)];
 return ordered.find(id=>id!==selected&&candidatePending(t,id))??null;
}
