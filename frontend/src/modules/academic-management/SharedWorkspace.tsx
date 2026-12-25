
'use client';

import {useState} from 'react';
import type {Data,RecordRow} from '../foundation/store';
import s from '../foundation/Foundation.module.css';
import a from './Academic.module.css';

type Props={
  mode:string;
  data:Data;
  setup:any;
  persist:(d:Data)=>void;
  can:(action:string)=>boolean;
};

export default function SharedWorkspace({
  mode,
  data,
  setup,
  persist,
  can
}:Props){

 const [school,S]=useState(''),
 [level,L]=useState('UG'),
 [policy,P]=useState(''),
 [credit,C]=useState(''),
 [selected,D]=useState<string[]>([]),
 [prefix,F]=useState('BE'),
 [qualification,Q]=useState(''),
 [duration,Y]=useState('4'),
 [periods,T]=useState('8'),
 [message,M]=useState(''),
 [scope,V]=useState(''),
 [framework,W]=useState('');

 const rows=(k:string)=>data[k]||[];

 const units:RecordRow[]=setup.units||[];
 const policies:RecordRow[]=setup.policies||[];

 const label=(id:string)=>
   units.find(r=>r.id===id)?.name||id;

 const ancestors=(id:string)=>{
   const result=new Set<string>();

   while(id&&!result.has(id)){
     result.add(id);
     id=units.find(r=>r.id===id)?.parent||'';
   }

   return result;
 };

 // Fixed TS2345: explicitly return a string array.
 const levels=(r:RecordRow):string[]=>{
   const value:unknown=r.academicLevels;

   if(Array.isArray(value)){
     return value.filter(
       (item):item is string=>typeof item==='string'
     );
   }

   if(typeof value==='string'&&value.trim()){
     try{
       const parsed:unknown=JSON.parse(value);

       if(Array.isArray(parsed)){
         return parsed.filter(
           (item):item is string=>typeof item==='string'
         );
       }
     }catch{
       // Support existing plain-text academic levels.
     }

     return value
       .split(',')
       .map(v=>v.trim())
       .filter(Boolean);
   }

   return [];
 };

 const departments=units.filter(
   r=>
     r.kind==='Department'&&
     ancestors(r.id).has(school)&&
     levels(r).includes(level)
 );

 const applicable=policies.filter(
   r=>
     (!r.level||r.level===level)&&
     (
       r.scope==='Institution'||
       ancestors(school).has(r.unitId)
     )&&
     (
       !r.discipline||
       r.discipline===units.find(
         u=>u.id===school
       )?.discipline
     )
 );

 const configs=rows('sharedConfigurations');

 const config=configs.find(
   r=>r.school===school&&r.level===level
 );

 function selectSchool(v:string,l:string){

   S(v);
   L(l);

   const c=configs.find(
     r=>r.school===v&&r.level===l
   );

   P(c?.policy||'');
   C(c?.credit||'');
   F(c?.prefix||'BE');
   Q(c?.qualification||'');
   Y(c?.duration||'4');
   T(c?.periods||'8');

   D(
     rows('sharedDepartmentMappings')
       .filter(r=>r.configuration===c?.id)
       .map(r=>r.department)
   );

   M('');
 }

 function apply(){

   if(!can('create')||!setup.complete)return;

   const p=applicable.find(r=>r.id===policy);

   if(
     !school||
     !p||
     !rows('credits').some(
       r=>r.id===credit&&r.policy===policy
     )||
     !qualification.trim()||
     !prefix.trim()||
     !Number.isInteger(+duration)||
     +duration<=0||
     !Number.isInteger(+periods)||
     +periods<=0||
     !selected.length||
     selected.some(
       id=>!departments.some(r=>r.id===id)
     )
   ){
     M('Complete all fields and select eligible departments.');
     return;
   }

   if(
     config&&
     [
       policy,
       credit,
       prefix,
       qualification,
       duration,
       periods
     ].some(
       (v,i)=>v!==[
         config.policy,
         config.credit,
         config.prefix,
         config.qualification,
         config.duration,
         config.periods
       ][i]
     )
   ){
     M('Existing shared settings are locked; only additional mappings can be saved.');
     return;
   }

   const id=config?.id||crypto.randomUUID();

   const mappings=rows('sharedDepartmentMappings');

   const additions=selected.filter(
     d=>!mappings.some(
       r=>r.configuration===id&&r.department===d
     )
   );

   const programmes=[...rows('programmes')];

   for(const d of additions){

     const existing=programmes.find(
       r=>r.department===d&&r.level===level
     );

     if(existing){

       if(
         existing.policy!==policy||
         existing.credit!==credit
       ){
         M(
           'Existing programme has different policy or credits: '+
           existing.name
         );

         return;
       }

       continue;
     }

     const code=
       prefix+'-'+
       (units.find(r=>r.id===d)?.code||d);

     if(
       programmes.some(
         r=>r.code.toLowerCase()===code.toLowerCase()
       )
     ){
       M('Programme code already exists: '+code);
       return;
     }

     programmes.push({
       id:crypto.randomUUID(),
       name:qualification+' – '+label(d),
       code,
       department:d,
       level,
       policy,
       credit,
       qualification,
       duration,
       periods,
       configuration:id,
       status:'Saved'
     });
   }

   persist({
     ...data,

     sharedConfigurations:config
       ?configs
       :[
         ...configs,
         {
           id,
           school,
           level,
           policy,
           credit,
           prefix,
           qualification,
           duration,
           periods
         }
       ],

     sharedDepartmentMappings:[
       ...mappings,
       ...additions.map(department=>({
         id:crypto.randomUUID(),
         configuration:id,
         department
       }))
     ],

     programmes
   });

   M('Shared configuration and department mappings saved.');
 }

 const programmeFor=(e:RecordRow)=>{

   const offering=rows('offerings').find(
     r=>r.id===e.offering
   );

   const mapping=rows('curriculumCourses').find(
     r=>r.id===offering?.mapping
   );

   const curriculum=rows('curricula').find(
     r=>r.id===mapping?.curriculum
   );

   return rows('programmes').find(
     r=>r.id===curriculum?.programme
   );
 };

 const evidence=rows('evidence').filter(
   r=>
     !scope||
     ancestors(
       programmeFor(r)?.department||''
     ).has(scope)
 );

 const criteria=rows('criteria').filter(
   r=>!framework||r.framework===framework
 );

 const report=criteria.map(c=>({
   code:c.code,
   framework:c.framework,
   name:c.name,
   version:c.version,

   verified:evidence.filter(
     e=>
       e.status==='Approved'&&
       rows('evidenceMapping').some(
         m=>
           m.evidence===e.id&&
           m.criterion===c.id
       )
   ).length
 }));

 if(mode==='aggregation')return (

   <section className={s.card}>

     <h2>Evidence aggregation</h2>

     <div className={s.grid}>

       <label>
         Organisation scope

         <select
           value={scope}
           onChange={e=>V(e.target.value)}
         >
           <option value="">
             Entire institution
           </option>

           {units.map(r=>(
             <option key={r.id} value={r.id}>
               {r.name}
             </option>
           ))}
         </select>
       </label>

       <label>
         Framework

         <select
           value={framework}
           onChange={e=>W(e.target.value)}
         >
           <option value="">
             All frameworks
           </option>

           <option>NAAC</option>
           <option>NBA</option>
         </select>
       </label>

     </div>

     <div className={a.sharedStats}>

       {[
         ['Evidence',evidence.length],
         [
           'Verified',
           evidence.filter(
             r=>r.status==='Approved'
           ).length
         ],
         [
           'Awaiting verification',
           evidence.filter(
             r=>r.status!=='Approved'
           ).length
         ]
       ].map(([n,v])=>(
         <article key={n}>
           <strong>{v}</strong>
           <span>{n}</span>
         </article>
       ))}

     </div>

     <p>
       Counts reflect saved evidence, not official
       accreditation scores. Unlinked evidence is
       included only at institution scope.
     </p>

     <div className={s.table}>

       <table>

         <thead>
           <tr>
             <th>Framework</th>
             <th>Version</th>
             <th>Criterion</th>
             <th>Verified evidence</th>
           </tr>
         </thead>

         <tbody>

           {report.map((r,i)=>(
             <tr key={i}>
               <td>{r.framework}</td>
               <td>{r.version}</td>
               <td>{r.code} · {r.name}</td>
               <td>{r.verified}</td>
             </tr>
           ))}

         </tbody>

       </table>

     </div>

     <button
       disabled={!can('export')}
       onClick={()=>{

         const blob=new Blob(
           [
             JSON.stringify(
               {
                 scope,
                 framework,
                 criteria:report,
                 evidence
               },
               null,
               2
             )
           ],
           {type:'application/json'}
         );

         const url=URL.createObjectURL(blob);

         const link=document.createElement('a');

         link.href=url;
         link.download='accreditation-evidence.json';

         link.click();

         URL.revokeObjectURL(url);
       }}
     >
       Export scoped report
     </button>

   </section>
 );

 return (

   <section className={s.card}>

     <h2>School-level academic configuration</h2>

     <p>
       Choose a school and level. Reuse its policy
       and credit framework across departments.
     </p>

     <div className={s.grid}>

       <label>
         School

         <select
           value={school}
           onChange={e=>
             selectSchool(e.target.value,level)
           }
         >
           <option value="">Select school</option>

           {units
             .filter(r=>r.kind==='School')
             .map(r=>(
               <option key={r.id} value={r.id}>
                 {r.name}
               </option>
             ))
           }
         </select>
       </label>

       <label>
         Academic level

         <select
           value={level}
           onChange={e=>
             selectSchool(school,e.target.value)
           }
         >
           {[
             'UG',
             'PG',
             'Diploma',
             'Certificate',
             'Doctoral',
             'PG Diploma'
           ].map(v=>(
             <option key={v}>{v}</option>
           ))}
         </select>
       </label>

       <label>
         Academic policy

         <select
           disabled={!!config}
           value={policy}
           onChange={e=>{
             P(e.target.value);
             C('');
           }}
         >
           <option value="">Select policy</option>

           {applicable.map(r=>(
             <option key={r.id} value={r.id}>
               {r.name}
             </option>
           ))}
         </select>
       </label>

       <label>
         Credit framework

         <select
           disabled={!!config}
           value={credit}
           onChange={e=>C(e.target.value)}
         >
           <option value="">
             Select credit framework
           </option>

           {rows('credits')
             .filter(r=>r.policy===policy)
             .map(r=>(
               <option key={r.id} value={r.id}>
                 {r.name}
               </option>
             ))
           }
         </select>
       </label>

       {[
         ['Programme prefix',prefix,F],
         ['Qualification',qualification,Q],
         ['Duration (years)',duration,Y],
         ['Academic periods',periods,T]
       ].map(([n,v,set])=>(
         <label key={String(n)}>

           {String(n)}

           <input
             disabled={!!config}
             value={String(v)}
             onChange={e=>
               (set as (v:string)=>void)(
                 e.target.value
               )
             }
           />

         </label>
       ))}

     </div>

     <h3>Map departments</h3>

     <div className={a.bulkActions}>

       <button
         onClick={()=>D(
           departments.map(r=>r.id)
         )}
       >
         Select all
       </button>

       <strong>{selected.length} selected</strong>

     </div>

     <div className={a.bulkTargets}>

       {departments.map(r=>{

         const locked=rows(
           'sharedDepartmentMappings'
         ).some(
           m=>
             m.configuration===config?.id&&
             m.department===r.id
         );

         return (

           <label key={r.id}>

             <input
               type="checkbox"
               disabled={locked}
               checked={selected.includes(r.id)}
               onChange={e=>D(old=>
                 e.target.checked
                   ?[...old,r.id]
                   :old.filter(x=>x!==r.id)
               )}
             />

             {r.name}
             {locked?' · Mapped':''}

           </label>
         );
       })}

     </div>

     <div className={s.buttons}>

       <button
         className={s.primary}
         disabled={!can('create')||!setup.complete}
         onClick={apply}
       >
         Save configuration & map departments
       </button>

     </div>

     {message&&(
       <p role="status">{message}</p>
     )}

     <h3>Saved configurations</h3>

     {configs.map(r=>(
       <button
         key={r.id}
         onClick={()=>selectSchool(r.school,r.level)}
       >
         {label(r.school)} · {r.level} · {
           rows('sharedDepartmentMappings')
             .filter(m=>m.configuration===r.id)
             .length
         } departments
       </button>
     ))}

   </section>
 );
}
