// Retrieval copies only: never write normalized text back into units or evidence.
const WS='\\t-\\r\\u001c-\\u0020\\u0085\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000';
const WORD='[\\p{L}\\p{N}_]';
const BOUNDARY=`(?:(?<!${WORD})(?=${WORD})|(?<=${WORD})(?!${WORD}))`;
export function normalizeRetrieval(value){
 return String(value??'').normalize('NFKC')
  .replace(new RegExp(`\\u00ad[${WS}]*\\n[${WS}]*`,'gu'),'')
  .replace(/\u00ad/gu,'').replace(/[\u2010-\u2015\u2212\ufe58\ufe63\uff0d]/gu,'-')
  .replace(new RegExp(`-[${WS}]*\\n[${WS}]*`,'gu'),'')
  .replace(new RegExp(`[${WS}]+`,'gu'),' ').replace(/^ +| +$/g,'').toLowerCase();
}
export function compilePattern(pattern,global=false){
 // Python's Unicode word boundaries/classes differ from JavaScript's ASCII \b/\w.
 let source='',inClass=false;
 for(let i=0;i<pattern.length;i++){
  const c=pattern[i];
  if(c==='\\'){
   const next=pattern[++i];
   if(next==='b'&&!inClass)source+=BOUNDARY;
   else if(next==='w')source+=inClass?'\\p{L}\\p{N}_':WORD;
   else if(next==='d')source+=inClass?'\\p{Nd}':'[\\p{Nd}]';
   else if(next==='s')source+=inClass?WS:`[${WS}]`;
   else source+='\\'+next;
  }else{
   if(c==='[')inClass=true;
   if(c===']')inClass=false;
   // re.I also folds dotless i, including inside the supplied ASCII letter ranges.
   if(c==='i'||c==='I')source+=inClass?'iı':'[iı]';
   else if(inClass&&pattern.slice(i,i+3)==='a-z'){source+='a-zı';i+=2;}
   else source+=c;
  }
 }
 return new RegExp(source,global?'giu':'iu');
}
export function compileRules(rules){return Object.fromEntries(['core','gated','gates','exclude'].map(k=>[k,(rules[k]??[]).map(pattern=>({pattern,re:compilePattern(pattern),mask:compilePattern(pattern,true)}))]));}
export function matchUnit(compiled,text,context=''){
 let t=normalizeRetrieval(text),c=normalizeRetrieval(context);
 for(const {mask}of compiled.exclude){t=t.replace(mask,' ');c=c.replace(mask,' ');}
 let hits=compiled.core.filter(({re})=>re.test(t)).map(({pattern})=>pattern);
 if(hits.length)return {candidate:true,patterns:hits};
 hits=compiled.gated.filter(({re})=>re.test(t)).map(({pattern})=>pattern);
 return hits.length&&compiled.gates.some(({re})=>re.test(t)||re.test(c))?{candidate:true,patterns:hits}:{candidate:false,patterns:[]};
}
export function unitContext(unit){return (unit.contexts??[]).map(x=>x&&typeof x==='object'?x.text??'':String(x)).join(' ');}
export function reviewHints(concept,text,context=''){
 const normalized=normalizeRetrieval(text)+' '+normalizeRetrieval(context);
 return (concept.review_patterns??[]).filter(entry=>compilePattern(entry.pattern).test(normalized));
}
export function createRetrieval(lexicon){
 const active=Object.fromEntries(Object.entries(lexicon.concepts).filter(([,c])=>c.active===true));
 const compiled=Object.fromEntries(Object.entries(active).map(([id,c])=>[id,compileRules(c.rules)]));
 return {lexicon_version:lexicon.lexicon_version,normalization_version:lexicon.normalization.version,activeIds:Object.keys(active),
  match:(id,unit)=>compiled[id]?matchUnit(compiled[id],unit.text,unitContext(unit)):{candidate:false,patterns:[]},
  retrieve:(id,units)=>units.filter(u=>u.type!=='page_region'&&compiled[id]&&matchUnit(compiled[id],u.text,unitContext(u)).candidate).map(u=>u.id),
  hints:(id,unit)=>active[id]?reviewHints(active[id],unit.text,unitContext(unit)):[]};
}
export function seedRetrievalConcepts(template,units,retrieval){
 return Object.fromEntries(retrieval.activeIds.filter(id=>template[id]).map(id=>{
  const card=structuredClone(template[id]);delete card.keywords;
  return [id,{...card,initial:retrieval.retrieve(id,units),lexicon_version:retrieval.lexicon_version,normalization_version:retrieval.normalization_version}];
 }));
}
