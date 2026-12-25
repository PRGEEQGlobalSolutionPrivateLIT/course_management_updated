import {load,save,type Data,type RecordRow} from '../../foundation/store';
import {readCourseDraft,storeCourseDraft} from '../create-course/learningDocument';

// Course feedback configuration uses the same fields as CreateCourse.
// Drafts may retain an unavailable survey reference for correction before publishing.
export function validateCourseFeedbackForPublish(fields:Record<string,string>,data:Data):string|undefined{
 if(fields.feedbackEnabled!=='Yes')return undefined;
 if(!fields.feedbackSurveyId||!fields.feedbackSurveyVersion){
  return 'Select a published feedback survey version.';
 }
 const matches=(data.surveys||[]).filter(r=>
  r.id===fields.feedbackSurveyId&&r.version===fields.feedbackSurveyVersion&&r.status==='Published'
 );
 if(matches.length!==1)return 'The selected feedback survey version is unavailable or ambiguous. Select a published survey again.';
 return undefined;
}

function courseFeedbackFields(source:RecordRow,fields:Record<string,string>):Record<string,string>{
 const ratingsEnabled=(fields.ratingsEnabled??source.ratingsEnabled)==='Yes'?'Yes':'No';
 const feedbackEnabled=(fields.feedbackEnabled??source.feedbackEnabled)==='Yes'?'Yes':'No';
 return {
  ratingsEnabled,feedbackEnabled,
  feedbackSurveyId:feedbackEnabled==='Yes'?(fields.feedbackSurveyId??source.feedbackSurveyId??''):'',
  feedbackSurveyVersion:feedbackEnabled==='Yes'?(fields.feedbackSurveyVersion??source.feedbackSurveyVersion??''):''
 };
}

type SyllabusUnit={
 id:string;name:string;hours?:string;outcomes?:string;resources?:string;
 topics:{id:string;name:string}[];
};
type PinnedSyllabus={
 syllabus:RecordRow;
 mapping:RecordRow;
 programme:RecordRow;
 curriculum:RecordRow;
 course:RecordRow;
 units:SyllabusUnit[];
};

// These are the same reference fields saved by CreateCourse.
const syllabusIdentityKeys=[
 'syllabusId','syllabusVersion','syllabusProgrammeId','syllabusCurriculumId',
 'syllabusCourseId','syllabusMappingId'
] as const;
const syllabusPinKeys=[
 ...syllabusIdentityKeys,'syllabusReference','syllabusSnapshot',
 'syllabusStructureGenerated','syllabusCoverage','syllabusCoverageDetail',
 'syllabusEffective','syllabusAuthority','syllabusOwner','syllabusSourceType',
 'syllabusCurriculumVersion'
];

function readPinnedSyllabus(fields:Record<string,string>):PinnedSyllabus|undefined{
 if(!fields.syllabusId||!fields.syllabusSnapshot)return;
 try{
  const p=JSON.parse(fields.syllabusSnapshot) as PinnedSyllabus;
  if(
   p?.syllabus?.id===fields.syllabusId&&
   p.syllabus.version===fields.syllabusVersion&&
   p.programme?.id===fields.syllabusProgrammeId&&
   p.curriculum?.id===fields.syllabusCurriculumId&&
   p.course?.id===fields.syllabusCourseId&&
   p.mapping?.id===fields.syllabusMappingId&&
   p.mapping.curriculum===p.curriculum.id&&
   p.mapping.course===p.course.id&&
   p.curriculum.programme===p.programme.id&&
   Array.isArray(p.units)&&p.units.length>0&&
   p.units.every(u=>typeof u.id==='string'&&typeof u.name==='string'&&
    Array.isArray(u.topics)&&u.topics.length>0&&
    u.topics.every(t=>typeof t.id==='string'&&typeof t.name==='string'))
  )return p;
 }catch{}
}

// The saved editable payload is authoritative. Never silently switch to a
// newer syllabus when cloning a course, even if one has been published.
function validateSyllabusLink(source:RecordRow,fields:Record<string,string>){
 const linked=!!(source.syllabusId||fields.syllabusId);
 if(!linked)return undefined;
 const pinned=readPinnedSyllabus(fields);
 if(!pinned)throw Error('The original syllabus snapshot is incomplete. Reconcile its syllabus reference before cloning the course.');
 for(const key of syllabusIdentityKeys){
  if(source[key]&&source[key]!==fields[key]){
   throw Error('The saved course and its syllabus reference do not match. Reconcile the original course before cloning.');
  }
 }
 if(source.syllabusSnapshot&&source.syllabusSnapshot!==fields.syllabusSnapshot){
  throw Error('The saved course and its official syllabus snapshot do not match. Reconcile the original course before cloning.');
 }
 return pinned;
}

export async function cloneCourse(
 tenant:string,sourceId:string,revision:boolean,actor:string
){
 const data=load(tenant);
 const matches=(data.courses||[]).filter(c=>c.id===sourceId);
 if(matches.length>1)throw Error('Multiple versions share this course ID. Select a uniquely identified course version before cloning.');
 const source=matches[0];
 if(!source)throw Error('Course not found');

 const family=source.courseFamily||source.id;
 const siblings=(data.courses||[]).filter(c=>(c.courseFamily||c.id)===family);

 if(revision&&(
  !['Visible','Published'].includes(source.status)||
  source.supersededBy||
  siblings.some(c=>[
   'Draft','Revision Required','Pending Review','Under Review','Awaiting Approval'
  ].includes(c.status))
 )){
  throw Error('Finish the existing revision before creating another.');
 }

 const old=await readCourseDraft(source.draftPayload);
 if(!old||old.id!==source.id){
  throw Error('Original editable course data is unavailable or does not match this course. Open the original draft in the browser where it was saved.');
 }

 if(old.fields.version&&source.version&&old.fields.version!==source.version){
  throw Error('The editable draft belongs to a different course version. Reconcile the source before cloning.');
 }
 const pinned=validateSyllabusLink(source,old.fields);
 const id=crypto.randomUUID();
 let code=source.code;
 if(!revision){
  let n=1;
  do{code=source.code+'-COPY-'+n++}
  while((data.courses||[]).some(c=>c.code?.toLowerCase()===code.toLowerCase()));
 }

 // The digital course version is independent of the curriculum and syllabus versions.
 const version=revision
  ?String(Math.max(1,...siblings.map(c=>parseInt(c.version)||1))+1)+'.0'
  :'1.0';

 const fields:Record<string,string>={
  ...old.fields,
  ...courseFeedbackFields(source,old.fields),
  code,
  name:revision?source.name:source.name+' (Copy)',
  courseFamily:revision?family:id,
  version
 };

 // The structure node IDs are scoped to the course draft. Keep them unchanged
 // so module outcomes, prescribed-topic mappings and content references survive.
 // Course outcome IDs, in contrast, must be unique in the shared data store.
 const outcomeIds=new Map<string,string>();
 const outcomes=old.outcomes.map(o=>{
  const inheritedPrefix=old.id+':academic:';
  const initialPrefix=old.id+':initial-co:';
  const newId=o.id.startsWith(inheritedPrefix)
   ?id+':academic:'+o.id.slice(inheritedPrefix.length)
   :o.id.startsWith(initialPrefix)
   ?id+':initial-co:'+o.id.slice(initialPrefix.length)
   :crypto.randomUUID();
  outcomeIds.set(o.id,newId);
  return {...o,id:newId,mapping:{...o.mapping}};
 });

 // Bloom taxonomy is stored under the outcome ID, not the structure node ID.
 // Transfer it to the new outcome IDs without leaving stale references.
 for(const key of Object.keys(fields)){
  if(key.startsWith('bloom:'))delete fields[key];
 }
 for(const [oldId,newId] of outcomeIds){
  const value=old.fields['bloom:'+oldId]??source['bloom:'+oldId];
  if(value!==undefined)fields['bloom:'+newId]=value;
 }

 if(pinned){
  // All official identifiers, the snapshot and syllabusSource:<node>:*
  // mappings stay exactly as they were in the source draft.
  fields.assessmentProgramme=pinned.programme.id;
  fields.assessmentCurriculum=pinned.curriculum.id;
  fields.assessmentAcademicCourse=pinned.course.id;
  fields.academicSyllabusVersion=pinned.syllabus.version;
  fields.academicApprovalReference=pinned.syllabus.reference||fields.syllabusReference||'';
 }

 // Reset digital-course lifecycle metadata, not official academic approval references.
 const resetKeys=['supersededAt','supersededBy','publishedAt','publishedBy',
  'submittedAt','submittedBy','reviewChecks','reviewDecision','reviewRemarks',
  'approvalRemarks','reviewedBy','approvedBy','reviewUpdatedAt','reviewedAt',
  'approvedAt','archivedAt','archivedBy','rejectedAt','rejectedBy'];
 for(const key of resetKeys)delete fields[key];
 if('status' in fields)fields.status='Draft';
 const draft={...old,id,step:1,flowVersion:3,fields,outcomes};
 const payload=await storeCourseDraft(tenant,draft);

 // Recheck the shared collection before saving the new independent draft.
 const latest=load(tenant);
 if(JSON.stringify(latest.courses)!==JSON.stringify(data.courses)){
  throw Error('Courses changed. Retry.');
 }

 const retained:RecordRow={...source};
 for(const key of Object.keys(retained)){
  // The editable payload supplies current node/CO references and pin metadata.
  if(key.startsWith('bloom:')||key.startsWith('syllabusSource:')||
    syllabusPinKeys.includes(key)){
   delete retained[key];
  }
 }

 for(const key of resetKeys)delete retained[key];
 const record:RecordRow={
  ...retained,...fields,id,version,status:'Draft',
  draftPayload:payload,draftStep:'2',instructor:'',
  supersededAt:'',publishedAt:'',submittedAt:'',
  reviewChecks:'',reviewDecision:'',reviewRemarks:'',approvalRemarks:'',
  reviewedBy:'',approvedBy:'',reviewUpdatedAt:'',
  reviewedAt:'',approvedAt:'',supersededBy:'',
  createdAt:new Date().toISOString(),createdBy:actor,
  updatedAt:new Date().toISOString(),updatedBy:actor,
  previousVersionId:revision?source.id:'',rootId:revision?family:id
 };

 // Syllabus-linked courses already point to an existing official mapping.
 // Do not duplicate or edit that academic master mapping for a new course.
 // Keep the original mapping-copy behavior only for unlinked legacy revisions.
 const links=revision&&!pinned
  ?(latest.curriculumCourses||[])
    .filter(m=>m.course===sourceId)
    .map(m=>({...m,id:crypto.randomUUID(),course:id}))
  :[];

 // Nothing is changed in the original published record, its offerings,
 // allocations, registrations, reviews or learner progress.
 save(tenant,{
  ...latest,
  courses:[...(latest.courses||[]),record],
  curriculumCourses:[...(latest.curriculumCourses||[]),...links]
 });
 return id;
}

export function syllabusText(c:RecordRow,d:Data){
 const name=(k:string,id:string)=>
  (d[k]||[]).find(r=>r.id===id)?.name||id||'Not configured';

 let units='';
 try{
  units=JSON.parse(c.structure||'[]').map((
   u:{title:string;lessons?:{title:string;topics?:{title:string}[]}[]},
   i:number
  )=>`${i+1}. ${u.title}\n${(u.lessons||[]).map(l=>
   '  '+l.title+'\n'+(l.topics||[]).map(t=>'    '+t.title).join('\n')
  ).join('\n')}`).join('\n');
 }catch{}

 const outcomes=(d.cos||[]).filter(o=>o.course===c.id)
  .map(o=>o.code+': '+o.name).join('; ');
 const pinned=readPinnedSyllabus(c);

 // For linked academic courses, distinguish the official versioned syllabus
 // from the editable digital course structure.
 if(pinned){
  const officialUnits=pinned.units.map((u,i)=>[
   `${i+1}. ${u.name}`,
   u.hours?'   Teaching hours: '+u.hours:'',
   u.outcomes?'   Prescribed outcomes: '+u.outcomes:'',
   ...u.topics.map(t=>'   - '+t.name),
   u.resources?'   Resources: '+u.resources:''
  ].filter(Boolean).join('\n')).join('\n\n');

  return [
   c.name+' ('+c.code+')',
   'Digital course version: '+c.version+' | '+c.status,
   'Programme: '+pinned.programme.name,
   'Curriculum: '+pinned.curriculum.name,
   'Curriculum version: '+(pinned.curriculum.version||'Not configured'),
   'Official subject: '+pinned.course.name+' ('+pinned.course.code+')',
   'Syllabus version: '+pinned.syllabus.version,
   'Syllabus authority: '+(
    pinned.syllabus.authorityName||pinned.syllabus.ownerName||
    name('authorities',pinned.syllabus.owner||pinned.syllabus.authority)
   ),
   'Official document reference: '+(pinned.syllabus.reference||'Not configured'),
   'Syllabus effective date: '+(pinned.syllabus.effective||'Not configured'),
   'Prescribed credits: '+(pinned.course.credits||'Not configured'),
   'Official syllabus units:\n'+officialUnits,
   'Prescribed assessment: '+(pinned.syllabus.assessment||'Not configured'),
   'Digital syllabus coverage: '+(
    c.syllabusCoverage!==undefined&&c.syllabusCoverage!==''&&
    Number.isFinite(Number(c.syllabusCoverage))
     ?c.syllabusCoverage+'% (saved coverage; requires review)'
     :'Not calculated'
   ),
   'Digital course objectives: '+(c.syllabusObjectives||'Not configured'),
   'Digital course outcomes: '+(outcomes||'Not configured'),
   'Digital course structure:\n'+(units||'Not configured'),
   'Teaching hours: '+(c.syllabusHours||'Not configured'),
   'Textbooks: '+(c.syllabusTextbooks||'Not configured'),
   'References: '+(c.syllabusReferences||'Not configured'),
   'Assessment: Internal '+(c.internal||'—')+' / External '+(c.external||'—')
  ].join('\n\n');
 }

 // An incomplete official link must not be presented as an approved syllabus.
 if(c.syllabusId){
  return [
   c.name+' ('+c.code+')',
   'Digital course version: '+c.version+' | '+c.status,
   'Official syllabus snapshot unavailable or inconsistent.',
   'Recorded syllabus version: '+(c.syllabusVersion||'Not configured'),
   'Digital course structure (not the official syllabus):\n'+(units||'Not configured')
  ].join('\n\n');
 }

 // Original unlinked/legacy course export behavior remains unchanged.
 return [
  c.name+' ('+c.code+')',
  'Version: '+c.version+' | '+c.status,
  'Programme: '+name('programmes',c.assessmentProgramme),
  'Curriculum: '+name('curricula',c.assessmentCurriculum),
  'Credits: '+(c.credits||'—'),
  'Effective year: '+(c.syllabusEffectiveYear||'Not configured'),
  'Objectives: '+(c.syllabusObjectives||'Not configured'),
  'Course outcomes: '+outcomes,
  'Unit-wise syllabus:\n'+units,
  'Teaching hours: '+(c.syllabusHours||'Not configured'),
  'Textbooks: '+(c.syllabusTextbooks||'Not configured'),
  'References: '+(c.syllabusReferences||'Not configured'),
  'Assessment: Internal '+(c.internal||'—')+' / External '+(c.external||'—')
 ].join('\n\n');
}
