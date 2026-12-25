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
  return {...d,fields:next,chapters};
}
export function normalizeStructure(d:Draft,depth:number){return depth===4?rebuild(d,forest(d,depth),depth):d;}
export function subtreeIds(node:StructureNode):string[]{return [node.id,...node.children.flatMap(subtreeIds)];}
function fieldNode(key:string,ids:Set<string>){
  const parts=key.split(':');
  if(parts.length===2&&/^(syllabusUnitHours|syllabusUnitObjectives|labAim|labMethod|labExpected|labMaterials)$/.test(parts[0])&&ids.has(parts[1]))return 1;
  if(parts.length>=3&&ids.has(parts[1]))return 1;
  return -1;
}
function copyNode(node:StructureNode,sourceFields:Draft['fields'],destinationFields:Draft['fields'],mapping:Map<string,string>):StructureNode{
  const key=uuid();mapping.set(node.id,key);
  const ids=new Set([node.id]);
  for(const [field,value] of Object.entries(sourceFields)){
    const index=fieldNode(field,ids);if(index<0)continue;
    const parts=field.split(':');parts[index]=key;destinationFields[parts.join(':')]=value;
  }
  return {...node,id:key,topic:node.topic?{...node.topic,id:key}:undefined,children:node.children.map(c=>copyNode(c,sourceFields,destinationFields,mapping))};
}
export type StructureChange={draft:Draft; selected?:string; copiedTopics?:Map<string,string>};
function parentAccepts(tree:StructureNode[],depth:number,parent:string,kind:Kind){
  const order=kinds(depth),i=order.indexOf(kind);
  return i===0?parent===ROOT:i>0&&parent!==ROOT&&locate(tree,parent)?.node.kind===order[i-1];
}
// One shared destination resolver for drag indicators, drops and tests.
export type DropPosition='before'|'after'|'inside';
export function structureDropTarget(entries:TreeEntry[],depth:number,key:string,targetId:string,position:DropPosition):{parent:string;index?:number}|null{
  const source=entries.find(e=>e.node.id===key),target=entries.find(e=>e.node.id===targetId);
  if(!source||!target||source.node.id===targetId||subtreeIds(source.node).includes(targetId))return null;
  const order=kinds(depth);
  if(position==='inside')return order.indexOf(source.node.kind)===order.indexOf(target.node.kind)+1?{parent:targetId}:null;
  if(source.node.kind!==target.node.kind||source.level!==target.level)return null;
  const index=entries.filter(e=>e.parent===target.parent).findIndex(e=>e.node.id===targetId);
  return index<0?null:{parent:target.parent,index:index+(position==='after'?1:0)};
}
export function moveNode(d:Draft,depth:number,key:string,parent:string,index?:number):StructureChange{
  const tree=forest(d,depth),src=locate(tree,key),dest=targetList(tree,parent);
  if(!src||!dest||!parentAccepts(tree,depth,parent,src.node.kind)||subtreeIds(src.node).includes(parent))throw Error('Move to a compatible parent at the same hierarchy level.');
  if(index!==undefined&&!Number.isInteger(index))throw Error('Select a valid position.');
  let at=index===undefined?dest.length:Math.max(0,Math.min(index,dest.length));
  if(dest===src.siblings&&src.index<at)at--;
  if(dest===src.siblings&&src.index===at)return {draft:d,selected:key};
  src.siblings.splice(src.index,1);dest.splice(at,0,src.node);
  const next=rebuild(d,tree,depth);
  const originalChapters=new Map(d.chapters.map(c=>[c.id,c]));
  const originalLessons=new Map(d.chapters.flatMap(c=>c.lessons).map(l=>[l.id,l]));
  // Reordering should only change parent/order, not discard other stored node properties.
  next.chapters=next.chapters.map(c=>({...originalChapters.get(c.id),...c,lessons:c.lessons.map(l=>({...originalLessons.get(l.id),...l}))}));
  return {draft:next,selected:key};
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
