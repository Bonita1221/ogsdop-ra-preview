// Missing status means historically confirmed; do not rewrite stored records on load.
export const confirmedEvidence=evidence=>(evidence??[]).filter(e=>e.status!=='withdrawn');
export const withdrawnEvidence=evidence=>(evidence??[]).filter(e=>e.status==='withdrawn');
export function setCandidateEvidenceStatus(task,unitId,decision,{annotatorId='',note='',timestamp=new Date().toISOString()}={}){
 if(!['related','uncertain','not_relevant'].includes(decision))throw Error('Unsupported candidate decision.');
 const withdrawn_ids=[],restored_ids=[];
 for(const e of task.evidence.filter(e=>e.unitId===unitId)){
  const status=decision==='related'?'confirmed':'withdrawn';if((e.status??'confirmed')!==status||status==='withdrawn'&&e.withdrawn_reason!==decision){e.status_history??=[];e.status_history.push({from:e.status??'confirmed',to:status,decision,timestamp,annotator_id:annotatorId,note});}
  if(decision==='related'){
  if(e.status==='withdrawn'){e.status='confirmed';e.restored_at=timestamp;e.restored_by=annotatorId;restored_ids.push(e.id);}
  }else{
   if(e.status!=='withdrawn'){e.status='withdrawn';e.withdrawn_at=timestamp;e.withdrawn_by=annotatorId;withdrawn_ids.push(e.id);}
   e.withdrawn_reason=decision;
  }
 }
 return {withdrawn_ids,restored_ids};
}
export function validateEvidenceStatuses(state){
 for(const t of Object.values(state.tasks??{}))for(const e of t.evidence??[]){
  if(e.status!==undefined&&!['confirmed','withdrawn'].includes(e.status))throw Error('Invalid evidence confirmation status.');
  for(const key of ['withdrawn_at','restored_at'])if(e[key]!==undefined&&(typeof e[key]!=='string'||!Number.isFinite(Date.parse(e[key]))))throw Error('Invalid evidence status timestamp.');
  for(const key of ['withdrawn_by','restored_by'])if(e[key]!==undefined&&(typeof e[key]!=='string'||!e[key].trim()))throw Error('Invalid evidence status annotator.');
  if(e.withdrawn_reason!==undefined&&!['uncertain','not_relevant'].includes(e.withdrawn_reason))throw Error('Invalid evidence withdrawal reason.');
  if(e.status_history!==undefined&&(!Array.isArray(e.status_history)||e.status_history.some(h=>!h||!['confirmed','withdrawn'].includes(h.from)||!['confirmed','withdrawn'].includes(h.to)||!['related','uncertain','not_relevant'].includes(h.decision)||typeof h.timestamp!=='string'||!Number.isFinite(Date.parse(h.timestamp))||typeof h.annotator_id!=='string'||!h.annotator_id.trim()||typeof h.note!=='string')))throw Error('Invalid evidence status history.');
  if(e.status==='withdrawn'&&(!e.withdrawn_at||!e.withdrawn_by||!e.withdrawn_reason||t.decisions[e.unitId]?.value!==e.withdrawn_reason||e.withdrawn_reason==='uncertain'&&!t.decisions[e.unitId]?.note?.trim()))throw Error('Withdrawn evidence must match its candidate decision and reason.');
 }
 return state;
}
