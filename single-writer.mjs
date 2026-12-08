// One exclusive writer per annotation storage key. Never use a timed storage lease:
// a suspended tab can resume after its lease expires and overwrite the new writer.
export class SingleWriter {
 constructor({locks,storage}){this.locks=locks;this.storage=storage;this.key=null;this.status='idle';this.snapshot=null;this.generation=0;this.pending=null;this.unlock=null;}
 get canWrite(){return this.status==='writer';}
 async close(){
  ++this.generation;this.status='idle';this.key=null;this.snapshot=null;
  this.unlock?.();this.unlock=null;const pending=this.pending;this.pending=null;
  if(pending)await pending;
 }
 async open(key){
  const generation=++this.generation;this.status='checking';this.key=null;this.snapshot=null;
  this.unlock?.();this.unlock=null;const previous=this.pending;this.pending=null;
  if(previous)await previous;if(generation!==this.generation)return false;this.key=key;
  if(typeof this.locks?.request!=='function'){this.status='unsupported';return false;}
  return new Promise(resolve=>{
   const fail=()=>{if(generation===this.generation)this.status='error';resolve(false);};
   try{
    this.pending=this.locks.request('ogsdop.writer:'+key,{mode:'exclusive',ifAvailable:true},async lock=>{
     if(generation!==this.generation){resolve(false);return;}
     if(!lock){this.status='reader';resolve(false);return;}
     try{this.snapshot=this.storage.getItem(key);}catch{fail();return;}
     const held=new Promise(release=>{this.unlock=release;});this.status='writer';resolve(true);await held;
    }).catch(fail);
   }catch{fail();}
  });
 }
 conflict(){this.status='conflict';this.unlock?.();this.unlock=null;}
 check(){
  if(!this.canWrite)return false;
  try{if(this.storage.getItem(this.key)!==this.snapshot){this.conflict();return false;}}
  catch{this.status='error';this.unlock?.();this.unlock=null;return false;}
  return true;
 }
 write(serialized){
  if(!this.check())throw Error('This report is read-only or changed in another window.');
  this.storage.setItem(this.key,serialized);this.snapshot=serialized;
 }
}
const mutationActions=new Set(['confirmDecisionChange','related','notRelevant','uncertain','saveEvidence','saveNext','saveStay','clearDraft','wholeTable','reviewPage','adoptSearch','import','resetAsk','resetConfirm','undo','changeAnnotator','saveAnnotator','submitTask','submitConfirm','reopenTask','reopenConfirm','saveOverride','setAttributeNo','setAttributeUncertain','setAttributeYes','startReportEvidence','saveReportEvidence','cancelReportEvidence']);
export function isAnnotationControl(el){
 const d=el.dataset??{};
 return mutationActions.has(d.action)||['evidence','context'].includes(d.tool)||
  ['restoreEvidence','moveRegion','removeRegion','editEvidence','editDuplicate','deleteEvidence','criterion','indicator','attribute','attributeTag','attributeLink','reportEdit','reportDelete','reportRemove','reportText','m5Field','field','regionText'].some(k=>d[k]!==undefined)||
  ['decisionChangeReason','reportEvidenceTitle','annotatorInput','reopenReason','overrideReasonInput','submitWarningsAck','autoAdvanceSetting','noCriteriaMet','confidence','override','noDisclosure','draftNote','importFile','searchInput','searchMode'].includes(el.id)||
  el.tagName==='TEXTAREA'||(el.type==='submit'&&el.form?.id==='searchForm');
}

// Observation/lifecycle controls may remain usable for a submitted task; Web Lock still applies.
export function isTaskObservation(el){const d=el.dataset??{};return ['changeAnnotator','saveAnnotator','submitTask','submitConfirm','reopenTask','reopenConfirm','import'].includes(d.action)||['annotatorInput','reopenReason','submitWarningsAck','importFile','searchInput','searchMode'].includes(el.id)||(el.type==='submit'&&el.form?.id==='searchForm');}

export function isReportEvidenceControl(el){const d=el.dataset??{};return ['startReportEvidence','saveReportEvidence','cancelReportEvidence'].includes(d.action)||['reportEdit','reportDelete','reportRemove','reportText'].some(k=>d[k]!==undefined)||el.id==='reportEvidenceTitle'||['evidence','context','pan'].includes(d.tool);}
