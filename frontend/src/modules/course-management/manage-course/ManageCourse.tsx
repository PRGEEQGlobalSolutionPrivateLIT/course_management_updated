'use client';
import {useEffect,useState} from 'react';
import {useParams,useRouter} from 'next/navigation';
import Link from 'next/link';
import Header from '../components/Header';
import Sidebar from '../components/Sidebar';
import {readSession,isAdmin} from '../config/access';
import {registry,setupKey} from '../../administration/registry';
import {load,save,permitted,subscribeFoundation,type Data,type RecordRow} from '../../foundation/store';
import {readCourseDraft} from '../create-course/learningDocument';
import type {Draft} from '../create-course/content';
import {cloneCourse,syllabusText} from './courseLifecycle';
import s from './ManageCourse.module.css';
import {readProgress,validCourseRating,courseSubmissionPending} from '../learning-paths/learningPathEngine';
import CourseContentPreview,{type PreviewTopic} from './CourseContentPreview';
import {groupText,liveRegistration} from '../offerings/learnerAllocation';
const templateLabels:Record<string,string>={"Academic & Curriculum": "Academic / Semester Course", "Video Course": "Self-Paced Course", "Live Masterclass": "Instructor-Led Course", "Blended Learning": "Blended Learning Course", "Microlearning": "Microlearning Course", "Competency-Based / Skill Training": "Competency-Based / Skill Training", "Practical & Laboratory": "Practical / Laboratory Training", "Compliance & Mandatory": "Compliance & Mandatory Training", "Certification Course": "Certification Course", "Bootcamp & Intensive": "Workshop / Bootcamp", "Awareness & Outreach": "Awareness & Community Training", "Internship & Apprenticeship": "Internship / Apprenticeship", "Custom Template": "Blank / Custom Course", "Academic Course": "Academic / Semester Course", "Blank Course": "Blank / Custom Course"};
const templateLabel=(value:string|undefined)=>value?(templateLabels[value]||value):'Not configured';
const tabs=['Overview','Course Details','Content & Structure','Assessment & Outcomes','Offerings','Staff & Ownership','Learners','Ratings & Feedback','Reviews & Approvals','Settings','Version History'];
type Topic=PreviewTopic & {required?:string};type Chapter={id:string;title?:string;lessons?:{id:string;title?:string;topics?:Topic[]}[]};
function parse<T>(v:string|undefined,f:T):T{try{return JSON.parse(v||'') as T}catch{return f}}
const ids=(v:string)=>{const a=parse<unknown>(v,[]);return Array.isArray(a)?a.filter((x):x is string=>typeof x==='string'):v?[v]:[]};
const live=(r:RecordRow)=>!/^(deleted|cancelled|inactive|revoked|archived)$/i.test(r.status||'');
function Fields({items}:{items:[string,string|undefined][]}){return <div className={s.fields}>{items.map(([k,v])=><div key={k}><small>{k}</small><strong>{v||'Not configured'}</strong></div>)}</div>}
// Keep academic data and digital-course metadata separate. Read only this
// institution's records and the immutable snapshot saved by CreateCourse.
type PinnedUnit={id:string;name:string;topics:{id:string;name:string}[]};
type PinnedSyllabus={
 syllabus:RecordRow;mapping:RecordRow;programme:RecordRow;
 curriculum:RecordRow;course:RecordRow;units:PinnedUnit[];
};
const pinIdentityKeys=[
 'syllabusId','syllabusVersion','syllabusProgrammeId','syllabusCurriculumId',
 'syllabusCourseId','syllabusMappingId'
] as const;
function readPinnedSyllabus(fields?:Record<string,string>):PinnedSyllabus|undefined{
 if(!fields?.syllabusId||!fields.syllabusSnapshot)return;
 const p=parse<PinnedSyllabus|null>(fields.syllabusSnapshot,null);
 if(
  p?.syllabus?.id===fields.syllabusId&&p.syllabus.version===fields.syllabusVersion&&
  p.programme?.id===fields.syllabusProgrammeId&&p.curriculum?.id===fields.syllabusCurriculumId&&
  p.course?.id===fields.syllabusCourseId&&p.mapping?.id===fields.syllabusMappingId&&
  p.mapping.curriculum===p.curriculum.id&&p.mapping.course===p.course.id&&
  p.curriculum.programme===p.programme.id&&Array.isArray(p.units)&&p.units.length>0&&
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
function academicCourse(c:RecordRow|undefined,fields:Record<string,string>|undefined,tenantType:string,linked=false){
 if(!c||nonAcademicTenant(tenantType))return false;
 const template=(fields?.template||c.template||c.format||'').trim();
 const nature=fields?.nature||c.nature||'';
 if(template==='Academic & Curriculum'||template==='Academic Course'||template==='Academic / Semester Course')return true;
 if(template==='Blank Course'||template==='Custom Template'||template==='Blank / Custom Course')return nature==='Credit Bearing'||linked;
 // Legacy records without a template still retain their explicit academic links.
 return !template&&(linked||!!c.assessmentProgramme||!!c.assessmentCurriculum||!!c.syllabusId);
}
function linkedSyllabus(c:RecordRow|undefined,draft:Draft|null){
 if(!c)return {fields:{} as Record<string,string>,pin:undefined,problem:''};
 const draftFields=draft?.id===c.id?draft.fields:undefined;
 const fields=c.syllabusId?c:draftFields?.syllabusId?{...c,...draftFields}:c;
 if(!fields.syllabusId)return {fields,pin:undefined,problem:''};
 if(c.syllabusId&&draftFields&&(
  pinIdentityKeys.some(k=>c[k]!==draftFields[k])||
  c.syllabusSnapshot!==draftFields.syllabusSnapshot
 ))return {fields,pin:undefined,problem:'The saved course record and editable syllabus snapshot do not match. Reconcile the reference before using this version.'};
 const pin=readPinnedSyllabus(fields);
 return {fields,pin,problem:pin?'':'The official syllabus snapshot is incomplete or inconsistent. Reopen the saved draft to reconcile the link.'};
}
function topicSource(fields:Record<string,string>,nodeId:string,pin:PinnedSyllabus){
 const prefix='syllabusSource:'+nodeId+':';
 if(fields[prefix+'syllabusId']!==pin.syllabus.id||
    fields[prefix+'version']!==pin.syllabus.version||
    fields[prefix+'recordType']!=='topic')return undefined;
 const id=fields[prefix+'recordId'];
 for(const unit of pin.units){
  const topic=unit.topics.find(t=>t.id===id);
  if(topic)return {unit,topic};
 }
}
type CoverageUnit={id:string;name:string;total:number;mapped:number;covered:number|null;status:string;missing:string[];unmapped:string[]};
type CoverageSummary={percent:number|null;units:CoverageUnit[];supplementary:number;verified:boolean};
function syllabusCoverage(fields:Record<string,string>,pin:PinnedSyllabus,topics:Topic[]):CoverageSummary{
 const mapped=new Set<string>();let supplementary=0;
 for(const t of topics){
  const ref=topicSource(fields,t.id,pin);
  if(ref)mapped.add(ref.topic.id);else supplementary++;
 }
 const units:CoverageUnit[]=pin.units.map(u=>({
  id:u.id,name:u.name,total:u.topics.length,
  mapped:u.topics.filter(t=>mapped.has(t.id)).length,
  covered:null,status:'Not evaluated',missing:[],
  unmapped:u.topics.filter(t=>!mapped.has(t.id)).map(t=>t.name)
 }));
 type SavedCoverage={percent:number;supplementary:number;units:{id:string;total:number;mapped:number;covered:number;missing:string[]}[]};
 const saved=parse<SavedCoverage|null>(fields.syllabusCoverageDetail,null);
 // The creator verifies content readiness (including stored files and content
 // configuration). Do not infer completed coverage merely from a mapped node.
 if(!saved||!Array.isArray(saved.units)||saved.units.length!==units.length||
    saved.supplementary!==supplementary||typeof saved.percent!=='number'){
  return {percent:null,units,supplementary,verified:false};
 }
 for(const unit of units){
  const entry=saved.units.find(r=>r?.id===unit.id);
  const names=pin.units.find(u=>u.id===unit.id)!.topics.map(t=>t.name);
  if(!entry||entry.total!==unit.total||entry.mapped!==unit.mapped||
     !Number.isInteger(entry.covered)||entry.covered<0||entry.covered>unit.mapped||
     !Array.isArray(entry.missing)||entry.missing.length!==unit.total-entry.covered||
     entry.missing.some(n=>typeof n!=='string'||!names.includes(n))){
   return {percent:null,units:units.map(u=>({...u,covered:null,status:'Not evaluated',missing:[]})),supplementary,verified:false};
  }
  unit.covered=entry.covered;
  unit.status=entry.covered===unit.total?'Mapped':entry.covered?'Partial':'Missing';
  unit.missing=entry.missing;
 }
 const percent=Math.round(units.reduce((sum,u)=>sum+(u.covered||0)/u.total,0)/units.length*100);
 if(saved.percent!==percent||(fields.syllabusCoverage!==undefined&&fields.syllabusCoverage!==''&&Number(fields.syllabusCoverage)!==percent)){
  return {percent:null,units:units.map(u=>({...u,covered:null,status:'Not evaluated',missing:[]})),supplementary,verified:false};
 }
 return {percent,units,supplementary,verified:true};
}
function numericVersionCompare(a:string,b:string):number|null{
 const parseVersion=(v:string)=>/^v?\d+(?:\.\d+)*$/i.test(v.trim())?v.trim().replace(/^v/i,'').split('.').map(Number):null;
 const x=parseVersion(a||''),y=parseVersion(b||'');
 if(!x||!y)return null;
 for(let i=0;i<Math.max(x.length,y.length);i++){
  const difference=(x[i]||0)-(y[i]||0);
  if(difference)return difference>0?1:-1;
 }
 return 0;
}
function newerSyllabi(data:Data,pin:PinnedSyllabus){
 const records=Array.from(new Map([...(data.syllabi||[]),...(data.syllabusVersions||[])].map(r=>[r.id,r])).values());
 const mappingId=(r:RecordRow)=>r.mapping||r.curriculumCourse||r.mappingId;
 const owner=(r:RecordRow)=>r.owner||r.authority||r.syllabusAuthority;
 const follows=(r:RecordRow):boolean=>{
  const seen=new Set<string>();let previous=r.previous||r.previousVersionId||'';
  while(previous&&!seen.has(previous)){
   if(previous===pin.syllabus.id)return true;
   seen.add(previous);
   const predecessor=records.find(x=>x.id===previous);
   if(!predecessor||mappingId(predecessor)!==pin.mapping.id)return false;
   previous=predecessor.previous||predecessor.previousVersionId||'';
  }
  return false;
 };
 return records.filter(r=>r.id!==pin.syllabus.id&&r.version!==pin.syllabus.version&&
  !!r.version&&['Published','Adopted'].includes(r.status)&&mappingId(r)===pin.mapping.id&&
  (!owner(pin.syllabus)||!owner(r)||owner(pin.syllabus)===owner(r))&&
  (follows(r)||(numericVersionCompare(r.version,pin.syllabus.version)===1)));
}
function courseOutline(c:RecordRow,chapters:Chapter[],data:Data={},draft:Draft|null=null){
 const content=chapters.map((ch,i)=>[
  (i+1)+'. '+(ch.title||'Untitled section'),
  ...(ch.lessons||[]).flatMap(l=>['  '+(l.title||'Untitled lesson'),...(l.topics||[]).map(t=>'    '+(t.title||'Untitled topic'))])
 ].join('\n')).join('\n\n');
 const savedOutcomes=(data.cos||[]).filter(o=>live(o)&&o.course===c.id);
 const editableOutcomes=(draft?.id===c.id?draft.outcomes:[]).filter(o=>o.name?.trim()&&!savedOutcomes.some(r=>r.id===o.id||r.code===o.code));
 const outcomes=[...savedOutcomes,...editableOutcomes].map(o=>o.code+': '+o.name).join('; ');
 return [c.name+' ('+c.code+')','Digital course version: '+(c.version||'—')+' | '+c.status,
  'Course template: '+templateLabel(c.template||c.format),
  'Description: '+(c.summary||c.description||'Not configured'),
  'Course outcomes: '+(outcomes||'Not configured'),
  'Course structure:\n'+(content||'Not configured')].join('\n\n');
}

export default function ManageCourse(){const router=useRouter(),params=useParams<{courseId:string}>();const [session,S]=useState<ReturnType<typeof readSession>>(null),[data,D]=useState<Data>({}),[tab,T]=useState('Overview'),[collapsed,C]=useState(false),[message,M]=useState(''),[confirm,K]=useState(''),[previewId,PV]=useState(''),[busy,B]=useState(false),[compare,CP]=useState('');
useEffect(()=>{PV('')},[params.courseId]);
useEffect(()=>{const v=readSession();if(!v?.institutionId){router.replace('/');return}const id=v.institutionId;S(v);const refresh=()=>D(load(id));refresh();C(innerWidth<700);const unsubscribe=subscribeFoundation(id,D);window.addEventListener('focus',refresh);return()=>{unsubscribe();window.removeEventListener('focus',refresh)}},[router]);
const rows=(k:string)=>data[k]||[],get=(k:string,id?:string)=>rows(k).find(r=>r.id===id),name=(k:string,id?:string)=>get(k,id)?.name||id||'—';const c=rows('courses').filter(r=>r.id===params.courseId).reduce<RecordRow|undefined>((latest,r)=>!latest||(numericVersionCompare(r.version||'',latest.version||'')??0)>0?r:latest,undefined);const allowed=!!session?.institutionId&&isAdmin(session)&&permitted(session.institutionId,session.role,session.email,'Course Management','view');const edit=!!session?.institutionId&&allowed&&permitted(session.institutionId,session.role,session.email,'Course Management','edit');
const offerings=rows('offerings').filter(o=>!!c&&live(o)&&(o.course||get('curriculumCourses',o.mapping)?.course)===c.id&&(o.courseVersion||o.version)===c.version);const regs=rows('registrations').filter(r=>liveRegistration(r)&&offerings.some(o=>o.id===r.offering));const faculty=(o:RecordRow)=>Array.from(new Set([o.faculty,...ids(o.additional),...rows('allocations').filter(a=>live(a)&&a.offering===o.id).map(a=>a.faculty)].filter(Boolean)));const staff=Array.from(new Set(offerings.flatMap(faculty)));const structure=parse<Chapter[]>(c?.structure,[]);const chapters=Array.isArray(structure)?structure:[];const topics=chapters.flatMap(ch=>(ch.lessons||[]).flatMap(l=>l.topics||[]));const required=topics.filter(t=>!['no','false','optional','0'].includes(String(t.required||'').toLowerCase()));const learnerState=(r:RecordRow)=>{const o=offerings.find(x=>x.id===r.offering);const version=o?.courseVersion||o?.version;if(!session?.institutionId||!o||!version||version!==c?.version)return undefined;return readProgress(session.institutionId,r.student)[o.id+':'+version]};const progress=(r:RecordRow)=>{const state=learnerState(r);if(!state||!required.length||!Array.isArray(state.done))return null;const n=required.filter(t=>state.done!.includes(t.id)).length;return n===required.length?100:Math.min(99,Math.round(n/required.length*100))};const finalComplete=(r:RecordRow)=>!!c&&progress(r)===100&&!courseSubmissionPending(c,learnerState(r));const measured=regs.map(progress).filter((v):v is number=>v!==null);const rate=measured.length?Math.round(regs.filter(finalComplete).length/measured.length*100)+'%':'—';const [savedDraft,SD]=useState<Draft|null>(null);const [outcomeLoading,OL]=useState(false);const [outcomeError,OE]=useState('');useEffect(()=>{let cancelled=false;SD(null);OE('');OL(!!c?.draftPayload);if(c?.draftPayload)readCourseDraft(c.draftPayload).then(d=>{if(!cancelled&&d?.id===c.id)SD(d)}).catch(()=>{if(!cancelled)OE('Saved course draft could not be read.')}).finally(()=>{if(!cancelled)OL(false)});return()=>{cancelled=true}},[c?.id,c?.draftPayload]);const snapshot=savedDraft?.id===c?.id?savedDraft:null;const hierarchy={...c,...snapshot?.fields};const hierarchyDepth=Math.max(1,Math.min(4,Number(hierarchy.structureCustomDepth)||3));const chapterLabel=hierarchy['structureLevel'+(hierarchyDepth===4?2:1)]||'Unit';const lessonLabel=hierarchy['structureLevel'+(hierarchyDepth===4?3:2)]||'Lesson';const topicLabel=hierarchy['structureLevel'+hierarchyDepth]||'Topic';const linked=rows('curriculumCourses').filter(r=>live(r)&&r.course===c?.id);const programmeIds=Array.from(new Set(linked.map(r=>get('curricula',r.curriculum)?.programme).filter(Boolean)));const tenantType=session?.institutionId?tenantTypeFor(session.institutionId,session.tenant):'';
 const ratedRegs=regs.filter(r=>progress(r)===100&&validCourseRating(learnerState(r)));
 const averageRating=ratedRegs.length?(ratedRegs.reduce((sum,r)=>sum+Number(learnerState(r)?.rating),0)/ratedRegs.length).toFixed(1):'—';
 const academic=academicCourse(c,snapshot?.fields,tenantType,linked.length>0);
 const syllabusLink=academic?linkedSyllabus(c,snapshot):{fields:{} as Record<string,string>,pin:undefined,problem:''};
 const pin=syllabusLink.pin;
 const programmeId=academic?(pin?.programme.id||c?.assessmentProgramme||snapshot?.fields.assessmentProgramme||get('curricula',c?.assessmentCurriculum||snapshot?.fields.assessmentCurriculum)?.programme||(programmeIds.length===1?programmeIds[0]:'')):'';
 const curriculumId=academic?(pin?.curriculum.id||c?.assessmentCurriculum||snapshot?.fields.assessmentCurriculum||(linked.length===1?linked[0].curriculum:'')):'';
 const programmeName=pin?.programme.name||name('programmes',programmeId);
 const curriculumName=pin?.curriculum.name||name('curricula',curriculumId);
 const coverage=pin?syllabusCoverage(syllabusLink.fields,pin,topics):undefined;
 const newer=pin?newerSyllabi(data,pin):[];
 const syllabusAuthority=(()=>{
  if(!pin)return '';
  const r=pin.syllabus,authorityId=r.owner||r.authority||r.syllabusAuthority;
  if(r.authorityName||r.ownerName)return r.authorityName||r.ownerName;
  if(authorityId&&session?.institutionId){
   try{
    const setup=parse<{authorityRecords?:RecordRow[]}>(localStorage.getItem(setupKey(session.institutionId))||'',{});
    const authority=(setup.authorityRecords||[]).find(a=>a.id===authorityId);
    if(authority?.name)return authority.name;
   }catch{}
  }
  return name('authorities',authorityId);
 })();
 const linkedSummary=academic?<>{pin?<><h3>Linked academic configuration</h3><Fields items={[
  ['Programme',programmeName],['Curriculum',curriculumName],['Curriculum version',pin.curriculum.version],
  ['Official subject',[pin.course.code,pin.course.name].filter(Boolean).join(' · ')],
  ['Syllabus version',pin.syllabus.version],['Digital course version',c?.version],
  ['Syllabus authority',syllabusAuthority],['Source',pin.syllabus.sourceType||pin.syllabus.source],
  ['Official document reference',pin.syllabus.reference],['Effective date',pin.syllabus.effective],
  ['Semester / term',pin.mapping.semester],['Prescribed credits',pin.course.credits]
 ]}/>{newer.length>0&&<div className={s.item}><strong>New syllabus version available</strong>{newer.map(r=><span key={r.id}>Version {r.version}{r.effective?' · Effective '+r.effective:''}</span>)}<small>This course retains its assigned syllabus v{pin.syllabus.version}. Review and select the new version in an authorized course revision; existing offerings are not migrated automatically.</small></div>}</>:syllabusLink.problem?<p role="alert">{syllabusLink.problem}</p>:<p>No official syllabus linked. The course outline is maintained independently.</p>}</>:null;
 const coveragePanel=coverage&&pin?<><h3>Syllabus coverage</h3><Fields items={[
  ['Saved coverage',coverage.percent===null?'Not calculated':coverage.percent+'%'],
  ['Prescribed units',String(coverage.units.length)],
  ['Mapped prescribed topics',String(coverage.units.reduce((n,u)=>n+u.mapped,0))+' / '+coverage.units.reduce((n,u)=>n+u.total,0)],
  ['Supplementary / unmapped learning items',String(coverage.supplementary)]
 ]}/><div className={s.table}><table><thead><tr><th>Prescribed unit</th><th>Mapped topics</th><th>Configured topics</th><th>Status</th><th>{coverage.verified?'Pending prescribed topics':'Unmapped topics'}</th></tr></thead><tbody>{coverage.units.map(u=><tr key={u.id}><td>{u.name}</td><td>{u.mapped} / {u.total}</td><td>{u.covered===null?'—':u.covered+' / '+u.total}</td><td>{u.status}</td><td>{(coverage.verified?u.missing:u.unmapped).join(', ')||'—'}</td></tr>)}</tbody></table></div><small>{coverage.verified?'Saved creator coverage uses equal unit weighting and configured learning content. Coverage is not academic approval.':'Mapped topics are shown from the saved structure. Recalculate readiness by saving the course in Create Course; coverage has not been verified for this saved structure.'}</small></>:null;
 const overviewAcademicFields:[string,string|undefined][]=academic&&!pin?[
  ['Programme',programmeName],['Curriculum',curriculumName],['Credits',c?.credits]
 ]:[];
 const exportRecord=c&&pin?{...c,...syllabusLink.fields,id:c.id,name:c.name,code:c.code,version:c.version,status:c.status}:c;
 const exportText=c?(academic&&!syllabusLink.problem?syllabusText(exportRecord!,data):courseOutline(c,chapters,data,snapshot)):'';
 const exportTitle=pin?'Official syllabus and course outline':academic?'Academic course outline':'Course outline';
const storedCO=rows('cos').filter(r=>live(r)&&r.course===c?.id);const draftCO=(snapshot?.outcomes||[]).filter(o=>o.name?.trim());const cos=[...storedCO,...draftCO.filter(o=>!storedCO.some(r=>r.id===o.id||r.code===o.code)).map(o=>({id:o.id,code:o.code,name:o.name,description:o.name,course:c?.id||'',status:'Draft'}))];const targets=academic?[...rows('pos'),...rows('psos')].filter(r=>live(r)&&!!programmeId&&r.programme===programmeId&&r.status==='Approved'):[];const mappingValue=(co:RecordRow,target:string)=>{const m=rows('mapping').find(r=>live(r)&&r.co===co.id&&r.outcome===target);const v=m?.strength??m?.level??draftCO.find(o=>o.id===co.id||o.code===co.code)?.mapping?.[target];return v!==undefined&&['0','1','2','3'].includes(v)?v:'—'};const outcomeTable=<><h3>{academic?'CO–PO–PSO Mapping':'Course outcomes'}</h3>{outcomeLoading&&<p>Loading saved outcomes…</p>}{outcomeError&&<p role="alert">{outcomeError}</p>}{!outcomeLoading&&!cos.length&&<p>No saved course outcomes for this course version.</p>}{academic&&!programmeId&&<p>Programme mapping is not configured.</p>}{academic&&!!programmeId&&!targets.length&&<p>No approved programme outcomes found.</p>}<div className={s.table}><table><thead><tr><th>{academic?'CO':'Outcome'}</th><th>Description</th>{targets.map(t=><th key={t.id} title={t.name}>{t.code||t.name}</th>)}</tr></thead><tbody>{cos.map(co=><tr key={co.id}><td>{co.code}</td><td>{co.name||co.description}</td>{targets.map(t=><td key={t.id}>{mappingValue(co,t.id)}</td>)}</tr>)}</tbody></table></div>{academic&&<small>0 – No correlation · 1 – Low · 2 – Moderate · 3 – High · — Not recorded</small>}</>;const history=rows('courseReviewHistory').filter(r=>r.course===c?.id);const logout=()=>{sessionStorage.removeItem('neurolxp-course-session');router.replace('/')};
const family=c?.courseFamily||c?.id;const versions=rows('courses').filter(r=>(r.courseFamily||r.id)===family);const other=versions.find(r=>JSON.stringify([r.id,r.version])===compare);const canClone=!!session?.institutionId&&edit&&permitted(session.institutionId,session.role,session.email,'Course Management','create');const ambiguousCourseId=!!c&&rows('courses').filter(r=>r.id===c.id).length>1;const revisionBlocked=!c||ambiguousCourseId||!['Visible','Published'].includes(c.status)||!!c.supersededBy||versions.some(v=>['Draft','Revision Required','Pending Review','Under Review','Awaiting Approval'].includes(v.status));async function clone(revision:boolean){if(!edit||!session?.institutionId||!c||ambiguousCourseId||busy||(revision&&revisionBlocked)||!permitted(session.institutionId,session.role,session.email,'Course Management','create'))return;B(true);try{const id=await cloneCourse(session.institutionId,c.id,revision,session.email);router.push('/course-management/create-course?draft='+encodeURIComponent(id))}catch(e){M(e instanceof Error?e.message:'Unable to create draft')}finally{B(false)}}function exportSyllabus(){
  if(!c||!allowed)return;
  const url=URL.createObjectURL(new Blob([exportText],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;
  const filename=pin?c.code+'-syllabus-v'+pin.syllabus.version+'-course-v'+c.version:c.code+'-course-outline-v'+c.version;
  a.download=filename.replace(/[\\/:*?"<>|]/g,'-')+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
 }
 const compareFields:[string,string][]=[
  ['Course name','name'],['Summary','summary'],['Digital structure','structure'],['Passing rule','passing'],
  ...(academic?[
   ['Curriculum record','syllabusCurriculumId'],['Curriculum version','syllabusCurriculumVersion'],
   ['Official syllabus record','syllabusId'],['Syllabus version','syllabusVersion'],
   ['Official syllabus snapshot','syllabusSnapshot'],['Saved coverage','syllabusCoverage'],
   ['Syllabus objectives','syllabusObjectives'],['Teaching hours','syllabusHours'],
   ['Textbooks','syllabusTextbooks'],['References','syllabusReferences'],['Credits','credits']
  ] as [string,string][]:[])
 ];
function update(){if(!edit||!session?.institutionId||!c)return;const d=load(session.institutionId);const current=(d.courses||[]).find(r=>r.id===c.id&&r.version===c.version);if(!current||!['Visible','Published','Hidden'].includes(current.status)){M('Course status changed. Refresh and try again.');return}if(confirm==='Archive'&& (d.offerings||[]).some(o=>(o.course||(d.curriculumCourses||[]).find(m=>m.id===o.mapping)?.course)===c.id&&(!(o.courseVersion||o.version)||(o.courseVersion||o.version)===c.version)&&['Active','Scheduled'].includes(o.status))){M('Archive blocked: active or scheduled offerings exist.');K('');return}const patch:Record<string,string>=confirm==='Archive'?{status:'Archived'}:{visibility:confirm==='Hide'?'Hidden':'Visible'};const next:Data={...d,courses:(d.courses||[]).map((r):RecordRow=>r.id===c.id&&r.version===c.version?{...r,...patch}:r)};try{save(session.institutionId,next);D(load(session.institutionId));M('Course updated.');K('')}catch{M('Unable to save changes.')}}
if(!session)return <main className={s.loading}>Opening course…</main>;
return <div className={s.shell}><Sidebar collapsed={collapsed} moduleView courseView active="courses" onToggle={()=>C(v=>!v)} onNavigate={k=>router.push(k==='courses'?'/course-management/all-courses':k==='createCourse'?'/course-management/create-course':`/course-management?tab=${encodeURIComponent(k)}`)} onLogout={logout}/><div className={s.workspace}><Header institution={session.institution||''} onToggle={()=>C(v=>!v)} onLogout={logout}/><main className={s.main}><div className={s.heading}><span>Dashboard » Courses » Manage Course</span><Link href="/course-management/all-courses">← Back</Link></div>{!allowed?<p>Access denied.</p>:!c?<p>Course not found.</p>:<><h1>Manage Course</h1><div className={s.lifecycleActions}><button disabled={!canClone||ambiguousCourseId||busy} onClick={()=>void clone(false)}>{busy?'Creating draft…':'Duplicate Course'}</button><button disabled={!canClone||busy||revisionBlocked} onClick={()=>void clone(true)}>Create New Version</button><button onClick={()=>{T('Version History');M('')}}>Version History</button></div>{!canClone?<small>Course creation and editing permissions are required for duplication and versioning.</small>:revisionBlocked?<small>New versions require a published, current course with no unfinished revision.</small>:null}{message&&<p role="status">{message}</p>}<section className={s.hero} style={c.banner?{backgroundImage:`linear-gradient(90deg,rgba(20,37,100,.92),rgba(20,37,100,.45)),url(${JSON.stringify(c.banner)})`}:undefined}><small>{c.code} · Version {c.version||'—'}</small><h2>{c.name}</h2><span>{academic?[programmeName,(c.credits||'—')+' Credits',c.status].join(' · '):[templateLabel(c.template||c.format),c.status].filter(Boolean).join(' · ')}</span></section><div className={s.stats}>{[['Offerings',offerings.length],['Enrolled Learners',new Set(regs.map(r=>r.student)).size],['Assigned Faculty',staff.length],['Completion Rate',rate],['Course Outcomes',cos.length],['Version',c.version||'—']].map(([k,v],i)=><div key={k}><small>{k}</small><strong style={{color:['#2D4CC8','#67096E','#087D85','#2A7308','#C05512','#17266B'][i]}}>{v}</strong></div>)}</div><nav className={s.tabs}>{tabs.map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{T(t);M('');K('')}}>{t}</button>)}</nav><section className={s.panel}><h2>{tab}</h2>{tab==='Overview'?<><Fields items={ [['Course Code',c.code],['Course Name',c.name],...overviewAcademicFields,['Status',c.status],['Pricing',c.pricing],['Visibility',c.visibility||'Visible']]}/>{linkedSummary}{coveragePanel}{outcomeTable}<div className={s.actions}><Link href={`/course-management/catalogue/${encodeURIComponent(c.id)}`}>View Full Course</Link><Link href="/course-management/reports">Course Reports</Link></div></>:tab==='Course Details'?<><Fields items={ [['Description',c.description||c.summary],['Category',c.category],['Template',templateLabel(c.template||c.format)],['Prerequisites',c.prerequisites],['Duration',c.duration],['Language',c.language]]}/><h3>{exportTitle}</h3>{academic&&!pin&&<small>{syllabusLink.problem||'This is a digital course outline, not an officially linked syllabus.'}</small>}<pre style={{whiteSpace:'pre-wrap',fontFamily:'inherit'}}>{exportText}</pre><button onClick={exportSyllabus}>{pin?'Download Syllabus':'Download Course Outline'}</button>{c.thumbnail&&<img className={s.thumbnail} src={c.thumbnail} alt="Course thumbnail"/>}{edit&&['Draft','Revision Required'].includes(c.status)&&c.draftPayload&&<Link href={`/course-management/create-course?draft=${encodeURIComponent(c.id)}`}>Edit Course</Link>}</>:tab==='Content & Structure'?<>{coveragePanel}<div className={s.contentLayout}><div className={s.contentTree}><h3>Course structure</h3>{chapters.map(ch=><details key={ch.id} open><summary>{ch.title||'Untitled '+chapterLabel.toLowerCase()}</summary>{(ch.lessons||[]).map(l=><details key={l.id} open><summary>{l.title||'Untitled '+lessonLabel.toLowerCase()}</summary>{(l.topics||[]).map(t=><div className={s.topicRow} key={t.id}><div><strong>{t.title||'Untitled '+topicLabel.toLowerCase()}</strong><small>{t.type||'Content'}</small>{pin&&<small>{(()=>{const ref=topicSource(syllabusLink.fields,t.id,pin);return ref?'Prescribed: '+ref.unit.name+' / '+ref.topic.name:'Supplementary / unmapped';})()}</small>}</div><button aria-pressed={previewId===t.id} onClick={()=>PV(t.id)}>View Content</button></div>)}</details>)}</details>)}{!chapters.length&&<p>No saved structure.</p>}</div><div className={s.contentPane}>{topics.find(t=>t.id===previewId)?<><div className={s.heading}><h3>{topics.find(t=>t.id===previewId)?.title||'Content preview'}</h3><button onClick={()=>PV('')}>Close</button></div><CourseContentPreview key={previewId} topic={topics.find(t=>t.id===previewId)!}/></>:<p>Select View Content to preview a saved learning resource.</p>}</div></div></>:tab==='Assessment & Outcomes'?<><Fields items={ [['Course Outcomes',String(cos.length)],['Passing Marks',c.passMarks],['Completion Rule',c.completionRule]]}/>{outcomeTable}</>:tab==='Offerings'?<>{offerings.map(o=><div className={s.item} key={o.id}><strong>{groupText(data,o)} · {o.status}</strong>{academic&&<small>{name('years',o.year)} · {name('terms',o.term)} · {name('sections',o.section)}</small>}<small>Digital course version: {o.courseVersion||o.version||'Not recorded'}</small>{academic&&(pin||o.syllabusVersion||o.curriculumVersion)&&<small>Curriculum: {o.curriculumVersion||'Not recorded'} · Syllabus: {o.syllabusVersion||'Not recorded'}</small>}<Link href={`/course-management/offerings?manage=${encodeURIComponent(o.id)}`}>Manage Offering</Link></div>)}{!offerings.length&&<p>No offerings.</p>}<Link href="/course-management/offerings">Open Course Offerings</Link></>:tab==='Staff & Ownership'?<><Fields items={ [['Course Owner',name('users',c.owner)],['Content Author',name('users',c.author)],['Reviewer',name('users',c.reviewer)]]}/>{offerings.map(o=><div className={s.item} key={o.id}><strong>{groupText(data,o)}</strong><span>Primary: {name('users',o.faculty)}</span><span>Additional: {ids(o.additional).map(id=>name('users',id)).join(', ')||'—'}</span><Link href={`/course-management/offerings?manage=${encodeURIComponent(o.id)}`}>Manage Staff</Link></div>)}</>:tab==='Learners'?<div className={s.table}><table><thead><tr><th>Learner</th><th>Offering</th><th>Progress</th><th>Completion status</th></tr></thead><tbody>{regs.map(r=><tr key={r.id}><td>{name('users',r.student)}</td><td>{(()=>{const offering=offerings.find(o=>o.id===r.offering);return offering?(academic?name('batches',offering.batch):groupText(data,offering)):'—';})()}</td><td>{progress(r)===null?'—':`${progress(r)}%`}</td><td>{finalComplete(r)?'Completed':progress(r)===100?'Completion Pending':progress(r)===null?'Not recorded':'In Progress'}</td></tr>)}</tbody></table>{!regs.length&&<p>No registrations.</p>}</div> :tab==='Ratings & Feedback'?<><Fields items={ [['Learner ratings',c.ratingsEnabled==='Yes'?'Enabled':'Disabled'],['Learner feedback',c.feedbackEnabled==='Yes'?'Enabled':'Disabled'],['Linked survey',c.feedbackSurveyId],['Survey version',c.feedbackSurveyVersion]]}/>{c.ratingsEnabled==='Yes'&&<><div className={s.ratingSummary}><strong>{averageRating}{ratedRegs.length?' / 5':''}</strong><small>{ratedRegs.length} submitted ratings</small></div><div className={s.table}><table><thead><tr><th>Learner</th><th>Offering</th><th>Rating</th><th>Review</th><th>Submitted</th></tr></thead><tbody>{ratedRegs.map(r=>{const state=learnerState(r);return <tr key={r.id}><td>{name('users',r.student)}</td><td>{name('offerings',r.offering)}</td><td>{state?.rating} / 5</td><td className={s.ratingReview}>{state?.review||'—'}</td><td>{state?.ratedAt||'—'}</td></tr>})}</tbody></table>{!ratedRegs.length&&<p>No submitted ratings.</p>}</div></>}{c.feedbackEnabled==='Yes'&&<p>Survey &amp; Polling response integration is pending. Feedback results are not yet available.</p>}</>:tab==='Reviews & Approvals'?<>{academic&&pin&&coverage&&<Fields items={ [['Syllabus version',pin.syllabus.version],['Curriculum version',pin.curriculum.version],['Saved syllabus coverage',coverage.percent===null?'Not calculated':coverage.percent+'%']]}/>}{history.map(h=><div className={s.item} key={h.id}><strong>{h.action} · {h.status}</strong><small>{h.date} · {h.actor}</small><p>{h.remarks}</p></div>)}{!history.length&&<p>No recorded review history.</p>}<Link href="/course-management/reviews">Open Reviews & Approvals</Link></>:tab==='Settings'?<><Fields items={ [['Visibility',c.visibility||'Visible'],['Pricing',c.pricing],['Access',c.access],['Completion Rule',c.completionRule]]}/>{edit&&['Visible','Published','Hidden'].includes(c.status)&&<div className={s.actions}><button onClick={()=>K(c.visibility==='Hidden'?'Show':'Hide')}>{c.visibility==='Hidden'?'Show':'Hide'} Course</button><button onClick={()=>K('Archive')}>Archive</button></div>}{confirm&&<div className={s.item}><p>{confirm} this course?</p><div className={s.actions}><button onClick={()=>K('')}>Cancel</button><button onClick={update}>Confirm</button></div></div>}{message&&<p role="status">{message}</p>}</>:<><Fields items={ [['Digital Course Version',c.version],['Published At',c.publishedAt],...(pin?[['Curriculum version',pin.curriculum.version],['Syllabus version',pin.syllabus.version]] as [string,string][]:[])]}/>{versions.map(v=>{const versionPin=academicCourse(v,undefined,tenantType,!!v.syllabusId)?readPinnedSyllabus(v):undefined;return <div className={s.item} key={JSON.stringify([v.id,v.version])}><strong>Version {v.version} · {v.status}{v.supersededBy?' · Historical':''}</strong><small>{v.publishedAt||v.createdAt||'Date not recorded'}</small>{versionPin&&<small>Curriculum v{versionPin.curriculum.version||'—'} · Syllabus v{versionPin.syllabus.version}</small>}{academicCourse(v,undefined,tenantType,!!v.syllabusId)&&!versionPin&&<small>{v.syllabusId?'Official syllabus snapshot unavailable':'No official syllabus version pinned'}</small>}<Link href={'/course-management/manage-course/'+encodeURIComponent(v.id)}>View Version</Link><button onClick={()=>CP(JSON.stringify([v.id,v.version]))}>Compare</button></div>})}{other&&<div className={s.item}><h3>Comparison with version {other.version}</h3>{compareFields.map(([label,k])=><p key={k}>{label}: {(c[k]||'')===(other[k]||'')?'Unchanged':'Changed'}</p>)}</div>}{offerings.map(o=><div className={s.item} key={o.id}>{groupText(data,o)} · Digital course version {o.courseVersion||o.version||'—'}{academic&&(pin||o.syllabusVersion||o.curriculumVersion)?' · Curriculum '+(o.curriculumVersion||'Not recorded')+' · Syllabus '+(o.syllabusVersion||'Not recorded'):''}</div>)}</>}</section></>}</main></div></div>}
