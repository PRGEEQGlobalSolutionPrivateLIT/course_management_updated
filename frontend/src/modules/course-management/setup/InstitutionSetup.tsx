
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { load, save as saveFoundation } from '../../foundation/store';
import Academic from '../../academic-management/Academic';
import Header from '../components/Header';
import Sidebar from '../components/Sidebar';
import shell from '../dashboards/CourseDashboard.module.css';
import s from './InstitutionSetup.module.css';
import { HOME, BASE, readSession, can } from '../config/access';
import { registry, setupKey } from '../../administration/registry';

const sequence=[0,1,2,9,7,8,4,5,6];
const combined=['Institution Profile & Authorities','Organisation & Academic Framework','Credit Framework','Academic & Programme Configuration','Accreditation & Governance','Review & Activate'];
const stepGroups=[[0,1],[2],[9],[7,8],[4,5],[6]];
const groupOf=(n:number)=>Math.max(0,stepGroups.findIndex(g=>g.includes(n)));
const home = HOME;
const base = BASE;

const steps = [
  'Institution profile',
  'Affiliation & awarding body',
  'Organisation structure',
  'Academic policies',
  'Authority & delegation',
  'Data ownership & integrations',
  'Review & complete',
];

const stepDescriptions = [
  'Verify the institutional details inherited from registration.',
  'Register applicable affiliating, awarding and regulatory authorities.',
  'Build your campus, school and department hierarchy.',
  'Configure academic rules for each applicable discipline and level.',
  'Identify the responsible academic and administrative authorities.',
  'Define the source and ownership of institutional records.',
  'Review your configuration before completing setup.',
];
const stepColors = ['#2D4CC8','#67096E','#087D85','#C05512','#2D4CC8','#087D85','#218252'];
function SetupIcon({ index }: { index: number }) {
  const paths = ['M3 21h18M5 21V9l7-5 7 5v12M9 21v-5h6v5M9 11h.01M15 11h.01','M12 3l9 4v5c0 5-9 9-9 9s-9-4-9-9V7zM8 12l3 3 5-6','M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4','M5 3h14v18H5zM8 8h8M8 12h8M8 16h5','M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21v-3a8 8 0 0 1 16 0v3','M4 6c0-4 16-4 16 0v12c0 4-16 4-16 0zM4 6c0 4 16 4 16 0M4 12c0 4 16 4 16 0','M5 3h14v18H5zM8 12l3 3 5-6'];
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[index]}/></svg>;
}

type Session = {
  tenant: string;
  institution: string;
  role: string;
  demo: boolean;
  institutionId?: string | null;
};

type Field = {
  key: string;
  label: string;
  options?: string[];
  type?: string;
  optional?: boolean;
};

const f = (
  key: string,
  label: string,
  options?: string[],
  type?: string,
  optional = false
): Field => ({
  key,
  label,
  options,
  type,
  optional,
});

const fields: Field[][] = [
  [
    f('name', 'Institution name'),
    f('code', 'Institution code'),
    f('country', 'Country'),
    f('state', 'State'),
    f('timezone', 'Timezone'),
    f('language', 'Language'),
    f('administrator', 'Administrator'),
    f('contact', 'Contact email', undefined, 'email'),
    ...[['classification','Institution classification'],['shortName','Short name'],['established','Established year'],['city','City'],['postalCode','Postal code'],['address','Registered address'],['website','Official website'],['phone','Official phone'],['representative','Representative name'],['designation','Representative designation']].map(([k,l])=>f(k,l,undefined,undefined,true)),
  ],
  [
    f('kind', 'Institution type', [
      'University',
      'Affiliated College',
      'Autonomous College',
      'Constituent College',
      'Independent College',
      'Other',
    ]),
    f('awarding', 'Awarding body'),
    f('affiliation', 'Affiliating university', undefined, undefined, true),
    f('reference', 'Affiliation / authority reference'),
    f('effective', 'Effective date', undefined, 'date'),
    f('evidence', 'Evidence reference'),
  ],
  [],
  [
    f('pattern', 'Academic pattern', [
      'Semester',
      'Trimester',
      'Annual',
      'Flexible',
    ]),
    f('policy', 'Policy reference'),
    f('revision', 'Policy revision'),
    f('credit', 'Credit framework'),
    f('grading', 'Grading policy reference'),
    f('attendance', 'Attendance policy reference'),
    f('policyDate', 'Effective date', undefined, 'date'),
  ],
  [
    f('approver', 'Academic approver'),
    f('exam', 'Examination controller'),
    f('creditOfficer', 'Credit officer'),
    f('quality', 'Quality / accreditation officer'),
  ],
  [
    f('source', 'Source system', [
      'Manual entry',
      'ERP',
      'Student information system',
      'Other',
    ]),
    f('dataset', 'Dataset / records'),
    f('owner', 'Correction owner'),
    f('schema', 'Import schema reference', undefined, undefined, true),
  ],
];

type Unit = {
  id: string;
  kind: string;
  name: string;
  code: string;
  parent: string;
  metadata?: Record<string,string>;
  academicLevels?: string[];
  discipline?: string;
  authority?: string;
  awarding?: string;
  affiliation?: string;
};

const levels = ['Certificate','Diploma','UG','PG','PG Diploma','Doctoral','Foundation','Other'];
const disciplines = ['Engineering','Medical (MBBS)','Nursing','Management','Diploma / Polytechnic','Pharmacy','Law','Dental Sciences','Architecture','Teacher Education','Arts and Science','Arts','Science','Humanities','Social Sciences','Natural Sciences','Physical Sciences','Life Sciences','Computer Science & IT','Languages','Fine Arts','Interdisciplinary Studies','Commerce','Skill Education','General / Other'];
const patterns = ['Semester','Trimester','Annual','Phase-based','Modular','Flexible'];
const frameworks = ['CBCS','University credit scheme','Competency-based medical curriculum','Nursing curriculum','Technical education curriculum','Non-credit framework','Other'];
const gradingSystems = ['10-point CGPA','4-point GPA','Percentage / marks','Competency-based','Pass / Fail','Other'];
const authorities = ['UGC','AICTE','NMC','INC','State nursing council','State technical education authority','University / awarding body','Other'];
type Policy = { id:string; name:string; scope:string; unitId:string; level:string; discipline:string; authority:string; awarding:string; pattern:string; reference:string; revision:string; credit:string; gradingSystem:string; grading:string; attendance:string; theory:string; practical:string; effective:string; until:string; extra:string; };
const blankPolicy: Policy = {id:'',name:'',scope:'Institution',unitId:'',level:'',discipline:'',authority:'',awarding:'',pattern:'',reference:'',revision:'',credit:'',gradingSystem:'',grading:'',attendance:'',theory:'',practical:'',effective:'',until:'',extra:''};
function inherited(unit:Unit|undefined, units:Unit[], key:'discipline'|'authority'|'awarding'|'affiliation'):string { const seen=new Set<string>(); while(unit && !seen.has(unit.id)){seen.add(unit.id); if(unit[key])return unit[key] || ''; unit=units.find(u=>u.id===unit?.parent);} return ''; }
const academicUnit = (kind:string) => ['School','Department','Sub-department'].includes(kind);
function policyError(p:Policy, units:Unit[]) {
 const target=units.find(u=>u.id===p.unitId);
 if(p.scope!=='Institution' && (!target || target.kind!==p.scope)) return 'Select a valid policy organisation unit.';
 if(target?.academicLevels?.length && p.level && !target.academicLevels.includes(p.level)) return 'Select an academic level offered by the unit.';
 for(const k of ['name','discipline','awarding','pattern','reference','revision','credit','gradingSystem','grading','attendance','effective'] as const) if(!p[k].trim()) return `Enter or select ${k}.`;
 if(p.until && p.until<p.effective) return 'Valid until must not precede the effective date.';
 for(const v of [p.theory,p.practical]) if(v!=='' && (!Number.isFinite(Number(v)) || Number(v)<0 || Number(v)>100)) return 'Attendance must be between 0 and 100.';
 return '';
}
type AuthorityRecord = {id:string; kind:string; name:string; reference:string; effective:string; until?:string; status?:string; level?:string; evidence?:string};
const emptyAuthority: AuthorityRecord = {id:'',kind:'Regulatory body',name:'',reference:'',effective:'',until:'',status:'',level:'',evidence:''};
type Draft = {
  values: Record<string, string>;
  units: Unit[];
  policies?: Policy[];
  authorities?: string[];
  authorityRecords?: AuthorityRecord[];
  step: number;
  complete: boolean;
};

const unitTypes = [
  'Campus',
  'School',
  'Department',
  'Sub-department',
  'Centre',
  'Administrative Unit',
];

const allowedParents: Record<string, string[]> = {
  Campus: [],
  School: ['Campus'],
  Department: ['Campus', 'School'],
  'Sub-department': ['Department'],
  Centre: ['Campus', 'School'],
  'Administrative Unit': ['Campus', 'School', 'Department'],
};

const emptyUnit = {
  metadata: {} as Record<string,string>,
  kind: 'Campus',
  name: '',
  code: '',
  parent: '',
  academicLevels: [] as string[],
  discipline: '',
  authority: '',
  awarding: '',
  affiliation: '',
};

/* =========================================
   ORGANISATION ICONS
========================================= */

function UnitIcon({ kind }: { kind: string }) {
  const common = {
    width: 21,
    height: 21,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  };

  if (kind === 'Campus') {
    return (
      <svg {...common} style={{ color: '#67096E' }}>
        <rect x="3" y="3" width="13" height="18" rx="1" />
        <path d="M16 9h5v12H3M7 7h1m3 0h1M7 11h1m3 0h1M7 15h1m3 0h1M9 21v-3" />
      </svg>
    );
  }

  if (kind === 'School') {
    return (
      <svg {...common} style={{ color: '#2D4CC8' }}>
        <path d="m2 10 10-5 10 5-10 5-10-5Z" />
        <path d="M6 12v5c4 3 8 3 12 0v-5M22 10v6" />
      </svg>
    );
  }

  if (kind === 'Centre') {
    return (
      <svg {...common} style={{ color: '#C05512' }}>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="4" />
      </svg>
    );
  }

  if (kind === 'Administrative Unit') {
    return (
      <svg {...common} style={{ color: '#526071' }}>
        <rect x="3" y="7" width="18" height="14" rx="2" />
        <path d="M8 7V3h8v4M3 12h18M10 12v3h4v-3" />
      </svg>
    );
  }

  return (
    <svg
      {...common}
      style={{
        color: kind === 'Sub-department' ? '#C05512' : '#087D85',
      }}
    >
      <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10H3Z" />
    </svg>
  );
}


/* =========================================
   HIERARCHY HELPERS
========================================= */

function isDescendant(
  units: Unit[],
  candidateId: string,
  ancestorId: string
): boolean {
  const visited = new Set<string>();
  let current = units.find((u) => u.id === candidateId);

  while (current) {
    if (current.id === ancestorId) return true;

    if (visited.has(current.id)) return true;

    visited.add(current.id);

    current = units.find((u) => u.id === current?.parent);
  }

  return false;
}

function validateHierarchy(units: Unit[]): string {
  const ids = new Set<string>();
  const codes = new Set<string>();

  for (const u of units) {
    if (ids.has(u.id)) {
      return 'Duplicate organisation unit detected.';
    }

    ids.add(u.id);

    if (!u.name.trim() || !u.code.trim()) {
      return 'Every organisation unit requires a name and code.';
    }

    const code = u.code.trim().toLowerCase();

    if (codes.has(code)) {
      return `Duplicate unit code: ${u.code}.`;
    }

    codes.add(code);

    if (u.kind === 'Campus') {
      if (u.parent) {
        return `Campus "${u.name}" cannot have a parent unit.`;
      }

      continue;
    }

    const parent = units.find((p) => p.id === u.parent);

    if (!parent) {
      return `Select a valid parent for "${u.name}".`;
    }

    if (!(allowedParents[u.kind] || []).includes(parent.kind)) {
      return `Invalid parent unit for "${u.name}".`;
    }

    if (isDescendant(units, parent.id, u.id)) {
      return `Circular parent relationship detected for "${u.name}".`;
    }
  }

  return '';
}

/* =========================================
   MAIN COMPONENT
========================================= */


const tenantSetup: Record<string, { titles:string[]; fields:string[][]; kinds:string[] }> = {
  Corporate:{titles:['Profile & Governance','Organisation Structure','Workforce Framework','Learning & Development','Governance & Ownership','Review & Activate'],fields:[['Registration reference','Industry'],[],['Job family','Job role','Designation','Career level'],['Training programme','Competency','Proficiency level','Compliance requirement'],['HR owner','L&D owner','Approver'],[]],kinds:['Head Office','Business Unit','Department','Team']},
  NGO:{titles:['Profile & Governance','Organisation Structure','Programme Framework','Learning & Impact','Governance & Ownership','Review & Activate'],fields:[['Registration reference','Focus area'],[],['Initiative','Project','Beneficiary group','Beneficiary stage'],['Learning programme','Impact indicator'],['Programme owner','Monitoring owner','Approver'],[]],kinds:['Head Office','Region','Field Office','Community Centre']},
  Government:{titles:['Profile & Authorities','Administrative Structure','Service & Cadre Framework','Capacity Building','Governance & Ownership','Review & Activate'],fields:[['Government authority','Official reference'],[],['Service','Cadre','Designation','Grade'],['Training programme','Training type','Competency'],['Department owner','Training owner','Approver'],[]],kinds:['Ministry','Department','Directorate','Region','District','Office']},
  'Skill Academy':{titles:['Profile & Authorities','Organisation Structure','Skill Framework','Training Programme Configuration','Governance & Ownership','Review & Activate'],fields:[['Certification authority','Recognition reference'],[],['Sector','Skill domain','Job role','Proficiency level'],['Training programme','Qualification','Practical hours','Theory hours'],['Academy owner','Training owner','Approver'],[]],kinds:['Centre','Division','Department','Lab']},
  Bootcamp:{titles:['Profile & Governance','Organisation Structure','Training Framework','Cohort & Programme Configuration','Governance & Ownership','Review & Activate'],fields:[['Registration reference','Training focus'],[],['Technology track','Skill','Proficiency level'],['Training programme','Cohort','Duration weeks','Project milestone'],['Programme owner','Mentor owner','Approver'],[]],kinds:['Centre','Division','Team']}
};
function TenantSetupWizard({draft,onSave,config}:{draft:Draft;onSave:(d:Draft)=>boolean;config:typeof tenantSetup[string]}) {
 const [state,setState]=useState<Draft>(draft);
 const [step,setStep]=useState(Number(draft.values.tenantSetupStep||0));
 const [notice,setNotice]=useState('');
 const [confirmed,setConfirmed]=useState(false);
 const [editing,setEditing]=useState(!draft.complete || new URLSearchParams(window.location.search).get('edit')==='1');
 const [unit,setUnit]=useState({id:'',kind:config.kinds[0],name:'',code:'',parent:''});
 const key=(n:number,label:string)=>`tenant:${n}:${label}`;
 const error=(n:number)=>n===1?(!state.units.length?'Add an organisation unit.':''):n===0&&['name','code','country','contact'].some(k=>!state.values[k]?.trim())?'Complete registration details.':config.fields[n].some(l=>!state.values[key(n,l)]?.trim())?'Complete all configuration fields.':config.fields[n].some(l=>/hours|weeks/i.test(l)&&(!Number.isFinite(Number(state.values[key(n,l)]))||Number(state.values[key(n,l)])<=0))?'Enter positive hours or duration.':'';
 function persist(next:number,complete=false){const value={...state,complete,values:{...state.values,tenantSetupStep:String(next)}};if(onSave(value)){setState(value);setStep(next);setNotice('Saved on this browser.');return true;}setNotice('Unable to save locally.');return false;}
 function add(){if(!unit.name.trim()||!unit.code.trim()){setNotice('Enter unit name and code.');return;}if(state.units.some(u=>u.code.toLowerCase()===unit.code.trim().toLowerCase())){setNotice('Unit code already exists.');return;}if(config.kinds.indexOf(unit.kind)>0&&!state.units.some(u=>u.id===unit.parent&&config.kinds.indexOf(u.kind)<config.kinds.indexOf(unit.kind))){setNotice('Select an eligible parent.');return;}setState(d=>({...d,units:[...d.units,{...unit,id:crypto.randomUUID(),name:unit.name.trim(),code:unit.code.trim()}]}));setUnit({id:'',kind:config.kinds[0],name:'',code:'',parent:''});setNotice('Unit added. Save draft to persist.');}
 return <><div className={s.hero}><div><h1>{state.values.tenantType} Setup</h1><p>{state.values.name}</p></div>{!editing&&<button onClick={()=>{setEditing(true);setStep(0);setConfirmed(false)}}>Edit setup</button>}</div>{editing?<div className={s.layout}><div className={s.steps}>{config.titles.map((title,n)=><button key={title} disabled={n>step} className={n===step?s.active:n<step?s.done:''} onClick={()=>{setStep(n);setConfirmed(false)}}><span className={s.stepIcon}>{n+1}</span><span className={s.stepLabel}><strong>{title}</strong></span></button>)}</div><section className={s.panel}><h2>{config.titles[step]}</h2>{step===0&&<div className={s.grid}>{['name','code','country','state','contact','administrator'].map(k=><label key={k}>{k}<input readOnly value={state.values[k]||''}/></label>)}</div>}{step===1?<><div className={s.grid}><label>Unit type<select value={unit.kind} onChange={e=>setUnit(u=>({...u,kind:e.target.value,parent:''}))}>{config.kinds.map(k=><option key={k}>{k}</option>)}</select></label><label>Name<input value={unit.name} onChange={e=>setUnit(u=>({...u,name:e.target.value}))}/></label><label>Code<input value={unit.code} onChange={e=>setUnit(u=>({...u,code:e.target.value}))}/></label>{unit.kind!==config.kinds[0]&&<label>Parent<select value={unit.parent} onChange={e=>setUnit(u=>({...u,parent:e.target.value}))}><option value="">Select parent</option>{state.units.filter(u=>config.kinds.indexOf(u.kind)<config.kinds.indexOf(unit.kind)).map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label>}</div><button onClick={add}>+ Add organisation unit</button><div className={s.units}>{state.units.map(u=><div key={u.id}><span>{u.kind} · {u.name} · {u.code}</span><button onClick={()=>{if(state.units.some(x=>x.parent===u.id)){setNotice('Remove child units first.');return;}setState(d=>({...d,units:d.units.filter(x=>x.id!==u.id)}));}}>Remove</button></div>)}</div></>:step<5?<div className={s.grid}>{config.fields[step].map(l=><label key={l}>{l}<input type={/hours|weeks/i.test(l)?'number':'text'} min={/hours|weeks/i.test(l)?1:undefined} value={state.values[key(step,l)]||''} onChange={e=>setState(d=>({...d,values:{...d.values,[key(step,l)]:e.target.value}}))}/></label>)}</div>:<><div className={s.review}>{config.titles.slice(0,5).map((title,n)=><section key={title}><h3>{title}</h3>{n===1?state.units.map(u=><p key={u.id}>{u.kind}: {u.name}</p>):config.fields[n].map(l=><p key={l}>{l}: {state.values[key(n,l)]||'Not configured'}</p>)}<button onClick={()=>{setStep(n);setConfirmed(false)}}>Edit</button></section>)}</div><label className={s.check}><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Confirm configuration</label></>}{notice&&<p role="status" className={s.message}>{notice}</p>}<div className={s.actions}>{step>0&&<button onClick={()=>{setStep(step-1);setConfirmed(false)}}>Back</button>}<button onClick={()=>persist(step)}>Save Draft</button><button className={s.primary} disabled={step===5&&!confirmed} onClick={()=>{const invalid=step===5?[0,1,2,3,4].find(n=>error(n)):error(step)?step:undefined;if(invalid!==undefined){setNotice(error(invalid));setStep(invalid);return;}if(step===5){if(persist(5,true))setEditing(false);}else persist(step+1);}}> {step===5?'Activate workspace':'Save & Continue'}</button></div></section></div>:<div className={s.overview}><section className={s.overviewCard}><h2>Workspace activated</h2><p>{state.units.length} organisation units</p>{config.titles.slice(0,5).map((title,n)=><section key={title}><h3>{title}</h3>{config.fields[n].map(l=><p key={l}>{l}: {state.values[key(n,l)]}</p>)}</section>)}</section></div>}</>;
}

export default function InstitutionSetup() {
  const router = useRouter();

  const [session, setSession] = useState<Session | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [overview, setOverview] = useState(false);
  const [dashboardTab,setDashboardTab]=useState<'overview'|'organisation'|'frameworks'|'groups'>('overview');
  const [detailId,setDetailId]=useState('');
  const [groupId,setGroupId]=useState('');
  const [groupTab,setGroupTab]=useState('Overview');
  const [schoolFilter,setSchoolFilter]=useState('');
  const [programmeId,setProgrammeId]=useState('');
  const [editingSetup, setEditingSetup] = useState(false);
  const [academicCounts, setAcademicCounts] = useState<Record<string, number>>({});
  function refreshCounts(id: string) { setAcademicCounts(Object.fromEntries(Object.entries(load(id)).map(([k,v])=>[k,v.length]))); }

  const [draft, setDraft] = useState<Draft>({
    values: {},
    units: [],
    step: 0,
    complete: false,
  });

  const [message, setMessage] = useState('');
  const [unit, setUnit] = useState({ ...emptyUnit });
  const [confirm, setConfirm] = useState(false);
  const [policy,setPolicy] = useState<Policy>({...blankPolicy});
  const [authority,setAuthority] = useState('');
  const [authorityForm,setAuthorityForm]=useState({...emptyAuthority});
  const [customAuthority,setCustomAuthority] = useState('');
  const policies = draft.policies || [];
  const records: AuthorityRecord[] = draft.authorityRecords || [
    ...(draft.authorities||[]).map(name=>({id:'legacy-reg-'+name,kind:'Regulatory body',name,reference:'',effective:''})),
    ...(['awarding','affiliation'] as const).filter(k=>draft.values[k]).map(k=>({id:'legacy-'+k,kind:k==='awarding'?'Awarding body':'Affiliating body',name:draft.values[k],reference:draft.values.reference||'',effective:draft.values.effective||''}))
  ];
  const names=(kind:string)=>records.filter(r=>r.kind===kind).map(r=>r.name);
  const regulatory=names('Regulatory body');
  const awarding=names('Awarding body');
  const affiliating=names('Affiliating body');
  const regulatedTenant=['University','College'].includes(session?.tenant||'');
  function storeRecords(next:AuthorityRecord[]){setDraft(d=>({...d,complete:false,authorityRecords:next,authorities:next.filter(r=>r.kind==='Regulatory body').map(r=>r.name)}));}
  function saveAuthority(){if(authorityForm.until && authorityForm.until<authorityForm.effective){setMessage('Valid until must not precede the effective date.');return;}const name=(authority==='Other'?customAuthority:authority).trim();if(!name||!authorityForm.reference.trim()||!authorityForm.effective){setMessage('Enter authority name, official reference and effective date.');return;}if(records.some(r=>r.id!==authorityForm.id&&r.kind===authorityForm.kind&&r.name.toLowerCase()===name.toLowerCase())){setMessage('Authority already registered.');return;}const old=records.find(r=>r.id===authorityForm.id);if(old&&(old.name!==name||old.kind!==authorityForm.kind)&&authorityUsed(old.name)){setMessage('Remove linked mappings before renaming this authority.');return;}const record={...authorityForm,name,id:authorityForm.id||crypto.randomUUID()};storeRecords(authorityForm.id?records.map(r=>r.id===record.id?record:r):[...records,record]);setAuthorityForm({...emptyAuthority});setAuthority('');setCustomAuthority('');setMessage('Authority saved successfully.');}
  function authorityUsed(name:string){return draft.units.some(u=>[u.authority,u.awarding,u.affiliation].includes(name))||policies.some(p=>[p.authority,p.awarding].includes(name));}

  const selectedUnit = draft.units.find(u=>u.id===policy.unitId);
  const policyLevels = Array.from(new Set(draft.units.filter(u=>!selectedUnit || isDescendant(draft.units,u.id,selectedUnit.id)).flatMap(u=>u.academicLevels||[])));
  
  const resolvedPolicy:Policy={...policy,awarding:inherited(selectedUnit,draft.units,'awarding')||(awarding.length===1?awarding[0]:policy.awarding),discipline:inherited(selectedUnit,draft.units,'discipline')||policy.discipline,authority:inherited(selectedUnit,draft.units,'authority')||policy.authority};
  function updatePolicy(k:keyof Policy,v:string){setPolicy(p=>({...p,[k]:v,...(k==='scope'?{unitId:'',level:''}:k==='unitId'?{level:''}:{})}));setMessage('');}
  function addPolicy(){
    const e=policyError(resolvedPolicy,draft.units); if(!e && (resolvedPolicy.authority && !regulatory.includes(resolvedPolicy.authority)) || !awarding.includes(resolvedPolicy.awarding)){setMessage('Select an authority registered in Step 1.');return;} if(e){setMessage(e);return;}
    if(policies.some(p=>p.id!==policy.id && p.scope===policy.scope && p.unitId===policy.unitId && p.level===policy.level && p.discipline===resolvedPolicy.discipline && p.revision.toLowerCase()===policy.revision.toLowerCase())){setMessage('A policy for this scope, discipline, level and revision already exists.');return;}
    const record={...resolvedPolicy,id:policy.id||crypto.randomUUID()};
    if(!session?.institutionId){setMessage('Institution ID missing.');return;}
    const d=load(session.institutionId);const existing=(d.frameworks||[]).find(r=>r.policy===record.id);const profile={...existing,id:existing?.id||crypto.randomUUID(),name:record.name,code:record.reference,authority:records.find(r=>r.name===(record.authority||record.awarding)&&r.kind===(record.authority?'Regulatory body':'Awarding body'))?.id||'',policy:record.id,reference:record.reference,version:record.revision,effective:record.effective,status:'Draft'};
    const mappings=draft.units.filter(u=>academicUnit(u.kind)&&applicablePolicies(u,draft.units,[record]).length).flatMap(u=>(u.academicLevels||[]).filter(l=>!record.level||record.level===l).map(level=>({id:crypto.randomUUID(),framework:profile.id,unit:u.id,level,status:'Saved'})));
    try{saveFoundation(session.institutionId,{...d,frameworks:[...(d.frameworks||[]).filter(r=>r.id!==profile.id),profile],applicability:[...(d.applicability||[]).filter(r=>r.framework!==profile.id),...mappings]});}catch{setMessage('Unable to save framework.');return;}
    save({...draft,complete:false,policies:policy.id?policies.map(p=>p.id===policy.id?record:p):[...policies,record]});
    setPolicy({...blankPolicy});setMessage('Academic policy saved successfully.');
  }
  function selectField(label:string,value:string,options:string[],onChange:(v:string)=>void,required=true){return <label>{label}{required?' *':''}<select value={value} onChange={e=>onChange(e.target.value)}><option value="">{required?'Select '+label.toLowerCase():'All / not specified'}</option>{Array.from(new Set([...options,...(value?[value]:[])])).map(x=><option key={x} value={x}>{x}</option>)}</select></label>}
  function policyInput(label:string,k:keyof Policy,required=true,type='text'){return <label>{label}{required?' *':''}<input type={type} min={type==='number'?0:undefined} max={type==='number'?100:undefined} value={policy[k]} onChange={e=>updatePolicy(k,e.target.value)}/></label>}


  const [editingId, setEditingId] = useState<string | null>(null);
  const [orgKind,setOrgKind]=useState('Campus');
  const [orgSearch,setOrgSearch]=useState('');
  const [orgParent,setOrgParent]=useState('');
  const [orgView,setOrgView]=useState<'cards'|'list'>('cards');
  const [orgOpen,setOrgOpen]=useState(false);
  const [sharedView,setSharedView]=useState(false);
  const [unitTab,setUnitTab]=useState(0);
  const [unitPolicies,setUnitPolicies]=useState<Policy[]>([]);
  const [unitPolicy,setUnitPolicy]=useState<Policy>({...blankPolicy});
  const [policyMode,setPolicyMode]=useState('inherit');
  const [compliance,setCompliance]=useState({owner:'',frequency:'Annual',review:'',evidence:''});
  const [frameworkCode,setFrameworkCode]=useState('');
  const [codes,setCodes]=useState<Record<string,string>>({});
  function applicablePolicies(u:Unit, all:Unit[], ps:Policy[]){return ps.filter(p=>(!p.level||u.academicLevels?.includes(p.level))&&p.discipline===inherited(u,all,'discipline')&&(p.scope==='Institution'||isDescendant(all,u.id,p.unitId)));}
  function addUnitPolicy(){
    const parent=draft.units.find(u=>u.id===unit.parent);
    const r={...unitPolicy,id:unitPolicy.id||crypto.randomUUID(),scope:unit.kind,unitId:editingId||'pending',discipline:unit.discipline||inherited(parent,draft.units,'discipline'),authority:unit.authority||inherited(parent,draft.units,'authority'),awarding:unit.awarding||inherited(parent,draft.units,'awarding')||(awarding.length===1?awarding[0]:'')};
    const issue=policyError({...r,scope:'Institution'},draft.units);
    if(issue||!r.level||!unit.academicLevels.includes(r.level)||!frameworkCode.trim()){setMessage(issue||'Select academic level and enter framework code.');return;}
    if(unitPolicies.some(p=>p.id!==r.id&&p.level===r.level&&p.revision===r.revision)){setMessage('Framework already added for this level and revision.');return;}
    setUnitPolicies(ps=>[...ps.filter(p=>p.id!==r.id),r]);setCodes(c=>({...c,[r.id]:frameworkCode.trim()}));setUnitPolicy({...blankPolicy});setFrameworkCode('');setMessage('Framework added. Review the details below and save the organisation unit to finish.');
  }

  const [orgRemove,setOrgRemove]=useState<string|null>(null);

  const key = session
    ? setupKey(
        session.institutionId ||
          `${session.tenant}:${session.institution}`
      )
    : '';

  /* =========================================
     LOAD REGISTERED INSTITUTION
  ========================================= */

  useEffect(() => {
    try {
      const v = readSession() as Session | null;

      if (
        !v?.demo ||
        !can(readSession(), 'Institution Setup') ||
        !v.institution
      ) {
        router.replace('/');
        return;
      }

      setCollapsed(window.innerWidth <= 700);

      const r = registry();

      const i = r.institutions.find(
        (x) => x.id === v.institutionId
      );

      const t = r.tenants.find(
        (x) => x.id === i?.tenantId
      );

      if (!i || !t) {
        router.replace('/dashboard');
        return;
      }

      const raw =
        localStorage.getItem(setupKey(i.id)) ||
        localStorage.getItem(
          `cm-setup:${v.tenant}:${v.institution}`
        );

      const old: Draft = raw
        ? JSON.parse(raw)
        : {
            values: {
              kind: t.type === 'University' ? 'University' : ['Affiliated College','Autonomous College','Constituent College','Independent College'].includes(i.profile?.classification||'') ? i.profile!.classification : t.type==='Institution'?'Other':'',
              awarding: i.profile?.awarding||'',
              affiliation: i.profile?.affiliation||'',
              reference: i.profile?.authorityReference||'',
              evidence: i.profile?.documentReference||'',
            },
            units: [],
            step: 0,
            complete: false,
          };

      const editRequested = new URLSearchParams(window.location.search).get("edit") === "1";
      setOverview(old.complete && !editRequested);
      setEditingSetup(old.complete && editRequested);
      refreshCounts(i.id);
      const savedUnits = Array.isArray(old.units)
        ? old.units
        : [];

      setDraft({
        ...old,
        step: old.complete && editRequested ? 0 : old.step===3 ? 2 : old.step,
        units: savedUnits,
        values: {
          ...old.values,
          name: i.name,
          tenantType:t.type, classification:i.profile?.classification||t.type, shortName:i.profile?.shortName||'', established:i.profile?.established||'', city:i.city, postalCode:i.profile?.postalCode||'', address:i.address, website:i.profile?.website||'', phone:i.profile?.phone||'', representative:i.profile?.representative||'', designation:i.profile?.designation||'',
          code: i.code,
          country: t.country,
          state: t.state,
          timezone: t.timezone,
          language: t.language,
          administrator: i.adminEmail || 'Not assigned',
          contact: i.email,
        },
      });

  


      setSession(v);
    } catch {
      router.replace('/');
    }
  }, [router]);

  /* =========================================
     EXISTING SAVE AND VALIDATION
  ========================================= */

  function save(next: Draft) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setDraft(next);
      return true;
    } catch {
      setMessage(
        'Unable to save locally. Check browser storage.'
      );
      return false;
    }
  }

  function change(k: string, v: string) {
    setDraft((d) => ({
      ...d,
      complete: false,
      values: {
        ...d.values,
        [k]: v,
      },
    }));

    setMessage('');
  }

  function applicable(i: number) {
    return (i===1 ? fields[1].filter(x=>x.key==='kind') : fields[i] || []).filter(
      (x) =>
        x.key !== 'affiliation' ||
        ['Affiliated College', 'Autonomous College'].includes(
          draft.values.kind
        )
    );
  }

  function error(i: number) {
    if ([7,8,9].includes(i)) {
      const d=load(session?.institutionId||'');
      if(i===9 && !(d.credits||[]).length)return 'Add at least one credit framework.';
      if(i===7 && (!(d.years||[]).length || !(d.terms||[]).length || !(d.programmes||[]).length))return 'Configure academic year, terms and programmes.';
      if(i===8 && (d.programmes||[]).some(p=>!(d.curricula||[]).some(c=>c.programme===p.id)))return 'Configure a curriculum for each programme.';
      return '';
    }
    if(i===0)return ['name','code','country','state','contact'].some(k=>!draft.values[k]?.trim())?'Complete required registration profile details.':!/^\S+@\S+\.\S+$/.test(draft.values.contact)?'Invalid contact email.':'';

    if(i===1){if(!draft.values.kind)return 'Select institution type.';if(!awarding.length)return 'Register an awarding or internal certification body.';if(['Affiliated College','Autonomous College','Constituent College'].includes(draft.values.kind)&&!affiliating.length)return 'Register an affiliating body.';if(records.some(r=>!r.reference.trim()||!r.effective))return 'Complete official references and dates for registered authorities.';return '';}
    if(i===3){for(const u of draft.units.filter(u=>u.kind==='Department'||u.kind==='Sub-department')){if(u.academicLevels?.some(l=>!applicablePolicies(u,draft.units,policies).some(p=>!p.level||p.level===l)))return 'Configure a shared academic policy for '+u.name;}if(!policies.length)return 'Add at least one academic policy.';for(const p of policies){const e=policyError(p,draft.units);if(e)return `${p.name}: ${e}`; if((p.authority&&!regulatory.includes(p.authority))||!awarding.includes(p.awarding))return `${p.name}: Update the authority mapping.`; if(p.unitId){const u=draft.units.find(x=>x.id===p.unitId); if((inherited(u,draft.units,'discipline')||p.discipline)!==p.discipline || (inherited(u,draft.units,'authority')||p.authority)!==p.authority)return `${p.name}: Update the organisation mapping.`;}}return '';}
    if (i === 2) {
      const hierarchyError = validateHierarchy(draft.units);

      if (hierarchyError) return hierarchyError;

      if (
        !draft.units.some((u) => u.kind === 'Campus') ||
        !draft.units.some((u) => u.kind === 'Department')
      ) {
        return 'Add at least one campus and department.';
      }

      if(draft.units.some(u=>u.kind==='Department' && (!u.academicLevels?.length || !inherited(u,draft.units,'discipline') || (regulatedTenant && regulatory.length>0 && !regulatory.includes(inherited(u,draft.units,'authority'))) || !(awarding.length===1 || awarding.includes(inherited(u,draft.units,'awarding')))))) return 'Configure academic levels, discipline and authority for each department.';
      return '';
    }

    for (const x of applicable(i)) {
      const v = draft.values[x.key]?.trim();

      if ((!x.optional || x.key === 'affiliation') && !v) {
        return `Enter ${x.label.toLowerCase()}.`;
      }

      if (
        x.type === 'email' &&
        v &&
        !/^\S+@\S+\.\S+$/.test(v)
      ) {
        return 'Enter a valid contact email.';
      }
    }

    return '';
  }

  function next() {


    if (draft.step === 2 && (editingId || orgOpen)) {
      setSharedView(false);
      setMessage('Save or cancel the open organisation unit using the form buttons, then click Save & Continue.');
      return;
    }

    if((draft.step===3||draft.step===2) && Object.entries(policy).some(([k,v])=>v!==blankPolicy[k as keyof Policy])){setMessage('Add or cancel the policy before continuing.');return;}
    const e = error(draft.step) || (draft.step===2?error(3):'');

    if (e) {
      setMessage(e);
      return;
    }

    if (
      save({
        ...draft,
        step: sequence[sequence.indexOf(draft.step)+1],
      })
    ) {
      setMessage('');
      setDetailId('');
      setConfirm(false);

    }
  }

  /* =========================================
     ORGANISATION STRUCTURE
  ========================================= */

  const parentOptions = draft.units.filter((u) => {
    if (!(allowedParents[unit.kind] || []).includes(u.kind)) {
      return false;
    }

    if (
      editingId &&
      isDescendant(draft.units, u.id, editingId)
    ) {
      return false;
    }

    return true;
  });

  function resetUnit() {
    setUnit({ ...emptyUnit }); setUnitTab(0);setUnitPolicies([]);setUnitPolicy({...blankPolicy});setCodes({});setFrameworkCode('');setPolicyMode('inherit');setCompliance({owner:'',frequency:'Annual',review:'',evidence:''});
    setEditingId(null);
    setMessage('');
  }

  function openOrgForm(kind:string) {
    resetUnit(); setDetailId(''); setUnit({...emptyUnit,kind,parent:orgParent}); setOrgOpen(true);
  }
  function switchOrg(kind:string) {
    resetUnit(); setDetailId(''); setOrgKind(kind); setOrgSearch(''); setOrgParent(''); setOrgOpen(false); setOrgRemove(null);
  }

  function addUnit() {
    const name = unit.name.trim();
    const code = unit.code.trim();

    if (!name || !code) {
      setMessage('Enter unit name and unit code.');
      return;
    }

    if (unit.kind !== 'Campus' && !unit.parent) {
      setMessage('Select the required parent unit.');
      return;
    }

    if (
      unit.kind !== 'Campus' &&
      !parentOptions.some((p) => p.id === unit.parent)
    ) {
      setMessage('Select a valid parent unit.');
      return;
    }

    if (
      draft.units.some(
        (u) =>
          u.id !== editingId &&
          u.code.trim().toLowerCase() === code.toLowerCase()
      )
    ) {
      setMessage('Unit code already exists.');
      return;
    }

    const parentSchool=draft.units.find(u=>u.kind==='School'&&isDescendant(draft.units,unit.parent,u.id));
    if(parentSchool&&['Department','Sub-department'].includes(unit.kind)&&unit.academicLevels.some(l=>!parentSchool.academicLevels?.includes(l))){setMessage('Select only academic levels offered by the parent school.');return;}
    const newUnit: Unit = {
      id: editingId || crypto.randomUUID(),
      metadata: unit.metadata,
      kind: unit.kind,
      name,
      code,
      parent: unit.kind === 'Campus' ? '' : unit.parent,
      academicLevels: academicUnit(unit.kind)?unit.academicLevels:[],
      discipline: academicUnit(unit.kind)?unit.discipline:'',
      authority: academicUnit(unit.kind)?unit.authority:'',
      awarding: academicUnit(unit.kind)?unit.awarding:'',
      affiliation: academicUnit(unit.kind)?unit.affiliation:'',
    };

    const nextUnits = editingId
      ? draft.units.map((u) =>
          u.id === editingId ? newUnit : u
        )
      : [...draft.units, newUnit];

    if(policies.some(p=>p.unitId===newUnit.id && (p.scope!==newUnit.kind || (p.level && newUnit.academicLevels?.length && !newUnit.academicLevels.includes(p.level))))){setMessage('Update the linked academic policies before changing this unit.');return;}
    const hierarchyError = validateHierarchy(nextUnits);

    if (hierarchyError) {
      setMessage(hierarchyError);
      return;
    }

    const nextPolicies=[...policies.filter(p=>!unitPolicies.some(q=>q.id===p.id)),...unitPolicies.map(p=>({...p,unitId:newUnit.id,scope:newUnit.kind}))];
    if(academicUnit(newUnit.kind)){
      if(!newUnit.academicLevels?.length||!inherited(newUnit,nextUnits,'discipline')){setMessage('Select academic levels and discipline.');return;}
      const available=applicablePolicies(newUnit,nextUnits,nextPolicies);
      if(unitPolicies.length && newUnit.academicLevels.some(l=>!available.some(p=>!p.level||p.level===l))){setMessage('Configure or inherit a framework for every selected academic level.');setUnitTab(2);return;}
      if(Object.entries(unitPolicy).some(([k,v])=>v!==blankPolicy[k as keyof Policy])||frameworkCode){setMessage('Add the unfinished framework before saving.');setUnitTab(2);return;}
      if(!session?.institutionId){setMessage('Institution ID missing.');return;}
      const data=load(session.institutionId);
      const profiles=[...(data.frameworks||[])];
      for(const p of unitPolicies){const old=profiles.find(r=>r.policy===p.id);if(!old){profiles.push({id:crypto.randomUUID(),name:p.name,code:codes[p.id]||p.reference,authority:records.find(r=>r.name===(p.authority||p.awarding))?.id||'',policy:p.id,reference:p.reference,version:p.revision,effective:p.effective,status:'Draft'});}}
      const mappings=(data.applicability||[]).filter(r=>r.unit!==newUnit.id);for(const p of available){const profile=profiles.find(r=>r.policy===p.id);if(profile&&!mappings.some(r=>r.framework===profile.id&&r.unit===newUnit.id&&r.level===p.level))mappings.push({id:crypto.randomUUID(),framework:profile.id,unit:newUnit.id,level:p.level,status:'Saved'});}
      try{saveFoundation(session.institutionId,{...data,frameworks:profiles,applicability:mappings,unitCompliance:[...(data.unitCompliance||[]).filter(r=>r.unit!==newUnit.id),{id:newUnit.id,unit:newUnit.id,...compliance,status:'Pending'}]});}catch{setMessage('Unable to save academic records.');return;}
    }
    if(!save({...draft,complete:overview?draft.complete:false,units:nextUnits,policies:nextPolicies}))return;

    setOrgOpen(false);
    setDetailId('');
    setSharedView(false);
    if(session?.institutionId) refreshCounts(session.institutionId);

    const wasEditing = Boolean(editingId);

    setEditingId(null);

    setUnit({
      metadata: {},
      kind: newUnit.kind,
      name: '',
      code: '',
      parent: newUnit.parent,
      academicLevels: [],
      discipline: '',
      authority: '',
  awarding: '',
  affiliation: '',
    });

    setMessage(
      wasEditing
        ? 'Organisation unit updated successfully.'
        : 'Organisation unit added successfully.'
    );
  }

  function editUnit(u: Unit) {
    setDetailId('');
    setEditingId(u.id);setUnitTab(0);setUnitPolicies(policies.filter(p=>p.unitId===u.id));setUnitPolicy({...blankPolicy});setFrameworkCode('');setPolicyMode(policies.some(p=>p.unitId===u.id)?'custom':'inherit');
    const existing=load(session?.institutionId||'');setCodes(Object.fromEntries((existing.frameworks||[]).map(r=>[r.policy,r.code])));const c=(existing.unitCompliance||[]).find(r=>r.unit===u.id);setCompliance({owner:c?.owner||'',frequency:c?.frequency||'Annual',review:c?.review||'',evidence:c?.evidence||''});
    setOrgOpen(true);

    setUnit({
      metadata: u.metadata||{},
      kind: u.kind,
      name: u.name,
      code: u.code,
      parent: u.parent,
      academicLevels: u.academicLevels || [],
      discipline: u.discipline || '',
      authority: u.authority || '',
      awarding: u.awarding || '',
      affiliation: u.affiliation || '',
    });

    setMessage('');
  }

  function removeUnit(id: string) {
    const linked=load(session?.institutionId||'');
    if(Object.entries(linked).some(([k,rs])=>!['applicability','unitCompliance'].includes(k)&&rs.some(row=>Object.entries(row).some(([field,value])=>field!=='id'&&value===id)))){setMessage('Reassign dependent academic records before removing this unit.');return;}

    if(policies.some(p=>p.unitId===id)){setMessage("Remove or reassign linked academic policies first.");return;}
    if (draft.units.some((u) => u.parent === id)) {
      setMessage(
        'Remove or reassign the child units before removing this parent.'
      );
      return;
    }

    if(overview){setMessage('Use Edit Institution Setup to remove units and revalidate the institution.');return;}
    setDraft((d) => ({
      ...d,
      complete: false,
      units: d.units.filter((u) => u.id !== id),
    }));



    if (editingId === id || unit.parent === id) {
      resetUnit();
    }

    setMessage('Organisation unit removed successfully.');
  }

  /* =========================================
     RECURSIVE ORGANISATION TREE
  ========================================= */

  const orgParents=draft.units.filter(u=>(allowedParents[orgKind]||[]).includes(u.kind));
  const orgVisible=draft.units.filter(u=>u.kind===orgKind&&(!orgParent||u.parent===orgParent)&&`${u.name} ${u.code}`.toLowerCase().includes(orgSearch.toLowerCase()));
  const orgLabel=(kind:string)=>kind==='Campus'?'Campuses':kind==='Administrative Unit'?'Administrative Units':kind+'s';
  const hierarchyIssue = validateHierarchy(draft.units);

  /* =========================================
     EXISTING NAVIGATION
  ========================================= */

  function navigate(label: string) {
    if(label==='Academic Management'){router.push('/academic-management');return;} if(label==='Accreditation Management'){router.push('/accreditation-management');return;} if (label === 'Dashboard') {
      router.push(base);
    } else if (label === 'Institution Handoff') {
      router.push(base + '/handoff');
    } else if (label !== 'Institution Setup') {
      setMessage(`${label} — screen not implemented yet.`);
    }

    if (window.innerWidth <= 700) {
      setCollapsed(true);
    }
  }

  function logout() {
    sessionStorage.removeItem('neurolxp-course-session');
    router.replace('/');
  }

  const policyLabels:Record<string,string>={level:'Academic level',discipline:'Discipline',authority:'Regulatory authority',awarding:'Awarding body',pattern:'Academic pattern',reference:'Official reference',revision:'Scheme / revision',credit:'Credit system',gradingSystem:'Grading system',grading:'Grading reference',attendance:'Attendance reference',theory:'Theory attendance (%)',practical:'Practical attendance (%)',effective:'Effective date',until:'Valid until',extra:'Additional academic rules'};
  const detailUnit=draft.units.find(u=>u.id===detailId);
  const foundation=session?.institutionId?load(session.institutionId):{};

  const groupList=draft.units.filter(u=>u.kind==='School').flatMap(school=>(school.academicLevels||[]).map(level=>{
    const ps=policies.filter(p=>p.unitId===school.id&&p.scope==='School'&&(!p.level||p.level===level));
    const units=draft.units.filter(u=>u.kind==='Department'&&isDescendant(draft.units,u.id,school.id)&&u.academicLevels?.includes(level));
    const programmes=(foundation.programmes||[]).filter(r=>ps.some(p=>p.id===r.policy)&&units.some(u=>u.id===r.department)&&r.level===level);
    return {key:JSON.stringify([school.id,level]),name:[level,school.discipline||school.name].join(' '),school,level,ps,units,programmes};
  }));
  const selectedGroup=groupList.find(g=>g.key===groupId);
  const groupTabs=['Overview','Academic Policy','Credit Framework','Programmes','Curriculum','Outcomes','Batches & Sections','Compliance'];
  const groupContent=()=>{
    if(!selectedGroup)return <section className={s.groupWorkspace}><div className={s.orgToolbar}><div><h2>Academic Configuration</h2><p>Configure once per school and academic level. Departments inherit by parent school and level.</p></div><button onClick={()=>{setDashboardTab('organisation');setOrgKind('School')}}>Manage Schools →</button></div><label className={s.groupFilter}>School<select value={schoolFilter} onChange={e=>setSchoolFilter(e.target.value)}><option value="">All schools</option>{draft.units.filter(u=>u.kind==='School').map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label><div className={s.groupCards}>{groupList.filter(g=>!schoolFilter||g.school.id===schoolFilter).map(g=><article className={s.overviewCard} key={g.key}><small>{g.school.name}</small><h3>{g.name}</h3><p>{g.units.length} departments · {g.programmes.length} programmes</p><p>{g.ps.length?'Policy configured':'Configuration pending'}</p><div className={s.quickLinks}><button onClick={()=>{setEditingSetup(true);setOverview(false);setSharedView(true);setPolicy(g.ps[0]||{...blankPolicy,scope:'School',unitId:g.school.id,level:g.level});setDraft(d=>({...d,step:2}));}}> {g.ps.length?'Edit shared policy':'Configure policy'} </button><button className={s.orgPrimary} onClick={()=>{setGroupId(g.key);setGroupTab('Overview');setProgrammeId('')}}>View Full Configuration →</button></div></article>)}</div>{!groupList.length&&<p>Create a school and select its academic levels first.</p>}</section>;
    const g=selectedGroup;const allProgrammes=g.programmes;const programmes=allProgrammes.filter(r=>!programmeId||r.id===programmeId);const hasProgramme=(id:string)=>programmes.some(r=>r.id===id);const credits=(foundation.credits||[]).filter(r=>g.ps.some(p=>p.id===r.policy)&&(!programmeId||programmes.some(p=>p.credit===r.id)));const curricula=(foundation.curricula||[]).filter(r=>hasProgramme(r.programme));const batches=(foundation.batches||[]).filter(r=>hasProgramme(r.programme));const sections=(foundation.sections||[]).filter(r=>batches.some(b=>b.id===r.batch));
    const lookup=(id:string)=>[...draft.units,...policies,...records,...Object.values(foundation).flat()].find(r=>r.id===id)?.name||id;
    const fieldsView=(pairs:[string,string][]) => <dl className={s.reviewFields}>{pairs.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v||'—'}</dd></div>)}</dl>;
    const list=(title:string,rows:import('../../foundation/store').RecordRow[],fields:[string,string][]) => <section className={s.overviewCard}><h3>{title} ({rows.length})</h3>{rows.length?<div className={s.productTable}><table><thead><tr>{fields.map(([k,label])=><th key={k}>{label}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.id}>{fields.map(([k])=><td key={k}>{lookup(r[k]||'')}</td>)}</tr>)}</tbody></table></div>:<p>No records configured.</p>}</section>;
    return <section className={s.groupWorkspace}><button onClick={()=>{setGroupId('');setProgrammeId('')}}>← Back to Academic Groups</button><p className={s.groupBreadcrumb}>Institution Management / Academic Groups / {g.name}{programmeId?' / '+lookup(programmeId):''}</p><h2>{g.name}</h2><p>{g.school.name} · {draft.units.find(u=>u.id===g.school.parent)?.name}</p><div className={s.quickLinks}><button onClick={()=>{setDashboardTab('organisation');setOrgKind('Department');setOrgParent(g.school.id);setDetailId('')}}>Manage Departments →</button><button onClick={()=>{setEditingSetup(true);setOverview(false);setDraft(d=>({...d,step:9}));}}>Manage Credits →</button><button onClick={()=>{setEditingSetup(true);setOverview(false);setDraft(d=>({...d,step:7}));}}>Manage Programmes →</button></div><div className={s.metricGrid}>{[['Departments',g.units.length],['Programmes',allProgrammes.length],['Credit frameworks',credits.length],['Curricula',curricula.length]].map(([label,value])=><article className={s.metric} key={label}><span>{label}</span><strong>{value}</strong></article>)}</div><label className={s.groupFilter}>Programme filter<select value={programmeId} onChange={e=>setProgrammeId(e.target.value)}><option value="">All programmes</option>{allProgrammes.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label><nav className={s.productTabs} aria-label="Academic group details">{groupTabs.map(t=><button key={t} className={groupTab===t?s.orgSelected:''} onClick={()=>setGroupTab(t)}>{t}</button>)}</nav>
    {groupTab==='Overview'&&<><section className={s.overviewCard}><h3>Applicable departments</h3>{g.units.map(u=><div className={s.summaryRow} key={u.id}><span>{u.name} · {u.code}</span><span>{applicablePolicies(u,draft.units,g.ps).length?"Inherited":"Policy pending"}</span></div>)}</section>{list('Academic years (institution-wide)',foundation.years||[],[['name','Academic year'],['start','Start'],['end','End']])}{list('Terms (institution-wide)',foundation.terms||[],[['name','Term'],['year','Academic year'],['start','Start'],['end','End']])}</>}
    {groupTab==='Academic Policy'&&<section className={s.overviewCard}><h3>Academic policies</h3>{g.ps.map(p=><article className={s.policyDetail} key={p.id}><h4>{p.name}</h4>{fieldsView(Object.entries(p).filter(([k])=>!['id','name','unitId'].includes(k)).map(([k,v])=>[policyLabels[k]||k,v]))}</article>)}</section>}
    {groupTab==='Credit Framework'&&<>{list('Credit frameworks',credits,[['name','Framework'],['policy','Policy'],['reference','Approved reference'],['hours','Hours per credit'],['effective','Effective date']])}{list('Credit rules',(foundation.creditRules||[]).filter(r=>credits.some(c=>c.id===r.credit)),[['credit','Framework'],['name','Rule'],['requirement','Requirement']])}</>}
    {groupTab==='Programmes'&&<>{list('Programmes',programmes,[['name','Programme'],['code','Code'],['department','Department'],['level','Level'],['policy','Policy'],['credit','Credit framework'],['qualification','Qualification'],['duration','Years'],['periods','Terms']])}{list('Specialisations',(foundation.specialisations||[]).filter(r=>hasProgramme(r.programme)),[['programme','Programme'],['name','Specialisation']])}</>}
    {groupTab==='Curriculum'&&<>{list('Curricula',curricula,[['name','Scheme'],['programme','Programme'],['version','Version'],['year','Academic year'],['credits','Required credits'],['categories','Categories'],['status','Status']])}{list('Course mapping',(foundation.curriculumCourses||[]).filter(r=>curricula.some(c=>c.id===r.curriculum)),[['curriculum','Curriculum'],['course','Course'],['semester','Semester'],['category','Category']])}</>}
    {groupTab==='Outcomes'&&(['peos','pos','psos'] as const).map((k,i)=><div key={k}>{list(['Programme educational objectives','Programme outcomes','Programme specific outcomes'][i],(foundation[k]||[]).filter(r=>hasProgramme(r.programme)),[['programme','Programme'],['code','Code'],['name','Description']])}</div>)}
    {groupTab==='Batches & Sections'&&<>{list('Batches',batches,[['programme','Programme'],['year','Entry year'],['name','Batch']])}{list('Sections',sections,[['batch','Batch'],['name','Section']])}</>}
    {groupTab==='Compliance'&&<>{list('Applicable regulatory profiles',(foundation.frameworks||[]).filter(r=>g.ps.some(p=>p.id===r.policy)),[['name','Framework'],['authority','Authority'],['reference','Reference'],['version','Version'],['effective','Effective date'],['status','Status']])}{list('Department compliance',(foundation.unitCompliance||[]).filter(r=>g.units.some(u=>u.id===r.unit)),[['unit','Department'],['owner','Responsible officer'],['frequency','Review frequency'],['review','Next review'],['evidence','Evidence'],['status','Status']])}</>}
    </section>;
  };

  const orgContent=()=>orgOpen? <div className={s.productCreate}><section className={s.orgForm}><div className={s.orgToolbar}><h3>{editingId?'Edit':'Create'} {unit.kind}</h3><button type="button" aria-label="Back to records" onClick={()=>{resetUnit();setOrgOpen(false)}}>← Back to records</button></div>{academicUnit(unit.kind)&&<div className={s.unitTabs}>{['Basic Details','Authorities','Academic Policy','Compliance'].map((t,i)=><button type="button" key={t} className={unitTab===i?s.orgSelected:''} onClick={()=>setUnitTab(i)}>{t}</button>)}</div>}{unitTab===0&&<><div className={s.grid}><label>{unit.kind} name *<input value={unit.name} placeholder="Enter name" onChange={e=>setUnit(u=>({...u,name:e.target.value}))}/></label><label>Unit code *<input value={unit.code} placeholder="Enter unique code" onChange={e=>setUnit(u=>({...u,code:e.target.value}))}/></label>{unit.kind!=='Campus'&&<label>Parent organisation *<select value={unit.parent} onChange={e=>setUnit(u=>({...u,parent:e.target.value}))}><option value="">Select parent organisation</option>{parentOptions.map(u=><option key={u.id} value={u.id}>{u.name} ({u.kind})</option>)}</select>{!parentOptions.length&&<small>Create an eligible parent unit first.</small>}</label>}</div>
                    <div className={s.grid}>{(unit.kind==='Campus'?[['category','Campus category'],['city','City'],['address','Address'],['postalCode','Postal code'],['email','Contact email']]:[['category','Unit category'],['description','Description'],['established','Established year']]).map(([k,l])=><label key={k}>{l}<input value={unit.metadata[k]||''} onChange={e=>setUnit(u=>({...u,metadata:{...u.metadata,[k]:e.target.value}}))}/></label>)}<label>Status<select value={unit.metadata.status||'Active'} onChange={e=>setUnit(u=>({...u,metadata:{...u.metadata,status:e.target.value}}))}><option>Active</option><option>Inactive</option></select></label></div>{academicUnit(unit.kind)&&<><h4>Academic configuration</h4><div className={s.orgLevels}>{levels.map(l=><label key={l}><input type="checkbox" checked={unit.academicLevels.includes(l)} onChange={e=>setUnit(u=>({...u,academicLevels:e.target.checked?[...u.academicLevels,l]:u.academicLevels.filter(x=>x!==l)}))}/>{l}</label>)}</div><div className={s.grid}>{['Department','Sub-department'].includes(unit.kind)&&inherited(draft.units.find(u=>u.id===unit.parent),draft.units,'discipline')?<label>Academic discipline (inherited)<input readOnly value={inherited(draft.units.find(u=>u.id===unit.parent),draft.units,'discipline')}/></label>:selectField('Academic discipline',unit.discipline,disciplines,v=>setUnit(u=>({...u,discipline:v})),false)}</div></>}</>}{unitTab===1&&<><h4>Regulatory & awarding authorities</h4><div className={s.grid}>{selectField('Regulatory authority',unit.authority,regulatory,v=>setUnit(u=>({...u,authority:v})),false)}{selectField('Awarding body',unit.awarding,awarding,v=>setUnit(u=>({...u,awarding:v})),false)}{selectField('Affiliating body',unit.affiliation,affiliating,v=>setUnit(u=>({...u,affiliation:v})),false)}</div><small>Leave blank to inherit from the parent unit.</small></>}
{unitTab===2&&<><h4>Academic & regulatory framework</h4><div className={s.unitTabs}>{['inherit','custom'].map(m=><button type="button" key={m} className={policyMode===m?s.orgSelected:''} onClick={()=>setPolicyMode(m)}>{m==='inherit'?'Inherit existing framework':'Create framework'}</button>)}</div><div className={s.frameworkList}>{policies.filter(p=>p.unitId!==editingId&&(p.scope==='Institution'||isDescendant(draft.units,unit.parent,p.unitId))&&(!p.level||unit.academicLevels.includes(p.level))).map(p=><article key={p.id}><strong>{p.name}</strong><small>{p.level||'All levels'} · {p.pattern} · {p.gradingSystem} · Inherited</small></article>)}{unitPolicies.map(p=><article key={p.id}><strong>{p.name}</strong><small>{policies.some(saved=>saved.id===p.id)?'Saved framework':'Added to draft — save organisation unit to finish'}</small><div className={s.grid} style={{marginTop:12}}>{([['Framework code',codes[p.id]||p.reference],['Academic level',p.level],['Discipline',p.discipline],['Regulatory authority',p.authority],['Awarding body',p.awarding],['Official reference',p.reference],['Scheme / revision',p.revision],['Academic pattern',p.pattern],['Credit system',p.credit],['Grading system',p.gradingSystem],['Grading policy reference',p.grading],['Attendance policy reference',p.attendance],['Theory attendance (%)',p.theory],['Practical attendance (%)',p.practical],['Effective date',p.effective],['Valid until',p.until],['Additional academic rules',p.extra]]).map(([label,value])=><div key={label} style={{minWidth:0,overflowWrap:'anywhere'}}><small>{label}</small><div>{value||'Not specified'}</div></div>)}</div></article>)}</div>{policyMode==='custom'&&<><div className={s.grid}><label>Framework code *<input value={frameworkCode} onChange={e=>setFrameworkCode(e.target.value)}/></label>{selectField('Academic level',unitPolicy.level,unit.academicLevels,v=>setUnitPolicy(p=>({...p,level:v})))}{([['name','Framework / policy name'],['reference','Official reference'],['revision','Scheme / revision'],['grading','Grading policy reference'],['attendance','Attendance policy reference'],['theory','Theory attendance (%)'],['practical','Practical attendance (%)'],['effective','Effective date'],['until','Valid until'],['extra','Additional academic rules']] as [keyof Policy,string][]).map(([k,label])=><label key={k}>{label}<input type={['effective','until'].includes(k)?'date':['theory','practical'].includes(k)?'number':'text'} value={unitPolicy[k]} onChange={e=>setUnitPolicy(p=>({...p,[k]:e.target.value}))}/></label>)}{selectField('Academic pattern',unitPolicy.pattern,patterns,v=>setUnitPolicy(p=>({...p,pattern:v})))}{selectField('Credit system',unitPolicy.credit,frameworks,v=>setUnitPolicy(p=>({...p,credit:v})))}{selectField('Grading system',unitPolicy.gradingSystem,gradingSystems,v=>setUnitPolicy(p=>({...p,gradingSystem:v})))}</div><button type="button" onClick={addUnitPolicy}>+ Add academic framework</button></>}</>}
{unitTab===3&&<><h4>Compliance & evidence</h4><div className={s.frameworkList}>{records.filter(r=>[unit.authority||inherited(draft.units.find(u=>u.id===unit.parent),draft.units,'authority'),unit.awarding||inherited(draft.units.find(u=>u.id===unit.parent),draft.units,'awarding'),unit.affiliation||inherited(draft.units.find(u=>u.id===unit.parent),draft.units,'affiliation')].includes(r.name)).map(r=><article key={r.id}><strong>{r.name} · {r.kind}</strong><small>{r.reference} · {r.status||'Pending'}</small></article>)}</div><div className={s.grid}>{selectField('Review frequency',compliance.frequency,['Annual','Semester-wise','As required'],v=>setCompliance(c=>({...c,frequency:v})))}{(['owner','review','evidence'] as const).map(k=><label key={k}>{({owner:'Responsible officer',review:'Next review date',evidence:'Additional evidence reference'})[k]}<input type={k==='review'?'date':'text'} value={compliance[k]} onChange={e=>setCompliance(c=>({...c,[k]:e.target.value}))}/></label>)}</div></>}
                    <div className={s.orgFormActions}><button type="button" onClick={()=>{resetUnit();setOrgOpen(false)}}>Cancel</button>{unitTab>0&&<button type="button" onClick={()=>setUnitTab(t=>t-1)}>← Back</button>}{academicUnit(unit.kind)&&unitTab<3?<button type="button" className={s.orgPrimary} onClick={()=>setUnitTab(t=>t+1)}>Next →</button>:<button type="button" className={s.orgPrimary} onClick={addUnit}>✓ {editingId?'Update':'Save'} {unit.kind}</button>}</div></section></div>:detailUnit?<section className={s.productDetail}>
    <button type="button" onClick={()=>setDetailId('')}>← Back to {orgLabel(orgKind)}</button>
    <div className={s.orgIdentity}><UnitIcon kind={detailUnit.kind}/><div><h2>{detailUnit.name}</h2><small>{detailUnit.code} · {detailUnit.kind}</small></div><button className={s.orgPrimary} onClick={()=>editUnit(detailUnit)}>Edit details</button></div>
    <section className={s.overviewCard}><h3>Basic information</h3><dl className={s.reviewFields}>{[['Name',detailUnit.name],['Code',detailUnit.code],['Parent',draft.units.find(u=>u.id===detailUnit.parent)?.name||draft.values.name],['Academic levels',detailUnit.academicLevels?.join(', ')||'Not applicable']].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>
    {academicUnit(detailUnit.kind)&&<><section className={s.overviewCard}><h3>Authorities & academic classification</h3><dl className={s.reviewFields}>{(['discipline','authority','awarding','affiliation'] as const).map((k,i)=><div key={k}><dt>{['Discipline','Regulatory authority','Awarding body','Affiliating body'][i]}</dt><dd>{inherited(detailUnit,draft.units,k)||'Not specified'}</dd></div>)}</dl></section><section className={s.overviewCard}><h3>Academic frameworks</h3>{applicablePolicies(detailUnit,draft.units,policies).map(p=><article className={s.policyDetail} key={p.id}><h4>{p.name}</h4><small>{p.unitId===detailUnit.id?'Direct configuration':'Inherited'} · {p.level||'All levels'}</small><dl className={s.reviewFields}>{Object.entries(p).filter(([k])=>!['id','name','unitId','scope'].includes(k)).map(([k,v])=><div key={k}><dt>{policyLabels[k]||k}</dt><dd>{v||'—'}</dd></div>)}</dl></article>)}</section><section className={s.overviewCard}><h3>Compliance & evidence</h3>{(foundation.unitCompliance||[]).filter(r=>r.unit===detailUnit.id).map(r=><dl key={r.id} className={s.reviewFields}>{[['Responsible officer',r.owner],['Review frequency',r.frequency],['Next review',r.review],['Evidence',r.evidence],['Verification status',r.status]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v||'—'}</dd></div>)}</dl>)}</section></>}
    <section className={s.overviewCard}><h3>Child organisation units</h3>{draft.units.filter(u=>u.parent===detailUnit.id).map(u=><div className={s.summaryRow} key={u.id}><span>{u.name} · {u.code}</span><button onClick={()=>{setOrgKind(u.kind);setDetailId(u.id)}}>View</button></div>)}</section>
  </section>:<div className={s.productOrganisation}>                  <div className={s.orgIdentity}><UnitIcon kind="Campus"/><div><strong>{draft.values.name}</strong><small>{draft.values.code} · {draft.values.kind}</small></div></div>
                  <div className={s.orgCategories}>{unitTypes.map(kind=><button type="button" key={kind} aria-pressed={orgKind===kind} className={`${s.orgCategory} ${orgKind===kind?s.orgSelected:''}`} onClick={()=>switchOrg(kind)}><span className={s.orgCategoryTop}><UnitIcon kind={kind}/><span>›</span></span><strong>{String(draft.units.filter(u=>u.kind===kind).length).padStart(2,'0')}</strong><span>{orgLabel(kind)}</span></button>)}</div>
                  <section className={s.orgWorkspace}>
                    <div className={s.orgToolbar}><div><h3>{orgLabel(orgKind)}</h3><small>{orgVisible.length} records available</small></div><button type="button" className={s.orgPrimary} onClick={()=>openOrgForm(orgKind)}>+ Add {orgKind}</button></div>
                    <div className={s.orgFilters}><input aria-label="Search organisation units" placeholder={`Search ${orgLabel(orgKind).toLowerCase()}...`} value={orgSearch} onChange={e=>setOrgSearch(e.target.value)}/>{orgKind!=='Campus'&&<select aria-label="Filter parent units" value={orgParent} onChange={e=>setOrgParent(e.target.value)}><option value="">All parent units</option>{orgParents.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select>}<div className={s.orgSwitch}>{(['cards','list'] as const).map(v=><button type="button" key={v} aria-pressed={orgView===v} className={orgView===v?s.orgSelected:''} onClick={()=>setOrgView(v)}>{v==='cards'?'Cards':'List'}</button>)}</div></div>
                    {hierarchyIssue&&<p role="alert" className={s.parentHint}>{hierarchyIssue}</p>}
                    {!orgVisible.length&&<div className={s.orgEmpty}><UnitIcon kind={orgKind}/><strong>No records found</strong><small>Add a {orgKind.toLowerCase()} to get started.</small></div>}
                    {orgView==='list'?<div className={s.productTable}><table><thead><tr><th>Name</th><th>Code</th><th>Parent</th><th>Actions</th></tr></thead><tbody>{orgVisible.map(u=><tr key={u.id}><td>{u.name}</td><td>{u.code}</td><td>{draft.units.find(p=>p.id===u.parent)?.name||draft.values.name}</td><td><button onClick={()=>setDetailId(u.id)}>View</button> <button onClick={()=>editUnit(u)}>Edit</button> <button onClick={()=>setOrgRemove(u.id)}>Remove</button></td></tr>)}</tbody></table></div>:<div className={s.orgRecords}>{orgVisible.map(u=><article key={u.id} className={s.orgRecord}><div className={s.orgRecordHead}><UnitIcon kind={u.kind}/><div><strong>{u.name}</strong><small>{u.code}</small></div></div><dl><div><dt>Parent organisation</dt><dd>{draft.units.find(p=>p.id===u.parent)?.name||(!u.parent?draft.values.name:'Missing parent')}</dd></div>{academicUnit(u.kind)&&<><div><dt>Academic levels</dt><dd>{u.academicLevels?.join(', ')||'Not specified'}</dd></div><div><dt>Frameworks</dt><dd>{applicablePolicies(u,draft.units,policies).length}</dd></div></>}</dl><div className={s.orgRecordActions}><button type="button" onClick={()=>setDetailId(u.id)}>View details</button><button type="button" title="Edit" aria-label={`Edit ${u.name}`} onClick={()=>editUnit(u)}><svg viewBox="0 0 24 24"><path d="m15 5 4 4M4 20l4-1 13-13-4-4L4 15Z"/></svg></button><button type="button" title="Remove" aria-label={`Remove ${u.name}`} onClick={()=>setOrgRemove(u.id)}><svg viewBox="0 0 24 24"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg></button></div></article>)}</div>}
                    {orgRemove&&<div className={s.orgForm} role="alert"><strong>Remove organisation unit?</strong><p>{draft.units.find(u=>u.id===orgRemove)?.name}</p><div className={s.orgFormActions}><button type="button" onClick={()=>setOrgRemove(null)}>Cancel</button><button type="button" className={s.treeRemove} onClick={()=>{removeUnit(orgRemove);setOrgRemove(null)}}>Remove</button></div></div>}
                  </section></div>;
  if (!session) {
    return (
      <main className={shell.loading}>
        Opening workspace…
      </main>
    );
  }

  return (
    <div className={shell.shell}>
      <Sidebar
        collapsed={collapsed}
        moduleView
        active="Institution Setup"
        onToggle={() => setCollapsed((v) => !v)}
        onNavigate={navigate}
        onLogout={logout}
      />

      <div className={shell.workspace}>
        <Header
          institution={session.institution}
          onLogout={logout}
          onToggle={() => setCollapsed((v) => !v)}
        />

        <main className={`${shell.main} ${s.page}`}>
          {tenantSetup[draft.values.tenantType] ? <TenantSetupWizard draft={draft} onSave={save} config={tenantSetup[draft.values.tenantType]}/> : <>
          <nav className={shell.pageBreadcrumb}>
            <Link href={home}>Home</Link>
            <span>›</span>

            <Link href="/institution-management">Institution Management</Link>
            <span>›</span>

            <strong>Institution Setup</strong>
          </nav>

          <div className={s.hero}><div><h1>{overview?'Institution Management':'Institution Setup'}</h1><p>{overview?session.institution:'Configure your institution and its academic foundation.'}</p></div>{overview?<button className={s.primary} onClick={()=>{setEditingSetup(true);setOverview(false);setDraft(d=>({...d,step:0}));setConfirm(false);}}>Edit Institution Setup</button>:<span className={s.versionTag}>Academic foundation</span>}</div>



          <div className={s.status}>
            <div><strong>{draft.complete ? 'Setup completed' : 'Setup in progress'}</strong><small>{session.institution}</small></div>
            <div className={s.progressArea}><span>{draft.complete ? 6 : groupOf(draft.step)} of 6 steps completed</span><div className={s.progressTrack} role="progressbar" aria-label="Setup progress" aria-valuemin={0} aria-valuemax={6} aria-valuenow={draft.complete ? 6 : groupOf(draft.step)}><i style={{width: `${(draft.complete ? 6 : groupOf(draft.step))/6*100}%`}} /></div></div>
          </div>

          {overview ? <div className={s.overview}><nav className={s.productTabs}>{(['overview','organisation','frameworks','groups'] as const).map((tab,i)=><button key={tab} className={dashboardTab===tab?s.orgSelected:''} onClick={()=>{setDashboardTab(tab);setGroupId('');setProgrammeId('');setDetailId('');setOrgOpen(false);setMessage('')}}>{['Overview','Organisation','Academic Frameworks','Academic Groups'][i]}</button>)}</nav>{dashboardTab==='groups'?groupContent():dashboardTab==='organisation'?<>{orgContent()}{message&&<p role="status" className={s.message}>{message}</p>}</>:dashboardTab==='frameworks'?<section className={s.overviewCard}><h2>Academic frameworks</h2>{policies.map(p=><article key={p.id} className={s.policyDetail}><h3>{p.name}</h3><small>{draft.units.find(u=>u.id===p.unitId)?.name||'Institution'} · {p.level||'All levels'}</small><dl className={s.reviewFields}>{Object.entries(p).filter(([k])=>!['id','name','unitId','scope'].includes(k)).map(([k,v])=><div key={k}><dt>{policyLabels[k]||k}</dt><dd>{v||'—'}</dd></div>)}</dl></article>)}</section>:<>
            <div className={s.metricGrid}>{[
              ['Authorities',records.length],['Campuses',draft.units.filter(u=>u.kind==='Campus').length],['Schools',draft.units.filter(u=>u.kind==='School').length],['Departments',draft.units.filter(u=>u.kind==='Department').length],['Academic policies',policies.length],['Credit frameworks',academicCounts.credits||0],['Programmes',academicCounts.programmes||0],['Curricula',academicCounts.curricula||0],['Academic years',academicCounts.years||0],['Terms',academicCounts.terms||0],['Batches',academicCounts.batches||0],['Sections',academicCounts.sections||0]
            ].map(([label,value],i)=><article className={s.metric} key={label}><span>{label}</span><strong style={{color:stepColors[i%7]}}>{value}</strong><small>Saved records</small></article>)}</div>
            <div className={s.overviewColumns}><section className={s.overviewCard}><h2>Institution Profile</h2><dl className={s.reviewFields}>{[['Institution',session.institution],['Code',draft.values.code],['Tenant',session.tenant],['Country',draft.values.country],['State',draft.values.state],['Time zone',draft.values.timezone]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v||'—'}</dd></div>)}</dl></section><section className={s.overviewCard}><h2>Configuration Summary</h2>{combined.map((label,i)=><div className={s.summaryRow} key={label}><span>{label}</span><button onClick={()=>{setEditingSetup(true);setOverview(false);setDraft(d=>({...d,step:stepGroups[i][0]}));setConfirm(false);}}>View / Edit</button></div>)}</section></div>
            <section className={s.overviewCard}><h2>Quick Actions</h2><div className={s.quickLinks}><button onClick={()=>setDashboardTab("organisation")}>Manage Organisation →</button><button onClick={()=>setDashboardTab("frameworks")}>View Frameworks →</button><button onClick={()=>{setGroupId('');setProgrammeId('');setDashboardTab("groups")}}>Academic Groups →</button><Link href="/academic-management">Academic Management →</Link><Link href="/accreditation-management">Accreditation Management →</Link><Link href="/user-management">User Management →</Link><Link href="/course-management">Course Management →</Link></div></section>
          </>}</div> : <div className={s.layout}>
            <nav
              className={s.steps}
              aria-label="Setup steps"
            >
              
              {combined.map((label, i) => (
                <button
                  key={label}
                  aria-current={i === groupOf(draft.step) ? "step" : undefined}
                  className={
                    `${i === groupOf(draft.step) ? s.active : ''} ${(draft.complete || i < groupOf(draft.step)) && !stepGroups[i].some(j=>error(j)) ? s.done : ''}`
                  }
                  disabled={i > groupOf(draft.step) && !draft.complete && !editingSetup}
                  onClick={() => {
                    setDraft((d) => ({
                      ...d,
                      step: stepGroups[i][0],
                    }));

                    setMessage('');
                  }}
                >
                  <span className={s.stepIcon}>{(draft.complete || i < groupOf(draft.step)) && !stepGroups[i].some(j=>error(j)) && i!==groupOf(draft.step) ? '✓' : i+1}</span>
                  <span className={s.stepLabel}><strong>{label}</strong></span>
                  <span className={s.stepMark}>{(draft.complete || i < groupOf(draft.step)) && !stepGroups[i].some(j=>error(j)) ? '✓' : i === groupOf(draft.step) ? '›' : '○'}</span>
                </button>
              ))}
            </nav>

            <section className={s.panel}>
              <div className={s.panelHeading}>
                <span className={s.headingIcon} style={{color:stepColors[groupOf(draft.step)]}}><SetupIcon index={groupOf(draft.step)}/></span>
                <div className={s.headingText}><small>STEP {groupOf(draft.step)+1} OF 6</small><h2>{combined[groupOf(draft.step)]}</h2><p>{stepDescriptions[draft.step]||({7:"Configure academic years, terms and programmes.",8:"Configure curriculum, programme outcomes, batches and sections.",9:"Define reusable credit frameworks and rules."} as Record<number,string>)[draft.step]||"Configure linked academic records."}</p></div>
              </div>
              {stepGroups[groupOf(draft.step)].length > 1 && <div className={s.substepBar} aria-label="Current section">
                {stepGroups[groupOf(draft.step)].map((n,i)=><div key={n} className={`${s.substep} ${n===draft.step?s.currentSubstep:''}`} aria-current={n===draft.step?'step':undefined}><span>{i+1}</span>{({0:'Institution profile',1:'Authorities',7:'Academic structure & programmes',8:'Curriculum, outcomes & batches',4:'Governance',5:'Data & accreditation'} as Record<number,string>)[n]}</div>)}
              </div>}
              {draft.step===0 && <div className={s.profileNotice}>✓ Registration details are inherited. Review the information before continuing.</div>}

              {draft.step===3 && <section className={s.authoritySection}>
                <div className={s.authorityIntro}><h3>Regulatory &amp; Academic Bodies</h3><p>Manage affiliation, awarding bodies and applicable regulatory approvals. Records are shared across institution setup.</p></div>
                <div className={s.authorityTabs}>{['Affiliating body','Awarding body','Syllabus authority','Regulatory body','Accreditation body','Recognition body'].map(kind=><button type="button" key={kind} aria-pressed={authorityForm.kind===kind} className={authorityForm.kind===kind?s.selectedAuthority:''} onClick={()=>{setAuthorityForm({...emptyAuthority,kind});setAuthority('');setCustomAuthority('');setMessage('')}}>{kind}</button>)}</div>
                <div className={s.authorityCard}><h3>{authorityForm.kind==='Regulatory body'?'Regulatory Authorities':'Affiliation & Awarding Body'}</h3><div className={s.grid}>
{selectField('Authority name',authority,authorityForm.kind==='Regulatory body'?[...authorities,'PCI','BCI','COA','NCTE','NCVET']:authorityForm.kind==='Accreditation body'?['NAAC','NBA','Other']:authorityForm.kind==='Recognition body'?['Government of Karnataka','Other']:[draft.values.name,...registry().institutions.filter(i=>registry().tenants.some(t=>t.id===i.tenantId&&t.type==='University')).map(i=>i.name),draft.values.affiliation,draft.values.awarding,'Institution itself (if authorised)','Internal certification authority','Other'].filter(Boolean),setAuthority)}
              {authority==='Other'&&<label>Authority name *<input value={customAuthority} onChange={e=>setCustomAuthority(e.target.value)}/></label>}
              <label>Official reference *<input value={authorityForm.reference} onChange={e=>setAuthorityForm(f=>({...f,reference:e.target.value}))}/></label><label>Effective date *<input type="date" value={authorityForm.effective} onChange={e=>setAuthorityForm(f=>({...f,effective:e.target.value}))}/></label>
                {selectField('Approval status',authorityForm.status||'',['Approved','Pending','Expired'],v=>setAuthorityForm(f=>({...f,status:v})),false)}
                {selectField('Applicable academic level',authorityForm.level||'',levels,v=>setAuthorityForm(f=>({...f,level:v})),false)}
                <label>Valid until (if applicable)<input type="date" min={authorityForm.effective||undefined} value={authorityForm.until||''} onChange={e=>setAuthorityForm(f=>({...f,until:e.target.value}))}/></label>
                <label>Supporting document reference<input placeholder="Enter document ID or reference" value={authorityForm.evidence||''} onChange={e=>setAuthorityForm(f=>({...f,evidence:e.target.value}))}/></label>
                </div><div className={s.unitFormActions}><button type="button" onClick={()=>{setAuthorityForm({...emptyAuthority,kind:authorityForm.kind});setAuthority('');setCustomAuthority('');setMessage('')}}>Clear</button><button type="button" className={s.addUnitButton} onClick={saveAuthority}>{authorityForm.id?'Update authority':'+ Add '+authorityForm.kind.toLowerCase()}</button></div></div>
                <div className={s.authorityCard}><h3>Registered academic bodies ({records.length})</h3>{!records.length&&<p className={s.treeEmpty}>No authorities registered yet.</p>}
              {records.map(r=><div className={s.treeRow} key={r.id}><div className={s.treeText}><strong>{r.name}</strong><span>{r.kind} · {r.reference||'Reference required'} · {r.effective}</span></div><div className={s.treeHeaderActions}><button type="button" onClick={()=>{setAuthorityForm(r);setAuthority('Other');setCustomAuthority(r.name)}}>Edit</button><button type="button" disabled={authorityUsed(r.name)} onClick={()=>storeRecords(records.filter(x=>x.id!==r.id))}>Remove</button></div></div>)}</div></section>}

              {/* ============================
                  STEP 3: ORGANISATION
              ============================ */}

              {draft.step===9 ? <Academic key="credits" embedded initial="credits" allowed={["credits","creditRules"]} setupOverride={draft}/> : draft.step===7||draft.step===8 ? <Academic key={draft.step} embedded initial={draft.step===7?"years":"curricula"} allowed={draft.step===7?["years","terms","programmes","specialisations"]:["curricula","curriculumCourses","syllabusWorkspace","peos","pos","psos","batches","sections"]} setupOverride={draft}/> : draft.step === 2 && !sharedView ? (
                <>
                  <div className={s.unitTabs}><button className={s.orgSelected} onClick={()=>setSharedView(false)}>Organisation units</button><button onClick={()=>{if(orgOpen){setMessage("Save or cancel the organisation unit using the form buttons before opening Shared academic groups.");return;}resetUnit();setDetailId('');setSharedView(true)}}>Shared academic groups</button></div>{orgContent()}
                </>
              ) : draft.step === 3 || draft.step===2 ? (
                <>
                  <div className={s.unitTabs}><button onClick={()=>{setSharedView(false);setMessage('')}}>Organisation units</button><button className={s.orgSelected} onClick={()=>setSharedView(true)}>Shared academic groups</button></div><div className={s.hierarchyHint}><strong>Academic policy applicability</strong><small>Create one policy per school and academic level. Departments inherit the matching policy automatically.</small></div>
                  {draft.values.policy && !policies.length && <button type="button" onClick={()=>setPolicy({...blankPolicy,name:draft.values.policy,reference:draft.values.policy,revision:draft.values.revision||'',pattern:draft.values.pattern||'',credit:draft.values.credit||'',grading:draft.values.grading||'',attendance:draft.values.attendance||'',effective:draft.values.policyDate||'',awarding:draft.values.awarding||''})}>Load previous policy details</button>}
                  <div className={s.grid}>
                    {selectField('Policy scope',policy.scope,['Institution','School'],v=>updatePolicy('scope',v))}
                    {policy.scope!=='Institution' && <label>Organisation unit *<select value={policy.unitId} onChange={e=>updatePolicy('unitId',e.target.value)}><option value="">Select unit</option>{draft.units.filter(u=>u.kind===policy.scope).map(u=><option key={u.id} value={u.id}>{u.name} ({u.code})</option>)}</select></label>}
                    {selectField('Academic level',policy.level,policyLevels,v=>updatePolicy('level',v),false)}
                    {inherited(selectedUnit,draft.units,'discipline')?<label>Academic discipline<input readOnly value={resolvedPolicy.discipline}/></label>:selectField('Academic discipline',policy.discipline,disciplines,v=>updatePolicy('discipline',v))}
                    {inherited(selectedUnit,draft.units,'authority')?<label>Regulatory authority<input readOnly value={resolvedPolicy.authority}/></label>:selectField('Regulatory authority',policy.authority,regulatory,v=>updatePolicy('authority',v),false)}
                    {inherited(selectedUnit,draft.units,'awarding')||awarding.length===1?<label>Awarding body<input readOnly value={resolvedPolicy.awarding}/></label>:selectField('Awarding body',policy.awarding,awarding,v=>updatePolicy('awarding',v))}
                    {policyInput('Policy name','name')}
                    {selectField('Academic pattern',policy.pattern,patterns,v=>updatePolicy('pattern',v))}
                    {policyInput('Policy reference','reference')}{policyInput('Scheme / revision','revision')}
                    {selectField('Credit / curriculum framework',policy.credit,frameworks,v=>updatePolicy('credit',v))}
                    {selectField('Grading system',policy.gradingSystem,gradingSystems,v=>updatePolicy('gradingSystem',v))}
                    {policyInput('Grading policy reference','grading')}{policyInput('Attendance policy reference','attendance')}
                    {policyInput('Minimum theory attendance (%)','theory',false,'number')}
                    {policyInput(['Medical (MBBS)','Nursing'].includes(resolvedPolicy.discipline)?'Minimum clinical attendance (%)':'Minimum practical attendance (%)','practical',false,'number')}
                    {policyInput('Effective date','effective',true,'date')}{policyInput('Valid until','until',false,'date')}
                    {policyInput(resolvedPolicy.discipline==='Medical (MBBS)'?'Clinical phases / internship requirements':resolvedPolicy.discipline==='Nursing'?'Clinical hours / postings':resolvedPolicy.discipline==='Management'?'Internship / dissertation requirements':'Additional credit / progression requirements','extra',false)}
                  </div>
                  <div className={s.unitFormActions}><button type="button" className={s.addUnitButton} onClick={addPolicy}>{policy.id?'Update policy':'+ Add academic policy'}</button><button type="button" onClick={()=>{setPolicy({...blankPolicy});setMessage('')}}>Cancel / Clear</button></div>
                  <div className={s.treeSection}><h3>Configured academic policies ({policies.length})</h3><div className={s.organisationTree}>{policies.map(p=><div key={p.id} className={s.treeRow}><div className={s.treeText}><strong>{p.name}</strong><span>{draft.units.find(u=>u.id===p.unitId)?.name||'Institution'} · {p.level||'All levels'} · {p.discipline}</span><span>{p.revision} · {p.pattern} · {p.effective}</span><span>{draft.units.filter(u=>u.kind==='Department'&&applicablePolicies(u,draft.units,[p]).length).map(u=>u.code).join(', ')||'No matching departments'}</span></div><div className={s.treeHeaderActions}><button type="button" onClick={()=>setPolicy({...p})}>Edit</button><button type="button" onClick={()=>{setDraft(d=>({...d,complete:false,policies:policies.filter(x=>x.id!==p.id)}));if(policy.id===p.id)setPolicy({...blankPolicy});}}>Remove</button></div></div>)}</div></div>
                </>
              ) : draft.step === 6 ? (
                <>
                  {/* EXISTING REVIEW STEP */}

                  <div className={s.review}>
                    {steps
                      .slice(0, 6)
                      .map((label, i) => (
                        <section key={label}>
                          <h3><span className={s.reviewIcon} style={{color:stepColors[i]}}><SetupIcon index={i}/></span>{label}</h3>

                          {i === 2
                            ? draft.units.map((u) => (
                                <p key={u.id}>
                                  {u.kind}: {u.name} (
                                  {u.code}) {u.academicLevels?.join(', ')} {u.discipline} {u.authority}
                                  {u.parent &&
                                    ` — ${
                                      draft.units.find(
                                        (p) =>
                                          p.id === u.parent
                                      )?.name || ''
                                    }`}
                                </p>
                              ))
                            : i===3 ? policies.map(p=><p key={p.id}>{p.name} · {draft.units.find(u=>u.id===p.unitId)?.name||'Institution'} · {p.level||'All levels'} · {p.discipline} · {p.revision} · {p.effective}</p>)
                            : applicable(i).map((x) => (
                                <p key={x.key}>
                                  {x.label}:{' '}
                                  {draft.values[x.key] ||
                                    '—'}
                                </p>
                              ))}

                          {i===1 && records.map(r=><p key={r.id}>{r.kind}: {r.name} · {r.reference} · {r.effective}</p>)}
                          <button
                            onClick={() =>
                              setDraft((d) => ({
                                ...d,
                                step: i===3?2:i,
                              }))
                            }
                          >
                            Edit
                          </button>
                        </section>
                      ))}
                  </div>

                  <label className={s.check}>
                    <input
                      type="checkbox"
                      checked={confirm}
                      onChange={(e) =>
                        setConfirm(e.target.checked)
                      }
                    />

                    I have verified the configuration and
                    authority references.
                  </label>
                </>
              ) : (
                /* EXISTING OTHER SETUP STEPS */

                <div className={s.grid}>
                  {applicable(draft.step).map((x) => (
                    <label key={x.key}>
                      {x.label}

                      {!x.optional ||
                      x.key === 'affiliation'
                        ? ' *'
                        : ''}

                      {x.options ? (
                        <select
                          value={
                            draft.values[x.key] || ''
                          }
                          onChange={(e) =>
                            change(x.key, e.target.value)
                          }
                        >
                          <option value="">
                            Select{' '}
                            {x.label.toLowerCase()}
                          </option>

                          {x.options.map((o) => (
                            <option key={o}>
                              {o}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          readOnly={draft.step === 0}
                          type={x.type || 'text'}
                          value={
                            draft.values[x.key] || ''
                          }
                          onChange={(e) =>
                            change(x.key, e.target.value)
                          }
                          placeholder={`Enter ${x.label.toLowerCase()}`}
                        />
                      )}
                    </label>
                  ))}
                </div>
              )}


              {draft.step===1 && <section className={s.authoritySection}>
                <div className={s.authorityIntro}><h3>Regulatory &amp; Academic Bodies</h3><p>Manage affiliation, awarding bodies and applicable regulatory approvals. Records are shared across institution setup.</p></div>
                <div className={s.authorityTabs}>{['Affiliating body','Awarding body','Syllabus authority','Regulatory body','Accreditation body','Recognition body'].map(kind=><button type="button" key={kind} aria-pressed={authorityForm.kind===kind} className={authorityForm.kind===kind?s.selectedAuthority:''} onClick={()=>{setAuthorityForm({...emptyAuthority,kind});setAuthority('');setCustomAuthority('');setMessage('')}}>{kind}</button>)}</div>
                <div className={s.authorityCard}><h3>{authorityForm.kind==='Regulatory body'?'Regulatory Authorities':'Affiliation & Awarding Body'}</h3><div className={s.grid}>
{selectField('Authority name',authority,authorityForm.kind==='Regulatory body'?[...authorities,'PCI','BCI','COA','NCTE','NCVET']:authorityForm.kind==='Accreditation body'?['NAAC','NBA','Other']:authorityForm.kind==='Recognition body'?['Government of Karnataka','Other']:[draft.values.name,...registry().institutions.filter(i=>registry().tenants.some(t=>t.id===i.tenantId&&t.type==='University')).map(i=>i.name),draft.values.affiliation,draft.values.awarding,'Institution itself (if authorised)','Internal certification authority','Other'].filter(Boolean),setAuthority)}
              {authority==='Other'&&<label>Authority name *<input value={customAuthority} onChange={e=>setCustomAuthority(e.target.value)}/></label>}
              <label>Official reference *<input value={authorityForm.reference} onChange={e=>setAuthorityForm(f=>({...f,reference:e.target.value}))}/></label><label>Effective date *<input type="date" value={authorityForm.effective} onChange={e=>setAuthorityForm(f=>({...f,effective:e.target.value}))}/></label>
                {selectField('Approval status',authorityForm.status||'',['Approved','Pending','Expired'],v=>setAuthorityForm(f=>({...f,status:v})),false)}
                {selectField('Applicable academic level',authorityForm.level||'',levels,v=>setAuthorityForm(f=>({...f,level:v})),false)}
                <label>Valid until (if applicable)<input type="date" min={authorityForm.effective||undefined} value={authorityForm.until||''} onChange={e=>setAuthorityForm(f=>({...f,until:e.target.value}))}/></label>
                <label>Supporting document reference<input placeholder="Enter document ID or reference" value={authorityForm.evidence||''} onChange={e=>setAuthorityForm(f=>({...f,evidence:e.target.value}))}/></label>
                </div><div className={s.unitFormActions}><button type="button" onClick={()=>{setAuthorityForm({...emptyAuthority,kind:authorityForm.kind});setAuthority('');setCustomAuthority('');setMessage('')}}>Clear</button><button type="button" className={s.addUnitButton} onClick={saveAuthority}>{authorityForm.id?'Update authority':'+ Add '+authorityForm.kind.toLowerCase()}</button></div></div>
                <div className={s.authorityCard}><h3>Registered academic bodies ({records.length})</h3>{!records.length&&<p className={s.treeEmpty}>No authorities registered yet.</p>}
              {records.map(r=><div className={s.treeRow} key={r.id}><div className={s.treeText}><strong>{r.name}</strong><span>{r.kind} · {r.reference||'Reference required'} · {r.effective}</span></div><div className={s.treeHeaderActions}><button type="button" onClick={()=>{setAuthorityForm(r);setAuthority('Other');setCustomAuthority(r.name)}}>Edit</button><button type="button" disabled={authorityUsed(r.name)} onClick={()=>storeRecords(records.filter(x=>x.id!==r.id))}>Remove</button></div></div>)}</div></section>}

              {message && (
                <p
                  role="status"
                  className={`${s.message} ${
                    message.endsWith('successfully.')
                      ? s.successMessage
                      : ''
                  }`}
                >
                  {message}
                </p>
              )}

              {draft.step===3&&<Academic embedded initial="frameworks" allowed={["frameworks","applicability","rules"]} setupOverride={draft}/>}
              {draft.step===5&&<Academic embedded mode="quality" initial="criteria" allowed={["criteria"]} setupOverride={draft}/>}
              
              {/* EXISTING FOOTER ACTIONS */}

              <div hidden={draft.step===2&&orgOpen&&!sharedView} className={s.actions} style={draft.step===2?{position:"static",paddingBottom:16,display:orgOpen&&!sharedView?"none":undefined}:undefined}>
                <button
                  disabled={draft.step === 0 || (draft.step===2 && orgOpen)}
                  onClick={() => {
                    setDraft((d) => ({
                      ...d,
                      step: sequence[sequence.indexOf(d.step)-1],
                    }));

                    setMessage('');
                  }}
                >
                  ← Back
                </button>

                <button
                  onClick={() => {
                    if (draft.step === 3 && Object.entries(policy).some(([k,v])=>v!==blankPolicy[k as keyof Policy])) {setMessage('Add or cancel the policy before saving.');return;}
                    if (draft.step === 2 && (editingId || orgOpen)) {
                      setSharedView(false);
                      setMessage(
                        'Update or cancel the unit before saving.'
                      );
                      return;
                    }

                    if((draft.step===3||draft.step===2) && Object.entries(policy).some(([k,v])=>v!==blankPolicy[k as keyof Policy])){setMessage('Add or cancel the policy before saving.');return;}
                    if (save(draft)) {
                      setMessage(
                        'Draft saved on this browser.'
                      );
                    }
                  }}
                >
                  Save Draft
                </button>

                {draft.step !== 6 ? (
                  <button
                    className={s.primary}
                    onClick={next}
                  >
                    Save & Continue →
                  </button>
                ) : (
                  <button
                    className={s.primary}
                    disabled={!confirm}
                    onClick={() => {
                      const i = [...sequence.filter(n=>n!==6),3].find(n=>!!error(n)) ?? -1;

                      if (i >= 0) {
                        setMessage(error(i));

                        setDraft((d) => ({
                          ...d,
                          step: i===3?2:i,
                        }));

                        return;
                      }

                      if (
                        save({
                          ...draft,
                          complete: true,
                        })
                      ) {
                        setOverview(true); setEditingSetup(false); setConfirm(false); setMessage(''); if(session.institutionId) refreshCounts(session.institutionId); window.history.replaceState(null, "", window.location.pathname);
                      }
                    }}
                  >
                    Activate Institution
                  </button>
                )}
              </div>
            </section>
          </div>}
        </>}
        </main>
      </div>
    </div>
  );
}
