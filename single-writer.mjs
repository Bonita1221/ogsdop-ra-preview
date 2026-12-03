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
const mutationActions=new Set(['related','notRelevant','uncertain','saveEvidence','clearDraft','wholeTable','reviewPage','adoptSearch','import','resetAsk','resetConfirm','undo']);
export function isAnnotationControl(el){
 const d=el.dataset??{};
 return mutationActions.has(d.action)||['evidence','context'].includes(d.tool)||
  ['moveRegion','removeRegion','editEvidence','deleteEvidence','criterion','indicator','attribute','m5Field','field','regionText'].some(k=>d[k]!==undefined)||
  ['noCriteriaMet','confidence','override','noDisclosure','draftNote','importFile','searchInput','searchMode'].includes(el.id)||
  el.tagName==='TEXTAREA'||(el.type==='submit'&&el.form?.id==='searchForm');
}
