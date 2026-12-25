
'use client';

import type {Data,RecordRow} from '../foundation/store';

import {
  getTenantType,
  getActiveProgrammeAffiliation
} from '../administration/registry';

import {readSession} from '../course-management/config/access';

import s from '../foundation/Foundation.module.css';
import a from './Academic.module.css';

type Props={
  data:Data;
  setup:any;
  change:(k:string)=>void;
};

type Check=[string,string,boolean];

type ReadinessRecord={
  id:string;
  name:string;
  checks:Check[];
};

export default function AcademicReadiness({
  data,
  setup,
  change
}:Props){

  const session=readSession();

  const institutionId=session?.institutionId||'';

  const tenantType=
    getTenantType(institutionId)||
    session?.tenant||
    'Institution';

  const academicTenant=[
    'University',
    'College',
    'Institution'
  ].includes(tenantType);

  const rows=(k:string):RecordRow[]=>data[k]||[];

  const approved=(k:string)=>
    rows(k).filter(
      r=>
        r.status==='Approved'||
        r.status==='Published'
    );

  const published=(k:string)=>
    rows(k).filter(
      r=>r.status==='Published'
    );

  const configured=(k:string)=>
    rows(k).filter(
      r=>![
        'Archived',
        'Inactive',
        'Rejected',
        'Superseded'
      ].includes(r.status)
    );

  const number=(value:unknown):number=>{
    const result=Number(value);

    return Number.isFinite(result)&&result>=0
      ?result
      :0;
  };

  const syllabusFor=(mapping:RecordRow)=>
    published('syllabi').find(
      r=>
        r.curriculum===mapping.curriculum&&
        r.course===mapping.course&&
        (!r.mapping||r.mapping===mapping.id)
    );

  const syllabusUnits=(syllabusId:string)=>
    configured('syllabusUnits').filter(
      r=>r.syllabus===syllabusId
    );

  const syllabusTopics=(syllabusId:string)=>
    configured('syllabusTopics').filter(
      r=>r.syllabus===syllabusId
    );

  const syllabusAssessments=(syllabusId:string)=>
    configured('syllabusAssessments').filter(
      r=>r.syllabus===syllabusId
    );

  const curriculumLinks=(curriculumId:string)=>
    configured('curriculumCourses').filter(
      r=>r.curriculum===curriculumId
    );

  // ==============================================
  // SYLLABUS READINESS
  // ==============================================

  function syllabusChecks(
    syllabus:RecordRow
  ):Check[]{

    const units=syllabusUnits(syllabus.id);

    const topics=syllabusTopics(syllabus.id);

    const assessments=
      syllabusAssessments(syllabus.id);

    const theory=units.reduce(
      (total,r)=>total+number(r.theoryHours),
      0
    );

    const practical=units.reduce(
      (total,r)=>total+number(r.practicalHours),
      0
    );

    const tutorial=units.reduce(
      (total,r)=>total+number(r.tutorialHours),
      0
    );

    const hoursMatch=
      units.length>0&&
      theory===number(syllabus.theoryHours)&&
      practical===number(syllabus.practicalHours)&&
      tutorial===number(syllabus.tutorialHours);

    const validTopics=
      units.length>0&&
      units.every(
        unit=>topics.some(
          topic=>topic.unit===unit.id
        )
      )&&
      topics.every(
        topic=>units.some(
          unit=>unit.id===topic.unit
        )
      );

    const assessmentWeightage=
      assessments.reduce(
        (total,r)=>total+number(r.weightage),
        0
      );

    return [
      [
        'Syllabus authority',
        'syllabi',
        !!syllabus.authority
      ],
      [
        'Awarding body',
        'syllabi',
        !!syllabus.awardingBody
      ],
      [
        'Official reference',
        'syllabi',
        !!syllabus.reference
      ],
      [
        'Syllabus units',
        'syllabusUnits',
        units.length>0
      ],
      [
        'Topics for every unit',
        'syllabusTopics',
        validTopics
      ],
      [
        'Planned hours reconciliation',
        'syllabusUnits',
        hoursMatch
      ],
      [
        'Assessment scheme',
        'syllabusAssessments',
        assessments.length>0&&
        Math.abs(assessmentWeightage-100)<0.001
      ],
      [
        'Syllabus publication',
        'syllabi',
        syllabus.status==='Published'
      ]
    ];
  }

  // ==============================================
  // EXISTING PROGRAMME READINESS — EXTENDED
  // ==============================================

  function checks(p:RecordRow):Check[]{

    const curricula=approved('curricula').filter(
      r=>r.programme===p.id
    );

    const publishedCurricula=
      published('curricula').filter(
        r=>r.programme===p.id
      );

    const batches=approved('batches').filter(
      r=>r.programme===p.id
    );

    const curriculumCourses=
      publishedCurricula.flatMap(
        curriculum=>curriculumLinks(curriculum.id)
      );

    const validCurriculumMapping=
      publishedCurricula.length>0&&
      publishedCurricula.every(
        curriculum=>{
          const links=curriculumLinks(curriculum.id);

          return links.length>0&&
            links.every(
              link=>rows('courses').some(
                course=>course.id===link.course
              )
            );
        }
      );

    const syllabusReady=
      validCurriculumMapping&&
      curriculumCourses.length>0&&
      curriculumCourses.every(
        mapping=>{
          const syllabus=syllabusFor(mapping);

          return !!syllabus&&
            syllabusChecks(syllabus).every(
              check=>check[2]
            );
        }
      );

    const result:Check[]=[
      [
        'Academic policy',
        'policies',
        (setup.policies||[]).some(
          (r:RecordRow)=>r.id===p.policy
        )
      ],
      [
        'Credit framework',
        'credits',
        rows('credits').some(
          r=>r.id===p.credit
        )
      ]
    ];

    // Programme affiliation applies to colleges.
    if(tenantType==='College'){

      const affiliation=
        institutionId
          ?getActiveProgrammeAffiliation(
            institutionId,
            p.id
          )
          :undefined;

      result.push([
        'Programme authority configuration',
        'programmeAffiliations',
        !!affiliation
      ]);
    }

    result.push(
      [
        'Approved curriculum',
        'curricula',
        curricula.length>0
      ],
      [
        'Published curriculum',
        'curricula',
        publishedCurricula.length>0
      ],
      [
        'Curriculum course mapping',
        'curriculumCourses',
        validCurriculumMapping
      ],
      [
        'Published syllabus readiness',
        'syllabi',
        syllabusReady
      ],
      [
        'PEOs',
        'peos',
        approved('peos').some(
          r=>r.programme===p.id
        )
      ],
      [
        'POs',
        'pos',
        approved('pos').some(
          r=>r.programme===p.id
        )
      ],
      [
        'PSOs',
        'psos',
        approved('psos').some(
          r=>r.programme===p.id
        )
      ],
      [
        'Batches',
        'batches',
        batches.length>0
      ],
      [
        'Sections',
        'sections',
        batches.length>0&&
        batches.every(
          b=>approved('sections').some(
            r=>r.batch===b.id
          )
        )
      ]
    );

    return result;
  }

  // ==============================================
  // COMMON LEARNING PATH READINESS
  // ==============================================

  function pathReady(
    sourceType:string,
    sourceId:string
  ):boolean{

    return published('learningPaths').some(
      path=>
        path.sourceType===sourceType&&
        (
          path.sourceId===sourceId||
          path.curriculum===sourceId
        )&&
        configured('learningPathItems').some(
          item=>item.learningPathId===path.id
        )
    );
  }

  // ==============================================
  // TENANT-SPECIFIC LEARNING READINESS
  // ==============================================

  function tenantReadiness():ReadinessRecord[]{

    switch(tenantType){

      // ------------------------------------------
      // CORPORATE
      // ------------------------------------------

      case 'Corporate':

        return configured('jobRoles').map(role=>({

          id:role.id,
          name:role.name,

          checks:[
            [
              'Job family',
              'jobFamilies',
              configured('jobFamilies').some(
                r=>r.id===role.family
              )
            ],
            [
              'Job level',
              'jobLevels',
              configured('jobLevels').some(
                r=>r.id===role.level
              )
            ],
            [
              'Designation',
              'designations',
              configured('designations').some(
                r=>r.jobRole===role.id
              )
            ],
            [
              'Role competencies',
              'roleCompetencies',
              configured('roleCompetencies').some(
                r=>
                  r.jobRole===role.id&&
                  configured('competencies').some(
                    c=>c.id===r.competency
                  )
              )
            ],
            [
              'Published learning path',
              'learningPaths',
              pathReady('Job role',role.id)
            ]
          ]
        }));

      // ------------------------------------------
      // NGO
      // ------------------------------------------

      case 'NGO':

        return configured('ngoProjects').map(project=>{

          const groups=
            configured('beneficiaryGroups').filter(
              r=>r.project===project.id
            );

          return {
            id:project.id,
            name:project.name,

            checks:[
              [
                'Parent initiative',
                'ngoInitiatives',
                configured('ngoInitiatives').some(
                  r=>r.id===project.initiative
                )
              ],
              [
                'Beneficiary groups',
                'beneficiaryGroups',
                groups.length>0
              ],
              [
                'Beneficiary development stages',
                'beneficiaryStages',
                groups.length>0&&
                groups.every(
                  group=>
                    configured('beneficiaryStages').some(
                      r=>r.group===group.id
                    )
                )
              ],
              [
                'Impact indicators',
                'impactIndicators',
                configured('impactIndicators').some(
                  r=>r.project===project.id
                )
              ],
              [
                'Published learning path',
                'learningPaths',
                pathReady('NGO programme',project.id)
              ]
            ]
          };
        });

      // ------------------------------------------
      // GOVERNMENT
      // ------------------------------------------

      case 'Government':

        return configured('cadres').map(cadre=>({

          id:cadre.id,
          name:cadre.name,

          checks:[
            [
              'Government service',
              'governmentServices',
              configured('governmentServices').some(
                r=>r.id===cadre.service
              )
            ],
            [
              'Service grades',
              'serviceGrades',
              configured('serviceGrades').some(
                r=>r.cadre===cadre.id
              )
            ],
            [
              'Officer designations',
              'governmentDesignations',
              configured('governmentDesignations').some(
                r=>r.cadre===cadre.id
              )
            ],
            [
              'Capacity building programme',
              'capacityProgrammes',
              configured('capacityProgrammes').some(
                r=>r.cadre===cadre.id
              )
            ],
            [
              'Published learning path',
              'learningPaths',
              pathReady('Government cadre',cadre.id)
            ]
          ]
        }));

      // ------------------------------------------
      // SKILL ACADEMY
      // ------------------------------------------

      case 'Skill Academy':

        return configured('skillQualifications').map(
          qualification=>{

            const programmes=
              configured('trainingProgrammes').filter(
                r=>r.qualification===qualification.id
              );

            return {
              id:qualification.id,
              name:qualification.name,

              checks:[
                [
                  'Skill domain',
                  'skillDomains',
                  configured('skillDomains').some(
                    r=>r.id===qualification.domain
                  )
                ],
                [
                  'Qualification skills',
                  'qualificationSkills',
                  configured('qualificationSkills').some(
                    r=>
                      r.qualification===qualification.id&&
                      configured('skills').some(
                        skill=>skill.id===r.skill
                      )
                  )
                ],
                [
                  'Training programmes',
                  'trainingProgrammes',
                  programmes.length>0
                ],
                [
                  'Training batches',
                  'trainingBatches',
                  programmes.length>0&&
                  programmes.every(
                    programme=>
                      configured('trainingBatches').some(
                        r=>r.programme===programme.id
                      )
                  )
                ],
                [
                  'Published learning path',
                  'learningPaths',
                  pathReady(
                    'Skill qualification',
                    qualification.id
                  )
                ]
              ]
            };
          }
        );

      // ------------------------------------------
      // BOOTCAMP
      // ------------------------------------------

      case 'Bootcamp':

        return configured('bootcampTracks').map(track=>{

          const cohorts=
            configured('bootcampCohorts').filter(
              r=>r.track===track.id
            );

          return {

            id:track.id,
            name:track.name,

            checks:[
              [
                'Cohorts',
                'bootcampCohorts',
                cohorts.length>0
              ],
              [
                'Weekly milestones',
                'bootcampMilestones',
                configured('bootcampMilestones').some(
                  r=>r.track===track.id
                )
              ],
              [
                'Practice or capstone projects',
                'bootcampProjects',
                configured('bootcampProjects').some(
                  r=>r.track===track.id
                )
              ],
              [
                'Mentoring plans',
                'mentoringPlans',
                cohorts.length>0&&
                cohorts.every(
                  cohort=>
                    configured('mentoringPlans').some(
                      r=>r.cohort===cohort.id
                    )
                )
              ],
              [
                'Career readiness milestones',
                'careerMilestones',
                configured('careerMilestones').some(
                  r=>r.track===track.id
                )
              ],
              [
                'Published learning path',
                'learningPaths',
                pathReady('Bootcamp track',track.id)
              ]
            ]
          };
        });

      default:
        return [];
    }
  }

  // ==============================================
  // COMMON READINESS CARD
  // ==============================================

  function renderReadiness(
    id:string,
    name:string,
    list:Check[]
  ){

    const done=list.filter(x=>x[2]).length;

    return (

      <article className={a.record} key={id}>

        <strong>
          {name} · {done}/{list.length}
        </strong>

        <progress
          max={list.length||1}
          value={done}
          aria-label={`${name} readiness`}
        />

        <div className={s.buttons}>

          {list.filter(x=>!x[2]).map(
            ([label,k],index)=>(
              <button
                key={`${k}-${index}`}
                onClick={()=>change(k)}
              >
                {label} pending
              </button>
            )
          )}

        </div>

        {done===list.length&&(
          <small style={{color:'#218252'}}>
            Configuration checks completed
          </small>
        )}

      </article>
    );
  }

  // ==============================================
  // NON-ACADEMIC TENANT WORKSPACE
  // ==============================================

  if(!academicTenant){

    const records=tenantReadiness();

    const ready=records.filter(
      r=>r.checks.every(check=>check[2])
    ).length;

    const readinessTitles:Record<string,string>={
      Corporate:'Workforce learning readiness',
      NGO:'Programme and beneficiary readiness',
      Government:'Service and cadre readiness',
      'Skill Academy':'Skill qualification readiness',
      Bootcamp:'Training track readiness'
    };

    return (

      <section className={s.card}>

        <h2>
          {readinessTitles[tenantType]||
            'Learning readiness'}
        </h2>

        <p>
          Configuration readiness is calculated from
          existing tenant records. Learner performance
          and delivery progress are tracked separately.
        </p>

        <div className={a.sharedStats}>

          {[
            ['Configured',records.length],
            ['Ready',ready],
            ['Pending',records.length-ready]
          ].map(([name,value])=>(
            <article key={name}>
              <strong>{value}</strong>
              <span>{name}</span>
            </article>
          ))}

        </div>

        {records.map(
          record=>renderReadiness(
            record.id,
            record.name,
            record.checks
          )
        )}

        {!records.length&&(
          <p>
            No learning framework records configured.
          </p>
        )}

        <h3>Learning path readiness</h3>

        <div className={s.table}>

          <table>

            <thead>
              <tr>
                <th>Learning path</th>
                <th>Version</th>
                <th>Activities</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody>

              {configured('learningPaths').map(path=>{

                const items=
                  configured('learningPathItems').filter(
                    r=>r.learningPathId===path.id
                  );

                return (
                  <tr key={path.id}>
                    <td>{path.name}</td>
                    <td>{path.version||'1'}</td>
                    <td>{items.length}</td>
                    <td>
                      {path.status==='Published'&&
                      items.length>0
                        ?'Ready'
                        :'Pending'}
                    </td>
                  </tr>
                );
              })}

              {!configured('learningPaths').length&&(
                <tr>
                  <td colSpan={4}>
                    No learning paths configured.
                  </td>
                </tr>
              )}

            </tbody>

          </table>

        </div>

      </section>
    );
  }

  // ==============================================
  // ACADEMIC READINESS SUMMARY
  // ==============================================

  const programmes=configured('programmes');

  const readyProgrammes=programmes.filter(
    programme=>checks(programme).every(
      check=>check[2]
    )
  ).length;

  const publishedMappings=
    published('curricula').flatMap(
      curriculum=>curriculumLinks(curriculum.id)
    );

  const coveredMappings=publishedMappings.filter(
    mapping=>!!syllabusFor(mapping)
  ).length;

  // ==============================================
  // UNIVERSITY / COLLEGE WORKSPACE
  // ==============================================

  return (

    <section className={s.card}>

      <h2>Programme readiness</h2>

      <p>
        Configuration checks only; course delivery
        and accreditation are tracked separately.
        PSO requirement is provisional.
      </p>

      <div className={a.sharedStats}>

        {[
          ['Programmes',programmes.length],
          ['Ready programmes',readyProgrammes],
          [
            'Pending programmes',
            programmes.length-readyProgrammes
          ],
          [
            'Published syllabi',
            published('syllabi').length
          ]
        ].map(([name,value])=>(
          <article key={name}>
            <strong>{value}</strong>
            <span>{name}</span>
          </article>
        ))}

      </div>

      {programmes.map(
        p=>renderReadiness(
          p.id,
          p.name,
          checks(p)
        )
      )}

      {!programmes.length&&(
        <p>No programmes configured.</p>
      )}

      {/* Existing curriculum credit audit */}

      <h3>Curriculum credit audit</h3>

      <div className={s.table}>

        <table>

          <thead>
            <tr>
              <th>Curriculum</th>
              <th>Required</th>
              <th>Mapped</th>
              <th>Difference</th>
              <th>Terms mapped</th>
            </tr>
          </thead>

          <tbody>

            {rows('curricula').map(c=>{

              const links=rows(
                'curriculumCourses'
              ).filter(
                r=>r.curriculum===c.id
              );

              const unique=links.filter(
                (r,i)=>links.findIndex(
                  x=>x.course===r.course
                )===i
              );

              const total=unique.reduce(
                (n,r)=>n+(
                  Number(
                    rows('courses').find(
                      x=>x.id===r.course
                    )?.credits
                  )||0
                ),
                0
              );

              return (

                <tr key={c.id}>

                  <td>{c.name}</td>

                  <td>{c.credits}</td>

                  <td>{total}</td>

                  <td>
                    {Number(c.credits)-total}
                  </td>

                  <td>
                    {
                      new Set(
                        links.map(r=>r.semester)
                      ).size
                    }
                  </td>

                </tr>
              );
            })}

            {!rows('curricula').length&&(
              <tr>
                <td colSpan={5}>
                  No curricula configured.
                </td>
              </tr>
            )}

          </tbody>

        </table>

      </div>

      <small>
        Credit totals are indicative; elective choice
        rules require separate validation.
      </small>

      {/* Published syllabus coverage */}

      <h3>Curriculum syllabus coverage</h3>

      <div className={a.sharedStats}>

        {[
          ['Mapped courses',publishedMappings.length],
          ['Published syllabus available',coveredMappings],
          [
            'Syllabus pending',
            publishedMappings.length-coveredMappings
          ],
          [
            'Coverage',
            publishedMappings.length
              ?`${Math.round(
                coveredMappings/
                publishedMappings.length*100
              )}%`
              :'0%'
          ]
        ].map(([name,value])=>(
          <article key={name}>
            <strong>{value}</strong>
            <span>{name}</span>
          </article>
        ))}

      </div>

      <div className={s.table}>

        <table>

          <thead>
            <tr>
              <th>Curriculum</th>
              <th>Academic course</th>
              <th>Semester</th>
              <th>Syllabus version</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>

            {publishedMappings.map(mapping=>{

              const curriculum=
                rows('curricula').find(
                  r=>r.id===mapping.curriculum
                );

              const course=
                rows('courses').find(
                  r=>r.id===mapping.course
                );

              const syllabus=syllabusFor(mapping);

              const complete=
                !!syllabus&&
                syllabusChecks(syllabus).every(
                  check=>check[2]
                );

              return (

                <tr key={mapping.id}>

                  <td>
                    {curriculum?.name||'Unavailable'}
                  </td>

                  <td>
                    {course?.name||'Unavailable'}
                  </td>

                  <td>{mapping.semester}</td>

                  <td>
                    {syllabus?.version||'—'}
                  </td>

                  <td style={{
                    color:complete
                      ?'#218252'
                      :'#C05512'
                  }}>
                    {complete
                      ?'Ready'
                      :syllabus
                        ?'Configuration pending'
                        :'Syllabus pending'}
                  </td>

                  <td>

                    <button
                      onClick={()=>change('syllabi')}
                    >
                      View syllabus
                    </button>

                  </td>

                </tr>
              );
            })}

            {!publishedMappings.length&&(
              <tr>
                <td colSpan={6}>
                  No published curriculum course
                  mappings available.
                </td>
              </tr>
            )}

          </tbody>

        </table>

      </div>

      <small>
        Coverage indicates whether a published
        syllabus exists for each mapped academic
        course. Digital content coverage is
        tracked separately in Course Management.
      </small>

      {/* Individual syllabus readiness */}

      <h3>Syllabus readiness</h3>

      {configured('syllabi').map(
        syllabus=>renderReadiness(
          syllabus.id,
          `${syllabus.name} · Version ${
            syllabus.version||'1'
          }`,
          syllabusChecks(syllabus)
        )
      )}

      {!configured('syllabi').length&&(
        <p>No syllabi configured.</p>
      )}

    </section>
  );
}
