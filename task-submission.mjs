import {confirmedEvidence,withdrawnEvidence} from './evidence-status.mjs';
import {attributeProblems} from './attribute-evidence.mjs';
import {reportLabel} from './concepts.mjs?v=retrieval-20261203';
import {candidatePending,LABELS} from './core.mjs?v=retrieval-20261203';
export const TASK_STATUS={in_progress:'In progress',submitted:'Submitted'};
export const taskStatus=t=>t?.status??'in_progress';
export const taskLocked=t=>taskStatus(t)!=='in_progress';
export function prepareSubmission(state,{legacy=false}={}){
 for(const t of Object.values(state.tasks??{})){
  if(legacy){t.status='in_progress';t.submitted_at=null;t.submitted_by=null;t.reopen_history=[];t.submission_id=null;}
  else{t.status??='in_progress';t.submitted_at??=null;t.submitted_by??=null;t.reopen_history??=[];t.submission_id??=null;}
 }
 return state;
}
export function hasEvidenceDraft(t){const d=t.draft??{};return !!(d.editId||d.assessment_pending||d.no_criterion_confirmed||d.regions?.length||d.criteria?.length||d.indicators?.length||d.attributes?.length||d.note?.trim()||(t.decisions?.[d.unitId]?.value==='related'&&t.decisions[d.unitId].pending===true));}
export function submissionChecks(t,annotatorId,{volatileDraft=false,concept='',reportEvidence=[],skipAttributeChecks=false}={}){
 const problems=[],warnings=[];
 const add=(code,message,target,extra={})=>problems.push({code,message,target,...extra});
 for(const id of t.queue)if(candidatePending(t,id))add('pending_candidate','Review this pending candidate.','candidate',{unit_id:id});
 if(volatileDraft||hasEvidenceDraft(t))add('unsaved_draft','Save or clear the evidence draft.','draft');
 for(const e of confirmedEvidence(t.evidence))if(!e.criteria?.length&&e.no_criterion_confirmed!==true)add('unconfirmed_no_criterion','Explicitly confirm that this relevant evidence meets no criterion.','evidence',{evidence_id:e.id,unit_id:e.unitId});
 if(t.override&&!t.overrideReason?.trim())add('override_reason','Provide a written reason for the label override.','override');
 // The rule-derived NOT_DISCLOSED is only produced with confirmation and no evidence;
 // an explicit override can select it inconsistently, so validate both conditions separately.
 if(t.override==='NOT_DISCLOSED'||t.noDisclosureConfirmed===true){
  if(!t.noDisclosureConfirmed)add('no_disclosure_confirmation','Confirm that no disclosure was found.','no_disclosure');
  if(confirmedEvidence(t.evidence).length)add('no_disclosure_with_evidence','No disclosure cannot be submitted with saved evidence.','evidence_list');
  if(Object.values(t.decisions).some(d=>d.value==='uncertain'))add('no_disclosure_uncertain','Resolve uncertain candidates before confirming no disclosure.','uncertain');
 }
 if(!Object.hasOwn(LABELS,t.override||reportLabel(concept,t))){if(t.override)add('undetermined_label','Choose a supported disclosure label before submitting.','label');else if(!confirmedEvidence(t.evidence).length)add('undetermined_label','No evidence: confirm no disclosure or continue searching.','no_disclosure',{alternative_target:'search'});else if(concept==='M5')add('undetermined_label','M5: assess target origin. If unsure, choose a label override, set Low confidence and add Assessment notes.','target_origin');else add('undetermined_label','Choose a disclosure label before submitting.','override');}
 if(t.confidence==='low'&&!t.judgmentNote?.trim())add('low_confidence_note','Low confidence: add a note explaining the uncertainty.','judgment_note');
 if(!annotatorId?.trim())add('annotator_id','Enter an annotator ID.','annotator');
 for(const [unit_id,d]of Object.entries(t.decisions))if(d.value==='uncertain')warnings.push({code:'uncertain_candidate',message:'Uncertain candidate: review its note and withdrawn evidence before submitting.',target:'candidate',unit_id,evidence_ids:withdrawnEvidence(t.evidence).filter(e=>e.unitId===unit_id).map(e=>e.id)});
 if(!(t.queries??[]).length)warnings.push({code:'no_search',message:'No supplementary search has been run for this task.',target:'search'});
 if(!skipAttributeChecks)problems.push(...attributeProblems(t,reportEvidence));
 return {problems,warnings};
}
// Compare annotation content, excluding permitted observational/navigation metadata.
export function annotationSnapshot(t){if(!t)return null;const {events,queries,candidate_provenance,draft,...content}=t;return JSON.stringify({...content,draft:hasEvidenceDraft(t)?draft:null});}
export function protectedTaskChanges(current,replacement){return Object.keys(current.tasks??{}).filter(c=>taskLocked(current.tasks[c])&&annotationSnapshot(current.tasks[c])!==annotationSnapshot(replacement.tasks?.[c]));}
const validTimestamp=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
export function validateSubmission(state){
 for(const [concept,t]of Object.entries(state.tasks??{})){
  if(!['in_progress','submitted'].includes(taskStatus(t)))throw Error('Unsupported task status; adjudication is not implemented.');
  if(t.submission_id!==undefined&&t.submission_id!==null&&(typeof t.submission_id!=='string'||!t.submission_id))throw Error('Invalid submission identity.');
  if(t.submitted_at!==undefined&&t.submitted_at!==null&&!validTimestamp(t.submitted_at))throw Error('Invalid submission timestamp.');
  if(t.submitted_by!==undefined&&t.submitted_by!==null&&(typeof t.submitted_by!=='string'||!t.submitted_by.trim()))throw Error('Invalid submitting annotator.');
  if(t.draft?.no_criterion_confirmed!==undefined&&typeof t.draft.no_criterion_confirmed!=='boolean')throw Error('Invalid draft no-criterion confirmation.');
  if(t.reopen_history!==undefined&&!Array.isArray(t.reopen_history))throw Error('Invalid reopen history.');
  for(const r of t.reopen_history??[])if(!r||typeof r.reason!=='string'||!r.reason.trim()||/[\r\n]/.test(r.reason)||typeof r.annotator_id!=='string'||!r.annotator_id.trim()||!validTimestamp(r.timestamp)||!validTimestamp(r.submitted_at)||typeof r.submitted_by!=='string'||!r.submitted_by.trim())throw Error('Invalid reopen record.');
  for(const e of t.evidence??[])if(e.no_criterion_confirmed!==undefined&&typeof e.no_criterion_confirmed!=='boolean')throw Error('Invalid no-criterion confirmation.');
  if(taskStatus(t)==='submitted'&&(!validTimestamp(t.submitted_at)||typeof t.submitted_by!=='string'||!t.submitted_by.trim()||submissionChecks(t,state.annotator_id,{concept,reportEvidence:state.report_evidence??[],skipAttributeChecks:t.attribute_submission_legacy===true}).problems.length))throw Error('Submitted task has incomplete or inconsistent annotation data.');
 }
}
export function preserveSubmission(restored,current){
 for(const [c,t]of Object.entries(current.tasks??{})){
  if(taskLocked(t)){restored.tasks[c]=structuredClone(t);continue;}
  if(restored.tasks[c])for(const key of ['status','submitted_at','submitted_by','reopen_history','submission_id'])restored.tasks[c][key]=structuredClone(t[key]??(key==='reopen_history'?[]:key==='status'?'in_progress':null));
 }
 return restored;
}

export function submissionKey(t){if(taskStatus(t)!=='submitted'||!t.submitted_at||!t.submitted_by)return null;return t.submission_id??JSON.stringify([t.submitted_at,t.submitted_by,t.reopen_history?.length??0]);}
export function pendingBackupTasks(state,receipts={}){return Object.entries(state.tasks??{}).filter(([c,t])=>taskStatus(t)==='submitted'&&(!receipts[c]||receipts[c].submission_key!==submissionKey(t))).map(([c])=>c);}
