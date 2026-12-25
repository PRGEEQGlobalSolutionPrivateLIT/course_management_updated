'use client';
import {useState,useEffect} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {readSession,isAdmin,type Session} from '../course-management/config/access';
import {setupKey,getTenantType,getSyllabusCapabilities} from '../administration/registry';
import {load,save,permitted,type Data,type RecordRow} from '../foundation/store';
import Header from '../course-management/components/Header';
import Sidebar, {Asset} from '../course-management/components/Sidebar';
import nav from '../course-management/components/Sidebar.module.css';
import s from '../foundation/Foundation.module.css';
import a from './Academic.module.css';
import {groups,schema,titles,getTenantGroups,isAcademicTenant,getTenantLearningSources,learningPathSourceCollections,validateSchemaFields,uniqueFields,learningPathWorkspace,isLearningPathCollection,getLearningPathRecordView,getLearningPathRecordKind,getLearningPathReference,getLearningPathDisplayFields,type LearningPathCollection,type Field} from './schema';
import {pathConfig} from '../course-management/learning-paths/learningPathEngine';
import SharedWorkspace from './SharedWorkspace';
import QualityWorkspace from './QualityWorkspace';
import AdvancedWorkspace from './AdvancedWorkspace';
import CompletionWorkspace from './CompletionWorkspace';
import AcademicReadiness from './AcademicReadiness';
export default function Academic({mode="academic",embedded=false,initial="overview",allowed,setupOverride}:{mode?:"academic"|"quality"|"institution"|"course";embedded?:boolean;initial?:string;allowed?:string[];setupOverride?:any}={}){const router=useRouter();const [session,S]=useState<Session|null>(null),[data,D]=useState<Data>({}),[setup,U]=useState<any>({}),[tab,T]=useState(initial),[open,O]=useState<string[]>(['Institution Management']),[collapsed,C]=useState(false),[form,F]=useState<Record<string,string>>({}),[edit,E]=useState(''),[message,M]=useState(''),[search,Q]=useState(''),[logo,L]=useState(false);
useEffect(()=>{const v=readSession();if(!v?.institutionId){router.replace('/');return}S(v);D(load(v.institutionId));try{U(JSON.parse(localStorage.getItem(setupKey(v.institutionId))||'{}'))}catch{}const t=embedded?null:new URLSearchParams(location.search).get('tab');if(t&&['courses','offerings','review','overview','years','terms','programmes','specialisations','batches','sections','curricula','peos','pos','psos','measurements','attainment','courseFiles','syllabusWorkspace','learningPaths','learningPathItems','learningPathAssignments','evidence','criteria','evidenceMapping','improvements','reports'].includes(t)){T(t);O(["Institution Management"])}C(innerWidth<700)},[router]);
const [bulk,B]=useState<string[]>([]);const [bulkMode,BM]=useState(false);const currentSetup=setupOverride||setup;const id=session?.institutionId||'';const tenantType=id?getTenantType(id):'';const academic=isAcademicTenant(tenantType)||!tenantType;const admin=isAdmin(session);const can=(action:string)=>!!session&&admin&&permitted(id,session.role,session.email,mode==='quality'?'Accreditation & Quality':'Academic Management',action);const rows=(k:string):RecordRow[]=>k==='authorities'?currentSetup.authorityRecords||[]:k==='policies'?currentSetup.policies||[]:k==='units'?currentSetup.units||[]:k==='departments'?(currentSetup.units||[]).filter((u:RecordRow)=>['Department','Sub-department'].includes(u.kind)):k==='outcomes'?[...(data.pos||[]),...(data.psos||[])]:k==='faculty'?(data.users||[]).filter(r=>['Faculty','Trainer','Mentor','Instructor','Facilitator'].includes(r.role)&&r.status==='Active'):k==='students'?(data.users||[]).filter(r=>['Student','Learner','Employee','Participant','Beneficiary'].includes(r.role)&&r.status==='Active'):data[k]||[];
const name=(r:RecordRow):string=>r.name||r.code||r.email||[r.offering,r.student,r.mapping,r.term,r.section].filter(Boolean).map(v=>lookup(v)).join(' / ')||r.id;function lookup(v:string):string{for(const k of [...Object.keys(data),'units','authorities','policies']){const r=rows(k).find(x=>x.id===v);if(r)return r.name||r.code||r.email||v}return v||'—'}
const title=(k:string)=>k==='syllabusWorkspace'?'Syllabus Management':k==='readiness'?'Programme Readiness':k==='gaps'?'Metric Gap Analysis':k==='integration'?'Evidence Collection':schema[k]?.title||titles[k]||k;const cfg=isLearningPathCollection(tab)?undefined:schema[tab];const change=(k:string)=>{if((k==='overview'||isLearningPathCollection(k))&&id)D(load(id));T(k);F({});E('');M('');Q('');B([]);BM(false);};const options=(ref:string)=>{let list=rows(ref);if(ref==='policies'&&tab==='programmes')list=list.filter(r=>(!r.level||r.level===form.level)&&((bulkMode?bulk:[form.department]).every(dept=>policyMatches(r,dept))));if(ref==='syllabi')list=list.filter(r=>r.status==='Published');if(ref==='credits'&&tab==='programmes')list=list.filter(r=>r.policy===form.policy);return list};
function policyMatches(p:RecordRow,dept:string){let u=rows('units').find(r=>r.id===dept);let discipline='';const seen=new Set<string>();while(u&&!seen.has(u.id)){seen.add(u.id);discipline=discipline||u.discipline;u=rows('units').find(r=>r.id===u?.parent);}return (!p.discipline||p.discipline===discipline)&&(p.scope==='Institution'||seen.has(p.unitId));}
const outcomeTabs=['peos','pos','psos'];
 const approvalTabs=[...outcomeTabs,'batches','sections','cycles','metrics'];
 const outcomeStatus=(k:string,r:RecordRow)=>approvalTabs.includes(k)&&(!r.status||r.status==='Saved')?'Draft':r.status||'Saved';
 const bulkField=tab==='programmes'?'department':['curricula','peos','pos','batches','specialisations'].includes(tab)?'programme':tab==='sections'?'batch':'';
const bulkRef=bulkField==='department'?'departments':bulkField==='programme'?'programmes':'batches';
const bulkTargets=bulkField?rows(bulkRef).filter(r=>tab==='programmes'?(!form.level||((r.academicLevels as unknown as string[])||[]).includes(form.level)):true):[];
// A path is authored and published only in Courses > Learning Paths.
// Refresh when returning from that workspace or when another browser tab saves.
useEffect(()=>{
 if(!id||!isLearningPathCollection(tab))return;
 const refresh=()=>{
  const current=readSession();
  if(!current||current.institutionId!==id){router.replace('/');return;}
  D(load(id));
 };
 const visible=()=>{if(document.visibilityState==='visible')refresh();};
 const changed=(event:StorageEvent)=>{if(event.key===null||event.key==='neurolxp-foundation:'+id)refresh();};
 refresh();
 window.addEventListener('focus',refresh);
 window.addEventListener('storage',changed);
 document.addEventListener('visibilitychange',visible);
 return()=>{
  window.removeEventListener('focus',refresh);
  window.removeEventListener('storage',changed);
  document.removeEventListener('visibilitychange',visible);
 };
},[id,tab,router]);

function persist(next:Data){
 // Never overwrite a newly published/assigned path with stale academic state.
 const latest=load(id);
 const safe={...next};
 for(const key of learningPathWorkspace.collections){
  if(JSON.stringify(next[key]||[])!==JSON.stringify(data[key]||[])){
   throw Error('Learning path changes must be made in Courses > Learning Paths.');
  }
  if(latest[key]!==undefined)safe[key]=latest[key];
  else delete safe[key];
 }
 save(id,safe);D(safe);
}
function submit(e:React.FormEvent){e.preventDefault();if(isLearningPathCollection(tab)){M('Manage learning paths in Courses > Learning Paths.');return}if(!cfg||!can(edit?'edit':'create')||!embedded&&!currentSetup.complete)return;if(bulkMode&&(!bulk.length||bulk.some(v=>!bulkTargets.some(r=>r.id===v)))){M('Select valid target records');return}for(const f of cfg.fields){if(bulkMode&&f.key===bulkField)continue;const v=form[f.key]||'';if(!v.trim()&&!f.optional){M('Complete '+f.label);return}if(v&&f.ref&&!options(f.ref).some(r=>r.id===v||r.name===v)){M('Select valid '+f.label);return}if(v&&f.type==='number'&&(!Number.isFinite(+v)||+v<0||(['score'].includes(f.key)&&+v>100))){M('Invalid '+f.label);return}}if(!bulkMode){const errors=validateSchemaFields(tab,form);if(errors.length){M(errors[0]);return}}const keys=uniqueFields[tab];if(!bulkMode&&keys&&rows(tab).some(r=>r.id!==edit&&keys.every(k=>(r[k]||'').trim().toLowerCase()===(form[k]||'').trim().toLowerCase()))){M('Duplicate record');return}if(form.start&&form.end&&form.end<form.start){M('End date must follow start date');return}if(tab==='terms'){const y=rows('years').find(r=>r.id===form.year||r.name===form.year);if(!y||form.start<y.start||form.end>y.end){M('Term must be within academic year');return}}if(rows(tab).some(r=>r.id!==edit&&cfg.fields.every(f=>r[f.key]===form[f.key]))){M('Duplicate record');return}if(bulkMode&&!edit&&bulkField){const next=bulk.map(target=>{const t=bulkTargets.find(r=>r.id===target)!;return {...form,[bulkField]:target,...(tab==='programmes'?{name:form.name+' – '+name(t),code:form.code+'-'+(t.code||t.id)}:tab==='curricula'||tab==='batches'?{name:form.name+' – '+name(t)}:{}),id:crypto.randomUUID(),status:tab==='curricula'||approvalTabs.includes(tab)?'Draft':'Saved'} as RecordRow});if(next.some(r=>rows(tab).some(x=>cfg.fields.every(f=>x[f.key]===r[f.key])||(tab==='programmes'&&x.code===r.code)))){M('One or more target records already exist. No records saved.');return}persist({...data,[tab]:[...rows(tab),...next]});F({});B([]);M('Record saved successfully');return;}const record={...form,id:edit||crypto.randomUUID(),status:['frameworks','grades','transfers','curricula','evidence','cycles','metrics',...approvalTabs].includes(tab)?'Draft':form.status||'Saved'};persist({...data,[tab]:[...rows(tab).filter(r=>r.id!==edit),record]});F({});E('');M('Record saved successfully')}
function approve(k:string,r:RecordRow){if(isLearningPathCollection(k)){M('Manage learning path publication in Courses > Learning Paths.');return}const status=outcomeStatus(k,r);if(!can(approvalTabs.includes(k)&&status==='Draft'?'edit':'approve'))return;const next=status==='Draft'?'Submitted':status==='Submitted'?'Approved':status;if(next===status)return;persist({...data,[k]:rows(k).map(x=>x.id===r.id?{...x,status:next}:x),academicAudit:[...rows('academicAudit'),{id:crypto.randomUUID(),name:lookup(r.id),status:next,reference:r.id,date:new Date().toISOString(),actor:session!.email}]})}
const approved=(k:string)=>rows(k).filter(r=>r.status==='Approved');const courseFor=(off:string)=>{const o=rows('offerings').find(r=>r.id===off);return rows('curriculumCourses').find(r=>r.id===o?.mapping)?.course};const ledger=approved('grades').filter(r=>r.result==='Pass').map(r=>{const reg=rows('registrations').find(x=>x.id===r.registration);const course=rows('courses').find(x=>x.id===courseFor(reg?.offering||''));return {student:reg?.student||'',course:course?.id||'',credits:Number(course?.credits)||0,reference:r.id}});const uniqueLedger=ledger.filter((r,i)=>r.student&&r.course&&ledger.findIndex(x=>x.student===r.student&&x.course===r.course)===i);
if(!session)return <main className={s.loading}>Opening academic workspace…</main>;
const stats=[['Campuses',rows('units').filter(r=>r.kind==='Campus').length,'building','#2D4CC8'],['Departments',rows('departments').length,'building','#087D85'],['Programmes',rows('programmes').length,'graduation-cap','#67096E'],['Courses',rows('courses').length,'book','#2D4CC8'],['Faculty',rows('faculty').length,'user-multiple','#C05512'],['Students',rows('students').length,'user-multiple','#087D85'],['Approved results',approved('grades').length,'clipboard-check','#218252'],['Earned credits',uniqueLedger.reduce((n,r)=>n+r.credits,0),'award','#67096E'],['Verified evidence',approved('evidence').length,'clipboard-check','#C05512']];
const academicStats=[...stats.slice(0,3),['Curricula',rows('curricula').length,'book','#67096E'],['Credit frameworks',rows('credits').length,'award','#218252'],['Academic years',rows('years').length,'book','#2D4CC8'],['Academic terms',rows('terms').length,'book','#087D85'],['Batches',rows('batches').length,'user-multiple','#C05512'],['Sections',rows('sections').length,'user-multiple','#2D4CC8']];
const panels=!academic&&mode==='academic'?[['Overview','overview'],...getTenantGroups(tenantType).map(g=>[g[0],...g.slice(3)])]:mode==='course'?[['Overview','overview'],['Course Catalogue','courses'],['Syllabus Management','syllabusWorkspace','curriculumCourses'],['Course Content & Outcomes','objectives','cos','mapping'],['Reviews & Approvals','review'],['Course Offerings','offerings'],['Enrollment & Groups','registrations'],['Faculty Allocation','allocations'],['Schedules & Attendance','sessions'],['Evaluation & Results','grades'],['Academic Credits','ledger','transfers','eligibility','awardAudit'],['Outcome Attainment','attainment','measurements','mapping','directIndirect','programmeAttainment'],['Accreditation & Evidence','courseFiles','evidence','evidenceMapping','repository'],['Reports & Analytics','reports','reportBuilder']]:mode==='quality'?[['Overview','overview'],['Aggregation','aggregation','dataHub','metricConsolidation'],['Attainment','measurements','attainment','directIndirect','programmeAttainment'],['Course Files','courseFiles'],['Framework & Metrics','criteria','cycles','metrics','indicators','metricEngine'],['Evidence','evidence','evidenceMapping','integration','repository'],['Quality Review','gaps','history'],['Quality Improvement','improvements','actions'],['Reports','reports','reportBuilder']]:[['Overview','overview','readiness'],['Shared Configuration','shared','policies','history','versions','batchVersions'],['Credits','credits','creditRules','transfers','ledger','awardAudit'],['Programmes','years','terms','programmes','specialisations','batches','sections','academicLifecycle'],['Curriculum','curricula','courses','curriculumCourses','creditAudit','syllabusWorkspace'],['Learning Paths','learningPaths','learningPathItems','learningPathAssignments'],['Reports','reportBuilder'],['Programme Outcomes','peos','pos','psos']];
const planned=['contentStudio','templates','pathways','learningProgress','credentials','feedback','courseSettings'];
const panel=panels.find(p=>p.slice(1).includes(tab))||panels[0];
const content=<>{<div className={a.internalTabs}>{(embedded?allowed||[initial]:panels.map(p=>p[1])).map(k=><button type="button" key={k} className={(embedded?tab===k:panel[1]===k)?a.selected:''} onClick={()=>change(k)}>{embedded?title(k):panels.find(p=>p[1]===k)?.[0]}</button>)}</div>}{!embedded&&panel.length>2&&<div className={a.internalTabs}>{panel.slice(1).map(k=><button type="button" key={k} className={tab===k?a.selected:''} onClick={()=>change(k)}>{title(k)}</button>)}</div>}
{!can('view')?<section className={s.card}>Academic workspace currently restricted to institution administrators.</section>:isLearningPathCollection(tab)?<SharedLearningPathRecords key={tab} collection={tab} data={data} tenantType={tenantType||session.tenant} search={search} onSearch={Q} canOpen={permitted(id,session.role,session.email,'Course Management','view')}/>:mode==='course'&&planned.includes(tab)?<section className={s.card}><h2>{panel[0]}</h2><p>This workspace is planned; its dedicated functionality is not implemented in the current source.</p>{tab==='contentStudio'&&<Link href="/course-management/content/editor">Open existing Text Editor</Link>}</section>:(['awardAudit','programmeAttainment','metricConsolidation','batchVersions','academicLifecycle'].includes(tab))?<CompletionWorkspace key={tab} mode={tab} data={data} setup={currentSetup} persist={persist} can={can} actor={session.email}/>: (['versions','creditAudit','repository','metricEngine','directIndirect','actions','reportBuilder','dataHub'].includes(tab))?<AdvancedWorkspace key={tab} mode={tab} data={data} setup={currentSetup} persist={persist} can={can} actor={session.email}/>: (mode==='quality'&&['aggregation','attainment','integration','reports','gaps'].includes(tab))?<QualityWorkspace key={tab} mode={tab} data={data} setup={currentSetup} persist={persist} can={can}/>:tab==='syllabusWorkspace'?<SyllabusWorkspace institutionId={id} data={data} setup={currentSetup} persist={persist} can={can} actor={session.email}/>:tab==='readiness'?<AcademicReadiness data={data} setup={currentSetup} change={change}/>: (tab==='shared'||tab==='aggregation')?<SharedWorkspace mode={tab} data={data} setup={currentSetup} persist={persist} can={can}/>:tab==='overview'&&!academic&&mode==='academic'?<><div className={a.stats}>{getTenantGroups(tenantType).filter(g=>g[3]!=='institution'&&g[3]!=='reports').map(g=><article className={s.stat} key={g[0]}><Asset name={g[1]}/><h2>{g.slice(3).reduce((n,k)=>n+rows(k).length,0)}</h2><small>{g[0]}</small></article>)}</div><section className={s.card}><h2>Quick Actions</h2><div className={a.quick}>{getTenantGroups(tenantType).filter(g=>g[3]!=='institution').map(g=><button key={g[0]} onClick={()=>change(g[3])}><Asset name={g[1]}/>{g[0]}</button>)}</div></section></>:tab==='overview'?<><div className={a.stats}>{(mode==='academic'?academicStats:mode==='quality'?stats.filter(r=>["Verified evidence","Approved results"].includes(String(r[0]))):stats).map(([n,v,i,c])=><article className={s.stat} key={n}><span style={{color:String(c)}}><Asset name={String(i)}/></span><h2 style={{color:String(c)}}>{v}</h2><small>{n}</small></article>)}</div><div className={s.dashboardGrid}><section className={s.card}><h2>Academic Foundation Readiness</h2>{([['Institution Setup',!!currentSetup.complete],['Regulatory Frameworks',!!approved('frameworks').length],['Credit Frameworks',!!rows('credits').length],['Academic Structure',!!rows('years').length&&!!rows('terms').length],['Programme Configuration',!!rows('programmes').length],['Curriculum & Schemes',!!approved('curricula').length],...(mode==='academic'?[['Academic Policies',!!rows('policies').length]]:[['Outcome Mapping',!!rows('mapping').length],['Accreditation Evidence',!!approved('evidence').length]])]).map(([n,v])=><div className={s.readiness} key={String(n)}><div><span>{n}</span><strong>{v?'Configured':'Pending'}</strong></div><div className={s.track}><span style={{width:v?'100%':'0%'}}/></div></div>)}{(mode==='academic'?[...outcomeTabs,'batches','sections']:outcomeTabs).map(k=>{const records=rows(k);const total=records.length;const verified=records.filter(r=>r.status==='Approved').length;const submitted=records.filter(r=>r.status==='Submitted').length;const drafts=total-verified-submitted;return <div className={s.readiness} key={k}><div><span>{k==='peos'?'Programme Educational Objectives (PEOs)':k==='pos'?'Programme Outcomes (POs)':k==='psos'?'Programme Specific Outcomes (PSOs)':k==='batches'?'Batches':'Sections'}</span><strong>{!total?'Pending':verified===total?'Configured':submitted?'In review':'Saved / In progress'}</strong></div><small>{total} saved · {drafts} draft · {submitted} submitted · {verified} approved</small><div className={s.track}><span style={{width:(total?verified/total*100:0)+'%'}}/></div></div>})}</section><section className={s.card}><h2>Quick Actions</h2><div className={a.quick}>{(mode==='course'?['courses','mapping','offerings','allocations','grades','ledger']:mode==='quality'?['attainment','courseFiles','evidence','improvements','reports']:mode==='academic'?['programmes','curricula','credits','pos','years','batches','sections']:['programmes','curricula','pos','batches']).map(k=><button key={k} onClick={()=>change(k)}><Asset name="book"/>{title(k)}</button>)}</div></section></div></>:tab==='institution'?<section className={s.card}><h2>Institution Foundation</h2><p>{setup.complete?'Completed':'Pending'}</p><Link href="/course-management/institution-setup?edit=1">Open existing six-step Institution Setup →</Link>{rows('units').map(r=><p key={r.id}>{r.kind} · {r.name}</p>)}</section>:cfg?<><section className={s.card}><h2 className={s.sectionTitle}><Asset name="clipboard-check"/>{edit?'Edit':'Add'} {cfg.title}</h2>{!embedded&&!currentSetup.complete?<p>Complete Institution Setup before adding academic records.</p>:<form onSubmit={submit} noValidate={embedded}>{bulkField&&!edit&&<div className={a.bulkPanel}><label className={a.bulkToggle}><input type="checkbox" checked={bulkMode} onChange={e=>{BM(e.target.checked);B([]);F({});M('')}}/> Apply common configuration to multiple {bulkRef}</label>{bulkMode&&<><p>Enter common details once. Select matching targets below.</p><div className={a.bulkActions}><button type="button" onClick={()=>{B(bulkTargets.map(r=>r.id));F(o=>({...o,policy:'',credit:''}))}}>Select all</button><button type="button" onClick={()=>B([])}>Clear selection</button><strong>{bulk.length} selected</strong></div><div className={a.bulkTargets}>{bulkTargets.map(r=><label key={r.id}><input type="checkbox" checked={bulk.includes(r.id)} onChange={e=>{B(v=>e.target.checked?[...v,r.id]:v.filter(x=>x!==r.id));if(tab==='programmes')F(o=>({...o,policy:'',credit:''}))}}/>{name(r)}</label>)}</div></>}</div>}<div className={s.grid}>{cfg.fields.filter(f=>!bulkMode||f.key!==bulkField).map(f=><label key={f.key}>{f.label}{f.ref||f.options?<select required={!f.optional} value={form[f.key]||''} onChange={e=>F(o=>({...o,[f.key]:e.target.value,...(f.key==='department'||f.key==='level'?{policy:'',credit:''}:f.key==='policy'?{credit:''}:{})}))}><option value="">Select {f.label}</option>{f.ref?options(f.ref).map(r=><option key={r.id} value={r.id}>{name(r)}</option>):f.options?.map(v=><option key={v}>{v}</option>)}</select>:<input required={!f.optional} type={f.type||'text'} min={f.type==='number'?0:undefined} step={f.type==='number'?'any':undefined} value={form[f.key]||''} onChange={e=>F(o=>({...o,[f.key]:e.target.value}))}/>}</label>)}</div><div className={s.buttons}><button type="button" onClick={()=>{F({});E('');M('')}}>Clear</button><button type="submit" className={s.primary} disabled={!can(edit?'edit':'create')}>{bulkMode?`Create ${bulk.length} records`:"Save record"}</button></div></form>}</section>{message&&<p role="status" className={`${s.message} ${embedded?(message==='Record saved successfully'?a.success:a.error):''}`}>{message}</p>}<section className={s.card}><h2>{cfg.title} · {rows(tab).length}</h2><input placeholder="Search records" value={search} onChange={e=>Q(e.target.value)}/><div className={s.table}><table><thead><tr>{cfg.fields.map(f=><th key={f.key}>{f.label}</th>)}<th>Status</th><th>Actions</th></tr></thead><tbody>{rows(tab).filter(r=>Object.values(r).join(' ').toLowerCase().includes(search.toLowerCase())).map(r=><tr key={r.id}>{cfg.fields.map(f=><td key={f.key}>{f.ref?lookup(r[f.key]):r[f.key]}</td>)}<td>{outcomeStatus(tab,r)}</td><td>{r.status!=='Approved'&&(!approvalTabs.includes(tab)||outcomeStatus(tab,r)==='Draft')&&can('edit')&&<button onClick={()=>{BM(false);B([]);F(r);E(r.id)}}>Edit</button>} {['Draft','Submitted'].includes(outcomeStatus(tab,r))&&(!approvalTabs.includes(tab)||can(outcomeStatus(tab,r)==='Draft'?'edit':'approve'))&&<button onClick={()=>approve(tab,r)}>{outcomeStatus(tab,r)==='Draft'?'Submit':'Approve'}</button>}</td></tr>)}</tbody></table>{!rows(tab).length&&<p>No records yet.</p>}</div></section></>:<section className={s.card}><h2>{title(tab)}</h2>{tab==='authorities'||tab==='policies'?<>{rows(tab).map(r=><article className={a.record} key={r.id}><strong>{r.name}</strong><p>{r.kind||r.pattern} · {r.reference||r.level}</p></article>)}<Link href="/course-management/institution-setup?edit=1">Manage inherited records →</Link></>:tab==='review'?['frameworks','curricula','grades','transfers','evidence'].flatMap(k=>rows(k).filter(r=>['Draft','Submitted'].includes(r.status)).map(r=><article className={a.record} key={r.id}>{title(k)} · {name(r)} · {r.status} <button onClick={()=>approve(k,r)}>{r.status==='Draft'?'Submit':'Approve'}</button></article>)):tab==='history'?rows('academicAudit').map(r=><p key={r.id}>{r.name} · {r.status} · {r.date} · {r.actor}</p>):tab==='ledger'||tab==='eligibility'?<>{rows('students').map(r=>{const earned=uniqueLedger.filter(x=>x.student===r.id).reduce((n,x)=>n+x.credits,0);const transfer=approved('transfers').filter(x=>x.student===r.id).reduce((n,x)=>n+Number(x.credits),0);return <article className={a.record} key={r.id}><strong>{r.name}</strong><p>Earned: {earned} · Approved transfer: {transfer}</p><small>Final eligibility requires curriculum-specific award audit.</small></article>})}</>:tab==='attainment'?<>{rows('offerings').map(o=><article className={a.record} key={o.id}><strong>{name(o)}</strong>{rows('outcomes').map(p=>{const m=rows('mapping').filter(x=>x.outcome===p.id);let sum=0,w=0;m.forEach(x=>{const scores=rows('measurements').filter(y=>y.offering===o.id&&y.co===x.co);if(scores.length){sum+=scores.reduce((n,y)=>n+Number(y.score),0)/scores.length*Number(x.strength);w+=Number(x.strength)}});return <p key={p.id}>{p.code}: {w?(sum/w).toFixed(2)+'%':'No evidence'}</p>})}</article>)}<small>Illustrative weighted mapping calculation; not an approved institutional formula.</small></>:tab==='courseFiles'?rows('offerings').map(o=><article className={a.record} key={o.id}><strong>{name(o)}</strong>{rows('evidence').filter(r=>r.offering===o.id).map(r=><p key={r.id}>{r.category} · {r.name} · {r.status}</p>)}</article>):tab==='reports'?<>{stats.map(([n,v])=><p key={n}>{n}: {v}</p>)}<button onClick={()=>{const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='academic-records.json';link.click();URL.revokeObjectURL(url)}}>Export academic records</button></>:null}</section>}</>;if(embedded)return <div className={a.embedded}>{content}</div>;return <div className={s.shell}><Sidebar collapsed={collapsed} moduleView active={panel[1]} courseView={mode==='course'} onToggle={()=>C(v=>!v)} onNavigate={change} onLogout={()=>{sessionStorage.removeItem('neurolxp-course-session');router.replace('/')}}/><div className={s.workspace}><Header institution={session.institution||""} onToggle={()=>C(!collapsed)} onLogout={()=>{sessionStorage.removeItem("neurolxp-course-session");router.replace("/")}}/><main className={s.main}><small>Home / Institution Management</small><h1>{mode==='institution'?"Institution Management Dashboard":mode==='quality'?"Accreditation Management":mode==='course'?"Course Management":"Academic Management"}</h1><p>{session.institution}</p>{mode==='institution'&&<section className={s.card}><h2>{currentSetup.complete?"Institution setup completed":"Institution setup pending"}</h2><p>{currentSetup.complete?"Your academic foundation is ready. Manage configuration without repeating setup.":"Complete the six-step setup to activate your institution."}</p><div className={a.quick}><Link href={currentSetup.complete?"/course-management/institution-setup?edit=1":"/course-management/institution-setup"}>{currentSetup.complete?"Review / edit setup":"Continue setup"}</Link><Link href="/academic-management">Academic Management</Link><Link href="/accreditation-management">Accreditation Management</Link><Link href="/course-management">Course Management</Link></div></section>}{content}</main></div></div>}


// Read-only institutional view of records written by the existing delivery
// workspace. Legacy records are retained for review; the local view never
// silently converts titles into IDs, creates registrations, or changes status.
function sharedLearningPathRows(
 data:Data,
 collection:LearningPathCollection,
 tenantType:string
):RecordRow[]{
 const config=pathConfig(tenantType);
 const roots=data.learningPaths||[];
 const sourceTenant=({
  academic:'University',corporate:'Corporate',government:'Government',
  ngo:'NGO',academy:'Skill Academy',bootcamp:'Bootcamp',general:tenantType
 } as const)[config.mode];
 const allowedSources=getTenantLearningSources(sourceTenant);
 const isRootVisible=(r:RecordRow)=>{
  // A configured delivery mode belongs to that mode only.
  if(r.mode)return r.mode===config.mode;
  // Keep same-tenant legacy records with a missing/unknown source for
  // reconciliation, but hide explicitly different tenant frameworks.
  const source=r.sourceType||'';
  return !source||allowedSources.includes(source)||
    !Object.keys(learningPathSourceCollections).includes(source);
 };
 if(collection==='learningPaths')return roots.filter(isRootVisible);
 return (data[collection]||[]).filter(r=>{
  const references=[r.path,r.learningPathId].filter(Boolean);
  const parents=roots.filter(p=>references.includes(p.id));
  // If a parent is from another tenant mode, do not display that child's
  // curriculum or learner details. Orphaned local rows remain reviewable.
  return parents.every(isRootVisible);
 });
}

function SharedLearningPathRecords({
 collection,data,tenantType,search,onSearch,canOpen
}:{
 collection:LearningPathCollection;data:Data;tenantType:string;
 search:string;onSearch:(value:string)=>void;canOpen:boolean;
}){
 const router=useRouter();
 const config=pathConfig(tenantType);
 const academic=config.mode==='academic';
 const records=sharedLearningPathRows(data,collection,tenantType);
 const rootRecords=data.learningPaths||[];
 const resolve=(key:string,id:string)=>{
  if(!id)return '';
  const row=(data[key]||[]).find(r=>r.id===id);
  return row?.name||row?.code||row?.email||id;
 };
 const origin=(r:RecordRow)=>{
  const kind=getLearningPathRecordKind(collection,r);
  if(kind==='conflict')return 'Needs reconciliation';
  if(collection==='learningPaths')return kind==='delivery'?'Course Management':'Legacy record';
  const parent=rootRecords.find(p=>p.id===getLearningPathReference(r));
  if(!parent||getLearningPathRecordKind('learningPaths',parent)!==kind)return 'Needs reconciliation';
  if(collection==='learningPathAssignments'&&kind==='delivery'&&r.pathVersion!==parent.version)return 'Needs reconciliation';
  return kind==='delivery'?'Course Management':'Legacy record';
 };
 const rows=records.map(record=>{
  const view=getLearningPathRecordView(collection,record);
  return {...view,id:record.id,recordSource:origin(record)} as RecordRow;
 });
 const fields=getLearningPathDisplayFields(collection);
 // Use the same tenant-specific stage/target labels as the delivery engine.
 // Avoid exposing academic-only columns for corporate/training tenants.
 let columns:Field[];
 if(collection==='learningPaths'){
  columns=fields.filter(f=>!['programmeId','curriculum','curriculumVersion','sourceId'].includes(f.key)||academic&&f.key!=='sourceId');
  if(!academic)columns.splice(4,0,{key:'target',label:config.target});
 }else if(collection==='learningPathItems'){
  columns=fields.filter(f=>academic||f.key!=='syllabusVersion').map(f=>
   f.key==='stage'?{...f,label:config.stage}:f
  );
  if(academic)columns.push({key:'curriculumVersion',label:'Curriculum version',optional:true});
 }else{
  columns=fields.map(f=>f.key==='learnerId'?{...f,ref:'users'}:f);
 }
 // Keep version/authority fields visible for traceability. Hide optional
 // legacy columns that are empty across the current collection.
 const alwaysVisible=new Set(['curriculumVersion','courseVersion','syllabusVersion','pathVersion','authority','target','stage','assignedAt']);
 columns=columns.filter(f=>!f.optional||alwaysVisible.has(f.key)||rows.some(r=>!!r[f.key]));
 const cell=(r:RecordRow,f:Field):string=>{
  if(f.key==='learningPathId'){
   const parent=rootRecords.find(p=>p.id===getLearningPathReference(r));
   return parent?(parent.name||parent.code||parent.id)+(parent.version?' · v'+parent.version:''):r.learningPathId||'—';
  }
  if(f.key==='target'){
   if(r.target)return r.target;
   const sourceKey=learningPathSourceCollections[r.sourceType];
   return (sourceKey?resolve(sourceKey,r.sourceId):r.sourceId)||'—';
  }
  if(f.key==='referenceId'&&r.recordKind==='delivery'){
   return r.courseName||resolve('courses',r.course)||'Not selected';
  }
  if(f.key==='prerequisite')return resolve('learningPathItems',r[f.key])||'—';
  if(f.key==='learnerId')return resolve('users',r[f.key])||'—';
  return (f.ref?resolve(f.ref,r[f.key]):r[f.key])||'—';
 };
 const query=search.trim().toLowerCase();
 const filtered=rows.filter(r=>!query||[
  ...Object.values(r),...columns.map(f=>cell(r,f))
 ].join(' ').toLowerCase().includes(query));
 const legacyCount=rows.filter(r=>r.recordSource!=='Course Management').length;
 return <section className={s.card}>
  <h2>{schema[collection].title} · {rows.length}</h2>
  <p>Shared records from Courses → Learning Paths. Create, revise, publish and assign in that workspace.</p>
  {canOpen?<div className={s.buttons}><button type="button" className={s.primary} onClick={()=>router.push(learningPathWorkspace.route)}>Open Learning Paths</button></div>:<p>Course Management access is required to manage learning paths.</p>}
  {legacyCount>0&&<p>{legacyCount} legacy or unresolved {legacyCount===1?'record':'records'} retained for review. These are not automatically migrated into learner delivery.</p>}
  <input aria-label="Search learning path records" placeholder="Search records" value={search} onChange={e=>onSearch(e.target.value)}/>
  <div className={s.table}>
   <table>
    <thead><tr>{columns.map(f=><th key={f.key}>{f.label}</th>)}<th>Status</th><th>Record source</th></tr></thead>
    <tbody>{filtered.map(r=><tr key={r.id}>{columns.map(f=><td key={f.key}>{cell(r,f)}</td>)}<td>{r.status||'Saved'}</td><td>{r.recordSource}</td></tr>)}</tbody>
   </table>
   {!filtered.length&&<p>{rows.length?'No matching records.':'No records yet.'}</p>}
  </div>
 </section>;
}

type SyllabusUnit={id:string;name:string;topics:string;hours:string;outcomes:string;resources:string};
function SyllabusWorkspace({institutionId,data,setup,persist,can,actor}:{institutionId:string;data:Data;setup:any;persist:(d:Data)=>void;can:(action:string)=>boolean;actor:string}){
 const records=data.syllabi||[], mappings=data.curriculumCourses||[], courses=data.courses||[], curricula=data.curricula||[], programmes=data.programmes||[];
 const [mapping,SM]=useState(''),[owner,SO]=useState(''),[award,SA]=useState(''),[source,SS]=useState('Official import'),[reference,SR]=useState(''),[version,SV]=useState('1'),[effective,SE]=useState(''),[assessment,SAS]=useState(''),[units,SU]=useState<SyllabusUnit[]>([]),[editing,ED]=useState(''),[parent,SP]=useState(''),[message,MSG]=useState('');
 const authorities:RecordRow[]=setup.authorityRecords||[];
 const active=(r:RecordRow)=>r.status==='Approved'&&!!r.effective&&r.effective<=effective&&(!r.until||r.until>=effective);
 const link=mappings.find(r=>r.id===mapping), curriculum=curricula.find(r=>r.id===link?.curriculum), programme=programmes.find(r=>r.id===curriculum?.programme);
 
 const capabilities=getSyllabusCapabilities(institutionId,programme?.id);const authorAllowed=capabilities.canCreate;
 const clear=()=>{SM('');SO('');SA('');SS('Official import');SR('');SV('1');SE('');SAS('');SU([]);ED('');SP('')};
 const parse=(r:RecordRow):SyllabusUnit[]=>{try{return JSON.parse(r.units||'[]')}catch{return []}};
 function open(r:RecordRow,revise=false){SM(r.mapping);SO(r.owner);SA(r.awarding);SS(r.source);SR(r.reference);SV(revise?'':r.version);SE(r.effective);SAS(r.assessment);SU(parse(r));ED(revise?'':r.id);SP(revise?r.id:r.previous||'');MSG('')}
 function saveDraft(e:React.FormEvent){e.preventDefault();if(!can(editing?'edit':'create'))return; if(editing&&!records.some(r=>r.id===editing&&r.status==='Draft'))return;
 if(!['Author','Official import'].includes(source)||!link||!['Approved','Published'].includes(curriculum?.status||'')||!programme||!version.trim()||!effective||!reference.trim()||!assessment.trim()||!units.length||units.some(u=>!u.name.trim()||!u.topics.trim()||!u.outcomes.trim()||!Number.isFinite(+u.hours)||+u.hours<=0)){MSG('Select an approved curriculum course and complete all syllabus details and units.');return}
 if(!authorities.some(r=>r.id===owner&&r.kind==='Syllabus authority'&&active(r))||!authorities.some(r=>r.id===award&&r.kind==='Awarding body'&&active(r))){MSG('Select approved, effective syllabus and awarding authorities.');return}
 if(source==='Official import'&&!capabilities.canImport){MSG(capabilities.reason||'Official import is not permitted for this programme.');return}if(source==='Author'&&!authorAllowed){MSG('This institution must import its official syllabus rather than author it.');return}
 if(source==='Author'&&authorities.find(r=>r.id===owner)?.name!==setup.values?.name){MSG('Authoring requires the institution itself as syllabus authority.');return}
 if(records.some(r=>r.id!==editing&&r.mapping===mapping&&r.version.trim().toLowerCase()===version.trim().toLowerCase())){MSG('This syllabus version already exists.');return}
 const record:RecordRow={id:editing||crypto.randomUUID(),name:courseName(mapping),code:link.course,programme:programme.id,curriculum:curriculum!.id,course:link.course,mapping,owner,authority:owner,awarding:award,awardingBody:award,source,sourceType:source==='Author'?'Institution authored':'External authority import',reference,version:version.trim(),effective,assessment,units:JSON.stringify(units),previous:parent,status:'Draft',actor};persist({...data,syllabi:[...records.filter(r=>r.id!==editing),record]});clear();MSG('Syllabus draft saved.');}
 function transition(r:RecordRow){const next=r.status==='Draft'?'Submitted':r.status==='Submitted'?'Approved':r.status==='Approved'?'Published':'';if(!next||!can(next==='Submitted'?'edit':next==='Approved'?'approve':'publish'))return;persist({...data,syllabi:records.map(x=>x.id===r.id?{...x,status:next}:x),academicAudit:[...(data.academicAudit||[]),{id:crypto.randomUUID(),name:'Syllabus '+r.version,reference:r.id,status:next,actor,date:new Date().toISOString()}]});MSG('Syllabus '+next.toLowerCase()+'.')}
 const field=(label:string,value:string,set:(v:string)=>void,type='text')=><label>{label}<input type={type} value={value} onChange={e=>set(e.target.value)}/></label>;
 const courseName=(id:string)=>{const m=mappings.find(x=>x.id===id);return (curricula.find(x=>x.id===m?.curriculum)?.name||'')+' / '+(courses.find(x=>x.id===m?.course)?.name||id)};
 return <><section className={s.card}><h2>Syllabus Management</h2><p>Maintain official syllabus versions independently of digital course content. Published versions are retained when revised.</p><form onSubmit={saveDraft}><div className={s.grid}><label>Curriculum course<select value={mapping} onChange={e=>{SM(e.target.value);SS('');SO('');SA('')}}><option value="">Select course</option>{mappings.filter(m=>curricula.some(c=>c.id===m.curriculum&&['Approved','Published'].includes(c.status))).map(m=><option key={m.id} value={m.id}>{courseName(m.id)}</option>)}</select></label><label>Source<select value={source} onChange={e=>SS(e.target.value)}><option value="">Select source</option>{authorAllowed&&<option>Author</option>}{capabilities.canImport&&<option>Official import</option>}</select></label>{field('Version',version,SV)}{field('Effective date',effective,SE,'date')}<label>Syllabus authority<select value={owner} onChange={e=>SO(e.target.value)}><option value="">Select authority</option>{authorities.filter(r=>r.kind==='Syllabus authority').map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label><label>Awarding body<select value={award} onChange={e=>SA(e.target.value)}><option value="">Select awarding body</option>{authorities.filter(r=>r.kind==='Awarding body').map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>{field('Official document reference',reference,SR)}{field('Assessment scheme',assessment,SAS)}</div><h3>Units and topics</h3>{units.map((u,index)=><article className={a.record} key={u.id}><h3>Unit {index+1}</h3><div className={s.grid}>{([['name','Unit title'],['topics','Topics (one per line)'],['hours','Contact hours'],['outcomes','Learning outcomes'],['resources','Resources']] as const).map(([k,label])=><label key={k}>{label}{k==='topics'||k==='outcomes'?<textarea value={u[k]} onChange={e=>SU(old=>old.map(x=>x.id===u.id?{...x,[k]:e.target.value}:x))}/>:<input type={k==='hours'?'number':'text'} value={u[k]} onChange={e=>SU(old=>old.map(x=>x.id===u.id?{...x,[k]:e.target.value}:x))}/>}</label>)}</div><button type="button" onClick={()=>SU(old=>old.filter(x=>x.id!==u.id))}>Remove unit</button></article>)}<div className={s.buttons}><button type="button" onClick={()=>SU(old=>[...old,{id:crypto.randomUUID(),name:'',topics:'',hours:'',outcomes:'',resources:''}])}>Add unit</button><button type="button" onClick={clear}>Clear</button><button type="submit" disabled={!can(editing?'edit':'create')}>Save draft</button></div></form>{message&&<p role="status">{message}</p>}</section><section className={s.card}><h2>Syllabus versions</h2>{records.map(r=><article className={a.record} key={r.id}><strong>{courseName(r.mapping)} · v{r.version} · {r.status}</strong><p>{r.source} · {r.effective} · {r.reference}</p><details><summary>View syllabus</summary>{parse(r).map(u=><div key={u.id}><h3>{u.name} · {u.hours} hours</h3><p style={{whiteSpace:'pre-wrap'}}>{u.topics}</p><p>{u.outcomes}</p><p>{u.resources}</p></div>)}<p>Assessment: {r.assessment}</p></details>{r.status==='Draft'&&can('edit')&&<button onClick={()=>open(r)}>Edit</button>}{r.status==='Published'&&can('create')&&<button onClick={()=>open(r,true)}>Create revision</button>}{((r.status==='Draft'&&can('edit'))||(r.status==='Submitted'&&can('approve'))||(r.status==='Approved'&&can('publish')))&&<button onClick={()=>transition(r)}>{r.status==='Draft'?'Submit':r.status==='Submitted'?'Approve':'Publish'}</button>}</article>)}{!records.length&&<p>No syllabus versions saved.</p>}</section></>;
}
