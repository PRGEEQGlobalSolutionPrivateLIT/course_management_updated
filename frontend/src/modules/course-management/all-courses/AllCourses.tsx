'use client';
import {useEffect,useState,useRef,useId} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import Header from '../components/Header';
import Sidebar,{Asset} from '../components/Sidebar';
import {readSession,isAdmin} from '../config/access';
import {load,save,permitted,type Data,type RecordRow} from '../../foundation/store';
import {registry,setupKey} from '../../administration/registry';
import {liveRegistration} from '../offerings/learnerAllocation';
import s from './AllCourses.module.css';
import {readCourseDraft,storeCourseDraft,compactCourseDocuments} from '../create-course/learningDocument';
const base='/course-management/all-courses';
const states=['All Courses','Published','Visible','Scheduled','Draft','Pending Review','Under Review','Awaiting Approval','Revision Required','Rejected','Archived','Hidden','Retained'];
const empty={name:'',code:'',version:'',credits:''};

const parse=<T,>(v:string|undefined,fallback:T):T=>{try{return JSON.parse(v||'') as T}catch{return fallback}};
type PinnedUnit={id:string;name:string;topics:{id:string;name:string}[]};
type PinnedSyllabus={
 syllabus:RecordRow;mapping:RecordRow;programme:RecordRow;
 curriculum:RecordRow;course:RecordRow;units:PinnedUnit[];
};
function readPinnedSyllabus(fields?:Record<string,string>):PinnedSyllabus|undefined{
 if(!fields?.syllabusId||!fields.syllabusSnapshot)return;
 const p=parse<PinnedSyllabus|null>(fields.syllabusSnapshot,null);
 if(
  p?.syllabus&&p.programme&&p.curriculum&&p.course&&p.mapping&&
  p.syllabus.id===fields.syllabusId&&p.syllabus.version===fields.syllabusVersion&&
  p.programme?.id===fields.syllabusProgrammeId&&p.curriculum?.id===fields.syllabusCurriculumId&&
  p.course?.id===fields.syllabusCourseId&&p.mapping?.id===fields.syllabusMappingId&&
  p.mapping.curriculum===p.curriculum.id&&p.mapping.course===p.course.id&&
  p.curriculum.programme===p.programme.id&&(!fields.syllabusCurriculumVersion||fields.syllabusCurriculumVersion===p.curriculum.version)&&Array.isArray(p.units)&&p.units.length>0&&
  p.units.every(u=>!!u&&typeof u.id==='string'&&typeof u.name==='string'&&
   Array.isArray(u.topics)&&u.topics.length>0&&
   u.topics.every(t=>!!t&&typeof t.id==='string'&&typeof t.name==='string'))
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

const norm=(v?:string)=>(v||'').trim().toLowerCase();
const codeKey=(v?:string)=>norm(v).replace(/\s+/g,' ');
const lookup=(d:Data,k:string,id?:string)=>(d[k]||[]).find(r=>r.id===id);
const isDigitalCourse=(c:RecordRow)=>!!(c.draftPayload||c.structure||c.courseFamily||c.template||c.format||c.draftStep||c.deletedFromStatus==='Draft');
const templateOf=(c:RecordRow)=>c.template||c.format||'';
const usableMapping=(r:RecordRow)=>!/^(deleted|archived|inactive|rejected|revoked|withdrawn)$/i.test(r.status||'');
function academicCourse(d:Data,c:RecordRow,tenantType:string){
 if(nonAcademicTenant(tenantType))return false;
 const template=templateOf(c).trim();
 const linked=!!(c.syllabusId||c.assessmentProgramme||c.assessmentCurriculum||(d.curriculumCourses||[]).some(m=>m.course===c.id&&usableMapping(m)));
 return ['Academic & Curriculum','Academic Course'].includes(template)||
  ((!template||['Blank Course','Blank Template','Custom Template'].includes(template))&&(c.nature==='Credit Bearing'||linked));
}
type AcademicLink={programme:string;programmeName:string;curriculum:string;curriculumName:string;curriculumVersion:string;semester:string;mapping:string};
type CourseAcademicDetails={academic:boolean;linked:boolean;problem:boolean;pin?:PinnedSyllabus;links:AcademicLink[]};
function academicDetails(d:Data,c:RecordRow,tenantType:string):CourseAcademicDetails{
 if(!academicCourse(d,c,tenantType))return {academic:false,linked:false,problem:false,links:[]};
 const linked=!!(c.syllabusId||c.syllabusVersion||c.syllabusSnapshot);
 const pin=readPinnedSyllabus(c);
 if(linked){
  // No fallback to the latest live curriculum/syllabus if the old snapshot
  // is missing or inconsistent. The course must be reconciled in its draft.
  if(!pin)return {academic:true,linked:true,problem:true,links:[]};
  return {academic:true,linked:true,problem:false,pin,links:[{
   programme:pin.programme.id,programmeName:pin.programme.name||pin.programme.code||pin.programme.id,
   curriculum:pin.curriculum.id,curriculumName:pin.curriculum.name||pin.curriculum.id,
   curriculumVersion:pin.curriculum.version||'',semester:pin.mapping.semester||'',mapping:pin.mapping.id
  }]};
 }
 const links=(d.curriculumCourses||[]).filter(m=>m.course===c.id&&usableMapping(m)&&(!c.assessmentCurriculum||m.curriculum===c.assessmentCurriculum)).map(m=>{
  const curriculum=lookup(d,'curricula',m.curriculum),programme=lookup(d,'programmes',curriculum?.programme);
  return {programme:curriculum?.programme||'',programmeName:programme?.name||'',curriculum:m.curriculum||'',curriculumName:curriculum?.name||'',curriculumVersion:curriculum?.version||'',semester:m.semester||'',mapping:m.id};
 });
 if(!links.length&&(c.assessmentCurriculum||c.assessmentProgramme)){
  const curriculum=lookup(d,'curricula',c.assessmentCurriculum),programme=lookup(d,'programmes',curriculum?.programme||c.assessmentProgramme);
  links.push({programme:programme?.id||'',programmeName:programme?.name||'',curriculum:curriculum?.id||'',curriculumName:curriculum?.name||'',curriculumVersion:curriculum?.version||'',semester:'',mapping:''});
 }
 return {academic:true,linked:false,problem:false,links};
}
const unique=(values:string[])=>[...new Set(values.filter(Boolean))];
const offeringCourseId=(d:Data,o:RecordRow)=>o.course||lookup(d,'curriculumCourses',o.mapping)?.course||'';
function versionsMatch(c:RecordRow,r:RecordRow){
 // Legacy records without version fields are read by exact course ID only.
 // Explicit mismatches are not silently reassigned to another version.
 return (!r.version||!c.version||r.version===c.version)&&(!r.courseVersion||!c.version||r.courseVersion===c.version)&&(!r.version||!r.courseVersion||r.version===r.courseVersion);
}
function offeringMatches(d:Data,c:RecordRow,o:RecordRow){
 if(offeringCourseId(d,o)!==c.id||!versionsMatch(c,o))return false;
 if(o.syllabusId&&o.syllabusId!==c.syllabusId||o.syllabusVersion&&o.syllabusVersion!==c.syllabusVersion)return false;
 const pin=readPinnedSyllabus(c);
 if(o.syllabusCurriculumId&&o.syllabusCurriculumId!==c.syllabusCurriculumId||o.syllabusCurriculumVersion&&o.syllabusCurriculumVersion!==(c.syllabusCurriculumVersion||pin?.curriculum.version))return false;
 if(pin&&((o.programme&&o.programme!==pin.programme.id)||(o.curriculum&&o.curriculum!==pin.curriculum.id)||(o.curriculumVersion&&o.curriculumVersion!==pin.curriculum.version)||(o.syllabusMappingId&&o.syllabusMappingId!==pin.mapping.id)))return false;
 return true;
}
function courseEnrolments(d:Data,c:RecordRow){
 const registrations=new Set<string>();
 for(const r of d.registrations||[]){
  if(!liveRegistration(r)||!versionsMatch(c,r))continue;
  // An offering-backed registration is attributed only through its actual
  // offering, never by matching a subject code or a later course family.
  if(r.offering){
   const o=lookup(d,'offerings',r.offering);
   if(!o||!offeringMatches(d,c,o)||/^(draft|deleted|cancelled|withdrawn|rejected)$/i.test(o.status||''))continue;
   if(r.course&&r.course!==c.id)continue;
  }else if(r.course!==c.id)continue;
  if(r.syllabusId&&r.syllabusId!==c.syllabusId||r.syllabusVersion&&r.syllabusVersion!==c.syllabusVersion)continue;
  const pin=readPinnedSyllabus(c);
  if(pin&&((r.programme&&r.programme!==pin.programme.id)||(r.curriculum&&r.curriculum!==pin.curriculum.id)||(r.curriculumVersion&&r.curriculumVersion!==pin.curriculum.version)))continue;
  registrations.add(JSON.stringify([r.offering||'',r.student||r.learner||r.id]));
 }
 return registrations.size;
}
const retainedVersion=(c:RecordRow)=>!!c.supersededBy;
function displayStatus(c:RecordRow){
 if(['Draft','Revision Required','Pending Review','Under Review','Awaiting Approval','Rejected','Archived','Deleted'].includes(c.status))return c.status;
 if(retainedVersion(c))return 'Retained';
 return c.visibility==='Hidden'?'Hidden':c.status||'—';
}
const catalogueAvailable=(c:RecordRow)=>['Published','Visible'].includes(c.status)&&c.visibility!=='Hidden'&&!retainedVersion(c);
function courseCodeConflict(records:RecordRow[],candidate:RecordRow,ignoreDeleted=false){
 const code=codeKey(candidate.code);
 if(!code)return false;
 const pin=readPinnedSyllabus(candidate);
 const family=candidate.courseFamily||candidate.id;
 return records.some(r=>{
  if(r.id===candidate.id||ignoreDeleted&&norm(r.status)==='deleted'||codeKey(r.code)!==code)return false;
  if(pin&&r.id===pin.course.id&&!isDigitalCourse(r))return false;
  if(isDigitalCourse(r)&&(r.courseFamily||r.id)===family&&r.version&&candidate.version&&r.version!==candidate.version)return false;
  return true;
 });
}
// Protect incoming references as well as explicit course IDs. Learning-path
// and prerequisite lists can contain nested saved records or arrays of IDs.
const directCourseKeys=new Set(['course','courseId','digitalCourse','digitalCourseId','courseVersionId','prerequisiteCourse','prerequisiteCourseId']);
const courseArrayKeys=new Set(['courses','courseIds','digitalCourseIds','courseVersions','prerequisiteCourses','prerequisites','items','steps','nodes','path']);
function nestedCourseReference(value:unknown,id:string,acceptString=false):boolean{
 if(typeof value==='string'){
  if(acceptString&&value===id)return true;
  if(/^\s*[\[{]/.test(value)){try{return nestedCourseReference(JSON.parse(value),id,acceptString)}catch{return false}}
  return false;
 }
 if(Array.isArray(value))return value.some(v=>nestedCourseReference(v,id,acceptString));
 if(value&&typeof value==='object')return Object.entries(value).some(([key,v])=>
  directCourseKeys.has(key)?v===id:courseArrayKeys.has(key)?nestedCourseReference(v,id,true):typeof v==='object'&&v!==null?nestedCourseReference(v,id,false):false);
 return false;
}
function protectedReason(d:Data,c:RecordRow,permanent=false){
 if(!isDigitalCourse(c))return 'Official academic subject records are managed only in Academic Management.';
 if(c.publishedAt||c.supersededBy||c.submittedAt||(d.courses||[]).some(r=>r.id!==c.id&&(r.supersededBy===c.id||r.previousVersion===c.id||r.previousVersionId===c.id||r.courseFamily===c.id)))return 'This course has publication or revision history.';
 if((d.offerings||[]).some(o=>offeringCourseId(d,o)===c.id))return 'This course has offering records.';
 if((d.curriculumCourses||[]).some(m=>m.course===c.id))return 'This course is assigned to a curriculum mapping.';
 if((d.registrations||[]).some(r=>r.course===c.id||r.digitalCourseId===c.id))return 'This course has learner registrations.';
 if((d.courseReviewHistory||[]).some(r=>r.course===c.id))return 'This course has review history.';
 if((d.offerings||[]).some(o=>idsFrom(o.prerequisiteCourses).includes(c.id)))return 'This course is a prerequisite for another offering.';
 const collections=['learningPaths','learningPathCourses','learningPathItems','learningPathSteps','learningPathNodes','coursePrerequisites','assessments','assessmentLinks','evidence','courseFiles','grades','transfers','creditAwards','certificates','competencies','courseProgress','learnerProgress','courseAllocations','courseAssignments'];
 if(collections.some(key=>(d[key]||[]).some(r=>nestedCourseReference(r,c.id))))return 'This course is referenced by a learning path, assessment or another academic record.';
 if(permanent){
  // Preserve old family history and authored outcomes that other records use.
  if(c.courseFamily&&(d.courses||[]).some(r=>r.id!==c.id&&(r.courseFamily||r.id)===c.courseFamily))return 'This draft belongs to a retained course version family.';
  const coIds=new Set((d.cos||[]).filter(r=>r.course===c.id).map(r=>r.id));
  if(['objectives','measurements','attainment','evidenceMapping'].some(k=>(d[k]||[]).some(r=>coIds.has(r.co)||coIds.has(r.courseOutcome))))return 'Course outcomes are referenced by academic records.';
 }
 return '';
}
function idsFrom(value?:string):string[]{
 const list=parse<unknown>(value,[]);
 return Array.isArray(list)?list.filter((v:unknown):v is string=>typeof v==='string'):[];
}
function csvCell(value:unknown){
 let v=String(value??'');
 // Prevent user-authored codes or names becoming spreadsheet formulas.
 if(/^\s*[=+\-@]/.test(v)||/^[\t\r\n]/.test(v))v="'"+v;
 return '"'+v.replace(/"/g,'""')+'"';
}
function sameSession(v:NonNullable<ReturnType<typeof readSession>>){
 const current=readSession();
 return !!current&&current.institutionId===v.institutionId&&current.email===v.email&&current.role===v.role;
}

type FilterOption = {value:string;label:string};
function FilterDropdown({label,value,options,onChange}:{label:string;value:string;options:FilterOption[];onChange:(value:string)=>void}){
 const [open,setOpen]=useState(false);const root=useRef<HTMLDivElement>(null);const trigger=useRef<HTMLButtonElement>(null);const list=useRef<HTMLDivElement>(null);const id=useId();
 useEffect(()=>{if(!open)return;const close=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false)};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close)},[open]);
 useEffect(()=>{if(open)list.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus()},[open]);
 return <div ref={root} className={s.dropdown} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setOpen(false)}} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();setOpen(false);trigger.current?.focus()}if(open&&['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();const buttons=Array.from(list.current?.querySelectorAll('button')||[]);const i=buttons.indexOf(document.activeElement as HTMLButtonElement);buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length]?.focus()}}}>
 <span id={id+'-label'} className={s.filterLabel}>{label}</span><button ref={trigger} type="button" className={s.dropdownTrigger} aria-labelledby={id+'-label '+id+'-value'} aria-expanded={open} aria-controls={open?id+'-options':undefined} onClick={()=>setOpen(v=>!v)}><span id={id+'-value'}>{options.find(o=>o.value===value)?.label||'All'}</span><span aria-hidden="true" className={`${s.chevron} ${open?s.chevronOpen:''}`}/></button>
 {open&&<div ref={list} id={id+'-options'} role="group" aria-labelledby={id+'-label'} className={s.dropdownMenu}>{options.map(o=><button type="button" key={o.value} role="radio" aria-checked={o.value===value} className={s.dropdownOption} onClick={()=>{onChange(o.value);setOpen(false);trigger.current?.focus()}}>{o.label}</button>)}</div>}</div>
}
export default function AllCourses({recycleBin=false}:{recycleBin?:boolean}){
 const router=useRouter(); const [session,S]=useState<ReturnType<typeof readSession>>(null),[data,D]=useState<Data>({}),[units,U]=useState<RecordRow[]>([]),[collapsed,C]=useState(false),[search,Q]=useState(''),[status,T]=useState('All Courses'),[selected,V]=useState(''),[editing,E]=useState(false),[form,F]=useState(empty),[notice,H]=useState(''),[confirm,K]=useState(''),[deleteId,setDeleteId]=useState(''),[purge,PG]=useState<string[]>([]);
 useEffect(()=>{
  const v=readSession();
  if(!v?.institutionId){router.replace('/');return;}
  S(v);const tenant=v.institutionId;let alive=true;
  const refresh=()=>{
   if(!alive||!sameSession(v))return;
   D(load(tenant));
   try{U(JSON.parse(localStorage.getItem(setupKey(tenant))||'{}').units||[])}catch{U([])}
  };
  refresh();C(window.innerWidth<=700);
  const visibility=()=>{if(document.visibilityState==='visible')refresh()};
  window.addEventListener('focus',refresh);window.addEventListener('storage',refresh);document.addEventListener('visibilitychange',visibility);
  // Recover a legacy unsaved pointer only when it does not already have a
  // shared course record. Recovery must not resurrect deleted drafts.
  if(!recycleBin&&isAdmin(v)&&permitted(tenant,v.role,v.email,'Course Management','create')){
   void (async()=>{
    try{
     const key='neurolxp-create-course:'+tenant,raw=localStorage.getItem(key);
     if(!raw)return;
     const d=await readCourseDraft(raw);
     if(!alive||!sameSession(v)||!d?.id||!d.fields||localStorage.getItem(key)!==raw)return;
     const f=d.fields;const name=String(f.name||'').trim(),code=String(f.code||'').trim();if(!name&&!code)return;
     const existing=load(tenant);
     if((existing.courses||[]).some(r=>r.id===d.id)||(existing.courseDeletionAudit||[]).some(r=>r.course===d.id))return;
     const previous=d.flowVersion===2?Math.min(8,Number(d.step)||0):Math.max(0,(Number(d.step)||0)-1);
     const step=d.flowVersion===3?Math.max(0,Math.min(6,Number(d.step)||0)):previous>=8?6:Math.min(5,previous);
     const version=f.version&&f.version!=='1'?f.version:'1.0';
     const candidate:RecordRow={...f,id:d.id,name:name||'Untitled Course',code,format:f.template||f.format||'',version,status:'Draft'};
     if(courseCodeConflict(existing.courses||[],candidate))return;
     const migrated={...d,step,flowVersion:3,fields:{...f,version}};
     const compact=await compactCourseDocuments(tenant,migrated),draftPayload=await storeCourseDraft(tenant,compact);
     if(!alive||!sameSession(v)||localStorage.getItem(key)!==raw||!permitted(tenant,v.role,v.email,'Course Management','create'))return;
     const latest=load(tenant);
     if((latest.courses||[]).some(r=>r.id===d.id)||(latest.courseDeletionAudit||[]).some(r=>r.course===d.id)||courseCodeConflict(latest.courses||[],candidate))return;
     const chapters=Array.isArray(compact.chapters)?compact.chapters:[],lessons=chapters.flatMap(c=>c.lessons||[]),topics=lessons.flatMap(l=>l.topics||[]);
     const record:RecordRow={...candidate,category:f.category||'',pricing:f.pricing||'',credits:f.credits||'',chapters:String(chapters.length),lessons:String(lessons.length),topics:String(topics.length),structure:JSON.stringify(chapters),draftPayload,draftStep:String(step+1),
      publishedAt:'',submittedAt:'',supersededBy:'',deletedAt:'',deletedBy:'',deletedFromStatus:'',reviewDecision:'',reviewChecks:'',approvalRemarks:'',reviewRemarks:''};
     save(tenant,{...latest,courses:[...(latest.courses||[]),record]});refresh();
    }catch{if(alive)H('Existing draft could not be recovered automatically. Open Create Course and use Save as Draft.')}
   })();
  }
  return()=>{alive=false;window.removeEventListener('focus',refresh);window.removeEventListener('storage',refresh);document.removeEventListener('visibilitychange',visibility)};
 },[router,recycleBin]);
 const rows=(k:string)=>data[k]||[];
 const find=(k:string,id?:string)=>lookup(data,k,id);
 const tenantType=session?.institutionId?tenantTypeFor(session.institutionId,session.tenant):'';
 // Official subject rows coexist in courses, but only authored digital
 // course versions may be managed from this screen.
 const courses=rows('courses').filter(r=>isDigitalCourse(r)&&norm(r.status)!=='deleted');
 const allow=(action:string)=>!!session?.institutionId&&isAdmin(session)&&permitted(session.institutionId,session.role,session.email,'Course Management',action);
 const academic=(c:RecordRow)=>academicDetails(data,c,tenantType);
 const filtered=courses.filter(c=>{
  const a=academic(c);
  const metadata=a.academic?[a.pin?.syllabus.version||'',...a.links.flatMap(m=>[m.programmeName,m.curriculumName,m.curriculumVersion,m.semester])]:[];
  return (status==='All Courses'||displayStatus(c)===status)&&[c.name,c.code,templateOf(c),c.version,displayStatus(c),...metadata].join(' ').toLowerCase().includes(search.trim().toLowerCase());
 });
 const course=courses.find(c=>c.id===selected);
 const [mode,setMode]=useState<'List'|'Card'>('List'),[pricing,setPricing]=useState(''),[category,setCategory]=useState(''),[checked,setChecked]=useState<string[]>([]);
 useEffect(()=>{const value=new URLSearchParams(window.location.search).get('category');if(value)setCategory(value)},[]);
 const categoryOf=(c:RecordRow)=>c.category||(!academic(c).academic?'':units.find(u=>u.id===find('programmes',academic(c).links[0]?.programme)?.department)?.name||'');
 const enrolments=(c:RecordRow)=>courseEnrolments(data,c);
 const instructor=(c:RecordRow)=>{
  const offerings=rows('offerings').filter(o=>offeringMatches(data,c,o)&&['Active','Scheduled'].includes(o.status));
  const refs=offerings.flatMap(o=>[o.faculty,o.additional,...rows('allocations').filter(a=>a.offering===o.id&&!/^(inactive|cancelled|deleted|archived|revoked)$/i.test(a.status||'')).map(a=>a.faculty)]).filter(Boolean);
  const names=unique(refs.map(ref=>{const u=rows('users').find(u=>u.id===ref||u.email===ref);return u&&/^active$/i.test(u.status||'')?u.name||u.email:''}));
  if(offerings.length)return names.join(', ');
  const legacy=c.instructor||c.faculty||'',u=rows('users').find(u=>u.id===legacy||u.email===legacy);
  return u?(/^active$/i.test(u.status||'')?u.name||u.email:''):legacy;
 };
 const price=(c:RecordRow)=>c.pricing||'';
 const categories=unique([...(nonAcademicTenant(tenantType)?[]:units.filter(u=>/department/i.test(u.kind)).map(u=>u.name)),...courses.map(categoryOf)]);
 const visible=filtered.filter(c=>(!pricing||price(c)===pricing)&&(!category||categoryOf(c)===category));
 const showAcademic=courses.some(c=>academic(c).academic);
 const stats=[['Total Courses',courses.length,'Digital course versions','#2D4CC8'],['Published / Visible',courses.filter(catalogueAvailable).length,'Current catalogue versions','#67096E'],['Scheduled',courses.filter(c=>c.status==='Scheduled'&&!retainedVersion(c)).length,'Publish Later','#E51759'],['Draft',courses.filter(c=>c.status==='Draft').length,'Saved drafts','#17664E'],['Free',courses.filter(c=>price(c)==='Free').length,'Program / Open','#C05512'],['Subscription',courses.filter(c=>price(c)==='Subscription').length,'Paid Courses','#005D73'],['No Teacher',courses.filter(c=>!instructor(c)).length,'Needs Assignment','#17266B'],['Enrolments',courses.reduce((n,c)=>n+enrolments(c),0),'Active registrations across listed versions','#805244']] as const;
 const programmeName=(c:RecordRow)=>unique(academic(c).links.map(l=>l.programmeName)).join(', ')||'Not mapped';
 const curriculumLabel=(c:RecordRow)=>unique(academic(c).links.map(m=>[m.curriculumName,m.curriculumVersion?'v'+m.curriculumVersion:''].filter(Boolean).join(' · '))).join(', ');
 const syllabusLabel=(c:RecordRow)=>{const a=academic(c);return a.problem?'Syllabus link needs review':a.pin?'Official syllabus v'+a.pin.syllabus.version:''};
 const term=(c:RecordRow)=>{
  const a=academic(c);if(!a.academic)return '—';
  const semesterLabel=(v:string)=>/^\d+$/.test((v||'').trim())?'Semester '+v.trim():(v||'').trim();
  const offerings=rows('offerings').filter(o=>offeringMatches(data,c,o)&&['Active','Scheduled','Completed'].includes(o.status));
  const labels=offerings.map(o=>{
   const snapshot=parse<{semester?:string}|null>(o.academicAllocationSnapshot,null);
   const mapping=a.links.find(m=>m.mapping===o.mapping)||(a.links.length===1?a.links[0]:undefined);
   const semester=semesterLabel(snapshot?.semester||mapping?.semester||'');
   const termName=(find('terms',o.term)?.name||'').trim();
   return semester&&termName&&semester.toLowerCase()!==termName.toLowerCase()?semester+' ('+termName+')':semester||termName;
  }).filter(Boolean);
  const mapped=a.links.map(m=>semesterLabel(m.semester)).filter(Boolean);
  return unique(labels.length?labels:mapped).join(', ')||'Not Assigned';
 };
 const structure=(c:RecordRow)=>[c.chapters,c.lessons,c.topics].map((v,i)=>`${v||'—'} ${['Ch','Le','Top'][i]}`).join(' | ');
 const resumable=(c:RecordRow)=>['Draft','Revision Required'].includes(c.status)&&!!c.draftPayload&&allow('create')&&allow('edit');const openCourse=(id:string)=>{const c=courses.find(r=>r.id===id);if(c&&resumable(c)){router.push('/course-management/create-course?draft='+encodeURIComponent(id));return}router.push('/course-management/manage-course/'+encodeURIComponent(id))};
 const exportCourses=()=>{
  if(!allow('export')){H('You do not have permission to export courses.');return;}
  const records=visible.filter(c=>!checked.length||checked.includes(c.id));
  const academicColumns=showAcademic?['Programme','Curriculum','Curriculum version','Official syllabus version','Term']:[];
  const csv=[['Code','Course','Template','Digital course version','Category',...academicColumns,'Instructor','Status','Enrolled'],...records.map(c=>{
   const a=academic(c);
   return [c.code,c.name,templateOf(c),c.version,categoryOf(c),...(showAcademic?[a.academic?programmeName(c):'',a.academic?unique(a.links.map(l=>l.curriculumName)).join(', '):'',a.academic?unique(a.links.map(l=>l.curriculumVersion)).join(', '):'',a.pin?.syllabus.version||'',a.academic?term(c):'']:[]),instructor(c),displayStatus(c),enrolments(c)];
  })].map(r=>r.map(csvCell).join(',')).join('\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));const a=document.createElement('a');a.href=url;a.download='courses.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 function persist(record:RecordRow,action:string){
  if(!allow(action)||!session?.institutionId||!sameSession(session))return;
  const latest=load(session.institutionId),existing=lookup(latest,'courses',record.id);
  if(!existing||!isDigitalCourse(existing)||norm(existing.status)==='deleted'){H('Course no longer exists.');D(latest);return;}
  // Catalogue actions may change catalogue visibility, never a published
  // course identity or a pinned curriculum/syllabus/digital version.
  let patch:Record<string,string>={};
  if(record.status==='Archived'){
   if(!['Visible','Published','Hidden'].includes(existing.status)){H('Only a published course may be archived here.');return;}
   if((latest.offerings||[]).some(o=>offeringCourseId(latest,o)===existing.id&&['Active','Scheduled'].includes(o.status))){H('An active or scheduled offering uses this version. Hide it from the catalogue instead.');return;}
   patch={status:'Archived'};
  }else if(['Visible','Hidden'].includes(record.visibility)){
   if(!['Visible','Published','Hidden'].includes(existing.status)||existing.supersededBy&&record.visibility==='Visible'){H('This course version cannot be shown or hidden from this workspace.');return;}
   patch={visibility:record.visibility};
  }else{
   // Draft changes must go through the creator so the editable payload and
   // shared record stay synchronized. Published versions require revision.
   openCourse(existing.id);return;
  }
  const next={...latest,courses:(latest.courses||[]).map(r=>r.id===existing.id?{...r,...patch}:r)};
  try{save(session.institutionId,next);D(next);H('Course updated successfully.');E(false);K('')}catch{H('Unable to save course.')}
 }
 function edit(c:RecordRow){
  // Do not directly edit code, credits or version fields outside the
  // version-aware creator and management workspace.
  openCourse(c.id);
 }
 function submit(){if(course&&allow('edit'))openCourse(course.id)}
 const navigate=(key:string)=>router.push(key==='createCourse'?'/course-management/create-course':key==='courses'?base:key==='catalogue'?'/course-management/catalogue':`/course-management?tab=${encodeURIComponent(key)}`);
 const deleted=rows('courses').filter(c=>isDigitalCourse(c)&&c.status==='Deleted'&&c.deletedFromStatus==='Draft');
 const deletedVisible=deleted.filter(c=>[c.name,c.code,c.version,templateOf(c)].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
 const moveDraft=async(id:string,restore=false)=>{
  if(!session?.institutionId||!sameSession(session)||!allow(restore?'edit':'delete'))return;
  const tenant=session.institutionId;
  try{
   const latest=load(tenant),c=lookup(latest,'courses',id);
   if(!c||!isDigitalCourse(c)||(restore?c.status!=='Deleted'||c.deletedFromStatus!=='Draft':c.status!=='Draft')){H('Course status has changed.');D(latest);return;}
   if(!restore){const issue=protectedReason(latest,c);if(issue){H('Deletion blocked: '+issue);D(latest);return;}}
   if(restore){
    if((latest.courseDeletionAudit||[]).some(r=>r.course===id)){H('This draft was permanently deleted.');return;}
    if(courseCodeConflict(latest.courses||[],c,true)){H('Another course already uses this code or version. Resolve the conflict before restoring.');return;}
   }
   const patch:RecordRow=restore?{...c,status:'Draft',deletedFromStatus:'',deletedAt:'',deletedBy:''}:{...c,status:'Deleted',deletedFromStatus:'Draft',deletedAt:new Date().toISOString(),deletedBy:session.email};
   const next:Data={...latest,courses:(latest.courses||[]).map(r=>r.id===id?patch:r)};
   save(tenant,next);D(next);setDeleteId('');setChecked(v=>v.filter(x=>x!==id));H(restore?'Draft restored successfully.':'Draft moved to Recycle Bin.');
   if(!restore){
    const key='neurolxp-create-course:'+tenant,pointer=localStorage.getItem(key);
    try{
     const draft=await readCourseDraft(pointer);
     // A restore/new draft may have occurred while reading IndexedDB.
     const current=lookup(load(tenant),'courses',id);
     if(draft?.id===id&&current?.status==='Deleted'&&localStorage.getItem(key)===pointer)localStorage.removeItem(key);
    }catch{}
   }
  }catch{H('Unable to update course.')}
 };
 const protectedDraft=(d:Data,c:RecordRow)=>!!protectedReason(d,c,true);
 const permanent=async()=>{
  if(!session?.institutionId||!sameSession(session)||!allow('delete')||!purge.length)return;
  const tenant=session.institutionId,targetsIds=unique(purge),d=load(tenant),targets=(d.courses||[]).filter(c=>targetsIds.includes(c.id));
  const invalid=targets.find(c=>!isDigitalCourse(c)||c.status!=='Deleted'||c.deletedFromStatus!=='Draft');
  const issue=targets.map(c=>protectedReason(d,c,true)).find(Boolean);
  if(targets.length!==targetsIds.length||invalid||issue){H('Deletion blocked: '+(issue||'Selected draft status changed.'));PG([]);D(d);return;}
  const coIds=(d.cos||[]).filter(c=>targetsIds.includes(c.course)).map(c=>c.id);
  const next:Data={...d,courses:(d.courses||[]).filter(c=>!targetsIds.includes(c.id)),cos:(d.cos||[]).filter(c=>!targetsIds.includes(c.course)),mapping:(d.mapping||[]).filter(m=>!coIds.includes(m.co)),courseDeletionAudit:[...(d.courseDeletionAudit||[]),...targets.map(c=>({id:crypto.randomUUID(),course:c.id,code:c.code,version:c.version||'',actor:session.email,date:new Date().toISOString()}))]};
  try{
   save(tenant,next);D(next);PG([]);setChecked([]);H('Selected drafts permanently deleted. Shared files retained.');
   const key='neurolxp-create-course:'+tenant,pointer=localStorage.getItem(key);
   try{const draft=await readCourseDraft(pointer);if(draft&&targetsIds.includes(draft.id)&&!lookup(load(tenant),'courses',draft.id)&&localStorage.getItem(key)===pointer)localStorage.removeItem(key)}catch{}
  }catch{H('Unable to delete drafts.')}
 };
 const deleteButton=(c:RecordRow)=>{
  if(c.status!=='Draft'||!allow('delete'))return null;
  const issue=protectedReason(data,c);
  return <button type="button" title={issue||'Move draft to Recycle Bin'} disabled={!!issue} aria-label={issue?'Deletion protected: '+c.name:'Delete '+c.name} onClick={()=>setDeleteId(c.id)} style={{color:'#B42318',minWidth:36,padding:'6px 8px'}}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7"/></svg></button>;
 };
 const logout=()=>{sessionStorage.removeItem('neurolxp-course-session');router.replace('/')};
 if(!session)return <main className={s.loading}>Opening All Courses…</main>;
 return <div className={s.shell}><Sidebar collapsed={collapsed} moduleView active={recycleBin?"recycleBin":"courses"} courseView onToggle={()=>C(v=>!v)} onNavigate={navigate} onLogout={logout}/><div className={s.workspace}><Header institution={session.institution||''} onToggle={()=>C(v=>!v)} onLogout={logout}/><main className={s.main}>
 {!allow('view')?<p> You do not have permission to view courses.</p>:recycleBin?<><div className={s.crumb}><Link href="/dashboard">Dashboard</Link> » Courses » <strong>Recycle Bin</strong></div><div className={s.heading}><div><h1>Recycle Bin</h1><p>{deleted.length} deleted drafts</p></div><Link className={s.button} href={base}>Back to All Courses</Link></div>{notice&&<p role="status" className={s.notice}>{notice}</p>}<section className={s.panel}><input placeholder="Search deleted courses" value={search} onChange={e=>{Q(e.target.value);setChecked([])}}/><div className={s.actions}><button disabled={!checked.length||!allow('edit')} onClick={async()=>{for(const id of checked)await moveDraft(id,true)}}>Restore Selected</button><button style={{color:'#B42318'}} disabled={!checked.length||!allow('delete')||checked.some(id=>{const c=deleted.find(r=>r.id===id);return !c||protectedDraft(data,c)})} onClick={()=>PG(checked)}>Delete Selected Permanently</button></div><div className={s.table}><table><thead><tr>{['Select','Code','Course','Version','Deleted On','Deleted By','Action'].map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>{deletedVisible.map(c=><tr key={c.id}><td><input type="checkbox" checked={checked.includes(c.id)} onChange={e=>setChecked(v=>e.target.checked?[...v,c.id]:v.filter(x=>x!==c.id))}/></td><td>{c.code||'—'}</td><td>{c.name}</td><td>{c.version}</td><td>{c.deletedAt?new Date(c.deletedAt).toLocaleString():'—'}</td><td>{c.deletedBy||'—'}</td><td>{allow('edit')&&<button onClick={()=>void moveDraft(c.id,true)}>Restore</button>} {allow('delete')&&<button style={{color:'#B42318'}} disabled={protectedDraft(data,c)} title={protectedReason(data,c,true)||'Delete draft permanently'} onClick={()=>PG([c.id])}>Delete Permanently</button>}</td></tr>)}</tbody></table></div>{!deletedVisible.length&&<p className={s.empty}>{deleted.length?'No matching deleted drafts.':'Recycle Bin is empty.'}</p>}</section></>:<><div className={s.crumb}><Link href="/dashboard">Dashboard</Link> » Courses » <button onClick={()=>{V('');E(false);H('');K('')}}>All Courses</button>{course?<> » <strong>{course.code}</strong></>:<> » <strong>{mode} View</strong></>}</div>
 {notice&&<p role="status" className={s.notice}>{notice} <button onClick={()=>H('')} aria-label="Dismiss message">×</button></p>}
 {course?<><div className={s.heading}><h1>{course.name}</h1><button onClick={()=>{V('');E(false);H('');K('')}}>← Back to All Courses</button></div><section className={s.panel}><div className={s.heading}><h2>Course Details</h2><div className={s.actions}>{allow('edit')&&<><button onClick={()=>edit(course)}>Edit Course</button><button disabled={course.status==='Archived'} onClick={()=>K(course.visibility==='Hidden'?'Show':'Hide')}>{course.visibility==='Hidden'?'Show':'Hide'} Course</button><button disabled={course.status==='Archived'} onClick={()=>K('Archive')}>Archive</button></>}</div></div>{confirm&&<div className={s.warning}>{confirm} this course? Existing records will be preserved. <button onClick={()=>K('')}>Cancel</button><button onClick={()=>persist(confirm==='Archive'?{id:course.id,status:'Archived'}:{id:course.id,visibility:confirm==='Hide'?'Hidden':'Visible'},'edit')}>Confirm</button></div>}{editing?<form onSubmit={e=>{e.preventDefault();submit()}} className={s.form}>{(Object.keys(empty) as (keyof typeof empty)[]).map(k=><label key={k}>{k==='name'?'Course name':k==='code'?'Course code':k==='version'?'Version':'Credits'} *<input required type={k==='credits'?'number':'text'} min={k==='credits'?0:undefined} step={k==='credits'?'any':undefined} value={form[k]} onChange={e=>F(v=>({...v,[k]:e.target.value}))}/></label>)}<div className={s.actions}><button type="button" onClick={()=>E(false)}>Cancel</button><button className={s.primary}>Save Changes</button></div></form>:<div className={s.form}>{[['Code',course.code],['Digital course version',course.version],...(academic(course).academic?[['Programme',programmeName(course)],['Curriculum',curriculumLabel(course)],['Official syllabus',syllabusLabel(course)],['Credits',course.credits]]:[]),['Status',displayStatus(course)],['Visibility',course.visibility||'Visible']].map(([k,v])=><div className={s.field} key={k}><strong>{k}</strong><span>{v||'Not configured'}</span></div>)}</div>}</section></>:<><div className={s.heading}><div><h1>All Courses</h1><p>{visible.length} of {courses.length} Courses Shown</p></div>{allow('create')&&<Link className={s.button} href="/course-management/create-course?new=1">＋ Create Course</Link>}</div>
 <div className={s.stats}>{stats.map(([label,count,desc,color])=><div className={s.stat} key={label}><span>{label}</span><strong style={{color}}>{count.toLocaleString('en-IN')}</strong><small>{desc}</small></div>)}</div>
 <div className={s.toolbar}><button disabled title="Import workspace not implemented"><Asset name="file"/> Import</button><button disabled={!allow('export')} onClick={exportCourses}><Asset name="file"/> Export</button></div>
 <section className={s.panel}><div className={s.filters}><label className={s.searchBox}><span className={s.searchIcon} aria-hidden="true"/><input aria-label="Search courses" placeholder="Filter by code, name, version" value={search} onChange={e=>{Q(e.target.value);setChecked([])}}/></label><FilterDropdown label="Pricing" value={pricing} onChange={v=>{setPricing(v);setChecked([])}} options={[{value:'',label:'All'},{value:'Free',label:'Free'},{value:'Subscription',label:'Subscription'}]}/><FilterDropdown label="Status" value={status} onChange={v=>{T(v);setChecked([])}} options={states.map(v=>({value:v,label:v==='All Courses'?'All':v}))}/><FilterDropdown label="Category" value={category} onChange={v=>{setCategory(v);setChecked([])}} options={[{value:'',label:'All Category'},...categories.map(v=>({value:v,label:v}))]}/><div className={s.dropdown}><span className={s.filterLabel}>View mode</span><div className={s.switcher}>{(['List','Card'] as const).map(v=><button key={v} aria-pressed={mode===v} onClick={()=>setMode(v)}>{v}</button>)}</div></div></div><div className={s.categoryTabs}>{['',...categories].map(v=><button key={v} aria-pressed={category===v} onClick={()=>{setCategory(v);setChecked([])}}>{v||'All'}</button>)}</div></section>
 <section className={s.panel}>{mode==='List'?<div className={s.table}><table><thead><tr>{['Code','Course','Format','Category',...(showAcademic?['Term']:[]),'Instructor','Structure','Pricing','Status','Enrolled','Action'].map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>{visible.map(c=><tr key={c.id}><td><div className={s.code}><input type="checkbox" aria-label={`Select ${c.code}`} checked={checked.includes(c.id)} onChange={e=>setChecked(v=>e.target.checked?[...v,c.id]:v.filter(id=>id!==c.id))}/>{c.code||'—'}</div></td><td><button className={s.view} onClick={()=>openCourse(c.id)}>{c.name}</button><small>Digital course v{c.version||'—'}</small>{academic(c).academic&&<><small>{programmeName(c)}{c.credits?' | '+c.credits+' cr':''}</small>{curriculumLabel(c)&&<small>{curriculumLabel(c)}</small>}{syllabusLabel(c)&&<small>{syllabusLabel(c)}</small>}</>}{c.status==='Draft'&&c.draftStep&&<small>Last saved: Step {Math.max(1,Math.min(7,Number(c.draftStep)||1))} of 7</small>}</td><td>{templateOf(c)||'—'}</td><td>{categoryOf(c)||'—'}</td>{showAcademic&&<td>{term(c)}</td>}<td className={!instructor(c)?s.unassigned:''}>{instructor(c)||'Unassigned'}</td><td>{structure(c)}</td><td>{price(c)?<span className={s.status} data-status={price(c)}>{price(c)}</span>:"—"}</td><td><span className={s.status} data-status={displayStatus(c)}>{displayStatus(c)}</span></td><td>{enrolments(c)}</td><td><button className={s.manageButton} onClick={()=>openCourse(c.id)}>{resumable(c)?'Edit':'Manage'}</button>{deleteButton(c)}</td></tr>)}</tbody></table></div>:<div className={s.cardGrid}>{visible.map((c,i)=><article className={s.courseCard} key={c.id}><div className={s.banner} style={{background:['#67096E','#2A7308','#E51759','#2D4CC8','#C05512','#665500','#005D73','#17266B'][i%8]}}><small>[{c.code||'—'}]</small><strong>{c.name}</strong><small>{templateOf(c)||'Not configured'} | {c.duration||'—'}</small><small>Digital course v{c.version||'—'}</small></div><div className={s.cardBody}><div className={s.badges}>{price(c)&&<span className={s.status} data-status={price(c)}>{price(c)}</span>}<span className={s.status} data-status={displayStatus(c)}>{displayStatus(c)}</span></div><h2>{c.name}</h2><div className={s.meta}>{academic(c).academic&&<><span><Asset name="graduation-cap"/>{programmeName(c)}</span><span><Asset name="calendar"/>{term(c)}</span></>}<span><Asset name="user-check"/>{instructor(c)||'Unassigned'}</span></div>{academic(c).academic&&<>{curriculumLabel(c)&&<small>{curriculumLabel(c)}</small>}{syllabusLabel(c)&&<small>{syllabusLabel(c)}</small>}</>}<small>{structure(c)}</small>{c.status==='Draft'&&c.draftStep&&<small>Last saved: Step {Math.max(1,Math.min(7,Number(c.draftStep)||1))} of 7</small>}<div className={s.cardFooter}><small>{enrolments(c)} Enrolled</small><button onClick={()=>openCourse(c.id)}>{resumable(c)?'Edit':'Manage'}</button>{deleteButton(c)}</div></div></article>)}</div>}{!visible.length&&<p className={s.empty}>No courses found.</p>}</section></>}</>}
 {purge.length>0&&<div role="dialog" aria-modal="true" style={{position:'fixed',inset:0,zIndex:5000,background:'#26323855',display:'grid',placeItems:'center',padding:16}}><section className={s.panel} style={{background:'#DFE6E9',width:'min(440px,100%)'}}><h2>Delete permanently?</h2><p>{purge.length} selected drafts cannot be restored after deletion.</p><div className={s.actions}><button onClick={()=>PG([])}>Cancel</button><button style={{color:'#B42318'}} onClick={()=>void permanent()}>Delete Permanently</button></div></section></div>}
 {deleteId&&!recycleBin&&<div role="dialog" aria-modal="true" aria-label="Delete draft" style={{position:'fixed',inset:0,zIndex:5000,background:'#26323855',display:'grid',placeItems:'center',padding:16}}><section className={s.panel} style={{background:'#DFE6E9',width:'min(440px,100%)'}}><h2>Delete draft?</h2><p>{courses.find(c=>c.id===deleteId)?.name} will move to Recycle Bin. You can restore it later.</p><div className={s.actions}><button onClick={()=>setDeleteId('')}>Cancel</button><button style={{color:'#B42318'}} onClick={()=>void moveDraft(deleteId)}>Delete</button></div></section></div>}
 </main></div></div>;
}
