// IDs and metadata only: report passages and annotation text never enter this log.
export const LOG_SCHEMA='ogsdop-demo-state-07';
export const STATE_WARNING_BYTES=3_000_000;
export function prepareLogging(state){
 state.annotator_id??='';
 for(const t of Object.values(state.tasks)){t.events??=[];t.candidate_provenance??={};for(const id of t.queue)t.candidate_provenance[id]??=[{source:'unknown'}];}
 return state;
}
export function appendEvent(state,concept,type,payload={},timestamp=new Date().toISOString()){
 if(!state.annotator_id&&type!=='submit_attempt')return null;
 const event={id:crypto.randomUUID(),timestamp,annotator_id:state.annotator_id,concept,type,payload:structuredClone(payload)};
 state.tasks[concept].events.push(event);return event;
}
export function addSource(task,id,source){task.candidate_provenance??={};const sources=task.candidate_provenance[id]??=[];if(!sources.some(x=>JSON.stringify(x)===JSON.stringify(source)))sources.push(source);}
export function evidenceMeta(e){return {evidence_id:e.id,unit_ids:[...new Set([e.unitId,...(e.fragments??[]).map(r=>r.parentUnit)].filter(Boolean))],criteria:[...(e.criteria??[])]};}
export function logChanges(state,before,origin=null){
 prepareLogging(state);if(!before)return;
 for(const [c,t]of Object.entries(state.tasks)){
  const b=before.tasks[c];if(!b)continue;
  const emit=(type,payload)=>appendEvent(state,c,type,payload);
  for(const q of t.queries??[]){const old=b.queries?.find(x=>x.id===q.id);if(!old)emit('search_run',{query_id:q.id,query:q.query,mode:q.mode,hit_count:q.hit_count});if(q.adopted&&!old?.adopted){const added=t.queue.filter(id=>!b.queue.includes(id));for(const id of added)addSource(t,id,{source:'search',query_id:q.id});emit('search_adopted',{query_id:q.id,units_added:added});}}
  for(const id of t.queue.filter(id=>!b.queue.includes(id))){const q=t.queries?.findLast(q=>q.result_ids?.includes(id));addSource(t,id,id.includes('-page-')&&id.endsWith('-region')?{source:'page_review'}:q?{source:'search',query_id:q.id}:{source:'unknown'});t.candidate_provenance[id]=t.candidate_provenance[id].filter(x=>x.source!=='unknown'||t.candidate_provenance[id].length===1);}
  for(const [id,d]of Object.entries(t.decisions))if(JSON.stringify(d)!==JSON.stringify(b.decisions[id]))emit('decision',{unit_id:id,new_value:d.value,previous_value:b.decisions[id]?.value??null,new_pending:d.pending===true,previous_pending:!b.decisions[id]||b.decisions[id].pending===true,interaction_source:origin,candidate_source:t.candidate_provenance[id]??[{source:'unknown'}]});
  for(const [id,d]of Object.entries(t.decisions)){const old=b.decisions[id],withdrawn_evidence_ids=t.evidence.filter(e=>e.unitId===id&&e.status==='withdrawn'&&b.evidence.find(x=>x.id===e.id)?.status!=='withdrawn').map(e=>e.id),restored_evidence_ids=t.evidence.filter(e=>e.unitId===id&&e.status!=='withdrawn'&&b.evidence.find(x=>x.id===e.id)?.status==='withdrawn').map(e=>e.id);if(d.value!==old?.value||withdrawn_evidence_ids.length||restored_evidence_ids.length)emit('decision_changed',{unit_id:id,previous_value:old?.value??null,new_value:d.value,withdrawn_evidence_ids,restored_evidence_ids});}
  for(const id of Object.keys(b.decisions))if(!t.decisions[id])emit('decision',{unit_id:id,new_value:null,previous_value:b.decisions[id].value,new_pending:true,previous_pending:b.decisions[id].pending===true,candidate_source:t.candidate_provenance[id]??[{source:'unknown'}],interaction_source:origin});
  for(const e of t.evidence){const old=b.evidence.find(x=>x.id===e.id);for(const key of e.attributes??[])if(!old?.attributes?.includes(key))emit('attribute_tagged',{evidence_id:e.id,key});for(const key of old?.attributes??[])if(!e.attributes?.includes(key))emit('attribute_untagged',{evidence_id:e.id,key});if(!old||JSON.stringify(old)!==JSON.stringify(e))emit(old?'evidence_edited':'evidence_saved',{...evidenceMeta(e),candidate_source:t.candidate_provenance[e.unitId]??[{source:'unknown'}],interaction_source:origin});}
  for(const e of b.evidence)if(!t.evidence.some(x=>x.id===e.id)){for(const key of e.attributes??[])emit('attribute_untagged',{evidence_id:e.id,key});emit('evidence_deleted',evidenceMeta(e));}
  for(const [key,d]of Object.entries(t.attribute_details??{})){const prev=b.attribute_details?.[key];if(prev&&(JSON.stringify(d)!==JSON.stringify(prev)||JSON.stringify(t.attribute_manual?.[key])!==JSON.stringify(b.attribute_manual?.[key])))emit('attribute_set',{key,value:d.value,previous_value:prev.value,linked_ids:d.evidence_ids,source:d.source,manual_value:t.attribute_manual?.[key]?.value??null,manual_linked_ids:t.attribute_manual?.[key]?.evidence_ids??[],conflict:d.conflict,legacy:d.legacy,reason:prev.value==='yes'&&!d.value?'last_support_removed':'assessment_changed'});}
  if((t.override||'')!==(b.override||''))emit('label_override',{from:b.override||null,to:t.override||null});
  if(!!t.noDisclosureConfirmed!==!!b.noDisclosureConfirmed)emit(t.noDisclosureConfirmed?'no_disclosure_confirmed':'no_disclosure_cleared',{});
 }
}
export function preserveLogs(restored,current){
 prepareLogging(restored);for(const [c,t]of Object.entries(restored.tasks)){const now=current.tasks[c];if(now){t.events=structuredClone(now.events??[]);for(const [id,sources]of Object.entries(now.candidate_provenance??{}))for(const source of sources)addSource(t,id,source);}}
 restored.annotator_id=current.annotator_id;return restored;
}
export function validateLogging(state){
 if(state.annotator_id!==undefined&&(typeof state.annotator_id!=='string'||(state.annotator_id!==''&&!state.annotator_id.trim())))throw Error('Invalid annotator ID.');
 const ids=new Set();for(const [c,t]of Object.entries(state.tasks??{})){
 if(t.events!==undefined&&!Array.isArray(t.events))throw Error('Invalid interaction log.');
 for(const e of t.events??[]){if(!e||typeof e.id!=='string'||ids.has(e.id)||typeof e.timestamp!=='string'||!Number.isFinite(Date.parse(e.timestamp))||typeof e.annotator_id!=='string'||(!e.annotator_id.trim()&&e.type!=='submit_attempt')||e.concept!==c||typeof e.type!=='string'||!e.payload||typeof e.payload!=='object'||Array.isArray(e.payload))throw Error('Invalid interaction event.');if(e.type==='decision_changed'&&(typeof e.payload.unit_id!=='string'||!['related','not_relevant','uncertain'].includes(e.payload.new_value)||e.payload.previous_value!==null&&!['related','not_relevant','uncertain'].includes(e.payload.previous_value)||['withdrawn_evidence_ids','restored_evidence_ids'].some(k=>!Array.isArray(e.payload[k])||e.payload[k].some(id=>typeof id!=='string')||new Set(e.payload[k]).size!==e.payload[k].length)))throw Error('Invalid decision change event.');if(e.type==='auto_advance_changed'&&(typeof e.payload.auto_advance!=='boolean'||Object.keys(e.payload).some(k=>k!=='auto_advance')))throw Error('Invalid auto-advance setting event.');if(e.type==='task_opened'&&e.payload.auto_advance!==undefined&&typeof e.payload.auto_advance!=='boolean')throw Error('Invalid task-opened auto-advance setting.');ids.add(e.id);}
 if(t.candidate_provenance!==undefined){if(!t.candidate_provenance||typeof t.candidate_provenance!=='object'||Array.isArray(t.candidate_provenance))throw Error('Invalid candidate provenance.');for(const sources of Object.values(t.candidate_provenance))if(!Array.isArray(sources)||sources.some(s=>!s||!['unknown','lexicon','search','page_review'].includes(s.source)||(s.source==='search'&&typeof s.query_id!=='string')||(s.source==='lexicon'&&typeof s.lexicon_version!=='string')))throw Error('Invalid candidate source.');}
 }
}
export function stateBytes(state){return new TextEncoder().encode(JSON.stringify(state)).length;}
export class ActivityClock{
 constructor(emit,now=()=>Date.now()){this.emit=emit;this.now=now;this.last=now();this.idle=false;}
 tick(){if(!this.idle&&this.now()-this.last>=300000){this.idle=true;this.emit('idle_start',{},new Date(this.last+300000).toISOString());}}
 input(){this.tick();if(this.idle){this.emit('idle_end',{});this.idle=false;}this.last=this.now();}
}
