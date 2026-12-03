// Deterministic, provisional text-layer indexing. Coordinates use unrotated PDF points.
export const IMPORT_BUILD='browser-text-v1';
export const LIMITS={bytes:100*1024*1024,pages:600};
const round=n=>Math.round(n*100)/100;
const bounds=ws=>[Math.min(...ws.map(w=>w[1])),Math.min(...ws.map(w=>w[2])),Math.max(...ws.map(w=>w[3])),Math.max(...ws.map(w=>w[4]))].map(round);
export function wordsFromContent(content,view){
 const [left,,right,top]=view,ws=[];
 for(const item of content.items){
  if(!item.str?.trim()||!item.transform)continue;
  const [a,b,c,d,x,y]=item.transform,h=Math.max(1,Math.hypot(c,d)||item.height||Math.hypot(a,b)),len=Math.max(1,item.str.length),width=Math.max(1,Math.abs(item.width)||len*h*.5),angle=Math.atan2(b,a),dx=Math.cos(angle),dy=Math.sin(angle),ascent=content.styles?.[item.fontName]?.ascent??.8;
  // PDF.js exposes an advance for each text item, not per-character glyph boxes.
  // Subword widths are proportional approximations and must be checked against the PDF.
  for(const m of item.str.matchAll(/\S+/gu)){
   const t0=m.index/len*width,t1=(m.index+m[0].length)/len*width;
   const corners=[[t0,ascent*h],[t1,ascent*h],[t0,-(1-ascent)*h],[t1,-(1-ascent)*h]].map(([t,v])=>[x+dx*t-dy*v-left,top-(y+dy*t+dx*v)]);
   const box=[Math.max(0,Math.min(...corners.map(p=>p[0]))),Math.max(0,Math.min(...corners.map(p=>p[1]))),Math.min(right-left,Math.max(...corners.map(p=>p[0]))),Math.min(top-view[1],Math.max(...corners.map(p=>p[1])))];
   if(box[2]>box[0]&&box[3]>box[1])ws.push([m[0],...box.map(round)]);
  }
 }
 return ws.sort((a,b)=>a[2]-b[2]||a[1]-b[1]);
}
export function buildPageUnits(words,page,reportId){
 if(!words.length)return [];
 const lines=[];
 for(const w of words){
  const cy=(w[2]+w[4])/2,h=w[4]-w[2];let line=lines.findLast(l=>Math.abs(l.cy-cy)<=Math.max(2,Math.min(l.h,h)*.35));
  if(!line){line={cy,h,words:[]};lines.push(line);}line.words.push(w);
 }
 lines.sort((a,b)=>a.cy-b.cy);for(const l of lines){l.words.sort((a,b)=>a[1]-b[1]);l.box=bounds(l.words);l.text=l.words.map(w=>w[0]).join(' ');l.numeric=l.words.filter(w=>/^[-−–(]?[\d,.]+(?:[%)]|[a-z])?$/i.test(w[0])).length;}
 // Only strong numeric column patterns are proposed as tables. Everything else remains searchable.
 const groups=[];let run=[];
 const flush=()=>{if(run.length>=3)groups.push([...run]);run=[];};
 for(const l of lines){const numeric=l.numeric>=3;if(numeric&&(!run.length||l.box[1]-run.at(-1).box[3]<Math.max(24,l.h*2.5)))run.push(l);else{flush();if(numeric)run.push(l);}}flush();
 const used=new Set(),units=[];
 for(const g of groups){
  const first=lines.indexOf(g[0]),prev=lines[first-1];
  if(prev&&g[0].box[1]-prev.box[3]<Math.max(20,prev.h*2)&&!used.has(prev))g.unshift(prev);
  for(const l of g)used.add(l);
  units.push({type:'table_page',bbox:bounds(g.flatMap(l=>l.words)),text:g.map(l=>l.text).join('\n'),contexts:[],table_detection:'provisional_numeric_columns'});
 }
 const passages=[];
 for(const l of lines){if(used.has(l))continue;
  // Split large horizontal gutters before joining wrapped lines within a column.
  const parts=[];let part=[];for(const w of l.words){const last=part.at(-1);if(last&&w[1]-last[3]>Math.max(32,l.h*3)){parts.push(part);part=[];}part.push(w);}if(part.length)parts.push(part);
  for(const ws of parts){const b=bounds(ws),text=ws.map(w=>w[0]).join(' '),height=b[3]-b[1];
   const prior=passages.findLast(p=>Math.abs(p.last[0]-b[0])<Math.max(9,height)&&b[1]-p.last[3]>=-1&&b[1]-p.last[3]<Math.max(8,height*.8)&&Math.abs(p.height-height)<height*.25&&!/[.!?:]$/.test(p.text));
   if(prior){prior.words.push(...ws);prior.text+=' '+text;prior.last=b;}else passages.push({words:[...ws],text,last:b,height});
  }
 }
 for(const p of passages)units.push({type:'text_passage',bbox:bounds(p.words),text:p.text,contexts:[]});
 units.sort((a,b)=>a.bbox[1]-b.bbox[1]||a.bbox[0]-b.bbox[0]);return units.map((u,i)=>({...u,id:`${reportId}-p${String(page).padStart(4,'0')}-u${String(i+1).padStart(4,'0')}`,page}));
}
export function seedConcepts(template,units){return Object.fromEntries(Object.entries(template).map(([id,c])=>{const patterns=c.keywords.map(p=>new RegExp(p,'i'));return [id,{...structuredClone(c),initial:units.filter(u=>patterns.some(re=>re.test(u.text))).map(u=>u.id)}];}));}
export function qualitySummary(pages,words){const noText=[],sparse=[];let count=0;for(const p of Object.keys(pages)){const ws=words[p];count+=ws.length;if(!ws.some(w=>/[\p{L}\p{N}]/u.test(w[0])))noText.push(+p);else if(ws.length<30)sparse.push(+p);}return {pages:Object.keys(pages).length,searchable_pages:Object.keys(pages).length-noText.length,no_text_pages:noText,sparse_pages:sparse,word_count:count};}
export async function readPageText(page){
 // Preserve PDF.js's XFA path; ordinary text streams also work without async iteration.
 if(page.isPureXfa||typeof page.streamTextContent!=='function')return page.getTextContent();
 const reader=page.streamTextContent().getReader(),content={items:[],styles:Object.create(null),lang:null};
 try{while(true){const {value,done}=await reader.read();if(done)break;content.lang??=value.lang;Object.assign(content.styles,value.styles);content.items.push(...value.items);}}finally{reader.releaseLock();}
 return content;
}
export async function extractPDF(pdf,{hash,name,concepts,onProgress,cancelled}){
 if(pdf.numPages>LIMITS.pages)throw Error(`This PDF has ${pdf.numPages} pages. The current limit is ${LIMITS.pages} pages.`);
 const reportId='pdf-'+hash.slice(0,16),pages={},words={},units=[];
 for(let n=1;n<=pdf.numPages;n++){
  if(cancelled())throw Error('Import cancelled.');const p=await pdf.getPage(n),v=p.view;
  const content=await readPageText(p);words[n]=wordsFromContent(content,v);pages[n]={width:v[2]-v[0],height:v[3]-v[1],rotation:p.rotate,printed_page:null};units.push(...buildPageUnits(words[n],n,reportId));p.cleanup();onProgress(n,pdf.numPages);await new Promise(resolve=>setTimeout(resolve,0));
 }
 const quality=qualitySummary(pages,words);
 if(quality.word_count<5||!units.some(u=>/[\p{L}]/u.test(u.text)))throw Error('No usable text layer was found. This appears to be a scanned or image-only PDF. Run OCR first, then import the searchable PDF.');
 return {schema:'ogsdop-import-0.1',report:{id:reportId,title:name.replace(/\.pdf$/i,''),filename:name,sha256:hash,pages:pdf.numPages},build:IMPORT_BUILD,rule_version:'keyword-seed-v1',pages,words,units,concepts:seedConcepts(concepts,units),extraction:{...quality,method:'PDF.js text layer',status:'provisional',word_boxes:'Proportional within each text item; verify region selections against the PDF',table_detection:'Heuristic numeric column groups; unrecognized tables remain searchable as text lines'}};
}
const DB_NAME='ogsdop-reports-v1';
function db(){return new Promise((resolve,reject)=>{const req=indexedDB.open(DB_NAME,1);req.onupgradeneeded=()=>req.result.createObjectStore('reports',{keyPath:'id'});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
export async function putReport(record){const d=await db();try{await new Promise((resolve,reject)=>{const tx=d.transaction('reports','readwrite');tx.objectStore('reports').put(record);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error??Error('Storage aborted'));});}finally{d.close();}}
export async function getReport(id){const d=await db();try{return await new Promise((resolve,reject)=>{const q=d.transaction('reports').objectStore('reports').get(id);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});}finally{d.close();}}
export async function listReports(){const d=await db();try{return await new Promise((resolve,reject)=>{const q=d.transaction('reports').objectStore('reports').openCursor(),out=[];q.onsuccess=()=>{const c=q.result;if(!c){resolve(out);return;}const {id,name,pages,created_at}=c.value;out.push({id,name,pages,created_at});c.continue();};q.onerror=()=>reject(q.error);});}finally{d.close();}}
