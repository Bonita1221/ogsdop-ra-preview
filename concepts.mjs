import {makeTask,calculatedLabel} from './core.mjs';
export const LEGACY_CONCEPT_IDS=['M1','O1','O2','G1','S1','S4'];
export function hydrateConcepts(data,catalog){
 const searchable=data.units.filter(u=>u.type!=='page_region');const existing=data.concepts??{};
 data.concepts=Object.fromEntries(catalog.order.map(id=>{const card=structuredClone(catalog.concepts[id]);const initial=existing[id]?.initial;if(Array.isArray(initial))card.initial=[...initial];else{const patterns=card.keywords.map(p=>new RegExp(p,'i'));card.initial=searchable.filter(u=>patterns.some(re=>re.test(u.text))).map(u=>u.id);}return [id,card];}));data.concept_set_version=catalog.version;return data;
}
export function ensureConceptTasks(state,concepts){state.tasks??={};for(const [id,c]of Object.entries(concepts)){if(!state.tasks[id])state.tasks[id]=makeTask(c.initial);}return state;}
export function validateConceptTasks(obj,concepts,catalog,unitById){
 const required=obj.concept_set_version===catalog.version?catalog.order:LEGACY_CONCEPT_IDS;
 for(const c of required)if(!obj.tasks?.[c])throw Error(`The backup is missing the ${c} task.`);
 for(const [c,t]of Object.entries(obj.tasks??{})){if(!concepts[c])throw Error(`Unsupported concept in backup: ${c}`);if(!t||!Array.isArray(t.queue)||!Array.isArray(t.evidence)||!t.decisions||!t.attributes||t.queue.some(id=>!unitById.has(id)))throw Error('The backup structure or unit references are incomplete.');}
}
export function reportLabel(code,t){const label=calculatedLabel(t.evidence,t.noDisclosureConfirmed);if(code!=='M5'||label!=='SUBSTANTIVE_DISCLOSURE')return label;if(t.target_origin==='regulatory_only')return 'PARTIAL_DISCLOSURE';if(!t.target_origin||t.target_origin==='uncertain')return null;return label;}
export const TARGET_ORIGINS=[['','Not assessed'],['company_set','Company-set voluntary targets'],['regulatory_only','Regulatory-only targets'],['mixed','Both voluntary and regulatory targets'],['uncertain','Uncertain']];
export const COVERAGE_SCOPES=[['','Not assessed'],['corporate','Corporate'],['business_unit','Business unit'],['facility','Facility'],['pilot_project','Pilot project'],['uncertain','Uncertain']];
