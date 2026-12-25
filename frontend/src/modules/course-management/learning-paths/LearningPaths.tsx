'use client';

import {useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import Header from '../components/Header';
import Sidebar,{Asset} from '../components/Sidebar';
import {readSession,isAdmin} from '../config/access';
import {registry,setupKey} from '../../administration/registry';
import {load,save,permitted,type Data,type RecordRow} from '../../foundation/store';
import {getLearningPathRecordKind,getLearningPathReference,getLearningPathLearnerReference,getTenantLearningSources,learningPathSourceCollections} from '../../academic-management/schema';
import shell from '../../foundation/Foundation.module.css';
import s from './LearningPaths.module.css';
import {
 activeLearner,academicSchemes,archivePath,assignPath,assignmentIssue,assignmentReviews,audienceValues,
 batchIssue,courseChoices,generateAcademicItems,generateTrainingItems,label,learnerBatch,learnerPaths,learnerRole,
 newPath,newTrainingItem,normalizeItems,pathAssignments,pathAssignmentState,hasUnresolvedPathItems,pathConfig,pathItems,pathProgress,
 pathsFor,publishPath,readProgress,reconcilePathAssignment,recoverDeliveryPath,pathNeedsDeliveryRecovery,revisePath,row,rows,savePath,selectCourse,livePathAssignment,
 type AssignmentReview,type PathConfig
} from './learningPathEngine';

type Session=NonNullable<ReturnType<typeof readSession>>;
const myCourses='/course-management/learner?view=My%20Courses';
const academicPathRecords='/academic-management?tab=learningPaths';
const sequenceName=(v:string)=>({stage:'Required courses by stage',sequential:'Sequential progression',flexible:'Flexible progression'} as Record<string,string>)[v]||v||'—';
const statusOptions=['All','Draft','Published','Retained','Archived'];
const lower=(v:string|undefined)=>(v||'').trim().toLowerCase();
const visibleRecord=(r:RecordRow)=>!['deleted','inactive','withdrawn','revoked','archived','rejected'].includes(lower(r.status));
const lookupLabel=(d:Data,k:string,id:string)=>label(row(d,k,id))||id||'—';
function tenantType(session:Session){
 try{
  const r=registry(),institution=r.institutions.find(i=>i.id===session.institutionId);
  return r.tenants.find(t=>t.id===institution?.tenantId)?.type||session.tenant;
 }catch{return session.tenant;}
}
function currentUser(data:Data,session:Session){
 const list=rows(data,'users').filter(activeLearner);
 if(session.userId)return list.find(u=>u.id===session.userId&&lower(u.email)===lower(session.email));
 const matches=list.filter(u=>!!session.email&&lower(u.email)===lower(session.email));
 return matches.length===1?matches[0]:undefined;
}
const sameSession=(s:Session)=>{
 const v=readSession();
 return !!v&&v.institutionId===s.institutionId&&v.role===s.role&&lower(v.email)===lower(s.email)&&(!s.userId||v.userId===s.userId);
};
const audienceName=(key:string)=>({jobRole:'Job role',unit:'Organisation unit',unitId:'Organisation unit',skillLevel:'Skill level'} as Record<string,string>)[key]||key.charAt(0).toUpperCase()+key.slice(1);
// Only institution-scoped records for this tenant's path framework are shown.
// Legacy paths remain separate historical records; a matching title is not an ID.
function reviewPaths(data:Data,config:PathConfig){
 const sourceTenant=({academic:'University',corporate:'Corporate',government:'Government',ngo:'NGO',academy:'Skill Academy',bootcamp:'Bootcamp',general:''} as const)[config.mode];
 const sources=getTenantLearningSources(sourceTenant);
 return rows(data,'learningPaths').filter(p=>{
  if(getLearningPathRecordKind('learningPaths',p)==='delivery')return false;
  if(p.mode)return p.mode===config.mode;
  return !p.sourceType||sources.includes(p.sourceType)||!Object.keys(learningPathSourceCollections).includes(p.sourceType);
 });
}
function reviewReason(p:RecordRow){
 return getLearningPathRecordKind('learningPaths',p)==='conflict'
  ?'Conflicting programme or delivery references.'
  :'Historical path without verified delivery course versions.';
}
function Badge({status}:{status:string}){return <span className={s.badge} data-status={status}>{status}</span>}
function ProgressBar({value}:{value:number}){return <div className={s.progressLine}><progress value={value} max={100} aria-label="Learning progress"/><strong>{value}%</strong></div>}
function CourseVersions({item,academic}:{item:RecordRow;academic:boolean}){
 return <div className={s.versions}><small>Digital course {item.courseVersion?'v'+item.courseVersion:'not selected'}</small>{academic&&<><small>Curriculum {item.curriculumVersion||'—'}</small><small>Official syllabus {item.syllabusVersion?'v'+item.syllabusVersion:'Not linked'}</small>{item.syllabusAuthority&&<small>{item.syllabusAuthority}</small>}</>}</div>;
}
function LearnerProgressView({data,path,student,institution,config,learnerView=false}:{data:Data;path:RecordRow;student:RecordRow;institution:string;config:PathConfig;learnerView?:boolean}){
 const progress=pathProgress(data,path,student.id,readProgress(institution,student.id));
 return <section className={s.panel}>
  <div className={s.heading}><div><h2>{learnerView?'Your progression':'Learner progression'}</h2><p>{label(student)} · {progress.completed} of {progress.required} required courses completed</p></div><Badge status={progress.finished?'Completed':'In progress'}/></div>
  <ProgressBar value={progress.percent}/>
  {progress.next&&<div className={s.next}><div><small>Next available course</small><strong>{progress.next.item.courseName||label(progress.next.course)}</strong><small>{progress.next.offering?.name||progress.next.offering?.code||'Allocated offering'} · v{progress.next.item.courseVersion}</small></div>{learnerView&&<Link className={s.button} href={myCourses}>Open My Courses</Link>}</div>}
  {!progress.items.length?<p className={s.empty}>No courses in this path version.</p>:<div className={s.timeline}>{progress.items.map((state,index)=><article key={state.item.id} className={s.timelineItem}><div className={s.marker} data-completed={state.percent===100}>{state.percent===100?'✓':index+1}</div><div className={s.timelineBody}><div className={s.itemHeader}><div><small>{config.stage} {state.item.stage} · {state.item.required==='Yes'?'Required':'Optional'}</small><h3>{state.item.courseName||label(state.course)||state.item.subjectName||'Course unavailable'}</h3></div><Badge status={state.status}/></div><CourseVersions item={state.item} academic={config.mode==='academic'}/><ProgressBar value={state.percent}/>{state.reason&&<p>{state.reason}</p>}{state.offering&&<small>Offering: {state.offering.name||state.offering.code||state.offering.id}</small>}</div></article>)}</div>}
  <p className={s.helper}>Progress uses the assigned course offerings and their saved topic completion. Path sequence recommends the next course; offering-level prerequisites and access controls remain enforced in Learner Delivery.</p>
 </section>;
}

function AssignmentReviewPanel({reviews,data,config,canRepair,onRepair}:{reviews:AssignmentReview[];data:Data;config:PathConfig;canRepair:boolean;onRepair:(assignment:string,target:string,learner:string,note:string)=>void}){
 const [selectedLearners,setSelectedLearners]=useState<Record<string,string>>({});
 const [choices,setChoices]=useState<Record<string,string>>({});
 const [notes,setNotes]=useState<Record<string,string>>({});
 const ids=new Set(reviews.map(r=>r.assignment.id));
 const resolved=assignmentReviews(data,config.mode,selectedLearners).filter(r=>ids.has(r.assignment.id));
 if(!resolved.length)return null;
 return <section className={s.panel}>
  <div className={s.heading}><div><h2>Assignments requiring review</h2><p>Verify the original learner account and delivery path version.</p></div><span className={s.count}>{resolved.length} records</span></div>
  <p className={s.helper}>Historical assignments, course registrations and progress remain unchanged. A correction never transfers progress between different learner IDs.</p>
  {!canRepair&&<p className={s.helper}>An institution administrator with edit and approval permissions must confirm the correction.</p>}
  <div className={s.courseEditorList}>{resolved.map(r=>{
   const a=r.assignment,chosen=r.options.find(p=>p.id===choices[a.id]),note=notes[a.id]||'';
   const refs=[...new Set([a.learner,a.learnerId].filter(Boolean))];
   return <article className={s.item} key={a.id}>
    <div className={s.itemHeader}><div><h3>{r.source?.name||'Path requires review'}</h3><small>Original assignment · v{a.pathVersion||r.source?.version||'Not pinned'} · {a.status||'Unspecified'}</small></div><Badge status="Needs review"/></div>
    <div className={s.fields}>
     <div className={s.staticField}><small>Stored learner references</small><strong>{refs.join(' / ')||'Not recorded'}</strong>{r.learner?.email&&<small>{r.learner.email}</small>}</div>
     {r.requiresIdentityVerification?<label>Verify active learner account *<select value={selectedLearners[a.id]||''} disabled={!canRepair||!r.learnerChoices.length} onChange={e=>{setSelectedLearners(old=>({...old,[a.id]:e.target.value}));setChoices(old=>({...old,[a.id]:''}));setNotes(old=>({...old,[a.id]:''}))}}><option value="">Select verified account</option>{r.learnerChoices.map(u=><option key={u.id} value={u.id}>{label(u)} · {u.email||u.code||u.id}</option>)}</select>{r.manualIdentity&&<small className={s.helper}>Original ID is unavailable. Verify the learner against institution records before selecting a replacement reference.</small>}</label>:<div className={s.staticField}><small>Verified learner account</small><strong>{label(r.learner)||'Not available'}</strong>{r.learner?.email&&<small>{r.learner.email}</small>}</div>}
     <label>Verified delivery path version *<select value={chosen?.id||''} disabled={!canRepair||!r.learner||!r.options.length} onChange={e=>setChoices(old=>({...old,[a.id]:e.target.value}))}><option value="">Select path version</option>{r.options.map(p=><option key={p.id} value={p.id}>{p.name} · v{p.version}{p.recoveryOf?' · Recovered':''}{p.status==='Published'?'':' · '+p.status}</option>)}</select>{chosen&&config.mode==='academic'&&<small className={s.tableMeta}>{lookupLabel(data,'curricula',chosen.curriculum)} · v{chosen.curriculumVersion}</small>}</label>
     {r.requiresIdentityVerification&&<label>Identity verification note *<input value={note} disabled={!canRepair||!r.learner} onChange={e=>setNotes(old=>({...old,[a.id]:e.target.value}))} placeholder="How the learner account was verified"/></label>}
    </div>
    <p className={s.reviewText}>{r.reason}</p>
    <div className={s.sectionActions}><button type="button" className={s.primary} disabled={!canRepair||!chosen||!r.learner||r.requiresIdentityVerification&&!note.trim()} onClick={()=>{if(chosen&&r.learner)onRepair(a.id,chosen.id,r.learner.id,note)}}>Confirm assignment</button></div>
   </article>;
  })}</div>
 </section>;
}

export default function LearningPaths(){
 const router=useRouter();
 const [session,setSession]=useState<Session|null>(null),[data,setData]=useState<Data>({}),[collapsed,setCollapsed]=useState(false);
 const [selected,setSelected]=useState(''),[status,setStatus]=useState('All'),[search,setSearch]=useState('');
 const [form,setForm]=useState<RecordRow|null>(null),[items,setItems]=useState<RecordRow[]>([]);
 const [notice,setNotice]=useState(''),[error,setError]=useState(''),[batch,setBatch]=useState(''),[chosen,setChosen]=useState<string[]>([]),[learnerSearch,setLearnerSearch]=useState(''),[viewLearner,setViewLearner]=useState('');
 const [units,setUnits]=useState<RecordRow[]>([]);
 const [confirm,setConfirm]=useState<'publish'|'archive'|''>('');
 const [learnerSelected,setLearnerSelected]=useState('');
 const learnerProgressRef=useRef<HTMLDivElement>(null);
 const messageRef=useRef<HTMLParagraphElement>(null);
 useEffect(()=>{
  const v=readSession();if(!v?.institutionId){router.replace('/');return;}
  setSession(v);setCollapsed(window.innerWidth<=700);
  const refresh=()=>{
   if(!sameSession(v)){router.replace('/');return;}
   setData(load(v.institutionId!));
   try{const setup=JSON.parse(localStorage.getItem(setupKey(v.institutionId!))||'{}');setUnits(Array.isArray(setup.units)?setup.units:[])}catch{setUnits([])}
  };
  refresh();
  const visible=()=>{if(document.visibilityState==='visible')refresh()};
  window.addEventListener('storage',refresh);window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',visible);
  return()=>{window.removeEventListener('storage',refresh);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',visible)};
 },[router]);
 const config=pathConfig(session?tenantType(session):'');
 const academic=config.mode==='academic';
 const learner=!!session&&learnerRole(session.role);
 const can=(action:string)=>!!session?.institutionId&&!learner&&permitted(session.institutionId,session.role,session.email,'Course Management',action);
 const user=session&&learner?currentUser(data,session):undefined;
 const list=pathsFor(data,config.mode);
 const filtered=list.filter(p=>(status==='All'||p.status===status)&&[p.name,p.target,p.version,p.authority,lookupLabel(data,'programmes',p.programme),p.curriculumVersion].join(' ').toLowerCase().includes(lower(search))).sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''));
 const selectedPath=list.find(p=>p.id===selected);
 const currentItems=selectedPath?pathItems(data,selectedPath.id):[];
 const assignments=selectedPath?pathAssignments(data,selectedPath.id):[];
 const unresolvedItems=!!selectedPath&&hasUnresolvedPathItems(data,selectedPath.id);
 const needsRecovery=!!selectedPath&&pathNeedsDeliveryRecovery(data,selectedPath);
 const legacyPaths=reviewPaths(data,config);
 const reviews=useMemo(()=>assignmentReviews(data,config.mode),[data,config.mode]);
 const reviewAdmin=!!session&&!learner&&isAdmin(session);
 const canRepair=reviewAdmin&&can('edit')&&can('approve');
 const pathReviews=selectedPath?reviews.filter(r=>r.options.some(p=>p.id===selectedPath.id)||r.source?.id===selectedPath.id||r.source?.id===selectedPath.recoveryOf||!!r.source&&(r.source.family||r.source.id)===(selectedPath.family||selectedPath.id)):[];
 const candidates=selectedPath?.status==='Published'?rows(data,'users').filter(activeLearner).map(u=>{
  const state=pathAssignmentState(data,selectedPath,u.id);
  return {user:u,state,issue:state==='none'?assignmentIssue(data,selectedPath,u):''};
 }):[];
 const matchingCandidates=candidates.filter(({user:u})=>(!batch||learnerBatch(data,u)?.id===batch)&&[label(u),u.email,u.code].join(' ').toLowerCase().includes(lower(learnerSearch)));
 const available=unresolvedItems||needsRecovery?[]:matchingCandidates.filter(c=>c.state==='none'&&!c.issue).map(c=>c.user);
 const assignedCount=matchingCandidates.filter(c=>c.state==='assigned').length;
 const ineligibleCandidates=matchingCandidates.filter(c=>c.state==='none'&&!!c.issue);
 const ineligibleCount=ineligibleCandidates.length;
 // A learner who becomes ineligible after a data refresh cannot remain in
 // the effective selection. The engine rechecks against the latest store.
 const availableIds=new Set(available.map(u=>u.id));
 const selectedLearners=chosen.filter(id=>availableIds.has(id));
 const assignedUser=assignments.some(a=>a.learner===viewLearner)?row(data,'users',viewLearner):undefined;
 const myPaths=user?learnerPaths(data,user.id,config.mode):[];
 const myPath=myPaths.find(p=>p.path.id===learnerSelected)||myPaths[0];
 const needsAssignmentReview=!!user&&(
  reviews.some(r=>r.assignment.learner===user.id||r.assignment.learnerId===user.id)||
  list.some(p=>pathAssignmentState(data,p,user.id)==='needs-reconciliation')||
  rows(data,'learningPathAssignments').some(a=>
   getLearningPathLearnerReference(a)===user.id&&
   livePathAssignment(a)&&
   legacyPaths.some(p=>p.id===getLearningPathReference(a))
  )
 );
 useEffect(()=>{
  if(viewLearner&&assignedUser)learnerProgressRef.current?.scrollIntoView({block:'start',behavior:'smooth'});
 },[viewLearner,assignedUser?.id]);
 const liveSelected=form?row(data,'learningPaths',form.id):undefined;
 const dirty=!!form&&(!liveSelected||JSON.stringify(form)!==JSON.stringify(liveSelected)||JSON.stringify(normalizeItems(form,items))!==JSON.stringify(pathItems(data,form.id)));
 const canEditDraft=!!form&&!unresolvedItems&&(liveSelected?liveSelected.status==='Draft'&&can('edit'):can('create'));
 const canViewAcademic=!!session&&!learner&&isAdmin(session)&&permitted(session.institutionId!,session.role,session.email,'Academic Management','view');
 useEffect(()=>{
  if((error||notice)&&!confirm)messageRef.current?.scrollIntoView({block:'nearest',behavior:'smooth'});
 },[error,notice,confirm]);

 function clearMessages(){setError('');setNotice('');setConfirm('')}
 function resetAssignment(){setBatch('');setChosen([]);setLearnerSearch('');setViewLearner('')}
 function mayLeave(){return !dirty||window.confirm('Discard unsaved learning path changes?')}
 function open(id:string,source=data){
  if(!mayLeave())return;
  clearMessages();resetAssignment();const p=row(source,'learningPaths',id);setSelected(id);
  if(p?.status==='Draft'){setForm({...p});setItems(pathItems(source,id).map(i=>({...i})))}
  else{setForm(null);setItems([])}
 }
 function openSaved(id:string,source:Data){
  const p=row(source,'learningPaths',id);setSelected(id);resetAssignment();
  if(p?.status==='Draft'){setForm({...p});setItems(pathItems(source,id).map(i=>({...i})))}
  else{setForm(null);setItems([])}
 }
 function start(){
  if(!can('create')||!mayLeave())return;
  clearMessages();resetAssignment();setSelected('');
  const p=newPath(config);
  // This is the learning path's managing authority, not a grant of syllabus ownership.
  setForm({...p,authority:session?.institution||''});setItems([]);
 }
 function back(){
  if(!mayLeave())return;
  setSelected('');setForm(null);setItems([]);resetAssignment();clearMessages();
 }
 function change(key:string,value:string){setForm(p=>p?{...p,[key]:value}:p);setError('')}
 function programme(value:string){if(!form)return;setForm({...form,programme:value,curriculum:'',curriculumVersion:'',target:lookupLabel(data,'programmes',value)});setItems([]);setError('')}
 function scheme(value:string){
  if(!form)return;
  const c=row(data,'curricula',value);
  const next={...form,curriculum:value,curriculumVersion:c?.version||''};
  setForm(next);setItems(generateAcademicItems(data,next,value===form.curriculum?items:[]));setError('');
 }
 function updateItem(id:string,patch:Record<string,string>){
  setItems(old=>old.map(i=>i.id===id?{...i,...patch,...(i.requirement!==undefined&&patch.required?{requirement:patch.required==='Yes'?'Mandatory':'Optional'}:{})}:i));
  setError('');
 }
 function chooseCourse(item:RecordRow,courseId:string){
  if(!form)return;
  const course=courseChoices(data,form,item,true).find(r=>r.id===courseId);
  setItems(old=>old.map(i=>i.id===item.id?{...selectCourse(i,course),...(i.referenceId!==undefined?{referenceId:course?.id||''}:{})}:i));
  setError('');
 }
 function moveItem(index:number,delta:number){setItems(old=>{const next=[...old],target=index+delta;if(target<0||target>=next.length)return old;[next[index],next[target]]=[next[target],next[index]];return next.map((i,j)=>({...i,order:String(j+1)}))});setError('')}
 function transaction(action:string,work:(latest:Data,actor:string)=>Data,after?:(next:Data)=>void){
  if(!session?.institutionId||!sameSession(session)||!can(action)){setError('You do not have permission for this action.');return;}
  try{
   const next=work(load(session.institutionId),session.email);save(session.institutionId,next);setData(next);setError('');setConfirm('');after?.(next);
  }catch(e){setError(e instanceof Error?e.message:'Unable to save learning path.')}
 }
 function generateTraining(){
  if(!form)return;
  const next=generateTrainingItems(data,form,items);
  setItems(next);
  setNotice(next.length===items.length?'No additional published courses match the target in existing course metadata. Select courses manually.':(next.length-items.length)+' matching courses added. Review stages, order and requirements before publishing.');
  setError('');
 }
 function storeDraft(e:FormEvent){
  e.preventDefault();if(!form||!canEditDraft)return;
  const id=form.id;
  transaction(liveSelected?'edit':'create',(latest,actor)=>savePath(latest,form,items,actor,config.mode),next=>{openSaved(id,next);setNotice('Learning path draft saved.')});
 }
 function issue(){
  if(!selectedPath||unresolvedItems||!can('approve')||dirty){setError('Save the draft and obtain approval permission before publishing.');return;}
  const id=selectedPath.id;
  transaction('publish',(latest,actor)=>{
   const fresh=row(latest,'learningPaths',id);
   if(fresh?.updatedAt!==selectedPath.updatedAt)throw Error('Draft changed. Reopen it before publishing.');
   return publishPath(latest,id,actor,config.mode);
  },next=>{openSaved(id,next);setNotice('Learning path published. Existing assignments were not changed.')});
 }
 function revise(){
  if(!selectedPath||unresolvedItems)return;let id='';
  transaction('create',(latest,actor)=>{const r=revisePath(latest,selectedPath.id,actor,config.mode);id=r.id;return r.data},next=>{openSaved(id,next);setNotice('New draft revision created. Previous learner assignments remain pinned.')});
 }
 function archive(){
  if(!selectedPath)return;const id=selectedPath.id;
  transaction('edit',(latest,actor)=>archivePath(latest,id,actor,config.mode),next=>{openSaved(id,next);setNotice('Path archived. Existing learner assignments and their progress are retained.')});
 }
 function assign(){
  if(!selectedPath||unresolvedItems||needsRecovery||!selectedLearners.length)return;let message='';
  transaction('edit',(latest,actor)=>{const result=assignPath(latest,selectedPath.id,selectedLearners,actor,config.mode);message=result.added+' learners assigned'+(result.skipped?' · '+result.skipped+' already assigned to this path family and left unchanged':'')+'.';return result.data},()=>{setChosen([]);setNotice(message)});
 }
 function recover(original:RecordRow|undefined=selectedPath){
  if(!original||!pathNeedsDeliveryRecovery(data,original)||!canRepair||!can('create'))return;
  if(!window.confirm('Create a recovery draft for '+original.name+' v'+original.version+'? The original version, activities, assignments and learner progress will remain unchanged.'))return;
  let id='';
  transaction('create',(latest,actor)=>{const result=recoverDeliveryPath(latest,original.id,actor,config.mode,session?.institution||'Institution academic authority');id=result.id;return result.data},next=>{openSaved(id,next);setNotice(row(next,'learningPaths',id)?.status==='Draft'?'Recovery draft ready. Check the course versions and required activities, save and approve it before confirming assignments.':'The recovered delivery version is already issued. Confirm the pending learner assignments below.')});
 }
 function repairAssignment(assignmentId:string,targetId:string,learnerId:string,note:string){
  if(!canRepair){setError('Administrator approval permission is required to reconcile an assignment.');return;}
  const record=assignmentReviews(data,config.mode,{[assignmentId]:learnerId}).find(r=>r.assignment.id===assignmentId),target=record?.options.find(p=>p.id===targetId);
  if(!record?.learner||!target||record.requiresIdentityVerification&&!note.trim()){setError('Verify the learner account, path version and identity note first.');return;}
  if(!window.confirm('Confirm '+label(record.learner)+' ('+(record.learner.email||record.learner.id)+') → '+target.name+' v'+target.version+'? The historical assignment will be retained. Course registrations and progress will not change.'))return;
  transaction('edit',(latest,actor)=>reconcilePathAssignment(latest,assignmentId,targetId,actor,config.mode,learnerId,note),next=>{openSaved(targetId,next);setNotice('Learning path assignment verified successfully. The learner can now view this version. Existing course progress is unchanged.')});
 }
 function logout(){sessionStorage.removeItem('neurolxp-course-session');router.replace('/')}
 function location(key:string){
  if(key==='learningPaths'){back();return}
  if(key==='courses')router.push('/course-management/all-courses');
  else if(key==='createCourse')router.push('/course-management/create-course');
  else router.push('/course-management?tab='+encodeURIComponent(key));
 }
 if(!session)return <main className={s.loading}>Opening Learning Paths…</main>;
 const institution=session.institutionId!;
 const setupUnitName=(id:string)=>label(units.find(u=>u.id===id))||label(row(data,'programmes',id))||label(row(data,'batches',id))||id;
 const canView=learner?!!user:can('view');
 const path=selectedPath;
 const published=path&&['Published','Retained','Archived'].includes(path.status);

 return (
  <div className={shell.shell}>
   <Sidebar collapsed={collapsed} moduleView courseView active="learningPaths" onToggle={()=>setCollapsed(v=>!v)} onNavigate={location} onLogout={logout}/>
   <div className={shell.workspace}>
    <Header institution={session.institution||''} onToggle={()=>setCollapsed(v=>!v)} onLogout={logout}/>
    <main className={shell.main}>
     <div className={s.main}>
     {!canView?(
      <section className={s.panel}><h1>Learning Paths</h1><p>{learner?'Your active learner record could not be verified. Contact your administrator.':'You do not have permission to view Learning Paths.'}</p></section>
     ):learner&&user?(
      <>
       <nav className={s.breadcrumb} aria-label="Breadcrumb"><Link href="/dashboard">Dashboard</Link><span>»</span> Courses <span>»</span> My Learning Paths</nav>
       <div className={s.pageHeading}><div><h1>My Learning Paths</h1><p>{config.source}</p></div><Link className={s.button} href={myCourses}>My Courses</Link></div>
       {needsAssignmentReview&&<div className={s.warning} role="status"><strong>Assignment requires review</strong><p>A previous assignment needs its learner account and delivery version verified. Ask your administrator to open Courses → Learning Paths. If the original version has unresolved activities, rebuild and publish its delivery version, then confirm the assignment. Existing course access and progress are unchanged.</p></div>}
       {!myPath?(
        <section className={s.panel}><div className={s.emptyState}><h2>{needsAssignmentReview?'Learning path pending verification':'No learning path assigned'}</h2><p>{needsAssignmentReview?'Your previous assignment is saved but must be verified by an administrator before this path can be displayed.':'Continue with your allocated courses. An authorized administrator can assign a learning path.'}</p><Link className={s.button} href={myCourses}>View My Courses</Link></div></section>
       ):(
        <>
         <section className={s.panel}>
          <div className={s.heading}><div><h2>{myPath.path.name}</h2><p>{academic?lookupLabel(data,'programmes',myPath.path.programme):myPath.path.target} · Version {myPath.path.version}</p></div><Badge status={myPath.path.status}/></div>
          <div className={s.fields}>
           <label>Assigned learning path<select value={myPath.path.id} onChange={e=>setLearnerSelected(e.target.value)}>{myPaths.map(p=><option key={p.path.id} value={p.path.id}>{p.path.name} · v{p.path.version}</option>)}</select></label>
           {academic&&<div className={s.staticField}><small>Curriculum version</small><strong>{lookupLabel(data,'curricula',myPath.path.curriculum)} · v{myPath.path.curriculumVersion}</strong></div>}
          </div>
          {myPath.path.description&&<p className={s.description}>{myPath.path.description}</p>}
         </section>
         <LearnerProgressView data={data} path={myPath.path} student={user} institution={institution} config={config} learnerView/>
        </>
       )}
      </>
     ):(
      <>
       <nav className={s.breadcrumb} aria-label="Breadcrumb"><Link href="/dashboard">Dashboard</Link><span>»</span> Courses <span>»</span><button type="button" onClick={back}>Learning Paths</button>{(form||path)&&<><span>»</span><span className={s.crumbCurrent}>{form?.name||path?.name||'New learning path'}</span></>}</nav>
       {!form&&!path?(
        <>
         <div className={s.pageHeading}>
          <div><h1>Learning Paths</h1><p>{config.source}</p></div>
          {can('create')&&<button className={s.primary} onClick={start}>＋ Create Learning Path</button>}
         </div>
         {error&&<p ref={messageRef} className={s.error} role="alert">{error}</p>}
         {notice&&<p ref={!error?messageRef:undefined} className={s.notice} role="status">{notice}</p>}
         <div className={s.stats}>{[['Total paths',list.length,'network'],['Published',list.filter(p=>p.status==='Published').length,'clipboard-check'],['Draft',list.filter(p=>p.status==='Draft').length,'file'],['Assigned learners',new Set(list.flatMap(p=>pathAssignments(data,p.id).map(a=>a.learner))).size,'user-multiple']].map(([name,value,icon])=><article className={s.stat} key={name}><span className={s.statIcon}><Asset name={String(icon)}/></span><div><strong>{value}</strong><small>{name}</small></div></article>)}</div>
         <section className={s.panel}>
          <div className={s.heading}><h2>Learning paths</h2><span className={s.count}>{filtered.length} of {list.length} paths</span></div>
          <div className={s.filters}><label>Search<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search name, version or target"/></label><label>Status<select value={status} onChange={e=>setStatus(e.target.value)}>{statusOptions.map(v=><option key={v}>{v}</option>)}</select></label></div>
          {filtered.length?(
           <div className={s.table}><table className={s.pathTable}>
            <thead><tr><th scope="col">Learning path</th><th scope="col">{config.target}</th>{academic&&<th scope="col">Curriculum</th>}<th scope="col">Version</th><th scope="col">Courses</th><th scope="col">Assigned</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead>
            <tbody>{filtered.map(p=><tr key={p.id}>
             <td data-label="Learning path"><strong>{p.name}</strong>{(hasUnresolvedPathItems(data,p.id)||pathNeedsDeliveryRecovery(data,p))&&<small className={s.reviewText}>Activities require review</small>}</td>
             <td data-label={config.target}>{academic?lookupLabel(data,'programmes',p.programme):p.target||'—'}</td>
             {academic&&<td data-label="Curriculum">{lookupLabel(data,'curricula',p.curriculum)}<small className={s.tableMeta}>v{p.curriculumVersion||'—'}</small></td>}
             <td data-label="Version">v{p.version}</td>
             <td data-label="Courses">{pathItems(data,p.id).length}</td>
             <td data-label="Assigned">{pathAssignments(data,p.id).length}</td>
             <td data-label="Status"><Badge status={p.status}/></td>
             <td data-label="Action"><button onClick={()=>open(p.id)}>{p.status==='Draft'&&can('edit')?'Open draft':'View'}</button>{canRepair&&can('create')&&pathNeedsDeliveryRecovery(data,p)&&<button type="button" onClick={()=>recover(p)}>Rebuild delivery path</button>}</td>
            </tr>)}</tbody>
           </table></div>
          ):(<div className={s.emptyState}><p>{list.length?'No matching learning paths.':'No delivery learning paths have been created.'}</p>{list.length>0&&(search||status!=='All')&&<button type="button" onClick={()=>{setSearch('');setStatus('All')}}>Clear filters</button>}</div>)}
         </section>
         {reviewAdmin&&<AssignmentReviewPanel reviews={reviews} data={data} config={config} canRepair={canRepair} onRepair={repairAssignment}/>}
         {!!legacyPaths.length&&(
          <section className={s.panel}>
           <details className={s.reviewDetails}>
            <summary><span>Legacy learning paths requiring review</span><span className={s.count}>{legacyPaths.length} records</span></summary>
            <p className={s.helper}>Historical records remain unchanged. They cannot enter learner delivery until their activity and version references are explicitly verified.</p>
            <div className={s.table}><table><thead><tr><th scope="col">Learning path</th><th scope="col">Source</th><th scope="col">Stored version</th><th scope="col">Reason</th></tr></thead>
             <tbody>{legacyPaths.map(p=><tr key={p.id}><td data-label="Learning path"><strong>{p.name||p.code||p.id}</strong></td><td data-label="Source">{p.sourceType||p.source||'—'}</td><td data-label="Stored version">{p.version||'—'}</td><td data-label="Reason">{reviewReason(p)}</td></tr>)}</tbody>
            </table></div>
            {canViewAcademic&&<div className={s.sectionActions}><Link className={s.button} href={academicPathRecords}>View academic records</Link></div>}
           </details>
          </section>
         )}
        </>
       ):(
        <>
         <div className={s.pageHeading}><div><h1>{form?.name||path?.name||'Create Learning Path'}</h1><p>{config.source} · Version {form?.version||path?.version||'1.0'}</p></div><div className={s.actions}>{(form||path)&&<Badge status={form?'Draft':path!.status}/>}<button type="button" onClick={back}>Back</button></div></div>
         {error&&<p ref={messageRef} className={s.error} role="alert">{error}</p>}
         {notice&&<p ref={!error?messageRef:undefined} className={s.notice} role="status">{notice}</p>}
         {(unresolvedItems||needsRecovery)&&<div className={s.warning} role="status"><strong>Activities require review</strong><p>This version has missing or unresolved delivery activities. Rebuild a new version from the same programme/curriculum, then confirm the learner assignments. The original version remains unchanged.</p><div className={s.sectionActions}>{needsRecovery&&canRepair&&can('create')&&<button type="button" onClick={()=>recover()}>Rebuild delivery path</button>}{canViewAcademic&&<Link href={academicPathRecords}>View academic records</Link>}</div></div>}
         {(form?.recoveryOf||path?.recoveryOf)&&<div className={s.notice} role="status">Recovery version · Original path and activities retained. {form?'Verify the selected course versions before publishing.':'Confirm pending learner assignments below.'}</div>}
         {form&&(
          <form onSubmit={storeDraft}>
           <fieldset className={s.editorFields} disabled={!canEditDraft}>
            <section className={s.panel}>
             <div className={s.heading}><h2>Path details</h2></div>
             <div className={s.fields}>
              <label>Learning path name *<input required value={form.name} onChange={e=>change('name',e.target.value)} placeholder="Enter learning path name"/></label>
              <label>Path managing authority *<input required value={form.authority} onChange={e=>change('authority',e.target.value)} placeholder={config.authority}/></label>
              {academic?(
               <>
                <label>Programme *<select required disabled={!!form.recoveryOf} value={form.programme} onChange={e=>programme(e.target.value)}><option value="">Select programme</option>{rows(data,'programmes').filter(visibleRecord).map(p=><option key={p.id} value={p.id}>{label(p)}</option>)}</select></label>
                <label>Approved curriculum version *<select required disabled={!form.programme||!!form.recoveryOf} value={form.curriculum} onChange={e=>scheme(e.target.value)}><option value="">Select curriculum</option>{academicSchemes(data,form.programme).map(c=><option key={c.id} value={c.id}>{label(c)} · v{c.version}</option>)}</select></label>
               </>
              ):(
               <>
                <label>{config.target} *<input required value={form.target} onChange={e=>change('target',e.target.value)} placeholder={'Enter '+config.target.toLowerCase()}/></label>
                <label>Audience restriction<select value={form.audienceField} onChange={e=>setForm({...form,audienceField:e.target.value,audienceValue:''})}><option value="">Manual learner selection</option>{config.audienceFields.filter(k=>audienceValues(data,k).length>0||k===form.audienceField).map(k=><option key={k} value={k}>{audienceName(k)}</option>)}</select></label>
                {form.audienceField&&<label>{audienceName(form.audienceField)} *<select required value={form.audienceValue} onChange={e=>change('audienceValue',e.target.value)}><option value="">Select existing value</option>{audienceValues(data,form.audienceField).map(v=><option key={v} value={v}>{setupUnitName(v)}</option>)}</select></label>}
               </>
              )}
              <label>Progression rule<select value={form.sequence} onChange={e=>change('sequence',e.target.value)}><option value="stage">Complete required courses by stage</option><option value="sequential">Sequential course progression</option><option value="flexible">Flexible progression</option></select></label>
              <label className={s.full}>Description<textarea rows={3} value={form.description} onChange={e=>change('description',e.target.value)}/></label>
             </div>
             {academic&&<p className={s.helper}>Select a curriculum to generate its subject mappings. Choose the published digital course and version for each subject. Official syllabus ownership remains in Academic Management.</p>}
            </section>
            <section className={s.panel}>
             <div className={s.heading}><div><h2>{academic?'Curriculum course sequence':'Training course sequence'}</h2><p>{items.length} courses · {items.filter(i=>i.required==='Yes').length} required</p></div>{academic?<button type="button" disabled={!form.curriculum} onClick={()=>setItems(generateAcademicItems(data,form,items))}>Regenerate from curriculum</button>:<div className={s.actions}><button type="button" disabled={!form.target.trim()} onClick={generateTraining}>Generate from course metadata</button><button type="button" onClick={()=>setItems(old=>[...old,newTrainingItem(form,old.length)])}>＋ Add course</button></div>}</div>
             {items.length?(
              <div className={s.courseEditorList}>
               {items.map((item,index)=><article className={s.item} key={item.id}>
                <div className={s.itemHeader}>
                 <div className={s.itemTitle}><span className={s.sequenceNumber}>{index+1}</span><div><h3>{academic?(item.subjectName||item.subjectCode||'Subject'):(item.courseName||'Course '+(index+1))}</h3>{academic&&<small>Semester {item.stage||'—'}{item.category?' · '+item.category:''}</small>}</div></div>
                 <div className={s.actions}>
                  {!academic&&<><button type="button" disabled={index===0} onClick={()=>moveItem(index,-1)} aria-label={'Move course '+(index+1)+' up'}>↑</button><button type="button" disabled={index===items.length-1} onClick={()=>moveItem(index,1)} aria-label={'Move course '+(index+1)+' down'}>↓</button></>}
                  {(!academic||/elective|audit|optional/i.test(item.category||''))&&<button type="button" className={s.danger} onClick={()=>setItems(old=>old.filter(i=>i.id!==item.id))}>Remove</button>}
                 </div>
                </div>
                <div className={s.itemFields} data-academic={academic}>
                 {!academic&&<label>{config.stage} *<input required value={item.stage} onChange={e=>updateItem(item.id,{stage:e.target.value})} placeholder={'Enter '+config.stage.toLowerCase()}/></label>}
                 <label>Digital course version *<select value={item.course} onChange={e=>chooseCourse(item,e.target.value)}><option value="">Select published course</option>{courseChoices(data,form,item,true).map(c=><option key={c.id} value={c.id}>{c.code?c.code+' — ':''}{c.name} · v{c.version}{c.supersededBy?' (retained)':''}</option>)}</select></label>
                 <label>Requirement<select disabled={academic&&!/elective|audit|optional/i.test(item.category||'')} value={item.required} onChange={e=>updateItem(item.id,{required:e.target.value})}><option value="Yes">Required</option><option value="No">Optional</option></select></label>
                </div>
                <CourseVersions item={item} academic={academic}/>
                {!item.course&&<p className={s.helper}>Choose an applicable published digital course. If none is available, complete Course Creation and Review first.</p>}
               </article>)}
              </div>
             ):<div className={s.emptyState}><p>{academic?'Select an approved curriculum containing subject mappings.':'Add published training courses to the path.'}</p></div>}
            </section>
           </fieldset>
           <div className={s.formFooter}>
            <div>{liveSelected&&dirty&&<span className={s.helper}>Save your changes before publishing.</span>}</div>
            <div className={s.actions}>
             <button type="button" onClick={back}>Back</button>
             <button type="submit" className={s.primary} disabled={!canEditDraft}>Save Draft</button>
             {liveSelected&&<button type="button" disabled={unresolvedItems||dirty||!can('publish')||!can('approve')} onClick={()=>{setConfirm('publish');setError('')}}>Approve & Publish</button>}
            </div>
           </div>
          </form>
         )}
         {published&&path&&(
          <>
           <section className={s.panel}>
            <div className={s.heading}><h2>Path details</h2></div>
            <dl className={s.details}>
             {[[config.target,academic?lookupLabel(data,'programmes',path.programme):path.target],...(academic?[['Curriculum',lookupLabel(data,'curricula',path.curriculum)+' · v'+path.curriculumVersion]]:[]),['Managing authority',path.authority],['Path version',path.version],['Progression',sequenceName(path.sequence)],['Published by',path.publishedBy],['Audience',path.audienceField?audienceName(path.audienceField)+': '+setupUnitName(path.audienceValue):'Eligible learner selection']].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v||'—'}</dd></div>)}
            </dl>
            {path.description&&<p className={s.description}>{path.description}</p>}
            <div className={s.sectionActions}>{path.status==='Published'&&can('create')&&<button disabled={unresolvedItems||needsRecovery} onClick={revise}>Create revised version</button>}{path.status!=='Archived'&&can('edit')&&<button className={s.danger} onClick={()=>setConfirm('archive')}>Archive</button>}</div>
           </section>
           <section className={s.panel}>
            <div className={s.heading}><div><h2>Course sequence</h2><p>{currentItems.length} courses · {currentItems.filter(i=>i.required==='Yes').length} required</p></div></div>
            {currentItems.length?<div className={s.timeline}>{currentItems.map((i,index)=><article className={s.timelineItem} key={i.id}><div className={s.marker}>{index+1}</div><div className={s.timelineBody}><div className={s.itemHeader}><div><small>{config.stage} {i.stage}</small><h3>{i.courseName||i.subjectName||lookupLabel(data,'courses',i.course)}</h3></div><Badge status={i.required==='Yes'?'Required':'Optional'}/></div><CourseVersions item={i} academic={academic}/></div></article>)}</div>:<p className={s.empty}>No delivery courses in this version.</p>}
           </section>
           {path.status==='Published'&&can('edit')&&(
            <section className={s.panel}>
             <div className={s.heading}><div><h2>Assign learning path</h2><p>Assign this version to eligible learners. Actual course registration is managed in Course Offerings.</p></div></div>
             {unresolvedItems||needsRecovery?<p className={s.helper}>New assignments are unavailable until a verified delivery version is published.</p>:(
              <>
               <div className={s.filters} data-single={!academic}>
                {academic&&<label>Batch<select value={batch} onChange={e=>{setBatch(e.target.value);setChosen([])}}><option value="">All eligible batches</option>{rows(data,'batches').filter(b=>!batchIssue(data,b,path)).map(b=><option key={b.id} value={b.id}>{label(b)}</option>)}</select></label>}
                <label>Find learner<input value={learnerSearch} onChange={e=>{setLearnerSearch(e.target.value);setChosen([])}} placeholder="Name or email"/></label>
               </div>
               <div className={s.selectionToolbar}><div><strong>{available.length} eligible</strong><small>{assignedCount} already assigned{ineligibleCount?' · '+ineligibleCount+' not eligible':''}</small></div><div className={s.actions}><button type="button" onClick={()=>setChosen(available.map(u=>u.id))} disabled={!available.length}>Select all shown</button><button type="button" onClick={()=>setChosen([])} disabled={!selectedLearners.length}>Clear selection</button></div></div>
               {available.length>0?<div className={s.learnerList}>{available.map(u=><label className={s.checkRow} key={u.id}><input type="checkbox" checked={selectedLearners.includes(u.id)} onChange={e=>setChosen(old=>e.target.checked?[...new Set([...old,u.id])]:old.filter(id=>id!==u.id))}/><span><strong>{label(u)}</strong>{u.email&&<small>{u.email}</small>}{academic&&<small>{label(learnerBatch(data,u))||'Batch not set'}</small>}</span></label>)}</div>:<div className={s.emptyState}><p>No unassigned eligible learners match the selection.</p></div>}
               <div className={s.assignmentFooter}><strong>{selectedLearners.length} selected</strong><button className={s.primary} disabled={!selectedLearners.length} onClick={assign}>Assign selected learners</button></div>
               {!!ineligibleCount&&<details className={s.reviewDetails}>
                <summary><span>Learners not eligible</span><span className={s.count}>{ineligibleCount} learners</span></summary>
                <div className={s.table}><table><thead><tr><th scope="col">Learner</th><th scope="col">Reason</th></tr></thead><tbody>{ineligibleCandidates.map(({user:u,issue})=><tr key={u.id}><td data-label="Learner"><strong>{label(u)}</strong></td><td data-label="Reason">{issue}</td></tr>)}</tbody></table></div>
               </details>}
              </>
             )}

            </section>
           )}
           {reviewAdmin&&<AssignmentReviewPanel key={path.id} reviews={pathReviews} data={data} config={config} canRepair={canRepair} onRepair={repairAssignment}/>}
           <section className={s.panel}>
            <div className={s.heading}><div><h2>Assigned learners and progression</h2><p>{assignments.length} learners assigned to this version</p></div></div>
            {assignments.length?<div className={s.table}><table><thead><tr><th scope="col">Learner</th><th scope="col">Assigned version</th><th scope="col">Progress</th><th scope="col">Action</th></tr></thead><tbody>{assignments.map(a=>{
             const u=row(data,'users',a.learner),progress=pathProgress(data,path,a.learner,readProgress(institution,a.learner));
             return <tr key={a.id}><td data-label="Learner"><strong>{label(u)||a.learner}</strong>{u?.email&&<small className={s.tableMeta}>{u.email}</small>}</td><td data-label="Assigned version">v{a.pathVersion}</td><td data-label="Progress"><ProgressBar value={progress.percent}/></td><td data-label="Action"><button type="button" disabled={!u} onClick={()=>setViewLearner(a.learner)}>{viewLearner===a.learner?'Viewing progress':'View progress'}</button></td></tr>;
            })}</tbody></table></div>:<div className={s.emptyState}><p>No learners assigned to this version.</p></div>}
           </section>
           {assignedUser&&<div className={s.progressFocus} ref={learnerProgressRef}><div className={s.sectionActions}><button type="button" onClick={()=>setViewLearner('')}>Close learner progress</button></div><LearnerProgressView data={data} path={path} student={assignedUser} institution={institution} config={config}/></div>}
          </>
         )}
         {path&&(
          <section className={s.panel}>
           <div className={s.heading}><h2>Version history</h2></div>
           <div className={s.table}><table><thead><tr><th scope="col">Version</th><th scope="col">Status</th><th scope="col">Assigned learners</th><th scope="col">Action</th></tr></thead><tbody>{list.filter(p=>(p.family||p.id)===(path.family||path.id)).sort((a,b)=>Number(b.version)-Number(a.version)).map(p=><tr key={p.id}><td data-label="Version">v{p.version}</td><td data-label="Status"><Badge status={p.status}/></td><td data-label="Assigned learners">{pathAssignments(data,p.id).length}</td><td data-label="Action"><button type="button" disabled={p.id===path.id} onClick={()=>open(p.id)}>{p.id===path.id?'Current view':'Open'}</button></td></tr>)}</tbody></table></div>
          </section>
         )}
        </>
       )}
       {confirm&&(
        <div className={s.overlay} onClick={e=>{if(e.target===e.currentTarget)setConfirm('')}} onKeyDown={e=>{if(e.key==='Escape')setConfirm('')}}>
         <section role="dialog" aria-modal="true" aria-labelledby="lp-confirm-title" className={s.dialog}>
          <h2 id="lp-confirm-title">{confirm==='publish'?'Approve and publish this version?':'Archive this path?'}</h2>
          <p>{confirm==='publish'?'Published course versions and curriculum references will be retained. Earlier assignments are not migrated.':'New assignments will stop. Existing learner records and course progress remain available.'}</p>
          {error&&<p className={s.error} role="alert">{error}</p>}
          <div className={s.actions}><button type="button" autoFocus onClick={()=>setConfirm('')}>Cancel</button><button className={s.primary} type="button" onClick={confirm==='publish'?issue:archive}>Confirm</button></div>
         </section>
        </div>
       )}
      </>
     )}
     </div>
    </main>
   </div>
  </div>
 );
}
