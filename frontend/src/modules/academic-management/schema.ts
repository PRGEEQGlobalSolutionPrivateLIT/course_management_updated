
export type Field = {
  key: string;
  label: string;
  ref?: string;
  options?: string[];
  type?: string;
  optional?: boolean;
};

const f = (
  key: string,
  label: string,
  ref?: string,
  type?: string,
  optional = false
): Field => ({ key, label, ref, type, optional });

const o = (
  key: string,
  label: string,
  options: string[],
  optional = false
): Field => ({ key, label, options, optional });

export const groups = [
  ['Institution Foundation','building','#2D4CC8','institution'],
  ['Regulatory Frameworks','clipboard-check','#67096E','authorities','policies','frameworks','applicability','rules','review','history'],
  ['Academic Structure','calendar','#087D85','years','terms','batches','sections'],
  ['Programme Management','graduation-cap','#2D4CC8','programmes','specialisations','programmeAffiliations','curricula','courses','curriculumCourses'],
  ['Syllabus Management','book','#2D4CC8','syllabi','syllabusUnits','syllabusTopics','syllabusResources','syllabusAssessments','syllabusImports','academicAdoptions'],
  ['Outcome Management','award','#C05512','peos','pos','psos','cos','objectives','mapping'],
  ['Credit Management','award','#67096E','credits','creditRules','transfers','ledger'],
  ['Academic Operations','user-multiple','#087D85','offerings','allocations','registrations','sessions'],
  ['Learning Path Management','book','#2D4CC8','learningPaths','learningPathItems','learningPathAssignments'],
  ['Attainment & Progress','clipboard-check','#218252','grades','measurements','attainment','eligibility'],
  ['Academic Evidence','book','#C05512','evidence','courseFiles'],
  ['Accreditation & Quality','clipboard-check','#218252','criteria','evidenceMapping','improvements'],
  ['Reports & Analytics','dashboardsquare','#2D4CC8','reports']
];

export const schema: Record<
  string,
  { title: string; fields: Field[] }
> = {};

function add(
  k: string,
  title: string,
  ...fields: Field[]
) {
  schema[k] = { title, fields };
}

// =====================================================
// COMMON OPTIONS
// =====================================================

export const tenantTypes = [
  'University',
  'College',
  'Institution',
  'Corporate',
  'NGO',
  'Government',
  'Skill Academy',
  'Bootcamp'
];

export const academicTenantTypes = [
  'University',
  'College',
  'Institution'
];

export const academicAuthorityModels = [
  'University authored',
  'Registered university affiliation',
  'External university affiliation',
  'Autonomous institution',
  'Independent institution'
];

export const lifecycleStatuses = [
  'Draft',
  'Submitted',
  'Approved',
  'Rejected',
  'Published',
  'Superseded',
  'Archived'
];

export const courseCategories = [
  'Core',
  'Elective',
  'Open elective',
  'Professional elective',
  'Foundation',
  'Ability enhancement',
  'Skill enhancement',
  'Value added',
  'Laboratory',
  'Project',
  'Internship',
  'Dissertation',
  'Other'
];

export const syllabusSourceTypes = [
  'Institution authored',
  'Registered university adoption',
  'External authority import'
];

export const learningPathSources = [
  'Independent',
  'Academic curriculum',
  'Job role',
  'Competency framework',
  'NGO programme',
  'Government cadre',
  'Skill qualification',
  'Bootcamp track'
];

export const proficiencyLevels = [
  'Foundation',
  'Beginner',
  'Intermediate',
  'Advanced',
  'Expert'
];

export const learningItemTypes = [
  'Course',
  'Assessment',
  'E-Lab',
  'Discussion Forum',
  'Survey & Polling',
  'Meeting & Collaboration',
  'Calendar Event',
  'Resume Builder',
  'Competency Activity',
  'Project',
  'Mentoring',
  'Independent Activity'
];

// =====================================================
// EXISTING REGULATORY FRAMEWORKS
// =====================================================

add(
  'frameworks',
  'Regulatory profiles',
  f('name','Framework name'),
  f('code','Code'),
  f('authority','Authority','authorities'),
  f('policy','Academic policy','policies'),
  f('reference','Official reference'),
  f('version','Version'),
  f('effective','Effective date',undefined,'date')
);

add(
  'applicability',
  'Framework applicability',
  f('framework','Framework','frameworks'),
  f('unit','Organisation unit','units'),
  f('level','Academic level')
);

add(
  'rules',
  'Compliance rules',
  f('framework','Framework','frameworks'),
  f('name','Rule'),
  f('requirement','Requirement')
);

// =====================================================
// ACADEMIC STRUCTURE
// =====================================================

add(
  'years',
  'Academic years',
  f('name','Academic year'),
  f('start','Start date',undefined,'date'),
  f('end','End date',undefined,'date')
);

add(
  'terms',
  'Semesters & terms',
  f('name','Term name'),
  f('year','Academic year','years'),
  f('start','Start date',undefined,'date'),
  f('end','End date',undefined,'date')
);

add(
  'batches',
  'Batches',
  f('programme','Programme','programmes'),
  f('year','Entry year','years'),
  f('name','Batch name')
);

add(
  'sections',
  'Sections',
  f('batch','Batch','batches'),
  f('name','Section name')
);

// =====================================================
// CREDIT FRAMEWORKS
// =====================================================

add(
  'credits',
  'Credit frameworks',
  f('name','Framework name'),
  f('policy','Academic policy','policies'),
  f('reference','Approved reference'),
  f('hours','Hours per credit',undefined,'number'),
  f('effective','Effective date',undefined,'date')
);

add(
  'creditRules',
  'Credit rules',
  f('credit','Credit framework','credits'),
  f('name','Rule'),
  f('requirement','Requirement')
);

// =====================================================
// PROGRAMME MANAGEMENT
// =====================================================

add(
  'programmes',
  'Programme setup',
  f('name','Programme name'),
  f('code','Programme code'),
  f('department','Department','departments'),
  f('level','Academic level'),
  f('policy','Academic policy','policies'),
  f('credit','Credit framework','credits'),
  f('qualification','Qualification'),
  f('duration','Duration in years',undefined,'number'),
  f('periods','Number of terms',undefined,'number')
);

add(
  'specialisations',
  'Specialisations',
  f('programme','Programme','programmes'),
  f('name','Specialisation')
);

// Programme-wise affiliation.
// Registry-backed university selection will be connected
// through Academic.tsx.

add(
  'programmeAffiliations',
  'Programme affiliations',
  f('programme','Programme','programmes'),
  o('authorityModel','Academic authority model',academicAuthorityModels),
  f('universityInstitutionId','Registered university',undefined,undefined,true),
  f('universityProgrammeId','University programme',undefined,undefined,true),
  f('externalAuthorityId','External university',undefined,undefined,true),
  f('awardingBody','Awarding body','authorities'),
  f('syllabusAuthority','Syllabus authority','authorities'),
  f('regulatoryAuthority','Regulatory authority','authorities',undefined,true),
  f('reference','Official affiliation reference'),
  f('effective','Effective date',undefined,'date'),
  f('until','Valid until',undefined,'date',true),
  f('evidence','Supporting document reference',undefined,undefined,true)
);

// =====================================================
// CURRICULUM MANAGEMENT
// =====================================================

add(
  'curricula',
  'Curriculum & schemes',
  f('name','Scheme name'),
  f('programme','Programme','programmes'),
  f('version','Version'),
  f('year','Effective academic year','years'),
  f('credits','Required credits',undefined,'number'),
  f('categories','Course categories'),
  f('affiliation','Programme affiliation','programmeAffiliations',undefined,true),
  f('awardingBody','Awarding body','authorities',undefined,true),
  f('syllabusAuthority','Syllabus authority','authorities',undefined,true),
  f('reference','Official curriculum reference',undefined,undefined,true),
  f('effective','Effective date',undefined,'date',true),
  f('until','Valid until',undefined,'date',true),
  f('description','Curriculum description',undefined,undefined,true)
);

add(
  'courses',
  'Course references',
  f('name','Course name'),
  f('code','Course code'),
  f('version','Course version'),
  f('credits','Credits',undefined,'number'),
  f('theoryHours','Theory hours',undefined,'number',true),
  f('practicalHours','Practical hours',undefined,'number',true),
  f('tutorialHours','Tutorial hours',undefined,'number',true),
  f('description','Course description',undefined,undefined,true)
);

add(
  'curriculumCourses',
  'Course mapping',
  f('curriculum','Curriculum','curricula'),
  f('course','Course','courses'),
  f('semester','Semester',undefined,'number'),
  f('category','Category'),
  o('requirement','Course requirement',['Mandatory','Optional'],true),
  f('prerequisite','Prerequisite course','courses',undefined,true)
);

// =====================================================
// SYLLABUS MANAGEMENT
// =====================================================

add(
  'syllabi',
  'Syllabus management',
  f('name','Syllabus title'),
  f('code','Syllabus code'),
  f('programme','Programme','programmes'),
  f('curriculum','Curriculum','curricula'),
  f('course','Academic course','courses'),
  f('mapping','Curriculum course mapping','curriculumCourses'),
  f('version','Syllabus version'),
  o('sourceType','Syllabus source',syllabusSourceTypes),
  f('authority','Syllabus authority','authorities'),
  f('awardingBody','Awarding body','authorities'),
  f('reference','Official syllabus reference'),
  f('effective','Effective date',undefined,'date'),
  f('until','Valid until',undefined,'date',true),
  f('theoryHours','Total theory hours',undefined,'number'),
  f('practicalHours','Total practical hours',undefined,'number'),
  f('tutorialHours','Total tutorial hours',undefined,'number',true),
  f('description','Syllabus description',undefined,undefined,true),
  f('documentReference','Official document reference',undefined,undefined,true)
);

add(
  'syllabusUnits',
  'Syllabus units',
  f('syllabus','Syllabus','syllabi'),
  f('number','Unit number',undefined,'number'),
  f('name','Unit title'),
  f('description','Unit description',undefined,undefined,true),
  f('theoryHours','Theory hours',undefined,'number'),
  f('practicalHours','Practical hours',undefined,'number'),
  f('tutorialHours','Tutorial hours',undefined,'number',true)
);

add(
  'syllabusTopics',
  'Syllabus topics',
  f('syllabus','Syllabus','syllabi'),
  f('unit','Syllabus unit','syllabusUnits'),
  f('parentTopic','Parent topic','syllabusTopics',undefined,true),
  f('order','Topic order',undefined,'number'),
  f('name','Topic title'),
  f('description','Topic description',undefined,undefined,true),
  o('deliveryType','Delivery type',['Theory','Practical','Tutorial','Project','Independent learning']),
  f('hours','Planned hours',undefined,'number'),
  o('requirement','Requirement',['Mandatory','Optional'])
);

add(
  'syllabusResources',
  'Syllabus resources',
  f('syllabus','Syllabus','syllabi'),
  f('unit','Related unit','syllabusUnits',undefined,true),
  f('topic','Related topic','syllabusTopics',undefined,true),
  o('category','Resource type',['Textbook','Reference book','Research paper','Website','Digital resource','Laboratory manual','Other']),
  f('name','Resource title'),
  f('author','Author / publisher',undefined,undefined,true),
  f('reference','URL / ISBN / document reference',undefined,undefined,true)
);

add(
  'syllabusAssessments',
  'Syllabus assessment scheme',
  f('syllabus','Syllabus','syllabi'),
  f('name','Assessment component'),
  o('category','Assessment type',['Internal assessment','External examination','Practical examination','Assignment','Project','Viva','Continuous assessment','Other']),
  f('marks','Maximum marks',undefined,'number'),
  f('passingMarks','Passing marks',undefined,'number',true),
  f('weightage','Weightage (%)',undefined,'number'),
  f('reference','Assessment policy reference',undefined,undefined,true)
);

add(
  'syllabusImports',
  'Official syllabus imports',
  f('programme','Programme','programmes'),
  f('curriculum','Curriculum','curricula'),
  f('course','Academic course','courses'),
  f('authority','Issuing authority','authorities'),
  f('name','Document title'),
  f('version','Official version'),
  f('reference','Official reference'),
  f('documentReference','Document URL / storage reference'),
  f('effective','Effective date',undefined,'date'),
  f('remarks','Verification remarks',undefined,undefined,true)
);

// Adoption records are created through store.ts.
// They should not be manually created by the generic form.

// =====================================================
// OUTCOME MANAGEMENT — EXISTING
// =====================================================

for (const [k,t] of [
  ['peos','Programme educational objectives'],
  ['pos','Programme outcomes'],
  ['psos','Programme specific outcomes']
]) {
  add(
    k,
    t,
    f('programme','Programme','programmes'),
    f('code','Outcome code'),
    f('name','Description')
  );
}

add(
  'cos',
  'Course outcomes',
  f('course','Course','courses'),
  f('code','CO code'),
  f('name','Description')
);

add(
  'objectives',
  'Learning objectives',
  f('co','Course outcome','cos'),
  f('name','Learning objective')
);

add(
  'mapping',
  'CO–PO & PSO mapping',
  f('co','Course outcome','cos'),
  f('outcome','Programme outcome','outcomes'),
  o('strength','Mapping strength',['1','2','3'])
);

// =====================================================
// EXISTING ACADEMIC OPERATIONS
// =====================================================

add(
  'offerings',
  'Course offerings',
  f('mapping','Curriculum course','curriculumCourses'),
  f('term','Term','terms'),
  f('section','Section','sections'),
  f('syllabus','Published syllabus','syllabi',undefined,true),
  f('digitalCourseId','Digital course reference',undefined,undefined,true),
  f('digitalCourseVersion','Digital course version',undefined,undefined,true),
  f('start','Offering start date',undefined,'date',true),
  f('end','Offering end date',undefined,'date',true)
);

add(
  'allocations',
  'Faculty allocation & workload',
  f('offering','Offering','offerings'),
  f('faculty','Faculty','faculty'),
  f('hours','Weekly contact hours',undefined,'number')
);

add(
  'registrations',
  'Student allocation',
  f('offering','Offering','offerings'),
  f('student','Student','students')
);

add(
  'sessions',
  'Teaching sessions',
  f('allocation','Faculty allocation','allocations'),
  f('date','Session date',undefined,'date'),
  f('name','Topic'),
  f('hours','Hours',undefined,'number')
);

// =====================================================
// ATTAINMENT & PROGRESSION
// =====================================================

add(
  'grades',
  'Student grades',
  f('registration','Registration','registrations'),
  f('grade','Grade'),
  f('score','Score (%)',undefined,'number'),
  o('result','Result',['Pass','Fail']),
  f('reference','Result evidence reference')
);

add(
  'measurements',
  'CO attainment evidence',
  f('offering','Offering','offerings'),
  f('co','Course outcome','cos'),
  f('score','Attainment (%)',undefined,'number'),
  f('reference','Assessment evidence reference')
);

add(
  'transfers',
  'Credit transfer & lateral entry',
  f('student','Student','students'),
  f('curriculum','Curriculum','curricula'),
  f('credits','Approved equivalent credits',undefined,'number'),
  f('reference','Equivalence reference')
);

// =====================================================
// CORPORATE — WORKFORCE FRAMEWORK
// =====================================================

add(
  'jobFamilies',
  'Job families',
  f('name','Job family'),
  f('code','Job family code'),
  f('unit','Organisation unit','units',undefined,true),
  f('description','Description',undefined,undefined,true)
);

add(
  'jobLevels',
  'Job levels',
  f('name','Level name'),
  f('code','Level code'),
  f('order','Level order',undefined,'number')
);

add(
  'jobRoles',
  'Job roles',
  f('name','Job role'),
  f('code','Role code'),
  f('family','Job family','jobFamilies'),
  f('level','Job level','jobLevels'),
  f('unit','Organisation unit','units'),
  f('description','Role description',undefined,undefined,true)
);

add(
  'designations',
  'Designations',
  f('name','Designation'),
  f('code','Designation code'),
  f('jobRole','Job role','jobRoles')
);

add(
  'competencyFrameworks',
  'Competency frameworks',
  f('name','Framework name'),
  f('code','Framework code'),
  f('version','Version'),
  f('effective','Effective date',undefined,'date'),
  f('description','Description',undefined,undefined,true)
);

add(
  'competencies',
  'Competencies',
  f('framework','Competency framework','competencyFrameworks'),
  f('name','Competency name'),
  f('code','Competency code'),
  o('category','Competency category',['Technical','Functional','Behavioural','Leadership','Compliance','Other']),
  f('description','Description',undefined,undefined,true)
);

add(
  'roleCompetencies',
  'Role competency mapping',
  f('jobRole','Job role','jobRoles'),
  f('competency','Competency','competencies'),
  o('proficiency','Required proficiency',proficiencyLevels),
  o('requirement','Requirement',['Mandatory','Optional'])
);

add(
  'complianceTraining',
  'Compliance training',
  f('name','Training name'),
  f('reference','Compliance reference'),
  f('jobRole','Applicable job role','jobRoles',undefined,true),
  o('frequency','Renewal frequency',['One-time','Monthly','Quarterly','Half-yearly','Annual']),
  f('validity','Validity in days',undefined,'number',true)
);

// =====================================================
// NGO — PROGRAMME AND IMPACT FRAMEWORK
// =====================================================

add(
  'ngoInitiatives',
  'Initiatives',
  f('name','Initiative name'),
  f('code','Initiative code'),
  f('unit','Responsible organisation unit','units'),
  f('description','Initiative objective'),
  f('start','Start date',undefined,'date'),
  f('end','End date',undefined,'date',true)
);

add(
  'ngoProjects',
  'Projects',
  f('initiative','Initiative','ngoInitiatives'),
  f('name','Project name'),
  f('code','Project code'),
  f('owner','Project owner','users',undefined,true),
  f('start','Start date',undefined,'date'),
  f('end','End date',undefined,'date',true)
);

add(
  'beneficiaryGroups',
  'Beneficiary groups',
  f('project','Project','ngoProjects'),
  f('name','Group name'),
  f('code','Group code'),
  f('location','Location'),
  f('description','Target group description',undefined,undefined,true)
);

add(
  'beneficiaryStages',
  'Beneficiary development stages',
  f('group','Beneficiary group','beneficiaryGroups'),
  f('name','Stage name'),
  f('order','Stage order',undefined,'number'),
  f('description','Expected outcome')
);

add(
  'impactIndicators',
  'Impact indicators',
  f('project','Project','ngoProjects'),
  f('name','Indicator name'),
  f('code','Indicator code'),
  f('baseline','Baseline value',undefined,'number'),
  f('target','Target value',undefined,'number'),
  f('measurementUnit','Measurement unit'),
  f('reference','Evidence reference',undefined,undefined,true)
);

// =====================================================
// GOVERNMENT — SERVICE AND CADRE FRAMEWORK
// =====================================================

add(
  'governmentServices',
  'Government services',
  f('name','Service name'),
  f('code','Service code'),
  f('unit','Responsible department','units'),
  f('reference','Official service reference',undefined,undefined,true)
);

add(
  'cadres',
  'Cadres',
  f('service','Service','governmentServices'),
  f('name','Cadre name'),
  f('code','Cadre code')
);

add(
  'serviceGrades',
  'Service grades',
  f('cadre','Cadre','cadres'),
  f('name','Grade name'),
  f('code','Grade code'),
  f('order','Grade order',undefined,'number')
);

add(
  'governmentDesignations',
  'Officer designations',
  f('cadre','Cadre','cadres'),
  f('grade','Service grade','serviceGrades'),
  f('name','Designation'),
  f('code','Designation code')
);

add(
  'capacityProgrammes',
  'Capacity building programmes',
  f('name','Programme name'),
  f('code','Programme code'),
  f('cadre','Applicable cadre','cadres'),
  o('category','Training category',['Induction','Refresher','Mandatory training','Leadership development','Technical training','Other']),
  f('duration','Duration in hours',undefined,'number'),
  f('reference','Training reference',undefined,undefined,true)
);

// =====================================================
// SKILL ACADEMY — SKILL FRAMEWORK
// =====================================================

add(
  'skillSectors',
  'Skill sectors',
  f('name','Sector name'),
  f('code','Sector code'),
  f('reference','Sector reference',undefined,undefined,true)
);

add(
  'skillDomains',
  'Skill domains',
  f('sector','Sector','skillSectors'),
  f('name','Domain name'),
  f('code','Domain code')
);

add(
  'skills',
  'Skills catalogue',
  f('domain','Skill domain','skillDomains',undefined,true),
  f('name','Skill name'),
  f('code','Skill code'),
  f('description','Skill description',undefined,undefined,true)
);

add(
  'skillQualifications',
  'Skill qualifications',
  f('domain','Skill domain','skillDomains'),
  f('name','Qualification name'),
  f('code','Qualification code'),
  f('authority','Certification authority','authorities',undefined,true),
  f('level','Qualification level'),
  f('reference','Qualification reference',undefined,undefined,true)
);

add(
  'qualificationSkills',
  'Qualification skill mapping',
  f('qualification','Qualification','skillQualifications'),
  f('skill','Skill','skills'),
  o('proficiency','Required proficiency',proficiencyLevels),
  o('requirement','Requirement',['Mandatory','Optional'])
);

add(
  'trainingProgrammes',
  'Training programmes',
  f('qualification','Qualification','skillQualifications'),
  f('name','Programme name'),
  f('code','Programme code'),
  f('theoryHours','Theory hours',undefined,'number'),
  f('practicalHours','Practical hours',undefined,'number'),
  f('assessmentHours','Assessment hours',undefined,'number',true),
  f('description','Programme description',undefined,undefined,true)
);

add(
  'trainingBatches',
  'Training batches',
  f('programme','Training programme','trainingProgrammes'),
  f('name','Batch name'),
  f('code','Batch code'),
  f('start','Start date',undefined,'date'),
  f('end','End date',undefined,'date'),
  f('capacity','Maximum learners',undefined,'number',true)
);

// =====================================================
// BOOTCAMP — TRAINING AND COHORT FRAMEWORK
// =====================================================

add(
  'bootcampTracks',
  'Training tracks',
  f('name','Track name'),
  f('code','Track code'),
  f('domain','Technology / skill domain'),
  o('level','Entry proficiency',proficiencyLevels),
  f('duration','Duration in weeks',undefined,'number'),
  f('description','Track description',undefined,undefined,true)
);

add(
  'bootcampCohorts',
  'Cohorts',
  f('track','Training track','bootcampTracks'),
  f('name','Cohort name'),
  f('code','Cohort code'),
  f('start','Start date',undefined,'date'),
  f('end','End date',undefined,'date'),
  f('capacity','Maximum learners',undefined,'number',true)
);

add(
  'bootcampMilestones',
  'Weekly milestones',
  f('track','Training track','bootcampTracks'),
  f('week','Week number',undefined,'number'),
  f('name','Milestone name'),
  f('description','Expected learning outcome'),
  f('hours','Planned learning hours',undefined,'number',true)
);

add(
  'bootcampProjects',
  'Practice & capstone projects',
  f('track','Training track','bootcampTracks'),
  f('milestone','Milestone','bootcampMilestones',undefined,true),
  f('name','Project name'),
  o('category','Project type',['Practice','Individual','Group','Capstone']),
  f('description','Project requirement')
);

add(
  'mentoringPlans',
  'Mentoring plans',
  f('cohort','Cohort','bootcampCohorts'),
  f('mentor','Mentor','faculty'),
  f('name','Mentoring plan'),
  o('frequency','Frequency',['Weekly','Fortnightly','Monthly','On demand']),
  f('description','Mentoring objective',undefined,undefined,true)
);

add(
  'careerMilestones',
  'Career readiness milestones',
  f('track','Training track','bootcampTracks'),
  f('name','Milestone name'),
  o('category','Category',['Resume preparation','Portfolio','Mock interview','Technical interview','Career guidance','Placement readiness']),
  f('order','Milestone order',undefined,'number')
);

// =====================================================
// COMMON LEARNING PATH MANAGEMENT
// =====================================================

add(
  'learningPaths',
  'Learning paths',
  f('name','Learning path name'),
  f('code','Learning path code'),
  f('version','Version'),
  o('sourceType','Learning path source',learningPathSources),
  f('programmeId','Academic programme','programmes',undefined,true),
  f('curriculum','Academic curriculum','curricula',undefined,true),
  f('sourceId','Source framework reference',undefined,undefined,true),
  o('navigation','Learning sequence',['Sequential','Stage-based','Flexible']),
  f('duration','Estimated duration in hours',undefined,'number',true),
  f('description','Learning path description'),
  f('effective','Effective date',undefined,'date',true)
);

add(
  'learningPathItems',
  'Learning path activities',
  f('learningPathId','Learning path','learningPaths'),
  f('name','Activity name'),
  o('type','Activity type',learningItemTypes),
  f('referenceId','Activity reference'),
  f('order','Sequence order',undefined,'number'),
  o('requirement','Requirement',['Mandatory','Optional']),
  f('prerequisite','Prerequisite activity','learningPathItems',undefined,true),
  o('completionRule','Completion rule',['Content completion','Assessment passed','Manual approval','Attendance','Activity completion']),
  f('passingScore','Minimum score (%)',undefined,'number',true),
  f('duration','Estimated duration in hours',undefined,'number',true)
);

add(
  'learningPathAssignments',
  'Learning path assignments',
  f('learningPathId','Learning path','learningPaths'),
  f('learnerId','Learner','students'),
  f('start','Start date',undefined,'date'),
  f('end','Completion deadline',undefined,'date',true)
);

// =====================================================
// SHARED LEARNING PATH RECORD CONTRACT
// =====================================================
// Course Management already writes to these three institution-scoped
// collections. Academic Management must reuse these records, not create a
// second storage collection. Keep the original academic field definitions
// for legacy records and non-course activities until they are reconciled.

export const learningPathWorkspace = {
  route: '/course-management/learning-paths',
  collections: [
    'learningPaths',
    'learningPathItems',
    'learningPathAssignments'
  ] as const
};

export type LearningPathCollection =
  typeof learningPathWorkspace.collections[number];
export type LearningPathSchemaRow = Record<string,string>;
export type LearningPathRecordKind =
  'academic' | 'delivery' | 'conflict';

const pathModes = [
  'academic','corporate','government','ngo','academy','bootcamp','general'
];

export function isLearningPathCollection(
  collection: string
): collection is LearningPathCollection {
  return (learningPathWorkspace.collections as readonly string[])
    .includes(collection);
}

function pathValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

// A legacy alias may fill an absent field; conflicting IDs must never be
// silently overwritten or merged.
function pathAlias(
  record: LearningPathSchemaRow,
  canonical: string,
  legacy: string
): {value:string; conflict:boolean} {
  const a = pathValue(record[canonical]);
  const b = pathValue(record[legacy]);
  return {
    value: a && b && a !== b ? '' : a || b,
    conflict: !!a && !!b && a !== b
  };
}

export function getLearningPathReference(
  record: LearningPathSchemaRow
): string {
  return pathAlias(record,'path','learningPathId').value;
}

export function getLearningPathLearnerReference(
  record: LearningPathSchemaRow
): string {
  return pathAlias(record,'learner','learnerId').value;
}

export function getLearningPathProgrammeReference(
  record: LearningPathSchemaRow
): string {
  return pathAlias(record,'programme','programmeId').value;
}

export function getLearningPathRecordKind(
  collection: LearningPathCollection,
  record: LearningPathSchemaRow
): LearningPathRecordKind {
  if (collection === 'learningPaths') {
    if (pathAlias(record,'programme','programmeId').conflict)
      return 'conflict';
    if (record.mode)
      return pathModes.includes(record.mode) ? 'delivery' : 'conflict';
    if (record.family || record.sequence || record.curriculumVersion)
      return 'conflict'; // partially converted: explicit reconciliation needed
    return 'academic';
  }

  if (pathAlias(record,'path','learningPathId').conflict)
    return 'conflict';

  if (collection === 'learningPathAssignments') {
    if (pathAlias(record,'learner','learnerId').conflict)
      return 'conflict';
    if (record.path || record.learner || record.pathVersion)
      return record.path && record.learner && record.pathVersion
        ? 'delivery' : 'conflict';
    return 'academic';
  }

  if (record.path || record.courseVersion) {
    if (!record.path) return 'conflict';
    if (record.course && record.referenceId &&
        record.course !== record.referenceId) return 'conflict';
    if (record.required && record.requirement &&
        (record.required === 'Yes' ? 'Mandatory' : 'Optional') !==
          record.requirement) return 'conflict';
    return 'delivery';
  }

  return 'academic';
}

/**
 * Read-only display adapter for the Academic Management table.
 * It does not create, migrate, approve, publish or assign anything.
 * In particular, legacy free-text activity references are never assumed
 * to be digital course IDs or to identify a specific course version.
 */
export function getLearningPathRecordView(
  collection: LearningPathCollection,
  record: LearningPathSchemaRow
): LearningPathSchemaRow {
  const kind = getLearningPathRecordKind(collection,record);
  const view: LearningPathSchemaRow = {...record,recordKind:kind};
  if (kind === 'conflict') return view;

  if (collection === 'learningPaths') {
    const programme = getLearningPathProgrammeReference(record);
    if (programme) {
      view.programme = programme;
      view.programmeId = programme;
    }
    if (kind === 'delivery') {
      // Use the actual recorded source label. Do not guess a job-role,
      // competency, qualification or other framework ID.
      if (!view.sourceType) view.sourceType = record.source || '';
      if (!view.navigation) view.navigation =
        ({sequential:'Sequential',stage:'Stage-based',flexible:'Flexible'} as Record<string,string>)[record.sequence] || '';
    }
    return view;
  }

  const path = getLearningPathReference(record);
  if (path) {
    view.path = path;
    view.learningPathId = path;
  }
  if (collection === 'learningPathAssignments') {
    const learner = getLearningPathLearnerReference(record);
    if (learner) {
      view.learner = learner;
      view.learnerId = learner;
    }
    // assignedAt is an audit timestamp, not an invented start/deadline.
    return view;
  }

  if (kind === 'delivery') {
    if (!view.name) view.name =
      record.courseName || record.subjectName || '';
    if (!view.type) view.type = 'Course';
    if (!view.referenceId) view.referenceId = record.course || '';
    if (!view.requirement) view.requirement =
      record.required === 'Yes' ? 'Mandatory' :
      record.required === 'No' ? 'Optional' : '';
    if (!view.completionRule) view.completionRule = 'Content completion';
  }
  return view;
}

// The read view includes the separately pinned versions, without adding
// editable controls to the legacy academic forms.
export function getLearningPathDisplayFields(
  collection: LearningPathCollection
): Field[] {
  const additional: Record<LearningPathCollection,Field[]> = {
    learningPaths: [
      f('curriculumVersion','Curriculum version',undefined,undefined,true),
      f('authority','Path managing authority',undefined,undefined,true)
    ],
    learningPathItems: [
      f('stage','Semester / stage',undefined,undefined,true),
      f('courseVersion','Digital course version',undefined,undefined,true),
      f('syllabusVersion','Official syllabus version',undefined,undefined,true)
    ],
    learningPathAssignments: [
      f('pathVersion','Assigned path version',undefined,undefined,true),
      f('assignedAt','Assignment recorded at',undefined,undefined,true)
    ]
  };
  return [...schema[collection].fields,...additional[collection]];
}

// Alias-aware duplicate keys for Academic Management's next integration.
// Never use a path name, learner name or course title as an identity.
export function getLearningPathUniqueKey(
  collection: LearningPathCollection,
  record: LearningPathSchemaRow
): string[] | null {
  const kind = getLearningPathRecordKind(collection,record);
  if (kind === 'conflict') return null;
  if (collection === 'learningPaths') {
    if (!record.version) return null;
    if (kind === 'delivery' && record.family)
      return ['family',record.family,record.version];
    return record.code
      ? ['code',record.code.trim().toLowerCase(),record.version]
      : null;
  }

  const path = getLearningPathReference(record);
  if (!path) return null;
  if (collection === 'learningPathItems') {
    const order = Number(record.order);
    return Number.isInteger(order) && order > 0
      ? [path,String(order)] : null;
  }
  const learner = getLearningPathLearnerReference(record);
  return learner ? [path,learner] : null;
}

// Children may use either link field. A path revision copies only activities;
// learner assignments remain pinned to their original path version.
export function getLearningPathVersionChildren(
  pathId: string,
  items: readonly LearningPathSchemaRow[]
): LearningPathSchemaRow[] {
  if (!pathId) return [];
  return items.filter(record =>
    getLearningPathRecordKind('learningPathItems',record) !== 'conflict' &&
    getLearningPathReference(record) === pathId
  );
}

// Generic academic forms must not edit the published or draft records
// managed by the dedicated delivery workspace. The Academic component will
// use this flag to hide generic actions and navigate to that workspace.
export function canEditAcademicLearningPathRecord(
  collection: LearningPathCollection,
  record: LearningPathSchemaRow
): boolean {
  return getLearningPathRecordKind(collection,record) === 'academic';
}

// =====================================================
// EXISTING EVIDENCE AND ACCREDITATION
// =====================================================

add(
  'evidence',
  'Evidence repository',
  f('offering','Offering','offerings'),
  o('category','Evidence type',['Course file','Delivery evidence','Assessment record','Attendance','Feedback','Faculty record']),
  f('name','Evidence title'),
  f('reference','Source record / document reference')
);

add(
  'criteria',
  'NAAC / NBA criteria',
  o('framework','Framework',['NAAC','NBA']),
  f('version','Assessment cycle / version'),
  f('code','Indicator code'),
  f('name','Indicator description')
);

add(
  'evidenceMapping',
  'Evidence mapping',
  f('evidence','Evidence','evidence'),
  f('criterion','Criterion','criteria')
);

add(
  'improvements',
  'Continuous improvement',
  f('criterion','Criterion','criteria'),
  f('name','Gap / improvement action'),
  f('owner','Responsible user','users'),
  f('date','Due date',undefined,'date')
);

add(
  'cycles',
  'Accreditation cycles',
  f('name','Cycle name'),
  f('framework','Framework'),
  f('version','Manual version'),
  f('start','Start date',undefined,'date'),
  f('end','End date',undefined,'date')
);

add(
  'metrics',
  'Accreditation metrics',
  f('cycle','Cycle','cycles'),
  f('criterion','Criterion','criteria'),
  f('code','Metric code'),
  f('name','Metric description'),
  o('method','Calculation',['Evidence count','Verified percentage','Qualitative review']),
  f('required','Required verified evidence count',undefined,'number'),
  f('owner','Responsible user','users')
);

add(
  'indicators',
  'Key indicators',
  f('criterion','Criterion','criteria'),
  f('code','Indicator code'),
  f('name','Indicator description')
);

// =====================================================
// TENANT-SPECIFIC NAVIGATION GROUPS
// =====================================================

const institutionGroup = [
  'Institution Foundation',
  'building',
  '#2D4CC8',
  'institution'
];

const learningPathGroup = [
  'Learning Path Management',
  'book',
  '#2D4CC8',
  'learningPaths',
  'learningPathItems',
  'learningPathAssignments'
];

const reportsGroup = [
  'Reports & Analytics',
  'dashboardsquare',
  '#2D4CC8',
  'reports'
];

export const tenantGroups: Record<string,string[][]> = {
  University: groups,

  College: groups,

  Institution: groups,

  Corporate: [
    institutionGroup,
    ['Workforce Framework','user-multiple','#087D85','jobFamilies','jobLevels','jobRoles','designations'],
    ['Competency Management','award','#67096E','competencyFrameworks','competencies','roleCompetencies'],
    ['Learning & Development','book','#2D4CC8','complianceTraining'],
    learningPathGroup,
    reportsGroup
  ],

  NGO: [
    institutionGroup,
    ['Programme Management','book','#2D4CC8','ngoInitiatives','ngoProjects'],
    ['Beneficiary Management','user-multiple','#087D85','beneficiaryGroups','beneficiaryStages'],
    ['Learning & Impact','award','#218252','impactIndicators'],
    learningPathGroup,
    reportsGroup
  ],

  Government: [
    institutionGroup,
    ['Service & Cadre Framework','building','#2D4CC8','governmentServices','cadres','serviceGrades','governmentDesignations'],
    ['Capacity Building','book','#087D85','capacityProgrammes'],
    ['Competency Management','award','#67096E','competencyFrameworks','competencies'],
    learningPathGroup,
    reportsGroup
  ],

  'Skill Academy': [
    institutionGroup,
    ['Skill Framework','award','#67096E','skillSectors','skillDomains','skills','skillQualifications','qualificationSkills'],
    ['Training Management','book','#2D4CC8','trainingProgrammes','trainingBatches'],
    learningPathGroup,
    reportsGroup
  ],

  Bootcamp: [
    institutionGroup,
    ['Training Framework','book','#2D4CC8','bootcampTracks'],
    ['Cohort Management','user-multiple','#087D85','bootcampCohorts','bootcampMilestones'],
    ['Projects & Mentoring','clipboard-check','#C05512','bootcampProjects','mentoringPlans'],
    ['Career Readiness','award','#218252','careerMilestones'],
    learningPathGroup,
    reportsGroup
  ]
};

export function normalizeTenantType(
  tenantType: string
): string {
  const value = (tenantType || '').trim().toLowerCase();

  const aliases: Record<string,string> = {
    university: 'University',
    college: 'College',
    institution: 'Institution',
    corporate: 'Corporate',
    ngo: 'NGO',
    government: 'Government',
    govt: 'Government',
    'skill academy': 'Skill Academy',
    'skill academies': 'Skill Academy',
    'training center': 'Skill Academy',
    'training centre': 'Skill Academy',
    bootcamp: 'Bootcamp',
    'boot camp': 'Bootcamp'
  };

  return aliases[value] || tenantType;
}

export function getTenantGroups(
  tenantType: string
): string[][] {
  return tenantGroups[
    normalizeTenantType(tenantType)
  ] || [];
}

export function isAcademicTenant(
  tenantType: string
): boolean {
  return academicTenantTypes.includes(
    normalizeTenantType(tenantType)
  );
}

export function getTenantCollections(
  tenantType: string
): string[] {
  return Array.from(
    new Set(
      getTenantGroups(tenantType)
        .flatMap(group => group.slice(3))
    )
  );
}

export function getTenantLearningSources(
  tenantType: string
): string[] {
  switch (normalizeTenantType(tenantType)) {
    case 'University':
    case 'College':
    case 'Institution':
      return ['Independent','Academic curriculum'];

    case 'Corporate':
      return ['Independent','Job role','Competency framework'];

    case 'NGO':
      return ['Independent','NGO programme'];

    case 'Government':
      return ['Independent','Government cadre','Competency framework'];

    case 'Skill Academy':
      return ['Independent','Skill qualification','Competency framework'];

    case 'Bootcamp':
      return ['Independent','Bootcamp track'];

    default:
      return ['Independent'];
  }
}

// =====================================================
// DYNAMIC LEARNING PATH SOURCE REFERENCES
// =====================================================

export const learningPathSourceCollections:
  Record<string,string> = {
    'Academic curriculum': 'curricula',
    'Job role': 'jobRoles',
    'Competency framework': 'competencyFrameworks',
    'NGO programme': 'ngoProjects',
    'Government cadre': 'cadres',
    'Skill qualification': 'skillQualifications',
    'Bootcamp track': 'bootcampTracks'
  };

// =====================================================
// VERSIONED COLLECTION CONFIGURATION
// =====================================================

export const versionedCollections = [
  'curricula',
  'syllabi',
  'learningPaths',
  'digitalCourses'
];

export const versionChildCollections:
  Record<string,{collection:string;field:string}[]> = {
    curricula: [
      {
        collection:'curriculumCourses',
        field:'curriculum'
      }
    ],

    syllabi: [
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

    learningPaths: [
      {
        collection:'learningPathItems',
        field:'learningPathId'
      }
    ]
  };

// =====================================================
// DUPLICATE VALIDATION CONFIGURATION
// =====================================================

export const uniqueFields: Record<string,string[]> = {
  frameworks:['code','version'],
  programmes:['code'],
  specialisations:['programme','name'],
  programmeAffiliations:['programme','authorityModel','effective'],
  curricula:['programme','version','name'],
  courses:['code','version'],
  curriculumCourses:['curriculum','course','semester'],
  syllabi:['curriculum','course','version'],
  syllabusUnits:['syllabus','number'],
  syllabusTopics:['syllabus','unit','parentTopic','order'],
  syllabusAssessments:['syllabus','name'],
  syllabusImports:['programme','curriculum','course','reference','version'],
  peos:['programme','code'],
  pos:['programme','code'],
  psos:['programme','code'],
  cos:['course','code'],
  batches:['programme','year','name'],
  sections:['batch','name'],
  offerings:['mapping','term','section'],
  allocations:['offering','faculty'],
  registrations:['offering','student'],
  jobFamilies:['code'],
  jobLevels:['code'],
  jobRoles:['code'],
  designations:['code'],
  competencyFrameworks:['code','version'],
  competencies:['framework','code'],
  roleCompetencies:['jobRole','competency'],
  ngoInitiatives:['code'],
  ngoProjects:['code'],
  beneficiaryGroups:['code'],
  beneficiaryStages:['group','order'],
  impactIndicators:['project','code'],
  governmentServices:['code'],
  cadres:['service','code'],
  serviceGrades:['cadre','code'],
  governmentDesignations:['cadre','code'],
  capacityProgrammes:['code'],
  skillSectors:['code'],
  skillDomains:['sector','code'],
  skills:['code'],
  skillQualifications:['code'],
  qualificationSkills:['qualification','skill'],
  trainingProgrammes:['code'],
  trainingBatches:['code'],
  bootcampTracks:['code'],
  bootcampCohorts:['code'],
  bootcampMilestones:['track','week','name'],
  careerMilestones:['track','order'],
  learningPaths:['code','version'],
  learningPathItems:['learningPathId','order'],
  learningPathAssignments:['learningPathId','learnerId']
};

// =====================================================
// FIELD VALIDATION CONFIGURATION
// =====================================================

export const percentageFields = [
  'score',
  'weightage',
  'passingScore'
];

export const positiveIntegerFields = [
  'number',
  'order',
  'semester',
  'periods',
  'week',
  'capacity'
];

export const dateRangeFields: [string,string][] = [
  ['start','end'],
  ['effective','until']
];

export function validateSchemaFields(
  collection: string,
  values: Record<string,string>
): string[] {
  const errors: string[] = [];

  if (isLearningPathCollection(collection)) {
    const kind = getLearningPathRecordKind(collection,values);
    if (kind === 'conflict') {
      return ['This learning path record has conflicting or incomplete shared references. Reconcile it before editing.'];
    }
    if (kind === 'delivery') {
      return ['This record is managed in Courses → Learning Paths. Use that workspace to edit, revise or assign it.'];
    }
  }

  const config = schema[collection];

  if (!config) return errors;

  for (const field of config.fields) {
    const value = (values[field.key] || '').trim();

    if (!field.optional && !value) {
      errors.push(`${field.label} is required.`);
      continue;
    }

    if (!value) continue;

    if (
      field.options &&
      !field.options.includes(value)
    ) {
      errors.push(`Select a valid ${field.label.toLowerCase()}.`);
    }

    if (field.type === 'number') {
      const number = Number(value);

      if (!Number.isFinite(number) || number < 0) {
        errors.push(`${field.label} must be a valid non-negative number.`);
        continue;
      }

      if (
        percentageFields.includes(field.key) &&
        number > 100
      ) {
        errors.push(`${field.label} must be between 0 and 100.`);
      }

      if (
        positiveIntegerFields.includes(field.key) &&
        (!Number.isInteger(number) || number < 1)
      ) {
        errors.push(`${field.label} must be a positive whole number.`);
      }
    }

    if (
      field.type === 'date' &&
      (
        !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        Number.isNaN(Date.parse(value)) ||
        new Date(value).toISOString().slice(0,10) !== value
      )
    ) {
      errors.push(`${field.label} must be a valid date.`);
    }
  }

  for (const [start,end] of dateRangeFields) {
    if (
      values[start] &&
      values[end] &&
      values[end] < values[start]
    ) {
      errors.push('End date must not precede the start date.');
    }
  }

  if (
    collection === 'syllabusAssessments' &&
    values.passingMarks &&
    Number(values.passingMarks) > Number(values.marks)
  ) {
    errors.push('Passing marks cannot exceed maximum marks.');
  }

  if (collection === 'programmeAffiliations') {
    const model = values.authorityModel;

    if (
      model === 'Registered university affiliation' &&
      (!values.universityInstitutionId || !values.universityProgrammeId)
    ) {
      errors.push('Select the registered university and its programme.');
    }

    if (
      model === 'External university affiliation' &&
      !values.externalAuthorityId
    ) {
      errors.push('Select the external university authority.');
    }
  }

  if (collection === 'learningPaths') {
    if (
      values.sourceType === 'Academic curriculum' &&
      (!values.programmeId || !values.curriculum)
    ) {
      errors.push('Select the academic programme and curriculum.');
    }

    if (
      values.sourceType &&
      !['Independent','Academic curriculum'].includes(values.sourceType) &&
      !values.sourceId
    ) {
      errors.push('Select the source learning framework.');
    }
  }

  return errors;
}

// =====================================================
// EXISTING AND EXTENDED TITLES
// =====================================================

export const titles: Record<string,string> = {
  institution:'Institution setup',
  authorities:'Authority registry',
  policies:'Academic policies',
  review:'Review & approval',
  history:'Version history',
  ledger:'Credit ledger',
  eligibility:'Eligibility & progression',
  attainment:'CO–PO attainment',
  courseFiles:'Digital course files',
  reports:'Reports & analytics'
};

Object.assign(titles,{
  versions:'Configuration snapshots',
  creditAudit:'Semester credit plan',
  repository:'Document repository',
  metricEngine:'Metric calculations',
  directIndirect:'Direct & indirect attainment',
  actions:'Corrective actions',
  reportBuilder:'Custom reports',
  dataHub:'Data hub'
});

Object.assign(titles,{
  awardAudit:'Graduation credit audit',
  programmeAttainment:'Programme attainment',
  metricConsolidation:'Metric consolidation',
  batchVersions:'Batch configuration versions',
  academicLifecycle:'Academic lifecycle'
});

Object.assign(titles,{
  programmeAffiliations:'Programme affiliations',
  syllabi:'Syllabus management',
  syllabusUnits:'Syllabus units',
  syllabusTopics:'Syllabus topics',
  syllabusResources:'Learning resources',
  syllabusAssessments:'Assessment scheme',
  syllabusImports:'Import official syllabus',
  academicAdoptions:'Curriculum & syllabus adoption',
  sharedCurricula:'Shared curricula',
  sharedSyllabi:'Shared syllabi',
  syllabusHistory:'Syllabus version history',
  syllabusCoverage:'Syllabus coverage',
  learningPaths:'Learning paths',
  learningPathItems:'Learning path activities',
  learningPathAssignments:'Learning path assignments',
  learningPathProgress:'Learning path progress',
  learningReadiness:'Learning readiness',
  academicReadiness:'Academic readiness'
});
