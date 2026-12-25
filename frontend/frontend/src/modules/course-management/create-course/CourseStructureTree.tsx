'use client';
import {useRef,useState,type DragEvent} from 'react';
import type {Draft} from './content';
import {ROOT,structureTree,flattenTree,kinds,subtreeIds,structureDropTarget,moveNode,duplicateNode,deleteNodes,addNode,importNode,type StructureChange,type TreeEntry,type Kind,type DropPosition} from './courseStructure';
import s from './CreateCourse.module.css';

type Source={id:string;label:string};
type Props={
  assessmentPreview?:Record<string,number>;
  draft:Draft;names:string[];selected:string;onSelect:(id:string)=>void;
  onChange:(change:StructureChange,message:string)=>void;onError:(message:string)=>void;
  onUndo:()=>void;onRedo:()=>void;canUndo:boolean;canRedo:boolean;disabled:boolean;
  sources:Source[];loadSource:(id:string)=>Promise<Draft>;
};
function Icon({name}:{name:'grip'|'folder'|'file'|'copy'|'trash'|'up'|'down'|'chevron'|'plus'}){
  const paths={grip:'M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01',folder:'M3 7V5h7l2 2h9v13H3z',file:'M5 3h9l5 5v13H5zM14 3v6h5M8 13h8M8 17h6',copy:'M8 8h12v13H8zM16 5V3H3v13h2',trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',up:'M12 20V4m-6 6 6-6 6 6',down:'M12 4v16m-6-6 6 6 6-6',chevron:'m9 5 7 7-7 7',plus:'M12 5v14M5 12h14'};
  return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name==='grip'?3:1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}
export default function CourseStructureTree(p:Props){
  const depth=p.names.length,order=kinds(depth),tree=structureTree(p.draft,depth),entries=flattenTree(tree);
  const selected=entries.find(x=>x.node.id===p.selected);
  const [collapsed,collapse]=useState<string[]>([]),[checked,check]=useState<string[]>([]),[bulk,setBulk]=useState(false),[manage,setManage]=useState(false);
  const [drop,showDrop]=useState<{id:string;position:DropPosition}|null>(null);
  const [dragId,setDragId]=useState('');
  const dragging=useRef<string>('');
  const endDrag=()=>{dragging.current='';setDragId('');showDrop(null);};
  const [reuse,setReuse]=useState(false),[sourceId,setSourceId]=useState(''),[source,setSource]=useState<Draft|null>(null),[sourceNode,setSourceNode]=useState(''),[busy,setBusy]=useState(false);
  const request=useRef(0);
  const disabled=p.disabled||busy;
  const previews=(key:string)=><>{Array.from({length:p.assessmentPreview?.[key]||0},(_,i)=><div className={s.treeAssessment} key={i}><Icon name="file"/> Assessment {i+1} <small>Preview</small></div>)}</>;
  const label=(e:TreeEntry)=>e.node.title.trim()||'Untitled '+p.names[e.level];
  const path=(e:TreeEntry)=>e.number+' · '+label(e);
  const selectedIndex=selected?entries.filter(x=>x.parent===selected.parent).findIndex(x=>x.node.id===selected.node.id):-1;
  const siblings=selected?entries.filter(x=>x.parent===selected.parent):[];
  const checkedIds=checked.filter(id=>entries.some(e=>e.node.id===id));
  const run=(fn:()=>StructureChange,message:string)=>{if(disabled)return;try{p.onChange(fn(),message)}catch(e){p.onError(e instanceof Error?e.message:'Unable to update structure.');}};
  const select=(id:string)=>{p.onSelect(id);requestAnimationFrame(()=>{const el=document.getElementById(id===ROOT?'structure-root-editor':'structure-node-'+id);if(el){for(let parent:HTMLElement|null=el;parent;parent=parent.parentElement){if(parent instanceof HTMLDetailsElement)parent.open=true;}const own=el.querySelector(':scope > details');if(own instanceof HTMLDetailsElement)own.open=true;}el?.scrollIntoView({behavior:'smooth',block:'start'});el?.focus({preventScroll:true});});};
  const remove=(ids:string[])=>{
    const unique=new Set<string>();entries.filter(e=>ids.includes(e.node.id)).forEach(e=>subtreeIds(e.node).forEach(id=>unique.add(id)));
    if(!unique.size||!window.confirm('Remove '+unique.size+' structure item(s), including nested content and node-specific details? Linked library files will not be deleted. Check any external resource dependencies before continuing.'))return;
    run(()=>deleteNodes(p.draft,depth,ids),'Structure items removed.');check([]);
  };
  const parents=(kind:Kind)=>{const level=order.indexOf(kind);return level===0?[{id:ROOT,label:'Course root'}]:entries.filter(e=>e.node.kind===order[level-1]).map(e=>({id:e.node.id,label:path(e)}));};
  const moveBy=(direction:-1|1)=>{if(!selected)return;const at=selectedIndex+(direction===1?2:-1);run(()=>moveNode(p.draft,depth,selected.node.id,selected.parent,at),'Item reordered.');};
  const moveToEdge=(last:boolean)=>{if(!selected)return;run(()=>moveNode(p.draft,depth,selected.node.id,selected.parent,last?siblings.length:0),'Item reordered.');};
  const dropIntent=(e:DragEvent<HTMLElement>,target:TreeEntry):DropPosition|null=>{
    const from=entries.find(x=>x.node.id===dragging.current);
    if(!from||disabled)return null;
    const rect=e.currentTarget.getBoundingClientRect();
    const position:DropPosition=from.node.kind===target.node.kind?(e.clientY<rect.top+rect.height/2?'before':'after'):'inside';
    return structureDropTarget(entries,depth,from.node.id,target.node.id,position)?position:null;
  };
  const acceptDrop=(e:DragEvent<HTMLElement>,target:TreeEntry)=>{
    const key=dragging.current,pos=dropIntent(e,target);
    if(!key)return; // Do not interfere with other drag-and-drop functionality.
    e.preventDefault();e.stopPropagation();endDrag();
    if(disabled||!pos)return;
    const destination=structureDropTarget(entries,depth,key,target.node.id,pos);
    if(!destination)return;
    if(destination.parent!==ROOT)collapse(old=>old.filter(v=>v!==destination.parent));
    run(()=>moveNode(p.draft,depth,key,destination.parent,destination.index),pos==='inside'?'Item moved.':'Item reordered.');
  };
  const render=(nodes:typeof tree,level=0,prefix='')=><ul className={s.treeList}>{nodes.map((node,i)=>{
    const entry=entries.find(e=>e.node.id===node.id)!,number=prefix+(i+1),open=!collapsed.includes(node.id),hasChildren=order.indexOf(node.kind)<depth-1;
    const active=p.selected===node.id;return <li key={node.id}>
      <div className={s.treeRow} data-selected={active} data-dragging={dragId===node.id||undefined} data-drop={drop?.id===node.id?drop.position:undefined}
        onDragOver={e=>{const pos=dropIntent(e,entry);if(!disabled&&pos){e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect='move';showDrop(old=>old?.id===node.id&&old.position===pos?old:{id:node.id,position:pos});}else showDrop(null);}}
        onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))showDrop(old=>old?.id===node.id?null:old);}}
        onDrop={e=>acceptDrop(e,entry)}>
        {bulk?<input type="checkbox" aria-label={'Select '+label(entry)} checked={checkedIds.includes(node.id)} onChange={e=>check(old=>e.target.checked?[...old,node.id]:old.filter(k=>k!==node.id))}/>:<button type="button" className={s.treeGrip} disabled={disabled} draggable={!disabled} title="Drag to reorder, or click for move controls" aria-label={'Move '+label(entry)} onClick={()=>{if(!disabled){p.onSelect(node.id);setManage(true)}}} onDragStart={e=>{if(disabled){e.preventDefault();return;}dragging.current=node.id;setDragId(node.id);showDrop(null);e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('application/x-neurolxp-structure-node',node.id);}} onDragEnd={endDrag}><Icon name="grip"/></button>}
        {hasChildren?<button type="button" className={s.treeExpand} aria-label={(open?'Collapse ':'Expand ')+label(entry)} aria-expanded={open} onClick={()=>collapse(old=>open?[...old,node.id]:old.filter(k=>k!==node.id))}><span data-open={open}><Icon name="chevron"/></span></button>:<span className={s.treeSpacer}/>}
        <button type="button" className={s.treeSelect} aria-pressed={active} title={label(entry)} onClick={()=>select(node.id)}><Icon name={hasChildren?'folder':'file'}/><span><small>{p.names[level]} {i+1}</small><strong>{label(entry)}</strong></span></button>
      </div>
      {hasChildren&&open&&<>{node.children.length?render(node.children,level+1,number+'.'):<p className={s.treeEmpty}>No {p.names[level+1]?.toLowerCase()} yet</p>}</>}
      {open&&previews(node.id)}
    </li>;
  })}</ul>;
  const load=async(id:string)=>{const seq=++request.current;setSourceId(id);setSource(null);setSourceNode('');setBusy(!!id);if(!id)return;try{const value=await p.loadSource(id);if(seq===request.current)setSource(value);}catch(e){if(seq===request.current)p.onError(e instanceof Error?e.message:'Existing course is unavailable.');}finally{if(seq===request.current)setBusy(false);}};
  const sourceEntries=source?flattenTree(structureTree(source,depth)):[];
  const sourceEntry=sourceEntries.find(e=>e.node.id===sourceNode);
  const sourceDestinations=sourceEntry?parents(sourceEntry.node.kind):[];
  const [destination,setDestination]=useState('');
  const importDest=sourceDestinations.some(x=>x.id===destination)?destination:sourceDestinations.find(x=>x.id===p.selected)?.id||sourceDestinations[0]?.id||'';
  const addParent=selected?(selected.level<depth-1?selected.node.id:selected.parent):ROOT;
  const addLabel=selected?p.names[Math.min(selected.level+1,depth-1)]:p.names[0];
  return <aside className={s.structureTree} aria-label="Course structure reference">
    <div className={s.treeHeading}><h3>Structure Tree</h3><span>{entries.length} items</span></div>
    <div className={s.treeToolbar}><button type="button" onClick={()=>collapse([])}>Expand all</button><button type="button" onClick={()=>collapse(entries.filter(e=>e.level<depth-1).map(e=>e.node.id))}>Collapse all</button></div>
    <div className={s.treeRoot} data-selected={p.selected===ROOT}><button type="button" onClick={()=>select(ROOT)}><Icon name="folder"/><span>{p.draft.fields.name||'Untitled Course'}</span></button></div>
    <div className={s.treeScroll}>{tree.length?render(tree):<p className={s.treeEmpty}>Add the first {p.names[0]?.toLowerCase()}.</p>}</div>
    <button type="button" className={s.treeManage} aria-expanded={manage} onClick={()=>{setManage(!manage);if(manage){setBulk(false);check([])}}}>Manage structure <Icon name="chevron"/></button>{manage&&<div className={s.treeCommand}>
      <strong>{selected?label(selected):'Course root'}</strong><div className={s.treeToolbar}><button type="button" aria-pressed={bulk} onClick={()=>{setBulk(!bulk);check([])}}>{bulk?'Done':'Select multiple'}</button></div>
      <div className={s.treeToolbar}><button type="button" disabled={disabled} onClick={()=>{collapse(old=>old.filter(x=>x!==addParent));run(()=>addNode(p.draft,depth,addParent,p.names),'Item added.')}}><Icon name="plus"/> Add {addLabel}</button>
        <button type="button" disabled={disabled||!selected} onClick={()=>selected&&run(()=>duplicateNode(p.draft,depth,selected.node.id),'Item duplicated.')}><Icon name="copy"/> Duplicate</button>
      </div>
      {selected&&<><div className={s.treeToolbar}><button type="button" disabled={disabled||selectedIndex<=0} onClick={()=>moveToEdge(false)} title="Move to first position">First</button><button type="button" disabled={disabled||selectedIndex>=siblings.length-1} onClick={()=>moveToEdge(true)} title="Move to last position">Last</button></div><div className={s.treeToolbar}><button type="button" disabled={disabled||selectedIndex<=0} onClick={()=>moveBy(-1)}><Icon name="up"/> Up</button><button type="button" disabled={disabled||selectedIndex>=siblings.length-1} onClick={()=>moveBy(1)}><Icon name="down"/> Down</button>
        <button type="button" className={s.treeDanger} disabled={disabled} onClick={()=>remove([selected.node.id])}><Icon name="trash"/> Delete</button></div>
        {selected.level>0&&<label>Move to<select value={selected.parent} disabled={disabled} onChange={e=>{const parent=e.target.value;collapse(old=>old.filter(x=>x!==parent));run(()=>moveNode(p.draft,depth,selected.node.id,parent),'Item moved.')}}>{parents(selected.node.kind).map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label>}
      </>}
      {bulk&&<button type="button" className={s.treeDanger} disabled={disabled||!checkedIds.length} onClick={()=>remove(checkedIds)}>Delete selected ({checkedIds.length})</button>}
      <div className={s.treeToolbar}><button type="button" disabled={disabled||!p.canUndo} onClick={p.onUndo}>Undo</button><button type="button" disabled={disabled||!p.canRedo} onClick={p.onRedo}>Redo</button></div>
      <small>Drag a handle above or below an item, or onto a compatible parent. Click a handle for move controls. Changes apply to this draft; undo is available until another field edit or draft save.</small>
    </div>}
    {manage&&p.sources.length>0&&<div className={s.treeReuse}><button type="button" aria-expanded={reuse} disabled={p.disabled} onClick={()=>setReuse(!reuse)}>{reuse?'Hide existing courses':'Reuse from existing course'}</button>{reuse&&<>
      <label>Source course<select value={sourceId} disabled={disabled} onChange={e=>void load(e.target.value)}><option value="">Select course</option>{p.sources.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
      {busy&&<p role="status">Loading saved structure…</p>}{source&&<><label>Content to copy<select value={sourceNode} onChange={e=>{setSourceNode(e.target.value);setDestination('')}}><option value="">Select item and nested content</option>{sourceEntries.map(e=><option key={e.node.id} value={e.node.id}>{path(e)}</option>)}</select></label>
      {sourceEntry&&<label>Copy into<select value={importDest} onChange={e=>setDestination(e.target.value)}>{sourceDestinations.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label>}
      <button type="button" disabled={disabled||!sourceEntry||!importDest} onClick={()=>{if(!source||!sourceEntry||!importDest)return;collapse(old=>old.filter(x=>x!==importDest));run(()=>importNode(p.draft,depth,source,sourceEntry.node.id,importDest),'Existing content copied into this draft.')}}>Copy selected item</button><small>Only compatible templates and structures can be copied. Source course stays unchanged.</small></>}
    </>}</div>}
  </aside>;
}
