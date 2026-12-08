import {confirmedEvidence} from './evidence-status.mjs';
import {ATTRIBUTES} from './core.mjs?v=retrieval-20261203';
export const ATTRIBUTE_SCHEMA='ogsdop-demo-state-07';
export const hasAttributeSchema=schema=>['ogsdop-demo-state-06',ATTRIBUTE_SCHEMA].includes(schema);
export const ATTRIBUTE_GROUPS=[['Past performance',['quantitative','trend_disclosed','methodology_disclosed','assured']],['Commitments',['forward_looking','target_linked']],['Risk and scenarios',['uncertainty_discussed','scenario_linked']]];
export const ATTRIBUTE_KEYS=ATTRIBUTES.map(([key])=>key);
const keys=new Set(ATTRIBUTE_KEYS),values=new Set(['yes','no','uncertain']);
export function availableAttributeEvidence(task,reportEvidence,key){return [...confirmedEvidence(task.evidence),...(key==='assured'?reportEvidence:[])];}
export function deriveAttribute(task,reportEvidence,key){
 const manual=task.attribute_manual?.[key],available=availableAttributeEvidence(task,reportEvidence,key),valid=new Set(available.map(e=>e.id));
 const tagged=confirmedEvidence(task.evidence).filter(e=>e.attributes?.includes(key)).map(e=>e.id);
 const linked=(manual?.value==='yes'?manual.evidence_ids??[]:[]).filter(id=>valid.has(id));
 const evidence_ids=[...new Set([...tagged,...linked])];
 const suspended=manual?.value==='yes'&&!manual.legacy&&(manual.evidence_ids??[]).length>0&&!linked.length;
 const value=evidence_ids.length?'yes':!suspended&&values.has(manual?.value)?manual.value:null;
 return {value,source:tagged.length?'evidence':value&&manual?.value?'manual':null,evidence_ids,conflict:!!tagged.length&&['no','uncertain'].includes(manual?.value),legacy:manual?.legacy===true,unlinked:value==='yes'&&!evidence_ids.length};
}
export function prepareAttributes(state,{legacy=false}={}){
 state.report_evidence??=[];
 for(const t of Object.values(state.tasks??{})){
  if(legacy||!t.attribute_manual){t.attribute_manual={};for(const [key,value]of Object.entries(t.attributes??{}))if(keys.has(key)&&values.has(value))t.attribute_manual[key]={value,evidence_ids:[],legacy:true};}
  // A submitted task imported from an older schema keeps its historical submission contract.
  if(legacy&&t.status==='submitted')t.attribute_submission_legacy=true;
 }
 syncAttributes(state);return state;
}
export function syncAttributes(state,{prune=false,before=null}={}){
 for(const [concept,t]of Object.entries(state.tasks??{})){
  t.attribute_manual??={};t.attributes??={};t.attribute_details={};
  for(const key of ATTRIBUTE_KEYS){const m=t.attribute_manual[key];if(prune&&m?.value==='yes'&&!m.legacy){const valid=new Set([...t.evidence,...(key==='assured'?state.report_evidence??[]:[])].map(e=>e.id));m.evidence_ids=(m.evidence_ids??[]).filter(id=>valid.has(id));if(!m.evidence_ids.length)delete t.attribute_manual[key];}
   const prior=before?.tasks?.[concept],old=prior?deriveAttribute(prior,before.report_evidence??[],key):null;let d=deriveAttribute(t,state.report_evidence??[],key);const removedTag=prior?.evidence?.some(e=>e.attributes?.includes(key)&&!t.evidence.some(n=>n.id===e.id&&n.attributes?.includes(key)));if(prune&&old?.value==='yes'&&!d.evidence_ids.length&&removedTag){delete t.attribute_manual[key];d=deriveAttribute(t,state.report_evidence??[],key);}t.attribute_details[key]=d;if(d.value)t.attributes[key]=d.value;else delete t.attributes[key];
  }
 }
 return state;
}
export function setManualAttribute(task,reportEvidence,key,value,evidenceIds=[]){
 if(!keys.has(key)||!values.has(value))throw Error('Choose a supported attribute value.');
 const valid=new Set(availableAttributeEvidence(task,reportEvidence,key).map(e=>e.id)),ids=[...new Set(evidenceIds)];
 if(value==='yes'&&(!ids.length||ids.some(id=>!valid.has(id))))throw Error('Yes requires at least one saved evidence item for this attribute.');
 task.attribute_manual??={};task.attribute_manual[key]={value,evidence_ids:value==='yes'?ids:[],legacy:false};
}
export function attributeProblems(task,reportEvidence=[]){
 return ATTRIBUTE_KEYS.flatMap(key=>{const d=deriveAttribute(task,reportEvidence,key),name=ATTRIBUTES.find(([k])=>k===key)[1],out=[];
  if(!d.value)out.push({code:'attribute_not_decided',message:`${name}: decide this attribute.`,target:'attribute',attribute:key});
  if(d.unlinked)out.push({code:'attribute_yes_unlinked',message:`${name}: Yes requires linked saved evidence${d.legacy?' (unlinked legacy value)':''}.`,target:'attribute',attribute:key});
  if(d.conflict)out.push({code:'attribute_conflict',message:`${name}: resolve the manual value and evidence-tag conflict.`,target:'attribute',attribute:key});return out;
 });
}
export function submittedReportUsers(state,id){return Object.entries(state.tasks??{}).filter(([,t])=>t.status==='submitted'&&ATTRIBUTE_KEYS.some(key=>t.attribute_manual?.[key]?.evidence_ids?.includes(id))).map(([c])=>c);}
export function protectReportEvidence(current,replacement){
 return (current.report_evidence??[]).filter(e=>submittedReportUsers(current,e.id).length&&JSON.stringify(e)!==JSON.stringify(replacement.report_evidence?.find(r=>r.id===e.id))).map(e=>e.id);
}
export function validateAttributes(state,unitById=null,maxPage=Infinity){
 if(!Array.isArray(state.report_evidence))throw Error('Invalid report-level evidence collection.');
 const reportIds=new Set();for(const e of state.report_evidence){if(!e||typeof e.id!=='string'||!e.id||reportIds.has(e.id)||e.scope!=='report'||typeof e.title!=='string'||!Array.isArray(e.fragments)||!e.fragments.length||typeof e.quote!=='string')throw Error('Invalid report-level evidence record.');reportIds.add(e.id);for(const r of e.fragments)if(!r||typeof r.id!=='string'||!Number.isInteger(r.page)||r.page<1||!Array.isArray(r.bbox)||r.bbox.length!==4||!r.bbox.every(Number.isFinite)||r.bbox[0]>=r.bbox[2]||r.bbox[1]>=r.bbox[3]||typeof r.raw!=='string'||typeof r.text!=='string'||!['evidence','context'].includes(r.role))throw Error('Invalid report-level evidence fragment.');}
 const checkFragments=regions=>{if(!Array.isArray(regions))throw Error('Invalid report evidence regions.');for(const r of regions)if(!r||typeof r.id!=='string'||!Number.isInteger(r.page)||r.page<1||r.page>maxPage||!Array.isArray(r.bbox)||r.bbox.length!==4||!r.bbox.every(Number.isFinite)||r.bbox[0]<0||r.bbox[1]<0||r.bbox[0]>=r.bbox[2]||r.bbox[1]>=r.bbox[3]||typeof r.raw!=='string'||typeof r.text!=='string'||!['evidence','context'].includes(r.role)||unitById&&r.parentUnit&&!unitById.has(r.parentUnit))throw Error('Invalid report evidence region.');};
 for(const e of state.report_evidence)checkFragments(e.fragments);
 const draft=state.report_evidence_draft;if(draft!==undefined&&draft!==null){if(!draft||typeof draft.title!=='string'||!state.tasks?.[draft.owner_concept]||state.tasks[draft.owner_concept].status==='submitted'||state.last?.concept!==draft.owner_concept||draft.id!==null&&typeof draft.id!=='string'||draft.id&&!reportIds.has(draft.id))throw Error('Invalid report evidence draft.');checkFragments(draft.regions);}
 for(const t of Object.values(state.tasks??{})){
  if(!t.attributes||typeof t.attributes!=='object'||Array.isArray(t.attributes)||Object.entries(t.attributes).some(([k,v])=>!keys.has(k)||!['yes','no','uncertain',''].includes(v)))throw Error('Invalid concept attribute values.');
  if(t.evidence.some(e=>reportIds.has(e.id)))throw Error('Report and concept evidence IDs must be distinct.');
  if(!t.attribute_manual||typeof t.attribute_manual!=='object'||Array.isArray(t.attribute_manual))throw Error('Invalid manual attribute assessments.');
  for(const e of [...t.evidence,t.draft??{}])if(e.attributes!==undefined&&(!Array.isArray(e.attributes)||new Set(e.attributes).size!==e.attributes.length||e.attributes.some(k=>!keys.has(k))))throw Error('Invalid evidence attribute tags.');
  for(const [key,m]of Object.entries(t.attribute_manual)){if(!keys.has(key)||!m||!values.has(m.value)||!Array.isArray(m.evidence_ids)||m.evidence_ids.some(id=>typeof id!=='string')||new Set(m.evidence_ids).size!==m.evidence_ids.length||typeof m.legacy!=='boolean')throw Error('Invalid manual attribute assessment.');
   const valid=new Set([...t.evidence,...(key==='assured'?state.report_evidence:[])].map(e=>e.id));if(m.evidence_ids.some(id=>!valid.has(id))||m.value!=='yes'&&m.evidence_ids.length||m.value==='yes'&&!m.legacy&&!m.evidence_ids.length)throw Error('Invalid or missing attribute evidence links.');
  }
  if(t.attribute_submission_legacy!==undefined&&typeof t.attribute_submission_legacy!=='boolean')throw Error('Invalid historical attribute submission marker.');
 }
 return state;
}
