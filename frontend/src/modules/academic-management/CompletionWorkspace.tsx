
'use client';

import {useState} from 'react';
import type {Data,RecordRow} from '../foundation/store';

import {
  records,
  eligibility,
  programmeAttainment,
  aggregate,
  lifecycleNext
} from './completion-engine';

import {readSession} from '../course-management/config/access';

import {getTenantType} from '../administration/registry';

import s from '../foundation/Foundation.module.css';

type Props={
  mode:string;
  data:Data;
  persist:(d:Data)=>void;
  can:(a:string)=>boolean;
  actor:string;
  setup:any;
};

const historicalStatuses=[
  'Archived',
  'Superseded',
  'Inactive'
];

const versionedCollections=[
  'curricula',
  'syllabi',
  'learningPaths',
  'digitalCourses'
];

const collectionLabels:Record<string,string>={
  years:'Academic years',
  terms:'Semesters & terms',
  programmes:'Programmes',
  curricula:'Curriculum & schemes',
  syllabi:'Syllabi',
  batches:'Batches',
  sections:'Sections',
  learningPaths:'Learning paths',
  digitalCourses:'Digital courses',
  jobFamilies:'Job families',
  jobRoles:'Job roles',
  competencyFrameworks:'Competency frameworks',
  complianceTraining:'Compliance training',
  ngoInitiatives:'Initiatives',
  ngoProjects:'Projects',
  beneficiaryGroups:'Beneficiary groups',
  governmentServices:'Government services',
  cadres:'Cadres',
  capacityProgrammes:'Capacity building programmes',
  skillQualifications:'Skill qualifications',
  trainingProgrammes:'Training programmes',
  trainingBatches:'Training batches',
  bootcampTracks:'Training tracks',
  bootcampCohorts:'Cohorts'
};

const tenantCollections:Record<string,string[]>={
  University:[
    'years',
    'terms',
    'programmes',
    'curricula',
    'syllabi',
    'batches',
    'sections',
    'learningPaths',
    'digitalCourses'
  ],

  College:[
    'years',
    'terms',
    'programmes',
    'curricula',
    'syllabi',
    'batches',
    'sections',
    'learningPaths',
    'digitalCourses'
  ],

  Institution:[
    'years',
    'terms',
    'programmes',
    'curricula',
    'syllabi',
    'batches',
    'sections',
    'learningPaths',
    'digitalCourses'
  ],

  Corporate:[
    'jobFamilies',
    'jobRoles',
    'competencyFrameworks',
    'complianceTraining',
    'learningPaths',
    'digitalCourses'
  ],

  NGO:[
    'ngoInitiatives',
    'ngoProjects',
    'beneficiaryGroups',
    'learningPaths',
    'digitalCourses'
  ],

  Government:[
    'governmentServices',
    'cadres',
    'capacityProgrammes',
    'competencyFrameworks',
    'learningPaths',
    'digitalCourses'
  ],

  'Skill Academy':[
    'skillQualifications',
    'trainingProgrammes',
    'trainingBatches',
    'learningPaths',
    'digitalCourses'
  ],

  Bootcamp:[
    'bootcampTracks',
    'bootcampCohorts',
    'learningPaths',
    'digitalCourses'
  ]
};

export default function CompletionWorkspace({
  mode,
  data,
  persist,
  can,
  actor,
  setup
}:Props){

  const [f,F]=useState<Record<string,string>>({});

  const [message,M]=useState('');

  const session=readSession();

  const institutionId=session?.institutionId||'';

  const tenantType=
    getTenantType(institutionId)||
    session?.tenant||
    'Institution';

  const availableCollections=
    tenantCollections[tenantType]||
    tenantCollections.Institution;

  const selectedDataset=
    availableCollections.includes(f.dataset)
      ?f.dataset
      :'';

  const rows=(k:string):RecordRow[]=>
    records(data,k);

  const name=(r:RecordRow)=>
    r.name||r.code||r.email||r.id;

  const get=(k:string,id:string)=>
    rows(k).find(r=>r.id===id);

  const set=(k:string,v:string)=>
    F(o=>({...o,[k]:v}));

  const configured=(k:string)=>
    rows(k).filter(
      r=>!historicalStatuses.includes(r.status)
    );

  const approved=(k:string)=>
    rows(k).filter(
      r=>['Approved','Published'].includes(r.status)
    );

  const select=(
    k:string,
    label:string,
    list:RecordRow[]
  )=>(

    <label>

      {label}

      <select
        value={f[k]||''}
        onChange={e=>{

          const value=e.target.value;

          F(old=>{

            const next={
              ...old,
              [k]:value
            };

            if(k==='batch'){
              next.snapshot='';
            }

            if(k==='student'){
              next.curriculum='';
            }

            return next;
          });

          M('');
        }}
      >

        <option value="">
          Select {label}
        </option>

        {list.map(r=>(
          <option
            key={r.id}
            value={r.id}
          >
            {name(r)}
          </option>
        ))}

      </select>

    </label>
  );

  const button=(
    label:string,
    fn:()=>void,
    action='edit'
  )=>(

    <button
      type="button"
      disabled={!setup.complete||!can(action)}
      onClick={fn}
    >
      {label}
    </button>
  );

  // ==============================================
  // LOCAL STORAGE PERSISTENCE & AUDIT
  // ==============================================

  function commit(
    k:string,
    list:RecordRow[],
    label:string,
    action='edit',
    recordId=''
  ):boolean{

    if(!setup.complete||!can(action)){

      M('Permission or institution setup required.');

      return false;
    }

    try{

      persist({

        ...data,

        [k]:list,

        academicAudit:[
          ...rows('academicAudit'),

          {
            id:crypto.randomUUID(),
            name:label,
            collection:k,
            recordId,
            institutionId,
            status:action,
            actor,
            date:new Date().toISOString()
          }
        ]
      });

      M(label);

      return true;

    }catch{

      M('Unable to save records. Check browser storage capacity.');

      return false;
    }
  }

  // ==============================================
  // SHARED TABLE
  // ==============================================

  const table=(
    list:RecordRow[],
    keys:string[],
    action?:(r:RecordRow)=>React.ReactNode
  )=>(

    <div className={s.table}>

      <table>

        <thead>

          <tr>

            {keys.map(k=>(
              <th key={k}>{k}</th>
            ))}

            {action&&<th>Actions</th>}

          </tr>

        </thead>

        <tbody>

          {list.map(r=>(

            <tr key={r.id}>

              {keys.map(k=>(
                <td key={k}>
                  {r[k]||'—'}
                </td>
              ))}

              {action&&(
                <td>{action(r)}</td>
              )}

            </tr>
          ))}

        </tbody>

      </table>

      {!list.length&&(
        <p>No records available.</p>
      )}

    </div>
  );

  // ==============================================
  // GRADUATION CREDIT AUDIT
  // ==============================================

  const learnerRoles=[
    'Student',
    'Learner',
    'Employee',
    'Participant',
    'Beneficiary',
    'Officer',
    'Trainee',
    'Bootcamp Learner'
  ];

  const students=rows('users').filter(
    r=>
      learnerRoles.includes(r.role)&&
      !historicalStatuses.includes(r.status)
  );

  const selectedStudent=
    students.find(r=>r.id===f.student);

  const selectedCurriculum=
    get('curricula',f.curriculum);

  const curriculumOptions=
    configured('curricula').filter(
      curriculum=>
        !selectedStudent?.programme||
        curriculum.programme===selectedStudent.programme
    );

  const validStudentCurriculum=
    !!selectedStudent&&
    !!selectedCurriculum&&
    (
      !selectedStudent.programme||
      selectedStudent.programme===selectedCurriculum.programme
    );

  const result=validStudentCurriculum
    ?eligibility(
      data,
      f.student,
      f.curriculum
    )
    :null;

  // ==============================================
  // ACCREDITATION METRIC CONSOLIDATION
  // ==============================================

  const metricRows=
    f.metric
      ?aggregate(data,f.metric,f.year)
      :[];

  const methods=new Set(
    metricRows.map(r=>r.method)
  );

  const validMetricValues=
    metricRows.every(
      r=>
        r.numerator!==undefined&&
        r.numerator.trim()!==''&&
        Number.isFinite(Number(r.numerator))&&
        Number(r.numerator)>=0&&
        (
          r.method==='Count'||
          (
            Number.isFinite(Number(r.denominator))&&
            Number(r.denominator)>0
          )
        )&&
        (
          r.method!=='Percentage'||
          Number(r.numerator)<=Number(r.denominator)
        )
    );

  const numerator=metricRows.reduce(
    (n,r)=>n+Number(r.numerator),
    0
  );

  const denominator=metricRows.reduce(
    (n,r)=>n+Number(r.denominator||0),
    0
  );

  const total=
    !metricRows.length||
    !validMetricValues||
    methods.size!==1||
    !['Count','Percentage','Ratio'].some(
      method=>methods.has(method)
    )
      ?null
      :methods.has('Count')
        ?numerator
        :denominator>0
          ?numerator/denominator*
            (methods.has('Percentage')?100:1)
          :null;

  // ==============================================
  // CONFIGURATION SNAPSHOT VALIDATION
  // ==============================================

  function validSnapshot(
    snapshot:RecordRow
  ):boolean{

    if(
      !snapshot.snapshot||
      !snapshot.programme||
      !snapshot.version
    ){
      return false;
    }

    try{

      const parsed=JSON.parse(snapshot.snapshot);

      return (
        parsed!==null&&
        typeof parsed==='object'&&
        parsed.programme?.id===snapshot.programme
      );

    }catch{

      return false;
    }
  }

  const selectedBatch=
    get('batches',f.batch);

  const availableSnapshots=
    rows('configurationSnapshots').filter(
      r=>
        r.programme===selectedBatch?.programme&&
        validSnapshot(r)
    );

  function pinBatchConfiguration(){

    const batch=get('batches',f.batch);

    const snapshot=get(
      'configurationSnapshots',
      f.snapshot
    );

    if(
      !batch||
      !snapshot||
      batch.programme!==snapshot.programme||
      batch.configurationSnapshot||
      historicalStatuses.includes(batch.status)
    ){

      M('Select a matching, unpinned batch and configuration snapshot.');

      return;
    }

    if(!validSnapshot(snapshot)){

      M('The selected configuration snapshot is invalid.');

      return;
    }

    const pinnedAt=new Date().toISOString();

    const updated=rows('batches').map(
      r=>r.id===batch.id
        ?{
          ...r,
          configurationSnapshot:snapshot.id,
          configurationVersion:snapshot.version,
          configurationEffectiveDate:snapshot.effective||'',
          configurationPinnedAt:pinnedAt,
          configurationPinnedBy:actor,
          configurationLocked:'Yes'
        }
        :r
    );

    if(
      commit(
        'batches',
        updated,
        'Batch configuration pinned',
        'edit',
        batch.id
      )
    ){

      F(old=>({
        ...old,
        batch:'',
        snapshot:''
      }));
    }
  }

  // ==============================================
  // RECORD DEPENDENCY CHECK
  // ==============================================

  function activeDependencies(
    collection:string,
    recordId:string
  ):boolean{

    const dependencyFields:
      Record<string,{collection:string;field:string}[]>=
    {
      years:[
        {collection:'terms',field:'year'},
        {collection:'batches',field:'year'},
        {collection:'curricula',field:'year'}
      ],

      terms:[
        {collection:'offerings',field:'term'}
      ],

      programmes:[
        {collection:'curricula',field:'programme'},
        {collection:'batches',field:'programme'}
      ],

      curricula:[
        {collection:'syllabi',field:'curriculum'},
        {collection:'learningPaths',field:'curriculum'},
        {collection:'batches',field:'curriculum'}
      ],

      syllabi:[
        {collection:'offerings',field:'syllabus'},
        {collection:'digitalCourses',field:'syllabus'},
        {collection:'digitalCourses',field:'syllabusId'}
      ],

      batches:[
        {collection:'sections',field:'batch'},
        {collection:'offerings',field:'batch'}
      ],

      sections:[
        {collection:'offerings',field:'section'}
      ],

      learningPaths:[
        {
          collection:'learningPathAssignments',
          field:'learningPathId'
        }
      ],

      digitalCourses:[
        {
          collection:'offerings',
          field:'digitalCourseId'
        }
      ],

      jobFamilies:[
        {collection:'jobRoles',field:'family'}
      ],

      jobRoles:[
        {collection:'designations',field:'jobRole'},
        {collection:'roleCompetencies',field:'jobRole'}
      ],

      competencyFrameworks:[
        {collection:'competencies',field:'framework'}
      ],

      ngoInitiatives:[
        {collection:'ngoProjects',field:'initiative'}
      ],

      ngoProjects:[
        {collection:'beneficiaryGroups',field:'project'}
      ],

      beneficiaryGroups:[
        {collection:'beneficiaryStages',field:'group'}
      ],

      governmentServices:[
        {collection:'cadres',field:'service'}
      ],

      cadres:[
        {collection:'serviceGrades',field:'cadre'},
        {collection:'capacityProgrammes',field:'cadre'}
      ],

      skillQualifications:[
        {
          collection:'trainingProgrammes',
          field:'qualification'
        }
      ],

      trainingProgrammes:[
        {
          collection:'trainingBatches',
          field:'programme'
        }
      ],

      bootcampTracks:[
        {collection:'bootcampCohorts',field:'track'}
      ]
    };

    return (
      dependencyFields[collection]||[]
    ).some(dependency=>

      rows(dependency.collection).some(
        record=>
          record[dependency.field]===recordId&&
          !historicalStatuses.includes(record.status)&&
          !historicalStatuses.includes(record.lifecycle)&&
          !['Completed','Cancelled'].includes(record.status)
      )
    );
  }

  // ==============================================
  // PUBLICATION READINESS
  // ==============================================

  function publicationError(
    collection:string,
    record:RecordRow
  ):string{

    if(collection==='curricula'){

      const links=rows('curriculumCourses').filter(
        r=>r.curriculum===record.id
      );

      if(!links.length){

        return 'Map academic courses before publishing the curriculum.';
      }

      if(
        links.some(
          r=>!get('courses',r.course)
        )
      ){

        return 'The curriculum contains unavailable academic course references.';
      }
    }

    if(collection==='syllabi'){

      const curriculum=get(
        'curricula',
        record.curriculum
      );

      const mapping=get(
        'curriculumCourses',
        record.mapping
      );

      if(
        !curriculum||
        curriculum.status!=='Published'
      ){

        return 'Publish the related curriculum first.';
      }

      if(
        !mapping||
        mapping.curriculum!==record.curriculum||
        mapping.course!==record.course
      ){

        return 'Select a valid curriculum course mapping.';
      }

      if(
        !record.authority||
        !record.awardingBody||
        !record.reference
      ){

        return 'Complete syllabus authority, awarding body and official reference.';
      }

      const units=rows('syllabusUnits').filter(
        r=>r.syllabus===record.id
      );

      const topics=rows('syllabusTopics').filter(
        r=>r.syllabus===record.id
      );

      const assessments=
        rows('syllabusAssessments').filter(
          r=>r.syllabus===record.id
        );

      if(!units.length){

        return 'Add syllabus units before publication.';
      }

      if(
        units.some(
          unit=>!topics.some(
            topic=>topic.unit===unit.id
          )
        )||
        topics.some(
          topic=>!units.some(
            unit=>unit.id===topic.unit
          )
        )
      ){

        return 'Every syllabus unit must contain valid topics.';
      }

      const hourFields=[
        'theoryHours',
        'practicalHours',
        'tutorialHours'
      ];

      for(const field of hourFields){

        const expected=Number(record[field]||0);

        const validUnits=units.every(unit=>
          Number.isFinite(Number(unit[field]||0))&&
          Number(unit[field]||0)>=0
        );

        const actual=units.reduce(
          (sum,unit)=>sum+Number(unit[field]||0),
          0
        );

        if(
          !validUnits||
          !Number.isFinite(expected)||
          expected<0||
          Math.abs(expected-actual)>0.001
        ){

          return 'Syllabus planned hours do not match the unit hours.';
        }
      }

      const weightage=assessments.reduce(
        (sum,r)=>sum+Number(r.weightage||0),
        0
      );

      if(
        !assessments.length||
        assessments.some(
          r=>
            !r.weightage||
            !Number.isFinite(Number(r.weightage))||
            Number(r.weightage)<0||
            Number(r.weightage)>100
        )||
        Math.abs(weightage-100)>0.001
      ){

        return 'Assessment weightage must total 100%.';
      }
    }

    if(collection==='learningPaths'){

      const items=rows('learningPathItems').filter(
        r=>r.learningPathId===record.id
      );

      if(!items.length){

        return 'Add learning activities before publishing the learning path.';
      }

      if(
        items.some(
          item=>
            !item.referenceId||
            !Number.isInteger(Number(item.order))||
            Number(item.order)<1
        )
      ){

        return 'Complete all learning activity references and sequence values.';
      }

      if(
        new Set(
          items.map(item=>Number(item.order))
        ).size!==items.length
      ){

        return 'Learning activity sequence values must be unique.';
      }

      for(const item of items){

        if(!item.prerequisite)continue;

        const prerequisite=items.find(
          r=>r.id===item.prerequisite
        );

        if(
          !prerequisite||
          prerequisite.id===item.id||
          Number(prerequisite.order)>=Number(item.order)
        ){

          return 'Learning activities must reference valid earlier prerequisites.';
        }
      }
    }

    return '';
  }

  // ==============================================
  // VERSIONED RECORD LIFECYCLE
  // ==============================================

  function nextVersionStatus(
    record:RecordRow
  ):string|null{

    const transitions:Record<string,string>={
      Draft:'Submitted',
      Rejected:'Draft',
      Submitted:'Approved',
      Approved:'Published',
      Published:'Archived'
    };

    return transitions[record.status||'Draft']||null;
  }

  function transitionVersionedRecord(
    collection:string,
    record:RecordRow,
    next:string
  ){

    const current=get(collection,record.id);

    if(
      !current||
      nextVersionStatus(current)!==next
    ){

      M('The record status has changed. Refresh the selection.');

      return;
    }

    const action=
      next==='Approved'
        ?'approve'
        :next==='Published'
          ?'publish'
          :next==='Archived'
            ?'archive'
            :'edit';

    if(!can(action)){

      M('You do not have permission for this action.');

      return;
    }

    if(next==='Published'){

      // Digital course publication is managed by
      // the dedicated Course Management workflow.
      if(collection==='digitalCourses'){

        M('Publish digital courses through Course Management.');

        return;
      }

      const error=publicationError(
        collection,
        current
      );

      if(error){

        M(error);

        return;
      }
    }

    if(
      next==='Archived'&&
      activeDependencies(collection,current.id)
    ){

      M('This record has active dependent records and cannot be archived.');

      return;
    }

    const timestamp=new Date().toISOString();

    const updated:RecordRow={

      ...current,

      status:next,

      updatedAt:timestamp,

      updatedBy:actor
    };

    if(next==='Submitted'){

      updated.submittedAt=timestamp;
      updated.submittedBy=actor;
    }

    if(next==='Approved'){

      updated.approvedAt=timestamp;
      updated.approvedBy=actor;
    }

    if(next==='Published'){

      updated.publishedAt=timestamp;
      updated.publishedBy=actor;
    }

    if(next==='Archived'){

      updated.archivedAt=timestamp;
      updated.archivedBy=actor;
    }

    const nextData:Data={

      ...data,

      [collection]:rows(collection).map(
        r=>r.id===current.id
          ?updated
          :r
      ),

      academicAudit:[
        ...rows('academicAudit'),

        {
          id:crypto.randomUUID(),
          name:'Record status changed to '+next,
          collection,
          recordId:current.id,
          institutionId,
          status:action,
          actor,
          date:timestamp
        }
      ]
    };

    if(
      next==='Published'||
      next==='Archived'
    ){

      const childCollections:
        Record<string,{collection:string;field:string}[]>=
      {
        curricula:[
          {
            collection:'curriculumCourses',
            field:'curriculum'
          }
        ],

        syllabi:[
          {
            collection:'syllabusUnits',
            field:'syllabus'
          },
          {
            collection:'syllabusTopics',
            field:'syllabus'
          },
          {
            collection:'syllabusResources',
            field:'syllabus'
          },
          {
            collection:'syllabusAssessments',
            field:'syllabus'
          }
        ],

        learningPaths:[
          {
            collection:'learningPathItems',
            field:'learningPathId'
          }
        ]
      };

      const children:Data={};

      for(
        const child of childCollections[collection]||[]
      ){

        children[child.collection]=
          rows(child.collection).filter(
            r=>r[child.field]===current.id
          );
      }

      nextData.lifecycleSnapshots=[

        ...rows('lifecycleSnapshots'),

        {
          id:crypto.randomUUID(),
          collection,
          recordId:current.id,
          version:current.version||'1',
          name:current.name||current.id,
          status:next,
          actor,
          createdAt:timestamp,

          snapshot:JSON.stringify({
            record:updated,
            children
          })
        }
      ];
    }

    try{

      if(!setup.complete){

        M('Complete institution setup first.');

        return;
      }

      persist(nextData);

      M('Record status changed to '+next);

    }catch{

      M('Unable to save the lifecycle update.');
    }
  }

  // ==============================================
  // EXISTING ACADEMIC ACTIVATION LIFECYCLE
  // ==============================================

  function transitionLifecycle(
    collection:string,
    record:RecordRow,
    next:string
  ){

    const current=get(collection,record.id);

    if(!current){

      M('Record is no longer available.');

      return;
    }

    const expected=lifecycleNext({
      ...current,
      status:current.lifecycle||'Draft'
    });

    if(expected!==next){

      M('Invalid lifecycle transition.');

      return;
    }

    if(
      ['Approved','Active'].includes(next)&&
      !['Approved','Published'].includes(current.status)
    ){

      M('Approve the underlying record before activation.');

      return;
    }

    if(
      ['Archived','Inactive','Retired','Closed'].includes(next)&&
      activeDependencies(collection,current.id)
    ){

      M('Active dependent records must be resolved first.');

      return;
    }

    const action=
      next==='Approved'
        ?'approve'
        :'edit';

    commit(

      collection,

      rows(collection).map(
        r=>r.id===current.id
          ?{
            ...r,
            lifecycle:next,
            lifecycleUpdatedAt:new Date().toISOString(),
            lifecycleUpdatedBy:actor
          }
          :r
      ),

      'Lifecycle changed to '+next,

      action,

      current.id
    );
  }

  // ==============================================
  // WORKSPACE TITLES
  // ==============================================

  const titles:Record<string,string>={
    awardAudit:'Graduation credit audit',
    programmeAttainment:'Programme outcome attainment',
    metricConsolidation:'Metric consolidation & source records',
    batchVersions:'Batch configuration protection',
    academicLifecycle:'Academic lifecycle'
  };

  // ==============================================
  // WORKSPACE UI
  // ==============================================

  return (

    <section className={s.card}>

      <h2>{titles[mode]||'Academic operations'}</h2>

      {message&&(
        <p role="status">{message}</p>
      )}

      {/* =========================================
          GRADUATION CREDIT AUDIT
      ========================================= */}

      {mode==='awardAudit'&&(

        <>

          <div className={s.grid}>

            {select(
              'student',
              'Student',
              students
            )}

            {select(
              'curriculum',
              'Curriculum',
              curriculumOptions
            )}

          </div>

          {result&&(

            <>

              <p>

                Earned: {result.earned}

                {' · '}

                Approved transfer: {result.transfer}

                {' · '}

                Required: {result.required}

                {' · '}

                Remaining: {result.remaining}

              </p>

              <p style={{
                color:result.eligible
                  ?'#218252'
                  :'#C05512'
              }}>

                {result.eligible
                  ?'Credit and core-course checks passed'
                  :'Credit or core-course checks incomplete'}

              </p>

              <p>Missing core courses</p>

              {table(
                result.missing.map(r=>({
                  ...r,
                  course:get('courses',r.course)?.name||r.course
                })),
                [
                  'course',
                  'semester',
                  'category'
                ]
              )}

              <small>

                Elective groups and equivalence
                exemptions require separate review.
                This is not final award authorisation.

              </small>

            </>
          )}

          {f.student&&
            f.curriculum&&
            !validStudentCurriculum&&(

              <p>

                Select a valid curriculum matching
                the learner's programme.

              </p>
            )}

        </>
      )}

      {/* =========================================
          PROGRAMME OUTCOME ATTAINMENT
      ========================================= */}

      {mode==='programmeAttainment'&&(

        <>

          {select(
            'programme',
            'Programme',
            configured('programmes')
          )}

          {f.programme&&table(

            programmeAttainment(
              data,
              f.programme
            ).map(({outcome,score})=>({

              ...outcome,

              attainment:
                score===null
                  ?'No measurement'
                  :score.toFixed(2)+'%'

            })),

            [
              'code',
              'name',
              'attainment'
            ]
          )}

        </>
      )}

      {/* =========================================
          METRIC CONSOLIDATION
      ========================================= */}

      {mode==='metricConsolidation'&&(

        <>

          <div className={s.grid}>

            {select(
              'metric',
              'Metric',
              rows('metrics')
            )}

            {select(
              'year',
              'Academic year',
              rows('years')
            )}

          </div>

          {f.metric&&(

            <>

              <p>

                Approved distinct source records:
                {' '}{metricRows.length}

                {' · '}

                Consolidated value:
                {' '}

                {total===null
                  ?'Not available / invalid or mixed formulas'
                  :total.toFixed(2)}

              </p>

              {table(

                metricRows,

                [
                  'year',
                  'method',
                  'numerator',
                  'denominator',
                  'reference',
                  'value'
                ]
              )}

              <small>

                Only approved records are included.
                Source references must represent
                non-overlapping populations.

              </small>

            </>
          )}

        </>
      )}

      {/* =========================================
          BATCH CONFIGURATION PROTECTION
      ========================================= */}

      {mode==='batchVersions'&&(

        <>

          <div className={s.grid}>

            {select(
              'batch',
              'Batch',
              configured('batches').filter(
                r=>!r.configurationSnapshot
              )
            )}

            {select(
              'snapshot',
              'Configuration snapshot',

              availableSnapshots.map(r=>({

                ...r,

                name:
                  name(r)+
                  ' · Version '+
                  r.version

              }))
            )}

          </div>

          <div className={s.buttons}>

            {button(
              'Pin batch configuration',
              pinBatchConfiguration
            )}

          </div>

          {table(

            rows('batches').map(r=>{

              const snapshot=get(
                'configurationSnapshots',
                r.configurationSnapshot
              );

              return {

                ...r,

                programme:
                  get('programmes',r.programme)?.name||
                  r.programme,

                configurationSnapshot:
                  snapshot?.name||
                  r.configurationSnapshot||
                  'Not pinned',

                configurationVersion:
                  r.configurationVersion||
                  snapshot?.version||
                  '—',

                configurationLocked:
                  r.configurationSnapshot
                    ?'Locked'
                    :'Not pinned'
              };
            }),

            [
              'name',
              'programme',
              'configurationSnapshot',
              'configurationVersion',
              'configurationLocked'
            ]
          )}

          <small>

            Snapshot references cannot be replaced
            through this workspace after pinning.
            Existing operational records continue
            using their original curriculum
            relationships.

          </small>

        </>
      )}

      {/* =========================================
          ACADEMIC & LEARNING LIFECYCLE
      ========================================= */}

      {mode==='academicLifecycle'&&(

        <>

          <p>

            Manage configuration lifecycle and
            publication according to the tenant's
            academic or learning framework.

          </p>

          {select(

            'dataset',

            'Record type',

            availableCollections.map(id=>({

              id,

              name:collectionLabels[id]||id

            }))
          )}

          {selectedDataset&&(

            <>

              {table(

                rows(selectedDataset).map(r=>({

                  ...r,

                  name:name(r),

                  lifecycle:r.lifecycle||'Draft',

                  version:r.version||'—'

                })),

                [
                  'name',
                  'version',
                  'status',
                  'lifecycle'
                ],

                record=>{

                  // Digital courses retain their
                  // dedicated publication workflow.
                  if(selectedDataset==='digitalCourses'){

                    return (
                      <small>
                        Managed in Course Management
                      </small>
                    );
                  }

                  if(
                    versionedCollections.includes(
                      selectedDataset
                    )
                  ){

                    const next=nextVersionStatus(
                      record
                    );

                    if(!next){

                      return (
                        <small>
                          Historical record
                        </small>
                      );
                    }

                    const action=
                      next==='Approved'
                        ?'approve'
                        :next==='Published'
                          ?'publish'
                          :next==='Archived'
                            ?'archive'
                            :'edit';

                    return button(

                      next==='Submitted'
                        ?'Submit'
                        :next==='Approved'
                          ?'Approve'
                          :next==='Published'
                            ?'Publish'
                            :next==='Archived'
                              ?'Archive'
                              :next,

                      ()=>transitionVersionedRecord(
                        selectedDataset,
                        record,
                        next
                      ),

                      action
                    );
                  }

                  const next=lifecycleNext({

                    ...record,

                    status:record.lifecycle

                  });

                  return next

                    ?button(

                      next,

                      ()=>transitionLifecycle(
                        selectedDataset,
                        record,
                        next
                      ),

                      next==='Approved'
                        ?'approve'
                        :'edit'
                    )

                    :null;
                }
              )}

              {versionedCollections.includes(
                selectedDataset
              )&&(

                <>

                  <h3>Lifecycle snapshots</h3>

                  {table(

                    rows('lifecycleSnapshots').filter(
                      r=>r.collection===selectedDataset
                    ),

                    [
                      'name',
                      'version',
                      'status',
                      'actor',
                      'createdAt'
                    ],

                    record=>button(

                      'Download snapshot',

                      ()=>{

                        const blob=new Blob(

                          [record.snapshot],

                          {
                            type:'application/json'
                          }
                        );

                        const url=
                          URL.createObjectURL(blob);

                        const link=
                          document.createElement('a');

                        link.href=url;

                        link.download=
                          selectedDataset+
                          '-'+
                          record.version+
                          '-snapshot.json';

                        link.click();

                        setTimeout(
                          ()=>URL.revokeObjectURL(url),
                          1000
                        );
                      },

                      'export'
                    )
                  )}

                  <small>

                    Publication and archive snapshots
                    preserve the saved record and its
                    configured child records at the
                    time of transition.

                  </small>

                </>
              )}

            </>
          )}

        </>
      )}

    </section>
  );
}
