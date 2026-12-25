import type {Data,RecordRow} from '../../foundation/store';
import {
 getLearningPathReference,
 getLearningPathLearnerReference,
 getLearningPathRecordKind,
 getTenantLearningSources
} from '../../academic-management/schema';

// All records are stored in the existing institution-scoped foundation store.
// A published path ID identifies one immutable version, not a mutable family.
export type PathMode='academic'|'corporate'|'government'|'ngo'|'academy'|'bootcamp'|'general';
export type PathConfig={mode:PathMode;source:string;target:string;stage:string;authority:string;audienceFields:readonly string[]};
const configs:Record<PathMode,PathConfig>={
 academic:{mode:'academic',source:'Academic curriculum',target:'Programme',stage:'Semester',authority:'Academic authority',audienceFields:[]},
 corporate:{mode:'corporate',source:'Job-role and competency framework',target:'Job role',stage:'Competency',authority:'Learning & development authority',audienceFields:['jobRole','designation','department','unit','unitId']},
 government:{mode:'government',source:'Role-based training framework',target:'Department',stage:'Cadre / training stage',authority:'Government training authority',audienceFields:['department','unit','unitId','cadre','designation']},
 ngo:{mode:'ngo',source:'Development programme',target:'Initiative',stage:'Stage',authority:'Programme authority',audienceFields:['initiative','programme','department','unit','unitId','cohort']},
 academy:{mode:'academy',source:'Skill qualification framework',target:'Skill programme',stage:'Skill level',authority:'Academy / qualification authority',audienceFields:['programme','skillLevel','level','batch','cohort']},
 bootcamp:{mode:'bootcamp',source:'Training roadmap',target:'Cohort',stage:'Week / sprint',authority:'Training lead',audienceFields:['cohort','batch','programme']},
 general:{mode:'general',source:'Training framework',target:'Training programme',stage:'Stage',authority:'Training authority',audienceFields:['programme','department','unit','unitId','batch','cohort']}
};
const norm=(v?:string)=>String(v||'').trim().toLowerCase().replace(/[\s_-]+/g,' ');
export function pathConfig(type:string):PathConfig {
 const k=norm(type);
 if(['university','college','institution','school','academic institution','technical institution'].includes(k))return configs.academic;
 if(['corporate','corporation','corporate organization','corporate organisation','corporate training','organization','organisation'].includes(k))return configs.corporate;
 if(['government','government agency','government organization','government organisation','govt'].includes(k))return configs.government;
 if(['ngo','non governmental organization','non governmental organisation'].includes(k))return configs.ngo;
 if(['skill academy','skills academy','academy','skill development academy','training academy'].includes(k))return configs.academy;
 if(['bootcamp','training bootcamp'].includes(k))return configs.bootcamp;
 return configs.general;
}
export const learnerRole=(role:string)=>/^(learner|student|participant|trainee|employee|officer|beneficiary|apprentice|cadet)$/i.test(role.trim());
export const activeLearner=(u:RecordRow)=>learnerRole(u.role||'')&&norm(u.status)==='active';
export const rows=(d:Data,k:string)=>d[k]||[];
export const row=(d:Data,k:string,id?:string)=>id?rows(d,k).find(r=>r.id===id):undefined;
export const label=(r?:RecordRow)=>r?.name||r?.code||r?.email||r?.id||'';
export const academicReady=(r:RecordRow)=>['Approved','Published','Adopted','Active','Retained','Superseded','Archived'].includes(r.status);
const active=(r:RecordRow)=>!['deleted','withdrawn','revoked','inactive','rejected','disabled'].includes(norm(r.status));
export const digitalCourse=(c:RecordRow)=>!!(c.draftPayload||c.structure||c.courseFamily||c.template||c.format||c.draftStep);
const currentPublished=(c:RecordRow)=>digitalCourse(c)&&['Visible','Published'].includes(c.status)&&c.visibility!=='Hidden'&&!c.supersededBy&&!!c.version;
const existingPublished=(c:RecordRow)=>digitalCourse(c)&&['Visible','Published','Retained','Superseded','Archived','Hidden'].includes(c.status)&&!!c.version;
const academicTemplate=(c:RecordRow)=>['Academic & Curriculum','Academic Course'].includes(c.template||c.format)||!!c.syllabusId||((!c.template||['Blank Course','Blank Template','Custom Template'].includes(c.template))&&c.nature==='Credit Bearing');
const parse=<T>(s:string|undefined,otherwise:T):T=>{try{return JSON.parse(s||'') as T}catch{return otherwise}};
export const stringIds=(s?:string):string[]=>{const x=parse<unknown>(s,[]);return Array.isArray(x)?x.filter((v):v is string=>typeof v==='string'):[]};
const deliveryPath=(p:RecordRow)=>getLearningPathRecordKind('learningPaths',p)==='delivery';
const issuedPath=(p:RecordRow)=>deliveryPath(p)&&['Published','Retained','Archived'].includes(p.status);
export const pathsFor=(d:Data,mode:PathMode)=>rows(d,'learningPaths').filter(p=>p.mode===mode&&active(p)&&deliveryPath(p));

// Academic-only activities are retained for review. Without an explicit
// delivery course/version they must not become learner course activities.
const linkedPathItems=(d:Data,path:string)=>rows(d,'learningPathItems').filter(i=>i.path===path||i.learningPathId===path);
const deliveryItemFor=(i:RecordRow,path:string)=>getLearningPathRecordKind('learningPathItems',i)==='delivery'&&getLearningPathReference(i)===path&&i.path===path;
export const pathItems=(d:Data,path:string)=>linkedPathItems(d,path).filter(i=>deliveryItemFor(i,path)).sort((a,b)=>Number(a.order)-Number(b.order));
export const hasUnresolvedPathItems=(d:Data,path:string)=>linkedPathItems(d,path).some(i=>!deliveryItemFor(i,path));
export const pathNeedsDeliveryRecovery=(d:Data,p:RecordRow)=>issuedPath(p)&&(hasUnresolvedPathItems(d,p.id)||!pathItems(d,p.id).some(i=>i.required==='Yes'&&i.course&&i.courseVersion)||pathItems(d,p.id).some(i=>!i.course||!i.courseVersion));


export const livePathAssignment=(a:RecordRow)=>!['cancelled','canceled','withdrawn','revoked','deleted','inactive','rejected','archived','disabled','suspended','expired','reconciled','superseded'].includes(norm(a.status));
function validAssignedPath(d:Data,a:RecordRow){
 if(a.status!=='Assigned'||getLearningPathRecordKind('learningPathAssignments',a)!=='delivery')return;
 const p=row(d,'learningPaths',getLearningPathReference(a));
 if(!p||!issuedPath(p)||a.pathVersion!==p.version||!getLearningPathLearnerReference(a)||!pathItems(d,p.id).some(i=>i.required==='Yes'&&i.course&&i.courseVersion))return;
 if(a.family&&a.family!==(p.family||p.id))return;
 return p;
}
export function pathAssignments(d:Data,path:string){
 const seen=new Set<string>();
 return rows(d,'learningPathAssignments').filter(a=>{
  if(validAssignedPath(d,a)?.id!==path||seen.has(a.learner))return false;
  seen.add(a.learner);return true;
 });
}

// Check both historical reference fields and delivery fields against exact
// identities. Family matching is explicit; names, emails and curriculum titles
// are not identities. A legacy assignment with no pinned version remains a
// review record, but a second assignment must not silently replace it.
export type PathAssignmentState='none'|'assigned'|'needs-reconciliation';
export function pathAssignmentState(d:Data,p:RecordRow,learner:string):PathAssignmentState{
 if(!p.id||!learner)return 'none';
 const family=p.family||p.id;
 const matchingPath=(id:string)=>{
  if(!id)return false;
  if(id===p.id||id===family)return true;
  const parent=row(d,'learningPaths',id);
  return !!parent&&parent.mode===p.mode&&(parent.family||parent.id)===family;
 };
 let unresolved=false;
 for(const a of rows(d,'learningPathAssignments')){
  // Cancelled or withdrawn records remain history and do not reserve a place.
  if(!livePathAssignment(a))continue;
  if(a.learner!==learner&&a.learnerId!==learner)continue;
  if(!matchingPath(a.path)&&!matchingPath(a.learningPathId)&&a.family!==family)continue;
  const parent=validAssignedPath(d,a);
  if(parent&&parent.mode===p.mode&&(parent.family||parent.id)===family&&getLearningPathLearnerReference(a)===learner)return 'assigned';
  // Missing versions or conflicting aliases must be checked explicitly,
  // never converted into an active assignment or discarded.
  unresolved=true;
 }
 return unresolved?'needs-reconciliation':'none';
}
export const newPath=(config:PathConfig):RecordRow=>({id:crypto.randomUUID(),family:'',name:'',mode:config.mode,source:config.source,target:'',programme:'',curriculum:'',curriculumVersion:'',authority:'',description:'',version:'1.0',sequence:config.mode==='academic'?'stage':'sequential',status:'Draft',audienceField:'',audienceValue:''});
export const academicSchemes=(d:Data,programme:string)=>rows(d,'curricula').filter(c=>c.programme===programme&&academicReady(c)&&!!c.version);
export function curriculumMappings(d:Data,curriculum:string){
 return rows(d,'curriculumCourses').filter(m=>m.curriculum===curriculum&&active(m)).sort((a,b)=>(Number(a.semester)||0)-(Number(b.semester)||0)||label(row(d,'courses',a.course)).localeCompare(label(row(d,'courses',b.course))));
}
const optionalCategory=(m:RecordRow)=>/elective|audit|optional/i.test(m.category||'');
type Pin={syllabus:RecordRow;mapping:RecordRow;programme:RecordRow;curriculum:RecordRow;course:RecordRow;units?:unknown[]};
function pinned(c:RecordRow):Pin|undefined{
 const p=parse<Pin|null>(c.syllabusSnapshot,null);
 if(!p?.syllabus||!p.mapping||!p.programme||!p.curriculum||!p.course||!Array.isArray(p.units)||!p.units.length)return;
 if(!c.syllabusId||!c.syllabusVersion||p.syllabus.id!==c.syllabusId||p.syllabus.version!==c.syllabusVersion||
 p.mapping.id!==c.syllabusMappingId||p.curriculum.id!==c.syllabusCurriculumId||p.programme.id!==c.syllabusProgrammeId||p.course.id!==c.syllabusCourseId||
 p.mapping.course!==p.course.id||p.mapping.curriculum!==p.curriculum.id||p.curriculum.programme!==p.programme.id||
 (c.syllabusCurriculumVersion&&c.syllabusCurriculumVersion!==p.curriculum.version))return;
 return p;
}
function matchesMapping(d:Data,c:RecordRow,m:RecordRow,scheme:RecordRow){
 if(c.syllabusId||c.syllabusSnapshot||c.syllabusVersion){
  const p=pinned(c);if(!p||p.mapping.id!==m.id||p.course.id!==m.course||p.curriculum.id!==scheme.id||p.curriculum.version!==scheme.version||p.programme.id!==scheme.programme)return false;
  const issued=[...rows(d,'syllabi'),...rows(d,'syllabusVersions')].find(s=>s.id===p.syllabus.id&&s.version===p.syllabus.version&&['Published','Adopted','Retained','Superseded','Archived'].includes(s.status));
  return !!issued&&(issued.mapping||issued.curriculumCourse||issued.mappingId)===m.id;
 }
 // Legacy academic mapping can point directly to an already-authored course.
 // Never match by subject name/code, which could pair unrelated versions.
 return m.course===c.id&&digitalCourse(c)&&(!c.assessmentCurriculum||c.assessmentCurriculum===scheme.id)&&(!c.assessmentProgramme||c.assessmentProgramme===scheme.programme);
}
export function courseChoices(d:Data,p:RecordRow,item?:RecordRow,includeExisting=false){
 const list=rows(d,'courses').filter(c=>currentPublished(c)||(includeExisting&&!!item&&c.id===item.course&&c.version===item.courseVersion&&existingPublished(c)));
 if(p.mode!=='academic')return list.filter(c=>!academicTemplate(c));
 const scheme=row(d,'curricula',p.curriculum),mapping=row(d,'curriculumCourses',item?.mapping);
 if(!scheme||!mapping||mapping.curriculum!==scheme.id||scheme.version!==p.curriculumVersion)return [];
 return list.filter(c=>matchesMapping(d,c,mapping,scheme));
}
export function selectCourse(item:RecordRow,c?:RecordRow):RecordRow{
 return {...item,course:c?.id||'',courseVersion:c?.version||'',courseFamily:c?(c.courseFamily||c.id):'',courseName:c?.name||'',courseCode:c?.code||'',syllabusId:c?.syllabusId||'',syllabusVersion:c?.syllabusVersion||'',syllabusAuthority:c?.syllabusAuthority||''};
}
export function generateAcademicItems(d:Data,p:RecordRow,prior:RecordRow[]=[]):RecordRow[]{
 if(p.mode!=='academic')return [];
 const scheme=row(d,'curricula',p.curriculum);
 if(!scheme||scheme.programme!==p.programme||scheme.version!==p.curriculumVersion||!academicReady(scheme))return [];
 return curriculumMappings(d,scheme.id).map((m,index)=>{
  const old=prior.find(i=>i.mapping===m.id&&i.curriculumVersion===scheme.version);
  const subject=row(d,'courses',m.course);
  let item:RecordRow={id:old?.id||crypto.randomUUID(),path:p.id,order:String(index+1),stage:m.semester||'',mapping:m.id,programme:p.programme,curriculum:scheme.id,curriculumVersion:scheme.version,subject:m.course,subjectName:label(subject),subjectCode:subject?.code||'',category:m.category||'',required:old?.required||(!optionalCategory(m)?'Yes':'No'),course:'',courseVersion:'',syllabusId:'',syllabusVersion:''};
  const candidates=courseChoices(d,p,old||item,!!old);
  // Existing selections and old revisions are never silently switched.
  const chosen=old?candidates.find(c=>c.id===old.course&&c.version===old.courseVersion):candidates.length===1?candidates[0]:undefined;
  return selectCourse(item,chosen);
 });
}
export function newTrainingItem(p:RecordRow,index:number):RecordRow{
 return {id:crypto.randomUUID(),path:p.id,order:String(index+1),stage:'',required:'Yes',mapping:'',programme:'',curriculum:'',curriculumVersion:'',course:'',courseVersion:'',syllabusId:'',syllabusVersion:''};
}
// Build a non-academic draft from exact metadata already saved by the course
// templates. Free-text target matches are never used to auto-enrol learners.
const trainingMetadata:Record<Exclude<PathMode,'academic'>,{target:string[];stage:string[]}>={
 corporate:{target:['jobRole','skillRoles','onboardRole','targetRole'],stage:['competency','skillCompetency','skillCategory']},
 government:{target:['department','onboardGroup','complianceAudience'],stage:['cadre','trainingStage','complianceCategory']},
 ngo:{target:['initiative','programme','onboardGroup'],stage:['stage','trainingStage','programmeStage']},
 academy:{target:['skillDomain','skillCategory','programme'],stage:['skillLevel','skillTarget','level']},
 bootcamp:{target:['bootCohort','cohort','batch'],stage:['week','sprint','trainingStage']},
 general:{target:['programme','category','onboardGroup'],stage:['stage','trainingStage']}
};
export function generateTrainingItems(d:Data,p:RecordRow,prior:RecordRow[]):RecordRow[]{
 if(p.mode==='academic'||!p.target.trim())return prior;
 const definition=trainingMetadata[p.mode as Exclude<PathMode,'academic'>];if(!definition)return prior;
 const chosen=new Set(prior.map(i=>i.courseFamily||i.course));const added:RecordRow[]=[];
 const target=norm(p.target);
 for(const c of courseChoices(d,p)){
  const family=c.courseFamily||c.id;
  if(chosen.has(family))continue;
  const matches=definition.target.some(k=>norm(c[k])===target||String(c[k]||'').split(/[,;\n]/).some(v=>norm(v)===target));
  if(!matches)continue;
  // If more than one published version in a family matches, require explicit
  // selection in the editor rather than silently picking a version.
  if(courseChoices(d,p).filter(x=>(x.courseFamily||x.id)===family).length!==1)continue;
  const stage=definition.stage.map(k=>c[k]).find(v=>v&&v.trim())||'';
  added.push(selectCourse({...newTrainingItem(p,prior.length+added.length),stage},c));
  chosen.add(family);
 }
 return [...prior,...added];
}
export const normalizeItems=(p:RecordRow,items:RecordRow[])=>items.map((i,index)=>({...i,path:p.id,order:String(index+1)}));
export function validatePath(d:Data,p:RecordRow,items:RecordRow[],publishing:boolean,expectedMode:PathMode):string{
 if(p.mode!==expectedMode)return 'The path type does not match this tenant.';
 if(!deliveryPath(p))return 'This path has conflicting ownership or programme references. Review the existing academic record first.';
 if(p.recoveryOf){
  const previous=row(d,'learningPaths',p.recoveryOf);
  if(!previous||!issuedPath(previous)||previous.mode!==expectedMode||(previous.family||previous.id)!==(p.family||p.id))return 'Recovery source version is unavailable.';
  if(expectedMode==='academic'&&((previous.programme||previous.programmeId)!==p.programme||previous.curriculum!==p.curriculum||(previous.curriculumVersion&&previous.curriculumVersion!==p.curriculumVersion&&previous.curriculumVersion!==p.curriculum)))return 'The recovery draft must keep the original programme and curriculum version.';
 }
 if(!p.name.trim()||!p.authority.trim())return 'Enter a path name and content authority.';
 if(!['sequential','stage','flexible'].includes(p.sequence))return 'Select a progression rule.';
 if(p.mode==='academic'){
  const programme=row(d,'programmes',p.programme),scheme=row(d,'curricula',p.curriculum);
  if(!programme||!active(programme)||!scheme||scheme.programme!==programme.id||!academicReady(scheme)||scheme.version!==p.curriculumVersion)return 'Select an approved curriculum version for the programme.';
 }else{
  if(!p.target.trim())return 'Enter the path target.';
  if(p.audienceField&&!configs[expectedMode].audienceFields.includes(p.audienceField))return 'Invalid audience field for this tenant.';
  if(p.audienceField&&!p.audienceValue)return 'Select the audience value.';
 }
 if(!publishing)return '';
 if(!items.length||!items.some(i=>i.required==='Yes'))return 'Add at least one required course.';
 if(new Set(items.map(i=>i.id)).size!==items.length)return 'Duplicate path items.';
 const courses=new Set<string>(),mappings=new Set<string>();
 for(const item of items){
  if(!item.stage.trim())return 'Complete every stage / semester.';
  if(!['Yes','No'].includes(item.required))return 'Select required or optional for each course.';
  const c=row(d,'courses',item.course);
  if(!c||!item.courseVersion||c.version!==item.courseVersion||!courseChoices(d,p,item,true).some(r=>r.id===c.id&&r.version===item.courseVersion))return 'Select an eligible published digital course version for '+(item.subjectName||item.stage)+'.';
  if(item.syllabusId!==(c.syllabusId||'')||item.syllabusVersion!==(c.syllabusVersion||''))return 'Course syllabus version changed. Reselect the course.';
  const identity=c.courseFamily||c.id;
  if(courses.has(identity))return 'A digital course family may appear only once in a path.';
  courses.add(identity);
  if(p.mode==='academic'){
   const m=row(d,'curriculumCourses',item.mapping);
   if(!m||m.curriculum!==p.curriculum||item.curriculum!==p.curriculum||item.curriculumVersion!==p.curriculumVersion||item.programme!==p.programme||item.stage!==m.semester||mappings.has(m.id))return 'Curriculum mappings and semesters must match the selected version.';
   if(!optionalCategory(m)&&item.required!=='Yes')return 'Core curriculum courses must be required.';
   mappings.add(m.id);
  }
 }
 if(p.mode==='academic'&&curriculumMappings(d,p.curriculum).some(m=>!optionalCategory(m)&&!mappings.has(m.id)))return 'A prescribed required subject is missing from the learning path.';
 if(p.sequence==='stage'){
  const seen=new Set<string>();let stage='';
  for(const i of items){if(i.stage!==stage){if(seen.has(i.stage))return 'Keep all courses within each stage together.';seen.add(i.stage);stage=i.stage;}}
  if(p.mode==='academic'&&items.some((i,index)=>index>0&&Number(i.stage)<Number(items[index-1].stage)))return 'Keep academic semesters in curriculum order.';
 }
 return '';
}
const audit=(d:Data,p:RecordRow,actor:string,event:string):Data=>({...d,learningPathAudit:[...rows(d,'learningPathAudit'),{id:crypto.randomUUID(),path:p.id,version:p.version,actor,event,date:new Date().toISOString()}]});
export function savePath(d:Data,p:RecordRow,items:RecordRow[],actor:string,mode:PathMode):Data{
 const old=row(d,'learningPaths',p.id);
 if(old&&(!deliveryPath(old)||old.mode!==mode))throw Error('Legacy or conflicting learning paths must be reconciled before editing.');
 if(old&&old.status!=='Draft')throw Error('Only a draft is editable.');
 if(old?.recoveryOf&&(p.recoveryOf!==old.recoveryOf||p.family!==old.family||p.previousVersion!==old.previousVersion))throw Error('The recovery source must remain unchanged.');
 if(old&&hasUnresolvedPathItems(d,p.id))throw Error('This path has unresolved legacy activities. Review them before editing.');
 if(items.some(i=>i.path!==p.id||(i.learningPathId&&i.learningPathId!==p.id)||getLearningPathRecordKind('learningPathItems',i)==='conflict'))throw Error('One or more path activities contain conflicting references.');
 if(new Set(items.map(i=>i.id)).size!==items.length)throw Error('Duplicate path items.');
 if(items.some(i=>rows(d,'learningPathItems').some(saved=>saved.id===i.id&&getLearningPathReference(saved)!==p.id)))throw Error('A path activity already belongs to another path.');
 if(old&&old.updatedAt!==p.updatedAt)throw Error('This draft changed in another workspace. Reopen it.');
 const problem=validatePath(d,p,items,false,mode);if(problem)throw Error(problem);
 const now=new Date().toISOString();
 const record={...p,family:p.family||p.id,status:'Draft',createdAt:old?.createdAt||now,createdBy:old?.createdBy||actor,updatedAt:now};
 return audit({...d,learningPaths:old?rows(d,'learningPaths').map(r=>r.id===p.id?record:r):[...rows(d,'learningPaths'),record],learningPathItems:[...rows(d,'learningPathItems').filter(i=>i.path!==p.id),...normalizeItems(p,items)]},record,actor,'Draft saved');
}
export function publishPath(d:Data,id:string,actor:string,mode:PathMode):Data{
 const p=row(d,'learningPaths',id);if(!p||p.status!=='Draft'||!deliveryPath(p))throw Error('Select a saved delivery draft.');
 if(hasUnresolvedPathItems(d,id))throw Error('Resolve legacy or conflicting activities before publishing this path.');
 const problem=validatePath(d,p,pathItems(d,id),true,mode);if(problem)throw Error(problem);
 const family=p.family||p.id,now=new Date().toISOString();
 const next={...d,learningPaths:rows(d,'learningPaths').map(r=>r.id===id?{...r,status:'Published',publishedAt:now,publishedBy:actor}:(deliveryPath(r)&&r.mode===mode&&(r.family||r.id)===family&&r.status==='Published')?{...r,status:'Retained',supersededBy:id}:r)};
 return audit(next,p,actor,'Published; prior assignments retained');
}
export function revisePath(d:Data,id:string,actor:string,mode:PathMode):{data:Data;id:string}{
 const p=row(d,'learningPaths',id);
 if(!p||p.mode!==mode||!deliveryPath(p)||p.status!=='Published')throw Error('Only the current published path can be revised.');
 if(pathNeedsDeliveryRecovery(d,p))throw Error('Create a recovery version for the missing or unresolved delivery activities first.');
 const family=p.family||p.id,siblings=rows(d,'learningPaths').filter(r=>deliveryPath(r)&&r.mode===mode&&(r.family||r.id)===family);
 if(siblings.some(r=>r.status==='Draft'))throw Error('A draft revision already exists.');
 const nextId=crypto.randomUUID(),nextVersion=String(Math.max(1,...siblings.map(r=>parseInt(r.version,10)||1))+1)+'.0';
 const next:RecordRow={...p,id:nextId,family,version:nextVersion,status:'Draft',previousVersion:p.id,recoveryOf:'',publishedAt:'',publishedBy:'',supersededBy:'',createdAt:'',createdBy:'',updatedAt:''};
 return {id:nextId,data:savePath(d,next,pathItems(d,id).map(i=>({...i,id:crypto.randomUUID(),path:nextId,...(i.learningPathId?{learningPathId:nextId}:{})})),actor,mode)};
}
// A broken issued path cannot be edited in place. Build a new version in
// the same family using its verified programme/curriculum, retaining the
// old path and every legacy activity. The normal draft/publication checks
// must still pass before this recovery version can be assigned.
export function recoverDeliveryPath(d:Data,id:string,actor:string,mode:PathMode,authority:string):{data:Data;id:string}{
 const p=row(d,'learningPaths',id);
 if(!p||p.mode!==mode||!deliveryPath(p)||!pathNeedsDeliveryRecovery(d,p))throw Error('Select an issued path with missing or legacy delivery activities.');
 const family=p.family||p.id,siblings=rows(d,'learningPaths').filter(r=>deliveryPath(r)&&r.mode===mode&&(r.family||r.id)===family);
 const existing=siblings.find(r=>r.recoveryOf===id&&r.status==='Draft');
 if(existing)return {data:d,id:existing.id};
 if(siblings.some(r=>r.status==='Draft'))throw Error('A draft revision already exists. Complete or review it first.');
 const alreadyIssued=siblings.find(r=>r.recoveryOf===id&&issuedPath(r)&&!pathNeedsDeliveryRecovery(d,r));
 if(alreadyIssued)return {data:d,id:alreadyIssued.id};
 if(siblings.some(r=>r.id!==id&&r.status==='Published'&&!pathNeedsDeliveryRecovery(d,r)))throw Error('A different valid published revision already exists. Review its assignments before rebuilding this historical version.');
 const nextId=crypto.randomUUID(),nextVersion=String(Math.max(1,...siblings.map(r=>parseInt(r.version,10)||1))+1)+'.0';
 const base=newPath(configs[mode]);
 const next:RecordRow={...base,id:nextId,family,name:p.name||'Untitled learning path',authority:p.authority||authority,description:p.description||'',target:p.target||'',programme:p.programme||p.programmeId||'',curriculum:p.curriculum||'',curriculumVersion:p.curriculumVersion||'',sequence:['sequential','stage','flexible'].includes(p.sequence)?p.sequence:({Sequential:'sequential','Stage-based':'stage',Flexible:'flexible'} as Record<string,string>)[p.navigation]||base.sequence,audienceField:p.audienceField||'',audienceValue:p.audienceValue||'',version:nextVersion,previousVersion:p.id,recoveryOf:p.id};
 if(mode==='academic'){
  const scheme=row(d,'curricula',next.curriculum),programme=row(d,'programmes',next.programme);
  if(!programme||!scheme||scheme.programme!==programme.id||!academicReady(scheme)||!scheme.version)throw Error('Original programme and approved curriculum must be verified in Academic Management before recovery.');
  if(next.curriculumVersion&&next.curriculumVersion!==scheme.version&&next.curriculumVersion!==scheme.id)throw Error('Original curriculum version does not match the saved scheme. Verify the curriculum first.');
  next.curriculumVersion=scheme.version;next.target=label(programme);
 }
 // Academic subjects come from exact curriculum mapping IDs, never names
 // from historical free-text activities. Training drafts are reviewed
 // against their own published course library.
 const items=mode==='academic'?generateAcademicItems(d,next):generateTrainingItems(d,next,[]);
 const saved=savePath(d,next,items,actor,mode);
 return {id:nextId,data:audit(saved,next,actor,'Recovery draft created from '+p.id+'; original activities and learner records retained')};
}
export function archivePath(d:Data,id:string,actor:string,mode:PathMode):Data{
 const p=row(d,'learningPaths',id);
 if(!p||p.mode!==mode||!deliveryPath(p)||!['Published','Retained'].includes(p.status))throw Error('Only an issued path can be archived.');
 return audit({...d,learningPaths:rows(d,'learningPaths').map(r=>r.id===id?{...r,status:'Archived',archivedAt:new Date().toISOString()}:r)},p,actor,'Archived; existing assignments retained');
}
function resolve(d:Data,k:string,value?:string){
 if(!value)return;
 const exact=row(d,k,value);if(exact)return exact;
 const matched=rows(d,k).filter(r=>norm(r.name)===norm(value));return matched.length===1?matched[0]:undefined;
}
export function learnerBatch(d:Data,u:RecordRow){
 const section=resolve(d,'sections',u.section);
 const batch=resolve(d,'batches',u.batch);
 const sectionBatch=resolve(d,'batches',section?.batch);
 if(u.batch&&!batch||u.section&&!section||batch&&sectionBatch&&batch.id!==sectionBatch.id)return;
 return batch||sectionBatch;
}
export function batchIssue(d:Data,b:RecordRow,p:RecordRow):string{
 const scheme=row(d,'curricula',p.curriculum),programme=row(d,'programmes',p.programme);
 if(!active(b)||!scheme||!programme||resolve(d,'programmes',b.programme)?.id!==programme.id)return 'Batch belongs to another programme.';
 if(scheme.version!==p.curriculumVersion)return 'Curriculum version is unavailable.';
 const ref=b.curriculum||b.curriculumId||b.curriculumVersionId||b.scheme;
 const version=b.curriculumVersion;
 if(ref&&resolve(d,'curricula',ref)?.id!==scheme.id)return 'Batch uses another curriculum.';
 if(version&&version!==scheme.version&&version!==scheme.id)return 'Batch uses another curriculum version.';
 if(b.configurationSnapshot){
  const snapshot=row(d,'configurationSnapshots',b.configurationSnapshot);
  const value=parse<{curricula?:RecordRow[]}|null>(snapshot?.snapshot,null);
  const schemes=Array.isArray(value?.curricula)?value.curricula.filter(c=>c.programme===p.programme&&academicReady(c)):[];
  if(!snapshot||snapshot.programme!==p.programme||!schemes.some(c=>c.id===scheme.id&&c.version===scheme.version))return 'Batch snapshot does not contain this scheme.';
  if(!ref&&!version&&schemes.length!==1)return 'Batch snapshot contains multiple schemes; pin the applicable scheme first.';
  return '';
 }
 if(ref||version)return '';
 const choices=academicSchemes(d,p.programme);
 return choices.length===1&&choices[0].id===scheme.id?'':'Batch curriculum is ambiguous. Assign its version in Academic Management.';
}
export function audienceValues(d:Data,field:string):string[]{
 return [...new Set(rows(d,'users').filter(activeLearner).map(u=>u[field]).filter(Boolean))].sort();
}
export function assignmentIssue(d:Data,p:RecordRow,u:RecordRow){
 if(!activeLearner(u))return 'Learner is not active.';
 if(pathAssignmentState(d,p,u.id)==='needs-reconciliation')return 'Existing legacy or conflicting assignment requires review before assigning this path.';
 if(p.mode==='academic'){
  const b=learnerBatch(d,u);if(!b)return 'Learner has no unambiguous batch.';
  return batchIssue(d,b,p);
 }
 if(p.audienceField&&u[p.audienceField]!==p.audienceValue)return 'Learner is outside the selected audience.';
 return '';
}
export function assignPath(d:Data,id:string,learnerIds:string[],actor:string,mode:PathMode):{data:Data;added:number;skipped:number}{
 const p=row(d,'learningPaths',id);
 if(!p||p.mode!==mode||!deliveryPath(p)||p.status!=='Published')throw Error('Only the current published path can be assigned.');
 if(pathNeedsDeliveryRecovery(d,p))throw Error('Publish a verified delivery version before assigning this path.');
 if(!learnerIds.length)throw Error('Select learners.');
 const family=p.family||p.id,previous=rows(d,'learningPathAssignments');
 const additions:RecordRow[]=[];let skipped=0;
 for(const id of new Set(learnerIds)){
  const u=row(d,'users',id);if(!u)throw Error('A selected learner is unavailable.');
  const existing=pathAssignmentState(d,p,id);
  if(existing==='assigned'){skipped++;continue;}
  const issue=assignmentIssue(d,p,u);if(issue)throw Error(label(u)+': '+issue);
  const batch=learnerBatch(d,u);
  additions.push({id:crypto.randomUUID(),path:p.id,family,pathVersion:p.version,learner:id,batch:batch?.id||'',programme:p.programme||'',curriculum:p.curriculum||'',curriculumVersion:p.curriculumVersion||'',status:'Assigned',assignedAt:new Date().toISOString(),assignedBy:actor});
 }
 return {added:additions.length,skipped,data:additions.length?audit({...d,learningPathAssignments:[...previous,...additions]},p,actor,'Assigned '+additions.length+' learners'):d};
}

// Reconciliation is an explicit administrator operation. Historical assignment
// rows are retained and marked Reconciled; valid pinned assignments are never
// overwritten, and no course or learner-progress records are written.
const tenantForMode:Record<PathMode,string>={academic:'University',corporate:'Corporate',government:'Government',ngo:'NGO',academy:'Skill Academy',bootcamp:'Bootcamp',general:''};
function sourceMatchesMode(p:RecordRow,mode:PathMode){
 if(p.mode)return p.mode===mode;
 const source=p.sourceType||p.source;
 if(source&&source!=='Independent'){
  return getTenantLearningSources(tenantForMode[mode]).includes(source)||source===configs[mode].source;
 }
 // Source-less legacy academic records may still have explicit academic IDs.
 // Otherwise they are independent institutional records, not named matches.
 return !(p.programme||p.programmeId||p.curriculum)||mode==='academic';
}
const assignmentRefs=(a:RecordRow)=>[...new Set([a.path,a.learningPathId].map(v=>(v||'').trim()).filter(Boolean))];
const learnerRefs=(a:RecordRow)=>[...new Set([a.learner,a.learnerId].map(v=>(v||'').trim()).filter(Boolean))];
const familyOf=(p:RecordRow)=>p.family||p.id;
export type AssignmentReview={assignment:RecordRow;learner?:RecordRow;source?:RecordRow;options:RecordRow[];reason:string;learnerChoices:RecordRow[];requiresIdentityVerification:boolean;manualIdentity:boolean};

function reviewTargetIssue(d:Data,a:RecordRow,source:RecordRow,u:RecordRow,target:RecordRow,mode:PathMode):string{
 if(target.mode!==mode||!issuedPath(target)||!target.version)return 'Select a published delivery path version.';
 const sourceDelivery=deliveryPath(source);
 if(sourceDelivery&&familyOf(source)!==familyOf(target))return 'Select a version from the original path family.';
 if(!sourceDelivery&&target.status!=='Published'&&!pathAssignments(d,target.id).some(x=>x.learner===u.id))return 'Select a current published delivery path.';
 // Explicit existing path versions are not moved to a different revision
 // simply because it is newer. If the old number points to a real issued
 // version in the family, only that version can repair this assignment.
 if(sourceDelivery){
  const pinnedVersion=a.pathVersion;
  const expected=pinnedVersion?pathsFor(d,mode).filter(p=>issuedPath(p)&&familyOf(p)===familyOf(source)&&p.version===pinnedVersion):[];
  const recovered=target.recoveryOf===source.id&&issuedPath(target)&&pathNeedsDeliveryRecovery(d,source)&&(!expected.length||expected.length===1&&expected[0].id===source.id);
  if(!recovered){
   if(expected.length){
    if(expected.length!==1||target.id!==expected[0].id)return 'The recorded version identifies a different path revision or is ambiguous.';
   }else if(target.id!==source.id)return 'Use the exact original path ID to verify missing or inconsistent version details.';
  }
 }
 if(hasUnresolvedPathItems(d,target.id))return 'Resolve the target path activities first.';
 const items=pathItems(d,target.id);
 if(!items.length||!items.some(i=>i.required==='Yes'))return 'Target path has no required delivery courses.';
 // Do not re-run publication against the current curriculum mapping set:
 // retained versions have immutable activities and may predate later changes.
 if(items.some(i=>{const c=row(d,'courses',i.course);return !c||!existingPublished(c)||!i.courseVersion||c.version!==i.courseVersion||i.syllabusId!==(c.syllabusId||'')||i.syllabusVersion!==(c.syllabusVersion||'')}))return 'A pinned digital course or syllabus version is unavailable.';
 if(!activeLearner(u))return 'Learner is not active.';
 if(mode==='academic'){
  const programmes=[a.programme,a.programmeId,source.programme,source.programmeId].filter(Boolean);
  const curr=[a.curriculum,a.curriculumId,source.curriculum,source.curriculumId,...(!sourceDelivery&&source.sourceType==='Academic curriculum'?[source.sourceId]:[])].filter(Boolean);
  if(programmes.some(v=>v!==target.programme)||curr.some(v=>v!==target.curriculum))return 'Original programme or curriculum differs from this path.';
  if([a.curriculumVersion,source.curriculumVersion].some(v=>v&&v!==target.curriculumVersion&&v!==target.curriculum))return 'Original curriculum version differs from this path.';
  if(items.some(i=>i.programme!==target.programme||i.curriculum!==target.curriculum||i.curriculumVersion!==target.curriculumVersion))return 'Target activities have inconsistent academic versions.';
  const batch=learnerBatch(d,u);
  if(!batch)return 'Learner has no unambiguous batch.';
  if(a.batch&&resolve(d,'batches',a.batch)?.id!==batch.id)return 'The recorded assignment belongs to another batch.';
  const issue=batchIssue(d,batch,target);if(issue)return issue;
 }else if(target.audienceField&&target.audienceValue!==u[target.audienceField])return 'Learner is outside the selected audience.';
 const validFamily=rows(d,'learningPathAssignments').filter(x=>{
  const p=validAssignedPath(d,x);
  return !!p&&p.mode===mode&&familyOf(p)===familyOf(target)&&getLearningPathLearnerReference(x)===u.id;
 });
 if(validFamily.some(x=>getLearningPathReference(x)!==target.id))return 'A different valid version is already assigned. Keep the existing version.';
 return '';
}

// Resolve original references only by exact user IDs or exact registered
// email addresses. Multiple matches require explicit administrator choice.
// When an old reference no longer resolves at all, a manual identity repair
// requires selecting an eligible active account and recording evidence.
function reviewLearners(d:Data,a:RecordRow,source:RecordRow|undefined,mode:PathMode){
 const refs=learnerRefs(a);
 const users=rows(d,'users');
 const matches=users.filter(u=>refs.some(ref=>ref===u.id||!!u.email&&ref.toLowerCase()===u.email.trim().toLowerCase()));
 const activeMatches=matches.filter(activeLearner);
 if(matches.length){
  const emails=new Set(matches.map(u=>(u.email||'').trim().toLowerCase()).filter(Boolean));
  const linked=users.filter(u=>activeLearner(u)&&(activeMatches.some(m=>m.id===u.id)||emails.has((u.email||'').trim().toLowerCase())));
  return {choices:linked,manual:false,exact:refs.length===1&&matches.length===1&&linked.length===1&&linked[0].id===refs[0]?linked[0]:undefined};
 }
 if(!source)return {choices:[],manual:false,exact:undefined};
 // Limit manual correction choices to the original academic programme/batch.
 // Never infer identity from similar names, and never silently revive an
 // inactive account or move its progress to a different user.
 const programme=source.programme||source.programmeId||a.programme||a.programmeId;
 let eligible=users.filter(activeLearner);
 if(mode==='academic'){
  if(!programme)return {choices:[],manual:true,exact:undefined};
  eligible=eligible.filter(u=>{const batch=learnerBatch(d,u);return !!batch&&resolve(d,'programmes',batch.programme)?.id===programme&&(!a.batch||resolve(d,'batches',a.batch)?.id===batch.id)});
 }else if(source.audienceField&&source.audienceValue)eligible=eligible.filter(u=>u[source.audienceField]===source.audienceValue);
 return {choices:eligible,manual:true,exact:undefined};
}
export function assignmentReviews(d:Data,mode:PathMode,selections:Record<string,string>={}):AssignmentReview[]{
 return rows(d,'learningPathAssignments').flatMap<AssignmentReview>(a=>{
  if(!livePathAssignment(a)||validAssignedPath(d,a))return [];
  const refs=assignmentRefs(a),parents=refs.map(id=>row(d,'learningPaths',id)).filter((p):p is RecordRow=>!!p);
  if(parents.length&&!parents.some(p=>sourceMatchesMode(p,mode)))return [];
  const source=refs.length===1&&parents.length===1?parents[0]:undefined;
  const identity=reviewLearners(d,a,source,mode);
  const u=selections[a.id]?identity.choices.find(x=>x.id===selections[a.id]):identity.exact;
  const base={assignment:a,learner:u,source,options:[] as RecordRow[],learnerChoices:identity.choices,requiresIdentityVerification:!identity.exact,manualIdentity:identity.manual};
  if(!source||parents.some(p=>!sourceMatchesMode(p,mode)))return [{...base,reason:'Original path references conflict or are missing. Verify the saved record before assigning.'}];
  if(!u)return [{...base,reason:identity.choices.length?'Select and verify the correct active learner account.':'No matching active learner account is available. Check User Management.'}];
  if(!['assigned','active','saved','approved',''].includes(norm(a.status)))return [{...base,reason:'This assignment status must be verified before activating a delivery assignment.'}];
  const possible=pathsFor(d,mode).filter(p=>issuedPath(p)&&(deliveryPath(source)?familyOf(p)===familyOf(source):p.status==='Published'||pathAssignments(d,p.id).some(x=>x.learner===u.id)));
  const checked=possible.map(p=>({p,issue:reviewTargetIssue(d,a,source,u,p,mode)}));
  const options=checked.filter(x=>!x.issue).map(x=>x.p);
  const reason=options.length?'Confirm the verified learner and applicable issued path version.':pathNeedsDeliveryRecovery(d,source)?'Original path has unresolved courses. Rebuild its delivery version and publish it first.':checked[0]?.issue||'No compatible published delivery path exists. Publish the applicable path first.';
  // If a recovery version exists but is rejected for another reason, expose
  // that actual reason rather than keep asking the administrator to rebuild.
  const recovered=checked.find(x=>x.p.recoveryOf===source.id&&issuedPath(x.p));
  return [{...base,options,reason:!options.length&&recovered?.issue?recovered.issue:reason}];
 });
}

export function reconcilePathAssignment(d:Data,assignmentId:string,targetId:string,actor:string,mode:PathMode,learnerId?:string,verificationNote=''):Data{
 // Re-evaluate on the latest store to prevent stale/duplicate repairs.
 const record=assignmentReviews(d,mode,learnerId?{[assignmentId]:learnerId}:{}).find(r=>r.assignment.id===assignmentId);
 const target=record?.options.find(p=>p.id===targetId);
 if(!record?.learner||!target)throw Error(record?.reason||'This assignment cannot be reconciled. Refresh and review the saved record.');
 if(record.requiresIdentityVerification&&(!learnerId||!verificationNote.trim()))throw Error('Select the verified account and enter a verification note.');
 const old=record.assignment,u=record.learner,now=new Date().toISOString();
 const existing=pathAssignments(d,target.id).find(a=>a.learner===u.id);
 const canonical:RecordRow=existing||{...old,id:crypto.randomUUID(),path:target.id,learningPathId:target.id,learner:u.id,learnerId:u.id,family:familyOf(target),pathVersion:target.version,programme:target.programme||'',programmeId:target.programme||'',curriculum:target.curriculum||'',curriculumId:target.curriculum||'',curriculumVersion:target.curriculumVersion||'',batch:learnerBatch(d,u)?.id||'',status:'Assigned',assignedAt:old.assignedAt||now,assignedBy:old.assignedBy||actor,reconciledFrom:old.id,reconciledAt:now,reconciledBy:actor,identityVerificationNote:verificationNote.trim()};
 const historic:RecordRow={...old,status:'Reconciled',previousAssignmentStatus:old.status||'',reconciledTo:canonical.id,reconciledPath:target.id,reconciledPathVersion:target.version,verifiedLearner:u.id,identityVerificationNote:verificationNote.trim(),reconciledAt:now,reconciledBy:actor};
 const assignments=rows(d,'learningPathAssignments').map(a=>a.id===old.id?historic:a);
 return audit({...d,learningPathAssignments:existing?assignments:[...assignments,canonical]},target,actor,'Reconciled assignment '+old.id+' for '+u.id+'; historical record retained');
}

// Completion is calculated from the learner's existing offering/version progress.
// A path never modifies enrolments, credits, assessment marks or progress.
export type ProgressEntry={done?:string[];last?:string;lastActivity?:string;seconds?:number;rating?:number;review?:string;ratedAt?:string};
export type LearnerProgress=Record<string,ProgressEntry>;
export const progressKey=(institution:string,learner:string)=>'neurolxp-learner-progress:'+institution+':'+learner;
export function readProgress(institution:string,learner:string):LearnerProgress{
 try{const value=parse<LearnerProgress|null>(localStorage.getItem(progressKey(institution,learner))||'',null);return value&&typeof value==='object'&&!Array.isArray(value)?value:{}}catch{return {}}
}
// Older Course Offering registrations may have no explicit status/version
// fields. Learner Delivery already accepts those registrations when the
// linked offering and digital course version are valid.
const liveRegistration=(r:RecordRow)=>!/cancelled|inactive|deleted|withdrawn|archived|pending|rejected|revoked|suspended/i.test(r.status||'');
const validOffering=(o:RecordRow)=>['Active','Scheduled','Completed'].includes(o.status);
const offeringCourse=(d:Data,o:RecordRow)=>o.course||row(d,'curriculumCourses',o.mapping)?.course||'';
function sameVersion(d:Data,i:RecordRow,r:RecordRow){
 const scheme=row(d,'curricula',i.curriculum);
 // Some legacy references store the scheme ID instead of its version.
 // It is equivalent only if the saved scheme still has the pinned version.
 const curriculumVersionOK=!i.curriculumVersion||!r.curriculumVersion||
  r.curriculumVersion===i.curriculumVersion||
  (r.curriculumVersion===i.curriculum&&scheme?.version===i.curriculumVersion);
 return (!r.version||r.version===i.courseVersion)&&
  (!r.courseVersion||r.courseVersion===i.courseVersion)&&
  (!r.course||r.course===i.course)&&
  (!r.syllabusId||r.syllabusId===i.syllabusId)&&
  (!r.syllabusVersion||r.syllabusVersion===i.syllabusVersion)&&
  (!i.curriculum||!r.curriculum||r.curriculum===i.curriculum)&&
  curriculumVersionOK&&
  (!i.programme||!r.programme||r.programme===i.programme);
}

function equivalentMapping(d:Data,i:RecordRow,mapping:string){
 if(mapping===i.mapping)return true;
 // Equivalent legacy rows must identify the exact same subject, scheme and
 // semester. Never match by course title, code or another official syllabus.
 if(i.syllabusId)return false;
 const expected=row(d,'curriculumCourses',i.mapping);
 const actual=row(d,'curriculumCourses',mapping);
 return !!expected&&!!actual&&
  expected.curriculum===i.curriculum&&actual.curriculum===i.curriculum&&
  expected.course===i.course&&actual.course===expected.course&&
  expected.semester===i.stage&&actual.semester===expected.semester;
}

function offeringContextIssue(d:Data,i:RecordRow,o:RecordRow,r:RecordRow):string{
 if(!sameVersion(d,i,o)||!sameVersion(d,i,r))return 'The existing registration or offering has a different course, curriculum or syllabus version.';
 // Newer offerings contain a frozen academic allocation snapshot. Respect
 // explicit metadata even if a live academic record was subsequently edited.
 const raw=o.academicAllocationSnapshot;
 const snapshot=raw?parse<RecordRow|null>(raw,null):null;
 if(raw&&(!snapshot||typeof snapshot!=='object'||Array.isArray(snapshot)))return 'The saved offering configuration snapshot is invalid.';
 if(snapshot&&!sameVersion(d,i,snapshot))return 'The offering snapshot belongs to a different curriculum or syllabus version.';
 for(const record of [o,r,...(snapshot?[snapshot]:[])]){
  if(i.curriculum&&record.syllabusCurriculumId&&record.syllabusCurriculumId!==i.curriculum)return 'The offering is linked to another curriculum.';
  if(i.curriculumVersion&&record.syllabusCurriculumVersion&&record.syllabusCurriculumVersion!==i.curriculumVersion)return 'The offering is linked to another curriculum version.';
  if(i.programme&&record.syllabusProgrammeId&&record.syllabusProgrammeId!==i.programme)return 'The offering is linked to another programme.';
  if(i.mapping&&record.semester&&record.semester!==i.stage)return 'The offering belongs to another semester.';
 }
 if(i.syllabusId){
  // An official syllabus cannot be assigned retrospectively just because the
  // digital course ID matches. The offering or its saved snapshot must
  // identify the exact official version.
  const pinId=o.syllabusId||snapshot?.syllabusId||'';
  const pinVersion=o.syllabusVersion||snapshot?.syllabusVersion||'';
  if(pinId!==i.syllabusId||pinVersion!==i.syllabusVersion)return 'The existing offering does not identify the pinned official syllabus version.';
 }
 if(!i.mapping)return '';
 const mappingRefs=[o.mapping,o.syllabusMappingId,r.mapping,r.syllabusMappingId,snapshot?.mapping,snapshot?.syllabusMappingId].filter((v):v is string=>typeof v==='string'&&!!v);
 if(mappingRefs.some(m=>!equivalentMapping(d,i,m)))return 'The offering belongs to a different curriculum course mapping.';
 if(mappingRefs.length)return '';
 // Compatibility for an offering allocated before the curriculum linkage was
 // introduced. The exact digital version has already been verified; the
 // approved learning path must refer directly to that digital course and the
 // same curriculum version. Do not invent historical mapping metadata or
 // migrate the old offering. This is read-only progress recognition.
 const expected=row(d,'curriculumCourses',i.mapping);
 const scheme=row(d,'curricula',i.curriculum);
 if(!expected||!scheme||
    expected.curriculum!==i.curriculum||expected.semester!==i.stage||
    scheme.version!==i.curriculumVersion||scheme.programme!==i.programme){
  return 'The earlier offering has no mapping and the path curriculum reference cannot be verified.';
 }
 if(i.syllabusId){
  const course=row(d,'courses',i.course),pin=course&&pinned(course);
  if(!pin||pin.mapping.id!==i.mapping||pin.curriculum.id!==i.curriculum||pin.curriculum.version!==i.curriculumVersion||pin.syllabus.id!==i.syllabusId||pin.syllabus.version!==i.syllabusVersion)
   return 'The earlier offering has no verified official syllabus mapping.';
 }else if(expected.course!==i.course){
  return 'The earlier offering has no verified mapping to this digital course.';
 }
 return '';
}
function itemOfferingMatches(d:Data,i:RecordRow,learner:string):{offerings:RecordRow[];issue:string}{
 const offerings:RecordRow[]=[];
 let issue='';
 for(const o of rows(d,'offerings')){
  if(!validOffering(o)||offeringCourse(d,o)!==i.course)continue;
  const registrations=rows(d,'registrations').filter(r=>r.offering===o.id&&r.student===learner&&liveRegistration(r));
  if(!registrations.length)continue;
  if(!o.version||o.version!==i.courseVersion){
   if(!issue)issue='An existing registration uses a different digital course version.';
   continue;
  }
  for(const r of registrations){
   const problem=offeringContextIssue(d,i,o,r);
   if(!problem){offerings.push(o);break;}
   if(!issue)issue=problem;
  }
 }
 return {offerings,issue};
}
function itemOfferings(d:Data,i:RecordRow,learner:string){
 return itemOfferingMatches(d,i,learner).offerings;
}
type SavedTopic={id?:string;required?:string};
function requiredIds(c:RecordRow):string[]{
 const structure=parse<unknown>(c.structure,[]);
 if(!Array.isArray(structure))return [];
 const topics:SavedTopic[]=structure.flatMap(g=>Array.isArray(g?.lessons)?g.lessons.flatMap((l:{topics?:SavedTopic[]})=>Array.isArray(l?.topics)?l.topics:[]):[]);
 return [...new Set(topics.filter(t=>t&&typeof t.id==='string'&&t.id&&!['no','false','optional','0'].includes(String(t.required??'').toLowerCase())).map(t=>t.id!))];
}
export function validCourseRating(state?:ProgressEntry):boolean{return Number.isInteger(state?.rating)&&Number(state?.rating)>=1&&Number(state?.rating)<=5;}
export function courseSubmissionPending(c:RecordRow,state?:ProgressEntry):boolean{return (c.ratingsEnabled==='Yes'&&!validCourseRating(state))||c.feedbackEnabled==='Yes';}
function completion(c:RecordRow,o:RecordRow,progress:LearnerProgress){
 const required=requiredIds(c),state=progress[o.id+':'+o.version],done=new Set(Array.isArray(state?.done)?state.done:[]);
 const completed=required.filter(id=>done.has(id)).length;
 const pending=required.length>0&&completed===required.length&&courseSubmissionPending(c,state);
 return {pending,percent:required.length?Math.min(completed===required.length&&!pending?100:99,Math.round(completed/required.length*100)):0,started:!!state?.last||completed>0};
}
function prerequisiteMet(d:Data,o:RecordRow,learner:string,progress:LearnerProgress){
 if(o.prerequisiteMode!=='mandatory')return true;
 if(rows(d,'offeringExemptions').some(r=>r.offering===o.id&&r.student===learner&&active(r)&&!['Pending','Rejected'].includes(r.status)))return true;
 const ids=stringIds(o.prerequisiteCourses);if(!ids.length)return false;
 const checks=ids.map(id=>{
  const c=row(d,'courses',id);if(!c||!c.version)return false;
  const i:RecordRow={id:'prerequisite',course:id,courseVersion:c.version,syllabusId:c.syllabusId||'',syllabusVersion:c.syllabusVersion||''};
  return itemOfferings(d,i,learner).some(x=>completion(c,x,progress).percent===100);
 });
 return o.prerequisiteLogic==='any'?checks.some(Boolean):checks.every(Boolean);
}
const localDate=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
export type ItemState={item:RecordRow;course?:RecordRow;percent:number;status:string;reason:string;offering?:RecordRow;available:boolean};
export function pathProgress(d:Data,path:RecordRow,learner:string,progress:LearnerProgress,today=localDate()){
 const items=pathItems(d,path.id);
 const states:ItemState[]=items.map(item=>{
  const course=row(d,'courses',item.course);
  const empty={item,course,percent:0,available:false};
  if(!course||!existingPublished(course)||course.version!==item.courseVersion||item.syllabusId!==(course.syllabusId||'')||item.syllabusVersion!==(course.syllabusVersion||''))return {...empty,status:'Version unavailable',reason:'The pinned digital course version is unavailable.'};
  const {offerings,issue}=itemOfferingMatches(d,item,learner);
  if(!offerings.length)return {...empty,status:issue?'Allocation mismatch':'Awaiting allocation',reason:issue||'No matching active, scheduled or completed registration for this digital course version.'};
  const values=offerings.map(offering=>({offering,...completion(course,offering,progress)})).sort((a,b)=>b.percent-a.percent||Number(b.started)-Number(a.started));
  const best=values[0];
  if(best.percent===100)return {...empty,percent:100,status:'Completed',reason:'',offering:best.offering};
  const open=values.find(({offering:o})=>['Active','Completed'].includes(o.status)&&(!o.start||today>=o.start)&&(!o.releaseDate||today>=o.releaseDate)&&(!o.accessExpiry||today<=o.accessExpiry)&&prerequisiteMet(d,o,learner,progress));
  return {...empty,percent:best.percent,offering:open?.offering||best.offering,available:!!open,status:open?(best.pending?'Completion Pending':best.started?'In progress':'Ready'):'Not available',reason:open?(best.pending?'Required rating or feedback submission is pending.':''):'Offering schedule, access dates or compulsory prerequisites are not satisfied.'};
 });
 for(let i=0;i<states.length;i++){
  const current=states[i];if(current.percent===100)continue;
  const previous=states.slice(0,i).filter(s=>s.item.required==='Yes'&&(path.sequence==='sequential'||path.sequence==='stage'&&s.item.stage!==current.item.stage));
  if(previous.some(s=>s.percent!==100)){
   current.available=false;
   if(current.percent>0||current.status==='In progress'){
    current.reason='Existing learning progress is retained. Finish the earlier required '+(path.sequence==='stage'?'stage(s)':'course(s)')+' before advancing in this path.';
   }else if(current.status==='Ready'){
    current.status='Waiting for earlier courses';current.reason='Finish the earlier required '+(path.sequence==='stage'?'stage(s).':'course(s).');
   }
  }
 }
 const required=states.filter(s=>s.item.required==='Yes'),complete=required.filter(s=>s.percent===100).length;
 const percent=required.length?Math.min(complete===required.length?100:99,Math.round(required.reduce((n,s)=>n+s.percent,0)/required.length)):0;
 return {items:states,required:required.length,completed:complete,percent,finished:!!required.length&&complete===required.length,next:states.find(s=>s.available&&s.percent!==100)};
}
export function learnerPaths(d:Data,learner:string,mode:PathMode){
 const seen=new Set<string>();
 return rows(d,'learningPathAssignments').flatMap(a=>{
  if(getLearningPathLearnerReference(a)!==learner)return [];
  const p=validAssignedPath(d,a);
  // De-duplicate repeated rows for one immutable version in the read view,
  // while preserving all existing records and separately assigned versions.
  if(!p||p.mode!==mode||seen.has(p.id))return [];
  seen.add(p.id);
  return [{path:p,assignment:a}];
 });
}
