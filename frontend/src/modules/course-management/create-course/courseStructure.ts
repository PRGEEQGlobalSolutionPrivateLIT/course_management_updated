import type { Draft, Topic, Chapter, Lesson } from './content';

export type Kind = 'module' | 'chapter' | 'lesson' | 'topic';
export type StructureNode = {id:string; title:string; kind:Kind; children:StructureNode[]; topic?:Topic};
export type StructureGroup = {id:string; title:string; chapterIds:string[]};
export type TreeEntry = {node:StructureNode; parent:string; level:number; number:string};
export const ROOT = '__course_structure_root__';
const uuid=()=>crypto.randomUUID();
const leaf=(t:Topic):StructureNode=>({id:t.id,title:t.title,kind:'topic',children:[],topic:{...t}});
const lesson=(l:Lesson):StructureNode=>({id:l.id,title:l.title,kind:'lesson',children:l.topics.map(leaf)});
const chapter=(c:Chapter):StructureNode=>({id:c.id,title:c.title,kind:'chapter',children:c.lessons.map(lesson)});
export function kinds(depth:number):Kind[]{return depth===4?['module','chapter','lesson','topic']:depth===3?['chapter','lesson','topic']:depth===2?['chapter','topic']:['topic'];}
export function groupsFor(d:Draft):StructureGroup[]{
  let raw:unknown;
  try{raw=JSON.parse(d.fields.structureModules||'[]')}catch{}
  const valid=new Set(d.chapters.map(c=>c.id)), assigned=new Set<string>(), groupIds=new Set<string>();
  const result:StructureGroup[]=[];
  for(const item of Array.isArray(raw)?raw:[]){
    if(!item||typeof item.id!=='string'||groupIds.has(item.id)||!Array.isArray(item.chapterIds))continue;
    groupIds.add(item.id);
    const chapterIds=item.chapterIds.filter((key:unknown):key is string=>{
      if(typeof key!=='string'||!valid.has(key)||assigned.has(key))return false;
      assigned.add(key);return true;
    });
    result.push({id:item.id,title:typeof item.title==='string'?item.title:'Module',chapterIds});
  }
  const rest=d.chapters.filter(c=>!assigned.has(c.id)).map(c=>c.id);
  if(rest.length){let key='legacy-module';while(groupIds.has(key))key+='-legacy';result.push({id:key,title:'Module '+(result.length+1),chapterIds:rest});}
  return result;
}
function forest(d:Draft,depth:number):StructureNode[]{
  const chapters=d.chapters.map(chapter);
  if(depth===4){
    const byId=new Map(chapters.map(c=>[c.id,c]));
    return groupsFor(d).map(m=>({id:m.id,title:m.title,kind:'module',children:m.chapterIds.flatMap(key=>{const c=byId.get(key);return c?[c]:[]})}));
  }
  if(depth===3)return chapters;
  if(depth===2)return chapters.map(c=>({...c,children:c.children.flatMap(l=>l.children)}));
  return chapters.flatMap(c=>c.children.flatMap(l=>l.children));
}
export const structureTree=forest;
export function flattenTree(tree:StructureNode[],parent=ROOT,level=0,prefix=''):TreeEntry[]{
  return tree.flatMap((node,i)=>{const number=prefix+(i+1);return [{node,parent,level,number},...flattenTree(node.children,node.id,level+1,number+'.')]});
}
function locate(tree:StructureNode[],key:string):{siblings:StructureNode[];index:number;node:StructureNode}|undefined{
  for(let i=0;i<tree.length;i++){const node=tree[i];if(node.id===key)return {siblings:tree,index:i,node};const found=locate(node.children,key);if(found)return found;}
}
function targetList(tree:StructureNode[],parent:string){return parent===ROOT?tree:locate(tree,parent)?.node.children;}
function toTopic(node:StructureNode):Topic{
  if(!node.topic)throw Error('Invalid learning content.');
  return {...node.topic,id:node.id,title:node.title};
}
function toLesson(node:StructureNode):Lesson{return {id:node.id,title:node.title,topics:node.children.map(toTopic)};}
function toChapter(node:StructureNode):Chapter{return {id:node.id,title:node.title,lessons:node.children.map(toLesson)};}
function rebuild(d:Draft,tree:StructureNode[],depth:number,fields=d.fields):Draft{
  const next={...fields};let chapters:Chapter[];
  if(depth===4){
    next.structureModules=JSON.stringify(tree.map(m=>({id:m.id,title:m.title,chapterIds:m.children.map(c=>c.id)})));
    chapters=tree.flatMap(m=>m.children.map(toChapter));
  }else if(depth===3){chapters=tree.map(toChapter);}
  else if(depth===2){
    chapters=tree.map(c=>({id:c.id,title:c.title,lessons:[{id:d.chapters.find(x=>x.id===c.id)?.lessons[0]?.id||uuid(),title:'Content',topics:c.children.map(toTopic)}]}));
  }else{
    const c=d.chapters[0],l=c?.lessons[0];
    chapters=[{id:c?.id||uuid(),title:c?.title||'Content 1',lessons:[{id:l?.id||uuid(),title:l?.title||'Content',topics:tree.map(toTopic)}]}];
  }
  if(next.syllabusId){
    // Coverage is derived from the current structure, never from a stale saved result.
    delete next.syllabusCoverage;
    delete next.syllabusCoverageDetail;
    next.syllabusHours=String(chapters.reduce((sum,c)=>sum+syllabusNumber(next['syllabusUnitHours:'+c.id]),0));
  }
  return {...d,fields:next,chapters};
}
export function normalizeStructure(d:Draft,depth:number){return depth===4?rebuild(d,forest(d,depth),depth):d;}
export function subtreeIds(node:StructureNode):string[]{return [node.id,...node.children.flatMap(subtreeIds)];}
function fieldNode(key:string,ids:Set<string>){
  const parts=key.split(':');
  if(parts.length===2&&/^(syllabusUnitHours|syllabusUnitObjectives|labAim|labMethod|labExpected|labMaterials)$/.test(parts[0])&&ids.has(parts[1]))return 1;
  if(parts.length>=3&&ids.has(parts[1]))return 1; // template-specific node fields
  return -1;
}
function copyNode(node:StructureNode,sourceFields:Draft['fields'],destinationFields:Draft['fields'],mapping:Map<string,string>):StructureNode{
  const key=uuid();mapping.set(node.id,key);
  const ids=new Set([node.id]);
  for(const [field,value] of Object.entries(sourceFields)){
    const index=fieldNode(field,ids);if(index<0)continue;
    // Copied content is supplementary, not another official syllabus assignment.
    if(field.startsWith('syllabusSource:')||field.startsWith('syllabusUnitHours:')||field.startsWith('syllabusUnitObjectives:'))continue;
    const parts=field.split(':');parts[index]=key;destinationFields[parts.join(':')]=value;
  }
  return {...node,id:key,topic:node.topic?{...node.topic,id:key}:undefined,children:node.children.map(c=>copyNode(c,sourceFields,destinationFields,mapping))};
}
export type StructureChange={draft:Draft; selected?:string; copiedTopics?:Map<string,string>};
function parentAccepts(tree:StructureNode[],depth:number,parent:string,kind:Kind){
  const order=kinds(depth),i=order.indexOf(kind);
  return i===0?parent===ROOT:i>0&&parent!==ROOT&&locate(tree,parent)?.node.kind===order[i-1];
}
export function moveNode(d:Draft,depth:number,key:string,parent:string,index?:number):StructureChange{
  const tree=forest(d,depth),src=locate(tree,key),dest=targetList(tree,parent);
  if(!src||!dest||!parentAccepts(tree,depth,parent,src.node.kind)||subtreeIds(src.node).includes(parent))throw Error('Move to a compatible parent at the same hierarchy level.');
  let at=index===undefined?dest.length:Math.max(0,Math.min(index,dest.length));
  if(dest===src.siblings&&src.index<at)at--;
  if(dest===src.siblings&&src.index===at)return {draft:d,selected:key};
  src.siblings.splice(src.index,1);dest.splice(at,0,src.node);
  return {draft:rebuild(d,tree,depth),selected:key};
}
export function deleteNodes(d:Draft,depth:number,keys:string[]):StructureChange{
  const tree=forest(d,depth),selected=new Set(keys),removed=new Set<string>();
  function prune(nodes:StructureNode[]):StructureNode[]{return nodes.filter(n=>{if(!selected.has(n.id))return true;subtreeIds(n).forEach(k=>removed.add(k));return false;}).map(n=>({...n,children:prune(n.children)}));}
  const rest=prune(tree);if(!removed.size)return {draft:d};
  const fields={...d.fields};for(const k of Object.keys(fields))if(fieldNode(k,removed)>=0)delete fields[k];
  // Keep the derived teaching-hours summary consistent even if the last unit was deleted.
  if([...removed].some(k=>d.fields['syllabusUnitHours:'+k]!==undefined))fields.syllabusHours='';
  return {draft:rebuild(d,rest,depth,fields)};
}
export function duplicateNode(d:Draft,depth:number,key:string):StructureChange{
  const tree=forest(d,depth),src=locate(tree,key);if(!src)throw Error('Select an existing item.');
  const fields={...d.fields},mapping=new Map<string,string>(),copy=copyNode(src.node,d.fields,fields,mapping);
  copy.title=(copy.title||'Untitled')+' (Copy)';src.siblings.splice(src.index+1,0,copy);
  return {draft:rebuild(d,tree,depth,fields),selected:copy.id,copiedTopics:mapping};
}
export function importNode(d:Draft,depth:number,source:Draft,key:string,parent:string):StructureChange{
  const tree=forest(d,depth),src=locate(forest(source,depth),key),dest=targetList(tree,parent);
  if(!src||!dest||!parentAccepts(tree,depth,parent,src.node.kind))throw Error('Select a compatible destination.');
  const fields={...d.fields},mapping=new Map<string,string>(),copy=copyNode(src.node,source.fields,fields,mapping);
  dest.push(copy);return {draft:rebuild(d,tree,depth,fields),selected:copy.id};
}
export function addNode(d:Draft,depth:number,parent:string,names:string[],category=''):StructureChange{
  const tree=forest(d,depth),dest=targetList(tree,parent),order=kinds(depth),level=parent===ROOT?0:order.indexOf(locate(tree,parent)?.node.kind as Kind)+1;
  if(!dest||!order[level]||!parentAccepts(tree,depth,parent,order[level]))throw Error('Select a section that can contain content.');
  const make=(i:number,n:number):StructureNode=>{
    const kind=order[i],key=uuid(),title=kind==='topic'?'':(names[i]||kind)+' '+n;
    const node:StructureNode={id:key,title,kind,children:[]};
    if(kind==='topic')node.topic={id:key,title,type:category,description:'',duration:'',source:'',file:'',completion:'Manual acknowledgement',required:'Required',config:''};
    if(kind==='chapter'&&order[i+1]==='lesson')node.children.push(make(i+1,1));
    return node;
  };
  const node=make(level,dest.length+1);dest.push(node);
  return {draft:rebuild(d,tree,depth),selected:node.id};
}



// Published syllabus integration.
// Existing course structure operations remain unchanged.

export type SyllabusSourceRecord = {
  id: string;
  [key: string]: string;
};

export type SyllabusStructureSource = {
  syllabus: SyllabusSourceRecord;
  units: SyllabusSourceRecord[];
  topics: SyllabusSourceRecord[];
};

export type SyllabusCoverage = {
  total: number;
  covered: number;
  partial: number;
  pending: number;
  supplementary: number;
  percentage: number;
  items: {
    id: string;
    title: string;
    status: 'Covered' | 'Partial' | 'Pending';
    nodeIds: string[];
  }[];
};

export const syllabusNodeKey = (nodeId: string) =>
  'syllabusSource:' + nodeId + ':recordId';

export const syllabusNodeTypeKey = (nodeId: string) =>
  'syllabusSource:' + nodeId + ':recordType';

export const syllabusNodeVersionKey = (nodeId: string) =>
  'syllabusSource:' + nodeId + ':version';

export const syllabusNodeOwnerKey = (nodeId: string) =>
  'syllabusSource:' + nodeId + ':syllabusId';

function syllabusNumber(value: string | undefined) {
  const number = Number(value || 0);

  return Number.isFinite(number) && number >= 0
    ? number
    : 0;
}

function syllabusOrder(
  records: SyllabusSourceRecord[],
  field: string
) {
  return [...records].sort(
    (a, b) =>
      syllabusNumber(a[field]) -
      syllabusNumber(b[field])
  );
}

function syllabusRecordTitle(
  record: SyllabusSourceRecord,
  fallback: string
) {
  return record.name?.trim() ||
    record.title?.trim() ||
    fallback;
}

function syllabusHasExistingContent(draft: Draft) {
  return draft.chapters.some(chapter =>
    chapter.lessons.some(lesson =>
      lesson.topics.length > 0
    )
  );
}

function bindSyllabusNode(
  fields: Draft['fields'],
  nodeId: string,
  record: SyllabusSourceRecord,
  recordType: 'Unit' | 'Topic',
  syllabus: SyllabusSourceRecord
) {
  fields[syllabusNodeKey(nodeId)] = record.id;

  fields[syllabusNodeTypeKey(nodeId)] = recordType;

  fields[syllabusNodeVersionKey(nodeId)] =
    syllabus.version || '1';

  fields[syllabusNodeOwnerKey(nodeId)] =
    syllabus.id;
}

export function generateSyllabusStructure(
  draft: Draft,
  source: SyllabusStructureSource,
  options: {
    replaceExisting?: boolean;
  } = {}
): StructureChange {

  const syllabus = source.syllabus;

  if (!syllabus?.id) {
    throw Error('Select an existing syllabus.');
  }

  if (syllabus.status !== 'Published') {
    throw Error(
      'Only a published syllabus can generate course structure.'
    );
  }

  if (
    syllabusHasExistingContent(draft) &&
    !options.replaceExisting
  ) {
    throw Error(
      'This course already contains learning content. ' +
      'Confirm before replacing the existing structure.'
    );
  }

  const units = syllabusOrder(
    source.units.filter(
      unit => unit.syllabus === syllabus.id
    ),
    'number'
  );

  if (!units.length) {
    throw Error(
      'The selected syllabus does not contain any units.'
    );
  }

  const unitIds = new Set(
    units.map(unit => unit.id)
  );

  const topics = syllabusOrder(
    source.topics.filter(
      topic => topic.syllabus === syllabus.id
    ),
    'order'
  );

  if (
    topics.some(topic => !unitIds.has(topic.unit))
  ) {
    throw Error(
      'The selected syllabus contains invalid topic references.'
    );
  }

  if (
    new Set(units.map(unit => unit.id)).size !==
    units.length
  ) {
    throw Error(
      'Duplicate syllabus unit references were found.'
    );
  }

  if (
    new Set(topics.map(topic => topic.id)).size !==
    topics.length
  ) {
    throw Error(
      'Duplicate syllabus topic references were found.'
    );
  }

  const topicsById = new Map(
    topics.map(topic => [topic.id, topic])
  );

  for (const topic of topics) {
    if (topic.parentTopic) {
      const parent = topicsById.get(
        topic.parentTopic
      );

      if (!parent || parent.unit !== topic.unit) {
        throw Error(
          'Invalid syllabus subtopic relationship.'
        );
      }
    }

    const visited = new Set<string>([topic.id]);

    let parentId = topic.parentTopic;

    while (parentId) {
      if (visited.has(parentId)) {
        throw Error(
          'Circular syllabus topic relationship detected.'
        );
      }

      visited.add(parentId);

      parentId =
        topicsById.get(parentId)?.parentTopic || '';
    }
  }

  const fields = {...draft.fields};
  // A snapshot from a different official version must not survive regeneration.
  if(fields.syllabusId!==syllabus.id||fields.syllabusVersion!==(syllabus.version||'1')){
    delete fields.syllabusSnapshot;
  }
  delete fields.syllabusCoverage;
  delete fields.syllabusCoverageDetail;

  // Remove metadata belonging to replaced nodes.
  // Other course metadata remains unchanged.

  const oldIds = new Set(
    draft.chapters.flatMap(chapter => [
      chapter.id,
      ...chapter.lessons.flatMap(lesson => [
        lesson.id,
        ...lesson.topics.map(topic => topic.id)
      ])
    ])
  );

  groupsFor(draft).forEach(group =>
    oldIds.add(group.id)
  );

  for (const key of Object.keys(fields)) {
    if (fieldNode(key, oldIds) >= 0) {
      delete fields[key];
    }
  }

  delete fields.structureModules;

  // Preserve the selected academic source.

  fields.syllabusId = syllabus.id;
  fields.syllabusVersion = syllabus.version || '1';
  fields.syllabusReference = syllabus.reference || '';

  fields.syllabusProgrammeId =
    syllabus.programme || '';

  fields.syllabusCurriculumId =
    syllabus.curriculum || '';

  fields.syllabusCourseId =
    syllabus.course || '';

  fields.syllabusMappingId =
    syllabus.mapping || '';

  fields.syllabusStructureGenerated = 'Yes';

  // Use the existing custom hierarchy configuration.
  // No new hierarchy mode is introduced.

  fields.structureModeVersion = '2';
  fields.structurePreset = 'Custom';
  fields.structureFormat = 'Custom';
  fields.structureCustomDepth = '3';

  fields.structureLevel1 = 'Unit';
  fields.structureLevel2 = 'Topic';
  fields.structureLevel3 = 'Subtopic';
  fields.structureLevel4 = '';
  fields.structureDetailedLevel3 = '';

  const makeTopic = (
    record: SyllabusSourceRecord
  ): Topic => {

    const nodeId = uuid();

    bindSyllabusNode(
      fields,
      nodeId,
      record,
      'Topic',
      syllabus
    );

    return {
      id: nodeId,
      title: syllabusRecordTitle(
        record,
        'Learning Topic'
      ),
      type: '',
      description: record.description || '',
      duration: '',
      source: '',
      file: '',
      completion: 'Manual acknowledgement',
      required:
        record.requirement === 'Optional'
          ? 'Optional'
          : 'Required',
      config: ''
    };
  };

  function descendants(
    parentId: string,
    unitTopics: SyllabusSourceRecord[]
  ): SyllabusSourceRecord[] {

    return unitTopics
      .filter(
        topic => topic.parentTopic === parentId
      )
      .flatMap(topic => [
        topic,
        ...descendants(topic.id, unitTopics)
      ]);
  }

  const chapters: Chapter[] = units.map(
    (unit, unitIndex) => {

      const chapterId = uuid();

      bindSyllabusNode(
        fields,
        chapterId,
        unit,
        'Unit',
        syllabus
      );

      const hours =
        syllabusNumber(unit.theoryHours) +
        syllabusNumber(unit.practicalHours) +
        syllabusNumber(unit.tutorialHours);

      fields[
        'syllabusUnitHours:' + chapterId
      ] = String(hours);

      const objectives =
        unit.objectives || unit.outcomes || '';

      fields[
        'syllabusUnitObjectives:' + chapterId
      ] = objectives;

      const unitTopics = topics.filter(
        topic => topic.unit === unit.id
      );

      const rootTopics = unitTopics.filter(
        topic => !topic.parentTopic
      );

      const lessons: Lesson[] = rootTopics.map(
        (record, topicIndex) => {

          const lessonId = uuid();

          bindSyllabusNode(
            fields,
            lessonId,
            record,
            'Topic',
            syllabus
          );

          const children = descendants(
            record.id,
            unitTopics
          );

          return {
            id: lessonId,
            title: syllabusRecordTitle(
              record,
              'Topic ' + (topicIndex + 1)
            ),
            topics: [
              makeTopic(record),
              ...children.map(makeTopic)
            ]
          };
        }
      );

      return {
        id: chapterId,
        title: syllabusRecordTitle(
          unit,
          'Unit ' + (unitIndex + 1)
        ),
        lessons
      };
    }
  );

  fields.syllabusHours = String(
    units.reduce(
      (total, unit) =>
        total +
        syllabusNumber(unit.theoryHours) +
        syllabusNumber(unit.practicalHours) +
        syllabusNumber(unit.tutorialHours),
      0
    )
  );

  return {
    draft: {
      ...draft,
      fields,
      chapters
    },
    selected: chapters[0]?.id
  };
}

// Returns the official syllabus reference
// associated with an existing structure node.

export function getSyllabusNodeReference(
  draft: Draft,
  nodeId: string
) {
  const recordId =
    draft.fields[syllabusNodeKey(nodeId)];

  if (!recordId) {
    return null;
  }

  return {
    recordId,
    recordType:
      draft.fields[syllabusNodeTypeKey(nodeId)] || '',
    version:
      draft.fields[syllabusNodeVersionKey(nodeId)] || '',
    syllabusId:
      draft.fields[syllabusNodeOwnerKey(nodeId)] || ''
  };
}

// A manually added content item without an official
// syllabus reference is supplementary content.

export function isSupplementaryContent(
  draft: Draft,
  nodeId: string
) {
  return Boolean(
    draft.fields.syllabusId &&
    !(() => {
      const ref = getSyllabusNodeReference(draft, nodeId);
      return ref && ref.syllabusId === draft.fields.syllabusId &&
        ref.version === draft.fields.syllabusVersion &&
        (ref.recordType === 'Unit' || ref.recordType === 'Topic');
    })()
  );
}

// Preliminary configuration-based coverage.
// Does not represent learner completion.

export function getSyllabusCoverage(
  draft: Draft,
  source: SyllabusStructureSource,
  isContentReady?: (topic: Topic) => boolean
): SyllabusCoverage {

  const syllabus = source.syllabus;

  if (
    draft.fields.syllabusId !== syllabus.id ||
    draft.fields.syllabusVersion !==
      (syllabus.version || '1')
  ) {
    throw Error(
      'The selected syllabus does not match ' +
      'the course source version.'
    );
  }

  const sourceTopics = source.topics.filter(
    topic => topic.syllabus === syllabus.id
  );
  if(new Set(sourceTopics.map(topic=>topic.id)).size!==sourceTopics.length){
    throw Error('Duplicate syllabus topic references were found.');
  }
  const officialTopicIds = new Set(sourceTopics.map(topic=>topic.id));

  const courseTopics = draft.chapters.flatMap(
    chapter =>
      chapter.lessons.flatMap(
        lesson => lesson.topics
      )
  );

  const configured = (topic: Topic) =>
    Boolean(
      topic.type &&
      (
        topic.source?.trim() ||
        topic.file?.trim() ||
        topic.document?.trim() ||
        topic.fileKey?.trim() ||
        topic.config?.trim()
      )
    );

  const ready = isContentReady || configured;

  const items: SyllabusCoverage['items'] =
    sourceTopics.map(record => {

      const linked = courseTopics.filter(topic => {

        const reference = getSyllabusNodeReference(
          draft,
          topic.id
        );

        return (
          reference?.recordId === record.id &&
          reference.recordType === 'Topic' &&
          reference.syllabusId === syllabus.id &&
          reference.version ===
            (syllabus.version || '1')
        );
      });

      const completed = linked.filter(ready);

      const status:
        'Covered' | 'Partial' | 'Pending' =

        linked.length > 0 &&
        completed.length === linked.length

          ? 'Covered'

          : completed.length > 0

            ? 'Partial'

            : 'Pending';

      return {
        id: record.id,
        title: syllabusRecordTitle(
          record,
          'Syllabus Topic'
        ),
        status,
        nodeIds: linked.map(topic => topic.id)
      };
    });

  const covered = items.filter(
    item => item.status === 'Covered'
  ).length;

  const partial = items.filter(
    item => item.status === 'Partial'
  ).length;

  const pending = items.filter(
    item => item.status === 'Pending'
  ).length;

  const supplementary = courseTopics.filter(
    topic => {
      const ref = getSyllabusNodeReference(draft, topic.id);
      return isSupplementaryContent(draft, topic.id) ||
        ref?.recordType !== 'Topic' || !officialTopicIds.has(ref.recordId);
    }
  ).length;

  return {
    total: items.length,
    covered,
    partial,
    pending,
    supplementary,
    percentage: items.length
      ? Math.round(
          covered / items.length * 100
        )
      : 0,
    items
  };
}