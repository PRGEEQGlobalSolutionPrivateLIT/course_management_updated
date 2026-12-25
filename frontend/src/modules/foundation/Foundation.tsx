'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {readSession,type Session,isAdmin,isLearner,isLearnerRole,getTenantRoles,getTenantType} from '../course-management/config/access';
import {normalizeTenantType,isAcademicTenant} from '../academic-management/schema';
import {setupKey,registry} from '../administration/registry';
import {load,save,permitted,modules,actions,type Data,type RecordRow} from './store';
import s from './Foundation.module.css';
import nav from '../course-management/components/Sidebar.module.css';
import Sidebar,{Asset} from '../course-management/components/Sidebar';
import Users,{userSections} from '../user-management/Users';
import Settings,{sections} from '../settings/Settings';
import Header from '../course-management/components/Header';
type Field={key:string;label:string;options?:string[];type?:string;optional?:boolean};
const f=(key:string,label:string,options?:string[],type?:string,optional=false):Field=>({key,label,options,type,optional});
const colors:Record<string,string>={'Institution Management':'#2D4CC8','Academic Management':'#087D85','User Management':'#2D4CC8','Settings & Controls':'#526071','Regulatory Frameworks':'#C05512','Credit Management':'#67096E'};
const icons:Record<string,string>={'Institution Management':'building','Academic Management':'graduation-cap','User Management':'user-multiple','Settings & Controls':'settings','Regulatory Frameworks':'clipboard-check','Credit Management':'award'};
const groups=[['Institution Management','/institution-management','▦'],['User Management','/user-management','♙'],['Settings & Controls','/settings','⚙']];

type Unit = {id:string;name:string;kind:string;academicLevels?:string[];parent:string};
type Metric = [label:string,value:number|string,icon:string,color:string];
type Check = [label:string,ready:boolean,optional?:boolean];
type QuickAction = [label:string,url:string,icon:string,module:string,action?:string];

const norm=(value?:string|null)=>(value||'').trim().toLowerCase();
const records=(data:Data,key:string):RecordRow[]=>Array.isArray(data[key])?data[key]:[];
const currentRecords=(data:Data,key:string)=>records(data,key).filter(r=>!['deleted','archived','inactive','cancelled','canceled','rejected','retained','revoked','withdrawn','superseded'].includes(norm(r.status)));
const digitalCourse=(course:RecordRow)=>!!(course.draftPayload||course.structure||course.courseFamily||course.template||course.format||course.draftStep||course.deletedFromStatus==='Draft');
const currentPublished=(course:RecordRow)=>digitalCourse(course)&&['published','visible'].includes(norm(course.status))&&norm(course.visibility)!=='hidden'&&!course.supersededBy;
const liveRegistration=(row:RecordRow)=>!['cancelled','canceled','inactive','deleted','withdrawn','archived','pending','rejected','revoked','suspended','expired'].includes(norm(row.status));

const legacyRoles:Record<string,string[]>={
  Institution:['Student','Trainer','Participant'],
  Corporate:['Coordinator'],
  Bootcamp:['Coordinator'],
  NGO:['Coordinator','Trainer','Learner','Participant'],
  Government:['Coordinator','Trainer','Learner','Participant'],
  'Skill Academy':['Coordinator','Learner','Participant'],
};

function rolesForTenant(type:string){
  const roleConfig=getTenantRoles(type);
  return [...new Set([roleConfig.coordinator,roleConfig.instructor,roleConfig.learner,...(legacyRoles[type]||[])])];
}

type DashboardConfig={
  learnerLabel:string;
  frameworkLabel:string;
  frameworkKeys:string[];
  stats:(count:(key:string)=>number,departments:number,learners:number,published:number,activeOfferings:number)=>Metric[];
};

const trainingDashboards:Record<string,DashboardConfig>={
  Corporate:{
    learnerLabel:'Employees',
    frameworkLabel:'Workforce & competency framework',
    frameworkKeys:['jobRoles','competencyFrameworks'],
    stats:(_count,departments,learners,published,activeOfferings)=>[
      ['Departments',departments,'network','#087D85'],
      ['Employees',learners,'user-multiple','#2D4CC8'],
      ['Published Courses',published,'book','#67096E'],
      ['Active Offerings',activeOfferings,'calendar','#218252'],
    ],
  },
  NGO:{
    learnerLabel:'Beneficiaries',
    frameworkLabel:'Programme & beneficiary framework',
    frameworkKeys:['ngoInitiatives','ngoProjects','beneficiaryGroups'],
    stats:(count,_departments,learners,published)=>[
      ['Initiatives',count('ngoInitiatives'),'building','#67096E'],
      ['Projects',count('ngoProjects'),'file','#2D4CC8'],
      ['Beneficiaries',learners,'user-multiple','#087D85'],
      ['Published Courses',published,'book','#218252'],
    ],
  },
  Government:{
    learnerLabel:'Officers',
    frameworkLabel:'Service, cadre & capacity building',
    frameworkKeys:['governmentServices','cadres','capacityProgrammes'],
    stats:(count,departments,learners,published)=>[
      ['Departments',departments,'network','#67096E'],
      ['Cadres',count('cadres'),'building','#2D4CC8'],
      ['Officers',learners,'user-multiple','#087D85'],
      ['Published Courses',published,'book','#218252'],
    ],
  },
  'Skill Academy':{
    learnerLabel:'Trainees',
    frameworkLabel:'Skill & qualification framework',
    frameworkKeys:['skills','skillQualifications','trainingProgrammes'],
    stats:(count,_departments,learners,published)=>[
      ['Skills',count('skills'),'award','#67096E'],
      ['Training Batches',count('trainingBatches'),'network','#2D4CC8'],
      ['Trainees',learners,'user-multiple','#087D85'],
      ['Published Courses',published,'book','#218252'],
    ],
  },
  Bootcamp:{
    learnerLabel:'Participants',
    frameworkLabel:'Training tracks & cohorts',
    frameworkKeys:['bootcampTracks','bootcampCohorts'],
    stats:(count,_departments,learners,published)=>[
      ['Training Tracks',count('bootcampTracks'),'book','#67096E'],
      ['Cohorts',count('bootcampCohorts'),'network','#2D4CC8'],
      ['Participants',learners,'user-multiple','#087D85'],
      ['Published Courses',published,'clipboard-check','#218252'],
    ],
  },
};

const baseTrainingDashboard:DashboardConfig={
  learnerLabel:'Learners',
  frameworkLabel:'Training framework',
  frameworkKeys:[],
  stats:(_count,departments,learners,published,activeOfferings)=>[
    ['Departments',departments,'building','#67096E'],
    ['Learners',learners,'user-multiple','#2D4CC8'],
    ['Published Courses',published,'book','#087D85'],
    ['Active Offerings',activeOfferings,'calendar','#218252'],
  ],
};

function DashboardPanel({session,data,setup,units,tenantType,allow}:{
  session:Session;data:Data;setup:any;units:Unit[];tenantType:string;
  allow:(module:string,action:string)=>boolean;
}){
  const academic=isAcademicTenant(tenantType);
  const admin=isAdmin(session);
  const learner=isLearner(session);
  const config=trainingDashboards[tenantType]||baseTrainingDashboard;
  const count=(key:string)=>currentRecords(data,key).length;
  const departmentCount=units.filter(u=>['department','sub-department','sub department'].includes(norm(u.kind))).length;
  const publishedCourses=currentRecords(data,'courses').filter(currentPublished);
  const activeLearners=records(data,'users').filter(u=>norm(u.status)==='active'&&isLearnerRole(u.role));
  const offerings=currentRecords(data,'offerings');
  const activeOfferings=offerings.filter(o=>norm(o.status)==='active');
  const activeLearnerIds=new Set(activeLearners.map(u=>u.id));
  const offeredIds=new Set(offerings.filter(o=>['active','scheduled','completed'].includes(norm(o.status))).map(o=>o.id));
  const allocated=records(data,'registrations').some(r=>liveRegistration(r)&&offeredIds.has(r.offering)&&activeLearnerIds.has(r.student||r.learner));
  const policies=Array.isArray(setup.policies)?setup.policies:[];
  const courseEnabled=allow('Course Management','view');
  const userEnabled=allow('User Management','view');
  const trainingEnabled=allow('Academic Management','view');
  const institutionEnabled=allow('Institution Management','view');
  const settingsEnabled=allow('Settings & Controls','view');

  let stats:Metric[];
  let checks:Check[];
  let quick:QuickAction[];
  let sectionTitle='Institution readiness';
  let note='Complete the shared foundation before creating courses.';

  if(learner){
    // Learner dashboard only uses this learner's existing registrations.
    const ownRegistrations=records(data,'registrations').filter(r=>liveRegistration(r)&&!!session.userId&&(r.student===session.userId||r.learner===session.userId));
    const ownIds=new Set(ownRegistrations.map(r=>r.offering));
    const ownOfferings=offerings.filter(o=>ownIds.has(o.id)&&['active','scheduled','completed'].includes(norm(o.status)));
    const courseModuleEnabled=!records(data,'modules').some(r=>r.module==='Course Management'&&r.enabled==='No');
    stats=[
      ['Assigned Offerings',ownOfferings.length,'book','#2D4CC8'],
      ['Active Offerings',ownOfferings.filter(o=>norm(o.status)==='active').length,'calendar','#087D85'],
      ['Scheduled Offerings',ownOfferings.filter(o=>norm(o.status)==='scheduled').length,'calendar','#C05512'],
      ['Completed Offerings',ownOfferings.filter(o=>norm(o.status)==='completed').length,'clipboard-check','#218252'],
    ];
    if(!courseModuleEnabled)stats=stats.map(([name,_value,icon,color]):Metric=>[name,'—',icon,color]);
    checks=[['Active learner account',true],...(courseModuleEnabled?[['Course allocation',ownOfferings.length>0] as Check]:[])];
    quick=[
      ['My Courses','/course-management/learner?view=My%20Courses','book','Course Management','view'],
      ['My Learning Paths','/course-management/learning-paths','network','Course Management','view'],
      ['Learning Schedule','/course-management/learner?view=Learning%20Schedule','calendar','Course Management','view'],
      ['My Performance','/course-management/learner?view=My%20Performance','chart-up','Course Management','view'],
    ];
    // The existing learner routes enforce offering-level access.
    if(!courseModuleEnabled)quick=[];
    sectionTitle='Learning readiness';
    note='Open your assigned courses. A learning path is not required for standalone learning.';
  }else if(!admin){
    // Do not expose institution-wide learner or course totals on a staff
    // dashboard when the user may only have department-level permissions.
    stats=[
      ['Course Management',courseEnabled?'Enabled':'Restricted','book','#2D4CC8'],
      ['User Management',userEnabled?'Enabled':'Restricted','user-multiple','#087D85'],
      [academic?'Academic Management':'Training Management',trainingEnabled?'Enabled':'Restricted','network','#67096E'],
      ['Settings & Controls',settingsEnabled?'Enabled':'Restricted','settings','#526071'],
    ];
    checks=[
      ['Institution Setup',!!setup.complete],
      ['Course Management access',courseEnabled],
    ];
    quick=[
      ['All Courses','/course-management/all-courses','book','Course Management','view'],
      ['Create Course','/course-management/create-course','file','Course Management','create'],
      ['Course Offerings','/course-management/offerings','calendar','Course Management','view'],
      ['Course Reports','/course-management/reports','chart-up','Reports & Analytics','view'],
    ];
    sectionTitle='Workspace readiness';
    note='Available actions follow your assigned role and permissions.';
  }else if(academic){
    stats=[
      ['Campuses',institutionEnabled?units.filter(u=>u.kind==='Campus').length:'—','building','#67096E'],
      ['Schools',institutionEnabled?units.filter(u=>u.kind==='School').length:'—','graduation-cap','#2D4CC8'],
      ['Departments',institutionEnabled?departmentCount:'—','network','#087D85'],
      ['Programmes',trainingEnabled?count('programmes'):'—','book','#C05512'],
    ];
    checks=[
      ...(institutionEnabled?[['Institution Setup',!!setup.complete] as Check]:[]),
      ...(settingsEnabled?[['Settings & Permissions',!!data.permissions?.length] as Check]:[]),
      ...(userEnabled?[['User Management',!!data.users?.length] as Check]:[]),
      ...(allow('Regulatory Frameworks','view')?[['Regulatory Frameworks',!!policies.length] as Check]:[]),
      ...(allow('Credit Management','view')?[['Credit Frameworks',!!data.credits?.length] as Check]:[]),
      ...(trainingEnabled?[
        ['Academic Structure',!!data.years?.length&&!!data.terms?.length] as Check,
        ['Programme Setup',!!data.programmes?.length] as Check,
        ['Curriculum Framework',!!data.curricula?.length] as Check,
      ]:[]),
    ];
    quick=[
      ['Add User','/user-management','user-multiple','User Management','create'],
      ['Permissions','/settings?tab=permissions','settings','Settings & Controls','create'],
      ['Create Programme','/academic-management?tab=programmes','graduation-cap','Academic Management','create'],
      ['Academic Year','/academic-management?tab=years','calendar','Academic Management','create'],
    ];
    note='Academic courses use the applicable programme and curriculum. Standalone courses do not require academic frameworks or a learning path.';
  }else{
    stats=config.stats(count,departmentCount,activeLearners.length,publishedCourses.length,activeOfferings.length).map(metric=>{
      const label=metric[0];
      const visible=label===config.learnerLabel?userEnabled:
        ['Published Courses','Active Offerings'].includes(label)?courseEnabled:
        ['Departments','Organisation Units'].includes(label)?institutionEnabled:trainingEnabled;
      // Distinguish disabled/restricted data from a genuine recorded zero.
      return [metric[0],visible?metric[1]:'—',metric[2],metric[3]] as Metric;
    });
    checks=[
      ...(institutionEnabled?[['Institution Setup',!!setup.complete] as Check]:[]),
      ...(settingsEnabled?[['Settings & Permissions',!!data.permissions?.length,true] as Check]:[]),
      ...(userEnabled?[['User Management',records(data,'users').some(u=>norm(u.status)==='active')] as Check]:[]),
      ...(trainingEnabled&&config.frameworkKeys.length?[[config.frameworkLabel,config.frameworkKeys.some(key=>count(key)>0),true] as Check]:[]),
      ...(courseEnabled?[
        ['Published Courses',publishedCourses.length>0] as Check,
        ['Active Offerings',activeOfferings.length>0] as Check,
        ['Learner Allocation',allocated] as Check,
        ['Learning Paths',records(data,'learningPaths').some(p=>norm(p.status)==='published'&&p.mode===({Corporate:'corporate',NGO:'ngo',Government:'government','Skill Academy':'academy',Bootcamp:'bootcamp'} as Record<string,string>)[tenantType]),true] as Check,
      ]:[]),
    ];
    quick=[
      [tenantType==='Corporate'?'Add Employee':tenantType==='Government'?'Add Officer':tenantType==='NGO'?'Add Beneficiary':tenantType==='Skill Academy'?'Add Trainee':'Add Learner','/user-management','user-multiple','User Management','create'],
      ['Permissions','/settings?tab=permissions','settings','Settings & Controls','create'],
      ['Create Course','/course-management/create-course','book','Course Management','create'],
      ['Course Offerings','/course-management/offerings','calendar','Course Management','create'],
    ];
    sectionTitle='Organisation readiness';
    note='Create and deliver standalone courses after institution setup. Training frameworks and learning paths are optional unless your selected training model requires them.';
  }

  const actionsAvailable=learner?quick:quick.filter(a=>allow(a[3],a[4]||'view'));

  return <>
    <div className={s.stats}>
      {stats.map(([name,value,icon,color])=>(
        <article key={name} className={s.stat}>
          <span style={{color}}><Asset name={icon}/></span>
          <h2 style={{color}}>{value}</h2>
          <small>{name}</small>
        </article>
      ))}
    </div>
    <div className={s.dashboardGrid}>
      <section className={s.card}>
        <h2>{sectionTitle}</h2>
        {checks.map(([name,value,optional])=>(
          <div className={s.readiness} key={name}>
            <div>
              <span>{name}{optional?' (optional)':''}</span>
              <strong style={{color:value?'#218252':'#526071'}}>
                {value?'Ready':optional?'Not configured':'Pending'}
              </strong>
            </div>
            <div className={s.track}><span style={{width:value?'100%':'0%'}}/></div>
          </div>
        ))}
        {!checks.length&&<p>No readiness details available for your permissions.</p>}
      </section>
      <section className={s.card}>
        <h2>Quick actions</h2>
        <div className={s.quick}>
          {actionsAvailable.map(([name,url,icon])=>(
            <Link key={name} href={url}><Asset name={icon}/>{name}</Link>
          ))}
        </div>
        {!actionsAvailable.length&&<p>No actions available for your permissions.</p>}
        <p className={s.note}>{note}</p>
      </section>
    </div>
  </>;
}

export default function Foundation({area='Dashboard'}:{area?:string}){const router=useRouter();const [session,setSession]=useState<Session|null>(null);const [data,setData]=useState<Data>({});const [setup,setSetup]=useState<any>({});const [tab,setTab]=useState('');const [form,setForm]=useState<Record<string,string>>({});const [editing,setEditing]=useState('');const [message,setMessage]=useState('');const [search,setSearch]=useState('');const [collapsed,setCollapsed]=useState(false);const [opened,setOpened]=useState<string[]>([area]);const [logoFailed,setLogoFailed]=useState(false);
useEffect(()=>{
  function refresh(){
    const v=readSession();
    if(!v?.institutionId){setSession(null);router.replace('/');return}
    const r=registry(),institution=r.institutions.find(i=>i.id===v.institutionId);
    if(!institution?.enabled){setSession(null);router.replace('/');return}
    if(institution.handoff!=='Accepted'){setSession(null);router.replace(isAdmin(v)?'/course-management/handoff':'/');return}
    const registeredType=r.tenants.find(t=>t.id===institution.tenantId)?.type;
    if(!registeredType){setSession(null);router.replace('/');return}
    const type=normalizeTenantType(registeredType);
    setSession({...v,tenant:type,tenantType:type,institution:institution.name,tenantId:institution.tenantId});
    setData(load(institution.id));
    try{setSetup(JSON.parse(localStorage.getItem(setupKey(institution.id))||'{}')||{})}
    catch{setSetup({})}
  }
  setCollapsed(window.innerWidth<=700);
  setTab(new URLSearchParams(window.location.search).get('tab')||'');
  refresh();
  window.addEventListener('storage',refresh);
  window.addEventListener('focus',refresh);
  return ()=>{window.removeEventListener('storage',refresh);window.removeEventListener('focus',refresh)};
},[router]);
const id=session?.institutionId||'';const admin=isAdmin(session);const tenantType=normalizeTenantType(getTenantType(session)||session?.tenant||'');const academic=isAcademicTenant(tenantType);const units:Unit[]=Array.isArray(setup.units)?setup.units:[];const roles=rolesForTenant(tenantType);const tenantAdminRole=getTenantRoles(tenantType).admin;const names=(key:string)=> (data[key]||[]).map(r=>r.name);const departments=units.filter(u=>['Department','Sub-department'].includes(u.kind));const levels=departments.find(u=>u.id===form.department)?.academicLevels||[];const policies:{id:string;name:string;level:string;unitId:string;scope:string;pattern:string}[]=setup.policies||[];
const config:Record<string,{title:string;fields:Field[]}>= {modules:{title:'Module controls',fields:[f('module','Module',modules),f('enabled','Enabled',['Yes','No'])]},permissions:{title:'Role permissions',fields:[f('role','Actor',roles),f('module','Module',modules),f('action','Action',actions),f('allowed','Allowed',['Yes','No'])]},overrides:{title:'Individual permissions',fields:[f('email','User email',(data.users||[]).map(r=>r.email)),f('module','Module',modules),f('action','Action',actions),f('allowed','Allowed',['Yes','No'])]},workflows:{title:'Approval workflows',fields:[f('name','Workflow name'),f('module','Module',modules),f('creator','Creator',roles),f('reviewer','Reviewer',[tenantAdminRole,...roles]),f('approver','Approver',[tenantAdminRole,...roles])]},users:{title:'User directory',fields:[f('name','Full name'),f('email','Email',undefined,'email'),f('role','Actor',roles),f('scope','Assigned unit',units.map(u=>u.id)),f('status','Status',['Active','Inactive'])]},years:{title:'Academic years',fields:[f('name','Academic year'),f('start','Start date',undefined,'date'),f('end','End date',undefined,'date')]},terms:{title:'Academic terms',fields:[f('name','Term name'),f('year','Academic year',names('years')),f('start','Start date',undefined,'date'),f('end','End date',undefined,'date')]},credits:{title:'Credit frameworks',fields:[f('name','Framework name'),f('policy','Academic policy',policies.map(p=>p.id)),f('reference','Approved reference'),f('hours','Learning hours per credit',undefined,'number'),f('effective','Effective date',undefined,'date')]},programmes:{title:'Programmes',fields:[f('name','Programme name'),f('code','Programme code'),f('department','Department',departments.map(u=>u.id)),f('level','Academic level',levels),f('policy','Academic policy',policies.filter(p=>(!p.level||p.level===form.level)&&(p.scope==='Institution'||p.unitId===form.department||p.unitId===departments.find(u=>u.id===form.department)?.parent)).map(p=>p.id)),f('qualification','Qualification'),f('duration','Duration (years)',undefined,'number'),f('periods','Number of terms / phases',undefined,'number'),f('credit','Credit framework',names('credits'),undefined,true)]},curricula:{title:'Curriculum schemes',fields:[f('name','Scheme name'),f('programme','Programme',names('programmes')),f('version','Version'),f('year','Effective academic year',names('years')),f('credits','Required credits',undefined,'number',true),f('categories','Course categories'),f('status','Status',['Draft','Submitted'])]}};
const tabs:Record<string,string[]>={'Settings & Controls':sections.map(x=>x[0]),'User Management':userSections.map(x=>x[0]),'Academic Management':['years','terms','programmes','curricula'],'Credit Management':['credits']};const current=tabs[area]?.includes(tab)?tab:tabs[area]?.[0];const cfg=current?config[current]:undefined;const rows=current?data[current]||[]:[];const can=(action:string)=>!!session&&permitted(id,session.role,session.email,area,action);const label=(v:string)=>units.find(u=>u.id===v)?.name||policies.find(p=>p.id===v)?.name||v;
function reset(){setForm({});setEditing('');setMessage('')}
function submit(e:React.FormEvent){e.preventDefault();if(!current||!cfg||!can(editing?'edit':'create'))return;if(!setup.complete&&area!=='Settings & Controls'){setMessage('Complete Institution Setup first.');return}for(const field of cfg.fields){const v=form[field.key]||'';if(!field.optional&&!v.trim()){setMessage('Complete '+field.label);return}if(v&&field.options&&!field.options.includes(v)){setMessage('Select valid '+field.label);return}if(v&&field.type==='number'&&(!Number.isFinite(Number(v))||Number(v)<=0)){setMessage('Enter a positive '+field.label);return}}if(form.start&&form.end&&form.end<form.start){setMessage('End date must follow start date.');return}if(current==='terms'){const y=(data.years||[]).find(r=>r.name===form.year);if(!y||form.start<y.start||form.end>y.end){setMessage('Term must be within academic year.');return}}const keys=current==='permissions'?['role','module','action']:current==='overrides'?['email','module','action']:current==='modules'?['module']:current==='users'?['email']:['name'];if(rows.some(r=>r.id!==editing&&keys.every(k=>r[k]?.toLowerCase()===form[k]?.toLowerCase()))){setMessage('Record already exists.');return}const next={...data,[current]:[...rows.filter(r=>r.id!==editing),{...form,id:editing||crypto.randomUUID()}]};save(id,next);setData(next);reset();setMessage('Record saved successfully.');}
if(!session)return <main className={s.loading}>Opening workspace…</main>;return <div className={s.shell}><Sidebar collapsed={collapsed} moduleView active={area} onToggle={()=>setCollapsed(v=>!v)} onNavigate={()=>{}} onLogout={()=>{sessionStorage.removeItem('neurolxp-course-session');router.replace('/')}}/><div className={s.workspace}><Header institution={session.institution||''} onToggle={()=>setCollapsed(v=>!v)} onLogout={()=>{sessionStorage.removeItem('neurolxp-course-session');router.replace('/')}}/><main className={s.main}><small>Home / {area}</small><h1>{area==='Dashboard'?`Welcome, ${session.role}`:area}</h1><p>{session.institution} · {session.tenant}</p>{area!=='Dashboard'&&can('view')&&!!tabs[area]?.length&&<div className={nav.workspaceTabs}>{tabs[area].map(k=><button type="button" key={k} className={`${nav.childItem} ${current===k?nav.childActive:''}`} onClick={()=>{setTab(k);reset();setSearch('')}}>{area==='User Management'?userSections.find(x=>x[0]===k)?.[1]:area==='Settings & Controls'?sections.find(x=>x[0]===k)?.[1]:config[k]?.title||k}</button>)}</div>}{area==='Dashboard'?<DashboardPanel session={session} data={data} setup={setup} units={units} tenantType={tenantType} allow={(module,action)=>permitted(id,session.role,session.email,module,action)}/>:!can('view')?<section className={s.card}>Access restricted.</section>:area==='Settings & Controls'?admin?<Settings data={data} id={id} email={session.email} roles={roles} units={units} tab={current||'overview'} onTab={setTab} onData={setData}/>:<section className={s.card}>Only institution administrators can change access controls.</section>:area==='User Management'?admin?<Users data={data} id={id} email={session.email} roles={roles} units={units} tab={current||'overview'} onTab={setTab} onData={setData} can={can} institution={session.institution||''}/>:<section className={s.card}>User administration is restricted to institution administrators.</section>:area==='Institution Management'?<section className={s.card}><h2>Institution Setup</h2><p>{setup.complete?'Completed':'Pending'}</p>{admin&&<Link href="/course-management/institution-setup">Open seven-step Institution Setup →</Link>}<h3>Organisation structure</h3>{units.map(u=><p key={u.id}>{u.kind} · {u.name}</p>)}</section>:area==='Regulatory Frameworks'?<section className={s.card}><h2>{academic?'Inherited academic policies':'Inherited training policies'}</h2>{policies.map(p=><p key={p.id}>{p.name} · {p.pattern} · {p.level}</p>)}{admin&&<Link href="/course-management/institution-setup">Manage authority registry and policies →</Link>}</section>:cfg&&<><nav className={s.tabs}>{tabs[area].map(t=><button key={t} className={current===t?s.active:''} onClick={()=>{setTab(t);reset();setSearch('')}}>{config[t].title}</button>)}</nav>{(can('create')||editing)&&<form className={s.card} onSubmit={submit}><h2 className={s.sectionTitle}><span style={{color:colors[area]}}><Asset name={icons[area]}/></span>{editing?'Edit':'Add'} {cfg.title}</h2><div className={s.grid}>{cfg.fields.map(field=><label key={field.key}>{field.label}{!field.optional&&' *'}{field.options?<select required={!field.optional} value={form[field.key]||''} onChange={e=>setForm(o=>({...o,[field.key]:e.target.value,...(field.key==='department'?{level:'',policy:''}:field.key==='level'?{policy:''}:{})}))}><option value="">Select {field.label}</option>{field.options.map(v=><option key={v} value={v}>{label(v)}</option>)}</select>:<input required={!field.optional} type={field.type||'text'} value={form[field.key]||''} onChange={e=>setForm(o=>({...o,[field.key]:e.target.value}))}/>}</label>)}</div><div className={s.buttons}><button type="button" onClick={reset}>Clear</button><button className={s.primary}>Save record</button></div></form>}{message&&<p role="status" className={`${s.message} ${message.includes('successfully')?s.success:s.error}`}>{message}</p>}<section className={s.card}><h2>{cfg.title} · {rows.length}</h2><input placeholder="Search records" value={search} onChange={e=>setSearch(e.target.value)}/><div className={s.table}><table><thead><tr>{cfg.fields.map(f=><th key={f.key}>{f.label}</th>)}<th>Actions</th></tr></thead><tbody>{rows.filter(r=>Object.values(r).join(' ').toLowerCase().includes(search.toLowerCase())).map(r=><tr key={r.id}>{cfg.fields.map(f=><td key={f.key}>{label(r[f.key]||'—')}</td>)}<td>{can('edit')&&<button onClick={()=>{setEditing(r.id);setForm(r);setMessage('')}}>Edit</button>}</td></tr>)}</tbody></table>{!rows.length&&<p>No records yet.</p>}</div></section></>}</main></div></div>}
