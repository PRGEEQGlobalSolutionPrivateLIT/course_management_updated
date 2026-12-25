'use client';
import {useEffect,useState,useRef} from 'react';
import {useRouter} from 'next/navigation';
import Header from '../components/Header';
import Sidebar from '../components/Sidebar';
import {readSession,isAdmin} from '../config/access';
import {load,save,permitted,type Data,type RecordRow} from '../../foundation/store';
import shell from '../../foundation/Foundation.module.css';
import s from './CourseOfferings.module.css';
import {eligibleLearners,groupsOf,groupText,overlaps,prerequisiteOK,liveRegistration} from './learnerAllocation';
import {registry} from '../../administration/registry';

const fresh=():RecordRow=>({id:crypto.randomUUID(),status:'Draft',step:'0',course:'',mapping:'',year:'',term:'',batch:'',section:'',faculty:'',additional:'',learners:'[]',method:'all',allocationScope:'section',groups:'[]',start:'',end:'',mode:'',timezone:'Asia/Kolkata'});
const ids=(v:string)=>{try{const a=JSON.parse(v||'[]');return Array.isArray(a)?a.filter(x=>typeof x==='string') as string[]:[]}catch{return [] as string[]}};
const matchesRef=(value:string|undefined,record:RecordRow|undefined)=>!!value&&!!record&&(value===record.id||value===record.name);
const active=(r:RecordRow)=>!['deleted','archived','inactive','rejected','disabled'].includes((r.status||'').toLowerCase());

const parse=<T,>(v:string|undefined,fallback:T):T=>{try{return JSON.parse(v||'') as T}catch{return fallback}};
type PinnedUnit={id:string;name:string;hours:string;outcomes:string;resources:string;topics:{id:string;name:string}[]};
type PinnedSyllabus={
 syllabus:RecordRow;mapping:RecordRow;programme:RecordRow;
 curriculum:RecordRow;course:RecordRow;units:PinnedUnit[];
};
function readPinnedSyllabus(fields?:Record<string,string>):PinnedSyllabus|undefined{
 if(!fields?.syllabusId||!fields.syllabusSnapshot)return;
 const p=parse<PinnedSyllabus|null>(fields.syllabusSnapshot,null);
 if(
  p?.syllabus?.id===fields.syllabusId&&p.syllabus.version===fields.syllabusVersion&&
  p.programme?.id===fields.syllabusProgrammeId&&p.curriculum?.id===fields.syllabusCurriculumId&&
  p.course?.id===fields.syllabusCourseId&&p.mapping?.id===fields.syllabusMappingId&&
  p.mapping.curriculum===p.curriculum.id&&p.mapping.course===p.course.id&&
  p.curriculum.programme===p.programme.id&&Array.isArray(p.units)&&p.units.length>0&&
  new Set(p.units.map(u=>u?.id)).size===p.units.length&&
  p.units.every(u=>!!u&&typeof u.id==='string'&&typeof u.name==='string'&&
   Array.isArray(u.topics)&&u.topics.length>0&&
   u.topics.every(t=>!!t&&typeof t.id==='string'&&typeof t.name==='string'))&&
  new Set(p.units.flatMap(u=>u.topics.map(t=>t.id))).size===p.units.reduce((n,u)=>n+u.topics.length,0)
 )return p;
}
function tenantTypeFor(institutionId:string,fallback:string){
 try{
  const r=registry(),institution=r.institutions.find(i=>i.id===institutionId);
  return r.tenants.find(t=>t.id===institution?.tenantId)?.type||fallback;
 }catch{return fallback;}
}
function nonAcademicTenant(type:string){
 const key=(type||'').trim().toLowerCase().replace(/[\s_-]+/g,' ');
 return ['corporate','corporation','government','government agency','govt','ngo',
 'non governmental organization','non governmental organisation','bootcamp',
 'training bootcamp','corporate organization','corporate organisation'].includes(key);
}
const usableAcademicRecord=(r:RecordRow)=>!['Deleted','Inactive','Withdrawn','Revoked'].includes(r.status);
const syllabusValueText=(value:unknown)=>typeof value==='string'?value.trim():'';
const isDigitalCourseRecord=(r:RecordRow)=>!!(r.draftPayload||r.structure||r.courseFamily||r.template||r.format);
function prescribedUnits(data:Data,syllabus:RecordRow):PinnedUnit[]{
 const active=(r:RecordRow)=>usableAcademicRecord(r)&&(r.status!=='Archived'||['Archived','Superseded','Retained'].includes(syllabus.status));
 let raw:unknown=[];
 try{raw=JSON.parse(syllabus.units||'[]')}catch{}
 const unitRows=(data.syllabusUnits||[]).filter(r=>(r.syllabus||r.syllabusId||r.syllabusVersionId)===syllabus.id&&active(r));
 const entries=unitRows.length?unitRows:Array.isArray(raw)?raw:[];
 const seen=new Set<string>();
 return entries.flatMap((entry:unknown,index:number)=>{
  if(!entry||typeof entry!=='object')return [];
  const unit=entry as Record<string,unknown>;
  const name=syllabusValueText(unit.name)||syllabusValueText(unit.title);
  const unitId=syllabusValueText(unit.id)||syllabus.id+':unit:'+index;
  if(!name||seen.has(unitId))return [];
  seen.add(unitId);
  const separate=(data.syllabusTopics||[]).filter(t=>(t.unit||t.unitId)===unitId&&(!(t.syllabus||t.syllabusId||t.syllabusVersionId)||(t.syllabus||t.syllabusId||t.syllabusVersionId)===syllabus.id)&&active(t));
  const items:unknown[]=separate.length?separate:Array.isArray(unit.topics)?unit.topics:syllabusValueText(unit.topics).split(/\r?\n/);
  const topicIds=new Set<string>();
  const topics=items.flatMap((item,i)=>{
   const obj=item&&typeof item==='object'?item as Record<string,unknown>:undefined;
   const title=typeof item==='string'?item.trim():syllabusValueText(obj?.name)||syllabusValueText(obj?.title)||syllabusValueText(obj?.topic);
   const topicId=syllabusValueText(obj?.id)||unitId+':topic:'+i;
   if(!title||topicIds.has(topicId))return [];
   topicIds.add(topicId);return [{id:topicId,name:title}];
  });
  return [{id:unitId,name,hours:syllabusValueText(unit.hours)||syllabusValueText(unit.teachingHours),outcomes:syllabusValueText(unit.outcomes)||syllabusValueText(unit.objectives),resources:syllabusValueText(unit.resources),topics}];
 });
}

function officialProblem(data:Data,pin:PinnedSyllabus){
 const source=[...(data.syllabi||[]),...(data.syllabusVersions||[])].find(r=>r.id===pin.syllabus.id);
 if(!source||source.version!==pin.syllabus.version||
   !['Published','Adopted','Retained','Superseded','Archived'].includes(source.status))
  return 'The pinned official syllabus is not available as an issued version in this institution. Ask Academic Management to verify or adopt it.';
 const mapping=(data.curriculumCourses||[]).find(r=>r.id===pin.mapping.id);
 const curriculum=(data.curricula||[]).find(r=>r.id===pin.curriculum.id);
 const programme=(data.programmes||[]).find(r=>r.id===pin.programme.id);
 const subject=(data.courses||[]).find(r=>r.id===pin.course.id);
 if((source.mapping||source.curriculumCourse||source.mappingId)!==pin.mapping.id||
    !mapping||!usableAcademicRecord(mapping)||mapping.curriculum!==pin.curriculum.id||mapping.course!==pin.course.id||
    !curriculum||!['Approved','Published','Adopted','Active','Retained','Superseded','Archived'].includes(curriculum.status)||
    curriculum.programme!==pin.programme.id||curriculum.version!==pin.curriculum.version||
    !programme||!usableAcademicRecord(programme)||!subject||!usableAcademicRecord(subject)||isDigitalCourseRecord(subject))
  return 'The pinned programme, curriculum version or subject mapping is no longer consistent with Academic Management.';
 if(['owner','authority','reference','awarding','effective','source','sourceType','assessment'].some(k=>(source[k]||'')!==(pin.syllabus[k]||''))||
    JSON.stringify(prescribedUnits(data,source))!==JSON.stringify(pin.units))
  return 'The official syllabus differs from the saved snapshot. Request revision and select the applicable issued version again.';
 return '';
}

const record=(d:Data,k:string,id?:string)=>(d[k]||[]).find(r=>r.id===id);
const academicType=(c:RecordRow|undefined,tenantType:string)=>{
 if(!c||nonAcademicTenant(tenantType))return false;
 const t=c.template||c.format||'';
 return ['Academic & Curriculum','Academic Course'].includes(t)||((!t||['Blank Course','Blank Template','Custom Template'].includes(t))&&(c.nature==='Credit Bearing'||!!c.syllabusId));
};
const bootType=(c:RecordRow|undefined,tenantType:string)=>!!c&&!academicType(c,tenantType)&&((c.template||c.format)==='Bootcamp & Intensive'||['bootcamp','training bootcamp'].includes(tenantType.trim().toLowerCase()));
const publishedDigital=(c:RecordRow)=>active(c)&&['visible','published'].includes((c.status||'').toLowerCase())&&isDigitalCourseRecord(c)&&!!c.version;
const courseFor=(d:Data,o:RecordRow)=>{const id=o.course||record(d,'curriculumCourses',o.mapping)?.course;const matches=(d.courses||[]).filter(c=>c.id===id&&(!o.version||c.version===o.version));return matches.length===1?matches[0]:undefined;};
const courseIdFor=(d:Data,o:RecordRow)=>o.course||record(d,'curriculumCourses',o.mapping)?.course||'';
const allocationType=(d:Data,o:RecordRow,tenantType:string)=>{
 if(nonAcademicTenant(tenantType))return bootType(courseFor(d,o),tenantType)?'cohort':'direct';
 if(o.status!=='Draft'&&['academic','cohort','direct'].includes(o.allocationType))return o.allocationType;
 const c=courseFor(d,o);
 return academicType(c,tenantType)?'academic':bootType(c,tenantType)?'cohort':'direct';
};
const codeKey=(v?:string)=>(v||'').trim().replace(/\s+/g,' ').toLowerCase();
function needsOfficialSyllabus(d:Data,c:RecordRow,tenantType:string){
 if(!academicType(c,tenantType))return false;
 if(c.syllabusId||c.syllabusSnapshot||c.syllabusVersion)return true;
 if((c.template||c.format)!=='Academic & Curriculum')return false;
 return (d.courses||[]).some(r=>!isDigitalCourseRecord(r)&&usableAcademicRecord(r)&&
  ((!!c.assessmentAcademicCourse&&r.id===c.assessmentAcademicCourse)||
    (!!codeKey(c.code)&&codeKey(r.code)===codeKey(c.code))));
}
const schemeApproved=(r:RecordRow)=>['Approved','Published','Adopted','Active','Retained','Superseded','Archived'].includes(r.status);
function mappingOptions(d:Data,c:RecordRow|undefined,tenantType:string){
 if(!c||!academicType(c,tenantType))return [];
 if(needsOfficialSyllabus(d,c,tenantType)){
  const pin=readPinnedSyllabus(c);
  const m=pin&&record(d,'curriculumCourses',pin.mapping.id);
  return m&&usableAcademicRecord(m)?[m]:[];
 }
 return (d.curriculumCourses||[]).filter(m=>active(m)&&m.course===c.id&&(!c.assessmentCurriculum||m.curriculum===c.assessmentCurriculum));
}
type AcademicContext={pin?:PinnedSyllabus;mapping?:RecordRow;curriculum?:RecordRow;programme?:RecordRow;problem:string};
function academicContext(d:Data,c:RecordRow|undefined,mappingId:string,tenantType:string):AcademicContext{
 if(!c||!academicType(c,tenantType))return {problem:''};
 const options=mappingOptions(d,c,tenantType),pin=readPinnedSyllabus(c);
 const mapping=options.find(m=>m.id===mappingId);
 const curriculum=record(d,'curricula',pin?.curriculum.id||mapping?.curriculum||c.assessmentCurriculum);
 const programme=record(d,'programmes',pin?.programme.id||curriculum?.programme||c.assessmentProgramme);
 if(needsOfficialSyllabus(d,c,tenantType)){
  if(!pin)return {problem:'The prescribed subject has no valid pinned official syllabus. Revise the digital course and publish it again.'};
  const problem=officialProblem(d,pin);
  if(problem)return {pin,mapping,curriculum,programme,problem};
  if(!mapping||mapping.id!==pin.mapping.id)return {pin,mapping,curriculum,programme,problem:'The official subject mapping is not selected. Reselect the course.'};
 }else if(options.length&&!mapping)return {mapping,curriculum,programme,problem:'Select the applicable curriculum mapping.'};
 if(!programme||!usableAcademicRecord(programme))return {pin,mapping,curriculum,programme,problem:'The course must have a valid programme in Academic Management.'};
 if(curriculum&&(!schemeApproved(curriculum)||curriculum.programme!==programme.id))return {pin,mapping,curriculum,programme,problem:'The curriculum is not an approved version for this programme.'};
 if((c.assessmentCurriculum||mappingId)&&!curriculum)return {pin,mapping,curriculum,programme,problem:'The assigned curriculum is unavailable.'};
 return {pin,mapping,curriculum,programme,problem:''};
}
// Existing batch configuration snapshots are immutable. Do not infer a scheme
// from its name if several approved versions could apply to the same programme.
function batchProblem(d:Data,batch:RecordRow,context:AcademicContext,historical=false,previouslyPinned=false){
 const programme=context.programme,curriculum=context.curriculum;
 if(!active(batch)||!matchesRef(batch.programme,programme))return 'Batch belongs to a different programme.';
 if(!curriculum)return '';
 const ref=batch.curriculum||batch.curriculumId||batch.curriculumVersionId||batch.scheme;
 const version=batch.curriculumVersion;
 if(ref&&ref!==curriculum.id&&ref!==curriculum.name)return 'Batch is assigned to another curriculum.';
 if(version&&version!==curriculum.version&&version!==curriculum.id)return 'Batch is assigned to another curriculum version.';
 if(batch.configurationSnapshot){
  const snapshot=record(d,'configurationSnapshots',batch.configurationSnapshot);
  const contents=parse<{programme?:RecordRow;curricula?:RecordRow[]}|null>(snapshot?.snapshot,null);
  if(!snapshot||snapshot.programme!==programme?.id||!Array.isArray(contents?.curricula))return 'Batch configuration snapshot is missing or invalid.';
  const schemes=contents.curricula.filter(r=>r&&r.programme===programme?.id&&schemeApproved(r));
  if(!schemes.some(r=>r.id===curriculum.id&&r.version===curriculum.version))return 'The curriculum version is not in the batch configuration snapshot.';
  if(!previouslyPinned&&!ref&&!version&&schemes.length>1)return 'Batch configuration has multiple schemes. Assign the applicable curriculum in Academic Management.';
  return '';
 }
 if(ref||version)return '';
 const candidates=(d.curricula||[]).filter(r=>r.programme===programme?.id&&schemeApproved(r));
 if(!previouslyPinned&&(historical||candidates.length>1))return 'Assign the batch curriculum version in Academic Management before allocating this course.';
 return '';
}
function termSemester(term?:RecordRow){
 const explicit=term?.semester||term?.semesterNumber||term?.period;
 if(explicit&&/^\d+$/.test(explicit.trim()))return Number(explicit);
 const match=(term?.name||'').trim().match(/^(?:semester|sem)\s*[- ]?(\d+)$/i);
 return match?Number(match[1]):undefined;
}
function groupProblem(d:Data,o:RecordRow,c:RecordRow,ctx:AcademicContext){
 const groups=groupsOf(o),yr=record(d,'years',o.year),term=record(d,'terms',o.term);
 if(!yr||!active(yr)||!term||!active(term)||!matchesRef(term.year,yr)||!groups.length)return 'Complete academic year, term, batch and section allocation.';
 const prescribed=ctx.mapping?.semester,actual=termSemester(term);
 if(prescribed&&/^\d+$/.test(prescribed)&&actual!==undefined&&Number(prescribed)!==actual)return 'The selected term does not match the prescribed semester.';
 for(const g of groups){
  const batch=record(d,'batches',g.batch);
  if(!batch)return 'A selected batch is unavailable.';
  const snapshot=o.status!=='Draft'?parse<{curriculum?:string;curriculumVersion?:string;groups?:{batch:string;section:string}[]}>(o.academicAllocationSnapshot,{}):{};
  const previouslyPinned=!!snapshot&&snapshot.curriculum===ctx.curriculum?.id&&snapshot.curriculumVersion===ctx.curriculum?.version&&Array.isArray(snapshot.groups)&&snapshot.groups.some(x=>x.batch===g.batch&&x.section===(g.section||''));
  const issue=batchProblem(d,batch,ctx,!!c.supersededBy,previouslyPinned);
  if(issue)return (batch.name||batch.id)+': '+issue;
  if(g.section){
   const section=record(d,'sections',g.section);
   if(!section||!active(section)||!matchesRef(section.batch,batch))return 'A selected section does not belong to its batch.';
  }
 }
 return '';
}
const learnerRole=(u:RecordRow)=>/^(learner|student|participant|trainee|employee|officer|beneficiary|apprentice|cadet)$/i.test((u.role||'').trim())&&/^active$/i.test(u.status||'');
const directLearners=(d:Data)=>(d.users||[]).filter(learnerRole);
function eligibleFor(d:Data,o:RecordRow,tenantType:string){
 if(allocationType(d,o,tenantType)!=='academic')return directLearners(d);
 // Evaluate each selected group through the existing matching helper, including
 // multi-section allocations. Never allocate to unrelated programme batches.
 const result=new Map<string,RecordRow>();
 for(const g of groupsOf(o)){
  const batch=record(d,'batches',g.batch);
  if(!batch||!active(batch))continue;
  if(g.section){
   const section=record(d,'sections',g.section);
   if(!section||!active(section)||!matchesRef(section.batch,batch))continue;
  }
  const scoped={...o,batch:g.batch,section:g.section||'',groups:JSON.stringify([g]),allocationScope:g.section?'section':'batch'};
  for(const u of eligibleLearners(d,scoped))if(learnerRole(u))result.set(u.id,u);
 }
 return [...result.values()];
}
const eligibleWithRules=(d:Data,o:RecordRow,tenantType:string,institutionId:string)=>eligibleFor(d,o,tenantType).filter(u=>o.prerequisiteMode!=='mandatory'||prerequisiteOK(d,o,u.id,institutionId));
function versionFields(c:RecordRow|undefined,ctx:AcademicContext,kind:string):Record<string,string>{
 const academic=kind==='academic',pin=academic?ctx.pin:undefined;
 return {version:c?.version||'',courseVersion:c?.version||'',courseFamily:c?.courseFamily||c?.id||'',
 allocationType:kind,programme:academic?ctx.programme?.id||'':'',curriculum:academic?ctx.curriculum?.id||'':'',
 curriculumVersion:academic?ctx.curriculum?.version||'':'',syllabusId:pin?.syllabus.id||'',syllabusVersion:pin?.syllabus.version||'',
 syllabusProgrammeId:pin?.programme.id||'',syllabusCurriculumId:pin?.curriculum.id||'',syllabusCurriculumVersion:pin?.curriculum.version||'',
 syllabusCourseId:pin?.course.id||'',syllabusMappingId:pin?.mapping.id||'',syllabusAuthority:pin?.syllabus.owner||pin?.syllabus.authority||'',
 syllabusReference:pin?.syllabus.reference||'',syllabusEffective:pin?.syllabus.effective||'',syllabusSourceType:pin?.syllabus.sourceType||pin?.syllabus.source||''};
}
function academicSnapshot(d:Data,o:RecordRow,ctx:AcademicContext){
 const pin=ctx.pin;
 return JSON.stringify({programme:ctx.programme?.id||'',programmeName:ctx.programme?.name||'',curriculum:ctx.curriculum?.id||'',curriculumName:ctx.curriculum?.name||'',curriculumVersion:ctx.curriculum?.version||'',mapping:ctx.mapping?.id||'',semester:ctx.mapping?.semester||'',subject:pin?.course.id||'',subjectCode:pin?.course.code||'',subjectName:pin?.course.name||'',syllabusId:pin?.syllabus.id||'',syllabusVersion:pin?.syllabus.version||'',syllabusAuthority:pin?.syllabus.owner||pin?.syllabus.authority||'',syllabusReference:pin?.syllabus.reference||'',syllabusEffective:pin?.syllabus.effective||'',groups:groupsOf(o).map(g=>({batch:g.batch,section:g.section||'',batchName:record(d,'batches',g.batch)?.name||g.batch,sectionName:record(d,'sections',g.section)?.name||g.section||'',configurationSnapshot:record(d,'batches',g.batch)?.configurationSnapshot||''}))});
}
type AcademicSnapshot={programmeName?:string;curriculumName?:string;curriculumVersion?:string;semester?:string;subjectCode?:string;subjectName?:string;syllabusVersion?:string;syllabusAuthority?:string;syllabusReference?:string;syllabusEffective?:string;groups?:{batchName:string;sectionName:string}[]};
const storedAcademicSnapshot=(o:RecordRow)=>parse<AcademicSnapshot|null>(o.academicAllocationSnapshot,null)||{};
function academicPairs(d:Data,o:RecordRow,c?:RecordRow,ctx?:AcademicContext):[string,string|undefined][]{
 if(o.status!=='Draft'){
  const snapshot=storedAcademicSnapshot(o);
  // Older offerings without an explicit version remain readable; do not
  // back-fill them using whichever syllabus happens to be current today.
  return [['Programme',snapshot.programmeName||record(d,'programmes',o.programme||o.syllabusProgrammeId)?.name],
    ['Curriculum',snapshot.curriculumName||record(d,'curricula',o.curriculum||o.syllabusCurriculumId)?.name],
    ['Curriculum version',o.curriculumVersion||o.syllabusCurriculumVersion],['Official subject',[snapshot.subjectCode,snapshot.subjectName].filter(Boolean).join(' · ')],
    ['Official syllabus version',o.syllabusVersion],['Syllabus authority',o.syllabusAuthority],['Official reference',o.syllabusReference],
    ['Prescribed semester',snapshot.semester],['Digital course version',o.version]];
 }
 const pin=ctx?.pin;
 return [['Programme',ctx?.programme?.name],['Curriculum',ctx?.curriculum?.name],['Curriculum version',ctx?.curriculum?.version],
  ['Official subject',pin?[pin.course.code,pin.course.name].filter(Boolean).join(' · '):''],
  ['Official syllabus version',pin?.syllabus.version],['Syllabus authority',pin?.syllabus.owner||pin?.syllabus.authority],
  ['Official reference',pin?.syllabus.reference],['Prescribed semester',ctx?.mapping?.semester],['Digital course version',c?.version]];
}
function pinMatches(d:Data,o:RecordRow){
 const c=courseFor(d,o);
 if(!c||!o.version||c.version!==o.version)return false;
 if(o.syllabusId){
  const p=readPinnedSyllabus(c);
  if(!p||o.syllabusId!==p.syllabus.id||o.syllabusVersion!==p.syllabus.version||o.syllabusCurriculumId!==p.curriculum.id||o.syllabusCurriculumVersion!==p.curriculum.version||o.mapping!==p.mapping.id)return false;
  if(o.academicAllocationSnapshot&&(o.programme!==p.programme.id||o.curriculum!==p.curriculum.id||o.curriculumVersion!==p.curriculum.version||o.syllabusCourseId!==p.course.id||o.syllabusMappingId!==p.mapping.id))return false;
 }
 return true;
}
function registrationFields(o:RecordRow):Record<string,string>{
 return {course:o.course||'',version:o.version||'',courseVersion:o.version||'',programme:o.programme||'',curriculum:o.curriculum||'',curriculumVersion:o.curriculumVersion||'',syllabusId:o.syllabusId||'',syllabusVersion:o.syllabusVersion||''};
}
function registerRows(d:Data,o:RecordRow,students:string[]){
 const existing=d.registrations||[],known=new Set(existing.filter(r=>r.offering===o.id).map(r=>r.student));
 const additions=[...new Set(students)].filter(id=>!known.has(id)).map(student=>({id:crypto.randomUUID(),offering:o.id,student,status:'Saved',enrolledAt:new Date().toISOString(),...registrationFields(o)}));
 return additions.length?[...existing,...additions]:existing;
}
function syncOfferingRegistrations(d:Data,tenantType:string,institutionId:string):Data{
 let next=d;
 for(const o of d.offerings||[]){
  if(!['Active','Scheduled'].includes(o.status)||!['all',''].includes(o.method||'')||allocationType(d,o,tenantType)!=='academic'||['no','false','off','0'].includes((o.autoNew||'').trim().toLowerCase())||!pinMatches(d,o))continue;
  const course=courseFor(d,o)!;
  const ctx=academicContext(d,course,o.mapping,tenantType);
  if(ctx.problem||groupProblem(d,o,course,ctx))continue;
  const current=next.registrations||[];
  const remaining=Number(o.capacity)>0?Math.max(0,Number(o.capacity)-current.filter(r=>r.offering===o.id&&(liveRegistration(r)||r.status==='Pending')).length):Infinity;
  const seen=new Set(current.filter(r=>r.offering===o.id).map(r=>r.student));
  const students=eligibleWithRules(next,o,tenantType,institutionId).filter(u=>!seen.has(u.id)).slice(0,remaining).map(u=>u.id);
  const registrations=registerRows(next,o,students);
  if(registrations!==current&&students.length)next={...next,registrations};
 }
 return next;
}
function sameCourse(d:Data,o:RecordRow,c:RecordRow){
 const old=courseFor(d,o);
 if(courseIdFor(d,o)===c.id)return true;
 if(!old)return false;
 if((old.courseFamily||old.id)===(c.courseFamily||c.id))return true;
 const subject=o.syllabusCourseId||old.syllabusCourseId||old.assessmentAcademicCourse;
 return !!subject&&subject===(c.syllabusCourseId||c.assessmentAcademicCourse);
}
const todayKey=()=>{const n=new Date();return n.getFullYear()+'-'+String(n.getMonth()+1).padStart(2,'0')+'-'+String(n.getDate()).padStart(2,'0')};
const ruleKeys=['start','end','mode','timezone','pace','sequence','sequenceLevel','prerequisiteMode','prerequisiteLogic','prerequisiteCourses','releaseDate','deadline','grace','lateCompletion','accessExpiry','download','videoDownload','notesPermission','bookmarkPermission'] as const;
function deliveryProblem(o:RecordRow,d:Data){
 if(!o.start||!o.end||o.end<o.start||!o.mode)return 'Enter valid delivery dates and mode.';
 const prereqs=ids(o.prerequisiteCourses);
 if(o.prerequisiteMode==='mandatory'&&!prereqs.length)return 'Select compulsory prerequisite courses.';
 if(prereqs.some(id=>id===o.course||!record(d,'courses',id)))return 'Select valid prerequisite courses.';
 if(o.deadline&&(o.deadline<o.start||o.deadline>o.end))return 'Deadline must fall within the offering dates.';
 if(o.syllabusEffective&&o.start<o.syllabusEffective)return 'The offering starts before the pinned syllabus effective date.';
 return '';
}
function VersionDetails({data,offering,course,context}:{data:Data;offering:RecordRow;course?:RecordRow;context?:AcademicContext}){
 const list=academicPairs(data,offering,course,context);
 return <div className={s.versionDetails}><div className={s.pairs}>{list.filter(([k,v])=>!!v||['Curriculum version','Official syllabus version','Digital course version'].includes(k)).map(([k,v])=><div key={k}><small>{k}</small><b>{v||'Not pinned'}</b></div>)}</div>{offering.status!=='Draft'&&<p className={s.helper}>{offering.academicAllocationSnapshot?'Assigned versions are retained for this offering.':'Legacy offering: only previously recorded references are shown. No version has been inferred or migrated.'}</p>}</div>;
}

function DateField({value,onChange}:{value:string;onChange:(v:string)=>void}){const [open,O]=useState(false),[month,M]=useState(new Date());const ref=useRef<HTMLDivElement>(null);useEffect(()=>{const close=(e:PointerEvent)=>{if(!ref.current?.contains(e.target as Node))O(false)};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close)},[]);const y=month.getFullYear(),m=month.getMonth(),offset=new Date(y,m,1).getDay(),days=new Date(y,m+1,0).getDate();return <div className={s.calendar} ref={ref} onKeyDown={e=>{if(e.key==='Escape')O(false)}}><button type="button" className={s.dateTrigger} aria-expanded={open} onClick={()=>{if(!open)M(value?new Date(value+'T00:00:00'):new Date());O(!open)}}>{value?value.split('-').reverse().join('/'):'Select date'}<span aria-hidden="true">▦</span></button>{open&&<div className={s.calendarPopup}><div className={s.calendarHeader}><button type="button" aria-label="Previous month" onClick={()=>M(new Date(y,m-1,1))}>‹</button><b>{month.toLocaleDateString('en-GB',{month:'long',year:'numeric'})}</b><button type="button" aria-label="Next month" onClick={()=>M(new Date(y,m+1,1))}>›</button></div><div className={s.calendarGrid}>{['Su','Mo','Tu','We','Th','Fr','Sa'].map(d=><small key={d}>{d}</small>)}{Array.from({length:offset},(_,i)=><span key={'empty'+i}/>)}{Array.from({length:days},(_,i)=>{const k=`${y}-${String(m+1).padStart(2,'0')}-${String(i+1).padStart(2,'0')}`;return <button type="button" key={k} className={value===k?s.primary:''} onClick={()=>{onChange(k);O(false)}}>{i+1}</button>})}</div><button type="button" onClick={()=>{onChange('');O(false)}}>Clear</button></div>}</div>}
function Drop({value,onChange,options}:{value:string;onChange:(v:string)=>void;options:{id:string;name:string}[]}){const [open,O]=useState(false);const ref=useRef<HTMLDivElement>(null);useEffect(()=>{const close=(e:PointerEvent)=>{if(!ref.current?.contains(e.target as Node))O(false)};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close)},[]);return <div ref={ref} className={s.calendar} onKeyDown={e=>{if(e.key==='Escape')O(false)}}><button type="button" className={s.dateTrigger} aria-expanded={open} onClick={()=>O(!open)}><span>{options.find(o=>o.id===value)?.name||'Select'}</span><span>⌄</span></button>{open&&<div className={s.dropMenu}>{[{id:'',name:'Clear selection'},...options].map(o=><button type="button" key={o.id} aria-pressed={value===o.id} onClick={()=>{onChange(o.id);O(false)}}>{o.name}</button>)}</div>}</div>}
export default function CourseOfferings(){
 const router=useRouter();const [session,S]=useState<ReturnType<typeof readSession>>(null),[data,D]=useState<Data>({}),[collapsed,C]=useState(false),[view,V]=useState('list'),[f,F]=useState<RecordRow|null>(null),[step,T]=useState(0),[error,E]=useState(''),[query,Q]=useState(''),[status,U]=useState(''),[year,Y]=useState(''),[programme,P]=useState(''),[term,H]=useState(''),[tab,B]=useState('Overview'),[ruleTab,RT]=useState('Delivery Schedule'),[bulk,Bulk]=useState(''),[replacement,RF]=useState(''),[reason,RR]=useState('');
 useEffect(()=>{const v=readSession();if(!v?.institutionId){router.replace('/');return}S(v);const institutionId=v.institutionId;const refresh=()=>{const raw=load(institutionId);const next=isAdmin(v)&&permitted(institutionId,v.role,v.email,'Course Management','edit')?syncOfferingRegistrations(raw,tenantTypeFor(institutionId,v.tenant),institutionId):raw;if(next!==raw)save(institutionId,next);D(next)};refresh();C(innerWidth<700);window.addEventListener('focus',refresh);window.addEventListener('storage',refresh);return()=>{window.removeEventListener('focus',refresh);window.removeEventListener('storage',refresh)}},[router]);
 const tenantType=session?.institutionId?tenantTypeFor(session.institutionId,session.tenant):'';
 const academic=(c?:RecordRow)=>academicType(c,tenantType),boot=(c?:RecordRow)=>bootType(c,tenantType);
 const rows=(k:string)=>data[k]||[];const get=(k:string,id?:string)=>rows(k).find(r=>r.id===id);const name=(k:string,id?:string)=>get(k,id)?.name||'—';
 const courseId=(o:RecordRow)=>courseIdFor(data,o);
 const prog=(o:RecordRow)=>allocationType(data,o,tenantType)==='academic'?(o.programme||o.syllabusProgrammeId||get('curricula',get('curriculumCourses',o.mapping)?.curriculum)?.programme||get('batches',o.batch)?.programme):'';
 const courses=rows('courses').filter(c=>publishedDigital(c)&&(!c.supersededBy||c.id===f?.course||academic(c)&&!!readPinnedSyllabus(c)));
 const offerings=rows('offerings').filter(active);
 const course=f?courseFor(data,f):undefined;
 const isAcademic=!!f&&(view==='manage'?allocationType(data,f,tenantType)==='academic':academic(course));
 const isBoot=!!f&&(view==='manage'?allocationType(data,f,tenantType)==='cohort':boot(course));
 const mappings=mappingOptions(data,course,tenantType);
 const context=academicContext(data,course,f?.mapping||'',tenantType);
 const programmeId=context.programme?.id;
 const batches=rows('batches').filter(b=>active(b)&&!!programmeId&&matchesRef(b.programme,context.programme));
 const terms=rows('terms').filter(t=>active(t)&&matchesRef(t.year,get('years',f?.year)));
 const coordinators=rows('users').filter(u=>active(u)&&/^coordinator$/i.test((u.role||'').trim())&&/^active$/i.test(u.status||''));
 const faculty=rows('users').filter(u=>active(u)&&/^faculty$/i.test((u.role||'').trim())&&/^active$/i.test(u.status||''));
 const steps=[(!course&&!nonAcademicTenant(tenantType))||isAcademic?'Course & Academic Allocation':isBoot?'Course & Cohort Allocation':'Course & Participant Allocation','Staff & Learner Allocation','Delivery Settings & Learning Rules','Review & Activate'];
 const groupLabel=(o:RecordRow)=>{if(allocationType(data,o,tenantType)!=='academic')return o.cohort||'Direct allocation';const snapshot=storedAcademicSnapshot(o);return o.status!=='Draft'&&Array.isArray(snapshot.groups)&&snapshot.groups.length?snapshot.groups.map(g=>g.batchName+(g.sectionName?' / '+g.sectionName:'')).join(', '):groupText(data,o)};
 const eligible=(d:Data,o:RecordRow)=>eligibleFor(d,o,tenantType);
 const learners=f?eligible(data,f):[];
 const selected=f?(['self','approval'].includes(f.method)?[]:learners.filter(u=>!['manual','bulk'].includes(f.method)||ids(f.learners).includes(u.id)).map(u=>u.id)):[];
 const change=(patch:Record<string,string>)=>{F(old=>{if(!old)return old;const next={...old,...patch};if('groups' in patch){const groups=parse<{batch:string;section?:string}[]>(patch.groups,[]);next.batch=groups[0]?.batch||'';next.section=groups[0]?.section||'';}return next});E('')};const open=(o?:RecordRow)=>{const a=o?{...o,course:courseId(o)||'',faculty:o.faculty||rows('allocations').find(x=>x.offering===o.id)?.faculty||'',learners:o.learners||JSON.stringify(rows('registrations').filter(x=>x.offering===o.id).map(x=>x.student)),method:o.method||(allocationType(data,o,tenantType)==='academic'?'all':'manual'),allocationScope:o.allocationScope||'section'}:fresh();F(a);T(o?Math.min(3,Math.max(0,Number(o.step)||0)):0);B('Overview');V(o&&o.status!=='Draft'?'manage':'edit');E('')};
 useEffect(()=>{if(!session)return;const id=new URLSearchParams(window.location.search).get('manage');if(!id)return;const o=(data.offerings||[]).find(x=>x.id===id&&active(x));if(o&&view==='list'){window.history.replaceState(null,'',window.location.pathname);open(o);}},[session,data,view]);
 const validate=(n:number,d:Data=data,form:RecordRow|null=f)=>{
  if(!form)return 'Select a course.';
  const c=courseFor(d,form),academic=academicType(c,tenantType),boot=bootType(c,tenantType);
  if(!c)return 'Select a course.';
  if(n===0){
   if(!publishedDigital(c))return 'Select a published digital course.';
   if(form.version&&form.version!==c.version)return 'The selected digital course version changed. Reselect the course.';
   if(c.supersededBy&&(!academic||!readPinnedSyllabus(c)))return 'Select the latest published digital course, or a retained syllabus-linked course for an assigned batch.';
   if(boot&&!form.cohort?.trim())return 'Enter a cohort / batch reference.';
   if(academic){
    const ctx=academicContext(d,c,form.mapping,tenantType);
    if(ctx.problem)return ctx.problem;
    const issue=groupProblem(d,form,c,ctx);
    if(issue)return issue;
   }
  }
  if(n===1){
   if(form.enrolOpen&&form.enrolClose&&form.enrolOpen>form.enrolClose)return 'Invalid enrolment dates.';
   if(form.capacity&&(!Number.isInteger(Number(form.capacity))||Number(form.capacity)<1))return 'Enter a positive capacity.';
   if(!['all','manual','bulk','self','approval'].includes(form.method||''))return 'Select an enrolment type.';
   if(!academic&&!['manual','bulk'].includes(form.method))return 'Select manual or bulk participant enrolment.';
   const eligible=eligibleFor(d,form,tenantType);
   if(['manual','bulk'].includes(form.method)){
    const requested=ids(form.learners);
    if(!requested.length)return 'Select at least one '+(academic?'learner.':'participant.');
    if(requested.some(id=>!eligible.some(u=>u.id===id)))return 'One or more selected learners are no longer eligible. Review learner allocation.';
    if(Number(form.capacity)>0&&new Set(requested).size>Number(form.capacity))return 'Selected learners exceed the offering capacity.';
   }
   const primary=record(d,'users',form.faculty),additional=record(d,'users',form.additional);
   if(!primary)return boot?'Select a Primary Trainer.':'Select a Primary Faculty (Coordinator).';
   if(!active(primary)||!/^coordinator$/i.test(primary.role||'')||!/^active$/i.test(primary.status||''))return 'The selected Primary Faculty must be an active Coordinator.';
   if(form.additional&&(!additional||!active(additional)||!/^faculty$/i.test(additional.role||'')||!/^active$/i.test(additional.status||'')||form.faculty===form.additional))return 'Select a different active Faculty member or leave Additional Faculty empty.';
  }
  if(n===2)return deliveryProblem(form,d);
  return '';
 };
 const persist=(activate=false,next=step)=>{
  if(!f||!session?.institutionId||!isAdmin(session))return false;
  const institutionId=session.institutionId,latest=load(institutionId),existing=record(latest,'offerings',f.id);
  if(existing&&existing.status!=='Draft'){E('The offering is already activated. Manage its current record instead.');return false}
  const action=existing?'edit':'create';
  if(!permitted(institutionId,session.role,session.email,'Course Management',action)){E('Permission denied.');return false}
  const latestTenant=tenantTypeFor(institutionId,session.tenant);
  if(latestTenant!==tenantType){E('Institution configuration changed. Reopen Course Offerings.');return false;}
  const c=courseFor(latest,f),academic=academicType(c,tenantType),boot=bootType(c,tenantType),kind=academic?'academic':boot?'cohort':'direct';
  const ctx=academicContext(latest,c,f.mapping,tenantType);
  const version=versionFields(c,ctx,kind);
  if(f.course&&f.syllabusId&&(f.syllabusId!==version.syllabusId||f.syllabusVersion!==version.syllabusVersion||f.syllabusCurriculumVersion!==version.syllabusCurriculumVersion)){E('The official syllabus or curriculum reference changed. Reselect the course.');T(0);return false;}
  if(activate){
   if(f.version&&f.version!==c?.version){E('The selected course version changed. Reselect the course.');T(0);return false;}
   for(let i=0;i<3;i++){const msg=validate(i,latest,{...f,syllabusEffective:version.syllabusEffective});if(msg){E(msg);T(i);return false}}
   if(!c)return false;
   if((latest.offerings||[]).some(o=>o.id!==f.id&&active(o)&&!['Draft','Completed','Cancelled'].includes(o.status)&&sameCourse(latest,o,c)&&(academic?allocationType(latest,o,tenantType)==='academic'&&o.term===f.term&&o.year===f.year&&overlaps(o,f):!!f.cohort&&o.cohort===f.cohort&&o.start<=f.end&&o.end>=f.start))){E('An overlapping offering already exists for this course or subject and allocation.');return false}
  }else if(f.course&&(!c||f.version&&f.version!==c.version)){E('The selected course version is unavailable. Reselect the course.');return false;}
  const scoped=eligibleFor(latest,f,tenantType);
  const allowed=activate?eligibleWithRules(latest,f,tenantType,institutionId):scoped;
  const manual=['manual','bulk'].includes(f.method);
  if(activate&&manual&&ids(f.learners).some(id=>!allowed.some(u=>u.id===id))){E('One or more selected learners are no longer eligible or have not met compulsory prerequisites.');T(1);return false;}
  const selectedIds=manual?scoped.filter(u=>ids(f.learners).includes(u.id)).map(u=>u.id):f.method==='all'?scoped.map(u=>u.id):[];
  const groups=academic?groupsOf(f):[];
  const offering:RecordRow={...f,...version,...(!academic?{mapping:'',year:'',term:'',groups:'[]',academicAllocationSnapshot:''}:{}),template:c?.template||c?.format||'',
   batch:groups[0]?.batch||'',section:groups[0]?.section||'',groups:JSON.stringify(groups),allocationScope:academic?(groups[0]?.section?'section':'batch'):'direct',
   code:f.code||'OFF-'+f.id.slice(0,8).toUpperCase(),name:(c?.name||'Untitled')+' – '+(academic?groupText(latest,f):f.cohort||'Direct allocation'),
   step:String(next),learners:JSON.stringify(selectedIds),status:activate?(f.start>todayKey()?'Scheduled':'Active'):'Draft',
   academicAllocationSnapshot:academic&&activate?academicSnapshot(latest,f,ctx):'',...(activate?{activatedAt:new Date().toISOString()}: {})};
  const updated:Data={...latest,offerings:[...(latest.offerings||[]).filter(o=>o.id!==f.id),offering]};
  if(activate){
   const existingAlloc=latest.allocations||[];
   updated.allocations=[...existingAlloc,...[...new Set([f.faculty,f.additional].filter(Boolean))].filter(faculty=>!existingAlloc.some(a=>a.offering===f.id&&a.faculty===faculty&&active(a))).map(faculty=>({id:crypto.randomUUID(),offering:f.id,faculty,status:'Saved'}))];
   const limit=Number(f.capacity)>0?Number(f.capacity):Infinity;
   const enrolled=f.method==='all'?allowed.map(u=>u.id).slice(0,limit):manual?selectedIds:[];
   updated.registrations=registerRows(latest,offering,enrolled);
   updated.offeringHistory=[...(latest.offeringHistory||[]),{id:crypto.randomUUID(),offering:f.id,action:'Offering activated',actor:session.email,date:new Date().toISOString(),before:JSON.stringify(existing||{}),after:JSON.stringify(offering),reason:''}];
  }
  try{save(institutionId,updated);D(updated);F(offering);E('');return true}catch(err){E(err instanceof Error?err.message:'Unable to save the offering. Check browser storage.');return false}
 };
 const field=(label:string,key:string,options:RecordRow[],patch?:(v:string)=>Record<string,string>)=><label>{label}<Drop value={f?.[key]||''} options={options.map(r=>({id:r.id,name:r.name||r.email||r.code||r.id}))} onChange={v=>change(patch?patch(v):{[key]:v})}/></label>;
 const input=(label:string,key:string,type='text')=><label>{label}{type==='date'?<DateField value={f?.[key]||''} onChange={v=>change({[key]:v})}/>:<input type={type} value={f?.[key]||''} onChange={e=>change({[key]:e.target.value})}/>}</label>;
 const choices=(label:string,key:string,values:string[])=>values.join(',')==='yes,no'?<div className={s.toggleField}><span>{label}</span><button type="button" className={s.gradientSwitch} role="switch" aria-label={label} aria-checked={f?.[key]==='yes'} onClick={()=>change({[key]:f?.[key]==='yes'?'no':'yes'})}><span className={s.switchText}>{f?.[key]==='yes'?'ON':'OFF'}</span><span className={s.switchKnob} aria-hidden="true"/></button></div>:field(label,key,values.map(v=>({id:v,name:v})));
 const rulesUI=(permissionOnly=false)=>f&&<>{!permissionOnly&&<div className={`${s.tabs} ${s.ruleTabs}`}>{['Delivery Schedule','Learning Sequence','Prerequisites','Release & Deadlines','Access Permissions'].filter(t=>view==='edit'||t!=='Access Permissions').map(t=><button key={t} className={ruleTab===t?s.primary:''} onClick={()=>RT(t)}>{t}</button>)}</div>}<div className={s.sectionHeading}><h2>{permissionOnly?'Access Permissions':ruleTab}</h2><p>{permissionOnly||ruleTab==='Access Permissions'?'Control what learners can do within this offering.':'Configure delivery and learning settings for this offering.'}</p></div><div className={s.fields}>{!permissionOnly&&ruleTab==='Delivery Schedule'?<>{input('Start date *','start','date')}{input('End date *','end','date')}{choices('Delivery mode *','mode',['Online','Offline','Blended','Hybrid'])}{input('Time zone','timezone')}{choices('Learning pace','pace',['Self-paced','Instructor-led','Mixed'])}</>:!permissionOnly&&ruleTab==='Learning Sequence'?<>{field('Learning sequence','sequence',[{id:'free',name:'Free Navigation'},{id:'sequential',name:'Sequential Learning'}])}{choices('Sequence level','sequenceLevel',isBoot?['Topic','Session','Day']:['Topic','Lesson','Unit'])}</>:!permissionOnly&&ruleTab==='Prerequisites'?<>{field('Prerequisites','prerequisiteMode',[{id:'recommended',name:'Recommended'},{id:'mandatory',name:'Compulsory'}])}{choices('Requirement logic','prerequisiteLogic',['all','any'])}<div className={s.courseInfo}>{rows('courses').filter(c=>c.id!==f.course&&(publishedDigital(c)&&!c.supersededBy||ids(f.prerequisiteCourses).includes(c.id))).map(c=><label key={c.id}><input type="checkbox" checked={ids(f.prerequisiteCourses).includes(c.id)} onChange={e=>change({prerequisiteCourses:JSON.stringify(e.target.checked?[...ids(f.prerequisiteCourses),c.id]:ids(f.prerequisiteCourses).filter(id=>id!==c.id))})}/>{c.name}</label>)}</div></>:!permissionOnly&&ruleTab==='Release & Deadlines'?<>{input('Content release date','releaseDate','date')}{input('Completion deadline','deadline','date')}{input('Grace period (days)','grace','number')}{choices('Late completion','lateCompletion',['yes','no'])}{input('Access expiry','accessExpiry','date')}</>:<>{choices('Document download','download',['yes','no'])}{choices('Video download','videoDownload',['yes','no'])}{choices('Personal notes','notesPermission',['yes','no'])}{choices('Bookmarks','bookmarkPermission',['yes','no'])}</>}</div></>;
 const manageSave=(patch:Record<string,string>,kind:string)=>{
  if(!f||!session?.institutionId||!isAdmin(session)||!permitted(session.institutionId,session.role,session.email,'Course Management','edit')){E('Permission denied.');return;}
  const d=load(session.institutionId),old=record(d,'offerings',f.id);
  if(!old||old.status==='Draft'){E('Offering unavailable. Reopen it.');return;}
  // Never merge the full stale offering form back into an active record.
  // Academic/digital references, allocation groups, learner registrations,
  // original offering ID and version are immutable here.
  let changes:Record<string,string>={};
  if(kind==='Faculty reassignment'){
   const u=record(d,'users',patch.faculty);
   if(!reason.trim()||!u||!/^active$/i.test(u.status)||!/^coordinator$/i.test(u.role)||u.id===old.faculty){E('Select a different active Coordinator and enter a reason.');return;}
   changes={faculty:u.id};
  }else{
   for(const key of ruleKeys)if(key in patch)changes[key]=patch[key];
   const problem=deliveryProblem({...old,...changes},d);
   if(problem){E(problem);return;}
  }
  const next={...old,...changes};
  let updated:Data={...d,offerings:(d.offerings||[]).map(o=>o.id===old.id?next:o),offeringHistory:[...(d.offeringHistory||[]),{id:crypto.randomUUID(),offering:old.id,action:kind,actor:session.email,date:new Date().toISOString(),before:JSON.stringify(old),after:JSON.stringify(next),reason}]};
  if(kind==='Faculty reassignment')updated.allocations=[...(d.allocations||[]).map(a=>a.offering===old.id&&a.faculty===old.faculty&&active(a)?{...a,status:'Inactive',endedAt:new Date().toISOString()}:a),{id:crypto.randomUUID(),offering:old.id,faculty:next.faculty,status:'Saved',effectiveFrom:new Date().toISOString()}];
  try{save(session.institutionId,updated);D(updated);F(next);E('');RR('');RF('')}catch{E('Unable to save offering changes.');}
 };
 const approveEnrolment=(registrationId:string)=>{
  if(!f||!session?.institutionId||!isAdmin(session)||!permitted(session.institutionId,session.role,session.email,'Course Management','edit')){E('Permission denied.');return;}
  const d=load(session.institutionId),o=record(d,'offerings',f.id),registration=record(d,'registrations',registrationId);
  if(!o||!['Active','Scheduled'].includes(o.status)||o.method!=='approval'||!registration||registration.offering!==o.id||registration.status!=='Pending'){E('This enrolment request is no longer pending for an open offering.');return;}
  if(!pinMatches(d,o)){E('The assigned course version is unavailable. Do not migrate the learner to another version.');return;}
  const actualTenant=tenantTypeFor(session.institutionId,session.tenant);
  if(allocationType(d,o,actualTenant)==='academic'&&o.academicAllocationSnapshot){
   const c=courseFor(d,o)!;const ctx=academicContext(d,c,o.mapping,actualTenant);const issue=ctx.problem||groupProblem(d,o,c,ctx);
   if(issue){E(issue);return;}
  }
  if(!eligibleFor(d,o,actualTenant).some(u=>u.id===registration.student)){E('Learner is no longer eligible for the assigned offering.');return;}
  if(!prerequisiteOK(d,o,registration.student,session.institutionId)){E('Compulsory prerequisite not satisfied.');return;}
  const registered=(d.registrations||[]).filter(r=>r.offering===o.id&&r.id!==registration.id&&liveRegistration(r));
  if(registered.some(r=>r.student===registration.student)){E('Learner already has an active registration.');return;}
  if(Number(o.capacity)>0&&registered.length>=Number(o.capacity)){E('Offering capacity reached.');return;}
  const next:Data={...d,registrations:(d.registrations||[]).map(r=>r.id===registration.id?{...r,...registrationFields(o),status:'Saved',approvedAt:new Date().toISOString(),approvedBy:session.email}:r)};
  try{save(session.institutionId,next);D(next);E('')}catch{E('Unable to approve enrolment.');}
 };
 const filtered=offerings.filter(o=>(!status||o.status===status)&&(!year||o.year===year)&&(!programme||prog(o)===programme)&&(!term||o.term===term)&&[o.code,o.name,name('courses',courseId(o)),name('users',o.faculty)].join(' ').toLowerCase().includes(query.toLowerCase()));
 const logout=()=>{sessionStorage.removeItem('neurolxp-course-session');router.replace('/')};const navigate=(key:string)=>router.push(key==='offerings'?'/course-management/offerings':key==='catalogue'?'/course-management/catalogue':`/course-management?tab=${encodeURIComponent(key)}`);
 if(!session)return <main className={shell.loading}>Opening course offerings…</main>;
 return <div className={shell.shell}><Sidebar collapsed={collapsed} moduleView courseView active="offerings" onToggle={()=>C(!collapsed)} onNavigate={navigate} onLogout={logout}/><div className={shell.workspace}><Header institution={session.institution||''} onToggle={()=>C(!collapsed)} onLogout={logout}/><main className={s.main}><small>Dashboard » Courses » Course Offerings</small>{!isAdmin(session)||!permitted(session.institutionId||'',session.role,session.email,'Course Management','view')?<p>Access denied.</p>:<>{view==='list'?<><div className={s.heading}><div><h1>Course Offerings</h1><p>Manage course allocation and delivery.</p></div><button className={s.primary} onClick={()=>open()}>+ Create Offering</button></div><div className={s.stats}>{['Total Offerings','Active','Scheduled','Draft','Completed'].map(t=><div className={s.panel} key={t}>{t}<strong>{t==='Total Offerings'?offerings.length:offerings.filter(o=>o.status===t).length}</strong></div>)}</div><section className={s.panel}><div className={s.filters}><input placeholder="Search offerings" value={query} onChange={e=>Q(e.target.value)}/>{offerings.some(o=>allocationType(data,o,tenantType)==='academic')&&[['Academic year','years',year,Y],['Programme','programmes',programme,P],['Semester / term','terms',term,H]].map(([label,key,value,set])=><select key={String(key)} aria-label={String(label)} value={String(value)} onChange={e=>(set as (v:string)=>void)(e.target.value)}><option value="">{String(label)}: All</option>{rows(String(key)).filter(active).map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select>)}<select value={status} onChange={e=>U(e.target.value)}><option value="">All statuses</option>{['Active','Scheduled','Draft','Completed'].map(t=><option key={t}>{t}</option>)}</select></div><div className={s.table}><table><thead><tr>{['Offering ID','Course','Allocation','Staff','Learners','Status','Action'].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{filtered.map(o=><tr key={o.id}><td>{o.code||o.id}</td><td><strong>{name('courses',courseId(o))}</strong><small className={s.courseCode}>{get('courses',courseId(o))?.code}{o.version?' · v'+o.version:''}{allocationType(data,o,tenantType)==='academic'&&o.syllabusVersion?' · Syllabus v'+o.syllabusVersion:''}</small></td><td>{groupLabel(o)}</td><td>{name('users',o.faculty||rows('allocations').find(a=>a.offering===o.id)?.faculty)}</td><td>{o.status==='Draft'?ids(o.learners).length:rows('registrations').filter(r=>r.offering===o.id&&active(r)).length}</td><td><span className={s.status} data-status={o.status}>{o.status}</span></td><td><button onClick={()=>open(o)}>{o.status==='Draft'?'Edit':'Manage'}</button></td></tr>)}</tbody></table>{!filtered.length&&<p>No offerings found.</p>}</div></section></>:f&&<><div className={s.heading}><h1>{view==='edit'?'Create Course Offering':f.name}</h1><button onClick={()=>{V('list');E('')}}>Back to Offerings</button></div>{view==='edit'?<><div className={s.stepper}>{steps.map((t,i)=><div key={t} className={i===step?s.current:i<step?s.done:''}><b>{i<step?'✓':i+1}</b>{t}</div>)}</div><section className={s.panel}><h2>{steps[step]}</h2>{step===0?<div className={s.fields}>{field('Course *','course',courses.map(c=>({...c,name:c.name+' · v'+c.version+(academic(c)&&c.syllabusVersion?' · Syllabus v'+c.syllabusVersion:'')+(c.supersededBy?' (retained)':'')})),v=>{
 const c=get('courses',v),m=mappingOptions(data,c,tenantType),mapping=academic(c)&&m.length===1?m[0].id:'';
 const nextContext=academicContext(data,c,mapping,tenantType),kind=academic(c)?'academic':boot(c)?'cohort':'direct';
 return {course:v,mapping,...versionFields(c,nextContext,kind),academicAllocationSnapshot:'',cohort:boot(c)?c?.bootCohort||'':'',method:academic(c)?'all':'manual',allocationScope:academic(c)?'section':'direct',year:'',term:'',batch:'',section:'',groups:'[]',learners:'[]',faculty:coordinators.some(u=>u.id===c?.owner)?c?.owner||'':'',additional:'',mode:c?.deliveryMode||c?.mode||''};
 })}{isAcademic&&mappings.length>1&&field('Curriculum mapping *','mapping',mappings.map(m=>({...m,name:`${name('curricula',m.curriculum)} / ${m.semester||''}`})),v=>({mapping:v,...versionFields(course,academicContext(data,course,v,tenantType),'academic'),batch:'',section:'',groups:'[]',learners:'[]'}))}{course&&<div className={s.courseInfo}><strong>{course.name}</strong><p>{course.code} · Version {course.version||'—'} · {course.template||course.format}{isAcademic&&course.credits?` · ${course.credits} credits`:''}</p>{isAcademic&&f&&<><VersionDetails data={data} offering={f} course={course} context={context}/>{context.problem&&<p role="alert" className={s.versionWarning}>{context.problem}</p>}</>}</div>}{course&&!isAcademic&&isBoot&&<>{input('Cohort / batch reference *','cohort')}<div className={s.courseInfo}><p>{course.bootTimetable}</p><p>{course.bootTrainer}</p></div></>}{course&&isAcademic&&<>{field('Academic year *','year',rows('years').filter(active),v=>({year:v,term:'',batch:'',section:'',groups:'[]',learners:'[]'}))}{field('Semester / term *','term',terms)}<div className={s.courseInfo}><h2>Batch & Section Allocation *</h2>{!batches.length&&<p>No batches are linked to this programme.</p>}{batches.map(b=><div key={b.id} className={s.subpanel}><label><input type="checkbox" disabled={!!batchProblem(data,b,context,!!course?.supersededBy)&&!groupsOf(f).some(g=>g.batch===b.id&&!g.section)} checked={groupsOf(f).some(g=>g.batch===b.id&&!g.section)} onChange={e=>change({groups:JSON.stringify([...groupsOf(f).filter(g=>g.batch!==b.id),...(e.target.checked?[{batch:b.id,section:''}]:[])]),learners:'[]'})}/>{b.name} — Entire batch</label>{batchProblem(data,b,context,!!course?.supersededBy)&&<p className={s.versionWarning}>{batchProblem(data,b,context,!!course?.supersededBy)}</p>}{rows('sections').filter(sec=>active(sec)&&matchesRef(sec.batch,b)).map(sec=><label key={sec.id}><input type="checkbox" disabled={groupsOf(f).some(g=>g.batch===b.id&&!g.section)||!!batchProblem(data,b,context,!!course?.supersededBy)&&!groupsOf(f).some(g=>g.batch===b.id&&g.section===sec.id)} checked={groupsOf(f).some(g=>g.batch===b.id&&(!g.section||g.section===sec.id))} onChange={e=>change({groups:JSON.stringify(e.target.checked?[...groupsOf(f),{batch:b.id,section:sec.id}]:groupsOf(f).filter(g=>g.batch!==b.id||g.section!==sec.id)),learners:'[]'})}/>{sec.name}</label>)}</div>)}</div></>}</div>:step===1?<><div className={s.subpanel}><h2>{isBoot?'Trainer Allocation':'Faculty Allocation'}</h2><div className={s.fields}>{field(isBoot?'Primary Trainer *':'Primary Faculty *','faculty',coordinators)}{field(isBoot?'Additional Trainer / Mentor (Optional)':'Additional Faculty (Optional)','additional',faculty.filter(u=>u.id!==f.faculty))}</div><p className={s.helper}>{isBoot?'Primary trainer is selected from active coordinators; additional trainer is optional.':'Primary faculty is selected from active coordinators; additional faculty is optional.'}</p></div><div className={s.subpanel}><h2>{isBoot?'Participant Allocation':'Learner Allocation'}</h2><div className={s.pairs}>{(isAcademic?[['Academic Year',name('years',f.year)],['Batch',name('batches',f.batch)],['Allocation',groupLabel(f)]]:isBoot?[['Cohort',groupLabel(f)]]:[]).map(([k,v])=><div key={k}><small>{k}</small><b>{v}</b></div>)}</div>{field('Enrolment Type','method',[...(isAcademic?[{id:'all',name:'Automatic Batch Enrolment'}]:[]),{id:'manual',name:'Manual Enrolment'},...(isAcademic?[{id:'self',name:'Self-Enrolment'},{id:'approval',name:'Approval-Based Enrolment'}]:[])])}{['manual','bulk'].includes(f.method)&&<div><div className={s.subpanel}><h2>Bulk learner upload (CSV)</h2><a download="learner-template.csv" href="data:text/csv;charset=utf-8,Learner%20ID%0A">Download template</a><input type="file" accept=".csv,.txt" onChange={async e=>{const file=e.target.files?.[0];if(file)Bulk(await file.text())}}/><textarea value={bulk} onChange={e=>Bulk(e.target.value)} placeholder="One learner ID or email per line"/><p>{bulk.split(/[,\r\n]+/).map(v=>v.trim()).filter(v=>v&&!/^learner id$/i.test(v)).map(v=>v+': '+(learners.some(u=>u.id===v||u.email===v)?'Valid':'Invalid')).join(' · ')}</p><button onClick={()=>{const values=bulk.split(/[,\r\n]+/).map(v=>v.trim());change({learners:JSON.stringify([...new Set([...ids(f.learners),...learners.filter(u=>values.includes(u.id)||values.includes(u.email)).map(u=>u.id)])])})}}>Import valid learners</button></div>{learners.map(u=><label key={u.id}><input type="checkbox" checked={ids(f.learners).includes(u.id)} onChange={e=>change({learners:JSON.stringify(e.target.checked?[...ids(f.learners),u.id]:ids(f.learners).filter(x=>x!==u.id))})}/>{u.name||u.email}</label>)}</div>}{["self","approval"].includes(f.method)&&<div className={s.fields}>{input("Enrolment opens","enrolOpen","date")}{input("Enrolment closes","enrolClose","date")}{input("Capacity","capacity","number")}</div>}<div className={s.counts}><div><small>Currently matched learners</small><strong>{learners.length}</strong></div>{f.prerequisiteMode==='mandatory'&&session.institutionId&&<div><small>Prerequisites satisfied</small><strong>{eligibleWithRules(data,f,tenantType,session.institutionId).length}</strong></div>}</div>{!learners.length&&<p>No linked learner records currently found. Automatic batch offerings can be activated and matched when eligible learners are added.</p>}</div></>:step===2?<>{rulesUI()}</>:<>{isAcademic&&<VersionDetails data={data} offering={f} course={course} context={context}/>} {[[steps[0],`${course?.name||'—'} · ${isAcademic?`${name('years',f.year)} · ${name('terms',f.term)} · `:''}${groupLabel(f)}`],['Staff & Learner Allocation',`Primary: ${name('users',f.faculty)} · Additional: ${name('users',f.additional)} · ${groupLabel(f)} · ${['self','approval'].includes(f.method)?learners.length+' currently eligible to enrol (no automatic registration)':selected.length+' currently matched learners'}`],['Delivery Schedule',`${f.start} – ${f.end} · ${f.mode} · ${f.sequence||'Free navigation'} · ${f.deadline||'No deadline'}`]].map(([t,v],i)=><div className={s.review} key={t}><div><b>{t}</b><p>{v}</p></div><button onClick={()=>T(i)}>Edit</button></div>)}</>}</section>{error&&<p role="alert" className={s.error}>{error}</p>}<div className={s.footer}><button disabled={!step} onClick={()=>T(step-1)}>Back</button><button onClick={()=>{if(persist())V('list')}}>Save as Draft</button><button className={s.primary} onClick={()=>{if(step===3){if(persist(true))V('list')}else{const msg=validate(step);if(msg)E(msg);else if(persist(false,step+1))T(step+1)}}}>{step===3?'Activate Offering':'Next'}</button></div></>:<section className={`${s.panel} ${s.manageLayout}`}><nav className={s.manageNav} aria-label="Manage offering sections">{['Overview',isAcademic?'Academic Allocation':isBoot?'Cohort Allocation':'Participant Allocation','Staff','Learners','Schedule','Learning Rules','Access Permissions','Progress & Results','History'].map((t,i)=><button type="button" className={tab===t?s.navSelected:''} aria-current={tab===t?'page':undefined} key={t} onClick={()=>{B(t);if(t==='Learning Rules')RT('Delivery Schedule')}}><span className={s.navNumber}>{String(i+1).padStart(2,'0')}</span><span>{({'Staff':'Staff & Ownership','Learners':'Learners & Enrolment','Schedule':'Delivery Schedule','History':'History & Audit'} as Record<string,string>)[t]||t}</span></button>)}</nav><div className={s.manageContent}>{tab==='Overview'?<><div className={s.hero}><small>{f.code} · {get('courses',f.course)?.code}</small><h2>{f.name}</h2><span>{f.status}</span></div><div className={s.pairs}>{[...(isAcademic?[['Academic Year',name('years',f.year)],['Programme',name('programmes',prog(f))],['Semester / Term',name('terms',f.term)],['Batch',name('batches',f.batch)]]:[]),[isBoot?'Cohort':'Allocation',groupLabel(f)],['Template',course?.template||course?.format],['Course Version',f.version],['Start Date',f.start],['End Date',f.end],['Delivery Mode',f.mode]].map(([k,v])=><div key={k}><small>{k}</small><b>{v||'—'}</b></div>)}</div>{isAcademic&&<VersionDetails data={data} offering={f} course={course}/>} {!pinMatches(data,f)&&<p className={s.versionWarning}>Assigned digital course version is unavailable or inconsistent. Existing learner records are retained.</p>}</>:tab==='Staff'?<><h2>{isBoot?'Assigned Trainers':'Assigned Faculty'}</h2><div className={s.table}><table><thead><tr><th>Faculty</th><th>Role</th><th>Status</th></tr></thead><tbody>{rows('allocations').filter(a=>a.offering===f.id&&active(a)).map(a=><tr key={a.id}><td>{name('users',a.faculty)}</td><td>{a.faculty===f.faculty?(isBoot?'Primary Trainer':'Primary Faculty'):(isBoot?'Additional Trainer':'Additional Faculty')}</td><td>Assigned</td></tr>)}</tbody></table></div><div className={s.detailCard}><h2>{isBoot?'Reassign Primary Trainer':'Reassign Primary Faculty'}</h2><div className={s.fields}><label>{isBoot?'New Primary Trainer':'New Primary Faculty'}<Drop value={replacement} onChange={RF} options={coordinators.filter(u=>u.id!==f.faculty).map(u=>({id:u.id,name:u.name||u.email}))}/></label><label>Reason<input value={reason} onChange={e=>RR(e.target.value)}/></label></div><div className={s.saveBar}><button className={s.primary} disabled={!replacement||!reason.trim()} onClick={()=>manageSave({faculty:replacement},'Faculty reassignment')}>Confirm Reassignment</button></div></div></>:tab==='Learners'?<><h2>Learners & Enrolment</h2><p>Assigned groups: {groupLabel(f)}</p><div className={s.table}><table><thead><tr><th>Learner</th><th>Email</th><th>Status</th><th>Action</th></tr></thead><tbody>{rows('registrations').filter(a=>a.offering===f.id).map(a=><tr key={a.id}><td>{name('users',a.student)}</td><td>{get('users',a.student)?.email||'—'}</td><td><span className={s.status} data-status={a.status==='Saved'?'Active':a.status}>{a.status==='Saved'?'Enrolled':a.status}</span></td><td>{a.status==='Pending'&&<button onClick={()=>approveEnrolment(a.id)}>Approve</button>}</td></tr>)}</tbody></table></div>{!rows('registrations').some(a=>a.offering===f.id)&&<p>No individual registrations recorded yet.</p>}</>:tab==='Schedule'?<div className={s.pairs}>{[['Start Date',f.start],['End Date',f.end],['Delivery Mode',f.mode],['Time Zone',f.timezone]].map(([k,v])=><div key={k}><small>{k}</small><b>{v||'—'}</b></div>)}</div>:['Academic Allocation','Cohort Allocation','Participant Allocation'].includes(tab)?<><p>{groupLabel(f)}</p>{isAcademic&&<VersionDetails data={data} offering={f} course={course}/>}</>:tab==='Learning Rules'||tab==='Access Permissions'?<>{rulesUI(tab==='Access Permissions')}<div className={s.saveBar}><button className={s.primary} onClick={()=>{manageSave(f,'Learning rules updated')}}>Save changes</button></div></>:tab==='Progress & Results'?<OfferingProgress data={data} offering={f} institution={session.institutionId||''} course={get('courses',f.course)}/>:<><h2>History & Audit</h2><div className={s.table}><table><thead><tr><th>Date & time</th><th>Action</th><th>Performed by</th><th>Reason</th><th>Changes</th></tr></thead><tbody>{rows('offeringHistory').filter(r=>r.offering===f.id).slice().sort((a,b)=>b.date.localeCompare(a.date)).map(r=><tr key={r.id}><td>{new Date(r.date).toLocaleString('en-IN')}</td><td>{r.action}</td><td>{r.actor}</td><td>{r.reason||'—'}</td><td><details><summary>View changes</summary>{auditChanges(r)}</details></td></tr>)}</tbody></table></div>{!rows('offeringHistory').some(r=>r.offering===f.id)&&<p>No audit events recorded for this offering.</p>}</>}</div></section>}{view!=='edit'&&error&&<p role="alert" className={s.error}>{error}</p>}</>}</>}</main></div></div>;
}

function auditChanges(r:RecordRow){try{const a=JSON.parse(r.before||'{}'),b=JSON.parse(r.after||'{}');return Object.keys(b).filter(k=>a[k]!==b[k]).map(k=><p key={k}><b>{k}</b>: {String(a[k]??'—')} → {String(b[k]??'—')}</p>)}catch{return <p>Change details unavailable.</p>}}
function OfferingProgress({data,offering,institution,course}:{data:Data;offering:RecordRow;institution:string;course?:RecordRow}){const [tick,T]=useState(0);useEffect(()=>{const refresh=()=>T(v=>v+1);window.addEventListener('focus',refresh);window.addEventListener('storage',refresh);return()=>{window.removeEventListener('focus',refresh);window.removeEventListener('storage',refresh)}},[]);void tick;let required:string[]=[];try{if(course&&offering.version&&course.version===offering.version){const groups=JSON.parse(course.structure||'[]');required=[...new Set<string>(groups.flatMap((g:any)=>(g.lessons||[]).flatMap((l:any)=>(l.topics||[]).filter((t:any)=>!['no','false','optional','0'].includes(String(t.required??'').toLowerCase())).map((t:any)=>String(t.id)))))]}}catch{}const regs=(data.registrations||[]).filter(r=>r.offering===offering.id&&liveRegistration(r));const learners=[...new Set(regs.map(r=>r.student))].map(id=>{let percent:number|null=null,seconds=0;try{const saved=JSON.parse(localStorage.getItem(`neurolxp-learner-progress:${institution}:${id}`)||'{}')[offering.id+':'+(offering.version||'')];if(required.length&&Array.isArray(saved?.done)){const count=required.filter(t=>saved.done.includes(t)).length;percent=count===required.length?100:Math.min(99,Math.round(count/required.length*100));seconds=Math.max(0,Number(saved.seconds)||0)}}catch{}return {id,percent,seconds}});const counts=[learners.filter(l=>l.percent===100).length,learners.filter(l=>l.percent!==null&&l.percent>0&&l.percent<100).length,learners.filter(l=>l.percent===0).length,learners.filter(l=>l.percent===null).length];return <><h2>Progress & Results</h2><div className={s.progressStats}>{[['Enrolled',learners.length],['Completed',counts[0]],['In progress',counts[1]],['Not tracked',counts[3]]].map(([k,v])=><div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div><div className={s.detailCard}><h2>Learning completion distribution</h2>{['Completed','In progress','Not started','Not tracked'].map((k,i)=><div className={s.graphRow} key={k}><span>{k}</span><div className={s.graphTrack}><div style={{width:`${learners.length?counts[i]/learners.length*100:0}%`,background:['#287D36','#2D4CC8','#A65318','#87939F'][i]}}/></div><b>{counts[i]}</b></div>)}</div><div className={s.table}><table><thead><tr><th>Learner</th><th>Completion</th><th>Learning time</th></tr></thead><tbody>{learners.map(l=><tr key={l.id}><td>{(data.users||[]).find(u=>u.id===l.id)?.name||l.id}</td><td>{l.percent===null?'Not tracked':l.percent+'%'}</td><td>{l.percent===null?'—':Math.floor(l.seconds/60)+' min'}</td></tr>)}</tbody></table></div><p className={s.helper}>Based on locally recorded required-topic progress for this offering version. Assessment scores are not integrated.</p></>}
