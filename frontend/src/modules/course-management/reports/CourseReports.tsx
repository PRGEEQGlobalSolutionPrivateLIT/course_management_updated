'use client';
import {useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import Header from '../components/Header';import Sidebar from '../components/Sidebar';
import {readSession,isAdmin,isCoordinator,isInstructor} from '../config/access';import {load,permitted,type Data,type RecordRow} from '../../foundation/store';
import shell from '../../foundation/Foundation.module.css';import s from './CourseReports.module.css';
import {rows,get,name,courseId,programme,department,published,pending,date,topics,reportResources,reviewDays,type ReportTable} from './reportEngine';import {exportCsv} from './reportExport';
import {groupsOf,groupText,liveRegistration} from '../offerings/learnerAllocation';
import {registry} from '../../administration/registry';
import {pathConfig,pathsFor,pathItems,pathAssignments,pathProgress,readProgress,hasUnresolvedPathItems,digitalCourse} from '../learning-paths/learningPathEngine';
const templateLabels:Record<string,string>={"Academic & Curriculum": "Academic / Semester Course", "Video Course": "Self-Paced Course", "Live Masterclass": "Instructor-Led Course", "Blended Learning": "Blended Learning Course", "Microlearning": "Microlearning Course", "Competency-Based / Skill Training": "Competency-Based / Skill Training", "Practical & Laboratory": "Practical / Laboratory Training", "Compliance & Mandatory": "Compliance & Mandatory Training", "Certification Course": "Certification Course", "Bootcamp & Intensive": "Workshop / Bootcamp", "Awareness & Outreach": "Awareness & Community Training", "Internship & Apprenticeship": "Internship / Apprenticeship", "Custom Template": "Blank / Custom Course", "Academic Course": "Academic / Semester Course", "Blank Course": "Blank / Custom Course"};
const templateLabel=(value:string|undefined)=>value?(templateLabels[value]||value):'Not configured';
const baseTabs=['Overview','Courses','Offerings','Learners','Topic Completion','Format Analytics','Outcomes','Content','Approvals'];
const blank={school:'',department:'',programme:'',curriculum:'',year:'',term:'',batch:'',section:'',course:'',offering:'',faculty:'',status:'',from:'',to:''};
type Filters=typeof blank;
function Table({table,action}:{table:ReportTable;action?:(i:number)=>void}){return <div className={s.table} tabIndex={0} role="region" aria-label="Report table"><table><thead><tr>{table.headers.map((h,i)=><th scope="col" key={i}>{h}</th>)}{action&&<th>Action</th>}</tr></thead><tbody>{table.records.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v||'—'}</td>)}{action&&<td><button onClick={()=>action(i)}>View Report</button></td>}</tr>)}</tbody></table>{!table.records.length&&<p className={s.empty}>No matching records available.</p>}</div>}
function Stats({items}:{items:[string,string|number][]}){return <div className={s.stats}>{items.map(([k,v],i)=><article key={k} data-metric={k}><span className={s.statIcon}>{['▤','✓','▦','♙','◎','◷'][i%6]}</span><span>{k}</span><strong>{v}</strong></article>)}</div>}
// Report snapshots are read-only. Never change a course, registration or path
// to make a report match the current academic configuration.
type PinUnit={id:string;name:string;topics:{id:string;name:string}[]};
type ReportPin={syllabus:RecordRow;programme:RecordRow;curriculum:RecordRow;course:RecordRow;mapping:RecordRow;units:PinUnit[]};
type SavedCoverage={percent:number;supplementary:number;units:{id:string;total:number;mapped:number;covered:number;missing:string[]}[]};
function parse<T>(value:string|undefined,fallback:T):T{try{return JSON.parse(value||'') as T}catch{return fallback}}
const norm=(value?:string)=>(value||'').trim().toLowerCase();
const display=(value?:string)=>value||'Not recorded';
function tenantType(session:NonNullable<ReturnType<typeof readSession>>){
 try{const r=registry(),i=r.institutions.find(x=>x.id===session.institutionId);return r.tenants.find(t=>t.id===i?.tenantId)?.type||session.tenantType||session.tenant}catch{return session.tenantType||session.tenant}
}
function reportPin(c:RecordRow):ReportPin|undefined{
 const p=parse<ReportPin|null>(c.syllabusSnapshot,null);
 if(!p||!c.syllabusId||!c.syllabusVersion||p.syllabus?.id!==c.syllabusId||p.syllabus.version!==c.syllabusVersion||
 !p.programme?.id||p.programme.id!==c.syllabusProgrammeId||!p.curriculum?.id||p.curriculum.id!==c.syllabusCurriculumId||
 !p.curriculum.version||p.curriculum.version!==c.syllabusCurriculumVersion||p.curriculum.programme!==p.programme.id||
 !p.course?.id||p.course.id!==c.syllabusCourseId||!p.mapping?.id||p.mapping.id!==c.syllabusMappingId||
 p.mapping.course!==p.course.id||p.mapping.curriculum!==p.curriculum.id||!Array.isArray(p.units)||!p.units.length||
 !p.units.every(u=>u&&typeof u.id==='string'&&typeof u.name==='string'&&Array.isArray(u.topics)&&u.topics.length&&u.topics.every(t=>t&&typeof t.id==='string'&&typeof t.name==='string')))return;
 return p;
}
function coverageFor(c:RecordRow,p:ReportPin){
 const prescribed=new Set(p.units.flatMap(u=>u.topics.map(t=>t.id)));
 const content=topics(c),mapped=new Set<string>();
 let supplementary=0;
 for(const t of content){
  const key='syllabusSource:'+t.id+':';
  const reference=c[key+'recordId'];
  if(c[key+'syllabusId']===p.syllabus.id&&c[key+'version']===p.syllabus.version&&c[key+'recordType']==='topic'&&prescribed.has(reference))mapped.add(reference);
  else supplementary++;
 }
 const saved=parse<SavedCoverage|null>(c.syllabusCoverageDetail,null);
 if(!saved||!Array.isArray(saved.units)||saved.units.length!==p.units.length||saved.supplementary!==supplementary||!Number.isFinite(saved.percent))return;
 const units=p.units.map(u=>{
  const entry=saved.units.find(x=>x?.id===u.id);
  const total=u.topics.length,count=u.topics.filter(t=>mapped.has(t.id)).length;
  if(!entry||entry.total!==total||entry.mapped!==count||!Number.isInteger(entry.covered)||entry.covered<0||entry.covered>count||
  !Array.isArray(entry.missing)||entry.missing.length!==total-entry.covered||entry.missing.some(x=>!u.topics.some(t=>t.name===x)))return null;
  return entry;
 });
 if(units.some(u=>u===null))return;
 const percent=Math.round(units.reduce((sum,u)=>sum+(u?u.covered/u.total:0),0)/units.length*100);
 if(saved.percent!==percent||String(percent)!==c.syllabusCoverage)return;
 return {percent,units:units.filter((u):u is NonNullable<typeof u>=>u!==null),supplementary};
}
function compareVersion(a?:string,b?:string):number|null{
 const parts=(v?:string)=>/^v?\d+(?:\.\d+)*$/i.test((v||'').trim())?(v||'').trim().replace(/^v/i,'').split('.').map(Number):null;
 const x=parts(a),y=parts(b);if(!x||!y)return null;
 for(let i=0;i<Math.max(x.length,y.length);i++){const diff=(x[i]||0)-(y[i]||0);if(diff)return Math.sign(diff)}return 0;
}
function revisedSyllabi(d:Data,p:ReportPin){
 const list=Array.from(new Map([...rows(d,'syllabi'),...rows(d,'syllabusVersions')].map(r=>[r.id,r])).values());
 const mapping=(r:RecordRow)=>r.mapping||r.curriculumCourse||r.mappingId;
 const authority=(r:RecordRow)=>r.owner||r.authority||r.syllabusAuthority;
 const follows=(r:RecordRow)=>{
  const seen=new Set<string>();let prev=r.previous||r.previousVersionId;
  while(prev&&!seen.has(prev)){
   if(prev===p.syllabus.id)return true;seen.add(prev);
   const old=list.find(x=>x.id===prev);if(!old||mapping(old)!==p.mapping.id)return false;
   prev=old.previous||old.previousVersionId;
  }return false;
 };
 return list.filter(r=>r.id!==p.syllabus.id&&!!r.version&&r.version!==p.syllabus.version&&['Published','Adopted'].includes(r.status)&&
 mapping(r)===p.mapping.id&&(!authority(r)||!authority(p.syllabus)||authority(r)===authority(p.syllabus))&&
 (follows(r)||compareVersion(r.version,p.syllabus.version)===1));
}
function revisedCourses(all:RecordRow[],c:RecordRow){
 return all.filter(r=>r.id!==c.id&&(r.courseFamily||r.id)===(c.courseFamily||c.id)&&!!r.version&&r.version!==c.version&&published(r)&&
 (c.supersededBy===r.id||r.previousVersionId===c.id||compareVersion(r.version,c.version)===1));
}
type AllocationSnapshot={curriculumName?:string;curriculumVersion?:string;programmeName?:string;subjectCode?:string;subjectName?:string;syllabusVersion?:string;syllabusId?:string;curriculum?:string;programme?:string};
function allocationVersions(d:Data,o:RecordRow,c:RecordRow,academic:boolean):string[]{
 const base=[display(o.version),o.version&&o.version===c.version&&(!o.courseVersion||o.courseVersion===o.version)?'Matched':'Version mismatch / unavailable'];
 if(!academic)return base;
 if(o.allocationType&&o.allocationType!=='academic')return [...base,'Not applicable','Not applicable','Not applicable'];
 const snap=parse<AllocationSnapshot>(o.academicAllocationSnapshot,{})||{};
 const p=reportPin(c);
 const pinned=!!o.syllabusId||!!o.syllabusVersion;
 const issue=pinned&&(!p||p.syllabus.id!==o.syllabusId||p.syllabus.version!==o.syllabusVersion||p.curriculum.id!==o.syllabusCurriculumId||p.curriculum.version!==o.syllabusCurriculumVersion||p.mapping.id!==o.mapping);
 const schemeName=snap.curriculumName||get(d,'curricula',o.curriculum||o.syllabusCurriculumId)?.name||o.curriculum||o.syllabusCurriculumId;
 const schemeVersion=o.curriculumVersion||o.syllabusCurriculumVersion||snap.curriculumVersion;
 return [...base,
  [schemeName,schemeVersion?'Version '+schemeVersion:''].filter(Boolean).join(' · ')||'Not pinned',
  display(o.syllabusVersion),issue?'Syllabus link mismatch':pinned?'Matched':c.syllabusId?'Syllabus not pinned':'No official syllabus linked'];
}

export default function CourseReports(){const router=useRouter();const [session,S]=useState<ReturnType<typeof readSession>>(null),[data,D]=useState<Data>({}),[collapsed,C]=useState(false),[tab,T]=useState('Overview'),[detail,DT]=useState(''),[draft,F]=useState<Filters>(blank),[filter,A]=useState<Filters>(blank),[period,P]=useState('All Time'),[appliedPeriod,AP]=useState('All Time'),[units,U]=useState<RecordRow[]>([]),[exporting,E]=useState(false),[format,FM]=useState('CSV'),[query,Q]=useState('');
useEffect(()=>{const v=readSession();if(!v?.institutionId){router.replace('/');return}S(v);const refresh=()=>{D(load(v.institutionId!));try{U(JSON.parse(localStorage.getItem('cm-setup-id:'+v.institutionId)||'{}').units||[])}catch{U([])}};refresh();window.addEventListener('focus',refresh);window.addEventListener('storage',refresh);return()=>{window.removeEventListener('focus',refresh);window.removeEventListener('storage',refresh)}},[router]);
if(!session?.institutionId)return <main>Opening Course Reports…</main>;
const config=pathConfig(tenantType(session)),isAcademic=config.mode==='academic';
const tabs=[...baseTabs,...(isAcademic?['Syllabus Coverage']:[]),'Versions','Learning Paths','Revision Impact'];
const admin=isAdmin(session),matchingUsers=rows(data,'users').filter(u=>norm(u.email)===norm(session.email)&&norm(u.status)==='active'&&norm(u.role)===norm(session.role)),user=session.userId?matchingUsers.find(u=>u.id===session.userId):matchingUsers.length===1?matchingUsers[0]:undefined,uid=user?.id||session.email,dept=user?.department||user?.scope||'',mine=(v:string)=>!!v&&(v===uid||norm(v)===norm(session.email));const canView=admin||!!user&&(isCoordinator(session)||isInstructor(session))&&permitted(session.institutionId,session.role,session.email,'Course Management','view');const canExport=admin||canView&&permitted(session.institutionId,session.role,session.email,'Course Management','export');
const allO=rows(data,'offerings'),ownO=allO.filter(o=>admin||mine(o.faculty)||mine(o.additional)||rows(data,'allocations').some(a=>a.offering===o.id&&liveRegistration(a)&&mine(a.faculty)));const allC=rows(data,'courses').filter(c=>(digitalCourse(c)||ownO.some(o=>courseId(data,o)===c.id))&&(admin||mine(c.owner)||mine(c.author)||mine(c.reviewer)||ownO.some(o=>courseId(data,o)===c.id)));
const unitName=(id:string)=>units.find(u=>u.id===id)?.name||id||'—';const dateOK=(v:string)=>{let from=filter.from,to=filter.to;const now=new Date();if(appliedPeriod==='Last 30 Days')from=new Date(now.getTime()-30*86400000).toISOString().slice(0,10);if(appliedPeriod==='This Month')from=now.toISOString().slice(0,7)+'-01';if(!from&&!to)return true;const n=Date.parse(v||'');return Number.isFinite(n)&&(!from||n>=Date.parse(from))&&(!to||n<Date.parse(to)+86400000)};
const academic=(o:RecordRow)=>(!filter.year||o.year===filter.year)&&(!filter.term||o.term===filter.term)&&(!filter.batch||groupsOf(o).some(g=>g.batch===filter.batch))&&(!filter.section||groupsOf(o).some(g=>g.section===filter.section||!g.section&&get(data,'sections',filter.section)?.batch===g.batch))&&(!filter.offering||o.id===filter.offering)&&(!filter.faculty||o.faculty===filter.faculty||o.additional===filter.faculty||rows(data,'allocations').some(a=>a.offering===o.id&&liveRegistration(a)&&a.faculty===filter.faculty));
const courses=allC.filter(c=>(!detail||c.id===detail)&&(!filter.course||c.id===filter.course)&&(!filter.department||department(data,c)===filter.department)&&(!filter.school||units.find(u=>u.id===department(data,c))?.parent===filter.school)&&(!isAcademic||!filter.programme||(c.syllabusProgrammeId||programme(data,c))===filter.programme)&&(!isAcademic||!filter.curriculum||(c.syllabusCurriculumId||c.assessmentCurriculum)===filter.curriculum)&&(!filter.status||c.status===filter.status)&&dateOK(c.createdAt||c.created||c.submittedAt)&&[c.name,c.code].join(' ').toLowerCase().includes(query.toLowerCase())&&(!(filter.year||filter.term||filter.batch||filter.section||filter.offering||filter.faculty)||ownO.some(o=>courseId(data,o)===c.id&&academic(o))));
const offerings=ownO.filter(o=>courses.some(c=>c.id===courseId(data,o))&&academic(o));const regs=rows(data,'registrations').filter(r=>liveRegistration(r)&&offerings.some(o=>o.id===r.offering&&o.status!=='Draft'));const uniqueRegs=regs.filter((r,i)=>regs.findIndex(x=>x.offering===r.offering&&x.student===r.student)===i);const res=reportResources(data,courses,uid,dept,admin).filter(r=>!['Archived','Superseded'].includes(r.status)&&(!(detail||filter.course||filter.programme||filter.department||filter.school||filter.curriculum||filter.year||filter.term||filter.batch||filter.section||filter.offering||filter.faculty||filter.status||query)||r.usage>0)&&dateOK(r.created));const selected=allC.find(c=>c.id===detail);const cos=rows(data,'cos').filter(r=>courses.some(c=>c.id===r.course));const pos=(isAcademic?[...rows(data,'pos'),...rows(data,'psos')]:[]).filter(r=>courses.some(c=>programme(data,c)===r.programme));const history=rows(data,'courseReviewHistory').filter(r=>courses.some(c=>c.id===r.course));
// Read the same institution, learner, offering and version keys used by Learner Delivery.
const enrolmentMonths=new Map<string,number>();
for(const r of uniqueRegs){const stamp=r.enrolledAt||r.createdAt||r.date;if(!stamp||!Number.isFinite(Date.parse(stamp)))continue;const month=new Date(stamp).toISOString().slice(0,7);enrolmentMonths.set(month,(enrolmentMonths.get(month)||0)+1)}
const datedEnrolments=Array.from(enrolmentMonths.entries()).sort(([a],[b])=>a.localeCompare(b));
const learningRegs=uniqueRegs.filter(r=>! /cancelled|inactive|deleted|withdrawn|archived|revoked|suspended/i.test(r.status||'')&&!!r.student);
const learningProgress=(r:RecordRow):{percent:number;complete:boolean;seconds:number;done:string[];recorded:boolean}|null=>{const o=offerings.find(x=>x.id===r.offering);const c=o&&courses.find(x=>x.id===courseId(data,o));if(!o||!c||!o.version||o.version!==c.version||(o.courseVersion&&o.courseVersion!==o.version)||(r.course&&r.course!==c.id)||(r.version&&r.version!==o.version)||(r.courseVersion&&r.courseVersion!==o.version)||(r.syllabusId&&r.syllabusId!==o.syllabusId)||(r.syllabusVersion&&r.syllabusVersion!==o.syllabusVersion))return null;const required=Array.from(new Map(topics(c).filter(t=>!!t.id&&!['no','false','optional','0'].includes(String((t as {required?:string}).required??'').toLowerCase())).map(t=>[t.id,t])).values());if(!required.length)return null;try{const saved=JSON.parse(localStorage.getItem(`neurolxp-learner-progress:${session.institutionId}:${r.student}`)||'{}');const entry=saved[o.id+':'+o.version];const done=entry?.done||[];if(!Array.isArray(done)||done.some((v:unknown)=>typeof v!=='string'))return null;const count=required.filter(t=>done.includes(t.id)).length;return {percent:Math.min(count===required.length?100:99,Math.round(count/required.length*100)),complete:count===required.length,seconds:Number.isFinite(Number(entry?.seconds))?Math.max(0,Number(entry?.seconds)):0,done,recorded:!!entry};}catch{return null}};
const progressRows=learningRegs.map(r=>({r,p:learningProgress(r)}));
const completionRate=(list:typeof progressRows)=>{const known=list.filter(x=>x.p!==null);return known.length?`${Math.round(known.filter(x=>x.p?.complete).length/known.length*100)}%`:'—'};
const tables:Record<string,ReportTable>={Courses:{headers:['Course','Code','Department','Credits','Version','Status','Offerings'],records:courses.map(c=>[c.name,c.code,unitName(department(data,c)),c.credits,c.version,c.status,String(offerings.filter(o=>courseId(data,o)===c.id).length)])},Offerings:{headers:['Offering','Course','Year','Term','Batch / Section','Faculty','Learners','Status'],records:offerings.map(o=>[o.code||o.id,name(data,'courses',courseId(data,o)),name(data,'years',o.year),name(data,'terms',o.term),groupText(data,o),name(data,'users',o.faculty),String(uniqueRegs.filter(r=>r.offering===o.id).length),o.status])},Learners:{headers:['Learner','Course','Offering','Enrolment status','Progress','Learning Time (min)','Score'],records:uniqueRegs.map(r=>[name(data,'users',r.student),name(data,'courses',courseId(data,get(data,'offerings',r.offering)||{id:''})),name(data,'offerings',r.offering),r.status,progressRows.find(x=>x.r.id===r.id)?.p?.percent!==undefined?`${progressRows.find(x=>x.r.id===r.id)!.p!.percent}%`:'—',progressRows.find(x=>x.r.id===r.id)?.p?String(Math.floor(progressRows.find(x=>x.r.id===r.id)!.p!.seconds/60)):'—','Not available'])},Outcomes:{headers:['Course',isAcademic?'CO':'Outcome','Description',...pos.map(p=>p.code||p.name)],records:cos.map(co=>[name(data,'courses',co.course),co.code,co.name,...pos.map(p=>{const m=rows(data,'mapping').find(x=>x.co===co.id&&x.outcome===p.id);return m?.strength??'—'})])},Content:{headers:['Resource','Type','Owner','Sharing','Version','Status','Courses'],records:res.map(r=>[r.title,r.topic.type,name(data,'users',r.owner),r.scope,r.version,r.status,String(r.usage)])},Approvals:{headers:['Course','Reviewer','Status','Submitted','Published','Review time'],records:courses.filter(c=>c.submittedAt||pending(c)||published(c)).map(c=>[c.name,name(data,'users',c.reviewer),c.status,date(c.submittedAt),date(c.publishedAt),reviewDays(c)])}};
// Completion evidence is read-only and scoped to the filtered registrations.
 const topicRecords:string[][]=[];
 const formatTotals=new Map<string,{assigned:number;completed:number;unknown:number}>();
 for(const {r,p} of progressRows){
  const o=offerings.find(x=>x.id===r.offering),c=o&&courses.find(x=>x.id===courseId(data,o));
  if(!o||!c)continue;
  for(const t of new Map(topics(c).filter(t=>!!t.id).map(t=>[t.id,t])).values()){
   const format=t.type||'Unspecified',done=p?.done.includes(t.id)===true;
   const required=!['no','false','optional','0'].includes(String((t as {required?:string}).required??'').toLowerCase());
   const totals=formatTotals.get(format)||{assigned:0,completed:0,unknown:0};
   totals.assigned++;if(!p)totals.unknown++;else if(done)totals.completed++;
   formatTotals.set(format,totals);
   topicRecords.push([name(data,'users',r.student),c.name,o.code||o.id,display(o.version),(t as {title?:string}).title||t.id,format,required?'Required':'Optional',!p?'Not evaluated':done?'Completed':p.recorded?'Not completed':'No saved progress']);
  }
 }
 tables['Topic Completion']={headers:['Learner','Course','Offering','Version','Topic','Format','Requirement','Completion'],records:topicRecords};
 tables['Format Analytics']={headers:['Content format','Assigned topics','Completed','Not completed','Not evaluated','Completion rate'],records:Array.from(formatTotals.entries()).sort(([a],[b])=>a.localeCompare(b)).map(([format,v])=>[format,String(v.assigned),String(v.completed),String(v.assigned-v.completed-v.unknown),String(v.unknown),v.assigned>v.unknown?Math.round(v.completed/(v.assigned-v.unknown)*100)+'%':'—'])};
// Coverage uses the creator's saved validation plus exact prescribed-topic IDs.
// Missing/contradictory snapshots are explicitly reported, never counted as 0%.
if(isAcademic){
 const coverageCourses=courses.filter(c=>c.syllabusId||['Academic & Curriculum','Academic Course','Academic / Semester Course'].includes(c.template||c.format)||((!c.template||['Blank Course','Blank Template','Custom Template','Blank / Custom Course'].includes(c.template))&&(c.nature==='Credit Bearing'||!!c.assessmentCurriculum)));
 tables['Syllabus Coverage']={headers:['Digital course','Digital version','Curriculum','Curriculum version','Official syllabus','Syllabus version','Coverage','Mapped units','Partial units','Missing units','Topics pending','Supplementary items','Status'],records:coverageCourses.map(c=>{
  const p=reportPin(c),v=p&&coverageFor(c,p);
  return [c.name,display(c.version),p?.curriculum.name||name(data,'curricula',c.syllabusCurriculumId||c.assessmentCurriculum),display(p?.curriculum.version||c.syllabusCurriculumVersion),p?.syllabus.name||c.syllabusId||'Not linked',display(c.syllabusVersion),v?v.percent+'%':'Not evaluated',
   v?String(v.units.filter(u=>u.covered===u.total).length):'—',v?String(v.units.filter(u=>u.covered>0&&u.covered<u.total).length):'—',v?String(v.units.filter(u=>u.covered===0).length):'—',
   v?v.units.flatMap(u=>u.missing).join('; ')||'None':'—',v?String(v.supplementary):'—',v?'Saved coverage':c.syllabusId?'Needs review':'No official syllabus linked'];
 })};
}
// Version report: a separate row per actual offering; unallocated courses
// keep their saved version rather than inheriting a current syllabus.
const versionHeaders=['Digital course','Course status','Offering','Offering status','Course version','Offering version','Version check',...(isAcademic?['Curriculum / version','Syllabus version','Syllabus check']:[]),'Registrations'];
tables.Versions={headers:versionHeaders,records:courses.flatMap(c=>{
 const list=offerings.filter(o=>courseId(data,o)===c.id);
 const p=isAcademic?reportPin(c):undefined;
 if(!list.length)return [[c.name,c.status,'Not allocated','—',display(c.version),'—','Not allocated',...(isAcademic?[[p?.curriculum.name||name(data,'curricula',c.syllabusCurriculumId||c.assessmentCurriculum),p?.curriculum.version||c.syllabusCurriculumVersion].filter(v=>v&&v!=='—').join(' · v')||'Not pinned',display(c.syllabusVersion),p?'Saved course link':c.syllabusId?'Needs review':'No official syllabus linked']:[]),'0']];
 return list.map(o=>[c.name,c.status,o.code||o.id,o.status,display(c.version),...allocationVersions(data,o,c,isAcademic),String(uniqueRegs.filter(r=>r.offering===o.id).length)]);
})};
// Learning path reports read the very same version-specific progression
// engine as the learner page. Staff see only items with scoped registrations;
// whole-path totals are reserved for an institution administrator.
const pathHeaders=['Learning path','Path version','Path status',config.target,...(isAcademic?['Curriculum version']:[]),'Learner',config.stage,'Course','Digital version',...(isAcademic?['Syllabus version']:[]),'Requirement','Offering','Course progress','Course state','Reason',...(admin?['Path progress','Required completed','Assignment status']:[])];
const pathRecords:string[][]=[];
const visibleCourseIds=new Set(courses.map(c=>c.id)),visibleOfferingIds=new Set(offerings.map(o=>o.id));
const pathSummary={paths:0,assignments:0,completed:0,awaiting:0};
const courseScoped=!!(detail||filter.course||filter.department||filter.school||filter.status||query||filter.year||filter.term||filter.batch||filter.section||filter.offering||filter.faculty||filter.from||filter.to||appliedPeriod!=='All Time');
const offeringScoped=!!(filter.year||filter.term||filter.batch||filter.section||filter.offering||filter.faculty);
if(canView)for(const p of pathsFor(data,config.mode)){
 if(isAcademic&&((filter.programme&&p.programme!==filter.programme)||(filter.curriculum&&p.curriculum!==filter.curriculum)))continue;
 const items=pathItems(data,p.id), unresolved=hasUnresolvedPathItems(data,p.id);
 const eligible=items.filter(i=>visibleCourseIds.has(i.course)&&(!offeringScoped||offerings.some(o=>courseId(data,o)===i.course&&o.version===i.courseVersion)));
 if((courseScoped||!admin)&&!eligible.length)continue;
 const itemScope=courseScoped||!admin?eligible:items;
 const assignments=pathAssignments(data,p.id).filter(a=>{
  const u=get(data,'users',a.learner);
  if(filter.batch&&a.batch!==filter.batch&&u?.batch!==filter.batch)return false;
  if(filter.section&&u?.section!==filter.section&&!uniqueRegs.some(r=>r.student===a.learner&&visibleOfferingIds.has(r.offering)))return false;
  return !offeringScoped||uniqueRegs.some(r=>r.student===a.learner&&visibleOfferingIds.has(r.offering));
 });
 const prefix=[p.name,display(p.version),p.status,isAcademic?name(data,'programmes',p.programme):p.target||'—',...(isAcademic?[display(p.curriculumVersion)]:[])];
 const itemFields=(i?:RecordRow)=>[i?.stage||'—',i?(allC.find(c=>c.id===i.course)?.name||i.courseName||i.subjectName||'Course unavailable'):'—',display(i?.courseVersion),...(isAcademic?[display(i?.syllabusVersion)]:[]),i?i.required==='Yes'?'Required':'Optional':'—'];
 let included=false;
 if(admin&&!assignments.length&&!offeringScoped){
  for(const i of itemScope.length?itemScope:[undefined])pathRecords.push([...prefix,'Not assigned',...itemFields(i),'—','—',unresolved?'Needs reconciliation':'Not assigned',unresolved?'Legacy or conflicting activities require review.':'No valid pinned assignment.','—','—','Not assigned']);
  included=true;
 }
 for(const a of assignments){
  const progress=pathProgress(data,p,a.learner,readProgress(session.institutionId,a.learner));
  const visible=progress.items.filter(st=>itemScope.some(i=>i.id===st.item.id)&&(
   admin&&!offeringScoped||!!st.offering&&visibleOfferingIds.has(st.offering.id)&&uniqueRegs.some(r=>r.offering===st.offering?.id&&r.student===a.learner)
  ));
  if(!visible.length){
   if(admin&&!courseScoped){
    included=true;pathSummary.assignments++;
    pathRecords.push([...prefix,name(data,'users',a.learner),...itemFields(),'—','—','Needs reconciliation','No resolved version-specific activities.','Not evaluated','—','Needs reconciliation']);
   }
   continue;
  }
  const validProgress=!unresolved&&progress.required>0;
  included=true;pathSummary.assignments++;if(validProgress&&progress.finished)pathSummary.completed++;if(visible.some(st=>['Awaiting allocation','Allocation mismatch'].includes(st.status)))pathSummary.awaiting++;
  for(const st of visible)pathRecords.push([...prefix,name(data,'users',a.learner),...itemFields(st.item),st.offering?(st.offering.code||st.offering.id):'—',st.percent+'%',st.status,st.reason||'—',...(admin?[validProgress?progress.percent+'%':'Not evaluated',validProgress?progress.completed+' / '+progress.required:'—',unresolved?'Needs reconciliation':a.status]:[])]);
 }
 if(included)pathSummary.paths++;
}
tables['Learning Paths']={headers:pathHeaders,records:pathRecords};
// Detect only explicit family/mapping relationships, not title similarity.
// Review is advisory; historical offerings and registrations stay pinned.
tables['Revision Impact']={headers:['Digital course','Digital version','Newer published digital versions',...(isAcademic?['Pinned syllabus version','Newer issued syllabus versions']:[]),'Existing offerings','Registered learners','Action'],records:courses.map(c=>{
 const p=isAcademic?reportPin(c):undefined,newSyllabi=p?revisedSyllabi(data,p):[],newCourses=revisedCourses(allC,c);
 const os=offerings.filter(o=>courseId(data,o)===c.id&&(o.version===c.version||o.courseVersion===c.version));
 const rc=uniqueRegs.filter(r=>os.some(o=>o.id===r.offering));
 return [c.name,display(c.version),newCourses.map(r=>r.version).join(', ')||'None recorded',...(isAcademic?[display(c.syllabusVersion),p?newSyllabi.map(r=>[r.version,r.effective?'effective '+r.effective:''].filter(Boolean).join(' · ')).join('; ')||'None recorded':c.syllabusId?'Link needs review':'Not applicable']:[]),String(os.length),String(new Set(rc.map(r=>r.student)).size),newSyllabi.length||newCourses.length?'Review new version; retain existing allocations':c.syllabusId&&isAcademic&&!p?'Reconcile syllabus link':'No newer linked version recorded'];
})};
if(!isAcademic){
 tables.Courses={headers:['Course','Code','Department','Version','Status','Offerings'],records:courses.map(c=>[c.name,c.code,unitName(department(data,c)),c.version,c.status,String(offerings.filter(o=>courseId(data,o)===c.id).length)])};
 tables.Offerings={headers:['Offering','Course','Audience / group','Instructor','Learners','Status'],records:offerings.map(o=>[o.code||o.id,name(data,'courses',courseId(data,o)),groupText(data,o)||o.cohort||o.audienceValue||'Direct allocation',name(data,'users',o.faculty),String(uniqueRegs.filter(r=>r.offering===o.id).length),o.status])};
}

const stats:[string,string|number][]=[['Total Courses',courses.length],['Published Courses',courses.filter(published).length],['Active Offerings',offerings.filter(o=>o.status==='Active').length],['Enrolled Learners',new Set(uniqueRegs.map(r=>r.student)).size],['Completion Rate',completionRate(progressRows)],['Pending Reviews',courses.filter(pending).length],['Learning Time',Math.floor(progressRows.reduce((a,x)=>a+(x.p?.seconds||0),0)/60)+' min']];tables.Overview={headers:['Metric','Value'],records:stats.map(([k,v])=>[k,String(v)])};const current=tables[tab]||tables.Overview;
const select=(label:string,key:keyof Filters,options:RecordRow[])=><label>{label}<select value={draft[key]} onChange={e=>F(old=>({...old,[key]:e.target.value,...(key==='school'?{department:'',programme:'',curriculum:'',course:'',offering:''}:key==='department'?{programme:'',curriculum:'',course:'',offering:''}:key==='programme'?{curriculum:'',course:'',offering:'',batch:'',section:''}:key==='year'?{term:'',batch:'',section:''}:key==='batch'?{section:''}:key==='course'?{offering:''}:{})}))}><option value="">All</option>{options.map(r=><option key={r.id} value={r.id}>{r.name||r.code||r.id}</option>)}</select></label>;
const logout=()=>{sessionStorage.removeItem('neurolxp-course-session');router.replace('/')};const navigate=(key:string)=>router.push('/course-management?tab='+encodeURIComponent(key));
return <div className={`${shell.shell} ${s.reportShell}`}><Sidebar collapsed={collapsed} moduleView courseView active="reports" onToggle={()=>C(!collapsed)} onNavigate={navigate} onLogout={logout}/><div className={`${shell.workspace} ${s.reportWorkspace}`}><Header institution={session.institution||''} onToggle={()=>C(!collapsed)} onLogout={logout}/><main className={s.main}><small>Dashboard » Course Management » Course Reports{selected?' » '+selected.name:''}</small>{!canView?<p>Access denied.</p>:<><div className={s.heading}><div><h1>{selected?selected.name:'Course Reports'}</h1><p>Monitor course performance, delivery, content utilization and learning outcomes.</p></div>{canExport&&<button className={s.primary} onClick={()=>E(!exporting)}>↓ Export Report</button>}</div>{selected&&<div className={s.hero}><small>{selected.code} · Version {selected.version} · {selected.status}</small><h2>{selected.name}</h2><p>{isAcademic?<>{name(data,'programmes',programme(data,selected))} · {selected.credits||'—'} Credits</>:templateLabel(selected.template||selected.format||'Training course')}</p><button onClick={()=>{DT('');T('Courses')}}>Back to Course Reports</button></div>}<Stats items={stats}/><section className={`${s.panel} ${s.noPrint} ${s.filterPanel}`}><div className={s.filterHeading}><h2>Filters</h2></div><div className={s.filters}>{isAcademic&&select('School / Faculty','school',units.filter(u=>['school','faculty'].includes(u.kind?.toLowerCase())))}{select('Department','department',units.filter(u=>u.kind?.toLowerCase()==='department'&&(!draft.school||u.parent===draft.school)))}{isAcademic&&<>{select('Programme','programme',rows(data,'programmes').filter(p=>!draft.department||p.department===draft.department))}{select('Academic Year','year',rows(data,'years'))}{select('Term / Semester','term',rows(data,'terms').filter(t=>!draft.year||t.year===draft.year))}</>}{select('Course','course',allC.filter(c=>!draft.programme||programme(data,c)===draft.programme))}<label>Reporting Period<select value={period} onChange={e=>P(e.target.value)}>{['All Time','This Month','Last 30 Days','Custom Range'].map(v=><option key={v}>{v}</option>)}</select></label></div><details className={s.advancedFilters}><summary>More filters</summary><div className={s.filters}>{isAcademic&&select('Curriculum','curriculum',rows(data,'curricula').filter(c=>!draft.programme||c.programme===draft.programme))}{select(isAcademic?'Batch':'Cohort / group','batch',rows(data,'batches').filter(b=>!draft.programme||b.programme===draft.programme))}{select(isAcademic?'Section':'Subgroup','section',rows(data,'sections').filter(b=>!draft.batch||b.batch===draft.batch))}{select('Offering','offering',ownO.filter(o=>!draft.course||courseId(data,o)===draft.course))}{select(isAcademic?'Faculty':'Instructor','faculty',rows(data,'users').filter(u=>['Faculty','Coordinator','Trainer','Instructor','Mentor','Facilitator','Training Officer','Coach','Training Coordinator','Learning Coordinator','Manager'].includes(u.role)))}{select('Course Status','status',Array.from(new Set(allC.map(c=>c.status))).map(v=>({id:v,name:v})))}<label>From<input type="date" value={draft.from} onChange={e=>F({...draft,from:e.target.value})}/></label><label>To<input type="date" value={draft.to} onChange={e=>F({...draft,to:e.target.value})}/></label></div></details><div className={s.actions}><input placeholder="Search course name or code" value={query} onChange={e=>Q(e.target.value)}/><button onClick={()=>{F(blank);A(blank);P('All Time');AP('All Time');Q('')}}>Reset</button><button className={s.primary} disabled={!!draft.from&&!!draft.to&&draft.from>draft.to} onClick={()=>{A(draft);AP(period)}}>Apply Filters</button></div></section><nav className={s.tabs} aria-label="Report categories">{tabs.map(t=><button key={t} className={tab===t?s.selected:''} aria-pressed={tab===t} onClick={()=>T(t)}>{t}</button>)}</nav>{tab==='Overview'?<><div className={s.charts}><section className={s.panel}><h2>Course Status</h2><div className={s.donut} style={{background:courses.length?`conic-gradient(#2D4CC8 0 ${courses.filter(published).length/courses.length*100}%, #D97706 0 ${(courses.filter(published).length+courses.filter(pending).length)/courses.length*100}%, #087D85 0)`:'#C8D1D8'}}><div><strong>{courses.length}</strong><small>Courses</small></div></div>{[['Published',courses.filter(published).length],['Pending Review',courses.filter(pending).length],['Other',courses.filter(c=>!published(c)&&!pending(c)).length]].map(([k,v])=><p className={s.legend} key={k} data-status={k}>{k}<b>{v}</b></p>)}</section><section className={s.panel}><h2>Course Completion</h2><small>Required-topic completion · {progressRows.filter(x=>x.p!==null).length} of {progressRows.length} registrations measurable</small>{courses.map(c=>{const list=progressRows.filter(x=>offerings.some(o=>o.id===x.r.offering&&courseId(data,o)===c.id));return <p className={s.legend} key={c.id}>{c.name}<b>{completionRate(list)}</b></p>})}{!courses.length&&<p className={s.empty}>No matching courses.</p>}<h2>Course Offerings</h2>{['Active','Scheduled','Draft','Completed'].map(k=><div className={s.barRow} key={k}><span>{k}</span><div><i style={{width:`${offerings.length?offerings.filter(o=>o.status===k).length/offerings.length*100:0}%`}}/></div><b>{offerings.filter(o=>o.status===k).length}</b></div>)}</section></div><section className={s.panel}><h2>Monthly Course Enrolments</h2>{datedEnrolments.length?<><Table table={{headers:['Month','Enrolments'],records:datedEnrolments.map(([month,count])=>[month,String(count)])}}/><small>{uniqueRegs.length-datedEnrolments.reduce((n,[,count])=>n+count,0)} registrations have no saved enrolment date.</small></>:<p className={s.empty}>No saved enrolment dates. Total recorded enrolments: {uniqueRegs.length}.</p>}</section>{selected&&<section className={s.panel}><h2>Course Overview</h2><Table table={{headers:['Field','Value'],records:[['Owner',name(data,'users',selected.owner)],...(isAcademic?[['Credits',selected.credits]]:[]),['Topics',String(topics(selected).length)],['Version',selected.version],['Status',selected.status]]}}/></section>}</>:<section className={s.panel}><h2>{tab==='Outcomes'?'Assessment & Outcome Reports':tab+' Reports'}</h2>{tab==='Outcomes'&&<p>{isAcademic?'Mapping levels: 0 – None, 1 – Low, 2 – Moderate, 3 – High. Actual attainment and assessment results require integration.':'Saved course learning outcomes. Assessment results and competency attainment require integration.'}</p>}{tab==='Learners'&&<p>Registered learner records with required-topic progress and recorded foreground learning time. Scores and attendance require integration.</p>}{(tab==='Topic Completion'||tab==='Format Analytics')&&<p className={s.reportNote}>Read-only completion from saved learner topic IDs. Counts represent learner-topic assignments, including optional topics. Missing or inconsistent version references are not evaluated. Provider scores and per-topic duration are not available.</p>}{tab==='Content'&&<Stats items={[["Resources",res.length],["Published",res.filter(r=>r.status==='Published').length],["Draft",res.filter(r=>r.status==='Draft').length],["Reused",res.filter(r=>r.usage>1).length]]}/>}{tab==='Syllabus Coverage'&&<p className={s.reportNote}>Coverage reflects saved content readiness against the pinned syllabus, with equal unit weighting. It is not evidence of learner attainment. Unlinked or inconsistent records require review.</p>}
{tab==='Versions'&&<p className={s.reportNote}>Offering versions are shown from their own saved references. Missing or mismatched references are not replaced with the latest version.</p>}
{tab==='Learning Paths'&&<><p className={s.reportNote}>{config.source} · Exact assigned path and digital-course versions. {admin?'Path progress uses all required activities in the assigned version, not just the filtered rows.':'Only course activities with matching registrations in your assigned offerings are shown.'} Legacy academic-only or unpinned assignments are not counted as delivery assignments. No allocations or progress are changed.</p><Stats items={admin?[['Path versions',pathSummary.paths],['Assignments shown',pathSummary.assignments],['Completed paths',pathSummary.completed],['Awaiting allocation / mismatch',pathSummary.awaiting]]:[['Path versions',pathSummary.paths],['Assignments shown',pathSummary.assignments]]}/></>}
{tab==='Revision Impact'&&<p className={s.reportNote}>Newer linked versions are advisory. Existing offerings retain their saved course and syllabus versions. Counts reflect the current report filters.</p>}
<Table table={current} action={tab==='Courses'?i=>{DT(courses[i].id);T('Overview')}:undefined}/>{tab==='Approvals'&&<><h2>Review History</h2><Table table={{headers:['Course','Action','Date','Actor'],records:history.map(r=>[name(data,'courses',r.course),r.action||r.status||'—',date(r.at||r.date||r.createdAt),r.actor||r.by||'—'])}}/></>}</section>}{exporting&&canExport&&<section className={s.panel+' '+s.noPrint}><h2>Export Report</h2><p>Current filtered {tab.toLowerCase()} report</p><label>Format<select value={format} onChange={e=>FM(e.target.value)}><option>CSV</option><option>PDF (Print)</option></select></label><div className={s.actions}><button onClick={()=>E(false)}>Cancel</button><button className={s.primary} onClick={()=>{if(format==='CSV')exportCsv('Course Reports '+tab,current);else window.print();E(false)}}>Download {format}</button></div></section>}</>}</main></div></div>}
