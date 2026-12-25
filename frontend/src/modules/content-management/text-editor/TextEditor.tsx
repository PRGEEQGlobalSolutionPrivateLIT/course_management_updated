"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode, type PointerEvent as ReactPointerEvent } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { Extension, Mark, Node as TiptapNode, type JSONContent } from "@tiptap/core";
import { Plugin, TextSelection, NodeSelection } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { DOMParser as ProseMirrorDOMParser, type DOMOutputSpec, type Node as PMNode } from "@tiptap/pm/model";
import StarterKit from "@tiptap/starter-kit";
import { TextStyleKit } from "@tiptap/extension-text-style";
import TextAlign from "@tiptap/extension-text-align";
import Highlight from "@tiptap/extension-highlight";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import Image from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import DOMPurify from "dompurify";
import { marked } from "marked";
import { Slice } from "@tiptap/pm/model";
import { DynamicMapNode, MapDialog, parseMap, type MapConfig } from "./DynamicMap";
import { storeEditorRecovery, readEditorRecovery, removeEditorRecovery } from "../../course-management/create-course/learningDocument";
import { hasProductCards, ProductCardNode, productDefaults, parseProduct, productUrl, productImage } from "./ProductCard";
import styles from "./TextEditor.module.css";
import {
  ArrowLeft, Undo2, Redo2, CloudOff, Save, Share2, BadgeCheck, Maximize2, Minimize2, Bookmark, Volume2, VolumeX, ZoomIn, ZoomOut, Tablet, Smartphone, Rows2, GraduationCap, Building2, School, Landmark, HandHeart, Award, Rocket, Blocks, PenLine,
  Scissors, SquareX, ChevronDown, Paintbrush, PanelsTopLeft, Bold, Italic, Underline, Strikethrough,
  Subscript as SubIcon, Superscript as SuperIcon, Baseline, Highlighter, Eraser,
  RemoveFormatting, Trash2, AlignLeft, AlignCenter, AlignRight, AlignJustify,
  ArrowDownAZ, List, ListOrdered, ListTree, WrapText, IndentIncrease, IndentDecrease,
  ListChecks, ArrowUpDown, Pilcrow, PaintBucket, Globe, Search, X, Link2, ImagePlus,
  Table2, FileText, Download, Upload, Printer, Code2, Minus, Plus,
  FilePlus, FolderOpen, History, Pencil, Copy, Archive, BookOpen, MessageSquare, Database, Calculator, PlaySquare, MousePointer2, ClipboardCheck, Wrench, GitBranch, Palette, Sparkles, Stamp, Square, SlidersHorizontal, LayoutGrid, RotateCcw, RectangleHorizontal, Expand, Hash, Columns2, PanelTop, PanelBottom, CalendarClock, Network, Library, Quote, ListMinus, Users, UserRound, SpellCheck, FlaskConical, Route, Monitor, Languages, Target, Lightbulb, CircleHelp, CheckCheck, type LucideIcon,
} from "lucide-react";

// Reusable editor; styles are scoped by TextEditor.module.css.
type EditorMetadata={pageStyle:CSSProperties;watermark:string;headerText:string;footerText:string;pageNumber:string;pageSettings:Record<string,string>;sources:string[];localNotes:string[]};
export type TextEditorValue = { title: string; document: JSONContent; html: string; metadata?:EditorMetadata; markdown?:string; richHtml?:string };
export type TextEditorProps = {
  documentId?: string;
  initialTitle?: string;
  initialContent?: JSONContent | string;
  initialImportFile?: File;
  initialMarkdown?: string;
  markdownMode?: boolean;
  richHtmlMode?: boolean;
  initialRichHtml?: string;
  onChange?: (value: TextEditorValue) => void;
  onSave?: (value: TextEditorValue) => void | Promise<void>;
  onConfirm?: (value: TextEditorValue, pdf?: Blob) => void | Promise<void>;
  generatePdfOnConfirm?: boolean;
  onBack?: () => void;
  academicContext?: AiEditorContext & { institutionName?:string; syllabusTitle?:string; syllabusVersion?:string };
  courseOutcomes?: CourseOutcomeOption[];
  onAI?: (request:{group:string;option:string;selection:string;value:TextEditorValue})=>Promise<string>;
  onAction?: (request:{tab:string;group:string;option:string;value:TextEditorValue})=>void|Promise<void>;
};

type StyleField = {key:string;label:string;type?:"color"|"number"|"select"|"text";options?:string[];min?:number;max?:number};
type StyleForm = {title:string;fields:StyleField[];values:Record<string,string>;apply:(v:Record<string,string>)=>void;preview?:(v:Record<string,string>)=>PagePreset|undefined;documentPreview?:(v:Record<string,string>)=>string;applyLabel?:string};
type ParagraphPreset = {font:string;size:string;color:string;alignment:string;spacing:string;lineHeight:string;bold:string;italic:string};
type PagePreset = {name:string;style:CSSProperties;watermark:string;accent:string;hover:string};
const STYLE_KEYS: (keyof CSSProperties)[] = ["backgroundColor","color","borderStyle","borderColor","borderWidth","boxShadow","opacity"];
const STYLE_ROLES=["Normal","Title","Subtitle","Heading 1","Heading 2","Heading 3","Heading 4","Heading 5","Heading 6"];
const DEFAULT_PARAGRAPH:ParagraphPreset={font:"Georgia",size:"16",color:"#374151",alignment:"left",spacing:"12",lineHeight:"1.6",bold:"No",italic:"No"};

type ViewMode = "Edit" | "Split" | "Preview";

// Proofreading decorations are transient: they never become document formatting.
type ProofIssue={from:number;to:number;text:string;replacement:string;kind:"spelling"|"grammar"};
const COMMON_TYPOS:Record<string,string>={studnets:"students",lerning:"learning",mathematcs:"mathematics",leson:"lesson",importent:"important",diferent:"different",teh:"the",recieve:"receive",seperate:"separate",definately:"definitely",acommodate:"accommodate",occured:"occurred",becuase:"because",adress:"address",enviroment:"environment",grammer:"grammar",funcationality:"functionality",acheive:"achieve",untill:"until",writting:"writing",realy:"really",wich:"which",thier:"their",freind:"friend",exmaple:"example",neccessary:"necessary",sucess:"success",begining:"beginning",knowlege:"knowledge",beleive:"believe",tomorow:"tomorrow",langauge:"language",sentance:"sentence",speling:"spelling",mispelled:"misspelled",comming:"coming",allignment:"alignment"};
function proofIssues(doc:PMNode):ProofIssue[]{
 const result:ProofIssue[]=[];
 doc.descendants((node,pos)=>{
  if(!node.isTextblock||node.type.name==="codeBlock")return;
  // Inline atoms use one placeholder, preserving ProseMirror offsets.
  const text=node.textBetween(0,node.content.size,"","\ufffc");
  const add=(start:number,raw:string,replacement:string,kind:ProofIssue["kind"])=>{if(!raw||raw===replacement)return;const from=pos+1+start;const to=from+raw.length;if(result.some(x=>x.from<to&&x.to>from))return;result.push({from,to,text:raw,replacement,kind});};
  for(const m of text.matchAll(/\b[A-Za-z]+\b/g)){const replacement=Object.prototype.hasOwnProperty.call(COMMON_TYPOS,m[0].toLowerCase())?COMMON_TYPOS[m[0].toLowerCase()]:undefined;if(replacement)add(m.index!,m[0],m[0]===m[0].toUpperCase()?replacement.toUpperCase():/^[A-Z]/.test(m[0])?replacement[0].toUpperCase()+replacement.slice(1):replacement,"spelling");}
  for(const m of text.matchAll(/\b(the|a|an|is|are|was|were|and|or|to|of|in|they|we|you|should|have|has|had|can|will|must)\s+\1\b/gi))add(m.index!,m[0],m[1],"grammar");
  for(const m of text.matchAll(/\b(?:he|she|it)\s+(?:go|have|do|are|were)\b/gi)){const [subject,verb]=m[0].split(/\s+/);const fixes:Record<string,string>={go:"goes",have:"has",do:"does",are:"is",were:"was"};add(m.index!,m[0],subject+" "+fixes[verb.toLowerCase()],"grammar");}
  for(const m of text.matchAll(/(?:^|[.!?]\s+)([a-z])/g)){if(node.type.name!=="paragraph")continue;const i=m.index!+m[0].length-1;add(i,m[1],m[1].toUpperCase(),"grammar");}
  return false;
 });return result.sort((a,b)=>a.from-b.from);
}
const EmptyEditorHint=Extension.create({name:"nlxEmptyEditorHint",addProseMirrorPlugins(){return [new Plugin({props:{decorations(state){const first=state.doc.firstChild;if(state.doc.childCount!==1||!first||first.type.name!=="paragraph"||first.content.size!==0)return DecorationSet.empty;return DecorationSet.create(state.doc,[Decoration.node(0,first.nodeSize,{class:"nlx-empty-editor", "data-placeholder":"Start here"})]);}}})];}});

const LiveProofreading=Extension.create({name:"nlxpLiveProofreading",addProseMirrorPlugins(){const build=(doc:PMNode)=>DecorationSet.create(doc,proofIssues(doc).map(x=>Decoration.inline(x.from,x.to,{class:x.kind==="spelling"?"nlx-proof-spelling":"nlx-proof-grammar",title:"Suggested: "+x.replacement})));return [new Plugin<DecorationSet>({state:{init:(_,state)=>build(state.doc),apply:(tr,old)=>tr.docChanged?build(tr.doc):old},props:{decorations(state){return this.getState(state);}}})];}});

const TABS = ["File", "Editors", "Insert", "Style", "Page", "Source", "Test", "Reports", "View", "AI Hub", "User Guide"] as const;
type Tab = (typeof TABS)[number];
type ContextTarget = {kind:string; pos:number; type:string};
function contextualTarget(node:PMNode,pos:number):ContextTarget|null {
  const type=node.type.name;
  const names:Record<string,string>={image:"Picture Format",table:"Table Design",nlxpMedia:node.attrs.kind==="audio"?"Audio Format":"Video Format",nlxpEquation:"Equation Design",codeBlock:"Code Format",nlxpAcademicBlock:"Report Design",nlxpSmartArt:"SmartArt Format",blockquote:"Callout Format",nlxpDynamicMap:"Map Settings",nlxpProductCard:"Card Design",nlxpReferenceBlock:String(node.attrs.kind||"Reference")+" Tools",nlxpPageBreak:"Page Break"};
  if(type==="nlxpActivity"){const a=activityData(node.attrs.payload);return {kind:(a?.kind||"Activity")+" Design",pos,type};}
  return names[type]?{kind:names[type],pos,type}:null;
}


type RibbonItem = [string, LucideIcon, string[]];
type RibbonRows = RibbonItem[][][];
const HF_LAYOUTS = ["Blank", "Left aligned", "Centered", "Right aligned", "Three columns", "Accent line", "Document title", "Date", "Page number", "Title and page number"] as const;
function hfSample(layout:string,kind:string){
  const samples:Record<string,string>={"Blank":"","Three columns":"{title} | {date} | {page}","Document title":"{title}","Date":"{date}","Page number":"{page}","Title and page number":"{title} | | {page}"};
  return samples[layout]??(kind==="Header"?"{title}":"{page}");
}
function hfText(text:string,title:string,page:number){return text.replace(/\{title\}/g,()=>title).replace(/\{page\}/g,String(page)).replace(/\{date\}/g,()=>new Date().toLocaleDateString());}
function hfStyle(layout:string,kind:string):CSSProperties {
  return {textAlign:layout==="Left aligned"||layout==="Document title"?"left":layout==="Right aligned"||layout==="Date"||layout==="Page number"?"right":"center",fontSize:13,padding:"8px 0",whiteSpace:"pre-wrap",overflowWrap:"anywhere",borderBottom:kind==="Header"&&layout==="Accent line"?"1px solid currentColor":"none",borderTop:kind==="Footer"&&layout==="Accent line"?"1px solid currentColor":"none"};
}
function HeaderFooterContent({text,title,number,layout,kind}:{text:string;title:string;number:number;layout:string;kind:string}){
  if(!text)return null;
  return <div className="nlx-page-meta" style={hfStyle(layout,kind)}>{layout==="Three columns"||layout==="Title and page number"?<div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:8}}>{text.split("|").slice(0,3).map((v,i)=><span key={i} style={{textAlign:i===0?"left":i===2?"right":"center"}}>{hfText(v.trim(),title,number)}</span>)}</div>:hfText(text,title,number)}</div>;
}
// Header/footer content is edited independently of the TipTap body.
function EditableHeaderFooter({text,title,number,layout,kind,onChange}:{text:string;title:string;number:number;layout:string;kind:"Header"|"Footer";onChange:(value:string)=>void}){
  const [editing,setEditing]=useState(false);
  const [draft,setDraft]=useState<string[]>([]);
  const original=useRef<string[]>([]);
  const initialDisplay=useRef<string[]>([]);
  const active=useRef(false);
  const multi=layout==="Three columns"||layout==="Title and page number";
  const parts=multi?text.split("|").slice(0,3).map(v=>v.trim()):[text];
  if(multi)while(parts.length<3)parts.push("");
  function start(){if(active.current)return;original.current=parts;initialDisplay.current=parts.map(v=>hfText(v,title,number));setDraft(initialDisplay.current);active.current=true;setEditing(true);}
  function finish(){if(!active.current)return;active.current=false;setEditing(false);}
  function cancel(){if(!active.current)return;active.current=false;onChange(multi?original.current.join(" | "):original.current[0]);setEditing(false);}
  function update(index:number,value:string){
    const next=[...draft];next[index]=multi?value.replace(/\|/g," "):value;setDraft(next);
    const saved=next.map((v,i)=>v===initialDisplay.current[i]?original.current[i]:v);
    onChange(multi?saved.join(" | "):saved[0]);
  }
  const boundary=<div className="nlx-hf-boundary" aria-hidden="true"><span>{kind}</span></div>;
  if(!editing)return <div className="nlx-hf-edit-target" data-kind={kind} role="button" tabIndex={0} aria-label={"Edit "+kind.toLowerCase()} title={"Double-click to edit "+kind.toLowerCase()} onDoubleClick={start} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();start();}}}>
    {text?<HeaderFooterContent text={text} title={title} number={number} layout={layout} kind={kind}/>:<span className="nlx-hf-placeholder">Double-click to edit {kind.toLowerCase()}</span>}
  </div>;
  return <div className="nlx-hf-inline" data-kind={kind} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))finish();}} onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();finish();}}}>
    {kind==="Footer"&&boundary}
    <div className="nlx-hf-inline-fields" style={{...hfStyle(layout,kind),gridTemplateColumns:multi?"repeat(3,minmax(0,1fr))":"minmax(0,1fr)"}}>
      {draft.map((part,i)=><input key={i} autoFocus={i===0} aria-label={multi?kind+" "+["left","centre","right"][i]:kind+" text"} value={part} style={{textAlign:multi?(["left","center","right"] as const)[i]:hfStyle(layout,kind).textAlign}} onChange={e=>update(i,e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.nativeEvent.isComposing){e.preventDefault();finish();}}}/>) }
    </div>
    {kind==="Header"&&boundary}
    <div className="nlx-hf-close-row"><button type="button" onClick={cancel}>Cancel</button><button type="button" onClick={finish}>Close Header and Footer</button></div>
  </div>;
}
const TOC_LAYOUTS=["Classic","Modern","Compact","Numbered","Formal","Manual","Unit and topics","Unit, topic and number","Table format 1","Table format 2","Table format 3"] as const;
function tocTableColumns(layout:string):string[]{return layout==="Table format 1"?["Unit","Topic"]:layout==="Table format 2"?["No.","Unit","Topic"]:layout==="Table format 3"?["Unit","Topic","Page"]:[];}
function tocUnits(rows:TocRow[]){let unit=0;let topic=0;return rows.map((r,i)=>{if(r.level===1||!unit){unit++;topic=0;}else topic++;return {row:r,unit:String(unit),number:topic?`${unit}.${topic}`:String(unit),topic:r.label,page:r.page||"",index:i};});}
type TocRow={label:string;level:number;target:string;page?:string};
type TocConfig={layout:string;title:string;depth:number;rows:TocRow[]};
function TocGallery({initial,onApply,onClose}:{initial:TocConfig;onApply:(v:TocConfig)=>void;onClose:()=>void}){
 const [v,setV]=useState(initial);const [error,setError]=useState("");
 const rows=v.rows.filter(r=>r.level<=v.depth);
 const sample=[{label:"Introduction",level:1,target:""},{label:"Learning objectives",level:2,target:""},{label:"Core concepts",level:1,target:""}];
 const preview=(layout:string,items:TocRow[],title:string)=><div className="nlx-toc-paper" data-layout={layout}><strong>{title}</strong>{tocTableColumns(layout).length?<table><thead><tr>{tocTableColumns(layout).map(c=><th key={c}>{c}</th>)}</tr></thead><tbody>{tocUnits(items).map(x=><tr key={x.index}>{tocTableColumns(layout).map(c=><td key={c}>{c==="Unit"?x.unit:c==="No."?x.number:c==="Page"?x.page||"—":x.topic}</td>)}</tr>)}</tbody></table>:items.map((r,i)=><div key={i} className="nlx-toc-preview-row" style={{paddingLeft:(layout==="Compact"?0:(r.level-1)*12)}}><span>{layout==="Numbered"?`${i+1}. `:layout==="Unit and topics"||layout==="Unit, topic and number"?(r.level===1?"Unit "+tocUnits(items)[i].unit+": ":layout==="Unit, topic and number"?tocUnits(items)[i].number+" ":""):""}{r.label}</span>{layout==="Classic"||layout==="Formal"?<i/>:null}</div>)}</div>;
 return <div className="nlx-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><section className="nlx-dialog nlx-toc-gallery" role="dialog" aria-modal="true" aria-label="Table of contents"><div className="nlx-dialog-heading"><h2>Table of contents</h2><Tool label="Close" action={onClose}><X/></Tool></div><div className="nlx-toc-grid">{TOC_LAYOUTS.map(layout=><button type="button" key={layout} className="nlx-toc-choice" aria-pressed={v.layout===layout} onClick={()=>setV(o=>({...o,layout,rows:layout==="Manual"&&!o.rows.length?sample:o.rows}))}>{preview(layout,sample,"Contents")}<span>{layout}</span></button>)}</div><div className="nlx-toc-settings"><label>Title<input value={v.title} onChange={e=>setV(o=>({...o,title:e.target.value}))}/></label><label>Heading levels<StyleSelect label="Heading levels" value={String(v.depth)} options={["1","2","3","4","5","6"]} onChange={x=>setV(o=>({...o,depth:Number(x)}))}/></label></div><h3>Edit entries</h3><div className="nlx-toc-entries">{v.rows.map((r,i)=><div key={i} className={`nlx-toc-entry ${v.layout==="Table format 3"?"nlx-toc-page-entry":""}`}><input aria-label={`Entry ${i+1}`} value={r.label} onChange={e=>setV(o=>({...o,rows:o.rows.map((x,j)=>j===i?{...x,label:e.target.value}:x)}))}/><StyleSelect label="Level" value={String(r.level)} options={["1","2","3","4","5","6"]} onChange={x=>setV(o=>({...o,rows:o.rows.map((r,j)=>j===i?{...r,level:Number(x)}:r)}))}/>{v.layout==="Table format 3"&&<input aria-label="Page number" placeholder="Page" value={r.page||""} onChange={e=>setV(o=>({...o,rows:o.rows.map((x,j)=>j===i?{...x,page:e.target.value}:x)}))}/>}<Tool label="Remove entry" action={()=>setV(o=>({...o,rows:o.rows.filter((_,j)=>j!==i)}))}><Trash2/></Tool></div>)}</div><button type="button" className="nlx-tool nlx-text-tool" onClick={()=>setV(o=>({...o,rows:[...o.rows,{label:"New entry",level:1,target:""}]}))}>Add entry</button><h3>Preview</h3>{preview(v.layout,rows,v.title)}{error&&<p role="alert">{error}</p>}<div className="nlx-dialog-actions"><button type="button" className="nlx-tool nlx-text-tool" onClick={onClose}>Cancel</button><button type="button" className="nlx-tool nlx-text-tool" onClick={()=>{try{if(!v.title.trim()||!rows.length||rows.some(r=>!r.label.trim()))throw new Error("Enter a title and non-empty entries.");onApply(v);}catch(e){setError(e instanceof Error?e.message:"Unable to apply contents.");}}}>Apply</button></div></section></div>;
}
const RIBBONS: Partial<Record<Tab, RibbonRows>> = {
 File: [
  [[["New",FilePlus,["Document","From Template"]],["Open",FolderOpen,["Recent","Browse","Continue Last Draft","Recover Unsaved Changes"]],["Save",Save,["Save","Save As","Autosave Status"]],["Reuse",Copy,["Duplicate","Copy Content"]]],[["Template",PanelsTopLeft,["Browse Templates","Course Template","Lesson Template","TOC Template","Research Template","Project Template","Report Template","Assignment Template","Lab Template","Syllabus Template","Case Study Template","Lesson Plan Template","Unit Plan Template","Assessment Blueprint Template","Rubric Template","CLO Table Template","Weekly Plan Template","Reading List Template","Approval Note Template","Syllabus – Unit-wise","Syllabus – Module-wise","Syllabus – Chapter-wise","Syllabus – Topic-wise","Syllabus – Custom","Apply","Save as Template","Manage Templates"]],["Versions",History,["History","Create Checkpoint","Compare Versions","Original Source"]],["Rename",Pencil,["Rename Document"]]]],
  [[["Import",Download,["DOCX","PDF","TXT","HTML","Markdown"]],["Export",Upload,["DOCX","PDF","TXT","HTML"]],["Print",Printer,["Print","Print Preview"]]],[["Archive",Archive,[]],["Delete",Trash2,["Move to Trash","View Deleted Items","Restore Archived Content"]]]]
 ],
 Insert: [
  [[['Cover Page',FileText,['Title page','Academic cover']],['Blank Page',FilePlus,['Insert']]],[['Tables',Table2,["Insert Table","Update Table","Merge Cells","Split Cell","Add Row Above","Add Row Below","Delete Row","Add Column Left","Add Column Right","Delete Column","Header Row","Header Column","Column Width","Delete Table","Paste Spreadsheet Data","Import CSV Table"]]]],
  [[['Images',ImagePlus,["Upload","Gallery","Alternative Text","Replace","Resize","Align Left","Align Center","Align Right","Crop","Wrap Text Left","Wrap Text Right","Rotate Left 90°","Rotate Right 90°","Rotate 180°"]],['Shapes',Square,['Rectangle','Circle','Triangle','Arrow']]],[['Icons',Award,[]],['Screenshot',Monitor,['Upload screenshot']]]],
  [[['Comments',MessageSquare,[]]]],
  [],
  ...([
  [[ ["Basics",BookOpen,["Text","Heading","Quote","Divider","Learning Objectives","Introduction","Prerequisites","Study Time","Lesson Summary","Definition","Key Takeaways"]],["Table",Table2,["Insert Table","Update Table","Merge Cells","Split Cell","Add Row Above","Add Row Below","Delete Row","Add Column Left","Add Column Right","Delete Column","Header Row","Header Column","Column Width","Delete Table","Paste Spreadsheet Data","Import CSV Table"]],["Callouts",MessageSquare,["Info","Tip","Note","Warning","Caution","Best Practice","Example","Worked Example","Analogy","Explanation","Common Misconception"]],["Data",Database,["Chart","Infographic","Edit Chart / Infographic","Dynamic Map","Edit Dynamic Map","Remove Dynamic Map","Insert Product Card","Edit Product Card","Remove Product Card"]] ],[ ["Images",ImagePlus,["Upload","Gallery","Alternative Text","Replace","Resize","Align Left","Align Center","Align Right","Crop","Wrap Text Left","Wrap Text Right","Rotate Left 90°","Rotate Right 90°","Rotate 180°"]],["Code",Code2,["Code Block","Inline Code","Edit Code"]],["Math",Calculator,["Equation","Symbols","Edit Equation"]] ]],
  [[ ["Resources",PlaySquare,["Audio","Video","Embed","Web Link","Email","File Link","PDF","Word","PowerPoint","Edit Media Link","Align Left","Align Center","Align Right","Resize Frame"]],["Interactive",MousePointer2,["Accordion","Tabs","Flip Cards","Edit Interactive"]],["Quiz",ClipboardCheck,["Multiple Choice","True/False","Matching","Edit Quiz"]] ],[ ["Practice",Wrench,["Exercise","Reflection","Discussion","Task","Edit Practice"]],["Scenarios",GitBranch,["Case Study","Decision","Branching","Edit Scenario"]],["Tasks",ClipboardCheck,["Assignment","Submission","Edit Task"]] ]]
 ] as RibbonRows).map(group=>group.map(row=>row.filter(([label])=>label!=="Table"&&label!=="Images")))
 ],
 Style: [
  [[ ["Themes",Palette,["Light","Dark","Custom"]],["Effects",Sparkles,["Shadow","Opacity","Hover","Glow","Outline","Letter Spacing","Underline Style","Small Caps","Clear Effects"]] ],[ ["Watermark",Stamp,["Add","Edit","Remove"]] ]],
  [[ ["Custom Style",SlidersHorizontal,["Create","Apply","Edit","Save"]],["Presets",LayoutGrid,["Apply","Save","Manage"]] ],[ ["Style mapping",Network,["Map","Apply","Reset"]],["Reset Style",RotateCcw,["Reset Current","Reset All","Reset Appearance"]] ]],
  [[["Signature Line",PenLine,["Basic Signature","Name and Date Signature","Approval Signature","Faculty Approval Signature","Digital Signature","Initials Signature"]],["SmartArt",Network,[]],["Quick Parts",Blocks,["Insert Current Date","Insert Document Title","Insert Institution Name","Insert Course Name","Insert Course Code","Insert Note Block","Insert Instruction Block"]]],[["Hyperlink",Link2,[]],["Bookmark",Bookmark,["Add","Go To","Delete"]],["Cross Reference",Link2,["Insert","Update","Update All","Remove"]]]]
 ],
 Page: [
  [[ ["Orientation",RectangleHorizontal,["Portrait","Landscape"]],["Page Size",Expand,["A4","A3","A5","A6","A2","A1","A0","Letter","Legal","Tabloid","Executive","Custom"]],["Page Number",Hash,["Top","Bottom","Hide"]],["Margins",Square,["Normal","Narrow","Wide","Custom"]] ],[ ["Columns",Columns2,["One","Two","Three"]],["Page Break",ArrowUpDown,["Insert","Remove"]],["Header",PanelTop,[]],["Footer",PanelBottom,[]] ]],
  [[ ["Structure",Network,["Sections","Outline","Order","Breaks"]],["Layout",LayoutGrid,["Single","Continuous","Page"]] ]]
 ],
 Source: [
  [[ ["Markdown",Code2,["Edit Markdown Source","Import Markdown","Preview Markdown","Export Markdown","Convert to Rich Text"]],["Rich HTML5",Code2,["Edit HTML Source","Import HTML","Preview HTML","Export HTML","Convert to Rich Text"]] ]],
  [[ ["Table Content",List,["Insert","Edit","Update","Remove"]],["Citation",Quote,["Insert","Edit","Remove"]],["Manage Source",Library,["Add","Edit","Delete"]],["Bibliography",BookOpen,["Insert","Update","Remove"]] ],[ ["Note",Columns2,["Footnote","Endnote","Edit","Remove"]],["Reference Check",Columns2,["Missing","Unused"]],["Index",ListMinus,["Mark","Insert","Update","Remove"]] ]],
  [[ ["Caption",FileText,["Add","Edit","Remove","Figure","Table","Image"]],["Cross Reference",Link2,["Insert","Update","Update All","Remove"]] ],[ ["Glossary",BookOpen,["Add","Edit","Remove"]],["Attribution",CalendarClock,["Add","Edit","Remove"]] ]]
 ],
 Test: [
  [[ ["Spell",SpellCheck,["Spelling","Grammar","Suggestions"]],["Track",FilePlus,["View Changes","Track Changes","Accept","Reject"]] ],[ ["Access",Users,["Alt Text","Contrast"]],["Structure",Network,["Headings","Duplicates"]] ]],
  [[ ["Quiz",ClipboardCheck,["Answers","Feedback","Scoring"]],["Align",Network,["Objectives","Difficulty","Coverage"]],["Test",FlaskConical,["Run","Check","Reset"]],["Flow",Route,["Previous","Next","Conditions"]] ],[ ["Complete",BadgeCheck,["Rules","Status","Reset"]],["Import",Download,["Check","Fix"]] ]],
  [[["Zoom",ZoomIn,["Zoom In","Zoom Out","Reset"]]]]
 ],
 Reports: [
  [[["Academic",GraduationCap,[]],["University",Landmark,[]]],[["College",School,[]],["School",BookOpen,[]]]],
  [[["Government",Landmark,[]],["NGO",HandHeart,[]]],[["Corporate",Building2,[]]]],
  [[["Skill Academy",Wrench,[]]],[["Bootcamp",Rocket,[]]]],
  [[["Research Paper",Search,[]],["Publishing",Library,[]],["Certificate",Award,[]]],[["Report",FileText,[]],["Minimal",FileText,[]]]]
 ],
 View: [
  [[ ["Panels",Columns2,["Properties","Media","Vertical Split","Horizontal Split"]] ],[ ["Device",Monitor,["Desktop","Tablet","Mobile"]] ]],
  [[ ["Languages",Languages,["Select","Translate","RTL"]],["Speech",Volume2,["Read Aloud","Stop Speech"]] ]]
 ],
 "AI Hub": [
  [[ ["Plan",ListChecks,["Outline","Modules","Sequence"]],["Goals",Target,["Create","Edit","Map"]],["Draft",FileText,["Write","Expand","Summarise"]],["Examples",Lightbulb,["Examples","Case Study","Scenarios"]] ],[ ["Practice",Pencil,["Exercise","Reflection","Discussion"]],["Questions",CircleHelp,["Generate","Answer Key","Explanation"]],["Feedback",MessageSquare,["Comments","Rubric","Suggestions"]],["Code",Code2,["Explain","Format","Test"]] ]],
  [[ ["Languages",Languages,["Translate","Simplify","Rephrase"]],["Access",Users,["Alt Text","Link Text","Readability"]],["Convert",Share2,["Text to Table","Notes to Lesson","Summary"]] ],[ ["Edit",Pencil,["Rewrite","Shorten","Improve"]],["Check",Search,["Grammar","Clarity","Repetition"]],["Sources",BookOpen,["Search","Add","Cite"]],["Apply",CheckCheck,["Preview","Insert","Replace"]] ]]
 ]
};
const GUIDE_TOPICS = [
  {name:"Text and styles",description:"Fonts, sizes, headings and Find and Replace",tab:"Editors",color:"#2d4cc8",tools:["Font family","Font size","Formatting","Text color","Highlight","Alignment","Lists","Paragraph spacing","Headings","Clear formatting","Find and Replace"]},
  {name:"File",description:"Create, save, share and manage documents",tab:"File",color:"#dc1748",tools:["New","Open","Save","Template","Versions","Rename","Reuse","Import","Export","Print","Archive","Delete"]},
  {name:"Insert",description:"Add tables, media, quizzes and more",tab:"Insert",color:"#800080",tools:["Basics","Table","Callouts","Data","Images","Code","Math","Resources","Interactive","Quiz","Practice","Scenarios","Tasks"]},
  {name:"Design",description:"Themes, text effects and reusable styles",tab:"Style",color:"#2a7308",tools:["Themes","Effects","Custom Style","Presets","Watermark","Style mapping","Reset Style","Signature Line","SmartArt","Quick Parts","Hyperlink","Bookmark","Cross Reference"]},
  {name:"Page layout",description:"Page size, margins, columns and structure",tab:"Page",color:"#756000",tools:["Orientation","Page Size","Page Number","Margins","Structure","Layout","Columns","Page Break","Header","Footer","Table of Contents"]},
  {name:"References",description:"Citations, captions, index and glossary",tab:"Source",color:"#bd5500",tools:["Table Content","Citation","Manage Source","Bibliography","Caption","Cross Reference","Note","Reference Check","Index","Glossary","Attribution"]},
  {name:"Review and testing",description:"Track changes and document validation",tab:"Test",color:"#007d7d",tools:["Track","Spell","Quiz","Access","Structure","Test","Flow","Complete","Import","Align","Zoom"]},
  {name:"Academic designs",description:"Apply editable LMS document designs",tab:"Reports",color:"#304F80",tools:["Academic","University","College","School","Government","NGO","Corporate","Skill Academy","Bootcamp","Research Paper","Publishing","Certificate","Professional","Minimal"]},
  {name:"Course tools",description:"Lessons, goals, practice and feedback",tab:"View",color:"#bd2230",tools:["Panels","Languages","Device","Speech","Plan","Goals","Draft","Examples","Access","Convert","Practice","Questions","Feedback","Code","Edit","Check","Sources","Apply"]}
] as const;
const GUIDE_HELP: Record<string,string> = {
  "Effects":"Select text in Edit or Split mode, then choose a text effect. Clear Effects removes only those effects, not other formatting.",
  "Save":"Save your current document as a local draft, or use Save As to keep a separate copy.",
  "Page Number":"Sets up page numbering for your document. Choose Top, Bottom or Hide. Page layout numbers explicit page-break sheets; Word export uses automatic page fields. Automatic overflow pagination follows the selected paper size, orientation and margins in Page layout.",
  "Quiz":"Adds quiz authoring options to your lesson. Multiple Choice, True/False and Matching are available in the menu; local learner-preview answer checking is available. Recorded scores and attempts require Assessment integration.",
  "Find and Replace":"Search your document for text, then replace one match or all matches. Use Match case for exact capitalization.",
  "New":"Create a blank document or start from a saved local template. Save your existing draft first.",
  "Open":"Open a recent local document or browse supported files.",
  "Import":"Choose a local file. Word is converted into editable content with common paragraph formatting; PDF extraction does not retain exact layout.",
  "Export":"Download HTML, TXT, PDF or Word. PDF preserves rendered formatting; Word retains common paragraph and character formatting. Complex layouts may differ."
};


const GUIDE_TOPIC_ICONS: Record<string, LucideIcon> = {
  "Text and styles": Baseline,
  "File": FolderOpen,
  "Insert": Blocks,
  "Design": Palette,
  "Page layout": LayoutGrid,
  "References": Library,
  "Review and testing": CheckCheck,
  "Academic designs": GraduationCap,
  "Course tools": Rocket,
};

const GUIDE_START_CARDS = [
  { title: "Open or create", description: "File › New or Open", action: "New", icon: FilePlus, tone: "guideStartBlue" },
  { title: "Write and style", description: "Use headings and the font tools", action: "Headings", icon: PenLine, tone: "guideStartPurple" },
  { title: "Review and confirm", description: "Test › Check, then Save and Confirm", action: "Test", icon: BadgeCheck, tone: "guideStartGreen" },
] as const;

const FONTS = ["Source Serif", "Segoe UI", "Arial", "Georgia", "Times New Roman", "Verdana", "Courier New"];
const EDITOR_FONTS = [...FONTS, "Calibri", "Cambria", "Aptos", "Arial Black", "Tahoma", "Trebuchet MS", "Helvetica", "Garamond", "Palatino Linotype", "Book Antiqua", "Century Gothic", "Consolas", "Lucida Console", "Comic Sans MS", "Impact", "Inter", "Roboto", "Open Sans", "Lato", "Montserrat", "Poppins", "Noto Sans", "Noto Serif"];
const SIZES = [10, 11, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 48, 60, 72];

const EDUCATION_TEMPLATES = [{"title": "Course Template", "sections": ["Course overview", "Learning outcomes", "Prerequisites", "Module outline", "Assessment strategy", "Learning resources"]}, {"title": "Lesson Template", "sections": ["Lesson overview", "Learning objectives", "Introduction", "Core concepts", "Worked example", "Practice activity", "Summary", "Knowledge check"]}, {"title": "TOC Template", "sections": ["Introduction", "Chapter 1: Background", "Chapter 2: Core concepts", "Chapter 3: Applications", "Conclusion", "References"]}, {"title": "Research Template", "sections": ["Abstract", "Introduction", "Literature review", "Research questions", "Methodology", "Results", "Discussion", "Conclusion", "References"]}, {"title": "Project Template", "sections": ["Project overview", "Objectives", "Scope", "Deliverables", "Methodology", "Timeline", "Resources", "Evaluation"]}, {"title": "Report Template", "sections": ["Executive summary", "Introduction", "Findings", "Analysis", "Recommendations", "Conclusion", "References"]}, {"title": "Assignment Template", "sections": ["Instructions", "Learning outcomes", "Tasks", "Submission requirements", "Assessment criteria"]}, {"title": "Lab Template", "sections": ["Aim", "Materials", "Safety precautions", "Procedure", "Observations", "Results", "Conclusion"]}, {"title": "Syllabus Template", "sections": ["Course information", "Learning outcomes", "Weekly schedule", "Assessment", "Policies", "Reading list"]}, {"title": "Case Study Template", "sections": ["Background", "Problem statement", "Evidence", "Analysis", "Alternatives", "Recommendations"]}, {"title": "Lesson Plan Template", "sections": ["Learning objectives", "Materials", "Teaching activities", "Assessment", "Differentiation", "Reflection"]}];
type CourseOutcomeOption = {
  id: string;
  code: string;
  title?: string;
};
type AiEditorContext = {
  tenantType?: string;
  courseTitle?: string;
  courseCode?: string;
  programmeName?: string;
  semester?: string;
  subjectArea?: string;
  level?: string;
  audience?: string;
};

type AcademicTemplateType =
  | 'course_overview'
  | 'unit_plan'
  | 'lesson_plan'
  | 'assessment_blueprint'
  | 'rubric'
  | 'clo_table'
  | 'weekly_plan'
  | 'lab_record'
  | 'reading_list'
  | 'approval_note'
  | 'syllabus_unit_wise'
  | 'syllabus_module_wise'
  | 'syllabus_chapter_wise'
  | 'syllabus_topic_wise'
  | 'syllabus_custom';
type SignatureLineTemplateType =
  | 'basicSignature'
  | 'nameDateSignature'
  | 'approvalSignature'
  | 'facultyApprovalSignature'
  | 'digitalSignature'
  | 'initialsSignature';

type SignaturePromptField = {
  key: string;
  label: string;
  defaultValue: string;
  placeholder: string;
};

type SignaturePromptConfig = {
  templateType: SignatureLineTemplateType;
  title: string;
  description: string;
  fields: SignaturePromptField[];
};
type SmartArtTemplateType =
  | 'basicBlockList'
  | 'verticalBulletList'
  | 'pictureList'
  | 'process'
  | 'chevronProcess'
  | 'cycle'
  | 'hierarchy'
  | 'relationship'
  | 'matrix'
  | 'pyramid'
  | 'pictureCaptionList';
type SyllabusStructureType =
  | ''
  | 'unit_wise'
  | 'module_wise'
  | 'chapter_wise'
  | 'topic_wise'
  | 'custom';
type SyllabusSectionPayload = {
  section_type: string;
  section_number: string;
  display_number: string;
  section_title: string;
  content_text: string;
  hours: string;
  section_order: number;
  parent_section_id: null;
  custom_fields_json: Record<string, unknown>;
};
function getSyllabusTemplateLabels(structureType: SyllabusStructureType) {
  switch (structureType) {
    case 'unit_wise':
      return {
        sectionType: 'unit',
        sectionLabel: 'Unit',
        numberLabel: 'Unit No.',
        titleLabel: 'Unit Title',
        contentLabel: 'Topics / Subtopics',
        hoursLabel: 'Hours',
        tableTitle: 'Unit-wise Syllabus',
      };

    case 'module_wise':
      return {
        sectionType: 'module',
        sectionLabel: 'Module',
        numberLabel: 'Module No.',
        titleLabel: 'Module Title',
        contentLabel: 'Topics / Subtopics',
        hoursLabel: 'Hours',
        tableTitle: 'Module-wise Syllabus',
      };

    case 'chapter_wise':
      return {
        sectionType: 'chapter',
        sectionLabel: 'Chapter',
        numberLabel: 'Chapter No.',
        titleLabel: 'Chapter Title',
        contentLabel: 'Topics / Subtopics',
        hoursLabel: 'Hours',
        tableTitle: 'Chapter-wise Syllabus',
      };

    case 'topic_wise':
      return {
        sectionType: 'topic',
        sectionLabel: 'Topic',
        numberLabel: 'Topic No.',
        titleLabel: 'Topic Title',
        contentLabel: 'Description / Subtopics',
        hoursLabel: 'Hours',
        tableTitle: 'Topic-wise Syllabus',
      };

    case 'custom':
    default:
      return {
        sectionType: 'section',
        sectionLabel: 'Section',
        numberLabel: 'Section No.',
        titleLabel: 'Section Title',
        contentLabel: 'Content / Subtopics',
        hoursLabel: 'Hours',
        tableTitle: 'Custom Syllabus',
      };
  }
}
function buildSyllabusTemplateRows(
  structureType: SyllabusStructureType
): SyllabusSectionPayload[] {
  const labels = getSyllabusTemplateLabels(structureType || 'custom');

  const defaultRows = [
    {
      title: 'Foundational Concepts',
      content:
        'Enter introductory concepts, definitions, prerequisites, and overview topics.',
      hours: '0',
    },
    {
      title: 'Core Concepts',
      content:
        'Enter core syllabus topics, principles, methods, and important subtopics.',
      hours: '0',
    },
    {
      title: 'Applied Concepts',
      content:
        'Enter application-oriented topics, examples, practice areas, and use cases.',
      hours: '0',
    },
    {
      title: 'Advanced Topics',
      content:
        'Enter advanced topics, extensions, tools, frameworks, or deeper concepts.',
      hours: '0',
    },
    {
      title: 'Practice / Project / Revision',
      content:
        'Enter practice work, mini project, revision topics, or final learning activities.',
      hours: '0',
    },
  ];

  return defaultRows.map((row, index) => {
    const sectionNumber = String(index + 1);

    return {
      section_type: labels.sectionType,
      section_number: sectionNumber,
      display_number: `${labels.sectionLabel} ${sectionNumber}`,
      section_title: row.title,
      content_text: row.content,
      hours: row.hours,
      section_order: index + 1,
      parent_section_id: null,
      custom_fields_json: {},
    };
  });
}

function buildSyllabusDraftTableTemplate(
  structureType: SyllabusStructureType,
  context?: AiEditorContext,
  syllabusTitle?: string,
  syllabusVersion?: string
) {
  const normalizedStructureType = structureType || 'custom';
  const labels = getSyllabusTemplateLabels(normalizedStructureType);
  const rows = buildSyllabusTemplateRows(normalizedStructureType);
  const courseTitle = context?.courseTitle || '[Course Title]';
  const courseCode = context?.courseCode || '[Course Code]';
  const programmeName = context?.programmeName || '[Programme]';
  const semester = context?.semester || '[Semester]';

  const rowsHtml = rows
    .map((row) => {
      return `
        <tr data-syllabus-section-row="true">
          <td>${escapeHtml(row.display_number)}</td>
          <td>${escapeHtml(row.section_title)}</td>
          <td>${escapeHtml(row.content_text)}</td>
          <td>${escapeHtml(row.hours)}</td>
        </tr>
      `;
    })
    .join('');

  return `
    <h2>${escapeHtml(syllabusTitle || labels.tableTitle)}</h2>
    <p><strong>Syllabus Version:</strong> ${escapeHtml(syllabusVersion || 'v1.0')}</p>
    <p><strong>Course Title:</strong> ${escapeHtml(courseTitle)}</p>
    <p><strong>Course Code:</strong> ${escapeHtml(courseCode)}</p>
    <p><strong>Programme:</strong> ${escapeHtml(programmeName)}</p>
    <p><strong>Semester:</strong> ${escapeHtml(semester)}</p>

    <h3>${escapeHtml(labels.tableTitle)}</h3>

    <table data-syllabus-template-table="true" data-syllabus-structure-type="${escapeHtml(normalizedStructureType)}">
      <tbody>
        <tr>
          <th>${escapeHtml(labels.numberLabel)}</th>
          <th>${escapeHtml(labels.titleLabel)}</th>
          <th>${escapeHtml(labels.contentLabel)}</th>
          <th>${escapeHtml(labels.hoursLabel)}</th>
        </tr>
        ${rowsHtml}
      </tbody>
    </table>

    <p><strong>Instructions:</strong> Edit the table cells. Add or delete rows if required. Keep the same four columns so the syllabus can be saved correctly.</p>
  `;
}
function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}
function buildAcademicTemplate(
  type: AcademicTemplateType,
  context?: AiEditorContext,
  courseOutcomes: CourseOutcomeOption[] = []
) {
  const courseTitle = context?.courseTitle || '[Course Title]';
  const courseCode = context?.courseCode || '[Course Code]';
  const programmeName = context?.programmeName || '[Programme]';
  const semester = context?.semester || '[Semester]';

  const outcomeRows =
    courseOutcomes.length > 0
      ? courseOutcomes
          .map((co) => {
            return `<tr><td>${escapeHtml(co.code)}</td><td>${escapeHtml(
              co.title || 'Outcome statement'
            )}</td><td>Unit / Topic</td><td>Assessment Method</td></tr>`;
          })
          .join('')
      : `
        <tr><td>CO1</td><td>Describe the core concepts of the course.</td><td>Unit 1</td><td>Quiz / Assignment</td></tr>
        <tr><td>CO2</td><td>Apply the concepts to solve academic or practical problems.</td><td>Unit 2</td><td>Project / Practical</td></tr>
      `;

  const templates: Record<AcademicTemplateType, string> = {
    course_overview: `
      <h2>Course Overview</h2>
      <p><strong>Course Title:</strong> ${escapeHtml(courseTitle)}</p>
      <p><strong>Course Code:</strong> ${escapeHtml(courseCode)}</p>
      <p><strong>Programme:</strong> ${escapeHtml(programmeName)}</p>
      <p><strong>Semester:</strong> ${escapeHtml(semester)}</p>
      <h3>Course Description</h3>
      <p>Write a concise academic description of the course, its scope, and its relevance to the programme.</p>
      <h3>Course Objectives</h3>
      <ul>
        <li>Introduce the core concepts and terminology of the subject.</li>
        <li>Develop analytical, practical, and problem-solving skills.</li>
        <li>Connect the course content with programme outcomes and employability skills.</li>
      </ul>
    `,
    syllabus_unit_wise: buildSyllabusDraftTableTemplate(
      'unit_wise',
      context
    ),
    syllabus_module_wise: buildSyllabusDraftTableTemplate(
      'module_wise',
      context
    ),
    syllabus_chapter_wise: buildSyllabusDraftTableTemplate(
      'chapter_wise',
      context
    ),
    syllabus_topic_wise: buildSyllabusDraftTableTemplate(
      'topic_wise',
      context
    ),
    syllabus_custom: buildSyllabusDraftTableTemplate(
      'custom',
      context
    ),
    unit_plan: `
      <h2>Unit Plan</h2>
      <table>
        <tbody>
          <tr>
            <th>Unit</th>
            <th>Title</th>
            <th>Topics / Subtopics</th>
            <th>Hours</th>
            <th>Mapped COs</th>
          </tr>
          <tr>
            <td>Unit 1</td>
            <td>Introduction</td>
            <td>Core concepts, definitions, and foundations</td>
            <td>6</td>
            <td>CO1</td>
          </tr>
          <tr>
            <td>Unit 2</td>
            <td>Application</td>
            <td>Applied concepts, examples, and practice</td>
            <td>8</td>
            <td>CO2</td>
          </tr>
        </tbody>
      </table>
    `,
    lesson_plan: `
      <h2>Lesson Plan</h2>
      <p><strong>Lesson Title:</strong> [Enter title]</p>
      <p><strong>Duration:</strong> [Enter duration]</p>
      <p><strong>Learning Outcome:</strong> [Mapped CLO / CO]</p>
      <h3>Teaching-Learning Activities</h3>
      <ol>
        <li>Opening discussion / recap.</li>
        <li>Concept explanation with examples.</li>
        <li>Guided activity or practice task.</li>
        <li>Formative assessment and reflection.</li>
      </ol>
      <h3>Resources</h3>
      <p>Textbook, digital resources, lab material, case study, or worksheet.</p>
    `,
    assessment_blueprint: `
      <h2>Assessment Blueprint</h2>
      <table>
        <tbody>
          <tr>
            <th>Assessment Type</th>
            <th>Mapped COs</th>
            <th>Bloom Level</th>
            <th>Weightage</th>
            <th>Evidence</th>
          </tr>
          <tr>
            <td>Quiz</td>
            <td>CO1</td>
            <td>Remember / Understand</td>
            <td>10%</td>
            <td>Question paper / LMS record</td>
          </tr>
          <tr>
            <td>Assignment</td>
            <td>CO2</td>
            <td>Apply / Analyze</td>
            <td>20%</td>
            <td>Submission / Rubric</td>
          </tr>
          <tr>
            <td>Project / Practical</td>
            <td>CO3</td>
            <td>Create / Evaluate</td>
            <td>30%</td>
            <td>Report / Viva / Demo</td>
          </tr>
        </tbody>
      </table>
    `,
    rubric: `
      <h2>Evaluation Rubric</h2>
      <table>
        <tbody>
          <tr>
            <th>Criterion</th>
            <th>Excellent</th>
            <th>Good</th>
            <th>Satisfactory</th>
            <th>Needs Improvement</th>
          </tr>
          <tr>
            <td>Conceptual Understanding</td>
            <td>Clear, accurate, and complete</td>
            <td>Mostly accurate</td>
            <td>Basic understanding</td>
            <td>Limited understanding</td>
          </tr>
          <tr>
            <td>Application</td>
            <td>Applies concepts independently</td>
            <td>Applies with minor gaps</td>
            <td>Applies with support</td>
            <td>Unable to apply correctly</td>
          </tr>
          <tr>
            <td>Communication</td>
            <td>Well-organized and professional</td>
            <td>Clear with minor issues</td>
            <td>Acceptable clarity</td>
            <td>Unclear or incomplete</td>
          </tr>
        </tbody>
      </table>
    `,
    clo_table: `
      <h2>Course Learning Outcome Mapping</h2>
      <table>
        <tbody>
          <tr>
            <th>CO Code</th>
            <th>Outcome Statement</th>
            <th>Mapped Unit / Topic</th>
            <th>Assessment Method</th>
          </tr>
          ${outcomeRows}
        </tbody>
      </table>
    `,
    weekly_plan: `
      <h2>Weekly Teaching Plan</h2>
      <table>
        <tbody>
          <tr>
            <th>Week</th>
            <th>Topic</th>
            <th>Teaching Method</th>
            <th>Activity / Assessment</th>
            <th>Mapped CO</th>
          </tr>
          <tr>
            <td>Week 1</td>
            <td>Introduction and foundations</td>
            <td>Lecture / Discussion</td>
            <td>Diagnostic quiz</td>
            <td>CO1</td>
          </tr>
          <tr>
            <td>Week 2</td>
            <td>Core concept development</td>
            <td>Lecture / Demonstration</td>
            <td>Worksheet</td>
            <td>CO1, CO2</td>
          </tr>
          <tr>
            <td>Week 3</td>
            <td>Application and practice</td>
            <td>Activity / Lab</td>
            <td>Assignment</td>
            <td>CO2</td>
          </tr>
        </tbody>
      </table>
    `,
    lab_record: `
      <h2>Lab / Practical Record</h2>
      <p><strong>Experiment Title:</strong> [Enter experiment title]</p>
      <p><strong>Objective:</strong> [Enter objective]</p>
      <p><strong>Tools / Software Required:</strong> [Enter tools]</p>
      <h3>Procedure</h3>
      <ol>
        <li>Set up the required environment or materials.</li>
        <li>Perform the experiment steps.</li>
        <li>Record observations and outputs.</li>
        <li>Analyze the result and submit the report.</li>
      </ol>
      <h3>Expected Outcome</h3>
      <p>Students will be able to demonstrate the selected practical competency.</p>
    `,
    reading_list: `
      <h2>Recommended Reading List</h2>
      <h3>Prescribed Textbook</h3>
      <p>[Author]. [Title]. [Publisher], [Year].</p>
      <h3>Reference Books</h3>
      <ol>
        <li>[Author]. [Title]. [Publisher], [Year].</li>
        <li>[Author]. [Title]. [Publisher], [Year].</li>
      </ol>
      <h3>Digital Resources</h3>
      <ul>
        <li>Official documentation / standards</li>
        <li>Open educational resources</li>
        <li>Institutional LMS material</li>
      </ul>
    `,
    approval_note: `
      <h2>Academic Approval Note</h2>
      <p><strong>Course:</strong> ${escapeHtml(courseTitle)} (${escapeHtml(courseCode)})</p>
      <p><strong>Programme:</strong> ${escapeHtml(programmeName)}</p>
      <p><strong>Semester:</strong> ${escapeHtml(semester)}</p>
      <h3>Review Summary</h3>
      <p>The syllabus has been reviewed for academic alignment, outcome mapping, assessment coverage, and institutional requirements.</p>
      <h3>Approval Remarks</h3>
      <p>[Enter approval or revision remarks]</p>
    `,
  };

  return templates[type];
}

function legacyAcademicDesign(
    theme:
      | 'academic'
      | 'university'
      | 'college'
      | 'school'
      | 'government'
      | 'ngo'
      | 'corporate'
      | 'skillAcademy'
      | 'bootcamp'
      | 'research'
      | 'publishing'
      | 'certificate'
      | 'report'
      | 'minimal'
  ) {
    const pageBaseStyle =
      'max-width:794px;margin:0 auto 28px;padding:46px 54px;min-height:960px;border:1px solid #d1d5db;background:#ffffff;color:#111827;font-family:Segoe UI, Arial, sans-serif;line-height:1.55;box-sizing:border-box;';
    const coverTitleStyle =
      'margin:0;text-align:center;font-size:28px;line-height:1.25;font-weight:800;letter-spacing:.02em;color:#174f84;text-transform:uppercase;';
    const subTitleStyle =
      'margin:8px 0 0;text-align:center;font-size:14px;font-weight:700;color:#4b5563;letter-spacing:.04em;text-transform:uppercase;';
    const sectionTitleStyle =
      'margin:28px 0 10px;font-size:18px;line-height:1.3;font-weight:800;color:#174f84;border-bottom:2px solid #10ab7c;padding-bottom:6px;';
    const labelCellStyle =
      'width:34%;padding:9px 12px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:800;color:#2a354f;vertical-align:top;';
    const valueCellStyle =
      'padding:9px 12px;border:1px solid #cbd5e1;color:#111827;vertical-align:top;';
    const tableStyle =
      'width:100%;border-collapse:collapse;margin:18px 0;font-size:13px;line-height:1.45;';
    const signatureGridStyle =
      'display:grid;grid-template-columns:repeat(3,1fr);gap:18px;margin-top:46px;text-align:center;font-size:13px;';
    const signatureLineStyle =
      'border-top:1px solid #111827;padding-top:8px;font-weight:700;color:#2a354f;';

    const metadataRows = (rows: [string, string][]) =>
      `<table style="${tableStyle}"><tbody>${rows
        .map(
          ([label, value]) =>
            `<tr><td style="${labelCellStyle}">${label}</td><td style="${valueCellStyle}">${value}</td></tr>`
        )
        .join('')}</tbody></table>`;

    const signatureBlock = (labels: string[]) =>
      `<div style="${signatureGridStyle}">${labels
        .map((label) => `<div style="${signatureLineStyle}">${label}</div>`)
        .join('')}</div>`;

    const section = (title: string, body: string) =>
      `<h2 style="${sectionTitleStyle}">${title}</h2>${body}`;

    const coverHeader = (title: string, subtitle: string) => `
      <div style="text-align:center;margin:0 0 42px;">
        <div style="width:86px;height:86px;margin:0 auto 18px;border:2px dashed #94a3b8;border-radius:14px;display:flex;align-items:center;justify-content:center;color:#64748b;font-size:12px;font-weight:800;">LOGO</div>
        <h1 style="${coverTitleStyle}">${title}</h1>
        <p style="${subTitleStyle}">${subtitle}</p>
      </div>
    `;

    const templates: Record<typeof theme, string> = {
      academic: `
        <div style="${pageBaseStyle}">
          ${coverHeader('Academic Assignment', 'Editable LMS Academic Document')}
          ${metadataRows([
            ['Institution', '[Institution / College / University Name]'],
            ['Department', '[Department Name]'],
            ['Course Code', '[Course Code]'],
            ['Course Title', '[Course Title]'],
            ['Submitted By', '[Student Name]'],
            ['Register / Roll Number', '[Register Number]'],
            ['Submitted To', '[Faculty Name]'],
            ['Semester / Batch', '[Semester / Batch]'],
            ['Academic Year', '[Academic Year]'],
          ])}
          ${section('Assignment Title', '<p style="margin:0 0 12px;">[Type the assignment title here.]</p>')}
          ${section('Introduction', '<p style="margin:0 0 12px;text-align:justify;">[Write the introduction here.]</p>')}
          ${section('Main Content', '<p style="margin:0 0 12px;text-align:justify;">[Write the main answer or explanation here.]</p>')}
          ${section('Conclusion', '<p style="margin:0 0 12px;text-align:justify;">[Write the conclusion here.]</p>')}
          ${section('References', '<ol style="margin:0 0 0 22px;"><li>[Reference 1]</li><li>[Reference 2]</li></ol>')}
        </div>
      `,
      university: `
        <div style="${pageBaseStyle}">
          ${coverHeader('University Report', 'School / Faculty / Department Template')}
          ${metadataRows([
            ['University', '[University Name]'],
            ['School / Faculty', '[School / Faculty Name]'],
            ['Department', '[Department Name]'],
            ['Programme', '[Programme Name]'],
            ['Course', '[Course Name]'],
            ['Credits', '[Credits]'],
            ['Semester', '[Semester]'],
            ['Prepared By', '[Name]'],
          ])}
          ${section('Course / Programme Context', '<p style="text-align:justify;">[Describe the university course or programme context.]</p>')}
          ${section('Learning Objectives', '<ul><li>[Objective 1]</li><li>[Objective 2]</li><li>[Objective 3]</li></ul>')}
          ${section('Assessment / Evaluation Plan', metadataRows([
            ['Assessment Type', '[Assignment / Quiz / Project / Exam]'],
            ['Weightage', '[%]'],
            ['Submission Mode', '[Online / Offline]'],
          ]))}
          ${signatureBlock(['Prepared By', 'Reviewed By', 'Approved By'])}
        </div>
      `,
      college: `
        <div style="${pageBaseStyle}">
          ${coverHeader('College Academic Document', 'Department / Course / Batch Template')}
          ${metadataRows([
            ['College', '[College Name]'],
            ['Department', '[Department Name]'],
            ['Course', '[Course Name]'],
            ['Subject', '[Subject Name]'],
            ['Faculty', '[Faculty Name]'],
            ['Section', '[Section]'],
            ['Batch', '[Batch]'],
            ['Academic Year', '[Academic Year]'],
          ])}
          ${section('Topic', '<p>[Enter topic title.]</p>')}
          ${section('Content', '<p style="text-align:justify;">[Enter editable content here.]</p>')}
          ${section('Outcome Mapping', metadataRows([
            ['CO / CLO', '[Course Outcome]'],
            ['Bloom Level', '[Remember / Understand / Apply / Analyze / Evaluate / Create]'],
            ['Marks / Weightage', '[Marks]'],
          ]))}
          ${signatureBlock(['Student', 'Faculty', 'Coordinator'])}
        </div>
      `,
      school: `
        <div style="${pageBaseStyle}">
          ${coverHeader('School Worksheet', 'Classroom Learning Template')}
          ${metadataRows([
            ['School', '[School Name]'],
            ['Class', '[Class]'],
            ['Section', '[Section]'],
            ['Subject', '[Subject]'],
            ['Teacher', '[Teacher Name]'],
            ['Student Name', '[Student Name]'],
            ['Roll Number', '[Roll Number]'],
            ['Date', '[Date]'],
          ])}
          ${section('Learning Goal', '<p>[What the student should learn.]</p>')}
          ${section('Instructions', '<ol><li>Read each question carefully.</li><li>Write clear answers in the space provided.</li></ol>')}
          ${section('Questions', '<p>1. [Question]</p><p>2. [Question]</p><p>3. [Question]</p>')}
          ${signatureBlock(['Student Signature', 'Teacher Signature', 'Parent Signature'])}
        </div>
      `,
      government: `
        <div style="${pageBaseStyle}">
          <div style="text-align:center;border-bottom:3px double #111827;padding-bottom:18px;margin-bottom:24px;">
            <h1 style="${coverTitleStyle}">Government / Department Name</h1>
            <p style="${subTitleStyle}">Official Circular / Order / Notice</p>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:20px;font-size:13px;">
            <p style="margin:0;"><strong>Ref No.:</strong> [Reference Number]</p>
            <p style="margin:0;text-align:right;"><strong>Date:</strong> [Date]</p>
            <p style="margin:0;"><strong>File No.:</strong> [File Number]</p>
            <p style="margin:0;text-align:right;"><strong>Office:</strong> [Office Name]</p>
          </div>
          ${section('Subject', '<p style="font-weight:700;">[Enter subject line here.]</p>')}
          ${section('Background', '<p style="text-align:justify;">[Enter background note.]</p>')}
          ${section('Order / Instruction', '<ol><li>[Instruction 1]</li><li>[Instruction 2]</li><li>[Instruction 3]</li></ol>')}
          ${section('Compliance Requirement', '<p>[Enter compliance requirement and timeline.]</p>')}
          ${section('Distribution List', '<p>[Departments / Officers / Stakeholders]</p>')}
          <div style="margin-top:54px;text-align:right;">
            <p style="margin:0 0 46px;font-weight:700;">Authorized Signatory</p>
            <p style="margin:0;"><strong>Name:</strong> [Name]</p>
            <p style="margin:0;"><strong>Designation:</strong> [Designation]</p>
            <p style="margin:0;"><strong>Seal:</strong> [Seal]</p>
          </div>
        </div>
      `,
      ngo: `
        <div style="${pageBaseStyle}">
          ${coverHeader('NGO Project Report', 'Impact / Beneficiary / Donor Reporting Template')}
          ${metadataRows([
            ['Organization', '[NGO / Trust Name]'],
            ['Project', '[Project Name]'],
            ['Donor / CSR Partner', '[Donor Name]'],
            ['Reporting Period', '[Month / Quarter / Year]'],
            ['Location', '[Location]'],
            ['Coordinator', '[Coordinator Name]'],
            ['Beneficiary Group', '[Beneficiary Category]'],
            ['Prepared By', '[Name]'],
          ])}
          ${section('Executive Summary', '<p style="text-align:justify;">[Summarize key activities and impact.]</p>')}
          ${section('Objectives', '<ul><li>[Objective 1]</li><li>[Objective 2]</li></ul>')}
          ${section('Activities Completed', '<table style="' + tableStyle + '"><tbody><tr><td style="' + labelCellStyle + '">Activity</td><td style="' + valueCellStyle + '">Outcome / Evidence</td></tr><tr><td style="' + valueCellStyle + '">[Activity]</td><td style="' + valueCellStyle + '">[Outcome]</td></tr></tbody></table>')}
          ${section('Impact', '<p>[Add beneficiary count, outcomes, and field evidence.]</p>')}
          ${section('Challenges and Recommendations', '<p>[Add challenges and next steps.]</p>')}
          ${signatureBlock(['Prepared By', 'Project Coordinator', 'Authorized Signatory'])}
        </div>
      `,
      corporate: `
        <div style="${pageBaseStyle}">
          <div style="display:grid;grid-template-columns:110px 1fr;gap:18px;align-items:center;border-bottom:2px solid #174f84;padding-bottom:18px;margin-bottom:24px;">
            <div style="width:96px;height:72px;border:2px dashed #94a3b8;border-radius:12px;display:flex;align-items:center;justify-content:center;color:#64748b;font-size:12px;font-weight:800;">LOGO</div>
            <div>
              <h1 style="margin:0;font-size:26px;line-height:1.25;color:#174f84;">Corporate Training / Policy Document</h1>
              <p style="margin:6px 0 0;color:#64748b;font-weight:700;">Editable business document layout</p>
            </div>
          </div>
          ${metadataRows([
            ['Company', '[Company Name]'],
            ['Department', '[Department Name]'],
            ['Document No.', '[DOC-001]'],
            ['Version', '[1.0]'],
            ['Classification', '[Internal / Confidential / Public]'],
            ['Prepared By', '[Name]'],
            ['Reviewed By', '[Name]'],
            ['Approved By', '[Name]'],
          ])}
          ${section('Executive Summary', '<p style="text-align:justify;">[Write summary here.]</p>')}
          ${section('Scope', '<p>[Define scope, audience, and applicability.]</p>')}
          ${section('Process / Policy Details', '<ol><li>[Step / Policy Point 1]</li><li>[Step / Policy Point 2]</li></ol>')}
          ${section('Revision History', '<table style="' + tableStyle + '"><tbody><tr><td style="' + labelCellStyle + '">Version</td><td style="' + labelCellStyle + '">Date</td><td style="' + labelCellStyle + '">Change</td></tr><tr><td style="' + valueCellStyle + '">1.0</td><td style="' + valueCellStyle + '">[Date]</td><td style="' + valueCellStyle + '">Initial draft</td></tr></tbody></table>')}
          ${signatureBlock(['Prepared By', 'Reviewed By', 'Approved By'])}
        </div>
      `,
      skillAcademy: `
        <div style="${pageBaseStyle}">
          ${coverHeader('Skill Academy Module', 'Training / Competency / Assessment Template')}
          ${metadataRows([
            ['Academy', '[Skill Academy Name]'],
            ['Program', '[Program Name]'],
            ['Module', '[Module Name]'],
            ['Duration', '[Hours / Weeks]'],
            ['Skill Level', '[Beginner / Intermediate / Advanced]'],
            ['Instructor', '[Instructor Name]'],
            ['Prerequisites', '[Prerequisites]'],
            ['Certification', '[Enabled / Not Enabled]'],
          ])}
          ${section('Module Outcomes', '<ul><li>[Outcome 1]</li><li>[Outcome 2]</li><li>[Outcome 3]</li></ul>')}
          ${section('Session Plan', '<table style="' + tableStyle + '"><tbody><tr><td style="' + labelCellStyle + '">Session</td><td style="' + labelCellStyle + '">Topic</td><td style="' + labelCellStyle + '">Activity</td></tr><tr><td style="' + valueCellStyle + '">1</td><td style="' + valueCellStyle + '">[Topic]</td><td style="' + valueCellStyle + '">[Activity]</td></tr></tbody></table>')}
          ${section('Assessment', '<p>[Describe practical test, quiz, project, or viva.]</p>')}
          ${signatureBlock(['Instructor', 'Coordinator', 'Learner'])}
        </div>
      `,
      bootcamp: `
        <div style="${pageBaseStyle}">
          ${coverHeader('Bootcamp Sprint Document', 'Project / Coding Challenge / Portfolio Template')}
          ${metadataRows([
            ['Bootcamp', '[Bootcamp Name]'],
            ['Track', '[MERN / AI-ML / Data Science / DevOps]'],
            ['Sprint / Week', '[Sprint / Week]'],
            ['Mentor', '[Mentor Name]'],
            ['Technology Stack', '[Tech Stack]'],
            ['Git Repository', '[Repository Link]'],
            ['Submission Deadline', '[Deadline]'],
            ['Evaluation Mode', '[Rubric / Demo / Code Review]'],
          ])}
          ${section('Problem Statement', '<p style="text-align:justify;">[Describe the challenge or project.]</p>')}
          ${section('Requirements', '<ul><li>[Functional requirement]</li><li>[Technical requirement]</li><li>[Submission requirement]</li></ul>')}
          ${section('Evaluation Rubric', '<table style="' + tableStyle + '"><tbody><tr><td style="' + labelCellStyle + '">Criteria</td><td style="' + labelCellStyle + '">Marks</td><td style="' + labelCellStyle + '">Remarks</td></tr><tr><td style="' + valueCellStyle + '">Code Quality</td><td style="' + valueCellStyle + '">[Marks]</td><td style="' + valueCellStyle + '">[Remarks]</td></tr></tbody></table>')}
          ${signatureBlock(['Learner', 'Mentor', 'Reviewer'])}
        </div>
      `,
      research: `
        <div style="${pageBaseStyle}">
          ${coverHeader('Research Paper', 'Journal / Conference / Seminar Template')}
          <h2 style="text-align:center;margin:0 0 18px;font-size:18px;">[Paper Title]</h2>
          <p style="text-align:center;margin:0 0 4px;"><strong>[Author Name(s)]</strong></p>
          <p style="text-align:center;margin:0 0 24px;color:#64748b;">[Affiliation] | [Corresponding Email]</p>
          ${section('Abstract', '<p style="text-align:justify;">[Write 150–250 word abstract.]</p>')}
          <p><strong>Keywords:</strong> [Keyword 1]; [Keyword 2]; [Keyword 3]</p>
          ${section('1. Introduction', '<p style="text-align:justify;">[Introduce the research problem.]</p>')}
          ${section('2. Methodology', '<p style="text-align:justify;">[Describe methods.]</p>')}
          ${section('3. Results and Discussion', '<p style="text-align:justify;">[Present results and discuss findings.]</p>')}
          ${section('4. Conclusion', '<p style="text-align:justify;">[Summarize conclusion.]</p>')}
          ${section('References', '<ol><li>[Reference]</li><li>[Reference]</li></ol>')}
        </div>
      `,
      publishing: `
        <div style="${pageBaseStyle}">
          ${coverHeader('Publishing Layout', 'Book / Chapter / Newsletter Template')}
          ${metadataRows([
            ['Book / Publication Title', '[Title]'],
            ['Chapter / Article', '[Chapter / Article Title]'],
            ['Author', '[Author Name]'],
            ['Publisher', '[Publisher]'],
            ['Edition', '[Edition]'],
            ['ISBN / ISSN', '[ISBN / ISSN]'],
            ['Copyright', '[Copyright Notice]'],
          ])}
          ${section('Preface / Introduction', '<p style="text-align:justify;">[Enter preface or introductory text.]</p>')}
          ${section('Main Content', '<p style="text-align:justify;">[Enter main content.]</p>')}
          ${section('Figure Caption Sample', '<p style="text-align:center;color:#475569;font-size:12px;"><strong>Figure 1.</strong> [Caption text]</p>')}
          ${section('Index / Notes', '<p>[Add index terms, notes, or acknowledgements.]</p>')}
        </div>
      `,
      certificate: `
        <div style="${pageBaseStyle}display:flex;flex-direction:column;justify-content:center;text-align:center;border:8px double #174f84;">
          <p style="margin:0 0 18px;font-size:16px;font-weight:800;color:#10ab7c;letter-spacing:.12em;text-transform:uppercase;">Certificate</p>
          <h1 style="margin:0 0 24px;font-size:34px;line-height:1.2;color:#174f84;">Certificate of Completion</h1>
          <p style="margin:0 0 10px;font-size:15px;color:#475569;">This is to certify that</p>
          <h2 style="margin:0 0 16px;font-size:30px;color:#111827;">[Learner Name]</h2>
          <p style="margin:0 auto 18px;max-width:560px;font-size:16px;">has successfully completed <strong>[Course / Program Name]</strong> conducted by <strong>[Institution / Organization]</strong>.</p>
          ${metadataRows([
            ['Certificate No.', '[Certificate Number]'],
            ['Duration', '[Duration]'],
            ['Completion Date', '[Date]'],
            ['Grade / Score', '[Grade / Score]'],
          ])}
          <div style="display:grid;grid-template-columns:1fr 110px 1fr;gap:24px;align-items:end;margin-top:58px;">
            <div style="${signatureLineStyle}">Instructor</div>
            <div style="height:90px;border:2px dashed #94a3b8;border-radius:12px;display:flex;align-items:center;justify-content:center;color:#64748b;font-size:12px;font-weight:800;">QR / SEAL</div>
            <div style="${signatureLineStyle}">Authorized Signatory</div>
          </div>
        </div>
      `,
      report: `
        <div style="${pageBaseStyle}">
          ${coverHeader('Professional Report', 'Editable Report Theme')}
          ${metadataRows([
            ['Document Title', '[Report Title]'],
            ['Prepared For', '[Audience / Client / Institution]'],
            ['Prepared By', '[Name / Team]'],
            ['Date', '[Date]'],
            ['Version', '[Version]'],
          ])}
          ${section('Executive Summary', '<p style="text-align:justify;">[Write executive summary here.]</p>')}
          ${section('Objectives', '<ul><li>[Objective 1]</li><li>[Objective 2]</li></ul>')}
          ${section('Findings', '<p style="text-align:justify;">[Write key findings here.]</p>')}
          ${section('Recommendations', '<ol><li>[Recommendation 1]</li><li>[Recommendation 2]</li></ol>')}
          ${signatureBlock(['Prepared By', 'Reviewed By', 'Approved By'])}
        </div>
      `,
      minimal: `
        <div style="${pageBaseStyle}">
          <h1 style="margin:0 0 10px;font-size:30px;line-height:1.25;color:#111827;">Minimal Document Title</h1>
          <p style="margin:0 0 28px;color:#64748b;font-size:14px;">[Subtitle / Short description]</p>
          ${metadataRows([
            ['Owner', '[Name]'],
            ['Date', '[Date]'],
            ['Version', '[Version]'],
          ])}
          ${section('Overview', '<p style="text-align:justify;">[Write overview here.]</p>')}
          ${section('Details', '<p style="text-align:justify;">[Write details here.]</p>')}
          ${section('Next Steps', '<ul><li>[Next step 1]</li><li>[Next step 2]</li></ul>')}
        </div>
      `,
    };

    return templates[theme];
  }
function getSignaturePromptConfig(
    templateType: SignatureLineTemplateType
  ): SignaturePromptConfig {
    if (templateType === 'basicSignature') {
      return {
        templateType,
        title: 'Basic Signature',
        description: 'Enter the label that should appear above the signature line.',
        fields: [
          {
            key: 'signatureLabel',
            label: 'Signature label',
            defaultValue: 'Signature',
            placeholder: 'Signature',
          },
        ],
      };
    }

    if (templateType === 'approvalSignature') {
      return {
        templateType,
        title: 'Prepared / Reviewed / Approved',
        description: 'Enter the approval names for the three signature columns.',
        fields: [
          {
            key: 'preparedBy',
            label: 'Prepared by',
            defaultValue: 'Prepared by',
            placeholder: 'Prepared by',
          },
          {
            key: 'reviewedBy',
            label: 'Reviewed by',
            defaultValue: 'Reviewed by',
            placeholder: 'Reviewed by',
          },
          {
            key: 'approvedBy',
            label: 'Approved by',
            defaultValue: 'Approved by',
            placeholder: 'Approved by',
          },
        ],
      };
    }

    if (templateType === 'facultyApprovalSignature') {
      return {
        templateType,
        title: 'Faculty / Coordinator / HOD',
        description: 'Enter the course-management approval names.',
        fields: [
          {
            key: 'facultyName',
            label: 'Faculty name',
            defaultValue: 'Faculty',
            placeholder: 'Faculty',
          },
          {
            key: 'coordinatorName',
            label: 'Coordinator name',
            defaultValue: 'Coordinator',
            placeholder: 'Coordinator',
          },
          {
            key: 'hodName',
            label: 'HOD / approver name',
            defaultValue: 'HOD',
            placeholder: 'HOD',
          },
        ],
      };
    }

    if (templateType === 'digitalSignature') {
      return {
        templateType,
        title: 'Digital Signature',
        description: 'Enter the signer details for the digital signature block.',
        fields: [
          {
            key: 'signerName',
            label: 'Digital signer name',
            defaultValue: 'Name',
            placeholder: 'Name',
          },
          {
            key: 'signerEmail',
            label: 'Signer email',
            defaultValue: 'name@company.com',
            placeholder: 'name@company.com',
          },
        ],
      };
    }

    if (templateType === 'initialsSignature') {
      return {
        templateType,
        title: 'Initials / Short Approval',
        description: 'Enter the label that should appear before the initials line.',
        fields: [
          {
            key: 'initialsLabel',
            label: 'Initials label',
            defaultValue: 'Initials',
            placeholder: 'Initials',
          },
        ],
      };
    }

    return {
      templateType,
      title: 'Name + Date Signature',
      description: 'Enter the signer name and designation for the signature table.',
      fields: [
        {
          key: 'signerName',
          label: 'Signer name',
          defaultValue: 'Name',
          placeholder: 'Name',
        },
        {
          key: 'signerRole',
          label: 'Signer designation / role',
          defaultValue: 'Designation',
          placeholder: 'Designation',
        },
      ],
    };
  }
function getSmartArtTemplateRows(type: SmartArtTemplateType) {
    const templates: Record<
      SmartArtTemplateType,
      {
        title: string;
        usage: string;
        rows: string[][];
      }
    > = {
      basicBlockList: {
        title: 'Basic Block List',
        usage: 'Use this for non-sequential or grouped information blocks. Edit the table below and press Enter to refresh the SmartArt preview.',
        rows: [
          ['Block 1', 'Block 2', 'Block 3'],
          ['Main idea', 'Supporting idea', 'Result / action'],
          ['Edit this text', 'Edit this text', 'Edit this text'],
        ],
      },
      verticalBulletList: {
        title: 'Vertical Bullet List',
        usage: 'Use this for lists, requirements, module notes, or summarized sections. Edit the table below and press Enter to refresh the preview.',
        rows: [
          ['Item', 'Description'],
          ['Point 1', 'Editable supporting explanation'],
          ['Point 2', 'Editable supporting explanation'],
          ['Point 3', 'Editable supporting explanation'],
        ],
      },
      pictureList: {
        title: 'Picture List',
        usage: 'Use this for image-based learning, screenshots, product examples, or visual lesson objects. Edit the table below and press Enter to refresh the preview.',
        rows: [
          ['Picture', 'Title', 'Description'],
          ['Image 1', 'Visual Example 1', 'Edit this description'],
          ['Image 2', 'Visual Example 2', 'Edit this description'],
          ['Image 3', 'Visual Example 3', 'Edit this description'],
        ],
      },
      process: {
        title: 'Basic Process',
        usage: 'Use this for workflows, learning sequences, approval stages, and task flows. Edit the table below and press Enter to refresh the preview.',
        rows: [
          ['Step 1', 'Step 2', 'Step 3', 'Step 4'],
          ['Plan', 'Design', 'Develop', 'Review'],
          ['Define goal', 'Prepare assets', 'Create output', 'Approve changes'],
        ],
      },
      chevronProcess: {
        title: 'Chevron Process',
        usage: 'Use this for directional stages from beginning to end. Edit the table below and press Enter to refresh the preview.',
        rows: [
          ['Start', 'Prepare', 'Execute', 'Complete'],
          ['Input', 'Activity', 'Review', 'Output'],
          ['Define request', 'Build the work', 'Validate quality', 'Publish / submit'],
        ],
      },
      cycle: {
        title: 'Basic Cycle',
        usage: 'Use this for continuous improvement, feedback loops, project cycles, or learning cycles. Edit the table below and press Enter to refresh the preview.',
        rows: [
          ['Stage 1', 'Stage 2', 'Stage 3', 'Stage 4'],
          ['Plan', 'Create', 'Check', 'Improve'],
          ['Set objective', 'Build content', 'Review quality', 'Revise and repeat'],
        ],
      },
      hierarchy: {
        title: 'Organization Chart',
        usage: 'Use this for organization charts, module structures, topic maps, or reporting hierarchies. Edit the table below and press Enter to refresh the preview.',
        rows: [
          ['Main Topic / Department / Course'],
          ['Subtopic A', 'Subtopic B', 'Subtopic C'],
          ['Detail A1', 'Detail B1', 'Detail C1'],
        ],
      },
      relationship: {
        title: 'Relationship Diagram',
        usage: 'Use this for relationships between concepts, stakeholders, processes, or learning outcomes. Edit the table below and press Enter to refresh the preview.',
        rows: [
          ['Concept A', 'Connection', 'Concept B'],
          ['Input', 'supports / influences', 'Outcome'],
          ['Stakeholder', 'collaborates with', 'Team'],
        ],
      },
      matrix: {
        title: 'Matrix',
        usage: 'Use this for comparison, decision matrices, SWOT-like analysis, or curriculum mapping. Edit the table below and press Enter to refresh the preview.',
        rows: [
          ['', 'Area 1', 'Area 2'],
          ['Factor A', 'Input / strength', 'Risk / gap'],
          ['Factor B', 'Evidence / example', 'Action / owner'],
        ],
      },
      pyramid: {
        title: 'Basic Pyramid',
        usage: 'Use this for priority levels, Bloom levels, foundations, or staged skill development. Edit the table below and press Enter to refresh the preview.',
        rows: [
          ['Level', 'Meaning'],
          ['Top', 'Final outcome / highest priority'],
          ['Middle', 'Supporting competencies or requirements'],
          ['Base', 'Foundation concepts, resources, or prerequisites'],
        ],
      },
      pictureCaptionList: {
        title: 'Picture Caption List',
        usage: 'Use this for screenshots, learner examples, portfolio items, or visual documentation. Edit the table below and press Enter to refresh the preview.',
        rows: [
          ['Visual', 'Caption'],
          ['Picture 1', 'Caption 1: edit this text'],
          ['Picture 2', 'Caption 2: edit this text'],
          ['Picture 3', 'Caption 3: edit this text'],
        ],
      },
    };

    return templates[type];
  }
function buildInsertSmartArtSvg(type: string, rows: string[][]) {
    const bodyRows = rows.length > 1 ? rows.slice(1) : rows;
    const safeRows = bodyRows.length > 0 ? bodyRows : [['Topic', 'Description']];
    const flatItems = safeRows.flat().filter((item) => item.trim());
    const smartArtOption = SMART_ART_OPTIONS.find((template) => template.value === type);
    const title = smartArtOption?.label || 'SmartArt';
    const colors = ['#60a5fa', '#86efac', '#fdba74', '#c4b5fd', '#fda4af', '#67e8f9'];
    const width = 900;
    const height = 420;

    function pill(x: number, y: number, w: number, h: number, label: string, index: number) {
      return `
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="20" fill="${colors[index % colors.length]}" stroke="#ffffff" stroke-width="3" />
        <text x="${x + w / 2}" y="${y + h / 2 + 5}" text-anchor="middle" class="node-text">${svgText(label)}</text>
      `;
    }

    let visual = '';

    if (type === 'process' || type === 'chevronProcess') {
      const items = (rows[1] || rows[0] || ['Plan', 'Create', 'Review']).filter(Boolean).slice(0, 5);
      const startX = 58;
      const y = 176;
      const w = 134;
      const gap = 34;

      visual = items.map((item, index) => {
        const x = startX + index * (w + gap);
        const shape=type==='chevronProcess'?`<polygon points="${x},${y} ${x+w-15},${y} ${x+w},${y+32} ${x+w-15},${y+64} ${x},${y+64} ${x+15},${y+32}" fill="${colors[index%colors.length]}"/><text x="${x+w/2}" y="${y+37}" text-anchor="middle" class="node-text">${svgText(item)}</text>`:pill(x,y,w,64,item,index);
        return `${shape}${index < items.length - 1 ? `<text x="${x + w + 16}" y="${y + 40}" class="arrow">→</text>` : ''}`;
      }).join('');
    } else if (type === 'cycle') {
      const items = flatItems.slice(0, 6);
      const cx = 450;
      const cy = 222;
      const radius = 124;

      visual = `
        <circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="#cbd5e1" stroke-width="12" stroke-dasharray="28 18" />
        ${items.map((item, index) => {
          const angle = (-Math.PI / 2) + (index * 2 * Math.PI) / Math.max(1, items.length);
          const x = cx + Math.cos(angle) * radius - 58;
          const y = cy + Math.sin(angle) * radius - 28;
          return pill(x, y, 116, 56, item, index);
        }).join('')}
        <text x="${cx}" y="${cy + 6}" text-anchor="middle" class="center-text">Continuous cycle</text>
      `;
    } else if (type === 'hierarchy') {
      const topLabel = rows[0]?.[0] || 'Main topic';
      const children = (rows[1] || ['Subtopic A', 'Subtopic B', 'Subtopic C']).filter(Boolean).slice(0, 4);

      visual = `
        ${pill(352, 104, 196, 62, topLabel, 0)}
        <line x1="450" y1="166" x2="450" y2="222" class="connector" />
        <line x1="170" y1="222" x2="730" y2="222" class="connector" />
        ${children.map((child, index) => {
          const x = 92 + index * 178;
          return `<line x1="${x + 72}" y1="222" x2="${x + 72}" y2="250" class="connector" />${pill(x, 250, 144, 58, child, index + 1)}`;
        }).join('')}
      `;
    } else if (type === 'relationship') {
      const left = rows[1]?.[0] || rows[0]?.[0] || 'Concept A';
      const center = rows[1]?.[1] || rows[0]?.[1] || 'Connection';
      const right = rows[1]?.[2] || rows[0]?.[2] || 'Concept B';

      visual = `
        ${pill(92, 178, 190, 72, left, 0)}
        <text x="450" y="220" text-anchor="middle" class="relation-text">${svgText(center)}</text>
        <line x1="292" y1="214" x2="382" y2="214" class="connector" />
        <line x1="518" y1="214" x2="608" y2="214" class="connector" />
        ${pill(618, 178, 190, 72, right, 2)}
      `;
    } else if (type === 'matrix') {
      const cells = safeRows.flat().filter(Boolean).slice(0, 4);
      visual = cells.map((cell, index) => {
        const x = 200 + (index % 2) * 260;
        const y = 132 + Math.floor(index / 2) * 108;
        return pill(x, y, 220, 78, cell, index);
      }).join('');
    } else if (type === 'pyramid') {
      const items = safeRows.map((row) => row.join(' - ')).filter(Boolean).slice(0, 5).reverse();
      visual = items.map((item, index) => {
        const w = 500 - index * 64;
        const x = 450 - w / 2;
        const y = 286 - index * 50;
        return `<polygon points="${x},${y + 42} ${x + w},${y + 42} ${x + w - 30},${y} ${x + 30},${y}" fill="${colors[index % colors.length]}" stroke="#ffffff" stroke-width="3" />
                <text x="450" y="${y + 28}" text-anchor="middle" class="node-text">${svgText(item)}</text>`;
      }).join('');
    } else if(type==='verticalBulletList'){
      visual=safeRows.slice(0,5).map((r,i)=>{const y=100+i*58;return `${pill(75,y,170,46,r[0]||'Item',i)}<rect x="260" y="${y}" width="560" height="46" rx="8" fill="#e2e8f0"/><text x="280" y="${y+28}" class="node-text">${svgText(r[1]||'')}</text>`;}).join('');
    } else if (type === 'pictureList' || type === 'pictureCaptionList') {
      visual = safeRows.slice(0, 4).map((row, index) => {
        const x = 86 + index * 198;
        const label = row[1] || row[0] || `Visual ${index + 1}`;
        const desc = row[2] || row[1] || 'Description';
        return `
          <rect x="${x}" y="126" width="158" height="164" rx="22" fill="#ffffff" stroke="#cbd5e1" />
          <rect x="${x + 26}" y="148" width="106" height="70" rx="16" fill="${colors[index % colors.length]}" opacity="0.84" />
          <text x="${x + 79}" y="241" text-anchor="middle" class="card-title">${svgText(label)}</text>
          <text x="${x + 79}" y="265" text-anchor="middle" class="card-desc">${svgText(desc)}</text>
        `;
      }).join('');
    } else {
      const items = flatItems.slice(0, 6);
      visual = items.map((item, index) => {
        const x = 96 + (index % 3) * 236;
        const y = 120 + Math.floor(index / 3) * 112;
        return pill(x, y, 188, 72, item, index);
      }).join('');
    }

    return `
      <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
        <style>
          .title{font:800 26px Segoe UI,Arial,sans-serif;fill:#0f172a;}
          .subtitle{font:700 13px Segoe UI,Arial,sans-serif;fill:#64748b;}
          .node-text{font:900 13px Segoe UI,Arial,sans-serif;fill:#0f172a;}
          .arrow{font:900 30px Segoe UI,Arial,sans-serif;fill:#2563eb;}
          .connector{stroke:#94a3b8;stroke-width:4;stroke-linecap:round;}
          .center-text{font:900 15px Segoe UI,Arial,sans-serif;fill:#0f172a;}
          .relation-text{font:900 18px Segoe UI,Arial,sans-serif;fill:#0f172a;}
          .card-title{font:900 13px Segoe UI,Arial,sans-serif;fill:#0f172a;}
          .card-desc{font:700 11px Segoe UI,Arial,sans-serif;fill:#64748b;}
        </style>
        <rect x="10" y="10" width="880" height="400" rx="28" fill="#f8fafc" stroke="#cbd5e1" />
        <text x="36" y="48" class="title">${svgText(title)}</text>
        <text x="36" y="70" class="subtitle">Editable SmartArt graphic</text>
        ${visual}
      </svg>
    `;
  }

const LEGACY_TEMPLATE_TYPES:Record<string,AcademicTemplateType>={"Course Template": "course_overview", "Lab Template": "lab_record", "Lesson Plan Template": "lesson_plan", "Unit Plan Template": "unit_plan", "Assessment Blueprint Template": "assessment_blueprint", "Rubric Template": "rubric", "CLO Table Template": "clo_table", "Weekly Plan Template": "weekly_plan", "Reading List Template": "reading_list", "Approval Note Template": "approval_note", "Syllabus – Unit-wise": "syllabus_unit_wise", "Syllabus – Module-wise": "syllabus_module_wise", "Syllabus – Chapter-wise": "syllabus_chapter_wise", "Syllabus – Topic-wise": "syllabus_topic_wise", "Syllabus – Custom": "syllabus_custom"};
const ACADEMIC_DESIGNS:Record<string,Parameters<typeof legacyAcademicDesign>[0]>={"Academic":"academic","University":"university","College":"college","School":"school","Government":"government","NGO":"ngo","Corporate":"corporate","Skill Academy":"skillAcademy","Bootcamp":"bootcamp","Research Paper":"research","Publishing":"publishing","Certificate":"certificate","Report":"report","Minimal":"minimal"};
const SIGNATURE_TYPES:Record<string,SignatureLineTemplateType>={"Basic Signature":"basicSignature","Name and Date Signature":"nameDateSignature","Approval Signature":"approvalSignature","Faculty Approval Signature":"facultyApprovalSignature","Digital Signature":"digitalSignature","Initials Signature":"initialsSignature"};

const SMART_ART_OPTIONS:{value:SmartArtTemplateType;label:string;category:string}[]=[
 {value:"basicBlockList",label:"Basic Block List",category:"List"},{value:"verticalBulletList",label:"Vertical Bullet List",category:"List"},{value:"pictureList",label:"Picture List",category:"Picture"},{value:"process",label:"Basic Process",category:"Process"},{value:"chevronProcess",label:"Chevron Process",category:"Process"},{value:"cycle",label:"Basic Cycle",category:"Cycle"},{value:"hierarchy",label:"Organization Chart",category:"Hierarchy"},{value:"relationship",label:"Relationship Diagram",category:"Relationship"},{value:"matrix",label:"Matrix",category:"Matrix"},{value:"pyramid",label:"Basic Pyramid",category:"Pyramid"},{value:"pictureCaptionList",label:"Picture Caption List",category:"Picture"}];
const svgText=(v:string)=>escapeHtml(v).replace(/\n/g," ");
function smartArtUri(type:SmartArtTemplateType,rows:string[][]){const bytes=new TextEncoder().encode(buildInsertSmartArtSvg(type,rows));let binary="";for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));return "data:image/svg+xml;base64,"+btoa(binary);}
function smartArtRows(node:PMNode):string[][]{const rows:string[][]=[];const table=node.firstChild;table?.forEach(row=>{const cells:string[]=[];row.forEach(cell=>cells.push(cell.textContent));rows.push(cells);});return rows;}
function smartArtTable(rows:string[][]):JSONContent {const cols=Math.max(1,...rows.map(r=>r.length));return {type:"table",content:rows.map((row,i)=>({type:"tableRow",content:Array.from({length:cols},(_,j)=>({type:i===0?"tableHeader":"tableCell",content:[{type:"paragraph",content:row[j]?[{type:"text",text:row[j]}]:[]}]}))}))};}
function smartArtType(raw:unknown):SmartArtTemplateType{return SMART_ART_OPTIONS.some(t=>t.value===raw)?raw as SmartArtTemplateType:"process";}
const SmartArtBlock=TiptapNode.create({name:"nlxpSmartArt",group:"block",content:"table",defining:true,isolating:true,
 addAttributes(){return {variant:{default:"process",parseHTML:el=>smartArtType(el.getAttribute("data-nlxp-smartart")),renderHTML:a=>({"data-nlxp-smartart":smartArtType(a.variant)})}};},
 parseHTML(){return [{tag:"section[data-nlxp-smartart]",contentElement:".nlx-smartart-table"}];},
 renderHTML({node}){const type=smartArtType(node.attrs.variant);return ["section",{"data-nlxp-smartart":type,class:"nlx-smartart-block",style:"margin:12px 0;max-width:100%"},["img",{src:smartArtUri(type,smartArtRows(node)),alt:"SmartArt: "+getSmartArtTemplateRows(type).title,style:"display:block;width:100%;height:auto;max-width:100%"}],["div",{class:"nlx-smartart-table"},0]];},
 addNodeView(){return ({node})=>{const dom=document.createElement("section"),preview=document.createElement("img"),contentDOM=document.createElement("div");dom.className="nlx-smartart-block";preview.className="nlx-smartart-visual";preview.contentEditable="false";preview.draggable=false;contentDOM.className="nlx-smartart-table";dom.append(preview,contentDOM);const refresh=(n:PMNode)=>{const type=smartArtType(n.attrs.variant);dom.setAttribute("data-nlxp-smartart",type);const src=smartArtUri(type,smartArtRows(n));if(preview.getAttribute("src")!==src)preview.src=src;preview.alt="SmartArt: "+getSmartArtTemplateRows(type).title;};refresh(node);return {dom,contentDOM,update(n){if(n.type!==node.type)return false;refresh(n);node=n;return true;},ignoreMutation(m){return m.type!=="selection"&&(m.target===preview||(m.target===dom&&m.type==="attributes"));}};};}
});
// Preserve styles from trusted legacy document designs without changing normal imports.
const ACADEMIC_STYLE_PROPS=new Set(["color","background","background-color","font-family","font-size","font-weight","font-style","text-align","text-transform","letter-spacing","line-height","margin","margin-top","margin-right","margin-bottom","margin-left","padding","padding-top","padding-right","padding-bottom","padding-left","border","border-top","border-bottom","border-left","border-right","border-radius","width","max-width","height","min-height","box-sizing","display","grid-template-columns","gap","align-items","justify-content","flex-direction","border-collapse","vertical-align","white-space"]);
function academicSafeStyle(raw:string){if(typeof document==="undefined")return "";const e=document.createElement("div");e.style.cssText=raw;return Array.from(e.style).filter(k=>ACADEMIC_STYLE_PROPS.has(k)&&!/(url\s*\(|expression\s*\(|javascript:|var\s*\()/i.test(e.style.getPropertyValue(k))).map(k=>k+":"+e.style.getPropertyValue(k)).join(";");}
const AcademicFormatting=Extension.create({name:"nlxpAcademicFormatting",addGlobalAttributes(){return [{types:["paragraph","heading","table","tableCell","tableHeader","bulletList","orderedList","nlxpAcademicBlock"],attributes:{nlxpAcademicStyle:{default:null,parseHTML:el=>el.hasAttribute("data-nlxp-academic-style")?academicSafeStyle(el.getAttribute("data-nlxp-academic-style")||""):null,renderHTML:a=>a.nlxpAcademicStyle?{"data-nlxp-academic-style":academicSafeStyle(a.nlxpAcademicStyle),style:academicSafeStyle(a.nlxpAcademicStyle)}:{}}}}];}});
const SyllabusTemplateAttributes=Extension.create({name:"nlxpSyllabusTemplateAttributes",addGlobalAttributes(){return [{types:["table"],attributes:{nlxpSyllabusStructure:{default:null,parseHTML:el=>{const v=el.getAttribute("data-syllabus-structure-type");return ["unit_wise","module_wise","chapter_wise","topic_wise","custom"].includes(v||"")?v:null;},renderHTML:a=>a.nlxpSyllabusStructure?{"data-syllabus-template-table":"true","data-syllabus-structure-type":a.nlxpSyllabusStructure}:{}}}},{types:["tableRow"],attributes:{nlxpSyllabusRow:{default:false,parseHTML:el=>el.getAttribute("data-syllabus-section-row")==="true",renderHTML:a=>a.nlxpSyllabusRow?{"data-syllabus-section-row":"true"}:{}}}}];}});
const AcademicBlock=TiptapNode.create({name:"nlxpAcademicBlock",group:"block",content:"block+",defining:true,parseHTML(){return [{tag:"div[data-nlxp-academic-block]"}];},renderHTML({HTMLAttributes}){return ["div",{...HTMLAttributes,"data-nlxp-academic-block":"true"},0];}});
function prepareAcademicDesign(html:string,fullPage=true){const host=document.createElement("div");host.innerHTML=safeHtml(html);const outer=host.firstElementChild as HTMLElement|null;if(outer&&fullPage){outer.style.removeProperty("min-height");outer.style.removeProperty("max-width");outer.style.removeProperty("width");outer.style.removeProperty("padding");outer.style.margin="0";outer.style.boxSizing="border-box";if(outer.style.borderWidth!=="8px")outer.style.removeProperty("border");}host.querySelectorAll<HTMLElement>("div,p,h1,h2,h3,h4,h5,h6,td,th,table,ul,ol").forEach(el=>{const style=academicSafeStyle(el.style.cssText);if(style)el.setAttribute("data-nlxp-academic-style",style);if(el.tagName==="DIV")el.setAttribute("data-nlxp-academic-block","true");});return host.innerHTML;}
function SmartArtGallery({onApply,onClose}:{onApply:(variant:SmartArtTemplateType,rows:string[][])=>void;onClose:()=>void}){const [category,setCategory]=useState("All"),[variant,setVariant]=useState<SmartArtTemplateType>("process"),[rows,setRows]=useState(()=>getSmartArtTemplateRows("process").rows.map(r=>[...r]));const [error,setError]=useState("");const select=(type:SmartArtTemplateType)=>{setVariant(type);setRows(getSmartArtTemplateRows(type).rows.map(r=>[...r]));setError("");};const columns=Math.max(...rows.map(r=>r.length));return <div className="nlx-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><section className="nlx-dialog nlx-smartart-gallery" role="dialog" aria-modal="true" aria-label="Choose a SmartArt Graphic"><div className="nlx-dialog-heading"><h2>Choose a SmartArt Graphic</h2><Tool label="Close" action={onClose}><X/></Tool></div><div className="nlx-smartart-chooser"><nav aria-label="SmartArt categories">{["All","List","Process","Cycle","Hierarchy","Relationship","Matrix","Pyramid","Picture"].map(c=><button key={c} type="button" aria-pressed={category===c} onClick={()=>{setCategory(c);if(c!=="All"&&!SMART_ART_OPTIONS.some(t=>t.value===variant&&t.category===c))select(SMART_ART_OPTIONS.find(t=>t.category===c)!.value);}}>{c}</button>)}</nav><div className="nlx-smartart-choices">{SMART_ART_OPTIONS.filter(t=>category==="All"||t.category===category).map(t=><button key={t.value} type="button" aria-pressed={variant===t.value} onClick={()=>select(t.value)}><img alt="" src={smartArtUri(t.value,getSmartArtTemplateRows(t.value).rows)}/><span>{t.label}</span></button>)}</div><div className="nlx-smartart-preview"><strong>{getSmartArtTemplateRows(variant).title}</strong><img alt="Selected SmartArt preview" src={smartArtUri(variant,rows)}/><p>{getSmartArtTemplateRows(variant).usage.split(" Edit the table")[0]}</p></div></div><h3>SmartArt data</h3><div className="nlx-smartart-input-table"><table><tbody>{rows.map((row,i)=><tr key={i}>{Array.from({length:columns},(_,j)=><td key={j}><input aria-label={`Row ${i+1}, column ${j+1}`} value={row[j]||""} onChange={e=>setRows(old=>old.map((r,k)=>k===i?Array.from({length:columns},(_,c)=>c===j?e.target.value:r[c]||""):r))}/></td>)}<td><Tool label="Delete row" disabled={rows.length<=2} action={()=>setRows(old=>old.filter((_,k)=>k!==i))}><Trash2/></Tool></td></tr>)}</tbody></table></div><div className="nlx-smartart-row-actions"><Tool label="Add row" className="nlx-text-tool" disabled={rows.length>=12} action={()=>setRows(old=>[...old,Array(columns).fill("")])}><Plus/> Row</Tool><Tool label="Add column" className="nlx-text-tool" disabled={columns>=8} action={()=>setRows(old=>old.map(r=>[...Array.from({length:columns},(_,i)=>r[i]||""),""]))}><Plus/> Column</Tool></div>{error&&<p role="alert">{error}</p>}<div className="nlx-dialog-actions"><Tool label="Cancel" className="nlx-text-tool" action={onClose}>Cancel</Tool><Tool label="Insert SmartArt" className="nlx-text-tool nlx-dialog-primary" action={()=>{if(!rows.some(r=>r.some(c=>c.trim()))){setError("Enter SmartArt data first.");return;}onApply(variant,rows);}}>Insert</Tool></div></section></div>;}

const DEFAULT_CONTENT = "<p></p>";
const FONT_CSS: Record<string, string> = { "Source Serif": '"Source Serif 4", Georgia, serif' };

// Paragraph attributes remain part of the editable document, not transient CSS.
const ParagraphLayout = Extension.create({
  name: "nlxpParagraphLayout",
  addGlobalAttributes() {
    return [{
      types: ["paragraph", "heading"],
      attributes: {
        nlxpAnchor:{default:null,parseHTML:el=>el.getAttribute("id"),renderHTML:a=>a.nlxpAnchor?{id:a.nlxpAnchor}:{}},
        nlxpBookmark:{default:null,parseHTML:el=>el.getAttribute("data-nlxp-bookmark"),renderHTML:a=>a.nlxpBookmark?{"data-nlxp-bookmark":a.nlxpBookmark}:{}},
        nlxpIndent: { default: 0, parseHTML: el => Math.min(8, Math.max(0, Number(el.getAttribute("data-indent")) || 0)), renderHTML: a => a.nlxpIndent ? { "data-indent": a.nlxpIndent, style: `margin-left:${a.nlxpIndent * 24}px` } : {} },
        importedMarginLeft: { default: null, parseHTML: el => el.style.marginLeft || null, renderHTML: a => a.importedMarginLeft ? { style: `margin-left:${a.importedMarginLeft}` } : {} },
        importedMarginRight: { default: null, parseHTML: el => el.style.marginRight || null, renderHTML: a => a.importedMarginRight ? { style: `margin-right:${a.importedMarginRight}` } : {} },
        importedMarginTop: { default: null, parseHTML: el => el.style.marginTop || null, renderHTML: a => a.importedMarginTop ? { style: `margin-top:${a.importedMarginTop}` } : {} },
        importedTextIndent: { default: null, parseHTML: el => el.style.textIndent || null, renderHTML: a => a.importedTextIndent ? { style: `text-indent:${a.importedTextIndent}` } : {} },
        nlxpCustomLineHeight: { default:null, parseHTML:el=>el.style.lineHeight||null, renderHTML:a=>a.nlxpCustomLineHeight?{style:`line-height:${a.nlxpCustomLineHeight}`} : {} },
        nlxpSpacing: { default: null, parseHTML: el => el.style.marginBottom || null, renderHTML: a => a.nlxpSpacing ? { style: `margin-bottom:${a.nlxpSpacing}` } : {} },
        nlxpRibbonBorder: { default: null, parseHTML: el => el.getAttribute("data-nlxp-ribbon-border"), renderHTML: a => a.nlxpRibbonBorder === "all" ? { "data-nlxp-ribbon-border": "all", style: "border:1px solid currentColor" } : ["top","bottom","left","right"].includes(a.nlxpRibbonBorder) ? { "data-nlxp-ribbon-border": a.nlxpRibbonBorder, style: `border-${a.nlxpRibbonBorder}:1px solid currentColor` } : {} },
        nlxpShade: { default: null, parseHTML: el => el.style.backgroundColor || null, renderHTML: a => a.nlxpShade ? { style: `background-color:${a.nlxpShade}` } : {} },
        nlxpStyle: { default: null, parseHTML: el => el.getAttribute("data-nlxp-style"), renderHTML: a => a.nlxpStyle ? { "data-nlxp-style": a.nlxpStyle } : {} },
        nlxpDirection: { default: null, parseHTML: el => el.getAttribute("dir"), renderHTML: a => a.nlxpDirection ? { dir: a.nlxpDirection } : {} },
      },
    }];
  },
});

// Inline text effects are persisted as document marks, not page appearance.
const TEXT_EFFECT_VALUES: Record<string, readonly string[]> = {
  shadow:["none","soft","medium","strong"], opacity:["1","0.9","0.75","0.5","0.25"],
  hover:["off","on"], glow:["none","blue","gold","purple"], outline:["none","thin","medium"],
  spacing:["normal","0.5px","1px","2px","3px"], underline:["none","solid","double","dotted","dashed","wavy"],
  caps:["normal","small-caps"]
};
const TextEffects = Mark.create({
  name:"nlxpTextEffects",
  inclusive:false,
  addAttributes(){return Object.fromEntries(Object.entries(TEXT_EFFECT_VALUES).map(([key,allowed])=>[key,{
    default:null,
    parseHTML:(el:HTMLElement)=>{const v=el.getAttribute("data-nlxp-effect-"+key);return v&&allowed.includes(v)?v:null;},
    renderHTML:()=>({})
  }]));},
  parseHTML(){return [{tag:"span[data-nlxp-text-effects]"}];},
  renderHTML({mark}){
    const a=mark.attrs;const attrs:Record<string,string>={"data-nlxp-text-effects":"true"};
    for(const [key,allowed] of Object.entries(TEXT_EFFECT_VALUES)){if(allowed.includes(a[key]))attrs["data-nlxp-effect-"+key]=a[key];}
    const shadows:Record<string,string>={soft:"1px 1px 2px #0005",medium:"2px 2px 3px #0007",strong:"3px 3px 4px #0009"};
    const glows:Record<string,string>={blue:"0 0 5px #2563eb",gold:"0 0 5px #d97706",purple:"0 0 5px #9333ea"};
    const css:string[]=[];const shadow=[shadows[a.shadow],glows[a.glow]].filter(Boolean).join(",");if(shadow)css.push("text-shadow:"+shadow);
    if(TEXT_EFFECT_VALUES.opacity.includes(a.opacity))css.push("opacity:"+a.opacity);
    if(a.outline==="thin"||a.outline==="medium")css.push("-webkit-text-stroke:"+(a.outline==="thin"?"0.4px":"0.8px")+" currentColor");
    if(TEXT_EFFECT_VALUES.spacing.includes(a.spacing))css.push("letter-spacing:"+a.spacing);
    if(a.underline!=="none"&&TEXT_EFFECT_VALUES.underline.includes(a.underline))css.push("text-decoration-line:underline","text-decoration-style:"+a.underline);
    if(a.caps==="small-caps")css.push("font-variant:small-caps");
    if(css.length)attrs.style=css.join(";");return ["span",attrs,0];
  }
});

const BULLET_STYLES = ["disc", "circle", "square", '"◆  "', '"✓  "', '"➜  "'];
const NUMBER_STYLES = ["decimal", "decimal-leading-zero", "lower-alpha", "upper-alpha", "lower-roman", "upper-roman"];
const ListPresentation = Extension.create({
  name: "nlxpListPresentation",
  addGlobalAttributes() {
    return [{ types: ["bulletList", "orderedList"], attributes: {
      nlxpListStyle: { default: null,
        parseHTML: el => el.style.listStyleType || ({a:"lower-alpha",A:"upper-alpha",i:"lower-roman",I:"upper-roman","1":"decimal"} as Record<string,string>)[el.getAttribute("type") || ""] || null,
        renderHTML: a => typeof a.nlxpListStyle === "string" && a.nlxpListStyle ? {style: `list-style-type:${a.nlxpListStyle}`} : {} },
      nlxpListIndent: { default: null,
        parseHTML: el => el.style.paddingInlineStart || null,
        renderHTML: a => a.nlxpListIndent ? {style:`padding-inline-start:${a.nlxpListIndent}`} : {} },
    }}];
  },
});

const EditableImage=Image.extend({addAttributes(){return {...this.parent?.(),nlxpAlign:{default:"left",parseHTML:el=>el.getAttribute("data-nlxp-align")||"left",renderHTML:a=>{const v=["left","center","right","float-left","float-right"].includes(a.nlxpAlign)?a.nlxpAlign:"left";return {"data-nlxp-align":v,style:v==="float-left"?"display:block;float:left;margin:0 16px 10px 0;max-width:65%;height:auto":v==="float-right"?"display:block;float:right;margin:0 0 10px 16px;max-width:65%;height:auto":`display:block;margin-left:${v==="left"?"0":"auto"};margin-right:${v==="right"?"0":"auto"}`};}},nlxpRotation:{default:0,parseHTML:el=>Number(el.getAttribute("data-nlxp-rotation"))||0,renderHTML:a=>{const n=[0,90,180,270].includes(Number(a.nlxpRotation))?Number(a.nlxpRotation):0;return n?{"data-nlxp-rotation":n,style:`transform:rotate(${n}deg);transform-origin:center center`}:{};}},width:{default:null,parseHTML:el=>el.getAttribute("width") || (el.style.width.endsWith("px") ? String(parseFloat(el.style.width)) : null),renderHTML:a=>a.width?{width:a.width}:{}},height:{default:null,parseHTML:el=>el.getAttribute("height") || (el.style.height.endsWith("px") ? String(parseFloat(el.style.height)) : null),renderHTML:a=>a.height?{height:a.height}:{}}};}});
const PageBreakNode = TiptapNode.create({
  name: "nlxpPageBreak", group: "block", atom: true, selectable: true,
  parseHTML() { return [{tag:"div[data-nlxp-page-break]"}]; },
  renderHTML() { return ["div",{"data-nlxp-page-break":"true",style:"break-after:page;page-break-after:always;border-bottom:1px dashed #aab4bc;margin:20px 0;padding:4px;text-align:center;font-size:12px;color:#526071"},"Page break"]; },
});
const ReferenceBlock = TiptapNode.create({
  name:"nlxpReferenceBlock",group:"block",content:"block+",defining:true,
  addAttributes(){return {kind:{default:"Reference",parseHTML:el=>el.getAttribute("data-nlxp-reference")||"Reference",renderHTML:a=>({"data-nlxp-reference":a.kind})},refId:{default:null,parseHTML:el=>el.getAttribute("id"),renderHTML:a=>a.refId?{id:a.refId}:{} },tocConfig:{default:null,parseHTML:el=>el.getAttribute("data-toc-config"),renderHTML:a=>a.tocConfig?{"data-toc-config":a.tocConfig}:{} },tocLayout:{default:null,parseHTML:el=>el.getAttribute("data-toc-layout"),renderHTML:a=>a.tocLayout?{"data-toc-layout":a.tocLayout}:{} }};},
  parseHTML(){return [{tag:"section[data-nlxp-reference]"}];},
  renderHTML({HTMLAttributes}){return ["section",HTMLAttributes,0];},
});
const SourceIndexMark=Mark.create({name:"nlxpIndexTerm",inclusive:false,addAttributes(){return {term:{default:"",parseHTML:el=>el.getAttribute("data-nlxp-index")||"",renderHTML:a=>({"data-nlxp-index":a.term})}};},parseHTML(){return [{tag:"span[data-nlxp-index]"}];},renderHTML({HTMLAttributes}){return ["span",HTMLAttributes,0];}});
const SourceLinkMark=Mark.create({name:"nlxpSourceLink",inclusive:false,addAttributes(){return {target:{default:"",parseHTML:el=>el.getAttribute("data-nlxp-target")||"",renderHTML:a=>({"data-nlxp-target":a.target})},kind:{default:"cross",parseHTML:el=>el.getAttribute("data-nlxp-link-kind")||"cross",renderHTML:a=>({"data-nlxp-link-kind":a.kind})}};},parseHTML(){return [{tag:"a[data-nlxp-target]",priority:1000}];},renderHTML({HTMLAttributes,mark}){const target=String(mark.attrs.target);return ["a",{...HTMLAttributes,href:/^nlxp-ref-[a-z0-9-]+$/i.test(target)?"#"+target:"#"},0];}});
// Media frames retain their source, alignment and width in the document schema.
function mediaUrl(value:string):string {try {const u=new URL(value.trim());return ["https:","http:"].includes(u.protocol)?u.href:"";}catch{return "";}}
// Only recognized provider URLs can create an iframe. Arbitrary web pages remain links.
function mediaEmbed(value:string):string {
  try {const u=new URL(value);if(!["http:","https:"].includes(u.protocol))return "";
    const h=u.hostname.toLowerCase();let id="";
    if(h==="youtu.be")id=u.pathname.split("/")[1]||"";
    else if(["youtube.com","www.youtube.com","m.youtube.com","www.youtube-nocookie.com","youtube-nocookie.com"].includes(h))id=u.searchParams.get("v")||(/^\/(?:embed|shorts|live)\/([^/]+)/.exec(u.pathname)?.[1]||"");
    if(/^[A-Za-z0-9_-]{11}$/.test(id))return "https://www.youtube-nocookie.com/embed/"+id+"?rel=0";
    if(["vimeo.com","www.vimeo.com","player.vimeo.com"].includes(h)){const m=/^\/(?:video\/)?(\d+)\/?$/.exec(u.pathname);if(m)return "https://player.vimeo.com/video/"+m[1];}
  }catch{}return "";
}
function mediaPlaybackKey(scope:string,frame:HTMLElement){return "neurolxp-media:"+scope+":"+(frame.dataset.nlxpMediaId||frame.querySelector("audio,video")?.getAttribute("src")||"");}
function mediaAction(frame:HTMLElement,action:string,scope:string){
  const player=frame.querySelector<HTMLMediaElement>("audio,video");if(!player){const iframe=frame.querySelector<HTMLIFrameElement>("iframe");if(iframe&&action==="restart"){const src=mediaEmbed(frame.dataset.mediaSource||"");if(src)iframe.src=src;}return;}
  const status=frame.querySelector<HTMLElement>("[data-media-status]");
  const report=(v:string)=>{if(status)status.textContent=v;};
  const key=mediaPlaybackKey(scope,frame);
  const play=()=>{void player.play().then(()=>report("")).catch(()=>report("Playback unavailable. Check the direct media URL, permissions and file format."));};
  if(action==="pause"){player.pause();return;}
  if(action==="play"){play();return;}
  const seek=()=>{let position=0;if(action==="resume"){try{position=Number(localStorage.getItem(key)||0);}catch{}}if(!Number.isFinite(position)||position<0)position=0;try{player.currentTime=Number.isFinite(player.duration)?Math.min(position,Math.max(0,player.duration-.1)):position;}catch{}if(action==="restart"){try{localStorage.removeItem(key);}catch{}}play();};
  if(player.readyState>=1)seek();else{player.addEventListener("loadedmetadata",seek,{once:true});player.load();}
}
const MediaResource = TiptapNode.create({
  name:"nlxpMedia",group:"block",atom:true,selectable:true,draggable:true,
  addAttributes(){return {
    src:{default:"",parseHTML:el=>el.getAttribute("data-media-source")||el.querySelector("audio,video")?.getAttribute("src")||el.getAttribute("src")||""},
    kind:{default:"video",parseHTML:el=>el.getAttribute("data-media-kind")||el.querySelector("audio,video")?.tagName.toLowerCase()||el.tagName.toLowerCase()},
    label:{default:"Media",parseHTML:el=>el.getAttribute("data-media-label")||el.getAttribute("aria-label")||"Media"},
    mediaId:{default:"",parseHTML:el=>el.getAttribute("data-nlxp-media-id")||""},
    align:{default:"left",parseHTML:el=>el.getAttribute("data-media-align")||"left"},
    width:{default:70,parseHTML:el=>Number(el.getAttribute("data-media-width"))||70}
  };},
  parseHTML(){return [{tag:"figure[data-nlxp-media]"},{tag:"video[src]"},{tag:"audio[src]"}];},
  renderHTML({node}){const a=node.attrs;const src=mediaUrl(String(a.src));const align=["left","center","right"].includes(a.align)?a.align:"left";const width=Math.max(20,Math.min(100,Number(a.width)||70));const kind=a.kind==="audio"?"audio":"video";const embed=kind==="video"?mediaEmbed(src):"";
    return ["figure",{"data-nlxp-media":"true","data-nlxp-media-id":a.mediaId,"data-media-label":a.label,"data-media-align":align,"data-media-width":width,"data-media-source":src,"data-media-kind":kind,tabindex:"0",style:`width:${width}%;max-width:100%;margin:12px ${align==="right"?"0":"auto"} 12px ${align==="left"?"0":"auto"}`},
      ...(kind==="video" ? [
        (embed ? ["iframe",{src:embed,title:String(a.label||"Video"),allow:"fullscreen; encrypted-media; picture-in-picture",allowfullscreen:"true",referrerpolicy:"strict-origin-when-cross-origin",style:"display:block;width:100%;aspect-ratio:16/9;border:0"}] : ["video",{src,controls:"controls",preload:"metadata","aria-label":a.label,style:"display:block;width:100%;max-width:100%"}]) as DOMOutputSpec,
        ["div",{"data-media-status":"true",role:"status"}] as DOMOutputSpec
      ] : [
        ["audio",{src,controls:"controls",preload:"metadata","aria-label":a.label,style:"display:block;width:100%;max-width:100%"}] as DOMOutputSpec,
        ["div",{"data-media-status":"true",role:"status"}] as DOMOutputSpec
      ])];
  },
});
type ActivityData={id:string;kind:string;title:string;entries:{label:string;value:string}[];answer?:number;feedback?:string;variant?:string};
function activityData(raw:unknown):ActivityData|null {
  try {const x=typeof raw==="string"?JSON.parse(raw):raw;if(!x||typeof x!=="object"||typeof x.id!=="string"||typeof x.title!=="string"||typeof x.kind!=="string"||!Array.isArray(x.entries)||x.entries.length>30)return null;
    if(!x.entries.every((e:unknown)=>!!e&&typeof e==="object"&&"label" in e&&"value" in e&&typeof e.label==="string"&&typeof e.value==="string"))return null;
    return x as ActivityData;
  }catch{return null;}
}
const CHART_TYPES = ["Column", "Bar", "Line", "Area", "Pie", "Doughnut", "Scatter", "Radar"];
const INFO_TYPES = ["Process", "Timeline", "Comparison", "Key facts", "Hierarchy", "Cycle"];
const FORMULA_PATTERNS: Record<string,string> = {
  "Fraction":"a/b", "Square root":"√(x)", "Nth root":"ⁿ√(x)", "Power":"xⁿ", "Subscript":"x₁", "Quadratic equation":"x = (−b ± √(b² − 4ac))/(2a)", "Pythagorean theorem":"a² + b² = c²", "Binomial theorem":"(a + b)ⁿ = Σ C(n,k)aⁿ⁻ᵏbᵏ", "Summation":"Σᵢ₌₁ⁿ aᵢ", "Product":"Πᵢ₌₁ⁿ aᵢ", "Integral":"∫ₐᵇ f(x) dx", "Double integral":"∬ f(x,y) dx dy", "Derivative":"dy/dx", "Partial derivative":"∂f/∂x", "Limit":"limₓ→₀ f(x)", "Matrix":"[ a  b ; c  d ]", "Determinant":"| a  b ; c  d |", "Vector":"v = (x, y, z)", "Set notation":"A ∩ B ⊆ A ∪ B", "Inequality":"a ≤ x ≤ b", "Trigonometry":"sin²θ + cos²θ = 1", "Euler identity":"eⁱᵖⁱ + 1 = 0", "Logarithm":"logₐ(xy) = logₐx + logₐy", "Mean":"x̄ = Σxᵢ/n", "Variance":"σ² = Σ(xᵢ − μ)²/n", "Probability":"P(A|B) = P(A ∩ B)/P(B)", "Normal distribution":"f(x) = e⁻⁽ˣ⁻μ⁾²/⁽²σ²⁾/(σ√(2π))", "Physics":"F = ma", "Energy":"E = mc²", "Ohm’s law":"V = IR", "Chemical reaction":"2H₂ + O₂ → 2H₂O", "Custom":"" };
// Compact equation rendering shared by the editor and exported HTML.
function fractionParts(expression:string):{prefix:string;numerator:string;denominator:string}|null {
  const eq=expression.indexOf("=");
  const prefix=eq>=0?expression.slice(0,eq+1)+" ":"";
  const body=(eq>=0?expression.slice(eq+1):expression).trim();
  let depth=0, slash=-1;
  for(let i=0;i<body.length;i++){const ch=body[i];if("([{".includes(ch))depth++;else if(")]}".includes(ch))depth--;else if(ch==="/"&&depth===0){if(slash>=0)return null;slash=i;}}
  if(slash<=0||slash===body.length-1)return null;
  const unwrap=(s:string)=>{s=s.trim();if(!s.startsWith("(")||!s.endsWith(")"))return s;let d=0;for(let i=0;i<s.length;i++){if(s[i]==="(")d++;if(s[i]===")")d--;if(d===0&&i<s.length-1)return s;}return s.slice(1,-1);};
  return {prefix,numerator:unwrap(body.slice(0,slash)),denominator:unwrap(body.slice(slash+1))};
}
const fractionStyle="display:inline-flex;flex-direction:column;vertical-align:middle;text-align:center;line-height:1.15;margin:0 .15em;max-width:100%";
const numeratorStyle="display:block;border-bottom:1.5px solid currentColor;padding:0 .22em .12em";
const denominatorStyle="display:block;padding:.12em .22em 0";
const equationStyle="display:inline-block;max-width:100%;vertical-align:middle;font-weight:700;font-family:Cambria Math, STIX Two Math, serif;white-space:pre-wrap;line-height:1.3;overflow-wrap:anywhere";
function equationSpec(expression:string):DOMOutputSpec {
  const f=fractionParts(expression);
  return ["span",{style:equationStyle},...(f?[...(f.prefix?[f.prefix]:[]),["span",{style:fractionStyle},["span",{style:numeratorStyle},f.numerator],["span",{style:denominatorStyle},f.denominator]] as DOMOutputSpec]:[expression])];
}
function EquationPreview({expression}:{expression:string}){const f=fractionParts(expression);return <span className="nlx-equation-sample">{f?<>{f.prefix}<span className="nlx-fraction"><span>{f.numerator}</span><span>{f.denominator}</span></span></>:expression}</span>;}
const InlineEquation=TiptapNode.create({
  name:"nlxpEquation",group:"inline",inline:true,atom:true,selectable:true,
  addAttributes(){return {payload:{default:null,parseHTML:el=>activityData(el.getAttribute("data-nlxp-payload")),renderHTML:a=>({"data-nlxp-payload":JSON.stringify(a.payload)})}};},
  parseHTML(){return [{tag:"span[data-nlxp-equation]"}];},
  renderHTML({node}){const a=activityData(node.attrs.payload);const expression=a?.entries[0]?.value||"";return ["span",{"data-nlxp-equation":"true","data-nlxp-payload":JSON.stringify(a),"aria-label":expression,title:"Select or double-click to edit equation",style:"display:inline-block;vertical-align:middle;max-width:100%"},equationSpec(expression)];},
  renderText({node}){return activityData(node.attrs.payload)?.entries[0]?.value||"";},
});

const ACTIVITY_COLORS=["#2d4cc8","#00897b","#d97706","#9c4dcc","#d14c67","#426a89"];
function chartSpec(a:ActivityData):DOMOutputSpec {
  const values=a.entries.map(e=>Math.max(0,Number.isFinite(Number(e.value))?Number(e.value):0)), max=Math.max(1,...values), total=values.reduce((x,y)=>x+y,0), kind=a.variant||"Bar";
  const svg=(tag:string,attrs:Record<string,unknown>,...children:DOMOutputSpec[]):DOMOutputSpec=>["http://www.w3.org/2000/svg "+tag,attrs,...children];
  const shapes:DOMOutputSpec[]=[]; const color=(i:number)=>ACTIVITY_COLORS[i%ACTIVITY_COLORS.length];
  if(kind==="Pie"||kind==="Doughnut") {let offset=0; const radius=kind==="Pie"?55:76, stroke=kind==="Pie"?110:45; values.forEach((v,i)=>{const length=total? v/total*2*Math.PI*radius:0;shapes.push(svg("circle",{cx:210,cy:115,r:radius,fill:"none",stroke:color(i),"stroke-width":stroke,"stroke-dasharray":`${length} ${2*Math.PI*radius-length}`,"stroke-dashoffset":-offset,transform:"rotate(-90 210 115)"}));offset+=length;});}
  else if(kind==="Radar"){const n=values.length;const point=(i:number,r:number)=>[210+Math.sin(i*2*Math.PI/n)*r,115-Math.cos(i*2*Math.PI/n)*r]; for(const r of [30,60,90])shapes.push(svg("polygon",{points:values.map((_,i)=>point(i,r).join(",")).join(" "),fill:"none",stroke:"#c4c4c4"}));shapes.push(svg("polygon",{points:values.map((v,i)=>point(i,v/max*90).join(",")).join(" "),fill:"#2d4cc8","fill-opacity":.25,stroke:"#2d4cc8","stroke-width":2}));}
  else if(kind==="Bar"){const step=190/values.length;values.forEach((v,i)=>{shapes.push(svg("rect",{x:30,y:15+i*step,width:v/max*355,height:Math.max(2,step-5),fill:color(i),rx:2}));});}
  else {const step=350/values.length;const pts=values.map((v,i)=>[40+step*(i+.5),205-v/max*180]);shapes.push(svg("path",{d:"M 30 15 V 205 H 405",stroke:"#87929d",fill:"none"}));if(kind==="Line"||kind==="Area"){if(kind==="Area")shapes.push(svg("polygon",{points:`${pts[0][0]},205 ${pts.map(p=>p.join(",")).join(" ")} ${pts[pts.length-1][0]},205`,fill:"#2d4cc8","fill-opacity":.18}));shapes.push(svg("polyline",{points:pts.map(p=>p.join(",")).join(" "),stroke:"#2d4cc8","stroke-width":3,fill:"none"}));}pts.forEach(([x,y],i)=>shapes.push(kind==="Column"?svg("rect",{x:x-step*.3,y,width:step*.6,height:205-y,fill:color(i),rx:2}):svg("circle",{cx:x,cy:y,r:4,fill:color(i)})));}
  return ["div",{style:"margin:12px 0"},svg("svg",{viewBox:"0 0 420 230",width:"100%",height:"230",role:"img","aria-label":a.title+" — "+kind},...shapes),["div",{style:"display:flex;flex-wrap:wrap;gap:8px 16px"},...a.entries.map((e,i)=>["span",{style:"display:inline-flex;align-items:center;gap:6px;font-size:13px"},["span",{style:`width:10px;height:10px;background:${color(i)};display:inline-block;border-radius:2px`}],`${e.label}: ${e.value}`] as DOMOutputSpec)]];
}
function infographicSpec(a:ActivityData):DOMOutputSpec {const kind=a.variant||"Process";return ["div",{style:`display:grid;grid-template-columns:${kind==="Comparison"||kind==="Key facts"?"repeat(2,minmax(0,1fr))":"1fr"};gap:12px;margin:12px 0`},...a.entries.map((e,i)=>["div",{style:`border:1px solid #d0d8e0;border-left:5px solid ${ACTIVITY_COLORS[i%6]};border-radius:8px;padding:12px;background:#f6f8fb;${kind==="Hierarchy"?`margin-left:${Math.min(i,4)*12}px`:""}`},["div",{style:"font-size:12px;color:#526071;font-weight:600"},kind==="Timeline"?`Milestone ${i+1}`:kind==="Cycle"?`Phase ${i+1} ↻`:kind==="Process"?`Step ${i+1}`:kind==="Hierarchy"?`Level ${i+1}`:kind==="Comparison"?`Option ${i+1}`:"Key fact"],["strong",{},e.label],["p",{style:"margin:5px 0 0;white-space:pre-wrap"},e.value]] as DOMOutputSpec)];}
const SYMBOL_GROUPS: {name:string; symbols:string[]}[] = [
  {name:"Common operators",symbols:["+","−","×","÷","±","∓","=","≠","≈","≡","<",">","≤","≥","∞","√","∛","∜","%","‰"]},
  {name:"Greek letters",symbols:Array.from("αβγδεζηθικλμνξοπρστυφχψωΓΔΘΛΞΠΣΦΨΩ")},
  {name:"Calculus and sets",symbols:Array.from("∑∏∫∬∭∮∂∇∆∈∉∋⊂⊃⊆⊇∪∩∅∀∃¬∧∨⊕⊗∝")},
  {name:"Arrows and geometry",symbols:Array.from("←→↑↓↔↕⇒⇔↦∠∟⊥∥°′″△□○")},
  {name:"Powers and numbers",symbols:Array.from("⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉½⅓⅔¼¾ℕℤℚℝℂ")},
];
function SymbolPicker({onApply,onClose}:{onApply:(v:string)=>void;onClose:()=>void}) {
  const [category,setCategory]=useState(0); const [value,setValue]=useState("");
  const field=useRef<HTMLTextAreaElement>(null);
  const add=(symbol:string)=>{const start=field.current?.selectionStart??value.length;const end=field.current?.selectionEnd??start;setValue(value.slice(0,start)+symbol+value.slice(end));requestAnimationFrame(()=>{field.current?.focus();field.current?.setSelectionRange(start+symbol.length,start+symbol.length);});};
  return <div className="nlx-modal-backdrop"><div className="nlx-dialog nlx-symbol-dialog" role="dialog" aria-modal="true" aria-label="Mathematical symbols"><div className="nlx-dialog-heading"><h2>Mathematical symbols</h2><Tool label="Close" action={onClose}><X/></Tool></div><p>Choose a symbol to add it to your expression.</p><div className="nlx-symbol-tabs" role="group" aria-label="Symbol categories">{SYMBOL_GROUPS.map((g,i)=><button type="button" key={g.name} aria-pressed={category===i} onMouseDown={e=>e.preventDefault()} onClick={()=>setCategory(i)}>{g.name}</button>)}</div><div className="nlx-symbol-grid">{SYMBOL_GROUPS[category].symbols.map((symbol,i)=><button type="button" key={`${symbol}-${i}`} title={`Insert ${symbol}`} aria-label={`Insert ${symbol}`} onMouseDown={e=>e.preventDefault()} onClick={()=>add(symbol)}>{symbol}</button>)}</div><label>Expression<textarea ref={field} value={value} onChange={e=>setValue(e.target.value)} placeholder="Select symbols or type here"/></label><div className="nlx-dialog-actions"><Tool label="Clear" className="nlx-text-tool" action={()=>setValue("")}>Clear</Tool><Tool label="Cancel" className="nlx-text-tool" action={onClose}>Cancel</Tool><Tool label="Insert symbols" className="nlx-text-tool nlx-dialog-primary" disabled={!value.trim()} action={()=>onApply(value)}>Insert</Tool></div></div></div>;
}
function ActivityBuilder({initial,onApply,onClose}:{initial:ActivityData;onApply:(a:ActivityData)=>void;onClose:()=>void}) {
  const [a,setA]=useState<ActivityData>(()=>({...initial,variant:initial.variant||(initial.kind==="Chart"?"Bar":initial.kind==="Infographic"?"Process":initial.kind==="Equation"?"Custom":undefined),entries:initial.entries.map(e=>({...e}))})); const [error,setError]=useState("");
  const quiz=["Multiple Choice","True/False","Matching"].includes(a.kind), choice=quiz&&a.kind!=="Matching", chart=a.kind==="Chart", infographic=a.kind==="Infographic", math=a.kind==="Equation", practice=["Exercise","Reflection","Discussion","Task","Assignment","Submission","Case Study"].includes(a.kind);
  const patch=(p:Partial<ActivityData>)=>setA(old=>({...old,...p})); const row=(i:number,key:"label"|"value",value:string)=>setA(old=>({...old,entries:old.entries.map((e,j)=>j===i?{...e,[key]:value}:e)}));
  const apply=()=>{if((!math&&!a.title.trim())||!a.entries.length||a.entries.some(e=>!e.label.trim()||(!choice&&!e.value.trim()))){setError("Complete the title and all required fields.");return;}if(chart&&(a.entries.some(e=>!Number.isFinite(Number(e.value))||Number(e.value)<0)||!a.entries.some(e=>Number(e.value)>0))){setError("Enter non-negative numbers with at least one positive value.");return;}if(quiz&&a.entries.length<2){setError("Add at least two answers.");return;}onApply(a);};
  return <div className="nlx-modal-backdrop"><div className={`nlx-dialog nlx-insert-builder ${choice?"nlx-choice-builder":""}`} role="dialog" aria-modal="true" aria-label={a.kind}><div className="nlx-dialog-heading"><h2>{a.kind} builder</h2><Tool label="Close" action={onClose}><X/></Tool></div><p>{quiz?"Write the question, configure the answers and feedback.":chart?"Choose a chart type and enter the numeric dataset.":infographic?"Choose a layout and explain each item.":math?"Choose a formula pattern and edit its expression.":practice?"Configure the learner activity. Preview responses are not submitted to the LMS.":"Configure each item and its content."}</p>
  {(chart||infographic||math)&&<div className="nlx-form-select-field"><span>{math?"Formula pattern":"Layout"}</span><StyleSelect label={math?"Formula pattern":"Layout"} value={a.variant||""} options={chart?CHART_TYPES:infographic?INFO_TYPES:Object.keys(FORMULA_PATTERNS)} onChange={v=>patch(math?{variant:v,entries:[{label:"Expression",value:FORMULA_PATTERNS[v]}]}:{variant:v})}/></div>}
  {!math&&<label>{quiz?"Question / statement":"Title"}<input value={a.title} onChange={e=>patch({title:e.target.value})}/></label>}
  <div className="nlx-builder-rows">{a.entries.map((e,i)=><div key={i} className={`nlx-builder-row ${choice?"nlx-choice-row":""} ${chart||a.kind==="Matching"?"nlx-paired-row":""}`}><span className="nlx-builder-index">{i+1}</span><div className="nlx-builder-fields">{!math&&<label>{choice?`Answer ${i+1}`:chart?"Category":a.kind==="Matching"?"Term":practice?"Field":"Label"}<input readOnly={a.kind==="True/False"||practice} value={e.label} onChange={x=>row(i,"label",x.target.value)}/></label>}{!choice&&<label>{math?"Editable expression":chart?"Value":a.kind==="Matching"?"Matching answer":"Content"}{chart?<input type="number" min="0" step="any" value={e.value} onChange={x=>row(i,"value",x.target.value)}/>:<textarea value={e.value} onChange={x=>row(i,"value",x.target.value)}/>}</label>}{choice&&<label className="nlx-correct-choice"><input type="radio" name="correct-answer" aria-label={`Mark answer ${i+1} as correct`} checked={a.answer===i} onChange={()=>patch({answer:i})}/><span>Correct</span></label>}</div>{!practice&&!math&&a.kind!=="True/False"&&a.entries.length>(quiz?2:1)&&<Tool label="Remove item" action={()=>patch({entries:a.entries.filter((_,j)=>j!==i),answer:choice?Math.max(0,Math.min((a.answer??0)-(i<(a.answer??0)?1:0),a.entries.length-2)):a.answer})}><Trash2/></Tool>}</div>)}</div>
  {!practice&&!math&&a.kind!=="True/False"&&a.entries.length<30&&<Tool label="Add item" className="nlx-text-tool" action={()=>patch({entries:[...a.entries,{label:"",value:""}]})}><Plus/> Add {choice?"answer":"item"}</Tool>}
  {quiz&&<label>Feedback / explanation<textarea value={a.feedback||""} onChange={e=>patch({feedback:e.target.value})}/></label>}
  {(chart||infographic)&&a.entries.length>0&&<div className="nlx-builder-preview"><strong>Data preview</strong>{a.entries.map((e,i)=><div key={i}>{e.label||"Category"} — {e.value||"0"}</div>)}</div>}
  {math&&<div className="nlx-builder-preview"><EquationPreview expression={a.entries[0]?.value||""}/></div>}
  {error&&<p role="alert" className="nlx-support-error">{error}</p>}<div className="nlx-dialog-actions"><Tool label="Cancel" className="nlx-text-tool" action={onClose}>Cancel</Tool><Tool label="Apply" className="nlx-text-tool nlx-dialog-primary" action={apply}>Apply</Tool></div></div></div>;
}
function CropDialog({src,onApply,onClose}:{src:string;onApply:(src:string)=>void;onClose:()=>void}) {
 const [rect,setRect]=useState({x:0,y:0,w:1,h:1});const start=useRef<{x:number;y:number}|null>(null);const image=useRef<HTMLImageElement>(null);const [error,setError]=useState("");
 const point=(e:ReactPointerEvent<HTMLDivElement>)=>{const r=e.currentTarget.getBoundingClientRect();return {x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))};};
 return <div className="nlx-modal-backdrop"><div className="nlx-dialog nlx-insert-builder" role="dialog" aria-modal="true" aria-label="Crop image"><div className="nlx-dialog-heading"><h2>Crop image</h2><Tool label="Close" action={onClose}><X/></Tool></div><p>Drag across the image to select the area to keep.</p><div className="nlx-crop-stage" onPointerDown={e=>{start.current=point(e);e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{if(!start.current)return;const p=point(e),s=start.current;setRect({x:Math.min(p.x,s.x),y:Math.min(p.y,s.y),w:Math.abs(p.x-s.x),h:Math.abs(p.y-s.y)});}} onPointerUp={()=>{start.current=null;}} onPointerCancel={()=>{start.current=null;}}><img ref={image} src={src} alt="Image to crop" draggable={false}/><div className="nlx-crop-selection" style={{left:`${rect.x*100}%`,top:`${rect.y*100}%`,width:`${rect.w*100}%`,height:`${rect.h*100}%`}}/></div><p>{Math.round(rect.w*100)}% width × {Math.round(rect.h*100)}% height</p>{error&&<p role="alert">{error}</p>}<div className="nlx-dialog-actions"><Tool label="Reset" className="nlx-text-tool" action={()=>setRect({x:0,y:0,w:1,h:1})}>Reset</Tool><Tool label="Cancel" className="nlx-text-tool" action={onClose}>Cancel</Tool><Tool label="Apply crop" className="nlx-text-tool" action={()=>{try{const im=image.current;if(!im?.naturalWidth||rect.w<.01||rect.h<.01)throw new Error("Select a larger crop area.");const c=document.createElement("canvas");c.width=Math.max(1,Math.round(im.naturalWidth*rect.w));c.height=Math.max(1,Math.round(im.naturalHeight*rect.h));c.getContext("2d")!.drawImage(im,im.naturalWidth*rect.x,im.naturalHeight*rect.y,im.naturalWidth*rect.w,im.naturalHeight*rect.h,0,0,c.width,c.height);onApply(c.toDataURL("image/png"));}catch{setError("Unable to crop this image. Select a valid area; remote images may need to be uploaded locally first.");}}}>Apply crop</Tool></div></div></div>;
}

const LearningActivity=TiptapNode.create({
  name:"nlxpActivity",group:"block",atom:true,selectable:true,draggable:true,
  addAttributes(){return {payload:{default:null,parseHTML:el=>activityData(el.getAttribute("data-nlxp-payload")),renderHTML:a=>({"data-nlxp-payload":JSON.stringify(a.payload)})}};},
  parseHTML(){return [{tag:"section[data-nlxp-activity]"}];},
  renderHTML({node}){
    const a=activityData(node.attrs.payload);if(!a)return ["section",{"data-nlxp-activity":"true"},"Invalid activity"];
    if(a.kind==="Equation")return ["section",{"data-nlxp-activity":"true","data-nlxp-payload":JSON.stringify(a),"data-nlxp-legacy-equation":"true",style:"display:block;margin:4px 0;max-width:100%"},equationSpec(a.entries[0]?.value||"")];
    const children:DOMOutputSpec[]=[];
    if(["Multiple Choice","True/False"].includes(a.kind)){
      for(let i=0;i<a.entries.length;i++)children.push(["label",{style:"display:flex;gap:8px;align-items:center;margin:7px 0"},["input",{type:"radio",name:"nlxp-"+a.id,value:String(i),"data-nlxp-answer":"true"}],a.entries[i].label]);
      children.push(["button",{type:"button","data-nlxp-check":"true",style:"padding:7px 12px;border:1px solid #aab4bc;border-radius:5px;background:#dfe6e9;color:#374151"},"Check answer"],["p",{"data-nlxp-result":"true",role:"status"},""]);
    }else if(a.kind==="Matching"){
      const options=[...new Set(a.entries.map(e=>e.value))].sort((x,y)=>x.localeCompare(y));
      for(let i=0;i<a.entries.length;i++)children.push(["label",{style:"display:flex;gap:12px;align-items:center;margin:7px 0"},["span",{},a.entries[i].label],["select",{"data-nlxp-match":String(i)},["option",{value:""},"Select match"],...options.map(v=>["option",{value:v},v] as DOMOutputSpec)]]);
      children.push(["button",{type:"button","data-nlxp-check":"true"},"Check matches"],["p",{"data-nlxp-result":"true",role:"status"},""]);
    }else if(a.kind==="Chart"&&a.entries.length){children.push(chartSpec(a));
    }else if(a.kind==="Infographic"){children.push(infographicSpec(a));
    }else if(a.kind==="Equation"){children.push(equationSpec(a.entries[0]?.value||""));
    }else if(["Decision","Branching"].includes(a.kind)){
      for(let i=0;i<a.entries.length;i++)children.push(["button",{type:"button","data-nlxp-scenario":String(i),style:"display:block;margin:8px 0;padding:8px 12px"},a.entries[i].label]);
      children.push(["p",{"data-nlxp-result":"true",role:"status"},"Choose an option to see its outcome."]);
    }else if(["Exercise","Reflection","Discussion","Task","Assignment","Submission","Case Study"].includes(a.kind)){
      for(const e of a.entries)children.push(["div",{style:"margin:8px 0"},["strong",{},e.label],["p",{style:"white-space:pre-wrap;margin:3px 0 8px"},e.value]]);
      if(a.kind==="Submission")children.push(["label",{style:"display:block;margin:10px 0"},"Choose a file for local preview",["input",{type:"file","data-nlxp-submission":"true",style:"display:block;max-width:100%"}]], ["p",{style:"font-size:12px;color:#526071"},"Preview only — files are not uploaded to the LMS."]);
      else if(["Exercise","Reflection","Discussion"].includes(a.kind))children.push(["label",{style:"display:block;margin:10px 0"},"Your response (preview only)",["textarea",{rows:3,style:"display:block;width:100%;border:1px solid #aab4bc;border-radius:6px;padding:8px"}]]);
      else if(a.kind==="Task")children.push(["label",{style:"display:flex;gap:8px;align-items:center"},["input",{type:"checkbox"}],"Mark task complete (preview only)"]);
    }else if(a.kind==="Flip Cards"){for(const e of a.entries)children.push(["details",{style:"border:1px solid #aab4bc;border-radius:8px;padding:12px;margin:8px 0"},["summary",{},e.label+" — reveal answer"],["p",{},e.value]]);
    }else if(a.kind==="Tabs"){
      children.push(["div",{role:"group","aria-label":"Activity tabs",style:"display:flex;gap:8px;flex-wrap:wrap"},...a.entries.map((e,i)=>["button",{type:"button","data-nlxp-activity-tab":String(i),"aria-pressed":i===0?"true":"false"},e.label] as DOMOutputSpec)]);
      for(let i=0;i<a.entries.length;i++)children.push(["p",{"data-nlxp-activity-panel":String(i),...(i?{hidden:"hidden"}:{})},a.entries[i].value]);
    }else{for(const e of a.entries)children.push(["details",{style:"margin:8px 0"},["summary",{},e.label],["p",{},e.value]]);}
    return ["section",{"data-nlxp-activity":"true","data-nlxp-payload":JSON.stringify(a),style:"padding:14px;border:1px solid #aab4bc;border-radius:8px;margin:12px 0"},["strong",{},a.title],...children];
  },
});
function Tool({ label, children, action, active = false, disabled = false, className = "" }: {
  label: string; children: ReactNode; action: () => void; active?: boolean; disabled?: boolean; className?: string;
}) {
  return <button type="button" className={`nlx-tool ${active ? "is-active" : ""} ${className}`} aria-label={label} title={label} aria-pressed={active || undefined} disabled={disabled} onMouseDown={e => e.preventDefault()} onClick={action}>{children}</button>;
}

function Menu({ label, children, options, className = "" }: { label: string; children: ReactNode; options: { label: string; action: () => void }[]; className?: string }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({left: 0, top: 0, maxHeight: 260, minWidth: 160});
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (e.target instanceof Node && !ref.current?.contains(e.target)) setOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); trigger.current?.focus(); } };
    const close = (e: Event) => { if (e.target instanceof Node && ref.current?.contains(e.target)) return; setOpen(false); };
    window.addEventListener("scroll", close, true); window.addEventListener("resize", close);
    document.addEventListener("pointerdown", outside); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); window.removeEventListener("scroll", close, true); window.removeEventListener("resize", close); };
  }, [open]);
  return <div className={`nlx-menu-wrap ${className}`} ref={ref}>
    <button ref={trigger} type="button" className="nlx-tool nlx-menu-trigger" title={label} aria-label={label} aria-expanded={open} aria-controls={open ? id : undefined} onMouseDown={e => e.preventDefault()} onClick={() => { const r = trigger.current?.getBoundingClientRect(); if (r) { const h = Math.min(260, options.length * 38 + 10); const up = window.innerHeight-r.bottom < h && r.top > h; setPosition({left: Math.max(8, Math.min(r.left, window.innerWidth-228)), top: up ? Math.max(8,r.top-h-5) : r.bottom+5, maxHeight: up ? Math.min(h,r.top-10) : Math.max(70,Math.min(260,window.innerHeight-r.bottom-12)), minWidth: Math.max(160,r.width)}); } setOpen(v => !v); }}>{children}<ChevronDown size={15}/></button>
    {open && <div className="nlx-menu" id={id} style={{position:"fixed", ...position, right:"auto", bottom:"auto"}}>{options.map((option, i) => <button type="button" key={`${option.label}-${i}`} onMouseDown={e => e.preventDefault()} onClick={() => { setOpen(false); option.action(); }}>{option.label}</button>)}</div>}
  </div>;
}

// Style-only dropdown: in-flow list avoids clipping inside the dialog.
function StyleSelect({label,value,options,onChange}:{label:string;value:string;options:string[];onChange:(v:string)=>void}) {
  const [open,setOpen]=useState(false); const ref=useRef<HTMLDivElement>(null); const trigger=useRef<HTMLButtonElement>(null); const id=useId();
  useEffect(()=>{if(!open)return;const close=(e:PointerEvent)=>{if(e.target instanceof Node&&!ref.current?.contains(e.target))setOpen(false);};document.addEventListener("pointerdown",close);return()=>document.removeEventListener("pointerdown",close);},[open]);
  return <div ref={ref} className="nlx-style-select" onKeyDown={e=>{if(e.key==="Escape"&&open){e.preventDefault();e.stopPropagation();setOpen(false);trigger.current?.focus();}}}><button ref={trigger} type="button" className="nlx-style-select-trigger" aria-label={label+": "+value} aria-expanded={open} aria-controls={open?id:undefined} onClick={()=>setOpen(v=>!v)}><span>{value||"Select an option"}</span><ChevronDown size={15}/></button>{open&&<div id={id} className="nlx-style-select-options" aria-label={label}>{options.map(option=><button key={option} type="button" aria-pressed={option===value} onClick={()=>{onChange(option);setOpen(false);trigger.current?.focus();}}><span>{option}</span>{option===value&&<CheckCheck size={15}/>}</button>)}</div>}</div>;
}

const NEURO_COLORS=["#000000","#374151","#64748b","#94a3b8","#dfe6e9","#ffffff","#2d4cc8","#2563eb","#0891b2","#0f766e","#16a34a","#84cc16","#eab308","#f59e0b","#ea580c","#dc2626","#be185d","#9333ea","#fca5a5","#fed7aa","#fef08a","#bbf7d0","#bae6fd","#ddd6fe"];
function normalizeHex(value:string){return /^#[0-9a-f]{6}$/i.test(value)?value.toLowerCase():"#374151";}
// Shared click-and-pick HSV spectrum for every existing colour field.
function hexToHsv(hex:string){
  const [r,g,b]=normalizeHex(hex).slice(1).match(/../g)!.map(x=>parseInt(x,16)/255);
  const v=Math.max(r,g,b),d=v-Math.min(r,g,b);
  let h=0;if(d)h=60*(v===r?((g-b)/d+6)%6:v===g?(b-r)/d+2:(r-g)/d+4);
  return {h,s:v?d/v:0,v};
}
function hsvToHex(h:number,s:number,v:number){
  const f=(n:number)=>{const k=(n+h/60)%6;return Math.round(255*(v-v*s*Math.max(0,Math.min(k,4-k,1)))).toString(16).padStart(2,"0");};
  return "#"+f(5)+f(3)+f(1);
}
function NeuroColor({label,value,onColor,children,onClear}:{label:string;value:string;onColor:(v:string)=>void;children?:ReactNode;onClear?:()=>void}){
  const [open,setOpen]=useState(false),[hsv,setHsv]=useState(()=>hexToHsv(value));
  const [position,setPosition]=useState({left:8,top:8});
  const ref=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null);
  const id=useId();
  const picked=hsvToHex(hsv.h,hsv.s,hsv.v);
  const eye=typeof window!=="undefined"?(window as Window & {EyeDropper?:new()=>{open:()=>Promise<{sRGBHex:string}>}}).EyeDropper:undefined;
  const choose=(v:string)=>{if(!/^#[0-9a-f]{6}$/i.test(v))return;setHsv(hexToHsv(v));setOpen(false);onColor(v.toLowerCase());};
  const locate=()=>{const r=trigger.current?.getBoundingClientRect(),p=panel.current;if(!r)return;const w=p?.offsetWidth||264,h=p?.offsetHeight||310;const below=r.bottom+8,above=r.top-h-8;setPosition({left:Math.max(8,Math.min(r.left,window.innerWidth-w-8)),top:Math.max(8,Math.min(below+h<=window.innerHeight-8?below:above>=8?above:window.innerHeight-h-8,window.innerHeight-h-8))});};
  useEffect(()=>{if(!open)return;locate();const outside=(e:PointerEvent)=>{if(e.target instanceof Node&&!ref.current?.contains(e.target))setOpen(false);};document.addEventListener("pointerdown",outside);window.addEventListener("resize",locate);window.addEventListener("scroll",locate,true);return()=>{document.removeEventListener("pointerdown",outside);window.removeEventListener("resize",locate);window.removeEventListener("scroll",locate,true);};},[open]);
  const point=(e:ReactPointerEvent<HTMLDivElement>)=>{const r=e.currentTarget.getBoundingClientRect();return {h:hsv.h,s:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),v:1-Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))};};
  return <div ref={ref} className={`nlx-neuro-color ${children?"nlx-color-toolbar":"nlx-color-field"}`} onKeyDown={e=>{if(e.key==="Escape"&&open){e.preventDefault();e.stopPropagation();setOpen(false);trigger.current?.focus();}}}>
    <button ref={trigger} type="button" title={label} aria-label={label} aria-expanded={open} aria-controls={open?id:undefined} className={children?"nlx-tool":"nlx-style-select-trigger"} onMouseDown={e=>e.preventDefault()} onClick={()=>{if(!open){setHsv(hexToHsv(value));locate();}setOpen(v=>!v);}}>{children||<><span className="nlx-color-current"><i style={{background:normalizeHex(value)}}/>{normalizeHex(value).toUpperCase()}</span><ChevronDown size={15}/></>}</button>
    {open&&<div ref={panel} id={id} className="nlx-neuro-palette nlx-spectrum-palette" style={{position:"fixed",...position}} aria-label={label}>
      <div className="nlx-palette-heading"><strong>{label}</strong><button type="button" className="nlx-tool" aria-label="Close colour picker" onClick={()=>setOpen(false)}><X size={15}/></button></div>
      <div className="nlx-spectrum-area" role="group" aria-label="Colour spectrum" tabIndex={0} style={{background:`linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,hsl(${hsv.h},100%,50%))`}} onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);setHsv(point(e));}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))setHsv(point(e));}} onPointerUp={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId)){const next=point(e);e.currentTarget.releasePointerCapture(e.pointerId);choose(hsvToHex(next.h,next.s,next.v));}}} onKeyDown={e=>{const delta=.025;if(e.key==="Enter"||e.key===" "){e.preventDefault();choose(picked);}else if(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)){e.preventDefault();setHsv(old=>({...old,s:Math.max(0,Math.min(1,old.s+(e.key==="ArrowRight"?delta:e.key==="ArrowLeft"?-delta:0))),v:Math.max(0,Math.min(1,old.v+(e.key==="ArrowUp"?delta:e.key==="ArrowDown"?-delta:0)))}));}}}>
        <span className="nlx-spectrum-point" style={{left:`${hsv.s*100}%`,top:`${(1-hsv.v)*100}%`}}/>
      </div>
      <input className="nlx-spectrum-hue" aria-label="Hue" type="range" min={0} max={359} step={1} value={Math.round(hsv.h)%360} onChange={e=>setHsv(old=>({...old,h:Number(e.target.value)}))}/>
      <div className="nlx-spectrum-current"><button type="button" className="nlx-tool" aria-label="Pick colour from screen" title={eye?"Pick colour from screen":"Eyedropper unavailable in this browser"} disabled={!eye} onMouseDown={e=>e.preventDefault()} onClick={async()=>{if(!eye)return;try{const result=await new eye().open();choose(result.sRGBHex);}catch{}}}><Paintbrush size={16}/></button><button type="button" className="nlx-spectrum-sample" title="Use selected colour" aria-label="Use selected colour" style={{background:picked}} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(picked)}/><span>{picked.toUpperCase()}</span></div>
      <div className="nlx-palette-grid">{NEURO_COLORS.map(c=><button type="button" key={c} aria-label={c} aria-pressed={picked===c} title={c} style={{background:c}} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(c)}/>)}</div>
      {onClear&&<button type="button" className="nlx-tool nlx-shading-clear" onMouseDown={e=>e.preventDefault()} onClick={()=>{setOpen(false);onClear();}}>No shading</button>}
    </div>}
  </div>;
}
function ColorTool({label,children,value,onColor}:{label:string;children:ReactNode;value:string;onColor:(v:string)=>void}){return <NeuroColor label={label} value={value} onColor={onColor}>{children}</NeuroColor>;}


function patchBlocks(editor: Editor, attributes: Record<string, unknown> | ((attrs: Record<string, unknown>) => Record<string, unknown>)) {
  const { state, view } = editor;
  const { from, to, $from } = state.selection;
  const tr = state.tr;
  const change = (pos: number, attrs: Record<string, unknown>) => tr.setNodeMarkup(pos, undefined, { ...attrs, ...(typeof attributes === "function" ? attributes(attrs) : attributes) });
  if (from === to) {
    for (let depth = $from.depth; depth > 0; depth--) {
      const node = $from.node(depth);
      if (node.type.name === "paragraph" || node.type.name === "heading") { change($from.before(depth), node.attrs); break; }
    }
  } else state.doc.nodesBetween(from, to, (node, pos) => { if (node.type.name === "paragraph" || node.type.name === "heading") { change(pos, node.attrs); return false; } });
  if (tr.docChanged) view.dispatch(tr);
  editor.commands.focus();
}

function looksLikeHtmlSource(source:string){return /<(?:!doctype\s+html|\/?(?:html|head|body|div|section|article|h[1-6]|p|table|ul|ol|details|style|span|img|video|audio|strong|em|a|br|hr)\b)[^>]*>/i.test(source);}
function richHtmlPreview(source:string){return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src https: data:; media-src https: data:; font-src data:; base-uri 'none'; form-action 'none'; frame-src 'none'"><style>body{margin:24px;font:16px/1.6 Segoe UI,Arial,sans-serif;overflow-wrap:anywhere}img,video{max-width:100%}</style></head><body>${source}</body></html>`;}
// Resolve only supported document hyperlink protocols; fragments remain internal references.
function documentHyperlinkUrl(raw:string|null|undefined):string|null {
  const href=raw?.trim();if(!href||href.startsWith("#"))return null;
  try{const url=new URL(href,document.baseURI);return ["http:","https:","mailto:","tel:","ftp:"].includes(url.protocol)?url.href:null;}catch{return null;}
}
function openDocumentHyperlink(target:EventTarget|null,scope:Element):boolean {
  const anchor=target instanceof Element?target.closest<HTMLAnchorElement>("a[href]:not([data-nlxp-target])"):null;
  if(!anchor||!scope.contains(anchor)||anchor.closest("[data-nlxp-map],[data-nlxp-media],[data-nlxp-activity],[data-nlxp-product]"))return false;
  const url=documentHyperlinkUrl(anchor.getAttribute("href"));if(!url)return false;
  window.open(url,"_blank","noopener,noreferrer");return true;
}
function safeHtml(html: string) {
  const clean = DOMPurify.sanitize(html, { USE_PROFILES: { html: true, svg: true }, ADD_TAGS: ["details","summary","audio","video","button","select","option","input","textarea"], ADD_ATTR: ["controls","preload","hidden","aria-pressed","aria-label","role"], FORBID_TAGS: ["script", "iframe", "object", "embed", "form", "style"], FORBID_ATTR: ["srcset"] });
  // Rebuild trusted provider embeds after sanitization; never retain user-supplied iframe markup.
  if(typeof document==="undefined")return clean;
  const template=document.createElement("template");template.innerHTML=clean;
  template.content.querySelectorAll<HTMLElement>("figure[data-nlxp-media][data-media-source]").forEach(frame=>{
    frame.querySelectorAll("figcaption, [data-media-actions], p, a").forEach(n=>n.remove());
    if(frame.dataset.mediaKind==="audio")return;
    const src=mediaEmbed(frame.dataset.mediaSource||"");if(!src)return;
    const iframe=document.createElement("iframe");iframe.src=src;iframe.title=frame.dataset.mediaLabel||"Embedded video";iframe.allow="fullscreen; encrypted-media; picture-in-picture";iframe.allowFullscreen=true;iframe.referrerPolicy="strict-origin-when-cross-origin";iframe.style.cssText="display:block;width:100%;aspect-ratio:16/9;border:0";
    frame.querySelectorAll("audio,video,iframe").forEach(n=>n.remove());const caption=frame.querySelector("figcaption");if(caption)caption.after(iframe);else frame.prepend(iframe);
  });return template.innerHTML;
}

// Normalize external HTML through the active editor schema before strict validation.
// Word/Markdown/HTML can contain unsupported wrappers and heading levels.
function looksLikeMarkdown(text:string){return /^(?: {0,3}#{1,6}\s+| {0,3}[-+*]\s+| {0,3}\d+\.\s+| {0,3}\|.*\|| {0,3}`{3}| {0,3}>\s)/m.test(text);}
function markdownToHtml(source:string):string{return safeHtml(marked.parse(source,{gfm:true,async:false}) as string);}
function normalizeImportedHtml(editor: Editor, html: string): JSONContent {
  const container = document.createElement("div");
  container.innerHTML = safeHtml(html);
  container.querySelectorAll<HTMLElement>("p,h1,h2,h3,h4,h5,h6,td,th,div").forEach(el => {
    const alignment = el.getAttribute("align") || el.style.textAlign;
    if (alignment && ["left","center","right","justify"].includes(alignment)) {
      el.style.textAlign = alignment;
      if (el.matches("td,th,div")) el.querySelectorAll<HTMLElement>("p,h1,h2,h3,h4,h5,h6").forEach(p => { if (!p.style.textAlign) p.style.textAlign=alignment; });
    }
    if (el.matches("p,h1,h2,h3,h4,h5,h6")) {
      // TextStyle reads inline spans; propagate explicit block font styles to its text.
      const span=document.createElement("span");
      for (const key of ["fontFamily","fontSize","color","fontWeight","fontStyle"] as const) if(el.style[key]) span.style[key]=el.style[key];
      if(span.getAttribute("style")){while(el.firstChild)span.appendChild(el.firstChild);el.appendChild(span);}
    }
  });
  const parsed = ProseMirrorDOMParser.fromSchema(editor.schema).parse(container);
  parsed.check();
  if (!parsed.textContent.trim() && !parsed.content.size) {
    throw new Error("No supported content was found in this file.");
  }
  if (!parsed.textContent.trim() && (container.textContent || "").trim()) {
    throw new Error("The file contains text that could not be converted into editable content.");
  }
  return parsed.toJSON() as JSONContent;
}

// Mammoth converts document structure; OOXML supplies paragraph formatting that
// Mammoth intentionally omits. Match by text rather than shifting table paragraphs.
async function restoreWordParagraphFormatting(html:string, bytes:ArrayBuffer):Promise<string> {
  const {default:JSZip}=await import("jszip");
  const zip=await JSZip.loadAsync(bytes);
  const xml=await zip.file("word/document.xml")?.async("string");
  if(!xml)return html;
  const ns="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const parse=(v:string)=>new window.DOMParser().parseFromString(v,"application/xml");
  const child=(e:Element|null,n:string)=>e?Array.from(e.children).find(x=>x.namespaceURI===ns&&x.localName===n)||null:null;
  const attr=(e:Element|null,n:string)=>e?.getAttributeNS(ns,n)||null;
  const normalize=(v:string)=>v.replace(/\s+/g," ").trim();
  const styleXml=await zip.file("word/styles.xml")?.async("string");
  const styleDoc=styleXml?parse(styleXml):null;
  const defaultRun=styleDoc?.getElementsByTagNameNS(ns,"rPrDefault")[0];
  const defaultProps=child(defaultRun||null,"rPr");
  const defaultParagraph=styleDoc?Array.from(styleDoc.getElementsByTagNameNS(ns,"style")).find(e=>attr(e,"type")==="paragraph"&&attr(e,"default")==="1"):undefined;
  const stylesById=new Map<string,Element>();
  if(styleXml)for(const style of Array.from(parse(styleXml).getElementsByTagNameNS(ns,"style"))){const id=attr(style,"styleId");if(id)stylesById.set(id,style);}
  const container=document.createElement("div");container.innerHTML=safeHtml(html);
  const buckets=new Map<string,HTMLElement[]>();
  for(const el of Array.from(container.querySelectorAll<HTMLElement>("p,h1,h2,h3,h4,h5,h6"))){const key=normalize(el.textContent||"");if(key)buckets.set(key,[...(buckets.get(key)||[]),el]);}
  const px=(v:string|null)=>v!==null&&Number.isFinite(Number(v))?`${Number(v)/15}px`:null;
  for(const para of Array.from(parse(xml).getElementsByTagNameNS(ns,"p"))){
    const key=normalize(Array.from(para.getElementsByTagNameNS(ns,"t")).map(t=>t.textContent||"").join(""));
    const el=buckets.get(key)?.shift();if(!el)continue;
    const direct=child(para,"pPr"), chain:Element[]=[];let id=attr(child(direct,"pStyle"),"val")||attr(defaultParagraph||null,"styleId");const runChain:Element[]=[];if(defaultProps)runChain.push(defaultProps);const inheritedRuns:Element[]=[];const seen=new Set<string>();
    while(id&&!seen.has(id)){seen.add(id);const style=stylesById.get(id);if(!style)break;const p=child(style,"pPr");if(p)chain.unshift(p);const rp=child(style,"rPr");if(rp)inheritedRuns.unshift(rp);id=attr(child(style,"basedOn"),"val");}
    runChain.push(...inheritedRuns);if(direct)chain.push(direct);
    for(const props of chain){
      const align=attr(child(props,"jc"),"val");if(align)el.style.textAlign=align==="both"?"justify":align==="start"?"left":align==="end"?"right":align;
      const ind=child(props,"ind"), spacing=child(props,"spacing");
      const values:Array<["marginLeft"|"marginRight"|"marginTop"|"marginBottom"|"textIndent",string|null]>=[["marginLeft",px(attr(ind,"left")||attr(ind,"start"))],["marginRight",px(attr(ind,"right")||attr(ind,"end"))],["marginTop",px(attr(spacing,"before"))],["marginBottom",px(attr(spacing,"after"))],["textIndent",px(attr(ind,"firstLine"))]];
      for(const [name,v] of values)if(v!==null)el.style[name]=v;
      const hanging=attr(ind,"hanging");if(hanging!==null)el.style.textIndent=`${-Number(hanging)/15}px`;
      const line=attr(spacing,"line");if(line&&Number(line)>0)el.style.lineHeight=attr(spacing,"lineRule")==="auto"||!attr(spacing,"lineRule")?String(Number(line)/240):`${Number(line)/15}px`;
    }
    const wordRuns=Array.from(para.getElementsByTagNameNS(ns,"r")).map(r=>({text:Array.from(r.getElementsByTagNameNS(ns,"t")).map(t=>t.textContent||"").join(""),props:child(r,"rPr")})).filter(r=>r.text.length);
    if(wordRuns.map(r=>r.text).join("")===el.textContent){
      const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);const nodes:Text[]=[];
      while(walker.nextNode())nodes.push(walker.currentNode as Text);
      const ranges:{start:number;end:number;props:Element|null}[]=[];let offset=0;
      for(const run of wordRuns){ranges.push({start:offset,end:offset+run.text.length,props:run.props});offset+=run.text.length;}
      offset=0;
      for(const node of nodes){const start=offset,end=start+node.length;offset=end;const fragment=document.createDocumentFragment();
        for(const range of ranges){const from=Math.max(start,range.start),to=Math.min(end,range.end);if(to<=from)continue;
          const span=document.createElement("span");span.textContent=node.data.slice(from-start,to-start);const props=range.props;
          const layers=[...runChain];const characterStyles:Element[]=[];let charId=attr(child(props,"rStyle"),"val");const visited=new Set<string>();while(charId&&!visited.has(charId)){visited.add(charId);const st=stylesById.get(charId);if(!st)break;const rp=child(st,"rPr");if(rp)characterStyles.unshift(rp);charId=attr(child(st,"basedOn"),"val");}layers.push(...characterStyles);if(props)layers.push(props);
          const inherited=(name:string,key:string)=>{for(const layer of [...layers].reverse()){const value=attr(child(layer,name),key);if(value!==null)return value;}return null;};
          const font=inherited("rFonts","ascii")||inherited("rFonts","hAnsi");if(font)span.style.fontFamily=font;
          const size=Number(inherited("sz","val"));if(size>0)span.style.fontSize=`${size/2}pt`;
          const color=inherited("color","val");if(color&&/^[0-9a-f]{6}$/i.test(color))span.style.color=`#${color}`;
          const enabled=(name:string)=>{for(const layer of [...layers].reverse()){const node=child(layer,name);if(node)return !["0","false","off","none"].includes(attr(node,"val")||"1");}return false;};
          if(enabled("b"))span.style.fontWeight="bold";if(enabled("i"))span.style.fontStyle="italic";if(enabled("u"))span.style.textDecoration="underline";if(enabled("strike"))span.style.textDecoration=(span.style.textDecoration+" line-through").trim();
          const sh=attr(child(props,"shd"),"fill");if(sh&&/^[0-9a-f]{6}$/i.test(sh))span.style.backgroundColor=`#${sh}`;
          const highlight=attr(child(props,"highlight"),"val");const colors:Record<string,string>={yellow:"#ffff00",green:"#00ff00",cyan:"#00ffff",magenta:"#ff00ff",blue:"#0000ff",red:"#ff0000",darkBlue:"#000080",darkCyan:"#008080",darkGreen:"#008000",darkMagenta:"#800080",darkRed:"#800000",darkYellow:"#808000",darkGray:"#808080",lightGray:"#c0c0c0",black:"#000000"};
          if(highlight&&colors[highlight]){const mark=document.createElement("mark");mark.style.backgroundColor=colors[highlight];mark.appendChild(span);fragment.appendChild(mark);}else fragment.appendChild(span.getAttribute("style")?span:document.createTextNode(span.textContent||""));
        }
        node.replaceWith(fragment);
      }
    }
  }
  return container.innerHTML;
}

function findMatches(editor: Editor, term: string, matchCase: boolean, wholeWords=false, range?:{from:number;to:number}|null) {
  if (!term) return [] as { from: number; to: number }[];
  const matches: { from: number; to: number }[] = [];
  // Search across text marks within a text block, without spanning paragraphs.
  editor.state.doc.descendants((node, pos) => {
    if (!node.isTextblock) return;
    const original = node.textBetween(0, node.content.size, "", "\uFFFC");
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(wholeWords ? `(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])` : escaped, matchCase ? "gu" : "giu");
    for (const match of original.matchAll(regex)) if (match.index !== undefined) matches.push({ from: pos + 1 + match.index, to: pos + 1 + match.index + match[0].length });
    return false;
  });
  return range ? matches.filter(m=>m.from>=range.from&&m.to<=range.to) : matches;
}

// Browser-measured pagination. The source ProseMirror document is never mutated.
// Manual breaks are honored; automatic breaks are presentation-only.
type PageFactory = (html: string, number: number) => HTMLDivElement;
type Sheet = { html: string; inner: string };
function nodeMarkup(node: Node): string {
  if (node instanceof Element) return node.outerHTML;
  const holder = document.createElement("div"); holder.append(node.cloneNode(true)); return holder.innerHTML;
}
function explicitPageParts(html: string): string[] {
  const source = document.createElement("div"); source.innerHTML = html;
  const result = [""];
  for (const node of Array.from(source.childNodes)) {
    if (node instanceof Element && node.hasAttribute("data-nlxp-page-break")) result.push("");
    else result[result.length - 1] += nodeMarkup(node);
  }
  return result;
}
// Split an oversized paragraph/list/table without discarding inline formatting.
// Tables split between rows, list items between their blocks, and text at word
// boundaries (or character boundaries for a very long unbroken token).
function splitOversizeBlock(markup: string, fits: (html: string) => boolean): [string, string] | null {
  const container = document.createElement("div"); container.innerHTML = markup;
  const root = container.firstElementChild;
  if (!root || (root.hasAttribute("data-nlxp-activity") || root.hasAttribute("data-nlxp-media") || root.hasAttribute("data-nlxp-smartart")) || root.matches("img,video,audio,hr")) return null;
  type Boundary = { node: Node; offset: number };
  const boundaries: Boundary[] = [];
  const after = (node: Node) => { const parent = node.parentNode; if (parent) boundaries.push({node:parent, offset:Array.prototype.indexOf.call(parent.childNodes,node)+1}); };
  if (root.matches("table")) {
    // Row-spanning cells cannot safely be split into independent tables.
    if (root.querySelector('td[rowspan]:not([rowspan="1"]),th[rowspan]:not([rowspan="1"])')) return null;
    root.querySelectorAll("tr").forEach(after);
  } else {
    const walk = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent || "";
        for (const match of text.matchAll(/\s+|[^\s]+/gu)) {
          const end = (match.index || 0) + match[0].length;
          // Provide extra candidates for long URLs, code tokens and scripts
          // without spaces; preserve Unicode code points.
          if (match[0].length > 32 && !/^\s+$/u.test(match[0])) {
            let at = match.index || 0; for (const ch of match[0]) { at += ch.length; boundaries.push({node,offset:at}); }
          } else boundaries.push({node,offset:end});
        }
      } else if (node instanceof Element) {
        if (node !== root && node.matches("table, img, video, audio, hr, [data-nlxp-activity], [data-nlxp-media]")) { after(node); return; }
        Array.from(node.childNodes).forEach(walk);
        if (node !== root) after(node);
      }
    };
    walk(root);
  }
  const parts = (point: Boundary): [string,string] => {
    const left = document.createRange(); left.selectNodeContents(root); left.setEnd(point.node,point.offset);
    const right = document.createRange(); right.selectNodeContents(root); right.setStart(point.node,point.offset);
    const a = root.cloneNode(false) as Element, b = root.cloneNode(false) as Element;
    a.append(left.cloneContents()); b.append(right.cloneContents());
    // Range cloning retains wrappers, marks and styles. Remove empty table row
    // groups at a cut, and continue ordinary ordered-list numbering.
    if (root.matches("table")) { for(const side of [a,b]) side.querySelectorAll("thead,tbody,tfoot").forEach(g=>{if(!g.querySelector("tr"))g.remove();}); }
    if (root.matches("ol")) { const start=Number(root.getAttribute("start")||1); const leftItems=Array.from(a.children).filter(n=>n.tagName==="LI").length; const rightItems=Array.from(b.children).filter(n=>n.tagName==="LI").length; const total=Array.from(root.children).filter(n=>n.tagName==="LI").length; b.setAttribute("start",String(start+Math.max(0,leftItems-(leftItems+rightItems>total?1:0)))); }
    const meaningful=(n:Element)=>Boolean(n.textContent?.trim()||n.querySelector("img,video,audio,hr,table,tr,br,[data-nlxp-activity]")||n.matches("table")&&n.querySelector("tr"));
    return [meaningful(a)?a.outerHTML:"",meaningful(b)?b.outerHTML:""];
  };
  let low=0,high=boundaries.length-1,best:[string,string]|null=null;
  while(low<=high){ const mid=(low+high)>>1; const pair=parts(boundaries[mid]);
    if(!pair[1]){high=mid-1;continue;}
    if(!pair[0]){low=mid+1;continue;}
    if(fits(pair[0])){best=pair;low=mid+1;}else high=mid-1;
  }
  return best;
}
async function waitForPageAssets(html:string) {
  // Load the same fonts and images before measuring or exporting.
  const fragment=document.createElement("div");fragment.innerHTML=html;
  const images=Array.from(fragment.querySelectorAll<HTMLImageElement>("img[src]"));
  await Promise.race([Promise.all([document.fonts.ready, ...images.map(img=>img.decode().catch(()=>undefined))]),new Promise<void>(resolve=>window.setTimeout(resolve,3500))]);
}
function paginateDocument(html:string, makePage:PageFactory, height:number):string[] {
  const host=document.createElement("div");host.style.cssText="position:fixed;left:-100000px;top:0;visibility:hidden;pointer-events:none;z-index:-1;width:max-content;";document.body.append(host);
  const result:string[]=[];
  let current="";
  const sourceHtml=document.createElement("div");sourceHtml.innerHTML=html;
  const notes=new Map<string,string>();sourceHtml.querySelectorAll<HTMLElement>('section[data-nlxp-reference="Footnote"][id]').forEach(n=>{notes.set(n.id,n.outerHTML);n.remove();});
  const withFootnotes=(candidate:string)=>{const body=document.createElement("div");body.innerHTML=candidate;const ids=new Set(Array.from(body.querySelectorAll('[data-nlxp-link-kind="note"]')).map(n=>n.getAttribute("data-nlxp-target")||""));const found=Array.from(ids).map(id=>notes.get(id)).filter(Boolean);return candidate+(found.length?'<div data-nlxp-footnotes="true" style="border-top:1px solid currentColor;margin-top:20px;padding-top:8px;font-size:12px;break-inside:avoid">'+found.join("")+'</div>':"");};
  const fits=(candidate:string)=>{
    const page=makePage(withFootnotes(candidate),result.length+1);
    page.style.minHeight="0";page.style.height="auto";page.style.maxHeight="none";
    host.replaceChildren(page);
    return Math.ceil(page.getBoundingClientRect().height)<=height;
  };
  const push=()=>{result.push(withFootnotes(current));current="";};
  try {
    for(const segment of explicitPageParts(sourceHtml.innerHTML)){
      const source=document.createElement("div");source.innerHTML=segment;
      for(const node of Array.from(source.childNodes)){
        let block=nodeMarkup(node);
        if(!block)continue;
        if(fits(current+block)){current+=block;continue;}
        // Fill the remaining space with table rows (or part of an oversized
        // paragraph/list) before moving the rest to the next sheet.
        if(current){
          const isTable=node instanceof Element && node.matches("table");
          if(isTable || !fits(block)){
            const split=splitOversizeBlock(block,part=>fits(current+part));
            if(split && split[0] && split[1] && split[1]!==block){
              current+=split[0];push();block=split[1];
            }else push();
          }else push();
        }
        // Keep ordinary blocks together whenever they fit on an empty sheet.
        let iterations=0;
        while(block && !fits(block) && iterations++<10000){
          const split=splitOversizeBlock(block,fits);
          if(split && split[1]!==block){current=split[0];push();block=split[1];continue;}
          // An indivisible item (e.g. a tall image or merged-cell table) is
          // scaled to fit instead of being clipped or silently omitted.
          const empty=makePage("",result.length+1);host.replaceChildren(empty);
          const chrome=empty.getBoundingClientRect().height;
          const full=makePage(block,result.length+1);host.replaceChildren(full);
          const blockHeight=Math.max(1,full.getBoundingClientRect().height-chrome);
          const ratio=Math.max(.01,Math.min(1,(height-chrome-4)/blockHeight));
          const wrapper=document.createElement("div");wrapper.style.cssText=`zoom:${ratio};display:flow-root;`;wrapper.innerHTML=block;
          block=wrapper.outerHTML;break;
        }
        current=block;
      }
      // Preserve explicit breaks, including empty sheets between them.
      push();
    }
    const used=new Set<string>();for(const page of result){const d=document.createElement("div");d.innerHTML=page;d.querySelectorAll("[data-nlxp-reference=Footnote][id]").forEach(n=>used.add(n.id));}const orphan=Array.from(notes).filter(([id])=>!used.has(id)).map(([,markup])=>markup);if(orphan.length)result.push(orphan.join(""));return result.length?result:[""];
  } finally {host.remove();}
}
function finishPage(page:HTMLDivElement,height:number) {
  page.style.minHeight=`${height}px`;
  page.style.display="flex";page.style.flexDirection="column";
  const content=page.querySelector<HTMLElement>(".nlx-export-document");
  if(content){content.style.flex="1 0 auto";content.style.minHeight="0";}
  return page;
}
function PaginatedPreview({html,makePage,width,height,settingsKey,device,zoom,marks,wrap,onActivity,sharedScale}: {
  html:string;makePage:PageFactory;width:number;height:number;settingsKey:string;device:string;zoom:number;marks:boolean;wrap:boolean;onActivity:(target:EventTarget|null)=>void;sharedScale?:number;
}) {
  const [sheets,setSheets]=useState<Sheet[]>([]);
  const [available,setAvailable]=useState(width);
  const stack=useRef<HTMLDivElement>(null);
  const factory=useRef(makePage);factory.current=makePage;
  useEffect(()=>{
    const element=stack.current;if(!element)return;
    const update=()=>{if(element.clientWidth>0)setAvailable(element.clientWidth);};update();
    const observer=new ResizeObserver(update);observer.observe(element);return()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    let cancelled=false;let frame=0;
    const build=()=>{
      if(cancelled)return;
      const pageFactory=factory.current;
      const pages=paginateDocument(html,pageFactory,height);
      if(!cancelled)setSheets(pages.map((content,i)=>({html:content,inner:finishPage(pageFactory(content,i+1),height).innerHTML})));
    };
    // Paint promptly, then remeasure after fonts/images finish loading.
    frame=requestAnimationFrame(build);
    void waitForPageAssets(html).then(()=>{if(!cancelled)build();});
    return()=>{cancelled=true;cancelAnimationFrame(frame);};
  },[html,width,height,settingsKey]);
  const limit=Math.max(1,Math.min(available,device==="Mobile"?390:device==="Tablet"?768:available));
  const scale=sharedScale ?? Math.min(1,Math.max(1,limit-4)/width)*zoom/100;
  return <div ref={stack} className="nlx-preview-stack nlx-paginated-stack" aria-label="Paginated document preview">
    {sheets.map((sheet,i)=>{
      const page=factory.current("",i+1);
      // Keep the existing canvas appearance, with the same physical width as
      // export. Viewport/device changes only scale the sheet, not its contents.
      const style={width,minWidth:width,maxWidth:"none",minHeight:height,height:"auto",zoom:scale,backgroundColor:page.style.backgroundColor,color:page.style.color,padding:page.style.padding,paddingTop:page.style.paddingTop,paddingRight:page.style.paddingRight,paddingBottom:page.style.paddingBottom,paddingLeft:page.style.paddingLeft,borderStyle:page.style.borderStyle,borderWidth:page.style.borderWidth,borderColor:page.style.borderColor,opacity:page.style.opacity,boxShadow:page.style.boxShadow,display:"flex",flexDirection:"column",position:"relative",boxSizing:"border-box",flexShrink:0} as CSSProperties;
      return <div key={i} className={`nlx-canvas nlx-preview nlx-paginated-sheet ${marks?"nlx-show-marks":""} ${wrap?"":"nlx-no-wrap"}`} style={style} onClick={e=>{if(openDocumentHyperlink(e.target,e.currentTarget)){e.preventDefault();return;}const a=(e.target as Element).closest?.("a[data-nlxp-target]");if(a){const target=a.getAttribute("data-nlxp-target");const scope=e.currentTarget.parentElement;const match=Array.from(scope?.querySelectorAll("[id]")||[]).find(el=>el.id===target);if(match){e.preventDefault();match.scrollIntoView({block:"center"});}}onActivity(e.target);}} dangerouslySetInnerHTML={{__html:sheet.inner}}/>;
    })}
  </div>;
}

export default function TextEditor({ documentId = "standalone", initialTitle = "Untitled document", initialContent, initialImportFile, initialMarkdown, markdownMode=false, initialRichHtml, richHtmlMode=false, onChange, onSave, onConfirm, generatePdfOnConfirm = false, onBack, onAction, onAI, academicContext, courseOutcomes=[] }: TextEditorProps) {
  const [mapDialog,setMapDialog]=useState<{config?:MapConfig;pos?:number;view?:boolean}|null>(null);
  const [title, setTitle] = useState(initialTitle);
  const [contextTarget,setContextTarget]=useState<ContextTarget|null>(null);
  const [contextLayout,setContextLayout]=useState(false);
  const [tab, setTab] = useState<Tab>(markdownMode||richHtmlMode?"Source":"Editors");
  const markdownSaved=useRef<{source:string;signature:string}|null>(initialMarkdown===undefined?null:{source:initialMarkdown,signature:JSON.stringify(initialContent)});
  const [markdownOpen,setMarkdownOpen]=useState(false);
  const [markdownSource,setMarkdownSource]=useState("");
  const [markdownError,setMarkdownError]=useState("");
  const [htmlOpen,setHtmlOpen]=useState(richHtmlMode||initialRichHtml!==undefined);
  const [htmlSource,setHtmlSource]=useState(initialRichHtml??"");
  const htmlFile=useRef<HTMLInputElement>(null);
  const markdownFile=useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<ViewMode>("Edit");
  const splitEditorHost=useRef<HTMLDivElement>(null);
  const [splitAvailable,setSplitAvailable]=useState(0);
  useEffect(()=>{
    if(mode!=="Split" || tab==="User Guide")return;
    const host=splitEditorHost.current;if(!host)return;
    const measure=()=>{if(host.clientWidth>0)setSplitAvailable(host.clientWidth);};
    measure();const observer=new ResizeObserver(measure);observer.observe(host);
    return()=>observer.disconnect();
  },[mode,tab]);
  const [status, setStatus] = useState("Not Saved yet");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [marks, setMarks] = useState(false);
  const [wrap, setWrap] = useState(true);
  const [fontColor, setFontColor] = useState("#374151");
  const [highlight, setHighlight] = useState("#fff0a6");
  const [shade, setShade] = useState("#e0e3ef");
  const [zoom, setZoom] = useState(100);
  const [smartArtOpen,setSmartArtOpen]=useState(false);
  const [speaking,setSpeaking]=useState(false);
  const speechRef=useRef<SpeechSynthesisUtterance|null>(null);
  useEffect(()=>()=>{if(speechRef.current&&typeof window!=="undefined")window.speechSynthesis?.cancel();},[]);
  const [notice, setNotice] = useState("");
  const [findOpen, setFindOpen] = useState(false);
  const [findText, setFindText] = useState("");
  const [replaceText, setReplaceText] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWords,setWholeWords]=useState(false);
  const [searchSelection,setSearchSelection]=useState(false);
  const searchRange=useRef<{from:number;to:number}|null>(null);
  const [matchIndex, setMatchIndex] = useState(-1);
  const [findStatus, setFindStatus] = useState("");
  const [dialog, setDialog] = useState<"link" | "image" | null>(null);
  const [url, setUrl] = useState("");
  
  const [showStats, setShowStats] = useState(false);
  const [guideQuery, setGuideQuery] = useState("");
  const [guideTopic, setGuideTopic] = useState<number | null>(null);
  const [guideArticle, setGuideArticle] = useState("");
  const [guideHelpful, setGuideHelpful] = useState<Record<string, string>>({});
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportTopic, setSupportTopic] = useState("Something else");
  const [supportMessage, setSupportMessage] = useState("");
  const [supportEmail, setSupportEmail] = useState("");
  const [supportFile, setSupportFile] = useState<File | null>(null);
  const [supportError, setSupportError] = useState("");
  const [splitHorizontal,setSplitHorizontal] = useState(false);
  const [device,setDevice] = useState("Desktop");
  const [pageStyle,setPageStyle] = useState<CSSProperties>({});
  const [tocGallery,setTocGallery]=useState<{initial:TocConfig;apply:(v:TocConfig)=>void}|null>(null);
  const [hfGallery,setHfGallery]=useState<{kind:"Header"|"Footer";layout:string;text:string}|null>(null);
  const [styleForm,setStyleForm]=useState<StyleForm|null>(null);
  const productUploadPending=useRef(false);const [productUploading,setProductUploading]=useState(false);
  const [styleError,setStyleError]=useState("");
  const [watermark,setWatermark] = useState("");
  const [headerText,setHeaderText] = useState("");
  const [footerText,setFooterText] = useState("");
  const [pageNumber,setPageNumber] = useState("Hide");
  const [pageSettings,setPageSettings] = useState<Record<string,string>>({});
  const [activityBuilder,setActivityBuilder]=useState<{data:ActivityData;edit:boolean}|null>(null);
  const [crop,setCrop]=useState<{src:string;pos:number}|null>(null);
  const [symbolsOpen,setSymbolsOpen]=useState(false);
  const [codeBuilder,setCodeBuilder]=useState<{language:string;text:string;inline:boolean;edit:boolean}|null>(null);
  const [actionDialog,setActionDialog] = useState<{title:string;label:string;value:string;apply:(v:string)=>void;inputKind?:"url"|"email"}|null>(null);
  const [filePicker,setFilePicker]=useState<{title:string;items:TextEditorValue[];action:string;selected:number;manage?:boolean;menu?:boolean}|null>(null);
  const [fileQuery,setFileQuery]=useState("");
  const [infoPanel,setInfoPanel] = useState<{title:string;lines:string[]}|null>(null);
  const [localNotes,setLocalNotes] = useState<string[]>([]);
  const [aiOutput,setAIOutput]=useState("");
  const [aiBusy,setAIBusy]=useState(false);
  const [aiDialog,setAIDialog]=useState<{group:string;option:string;context:string;instruction:string;language:string;audience:string;image:string;from:number;to:number;doc:PMNode;resultOnly?:boolean}|null>(null);
  const [aiError,setAIError]=useState("");
  const aiRequest=useRef<AbortController|null>(null);
  const aiOrigin=useRef<{doc:PMNode;from:number;to:number}|null>(null);
  useEffect(()=>()=>aiRequest.current?.abort(),[]);
  const [importKind,setImportKind] = useState(".txt,.html,.htm,.json");
  const importPurpose = useRef("document");
  const [sources,setSources] = useState<string[]>([]);
  const [tracked,setTracked] = useState<JSONContent|null>(null);
  const [importReport,setImportReport]=useState<string[]>([]);
  const originalImport=useRef<File|null>(null);
  
  const imageInput = useRef<HTMLInputElement>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const painter = useRef<{ marks: { type: string; attrs: Record<string, unknown> }[] } | null>(null);
  const [paintReady, setPaintReady] = useState(false);
  const storageKey = `neurolxp-text-editor-v1:${documentId}`;
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [ProductCardNode, DynamicMapNode, StarterKit.configure({ link: { openOnClick: false, autolink: true }, heading: { levels: [1, 2, 3, 4, 5, 6] } }), TextStyleKit, TextEffects, LiveProofreading, EmptyEditorHint, TextAlign.configure({ types: ["heading", "paragraph"] }), Highlight.configure({ multicolor: true }), Subscript, Superscript, EditableImage.configure({ allowBase64: true }), TableKit.configure({ table: { resizable: true } }), TaskList, TaskItem.configure({ nested: true }), ParagraphLayout, ListPresentation, PageBreakNode, ReferenceBlock, SourceIndexMark, SourceLinkMark, MediaResource, LearningActivity, InlineEquation, AcademicBlock, AcademicFormatting, SmartArtBlock, SyllabusTemplateAttributes],
    content: initialContent ?? DEFAULT_CONTENT,
    editorProps: { attributes: { class: "nlx-document", "aria-label": "Document editor", role: "textbox", "aria-multiline": "true", spellcheck: "true" }, transformPastedHTML: html => safeHtml(html), handlePaste: (view,event)=>{const source=event.clipboardData?.getData("text/plain")||"";if(looksLikeHtmlSource(source)&&view.state.doc.textContent.trim()===""&&view.state.doc.childCount===1&&view.state.doc.firstChild?.type.name==="paragraph"){event.preventDefault();setMarkdownOpen(false);setHtmlOpen(true);setMode("Split");setTab("Source");updateRichHtml(source);return true;}if(!markdownMode||!looksLikeMarkdown(source))return false;try{const container=document.createElement("div");container.innerHTML=markdownToHtml(source);const parsed=ProseMirrorDOMParser.fromSchema(view.state.schema).parse(container);parsed.check();const whole=view.state.doc.textContent.trim()===""&&view.state.doc.childCount===1&&view.state.doc.firstChild?.type.name==="paragraph";const tr=whole?view.state.tr.replaceWith(0,view.state.doc.content.size,parsed.content):view.state.tr.replaceSelection(Slice.maxOpen(parsed.content));view.dispatch(tr.scrollIntoView());if(whole)markdownSaved.current={source,signature:JSON.stringify(view.state.doc.toJSON())};event.preventDefault();return true;}catch{event.preventDefault();setNotice("Unable to convert pasted Markdown. Use Source → Markdown to apply it.");return true;}}, handleDoubleClickOn: (view,pos,node,nodePos,event,direct)=>{
      if(!direct||!view.editable)return false;
      const target=event.target;if(target instanceof Element&&target.closest("button,input,textarea,select,video,audio,iframe"))return false;
      // A normal double-click follows a text hyperlink; modifier double-click retains formatting tools.
      if(!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.shiftKey&&target instanceof Element&&!target.closest('[contenteditable="false"]')&&openDocumentHyperlink(target,view.dom)){event.preventDefault();return true;}
      let hit=contextualTarget(node,nodePos);
      const $pos=view.state.doc.resolve(Math.max(0,Math.min(pos,view.state.doc.content.size)));
      if(!hit){for(let d=$pos.depth;d>0;d--){const candidate=contextualTarget($pos.node(d),$pos.before(d));if(candidate){hit=candidate;break;}}}
      if(!hit&&$pos.marks().some(m=>m.type.name==="link"))hit={kind:"Link Format",pos,type:"link"};
      if(!hit){setContextLayout(false);setTab("Editors");setContextTarget({kind:"Text Format",pos,type:"text"});return false;}
      setContextLayout(false);setContextTarget(hit);
      const selected=view.state.doc.nodeAt(hit.pos);
      if(selected?.isAtom&&NodeSelection.isSelectable(selected)){view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc,hit.pos)));return true;}
      return false;
    } },
    onUpdate: ({ editor: ed }) => { setDirty(true); setStatus("Not Saved yet"); onChange?.({ title, document: ed.getJSON(), html: ed.getHTML() }); },
  });

  // Focus the rich-text body when entering Edit/Split, without stealing focus during typing or toolbar actions.
  useEffect(()=>{
    if(!editor||mode==="Preview"||markdownOpen||htmlOpen||tab==="User Guide")return;
    const frame=requestAnimationFrame(()=>{if(!editor.isDestroyed)editor.commands.focus(undefined,{scrollIntoView:false});});
    return()=>cancelAnimationFrame(frame);
  },[editor,mode,markdownOpen,htmlOpen,tab==="User Guide"]);
  useEffect(()=>{if(mode==="Preview"||markdownOpen||htmlOpen||tab==="User Guide")setContextTarget(null);},[mode,markdownOpen,htmlOpen,tab]);
  useEffect(()=>{
    if(!editor||!contextTarget)return;
    const close=(event:PointerEvent)=>{const target=event.target;if(!(target instanceof Element))return;if(target.closest(".nlx-ribbon,.nlx-modal-backdrop,.nlx-topbar"))return;setContextTarget(null);};
    const key=(event:KeyboardEvent)=>{if(event.key==="Escape"&&!(event.target instanceof Element&&event.target.closest(".nlx-modal-backdrop")))setContextTarget(null);};
    const update=()=>{if(contextTarget.type!=="text"&&contextTarget.type!=="link"&&contextTarget.type!=="header"&&contextTarget.type!=="footer"&&editor.state.doc.nodeAt(contextTarget.pos)?.type.name!==contextTarget.type)setContextTarget(null);};
    document.addEventListener("pointerdown",close);document.addEventListener("keydown",key);editor.on("transaction",update);
    return()=>{document.removeEventListener("pointerdown",close);document.removeEventListener("keydown",key);editor.off("transaction",update);};
  },[editor,contextTarget]);
  const mediaRoot=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const root=mediaRoot.current;if(!root||!editor)return;
    const click=(e:MouseEvent)=>{const target=e.target;if(!(target instanceof Element))return;const caption=target.closest("figcaption");if(caption&&caption.closest("[data-nlxp-media]")){try{const frame=caption.closest("[data-nlxp-media]")!;if(editor.view.dom.contains(frame)){const pos=editor.view.posAtDOM(frame,0);const found=[pos,pos-1].find(p=>p>=0&&editor.state.doc.nodeAt(p)?.type.name==="nlxpMedia");if(found!==undefined){editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc,found)));}}}catch{} }const button=target.closest<HTMLElement>("[data-media-action]");const frame=button?.closest<HTMLElement>("[data-nlxp-media]");if(button&&frame){e.preventDefault();e.stopPropagation();mediaAction(frame,button.dataset.mediaAction||"play",storageKey);}};
    const save=(e:Event)=>{const player=e.target;if(!(player instanceof HTMLMediaElement))return;const frame=player.closest<HTMLElement>("[data-nlxp-media]");if(!frame)return;try{localStorage.setItem(mediaPlaybackKey(storageKey,frame),String(player.ended?0:player.currentTime));}catch{}};
    const error=(e:Event)=>{const player=e.target;if(!(player instanceof HTMLMediaElement))return;const status=player.closest("[data-nlxp-media]")?.querySelector("[data-media-status]");if(status)status.textContent=player.error?.code===2?"Network error. Check access permissions, connection and URL.":player.error?.code===3?"The browser could not decode this file. Try MP4 (H.264/AAC) or MP3.":"Media unavailable. Check the direct file URL, permissions and browser-supported format.";};
    const selectMedia=(e:Event)=>{const target=e.target;if(!(target instanceof HTMLElement))return;const frame=target.closest<HTMLElement>('figure[data-nlxp-media]');if(!frame||!editor.view.dom.contains(frame))return;if(e.type==="pointerdown"&&target!==frame&&target.tagName!=="VIDEO"&&target.tagName!=="AUDIO")return;if(e.type==="focusin"&&target!==frame&&target.tagName!=="IFRAME"&&target.tagName!=="VIDEO")return;try{const pos=editor.view.posAtDOM(frame,0);const found=[pos,pos-1].find(p=>p>=0&&editor.state.doc.nodeAt(p)?.type.name==="nlxpMedia");if(found!==undefined&&(!(editor.state.selection instanceof NodeSelection)||editor.state.selection.from!==found))editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc,found)));}catch{}};
    root.addEventListener("pointerdown",selectMedia,true);root.addEventListener("focusin",selectMedia,true);
    root.addEventListener("click",click,true);root.addEventListener("timeupdate",save,true);root.addEventListener("pause",save,true);root.addEventListener("ended",save,true);root.addEventListener("error",error,true);
    return()=>{root.removeEventListener("pointerdown",selectMedia,true);root.removeEventListener("focusin",selectMedia,true);root.removeEventListener("click",click,true);root.removeEventListener("timeupdate",save,true);root.removeEventListener("pause",save,true);root.removeEventListener("ended",save,true);root.removeEventListener("error",error,true);};
  },[editor,storageKey]);
  const initialized = useRef<Editor | null>(null);
  const lastMetadata=useRef<string|null>(null);
  useEffect(()=>{if(!editor)return;const next=JSON.stringify({pageStyle,watermark,headerText,footerText,pageNumber,pageSettings,sources,localNotes});if(lastMetadata.current!==null&&lastMetadata.current!==next){setDirty(true);setStatus("Not Saved yet");}lastMetadata.current=next;},[editor,pageStyle,watermark,headerText,footerText,pageNumber,pageSettings,sources,localNotes]);
  useEffect(() => {
    if (!editor || initialized.current === editor) return;
    initialized.current = editor;
    // Existing content supplied by a parent takes priority over a local draft.
    if (initialContent !== undefined) return;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const saved = JSON.parse(raw) as TextEditorValue;
        if (saved.document?.type === "doc") { if(saved.richHtml!==undefined){setHtmlSource(saved.richHtml);setHtmlOpen(true);setTab("Source");setMode("Split");} editor.commands.setContent(saved.document, { emitUpdate: false }); setTitle(saved.title || initialTitle); if(saved.metadata){lastMetadata.current=JSON.stringify({pageStyle:saved.metadata.pageStyle??{},watermark:saved.metadata.watermark??"",headerText:saved.metadata.headerText??"",footerText:saved.metadata.footerText??"",pageNumber:saved.metadata.pageNumber??"Hide",pageSettings:saved.metadata.pageSettings??{},sources:saved.metadata.sources??[],localNotes:saved.metadata.localNotes??[]});setPageStyle(saved.metadata.pageStyle??{});setWatermark(saved.metadata.watermark??"");setHeaderText(saved.metadata.headerText??"");setFooterText(saved.metadata.footerText??"");setPageNumber(saved.metadata.pageNumber??"Hide");setPageSettings(saved.metadata.pageSettings??{});setSources(saved.metadata.sources??[]);setLocalNotes(saved.metadata.localNotes??[]);} setStatus("Draft saved"); }
      }
    } catch { setNotice("The previous local draft could not be restored."); }
  }, [editor, initialContent, initialTitle, storageKey]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) { setFindOpen(false); setDialog(null); setExpanded(false); setActionDialog(null); setInfoPanel(null); setFilePicker(null); setActivityBuilder(null); setSmartArtOpen(false); setCrop(null); setCodeBuilder(null); setSymbolsOpen(false); setHfGallery(null); setTocGallery(null); setStyleForm(null); } };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const before = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", before); return () => window.removeEventListener("beforeunload", before);
  }, [dirty]);

  useEffect(()=>{if(!editor||!dirty)return;const timer=window.setTimeout(()=>{const value={title,document:editor.getJSON(),html:editor.getHTML(),metadata:{pageStyle,watermark,headerText,footerText,pageNumber,pageSettings,sources,localNotes}};if(hasProductCards(value.document)){void storeEditorRecovery(storageKey,value).catch(()=>setNotice("Recovery copy could not be saved."));}else{try{localStorage.setItem(storageKey+":recovery",JSON.stringify(value));}catch{setNotice("Recovery copy could not be saved; storage may be full.");}}},1200);return()=>window.clearTimeout(timer);},[editor,dirty,title,status,pageStyle,watermark,headerText,footerText,pageNumber,pageSettings,sources,localNotes,storageKey,editor?.state.doc]);
  const importedSource = useRef<File | undefined>(undefined);
  useEffect(() => {
    if (!editor || !initialImportFile || importedSource.current === initialImportFile) return;
    importedSource.current = initialImportFile;
    void importFile(initialImportFile, true);
  }, [editor, initialImportFile]);
  const htmlStarted=useRef(false);
  useEffect(()=>{if(!editor||htmlStarted.current||(!richHtmlMode&&initialRichHtml===undefined))return;htmlStarted.current=true;setHtmlSource(initialRichHtml??editor.getHTML());setHtmlOpen(true);setMode("Split");setTab("Source");},[editor,richHtmlMode,initialRichHtml]);
  const markdownStarted=useRef(false);
  useEffect(()=>{if(!editor||richHtmlMode||initialRichHtml!==undefined||!markdownMode||markdownStarted.current||initialImportFile)return;markdownStarted.current=true;if(editor.isEmpty||initialMarkdown!==undefined){setMarkdownSource(initialMarkdown??"");setMode("Split");setMarkdownOpen(true);}},[editor,markdownMode,initialImportFile,initialMarkdown]);
  if (!editor) return <div data-popup-tab={tab} className={`${styles.root} nlx-editor-root`} style={{ padding: 30, background: "#dfe6e9", minHeight: "100vh", fontFamily: "Segoe UI, Arial, sans-serif" }}>Loading editor…</div>;
  const chain = () => editor.chain().focus();
  const data = (): TextEditorValue => ({ title: title.trim() || "Untitled document", document: editor.getJSON(), html: safeHtml(editor.getHTML()), metadata:{pageStyle,watermark,headerText,footerText,pageNumber,pageSettings,sources,localNotes}, ...(htmlOpen?{richHtml:htmlSource}:{}),...(!htmlOpen&&markdownOpen&&!markdownError&&editor.isEmpty?{markdown:markdownSource}:!htmlOpen&&markdownSaved.current?.signature===JSON.stringify(editor.getJSON())?{markdown:markdownSaved.current.source}:{}) });
  const changeTitle = (value: string) => { setTitle(value); setDirty(true); setStatus("Not Saved yet"); onChange?.({ title: value, document: editor.getJSON(), html: editor.getHTML() }); };
  const activeFont = String(editor.getAttributes("textStyle").fontFamily || "Source Serif");
  const currentFont = EDITOR_FONTS.find(f => activeFont === f || FONT_CSS[f] === activeFont) ?? activeFont;
  const currentSize = parseFloat(String(editor.getAttributes("textStyle").fontSize || "16")) || 16;
  const preview = mode !== "Edit";
  // Physical sizes in millimetres; custom dimensions are stored in the document metadata.
  const sizes:Record<string,[number,number]>={A0:[841,1189],A1:[594,841],A2:[420,594],A3:[297,420],A4:[210,297],A5:[148,210],A6:[105,148],Letter:[215.9,279.4],Legal:[215.9,355.6],Tabloid:[279.4,431.8],Executive:[184.15,266.7]};
  const customWidth=Number(pageSettings.customWidthMm),customHeight=Number(pageSettings.customHeightMm);
  const baseMm:[number,number]=pageSettings["Page Size"]==="Custom"&&customWidth>=50&&customWidth<=1200&&customHeight>=50&&customHeight<=1200?[customWidth,customHeight]:sizes[pageSettings["Page Size"]]||sizes.A4;
  const landscapePage=pageSettings.Orientation==="Landscape";
  const short=Math.min(...baseMm),long=Math.max(...baseMm);
  const widthMm=landscapePage?long:short,heightMm=landscapePage?short:long;
  const paperWidth=Math.round(widthMm*96/25.4),paperHeight=Math.round(heightMm*96/25.4);
  const paperStyle:CSSProperties={backgroundColor:"#ffffff",color:"#374151",padding:40,...pageStyle,width:"100%",maxWidth:paperWidth,marginInline:"auto"};
  // Both Split panes use the same physical paper width and whole-sheet zoom.
  // Never zoom just the text: that changes wrapping relative to Preview.
  const splitLimit=Math.max(1,Math.min(splitAvailable||paperWidth+4,device==="Mobile"?394:device==="Tablet"?772:Number.MAX_SAFE_INTEGER)-4);
  const splitScale=Math.min(1,splitLimit/paperWidth)*zoom/100;
  const splitPaperStyle:CSSProperties={width:paperWidth,minWidth:paperWidth,maxWidth:"none",minHeight:paperHeight,zoom:splitScale,margin:0};
  const paperColumns=paperStyle.columnCount;
  delete paperStyle.columnCount;
  const marginPx=(side:"Top"|"Right"|"Bottom"|"Left")=>{const v=paperStyle[`padding${side}` as keyof CSSProperties]??paperStyle.padding??40;return typeof v==="number"?v:parseFloat(String(v))||0;};
  const layout=pageSettings.Layout||"Page";
  const contentStyle={"--nlx-zoom":zoom/100,"--nlx-columns":paperColumns||1,"--nlx-doc-accent":pageSettings.styleAccent||"#2d4cc8","--nlx-paper-height":`${paperHeight}px`,"--nlx-content-height":`${Math.max(60,paperHeight-marginPx("Top")-marginPx("Bottom")-10)}px`} as CSSProperties;
  function splitPages(){return paginateDocument(safeHtml(editor!.getHTML()),exportPage,paperHeight);}



  async function save(confirm = false) {
    if (busy || (!htmlOpen && markdownOpen && markdownError)) return;
    setBusy(true);
    try {
      const value = data();
      if (confirm && onConfirm) await onConfirm(value, generatePdfOnConfirm ? await buildPdf(value) : undefined);
      else if (onSave) await onSave(value);
      else {
        const previous = localStorage.getItem(storageKey);
        if(previous) { const history = JSON.parse(localStorage.getItem(storageKey+":history") || "[]") as TextEditorValue[]; localStorage.setItem(storageKey+":history",JSON.stringify([JSON.parse(previous),...history].slice(0,10))); }
        localStorage.setItem(storageKey, JSON.stringify(value));
      }
      try{await removeEditorRecovery(storageKey);localStorage.removeItem(storageKey+":recovery");}catch{/* Explicit save already succeeded. */} setDirty(false); setStatus(confirm ? "Saved & confirmed" : "Draft saved");
      setNotice(confirm ? (onConfirm ? "Content confirmed." : "Content confirmed locally. No backend is connected.") : (onSave ? "Draft saved." : "Draft saved in this browser."));
    } catch (error) { setNotice("Unable to save: "+(error instanceof Error?error.message:"Storage or save request failed.")); }
    finally { setBusy(false); }
  }
  function goBack() { if (dirty && !window.confirm("Leave without saving your changes?")) return; if (onBack) onBack(); else if (window.history.length > 1) window.history.back(); else window.location.assign("/"); }
  async function share() {
    const text = `${title}\n\n${editor!.getText()}`;
    try {
      if (navigator.share) await navigator.share({ title, text });
      else { await navigator.clipboard.writeText(text); setNotice("Document text copied. You can paste it into a message."); }
    } catch (e) { if (!(e instanceof DOMException && e.name === "AbortError")) setNotice("Sharing is unavailable in this browser."); }
  }
  function downloadBlob(blob: Blob, format: string) {
    const address = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = address; a.download = `${title.replace(/[^a-z0-9_-]+/gi,"_") || "document"}.${format}`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(address),30000);
  }
  // Export the document, not the application toolbar. Edit and preview share
  // the same page style; exported files use 100% zoom regardless of workspace zoom.
  function exportPage(html=safeHtml(editor!.getHTML()),number=1) {
    const el=document.createElement("div");
    const width=typeof paperStyle.maxWidth==="number"?paperStyle.maxWidth:794;
    const style={...paperStyle,width:`${width}px`,maxWidth:"none",minHeight:"0",height:"auto",margin:0,boxSizing:"border-box",position:"relative",overflow:"visible",boxShadow:paperStyle.boxShadow??"none",borderRadius:0,borderWidth:paperStyle.borderWidth??1,borderStyle:paperStyle.borderStyle??"solid",borderColor:paperStyle.borderColor??"#c4c4c4",fontFamily:"Segoe UI, Arial, sans-serif",fontSize:14,lineHeight:1.5} as CSSProperties;
    for(const [key,value] of Object.entries(style)){if(value===undefined||value===null)continue;const cssKey=key.replace(/[A-Z]/g,m=>"-"+m.toLowerCase());const unitless=["opacity","zIndex","fontWeight","lineHeight","flexGrow","flexShrink","order","zoom"].includes(key);el.style.setProperty(cssKey,typeof value==="number"&&!unitless?`${value}px`:String(value));}
    const meta=(text:string,kind?:string)=>{const d=document.createElement("div");const layout=kind?pageSettings[kind+" layout"]||"Centered":"Centered";Object.assign(d.style,hfStyle(layout,kind||""));if(layout==="Three columns"||layout==="Title and page number"){d.style.display="grid";d.style.gridTemplateColumns="repeat(3,minmax(0,1fr))";d.style.gap="8px";text.split("|").slice(0,3).forEach((v,i)=>{const span=document.createElement("span");span.textContent=hfText(v.trim(),title,number);span.style.textAlign=i===0?"left":i===2?"right":"center";d.appendChild(span);});}else d.textContent=hfText(text,title,number);el.appendChild(d);};
    if(watermark){const w=document.createElement("div");w.textContent=watermark;w.style.cssText="position:absolute;top:45%;left:0;width:100%;text-align:center;opacity:.13;font-size:60px;transform:rotate(-25deg);pointer-events:none";el.appendChild(w);}
    if(headerText)meta(headerText,"Header");if(pageNumber==="Top")meta(String(number));
    const doc=document.createElement("div");doc.className="nlx-export-document nlx-document";doc.innerHTML=html;
    doc.style.cssText=`font-family:'Source Serif 4',Georgia,serif;font-size:16px;line-height:1.6;letter-spacing:normal;overflow-wrap:anywhere;column-count:${paperColumns||1};column-gap:32px;min-height:0;width:100%;zoom:1;display:flow-root;box-sizing:border-box;`;
    const rules:Array<[string,string]>=[
      ["p","margin:0 0 12px"],["h1","font-size:28px"],["h2","font-size:24px"],["h3","font-size:20px"],["h4","font-size:18px"],["h5","font-size:16px"],["h6","font-size:14px"],
      ["h1,h2,h3,h4,h5,h6","line-height:1.25;margin:0 0 14px;font-weight:700"],
      ['[data-nlxp-style="title"]',"font-size:32px"],['[data-nlxp-style="subtitle"]',"font-size:20px;color:#526071"],
      ["blockquote",`border-left:3px solid ${pageSettings.styleAccent||"#2d4cc8"};margin:12px 0;padding-left:16px`],
      ["ul,ol","padding-inline-start:28px;margin:8px 0"],["ul","list-style:disc"],["ul ul","list-style-type:circle"],["ul ul ul","list-style-type:square"],["ol","list-style:decimal"],
      ["table","border-collapse:collapse;table-layout:fixed;width:100%;margin:14px 0"],["td,th","border:1px solid #aab4bc;min-width:70px;padding:8px;vertical-align:top;position:relative"],["th","font-weight:700;background:#cdd7de"],
      ["img","max-width:100%;height:auto;object-fit:contain"],["a",`color:${pageSettings.styleAccent||"#2d4cc8"};text-decoration:underline`],["pre","background:#cdd7de;padding:12px;border-radius:8px;white-space:pre-wrap"],["code","font-family:Consolas,monospace"]];
    // Apply defaults before inline formatting, so imported/edited attributes win.
    for(const [selector,css] of rules)doc.querySelectorAll<HTMLElement>(selector).forEach(node=>{const prior=node.style.cssText;node.style.cssText=css+";"+prior;});
    doc.querySelectorAll<HTMLElement>("*").forEach(n=>{n.style.boxSizing="border-box";});el.appendChild(doc);if(footerText)meta(footerText,"Footer");if(pageNumber==="Bottom")meta(String(number));
    return el;
  }
  async function printPaginated(){
    const html=safeHtml(editor!.getHTML());
    await waitForPageAssets(html);
    const pages=splitPages();
    const frame=document.createElement("iframe");frame.style.cssText="position:fixed;width:1px;height:1px;left:0;bottom:0;opacity:0;pointer-events:none;border:0";frame.title="Document print";
    document.body.append(frame);
    const doc=frame.contentDocument,win=frame.contentWindow;
    if(!doc||!win){frame.remove();setNotice("Print is unavailable in this browser.");return;}
    try{
      doc.open();doc.write(`<!doctype html><html><head><meta charset="utf-8"><style>@page{size:${widthMm}mm ${heightMm}mm;margin:0}html,body{margin:0;padding:0}*{box-sizing:border-box}body>div{break-inside:avoid}</style></head><body></body></html>`);doc.close();
      pages.forEach((html,i)=>{const sheet=finishPage(exportPage(html,i+1),paperHeight);sheet.style.width=`${widthMm}mm`;sheet.style.minHeight=`${heightMm}mm`;if(i<pages.length-1)sheet.style.breakAfter="page";doc.body.append(doc.importNode(sheet,true));});
      await Promise.race([Promise.all([doc.fonts.ready,...Array.from(doc.images).map(img=>img.decode().catch(()=>undefined))]),new Promise<void>(resolve=>window.setTimeout(resolve,3500))]);
      win.addEventListener("afterprint",()=>frame.remove(),{once:true});win.focus();win.print();window.setTimeout(()=>frame.remove(),60000);
    }catch(e){frame.remove();setNotice("Print failed: "+(e instanceof Error?e.message:"Unable to print document."));}
  }
  async function buildPdf(value:TextEditorValue):Promise<Blob> {
        const [{jsPDF},{default:html2canvas}]=await Promise.all([import("jspdf"),import("html2canvas")]);
        const pdf=new jsPDF({orientation:pageSettings.Orientation==="Landscape"?"landscape":"portrait",format:[widthMm,heightMm]});
        const host=document.createElement("div");
        host.style.cssText="position:absolute;left:0;top:0;z-index:-10000;pointer-events:none;";document.body.appendChild(host);
        try {
          await waitForPageAssets(value.html);
          const pages=splitPages();
          for(let index=0;index<pages.length;index++){
            const page=finishPage(exportPage(pages[index],index+1),paperHeight);host.replaceChildren(page);
            await Promise.all(Array.from(page.querySelectorAll("img")).map(img=>img.decode().catch(()=>undefined)));
            // Preserve actual hyperlinks when the formatted page is rasterized.
            // Each wrapped line gets its own rectangle so only link text is clickable.
            const pageBounds=page.getBoundingClientRect();
            const links:{url:string;left:number;top:number;right:number;bottom:number}[]=[];
            for(const anchor of page.querySelectorAll<HTMLAnchorElement>("a[href]:not([data-nlxp-target])")){
              const url=documentHyperlinkUrl(anchor.getAttribute("href"));if(!url)continue;
              const appearance=window.getComputedStyle(anchor);
              if(appearance.visibility!=="visible"||appearance.display==="none")continue;
              for(const rect of Array.from(anchor.getClientRects())){
                const left=Math.max(0,rect.left-pageBounds.left),top=Math.max(0,rect.top-pageBounds.top);
                const right=Math.min(pageBounds.width,rect.right-pageBounds.left),bottom=Math.min(pageBounds.height,rect.bottom-pageBounds.top);
                if(right>left&&bottom>top)links.push({url,left,top,right,bottom});
              }
            }
            const canvas=await html2canvas(page,{scale:Math.min(2,12000/Math.max(page.offsetWidth,page.offsetHeight)),useCORS:true,allowTaint:false,backgroundColor:"#ffffff",logging:false,windowWidth:Math.max(document.documentElement.clientWidth,page.offsetWidth)});
            if(!canvas.width||!canvas.height)throw new Error("No renderable document content.");
            const w=pdf.internal.pageSize.getWidth(),h=pdf.internal.pageSize.getHeight();
            const factor=Math.min(w/canvas.width,h/canvas.height);
            if(index)pdf.addPage();pdf.addImage(canvas.toDataURL("image/png"),"PNG",0,0,canvas.width*factor,canvas.height*factor);
            if(pageBounds.width>0&&pageBounds.height>0){
              const scaleX=canvas.width*factor/pageBounds.width,scaleY=canvas.height*factor/pageBounds.height;
              for(const link of links)pdf.link(link.left*scaleX,link.top*scaleY,(link.right-link.left)*scaleX,(link.bottom-link.top)*scaleY,{url:link.url});
            }
          }
          return pdf.output("blob");
        }finally{host.remove();}
  }
  async function download(format: "html" | "json" | "txt" | "pdf" | "docx") {
    try {
      const value=data();
      if(format==="pdf") {
        downloadBlob(await buildPdf(value),"pdf");setNotice("Formatted PDF downloaded with automatic page breaks. External media and complex layouts may differ.");
        return;
      }
      if(format==="docx") {
        const {Document,Packer,Paragraph,TextRun,HeadingLevel,Table,TableRow,TableCell,AlignmentType,ImageRun,LevelFormat,PageOrientation,WidthType,Header,Footer,PageNumber}=await import("docx");
        const px=(v:unknown)=>{const text=String(v??"");const n=parseFloat(text);return Number.isFinite(n)?n*(text.endsWith("pt")?4/3:1):0;};
        const twips=(v:unknown)=>Math.round(px(v)*15);
        const hex=(v:unknown)=>{const text=String(v??"");if(/^#[0-9a-f]{6}$/i.test(text))return text.slice(1);const m=/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(text);return m?m.slice(1).map(x=>Math.max(0,Math.min(255,Number(x))).toString(16).padStart(2,"0")).join(""):undefined;};
        const align=(v:unknown)=>v==="center"?AlignmentType.CENTER:v==="right"?AlignmentType.RIGHT:v==="justify"?AlignmentType.JUSTIFIED:AlignmentType.LEFT;
        const marks=(n:JSONContent)=>n.marks??[];
        const runStyle=(n:JSONContent)=>marks(n).find(m=>m.type==="textStyle")?.attrs??{};
        type Run=InstanceType<typeof TextRun>|InstanceType<typeof ImageRun>;
        type Block=InstanceType<typeof Paragraph>|InstanceType<typeof Table>;
        const runs=async(n:JSONContent):Promise<Run[]>=>{
          if(n.type==="text"){
            const a=runStyle(n),m=marks(n),has=(k:string)=>m.some(v=>v.type===k),highlight=hex(m.find(v=>v.type==="highlight")?.attrs?.color);
            return [new TextRun({text:n.text??"",bold:has("bold"),italics:has("italic"),strike:has("strike"),...(has("underline")?{underline:{}}:{}),subScript:has("subscript"),superScript:has("superscript"),font:a.fontFamily?String(a.fontFamily).split(",")[0].replace(/["']/g,""):"Georgia",size:a.fontSize?Math.round(px(a.fontSize)*1.5):24,color:hex(a.color)||hex(paperStyle.color),...(highlight?{shading:{fill:highlight}}:{})})];
          }
          if(n.type==="hardBreak")return [new TextRun({break:1})];
          if(n.type==="image"){
            try{const src=String(n.attrs?.src||"");const r=await fetch(src,{signal:AbortSignal.timeout(12000)});if(!r.ok)throw new Error();const blob=await r.blob();const type=blob.type==="image/png"?"png":blob.type==="image/jpeg"?"jpg":blob.type==="image/gif"?"gif":null;if(!type)throw new Error();const bitmap=await createImageBitmap(blob);const requested=px(n.attrs?.width)||bitmap.width;const width=Math.min(600,requested),height=px(n.attrs?.height)?px(n.attrs?.height)*width/requested:bitmap.height*width/bitmap.width;bitmap.close();return [new ImageRun({type,data:new Uint8Array(await blob.arrayBuffer()),transformation:{width,height},altText:{title:String(n.attrs?.alt||"Image"),description:String(n.attrs?.alt||"Image"),name:"Image"}})];}catch{return [new TextRun({text:`[Image: ${n.attrs?.alt||"image"}]`})];}
          }
          return (await Promise.all((n.content??[]).map(runs))).flat();
        };
        const para=async(n:JSONContent,list?:{kind:string;level:number})=>{
          const a=n.attrs??{},level=Math.max(1,Math.min(6,Number(a.level)||1));const headingLevels=[HeadingLevel.HEADING_1,HeadingLevel.HEADING_2,HeadingLevel.HEADING_3,HeadingLevel.HEADING_4,HeadingLevel.HEADING_5,HeadingLevel.HEADING_6];
          const line=String(a.nlxpCustomLineHeight??a.lineHeight??"");const lineNumber=parseFloat(line);const first=twips(a.importedTextIndent);
          return new Paragraph({children:await runs(n),alignment:align(a.textAlign),...(n.type==="heading"?{heading:headingLevels[level-1]}:{}),...(list?.kind==="bulletList"?{bullet:{level:list.level}}:list?.kind==="orderedList"?{numbering:{reference:"nlx-numbering",level:list.level}}:{}),indent:{left:twips(a.importedMarginLeft)+Number(a.nlxpIndent||0)*360,right:twips(a.importedMarginRight),...(first<0?{hanging:-first}:{firstLine:first})},spacing:{before:Math.max(0,twips(a.importedMarginTop)),after:Math.max(0,a.nlxpSpacing==null?180:twips(a.nlxpSpacing)),...(Number.isFinite(lineNumber)&&lineNumber>0?{line:Math.round(line.endsWith("px")?lineNumber*15:lineNumber*240)}:{})},...(hex(a.nlxpShade)?{shading:{fill:hex(a.nlxpShade)}}:{})});
        };
        const blocks=async(n:JSONContent,level=0,list?:{kind:string;level:number}):Promise<Block[]>=>{
          if(n.type==="nlxpAcademicBlock")return (await Promise.all((n.content??[]).map(c=>blocks(c,level,list)))).flat();
          if(n.type==="nlxpSmartArt"){
            const table=n.content?.[0];const rows=(table?.content||[]).map(row=>(row.content||[]).map(cell=>{const parts:string[]=[];const walk=(part:JSONContent)=>{if(part.text)parts.push(part.text);part.content?.forEach(walk);};walk(cell);return parts.join(" ");}));const variant=smartArtType(n.attrs?.variant);const label=getSmartArtTemplateRows(variant).title;let picture:Block;
            try{const img=new window.Image();await new Promise<void>((resolve,reject)=>{img.onload=()=>resolve();img.onerror=()=>reject(new Error("Cannot render SmartArt"));img.src=smartArtUri(variant,rows);});const canvas=document.createElement("canvas");canvas.width=900;canvas.height=420;const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Cannot render SmartArt");ctx.drawImage(img,0,0,900,420);const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/png"));if(!blob)throw new Error("Cannot render SmartArt");picture=new Paragraph({children:[new ImageRun({type:"png",data:new Uint8Array(await blob.arrayBuffer()),transformation:{width:560,height:261},altText:{title:label,description:label,name:label}})]});}catch{picture=new Paragraph({children:[new TextRun({text:"SmartArt: "+label,bold:true})]});}return [picture,...(table?await blocks(table,level):[])];
          }
          if(n.type==="table"){const rows=await Promise.all((n.content??[]).map(async row=>new TableRow({children:await Promise.all((row.content??[]).map(async cell=>{const children=(await Promise.all((cell.content??[]).map(c=>blocks(c,level)))).flat();return new TableCell({children:children.length?children:[new Paragraph("")],columnSpan:Number(cell.attrs?.colspan||1),rowSpan:Number(cell.attrs?.rowspan||1),...(cell.type==="tableHeader"?{shading:{fill:"CDD7DE"}}:{})});}))})));return [new Table({rows,width:{size:100,type:WidthType.PERCENTAGE}})];}
          if(n.type==="nlxpPageBreak")return [new Paragraph({pageBreakBefore:true})];
          if(["bulletList","orderedList","taskList"].includes(n.type??"")){const kind=n.type==="taskList"?"bulletList":n.type!;return (await Promise.all((n.content??[]).map(c=>blocks(c,level+1,{kind,level:Math.min(8,level)})))).flat();}
          if(["doc","listItem","taskItem","blockquote","nlxpReferenceBlock"].includes(n.type??""))return (await Promise.all((n.content??[]).map(c=>blocks(c,level,list)))).flat();
          return [await para(n,list)];
        };
        const landscape=landscapePage;const dimensions=[Math.round(short*1440/25.4),Math.round(long*1440/25.4)];
        const margins={top:twips(marginPx("Top")),bottom:twips(marginPx("Bottom")),left:twips(marginPx("Left")),right:twips(marginPx("Right"))};
        const hfParagraph=(text:string,kind:string)=>{const layout=pageSettings[kind+" layout"]||"Centered";return new Paragraph({alignment:layout==="Left aligned"||layout==="Document title"?AlignmentType.LEFT:layout==="Right aligned"||layout==="Date"||layout==="Page number"?AlignmentType.RIGHT:AlignmentType.CENTER,children:text.split(/(\{page\}|\{title\}|\{date\})/g).filter(Boolean).map(part=>part==="{page}"?new TextRun({children:[PageNumber.CURRENT]}):new TextRun(hfText(part,title,1).replace(/\|/g,"     "))) });};
        const doc=new Document({numbering:{config:[{reference:"nlx-numbering",levels:Array.from({length:9},(_,i)=>({level:i,format:LevelFormat.DECIMAL,text:`%${i+1}.`,alignment:AlignmentType.START,style:{paragraph:{indent:{left:720+360*i,hanging:360}}}}))}]},sections:[{properties:{page:{size:{width:dimensions[0],height:dimensions[1],orientation:landscape?PageOrientation.LANDSCAPE:PageOrientation.PORTRAIT},margin:margins},column:{count:Number(paperColumns)||1,space:480}},...(headerText||pageNumber==="Top"?{headers:{default:new Header({children:[...(headerText?[hfParagraph(headerText,"Header")]:[]),...(pageNumber==="Top"?[new Paragraph({alignment:AlignmentType.CENTER,children:[new TextRun({children:[PageNumber.CURRENT]})]})]:[])]})}}:{}),...(footerText||pageNumber==="Bottom"?{footers:{default:new Footer({children:[...(footerText?[hfParagraph(footerText,"Footer")]:[]),...(pageNumber==="Bottom"?[new Paragraph({alignment:AlignmentType.CENTER,children:[new TextRun({children:[PageNumber.CURRENT]})]})]:[])]})}}:{}),children:await blocks(value.document)}]});
        downloadBlob(await Packer.toBlob(doc),"docx");setNotice("Formatted Word document downloaded. Complex layout and unsupported media may differ.");return;
      }
      let text:string;
      if(format==="html"){
        await waitForPageAssets(value.html);
        const pages=splitPages();
        text=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Learning content</title><style>@page{size:${widthMm}mm ${heightMm}mm;margin:0}body{margin:0;background:#ffffff}</style></head><body>${pages.map((html,i)=>{const sheet=finishPage(exportPage(html,i+1),paperHeight);if(i<pages.length-1)sheet.style.breakAfter="page";return sheet.outerHTML;}).join("")}</body></html>`;
      }else text=format==="json"?JSON.stringify(value,null,2):editor!.getText();
      downloadBlob(new Blob([text],{type:format==="html"?"text/html":format==="json"?"application/json":"text/plain"}),format);setNotice("Document downloaded.");
    }catch(e){setNotice("Export failed: "+(e instanceof Error?e.message:"Unable to generate file."));}
  }
  function setFontSize(size: number) { chain().setFontSize(`${Math.min(96, Math.max(8, size))}px`).run(); }
  function setCase(kind: "upper" | "lower" | "title") {
    const { from, to } = editor!.state.selection;
    if (from === to) { setNotice("Select text to change its case."); return; }
    const edits: { from: number; to: number; text: string }[] = [];
    editor!.state.doc.nodesBetween(from, to, (node, pos) => {
      if (!node.isText || !node.text) return;
      const a = Math.max(from, pos), b = Math.min(to, pos + node.nodeSize);
      const selected = node.text.slice(a - pos, b - pos);
      if (selected) edits.push({ from: a, to: b, text: kind === "upper" ? selected.toUpperCase() : kind === "lower" ? selected.toLowerCase() : selected.replace(/\b\p{L}/gu, s => s.toUpperCase()) });
    });
    const tr = editor!.state.tr; for (const edit of edits.reverse()) tr.insertText(edit.text, edit.from, edit.to); editor!.view.dispatch(tr); editor!.commands.focus();
  }
  async function clipboardAction(action: "copy" | "cut" | "paste") {
    if (!editor || mode === "Preview" || markdownOpen || htmlOpen) { setNotice("Use the rich text Edit view for clipboard tools."); return; }
    try {
      const {from,to}=editor.state.selection;
      if(action === "paste") {
        const text=await navigator.clipboard.readText();
        if(text) editor.chain().focus().insertContent({type:"text",text}).run();
      } else {
        if(from===to){setNotice("Select content first.");return;}
        await navigator.clipboard.writeText(editor.state.doc.textBetween(from,to,"\n"));
        if(action==="cut" && editor.state.selection.from===from && editor.state.selection.to===to) editor.chain().focus().deleteSelection().run();
      }
    } catch {setNotice("Clipboard unavailable. Use your keyboard clipboard shortcuts.");}
  }
  function paintFormat() {
    if (!painter.current) {
      const { $from } = editor!.state.selection;
      painter.current = { marks: (editor!.state.storedMarks ?? $from.marks()).map(mark => ({ type: mark.type.name, attrs: mark.attrs })) };
      setPaintReady(true); setNotice("Formatting copied. Select destination text and click Format Painter again.");
    } else {
      const cmd = chain().unsetAllMarks(); for (const mark of painter.current.marks) cmd.setMark(mark.type, mark.attrs); cmd.run(); painter.current = null; setPaintReady(false); setNotice("Formatting applied.");
    }
  }
  function style(kind: string) {
    if (kind === "Quote") { chain().toggleBlockquote().run(); return; }
    if (kind.startsWith("Heading")) { chain().setHeading({ level: Number(kind.slice(-1)) as 1 | 2 | 3 | 4 | 5 | 6 }).run(); patchBlocks(editor!, { nlxpStyle: null, nlxpSpacing: null }); return; }
    if (kind === "Title") { chain().setHeading({ level: 1 }).run(); patchBlocks(editor!, { nlxpStyle: "title", nlxpSpacing: null }); return; }
    chain().setParagraph().run(); patchBlocks(editor!, { nlxpStyle: kind === "Subtitle" ? "subtitle" : null, nlxpSpacing: kind === "No spacing" ? "0px" : null });
  }
  function indent(delta: number) {
    if (editor!.isActive("listItem")) { (delta > 0 ? chain().sinkListItem("listItem") : chain().liftListItem("listItem")).run(); return; }
    if (editor!.isActive("taskItem")) { (delta > 0 ? chain().sinkListItem("taskItem") : chain().liftListItem("taskItem")).run(); return; }
    patchBlocks(editor!, attrs => ({ nlxpIndent: Math.min(8, Math.max(0, Number(attrs.nlxpIndent || 0) + delta)), importedMarginLeft:null }));
  }
  function applyList(kind: "bulletList" | "orderedList", marker: string) {
    if (!editor!.isActive(kind)) {
      const ok = kind === "bulletList" ? chain().toggleBulletList().run() : chain().toggleOrderedList().run();
      if (!ok) { setNotice("Select editable paragraphs first."); return; }
    }
    chain().updateAttributes(kind, {nlxpListStyle:marker}).run();
  }
  function listStart(value: number) {
    if (!editor!.isActive("orderedList")) { setNotice("Place the cursor inside a numbered list."); return; }
    chain().updateAttributes("orderedList", {start:value}).run();
  }
  function continueNumbering() {
    const {doc,selection:{ $from }}=editor!.state;
    let current=-1, depth=0;
    for(let d=$from.depth;d>0;d--) if($from.node(d).type.name==="orderedList"){current=$from.before(d);depth=d;break;}
    if(current<0){setNotice("Place the cursor inside a numbered list.");return;}
    let next=1, found=false;
    doc.descendants((node,pos)=>{if(pos>=current)return false;if(node.type.name==="orderedList" && doc.resolve(pos).depth+1===depth){next=(Number(node.attrs.start)||1)+node.childCount;found=true;} });
    if(!found){setNotice("No previous numbered list at this level.");return;}
    listStart(next);
  }
  function customListIndent() {
    const kind=editor!.isActive("bulletList")?"bulletList":editor!.isActive("orderedList")?"orderedList":null;
    if(!kind){setNotice("Select a list first.");return;}
    setActionDialog({title:"Adjust list indentation",label:"Indentation in pixels (12–160)",value:"28",apply:v=>{const n=Number(v);if(!Number.isFinite(n)||n<12||n>160){setNotice("Enter a number between 12 and 160.");return;}chain().updateAttributes(kind,{nlxpListIndent:`${n}px`}).run();}});
  }
  function multilevelStyle(kind:"bulletList"|"orderedList", mixed:boolean) {
    applyList(kind,kind==="bulletList"?"disc":"decimal");
    const {state,view}=editor!;const {$from}=state.selection;let depth=0;
    for(let d=$from.depth;d>0;d--)if($from.node(d).type.name===kind)depth=d;
    if(!depth)return;
    const root=$from.node(depth), pos=$from.before(depth),tr=state.tr;
    const walk=(node:typeof root,at:number,level:number)=>{
      const isList=node.type.name==="bulletList"||node.type.name==="orderedList";
      if(isList){const styles=node.type.name==="bulletList"?["disc","circle","square"]:mixed?["decimal","lower-alpha","lower-roman"]:["decimal"];tr.setNodeMarkup(at,undefined,{...node.attrs,nlxpListStyle:styles[level%styles.length]});}
      node.forEach((child,offset)=>walk(child,at+1+offset,level+(isList?1:0)));
    };walk(root,pos,0);if(tr.docChanged)view.dispatch(tr);
  }
  function sortLines() {
    const { from, to } = editor!.state.selection;
    if (from === to) { setNotice("Select multiple lines of text to sort A–Z."); return; }
    const text = editor!.state.doc.textBetween(from, to, "\n");
    const lines = text.split("\n"); if (lines.length < 2) { setNotice("Select at least two lines."); return; }
    chain().deleteSelection().insertContent(lines.sort((a, b) => a.localeCompare(b)).map(line => ({ type: "paragraph", content: line ? [{ type: "text", text: line }] : [] }))).run();
  }
  function findNext() {
    const matches = findMatches(editor!, findText, matchCase, wholeWords, searchSelection ? searchRange.current : null);
    if (!matches.length) { setFindStatus("No matches found."); setMatchIndex(-1); return; }
    const index = (matchIndex + 1) % matches.length; setMatchIndex(index); editor!.commands.setTextSelection(matches[index]); setFindStatus(`${index + 1} of ${matches.length} matches`);
  }
  function replace(all: boolean) {
    const matches = findMatches(editor!, findText, matchCase, wholeWords, searchSelection ? searchRange.current : null); if (!matches.length) { setFindStatus("No matches found."); return; }
    const chosen = all ? matches : [matches[Math.max(0, matchIndex) % matches.length]];
    const tr = editor!.state.tr; for (const match of [...chosen].reverse()) tr.insertText(replaceText, match.from, match.to); if(searchSelection&&searchRange.current)searchRange.current={from:tr.mapping.map(searchRange.current.from,-1),to:tr.mapping.map(searchRange.current.to,1)}; editor!.view.dispatch(tr); setMatchIndex(-1); setFindStatus(`${chosen.length} replacement${chosen.length === 1 ? "" : "s"} made.`);
  }
  function insertUrl() {
    const value = url.trim();
    try { const parsed = new URL(value); if (!["https:", "http:"].includes(parsed.protocol)) throw new Error(); }
    catch { setNotice("Enter a valid http:// or https:// URL."); return; }
    if (dialog === "image") chain().setImage({ src: value, alt: "Inserted image" }).run();
    else if (editor!.state.selection.empty) chain().insertContent({ type: "text", text: value, marks: [{ type: "link", attrs: { href: value } }] }).run();
    else chain().extendMarkRange("link").setLink({ href: value }).run();
    setDialog(null); setUrl("");
  }
  async function rotateSelectedImage(degrees:number){
    const ed=editor!;const selection=ed.state.selection;const pos=selection.from;const node=ed.state.doc.nodeAt(pos);if(node?.type.name!=="image"){setNotice("Select the image itself first.");return;}const src=String(node.attrs.src||"");
    try{const img=new window.Image();if(/^https?:/i.test(src))img.crossOrigin="anonymous";await new Promise<void>((resolve,reject)=>{img.onload=()=>resolve();img.onerror=()=>reject(new Error("Image could not be loaded for rotation."));img.src=src;});if(!img.naturalWidth||!img.naturalHeight)throw new Error("Image has no dimensions.");const quarter=Math.abs(degrees)%180===90;const canvas=document.createElement("canvas");canvas.width=quarter?img.naturalHeight:img.naturalWidth;canvas.height=quarter?img.naturalWidth:img.naturalHeight;const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Image rotation unavailable.");ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(degrees*Math.PI/180);ctx.drawImage(img,-img.naturalWidth/2,-img.naturalHeight/2);const rotated=canvas.toDataURL("image/png");if(ed.isDestroyed||ed.state.doc.nodeAt(pos)!==node){setNotice("The image changed. Select it again.");return;}const w=Number(node.attrs.width)||null,h=Number(node.attrs.height)||null;const width=quarter?(h||(w?Math.max(1,Math.round(w*img.naturalHeight/img.naturalWidth)):null)):w;const height=quarter?(w||(h?Math.max(1,Math.round(h*img.naturalWidth/img.naturalHeight)):null)):h;ed.view.dispatch(ed.state.tr.setNodeMarkup(pos,undefined,{...node.attrs,src:rotated,width,height,nlxpRotation:0}));setNotice("Image rotated.");}catch{setNotice("Unable to rotate this image. Download it and upload a local copy if its server blocks image editing.");}
  }
  function loadImage(file?: File) {
    if (!file) return;
    if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type) || file.size > 512 * 1024) { setNotice("Choose PNG, JPEG, GIF or WebP under 512 KB for this local demo."); return; }
    const reader = new FileReader(); reader.onload = () => { if (typeof reader.result === "string") chain().setImage({ src: reader.result, alt: file.name }).run(); }; reader.onerror = () => setNotice("Unable to read image."); reader.readAsDataURL(file);
  }
  function chooseFile(accept:string,purpose="document") {
    importPurpose.current=purpose;setImportKind(accept);if(importInput.current){importInput.current.accept=accept;importInput.current.click();}
  }
  const plainDoc=(text:string):JSONContent=>({type:"doc",content:text.split(/\r?\n/).map(line=>({type:"paragraph",content:line?[{type:"text",text:line}]:[]}))});
  function insertGrid(rows:string[][]) {
    if(!rows.length||!rows[0].length||rows.length>100||Math.max(...rows.map(r=>r.length))>30){setNotice("Use 1–100 rows and 1–30 columns.");return;}
    const width=Math.max(...rows.map(r=>r.length));
    chain().insertContent({type:"table",content:rows.map((r,i)=>({type:"tableRow",content:Array.from({length:width},(_,j)=>({type:i===0?"tableHeader":"tableCell",content:[{type:"paragraph",content:r[j]?[{type:"text",text:r[j]}]:[]}]}))}))}).run();
  }
  async function importFile(file?: File, automatic = false) {
    if(!file)return;
    if(file.size>20*1024*1024){setNotice("Choose a file under 20 MB.");return;}
    try {
      if(importPurpose.current==="csv") {const {default: Papa}=await import("papaparse");const result=Papa.parse<string[]>(await file.text(),{skipEmptyLines:true});if(result.errors.length){setNotice("CSV parsing failed: "+result.errors[0].message);return;}insertGrid(result.data);return;}
      if(!automatic&&dirty&&!window.confirm("Replace the current unsaved document?"))return;
      let content:JSONContent|string;
      if(/\.docx$/i.test(file.name)) {const mammoth=await import("mammoth");const bytes=await file.arrayBuffer();const result=await mammoth.convertToHtml({arrayBuffer:bytes});content=await restoreWordParagraphFormatting(result.value,bytes);}
      else if(/\.pdf$/i.test(file.name)) {
        const pdfjs=await import("pdfjs-dist");pdfjs.GlobalWorkerOptions.workerSrc="/pdf.worker.min.mjs";
        const pdf=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;
        const blocks:JSONContent[]=[];let hasText=false;
        try{for(let i=1;i<=pdf.numPages;i++){
          const page=await pdf.getPage(i),viewport=page.getViewport({scale:1});const text=await page.getTextContent();
          const lines:{x:number;y:number;end:number;size:number;text:string}[]=[];
          for(const item of text.items){if(!("str" in item)||!item.str.trim())continue;const [x,y]=[item.transform[4],item.transform[5]];const size=Math.hypot(item.transform[0],item.transform[1])||11;
            const previous=lines[lines.length-1];if(previous&&Math.abs(previous.y-y)<Math.max(2,size*.35)&&x>=previous.end-2){previous.text+=(x-previous.end>size*.2?" ":"")+item.str;previous.end=x+item.width;}
            else lines.push({x,y,end:x+item.width,size,text:item.str});
          }
          const left=Math.min(...lines.map(l=>l.x)),right=Math.max(...lines.map(l=>l.end));
          for(const line of lines){hasText=true;const centered=Math.abs((line.x+line.end)/2-viewport.width/2)<10&&line.x>left+8;const rightAligned=Math.abs(line.end-right)<8&&line.x>left+18&&!centered;
            blocks.push({type:"paragraph",attrs:{textAlign:centered?"center":rightAligned?"right":"left",importedMarginLeft:!centered&&!rightAligned&&line.x>left+4?`${Math.round((line.x-left)*4/3)}px`:null,nlxpSpacing:"0px"},content:[{type:"text",text:line.text,marks:[{type:"textStyle",attrs:{fontSize:`${line.size}pt`}}]}]});
          }
          if(i<pdf.numPages)blocks.push({type:"nlxpPageBreak"});
        }}finally{await pdf.destroy();}
        if(!hasText)throw new Error("No selectable text found. Scanned PDFs require OCR.");content={type:"doc",content:blocks};
      }
      else if(/\.json$/i.test(file.name)){const parsed=JSON.parse(await file.text());content=parsed.document??parsed;}
      else if(/\.html?$/i.test(file.name))content=safeHtml(await file.text());
      else if(/\.md$/i.test(file.name)){const source=await file.text();const {marked}=await import("marked");content=safeHtml(await marked.parse(source));setMarkdownSource(source);}
      else if(/\.txt$/i.test(file.name))content=plainDoc(await file.text());
      else throw new Error("Unsupported file type.");
      if (!editor || editor.isDestroyed) throw new Error("The editor is not ready. Please reopen it and retry.");
      // Parse HTML using the existing schema; keep strict validation for the resulting JSON.
      const normalized = typeof content === "string" ? normalizeImportedHtml(editor, content) : content;
      const validated = editor.schema.nodeFromJSON(normalized);
      if (validated.type !== editor.schema.topNodeType) throw new Error("The imported file is not a valid document.");
      validated.check();
      if (!editor.commands.setContent(validated.toJSON(), {errorOnInvalidContent:true})) throw new Error("The editor could not load the converted document.");
      if(/\.md$/i.test(file.name))markdownSaved.current={source:await file.text(),signature:JSON.stringify(editor.getJSON())};else markdownSaved.current=null;originalImport.current=file;setImportReport(["File: "+file.name,"Size: "+file.size+" bytes","Conversion completed using the editor schema. Unsupported HTML formatting or elements may have been simplified; review headings, tables, and missing assets."]);changeTitle(file.name.replace(/\.[^.]+$/,""));setTab("Editors");setMode("Edit");setNotice(/\.pdf$/i.test(file.name)?"PDF text imported with estimated line alignment and page breaks. Complex layouts and images are not preserved.":"Document imported. Review converted formatting before saving.");
    }catch(e){setNotice("Import failed: "+(e instanceof Error?e.message:"Unable to read file."));}
  }

  const openFind = () => { const {from,to}=editor!.state.selection;searchRange.current=from===to?null:{from,to};setSearchSelection(false);setFindOpen(true); setFindStatus(""); setMatchIndex(-1); };
  const openDialog = (type: "link" | "image") => { setUrl(""); setDialog(type); };
  const switchTab = (next: Tab) => {setContextTarget(null);setTab(next);};
  const opts = (values: string[], run: (v: string) => void) => values.map(label => ({ label, action: () => run(label) }));
  const textTool = (label: string, action: () => void, active = false) => <Tool key={label} label={label} className="nlx-text-tool" action={action} active={active}>{label}</Tool>;
  const tableOptions = [{ label: "Insert 3 × 3 table", action: () => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() }, { label: "Add row", action: () => chain().addRowAfter().run() }, { label: "Add column", action: () => chain().addColumnAfter().run() }, { label: "Delete row", action: () => chain().deleteRow().run() }, { label: "Delete column", action: () => chain().deleteColumn().run() }, { label: "Merge cells", action: () => chain().mergeCells().run() }, { label: "Split cell", action: () => chain().splitCell().run() }, { label: "Delete table", action: () => chain().deleteTable().run() }];

  const ask = (heading:string,label:string,apply:(v:string)=>void,value="",inputKind?:"url"|"email") => setActionDialog({title:heading,label,value,apply,inputKind});
  const info = (heading:string,lines:string[]) => setInfoPanel({title:heading,lines});
  const structured=(title:string,fields:StyleField[],values:Record<string,string>,apply:StyleForm["apply"])=>{setStyleError("");setStyleForm({title,fields,values,apply});};
  const chooseEntry=(title:string,items:string[],apply:(index:number)=>void)=>{if(!items.length){setNotice("No items available.");return;}const options=items.map((v,i)=>`${i+1}. ${v.length>100?v.slice(0,97)+"…":v}`);structured(title,[{key:"item",label:"Select item",type:"select",options}],{item:options[0]},v=>{const index=options.indexOf(v.item);if(index<0)throw new Error("Select an item.");apply(index);});};
  const insertText = (v:string) => { if(v.trim()) chain().insertContent({type:"paragraph",content:[{type:"text",text:v}]}).run(); };
  const insertBlock = (heading:string, body:string) => chain().insertContent([{type:"heading",attrs:{level:3},content:[{type:"text",text:heading}]},{type:"paragraph",content:body?[{type:"text",text:body}]:[]}]).run();
  const headings = () => { const result:string[]=[]; editor!.state.doc.descendants(n=>{if(n.type.name==="heading")result.push(n.textContent);});return result; };
  function validHttp(value:string){try{const u=new URL(value);return ["http:","https:"].includes(u.protocol);}catch{return false;}}
  function insertResource(label:string){ask("Insert "+label,"URL",v=>{if(!validHttp(v)){setNotice("Enter a valid HTTP(S) URL.");return;}chain().insertContent({type:"paragraph",content:[{type:"text",text:label+": "+v,marks:[{type:"link",attrs:{href:v}}]}]}).run();},"","url");}
  function createActivity(kind:string) {
    const fields:Record<string,string[]>={Assignment:["Instructions","Deliverables","Assessment criteria","Due date"],Submission:["Submission instructions","Accepted file formats","Deadline"],Exercise:["Objective","Instructions","Expected result"],Reflection:["Prompt","Guiding questions"],Discussion:["Discussion prompt","Participation guidelines"],Task:["Instructions","Completion criteria"],"Case Study":["Background","Problem","Evidence","Discussion questions"]};
    const entries=fields[kind]?.map(label=>({label,value:""}))??(kind==="Equation"?[{label:"Expression",value:FORMULA_PATTERNS.Fraction}]:kind==="True/False"?[{label:"True",value:""},{label:"False",value:""}]:kind==="Multiple Choice"?[{label:"",value:""},{label:"",value:""}]:kind==="Chart"?[{label:"Category A",value:"40"},{label:"Category B",value:"75"}]:[{label:"",value:""},{label:"",value:""}]);
    setActivityBuilder({edit:false,data:{id:crypto.randomUUID(),kind,title:kind==="Equation"?"Equation":"",entries,answer:0,variant:kind==="Chart"?"Column":kind==="Infographic"?"Process":kind==="Equation"?"Fraction":undefined}});
  }
  function openActivityEditor(kinds:string[]) {
    const all=activities().filter(x=>kinds.includes(x.data.kind));const selected=all.find(x=>x.pos===editor!.state.selection.from);
    if(selected||all.length===1){const item=selected||all[0];setActivityBuilder({edit:true,data:item.data});return;}
    if(!all.length){setNotice("Insert an item first, then select it in the document to edit.");return;}
    setNotice("Select the specific block in the editing area, then choose Edit again.");
  }
  function applyActivity(a:ActivityData) {
    const ed=editor;
    if(!ed)return;
    try {
      if(activityBuilder?.edit){
        const hit=activities().find(x=>x.data.id===a.id);
        if(!hit){setNotice("The block no longer exists.");return;}
        const node=ed.state.doc.nodeAt(hit.pos)!;
        ed.view.dispatch(ed.state.tr.setNodeMarkup(hit.pos,undefined,{...node.attrs,payload:a}));
      } else if(a.kind==="Equation") {
        const expression=a.entries[0]?.value.trim();
        if(!expression){setNotice("Enter an equation first.");return;}
        const {state}=ed;
        const equation=state.schema.nodes.nlxpEquation.create({payload:a});
        const tr=state.tr;
        const parent=state.selection.$from.parent;
        if(parent.inlineContent && parent.type.contentMatch.matchType(equation.type)!==null) {
          tr.replaceSelectionWith(equation,false);
        } else {
          // A code block or block selection cannot contain an inline equation.
          const paragraph=state.schema.nodes.paragraph.create(null,equation);
          tr.replaceSelectionWith(paragraph,false);
        }
        let position=-1;
        tr.doc.descendants((node,pos)=>{if(node.type.name==="nlxpEquation"&&node.attrs.payload?.id===a.id)position=pos;});
        if(position<0){setNotice("Cannot insert here. Place the cursor in a normal paragraph and try again.");return;}
        tr.setSelection(TextSelection.near(tr.doc.resolve(position+equation.nodeSize),1));
        ed.view.dispatch(tr.scrollIntoView());
      } else if(!chain().insertContent({type:"nlxpActivity",attrs:{payload:a}}).run()) {
        setNotice("Unable to insert this activity at the current selection.");return;
      }
      setActivityBuilder(null);
      if(a.kind==="Equation"){setMode(current=>current==="Preview"?"Edit":current);ed.commands.focus();}
    } catch(err){setNotice(err instanceof Error?err.message:"Unable to apply content.");}
  }

  function handleActivityClick(target:EventTarget|null) {
    if(!(target instanceof HTMLElement))return;
    const map=target.closest<HTMLElement>("[data-nlxp-map]");if(map){const config=parseMap(map.getAttribute("data-nlxp-map"));if(config)setMapDialog({config,view:true});return;}
    const button=target.closest<HTMLButtonElement>("button[data-nlxp-check],button[data-nlxp-activity-tab],button[data-nlxp-scenario]");if(!button)return;
    const section=button.closest<HTMLElement>("[data-nlxp-activity]");const a=activityData(section?.getAttribute("data-nlxp-payload"));if(!section||!a)return;
    if(button.hasAttribute("data-nlxp-activity-tab")){const index=button.dataset.nlxpActivityTab;section.querySelectorAll<HTMLElement>("[data-nlxp-activity-panel]").forEach(el=>el.hidden=el.dataset.nlxpActivityPanel!==index);section.querySelectorAll<HTMLButtonElement>("[data-nlxp-activity-tab]").forEach(el=>el.setAttribute("aria-pressed",String(el===button)));return;}
    const result=section.querySelector<HTMLElement>("[data-nlxp-result]");if(!result)return;
    if(button.hasAttribute("data-nlxp-scenario")){result.textContent=a.entries[Number(button.dataset.nlxpScenario)]?.value||"";return;}
    if(a.kind==="Matching"){const inputs=Array.from(section.querySelectorAll<HTMLSelectElement>("[data-nlxp-match]"));if(inputs.some(el=>!el.value)){result.textContent="Choose every match first.";return;}const score=inputs.filter(el=>el.value===a.entries[Number(el.dataset.nlxpMatch)]?.value).length;result.textContent=`${score} of ${a.entries.length} correct. ${score===a.entries.length?"Well done!":"Try again."}`;return;}
    const selected=section.querySelector<HTMLInputElement>("[data-nlxp-answer]:checked");if(!selected){result.textContent="Select an answer first.";return;}result.textContent=Number(selected.value)===a.answer?"Correct! "+(a.feedback||""):"Incorrect. Try again. "+(a.feedback||"");
  }
  function activities(){const result:{pos:number;data:ActivityData}[]=[];editor!.state.doc.descendants((node,pos)=>{if(node.type.name==="nlxpActivity"||node.type.name==="nlxpEquation"){const a=activityData(node.attrs.payload);if(a)result.push({pos,data:a});}});return result;}
  function editQuiz(option:string){const all=activities().filter(x=>["Multiple Choice","True/False","Matching"].includes(x.data.kind));if(!all.length){setNotice("Insert a quiz first.");return;}if(option==="Scoring"){info("Quiz scoring",all.map(x=>`${x.data.title}: ${x.data.kind==="Matching"?x.data.entries.length:1} possible point(s) in local preview`));return;}ask("Quiz — "+option,"Choose quiz number: "+all.map((x,i)=>`${i+1}. ${x.data.title}`).join(" | "),v=>{const item=all[Number(v)-1];if(!item){setNotice("Invalid quiz number.");return;}if(option==="Answers"&&item.data.kind==="Matching"){info("Matching answers",item.data.entries.map(e=>e.label+" → "+e.value));return;}ask(option,option==="Answers"?"Correct option number (1-based)":"Feedback text",text=>{let payload={...item.data};if(option==="Answers"){const index=Number(text)-1;if(!Number.isInteger(index)||index<0||index>=payload.entries.length){setNotice("Invalid answer number.");return;}payload={...payload,answer:index};}else payload={...payload,feedback:text};const node=editor!.state.doc.nodeAt(item.pos);if(node?.type.name!=="nlxpActivity"){setNotice("The activity changed. Select it again.");return;}editor!.view.dispatch(editor!.state.tr.setNodeMarkup(item.pos,undefined,{...node.attrs,payload}));},option==="Answers"?String((item.data.answer??0)+1):item.data.feedback||"");},"1");}
  function checkDocument(){const issues:string[]=[];const seen=new Set<string>();let last=0;editor!.state.doc.descendants(n=>{if(n.type.name==="heading"){const level=Number(n.attrs.level);if(level>last+1)issues.push("Skipped heading level: "+n.textContent);if(seen.has(n.textContent.trim().toLowerCase()))issues.push("Duplicate heading: "+n.textContent);seen.add(n.textContent.trim().toLowerCase());last=level;if(!n.textContent.trim())issues.push("Empty heading");}if(n.type.name==="image"&&!n.attrs.alt)issues.push("Image missing alternative text");if(n.type.name==="table"&&!n.firstChild?.firstChild?.type.name.includes("Header"))issues.push("Table has no detected header row");});if(editor!.isEmpty)issues.push("Document is empty");const words=editor!.getText().match(/\b(\w+)\s+\1\b/gi)||[];if(words.length)issues.push("Repeated words: "+words.join(", "));return issues;}
  const setting = (key:string,value:string) => {setPageSettings(old=>({...old,[key]:value})); setNotice(`${key}: ${value} (local editor setting)`);};
  const pending = (group:string,option:string) => {if(onAction){void Promise.resolve().then(()=>onAction({tab,group,option,value:data()})).catch(()=>setNotice("The connected action failed."));return;}info(`${group} — ${option}`,["This operation needs the corresponding LMS service or an additional editor extension. It is not connected in the frontend-only build."]);};
  const readLocal = (key:string):TextEditorValue[] => {try{return JSON.parse(localStorage.getItem(storageKey+key)||"[]");}catch{return [];}};
  const restoreValue = (v:TextEditorValue) => {
    if(dirty && !window.confirm("Replace unsaved changes?")) return;
    try {
      editor!.commands.setContent(v.document,{errorOnInvalidContent:true});
      setHtmlOpen(v.richHtml!==undefined);setHtmlSource(v.richHtml??"");
      const m=v.metadata;
      setPageStyle(m?.pageStyle??{});setWatermark(m?.watermark??"");setHeaderText(m?.headerText??"");setFooterText(m?.footerText??"");setPageNumber(m?.pageNumber??"Hide");setPageSettings(m?.pageSettings??{});setSources(m?.sources??[]);setLocalNotes(m?.localNotes??[]);
      changeTitle(v.title);setMode("Edit");setFilePicker(null);
    } catch {setNotice("Unable to load this document.");}
  };
  const openFilePicker=(title:string,items:TextEditorValue[],action="Open",manage=false,menu=false)=>{setFileQuery("");setFilePicker({title,items,action,selected:-1,manage,menu});};
  const pickSaved=(kind:string,values:TextEditorValue[])=>openFilePicker(kind,values,kind.toLowerCase().includes("version")||kind==="Restore"?"Restore":"Open");
  function builtInTemplates():TextEditorValue[]{
    const existing=EDUCATION_TEMPLATES.map(t=>{
      let html=t.title==="TOC Template"?`<h1>Table of Contents</h1><ol>${t.sections.map(x=>`<li><p>${x}</p></li>`).join("")}</ol><p>Update entries to match your document headings.</p>`:`<h1>${t.title.replace(" Template","")}</h1><p>[Enter title, author and date]</p>${t.sections.map(x=>`<h2>${x}</h2><p>[Enter ${x.toLowerCase()} here]</p>`).join("")}`;
      const legacyType=LEGACY_TEMPLATE_TYPES[t.title];
      if(legacyType){const old=buildAcademicTemplate(legacyType,academicContext,courseOutcomes);const missing:Record<string,string[]>={"Course Template":["Learning outcomes","Prerequisites","Module outline","Assessment strategy","Learning resources"],"Lab Template":["Safety precautions","Observations","Results","Conclusion"],"Lesson Plan Template":["Learning objectives","Assessment","Differentiation","Reflection"]};const temp=document.createElement("div");temp.innerHTML=old;const headings=new Set(Array.from(temp.querySelectorAll("h1,h2,h3,h4")).map(e=>e.textContent?.trim().toLowerCase()));html=old+(missing[t.title]||[]).filter(x=>!headings.has(x.toLowerCase())).map(x=>`<h3>${escapeHtml(x)}</h3><p>[Enter ${escapeHtml(x.toLowerCase())} here]</p>`).join("");}
      return {title:t.title,html,document:normalizeImportedHtml(editor!,html)};
    });
    const additional=Object.entries(LEGACY_TEMPLATE_TYPES).filter(([name])=>!EDUCATION_TEMPLATES.some(t=>t.title===name)).map(([name,type])=>{const structure=type.startsWith("syllabus_")?type.slice(9) as SyllabusStructureType:"";const html=structure?buildSyllabusDraftTableTemplate(structure,academicContext,academicContext?.syllabusTitle,academicContext?.syllabusVersion):buildAcademicTemplate(type,academicContext,courseOutcomes);return {title:name,html,document:normalizeImportedHtml(editor!,html)};});
    return [...existing,...additional];
  }
  function browseTemplates(){openFilePicker("Education templates",[...builtInTemplates(),...readLocal(":templates")],"Use template");}
  function chooseTemplate(name:string){const item=builtInTemplates().find(t=>t.title===name);if(item)openFilePicker(name,[item],"Use template");}
  function applyFilePicker(){if(!filePicker)return;const item=filePicker.items[filePicker.selected];if(!item)return;
    if(filePicker.action==="Compare"){setFilePicker(null);info("Version comparison",["Saved: "+new DOMParser().parseFromString(item.html,"text/html").body.textContent,"Current: "+editor!.getText()]);return;}
    restoreValue(item);
  }
  async function generateAI(){
    const d=aiDialog;if(!d||aiRequest.current)return;
    if(!d.context.trim()&&!d.instruction.trim()&&!d.image){setAIError("Enter a topic, content or instructions first.");return;}
    if(d.context.length+d.instruction.length>30000){setAIError("Limit AI input to 30,000 characters. Select a smaller section.");return;}
    const controller=new AbortController();aiRequest.current=controller;setAIBusy(true);setAIError("");setAIOutput("");
    try{
      let result:string;
      if(d.group==="Check"&&d.option==="Repetition"){
        const hits=Array.from(d.context.matchAll(/\b(\w+)\s+\1\b/gi),m=>m[0]);result=hits.length?hits.map(x=>`- ${x} → ${x.split(/\s+/)[0]}`).join("\n"):"No consecutive repeated words found.";
      }else if(d.group==="Convert"&&d.option==="Text to Table"){
        const rows=d.context.trim().split(/\r?\n/).map(r=>r.split("\t"));
        if(rows.length>1&&rows.every(r=>r.length===rows[0].length)&&rows[0].length>1){const escape=(v:string)=>v.replace(/\|/g,"\\|");result=["| "+rows[0].map(escape).join(" | ")+" |","| "+rows[0].map(()=>"---").join(" | ")+" |",...rows.slice(1).map(r=>"| "+r.map(escape).join(" | ")+" |")].join("\n");}
        else result=await requestAI(d,controller.signal);
      }else result=await requestAI(d,controller.signal);
      if(controller.signal.aborted)return;
      if(typeof result!=="string"||!result.trim())throw new Error("The AI service returned no content.");
      aiOrigin.current={doc:d.doc,from:d.from,to:d.to};setAIOutput(result);setAIDialog(old=>old?{...old,resultOnly:true}:old);
    }catch(e){if(!controller.signal.aborted)setAIError(e instanceof Error?e.message:"AI generation failed.");}
    finally{if(aiRequest.current===controller){aiRequest.current=null;setAIBusy(false);}}
  }
  async function requestAI(d:NonNullable<typeof aiDialog>,signal:AbortSignal):Promise<string>{
    const instruction=`Language: ${d.language}. Audience: ${d.audience}. ${d.instruction}`;
    if(onAI&&!d.image)return onAI({group:d.group,option:d.option,selection:d.context+"\n\n"+instruction,value:data()});
    const response=await fetch("/api/course-management/ai-hub",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({group:d.group,option:d.option,context:d.context,instruction,image:d.image}),signal});
    const result=await response.json().catch(()=>null);if(!response.ok)throw new Error(result?.error||`AI request failed (${response.status}). Check the API route.`);
    return result?.text;
  }
  async function applyAI(replace:boolean){
    if(!aiOutput.trim()||aiRequest.current)return;
    const ed=editor!;const origin=aiOrigin.current;const current=ed.state.doc;
    let from=ed.state.selection.from,to=ed.state.selection.to;
    if(replace&&aiDialog&&aiDialog.group!=="Apply"&&origin){if(!current.eq(origin.doc)){setAIError("Document changed after generation. Close this preview and select the text again, then use Apply → Replace.");return;}from=origin.from;to=origin.to;}
    if(replace&&from===to){setAIError("Select the text to replace first.");setNotice("Select the text to replace first.");return;}
    if(replace&&!window.confirm("Replace the selected content with the reviewed AI output?"))return;
    try{
      const {marked}=await import("marked");const html=safeHtml(await marked.parse(aiOutput));const content=normalizeImportedHtml(ed,html).content||[];
      if(ed.isDestroyed||!ed.state.doc.eq(current))throw new Error("Document changed. Please apply the output again.");
      if(!content.length)throw new Error("No insertable content.");
      setMode("Edit");const ok=ed.chain().focus().insertContentAt(replace?{from,to}:to,content).scrollIntoView().run();
      if(!ok)throw new Error("Could not apply the AI output at this location.");setAIDialog(null);setNotice(replace?"AI output replaced the selection.":"AI output inserted.");
    }catch(e){const msg=e instanceof Error?e.message:"Unable to apply output.";setAIError(msg);setNotice(msg);}
  }
  function closeAI(){aiRequest.current?.abort();aiRequest.current=null;setAIBusy(false);setAIDialog(null);setAIError("");}
  function updateRichHtml(source:string){setHtmlSource(source);setDirty(true);setStatus("Not Saved yet");try{editor!.commands.setContent(normalizeImportedHtml(editor!,safeHtml(source)),{errorOnInvalidContent:true});}catch{setNotice("HTML source retained; rich-text/PDF fallback could not be updated.");}}
  function openRichHtml(view:ViewMode="Split"){if(!htmlOpen){if(markdownOpen&&!window.confirm("Switch from Markdown to HTML source?"))return;const raw=editor!.getText({blockSeparator:"\n"});const source=editor!.isEmpty?"":looksLikeHtmlSource(raw)?raw:editor!.getHTML();setMarkdownOpen(false);setHtmlOpen(true);updateRichHtml(source);}setMode(view);}
  async function openMarkdown(view:ViewMode="Split") {
    if(htmlOpen){if(!window.confirm("Switch to Markdown? Custom HTML styling may be lost."))return;setHtmlOpen(false);}
    if(!editor)return;
    if(markdownOpen){setMode(view);return;}
    const document: JSONContent = editor.getJSON();
    const saved=markdownSaved.current;
    if(saved?.signature===JSON.stringify(editor.getJSON()))setMarkdownSource(saved.source);
    else if(editor.isEmpty)setMarkdownSource("");
    else if(markdownMode&&looksLikeMarkdown(editor.getText({blockSeparator:"\n"}))&&document.content?.every(n=>n.type==="paragraph")){setMarkdownSource(document.content!.map(p=>(p.content||[]).map((n: JSONContent)=>{let t=n.text||"";if(n.marks?.some(m=>m.type==="bold"))t="**"+t+"**";if(n.marks?.some(m=>m.type==="italic"))t="*"+t+"*";return t;}).join("")).join("\n"));}
    else {if(!window.confirm("Replace existing rich content with Markdown? Unsupported elements will be removed when you edit the source."))return;setMarkdownSource("");}
    setMode(view);setMarkdownError("");setMarkdownOpen(true);
  }
  function updateMarkdown(source:string){setMarkdownSource(source);try{const doc=normalizeImportedHtml(editor!,markdownToHtml(source));if(!editor!.commands.setContent(doc,{errorOnInvalidContent:true}))throw Error("Unable to render Markdown.");markdownSaved.current={source,signature:JSON.stringify(editor!.getJSON())};setMarkdownError("");setDirty(true);setStatus("Not Saved yet");}catch(e){setMarkdownError(e instanceof Error?e.message:"Unable to render Markdown.");setDirty(true);}}
  const currentRibbonTab=tab;
  function runRibbon(group:string,option:string,tab:Tab=currentRibbonTab) {
    if(tab==="Insert"){
      if(group==="Tables")group="Table";
      if(group==="Chart"){group="Data";option="Chart";}
      if(group==="Online Video"){group="Resources";option="Video";}
      if(group==="Links"){group="Hyperlink";}
      if(group==="Equation"){group="Math";option=option==="Edit Equation"?option:"Equation";}
      if(group==="Symbol"||group==="Icons"){setSymbolsOpen(true);return;}
      if(group==="Screenshot"){imageInput.current?.click();return;}
      if(group==="Header"||group==="Footer"){setHfGallery({kind:group,layout:pageSettings[group+" layout"]||"Centered",text:group==="Header"?headerText:footerText});return;}
      if(group==="Page Number"){setPageNumber(option);return;}
      if(["Cover Page","Blank Page","Page Break","Shapes","Comments"].includes(group)){
        if(markdownOpen||htmlOpen){setNotice("Convert source to Rich Text first.");return;}
        if(group==="Page Break"||group==="Blank Page"){chain().insertContent(group==="Blank Page"?[{type:"nlxpPageBreak"},{type:"paragraph"},{type:"nlxpPageBreak"}]:{type:"nlxpPageBreak"}).run();return;}
        if(group==="Cover Page"){const content:JSONContent[]=[{type:"heading",attrs:{level:1,textAlign:"center"},content:[{type:"text",text:title.trim()||"Untitled document"}]},{type:"paragraph",attrs:{textAlign:"center"},content:[{type:"text",text:option==="Academic cover"?"Academic learning document":"Prepared by: __________________"}]},{type:"nlxpPageBreak"}];editor!.chain().focus().insertContentAt(0,content).run();setMode("Edit");return;}
        if(group==="Shapes"){const shapes:Record<string,string>={Rectangle:"▭",Circle:"○",Triangle:"△",Arrow:"→"};chain().insertContent({type:"text",text:shapes[option]||"□"}).run();return;}
        if(group==="Comments"){ask("Add local comment","Comment text",v=>{if(v.trim()){setLocalNotes(old=>[...old,v.trim()]);setNotice("Local comment saved in document metadata.");}});return;}
      }
    }
    if(tab==="Source"&&group==="Rich HTML5"){
      if(option==="Import HTML"){htmlFile.current?.click();return;}
      if(option==="Export HTML"){downloadBlob(new Blob([htmlOpen?htmlSource:editor!.getHTML()],{type:"text/html;charset=utf-8"}),"html");return;}
      if(option==="Convert to Rich Text"){if(htmlOpen&&!window.confirm("Convert to rich text? Custom CSS and unsupported elements may be lost."))return;setHtmlOpen(false);setTab("Editors");setMode("Edit");setDirty(true);return;}
      openRichHtml(option==="Preview HTML"?"Preview":"Split");return;
    }
    if(tab==="Source"&&group==="Markdown"){
      if(option==="Import Markdown"){markdownFile.current?.click();return;}
      if(option==="Export Markdown"){if(markdownOpen){downloadBlob(new Blob([markdownSource],{type:"text/markdown;charset=utf-8"}),"md");return;}const saved=markdownSaved.current;if(saved?.signature!==JSON.stringify(editor!.getJSON())){setNotice("Apply Markdown source before exporting. Rich-text changes cannot be exported losslessly.");return;}downloadBlob(new Blob([saved.source],{type:"text/markdown;charset=utf-8"}),"md");return;}
      if(option==="Convert to Rich Text"){if(markdownOpen&&markdownError)return;setMarkdownOpen(false);markdownSaved.current=null;setDirty(true);setStatus("Not Saved yet");setTab("Editors");setMode("Edit");return;}
      void openMarkdown(option==="Preview Markdown"?"Preview":"Split");return;
    }
    if(tab==="Insert"&&group==="Data"&&option.includes("Product Card")){
      if(!editor)return;
      if(markdownOpen||htmlOpen){setNotice("Convert source to Rich Text before inserting product cards.");return;}
      const selection=editor.state.selection;const selected=selection instanceof NodeSelection&&selection.node.type.name==="nlxpProductCard"?selection:null;
      if(option!=="Insert Product Card"&&!selected){setNotice("Select a product card in the editing area first.");return;}
      if(option==="Remove Product Card"){editor.chain().focus().deleteSelection().run();return;}
      const pos=option==="Edit Product Card"?selected?.from:undefined;
      const fields:StyleField[]=[{key:"name",label:"Product name *"},{key:"description",label:"Short description *"},{key:"category",label:"Category"},{key:"brand",label:"Brand / Provider"},{key:"image",label:"Image URL"},{key:"features",label:"Features"},{key:"specifications",label:"Specifications"},{key:"price",label:"Price"},{key:"currency",label:"Currency",type:"select",options:["INR","USD","EUR","GBP"]},{key:"url",label:"Product URL"},{key:"button",label:"Button label"},{key:"application",label:"Learning application"},{key:"layout",label:"Card layout",type:"select",options:["Single","Two columns","Three columns"]},{key:"position",label:"Image position",type:"select",options:["Top","Left","Right"]},{key:"color",label:"Card colour",type:"color"}];
      structured(option,fields,pos===undefined?{...productDefaults}:parseProduct(selected!.node.attrs.config),v=>{if(!v.name.trim()||!v.description.trim())throw Error("Enter product name and description.");if((v.url&&!productUrl(v.url))||(v.image&&!productImage(v.image)))throw Error("Enter a valid product URL and image URL or upload an image.");if(v.price&&(!Number.isFinite(Number(v.price))||Number(v.price)<0))throw Error("Enter a valid non-negative price.");const attrs={config:JSON.stringify(v)};if(pos!==undefined){if(editor.state.doc.nodeAt(pos)?.type.name!=="nlxpProductCard")throw Error("Product card no longer exists.");editor.view.dispatch(editor.state.tr.setNodeMarkup(pos,undefined,attrs));}else if(!editor.chain().focus().insertContent({type:"nlxpProductCard",attrs}).run())throw Error("Unable to insert product card.");setMode("Edit");});return;
    }
    if(tab==="Insert"&&group==="Data"&&option.includes("Dynamic Map")){
      if(!editor)return;
      if(option==="Dynamic Map"){setMapDialog({});return;}
      const selection=editor.state.selection;
      if(!(selection instanceof NodeSelection)||selection.node.type.name!=="nlxpDynamicMap"){setNotice("Select the map in the document first.");return;}
      if(option==="Remove Dynamic Map"){editor.chain().focus().deleteSelection().run();return;}
      const config=parseMap(selection.node.attrs.config);if(config)setMapDialog({config,pos:selection.from});return;
    }
    if(tab==="Test"&&group==="Zoom"){setZoom(v=>option==="Reset"?100:Math.max(50,Math.min(200,v+(option==="Zoom In"?10:-10))));return;}
    // The combined Resources menu delegates to the existing handlers.
    if(tab==="Insert"&&group==="Resources"){
      group=["Web Link","Email","File Link"].includes(option)?"Links":["PDF","Word","PowerPoint"].includes(option)?"Documents":"Media";
    }
    if(tab==="AI Hub"){
      const ed=editor!;const {from,to}=ed.state.selection;
      const selected=ed.state.doc.textBetween(from,to,"\n");
      if(group==="Apply"){
        if(!aiOutput.trim()){setNotice("Generate AI content first.");return;}
        if(option==="Preview"){setAIError("");setAIDialog({group,option,context:"",instruction:"",language:"English",audience:"General learners",image:"",from,to,doc:ed.state.doc,resultOnly:true});return;}
        void applyAI(option==="Replace");return;
      }
      if(aiBusy){setNotice("An AI request is already running.");return;}
      const image=group==="Access"&&option==="Alt Text"&&ed.state.selection instanceof NodeSelection&&ed.state.selection.node.type.name==="image"?String(ed.state.selection.node.attrs.src||""):"";
      setAIError("");setAIDialog({group,option,context:selected||ed.getText(),instruction:"",language:pageSettings.Languages||"English",audience:"General learners",image:/^data:image\/(png|jpeg|webp);base64,/.test(image)&&image.length<2800000?image:"",from,to,doc:ed.state.doc});return;
    }
    if(tab==="File"){
      if(group==="Open"&&["Continue Last Draft","Recover Unsaved Changes"].includes(option)){try{const raw=localStorage.getItem(storageKey+(option==="Recover Unsaved Changes"?":recovery":""));if(option==="Recover Unsaved Changes"){void readEditorRecovery(storageKey).then(saved=>{if(saved)restoreValue(saved);else if(raw)restoreValue(JSON.parse(raw));else setNotice("No saved recovery document found.");}).catch(()=>setNotice("Could not restore document."));}else if(raw)restoreValue(JSON.parse(raw));else setNotice("No saved recovery document found.");}catch{setNotice("Could not restore document.");}return;}
      if(group==="Save"&&option==="Autosave Status"){info("Autosave Status",[localStorage.getItem(storageKey+":recovery")?"A local recovery copy exists.":"No unsaved recovery copy.","Recovery is stored on this browser after editing pauses. Save Draft commits the document."]);return;}
      if(group==="Versions"&&option==="Create Checkpoint"){try{localStorage.setItem(storageKey+":history",JSON.stringify([data(),...readLocal(":history")].slice(0,10)));setNotice("Checkpoint created.");}catch{setNotice("Checkpoint could not be saved.");}return;}
      if(group==="Versions"&&option==="Original Source"){if(!originalImport.current){setNotice("No original imported file in this session.");return;}const file=originalImport.current;const address=URL.createObjectURL(file);const a=document.createElement("a");a.href=address;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(address),30000);setNotice("Original source downloaded for comparison.");return;}
      if(group==="Versions"&&option==="Compare Versions"){openFilePicker("Compare versions",readLocal(":history"),"Compare");return;}
      if(group==="Delete"&&option==="View Deleted Items"){pickSaved("Deleted items",readLocal(":trash"));return;}
      if(group==="Delete"&&option==="Restore Archived Content"){pickSaved("Archived items",readLocal(":archive"));return;}
      if(group==="New"&&option==="Document"){if(!dirty||window.confirm("Discard unsaved changes?")){editor!.commands.clearContent();changeTitle("Untitled document");setMode("Edit");editor!.commands.focus("start");}return;}
      if(group==="New"||group==="Template"){
        if(option==="Save as Template"){ask("Save as Template","Template name",v=>{if(!v.trim())return;try{localStorage.setItem(storageKey+":templates",JSON.stringify([{...data(),title:v.trim()},...readLocal(":templates")].slice(0,30)));setNotice("Template saved locally.");}catch{setNotice("Unable to save template.");}},title);}
        else if(option==="Manage Templates")openFilePicker("Manage saved templates",readLocal(":templates"),"Use template",true);
        else if(option==="From Template")openFilePicker("Templates",[],"Use template",false,true);
        else if(EDUCATION_TEMPLATES.some(t=>t.title===option)||Object.prototype.hasOwnProperty.call(LEGACY_TEMPLATE_TYPES,option))chooseTemplate(option);
        else browseTemplates();return;
      }
      if(group==="Open"&&option==="Recent"){try{const raw=localStorage.getItem(storageKey);const copies=readLocal(":copies");pickSaved("Recent documents",raw?[JSON.parse(raw),...copies]:copies);}catch{setNotice("Unable to open local documents.");}return;}
      if(group==="Open"||group==="Import"){chooseFile(option==="DOCX"?".docx":option==="PDF"?".pdf":option==="TXT"?".txt":option==="HTML"?".html,.htm":option==="Markdown"?".md":".txt,.html,.htm,.json,.docx,.pdf,.md");return;}
      if(group==="Save"){if(option==="Save As")ask("Save As","Document name",v=>{changeTitle(v);try{localStorage.setItem(storageKey+":copies",JSON.stringify([{...data(),title:v},...readLocal(":copies")].slice(0,10)));setNotice("Local copy saved.");}catch{setNotice("Unable to save copy.");}},title);else void save();return;}
      if(group==="Export"){void download(option.toLowerCase() as "html"|"txt"|"pdf"|"docx");return;}
      if(group==="Print"){if(option==="Print Preview")setMode("Preview");else void printPaginated();return;}
      if(group==="Versions"){openFilePicker(option==="Recent"?"Recent versions":"Version history",readLocal(":history"),"Restore");return;}
      if(group==="Rename"){ask("Rename Document","Document name",changeTitle,title);return;}
      if(group==="Reuse"){if(option==="Copy Content")void share();else{try{localStorage.setItem(storageKey+":copies",JSON.stringify([data(),...readLocal(":copies")].slice(0,10)));setNotice("Copy saved locally.");}catch{setNotice("Unable to duplicate.");}}return;}
      if(group==="Archive"||group==="Delete"){if(window.confirm(`${group} this local document?`)){try{const key=storageKey+(group==="Archive"?":archive":":trash");localStorage.setItem(key,JSON.stringify([data(),...readLocal(group==="Archive"?":archive":":trash")].slice(0,10)));localStorage.removeItem(storageKey);editor!.commands.clearContent();changeTitle("Untitled document");setNotice(`${group==="Archive"?"Archived":"Moved to local trash"}.`);}catch{setNotice("Unable to move document.");}}return;}
    }
    if(tab==="Reports"){
      const design=ACADEMIC_DESIGNS[option];if(!design)return;
      const html=prepareAcademicDesign(legacyAcademicDesign(design));
      try{const doc=normalizeImportedHtml(editor!,html);const at=editor!.state.selection.to;if(!editor!.chain().focus().insertContentAt(at,doc.content||[]).run())throw new Error("Unable to insert document design.");setMode("Edit");setNotice(option+" design inserted.");}catch(e){setNotice(e instanceof Error?e.message:"Unable to insert document design.");}return;
    }
    if((tab==="Insert"&&group!=="Cross Reference")||(tab==="Style"&&["Signature Line","SmartArt","Quick Parts","Hyperlink","Bookmark"].includes(group))){
      if(group==="SmartArt"){setSmartArtOpen(true);return;}
      if(group==="Signature Line"){
        const type=SIGNATURE_TYPES[option];if(!type)return;const config=getSignaturePromptConfig(type);
        const ed=editor!,snapshot=ed.state.doc,at=ed.state.selection.to;
        const signatureHtml=(v:Record<string,string>)=>{
          const val=(key:string,fallback:string)=>escapeHtml(v[key]?.trim()||fallback),line="________________________",date="Date: __________________";
          let html="";const single=(label:string,name:string,meta="",dateText=date)=>`<p style="text-align:center;margin:24px 0 4px;">${line}</p><p style="text-align:center;margin:0"><strong>${label}</strong></p><p style="text-align:center;margin:0">${name}</p>${meta?`<p style="text-align:center;margin:0">${meta}</p>`:""}<p style="text-align:center;margin:0 0 12px">${dateText}</p>`;
          const approval=(items:string[][])=>`<table><tbody><tr>${items.map(([label,name])=>`<td><p style="text-align:center">${line}</p><p style="text-align:center"><strong>${label}</strong></p><p style="text-align:center">${name}</p><p style="text-align:center">${date}</p></td>`).join("")}</tr></tbody></table>`;
          if(type==="basicSignature")html=single(val("signatureLabel","Signature"),"Name");else if(type==="nameDateSignature")html=single("Signature",val("signerName","Name"),val("signerRole","Designation"));else if(type==="approvalSignature")html=approval([["Prepared By",val("preparedBy","Prepared by")],["Reviewed By",val("reviewedBy","Reviewed by")],["Approved By",val("approvedBy","Approved by")]]);else if(type==="facultyApprovalSignature")html=approval([["Faculty",val("facultyName","Faculty")],["Coordinator",val("coordinatorName","Coordinator")],["HOD / Approver",val("hodName","HOD")]]);else if(type==="digitalSignature")html=single("Digital Signature (not verified)",val("signerName","Name"),val("signerEmail","name@company.com"),"Date: "+escapeHtml(new Date().toLocaleDateString()));else html=single(val("initialsLabel","Initials"),"Initials");
          return html;
        };
        setStyleError("");setStyleForm({title:config.title,fields:config.fields.map(f=>({key:f.key,label:f.label})),values:Object.fromEntries(config.fields.map(f=>[f.key,f.defaultValue])),documentPreview:signatureHtml,applyLabel:"Insert",apply:v=>{if(!ed.state.doc.eq(snapshot))throw new Error("Document changed. Open Signature Line again.");const content=normalizeImportedHtml(ed,signatureHtml(v)).content||[];if(!ed.chain().focus().insertContentAt(at,[...content,{type:"paragraph"}]).run())throw new Error("Unable to insert signature.");setMode("Edit");}});return;
      }
      if(group==="Quick Parts"){
        const values:Record<string,string>={"Insert Current Date":"Date: "+new Date().toLocaleDateString(),"Insert Document Title":"Document Title: "+(title||"[Document Title]"),"Insert Institution Name":"Institution Name: "+(academicContext?.institutionName||"[Institution Name]"),"Insert Course Name":"Course Name: "+(academicContext?.courseTitle||"[Course Name]"),"Insert Course Code":"Course Code: "+(academicContext?.courseCode||"[Course Code]")};
        if(option==="Insert Note Block"||option==="Insert Instruction Block"){const note=option==="Insert Note Block";const color=note?"#0f766e":"#1d4ed8",bg=note?"#eefaf6":"#eff6ff";const html=`<div style="background:${bg};border-left:4px solid ${color};padding:12px 14px;border-radius:8px;margin:14px 0"><p style="color:${color};font-weight:700">${note?"Note":"Instruction"}</p><p style="color:#334155">${note?"Write your note here.":"Write the instruction here."}</p></div>`;chain().insertContent(normalizeImportedHtml(editor!,prepareAcademicDesign(html,false)).content||[]).run();}
        else if(values[option])chain().insertContent({type:"paragraph",content:[{type:"text",text:values[option],marks:[{type:"bold"}]}]}).run();setMode("Edit");return;
      }
      if(group==="Hyperlink"){
        const ed=editor!,snapshot=ed.state.doc,{from,to}=ed.state.selection;const selected=ed.state.doc.textBetween(from,to," ");
        structured("Insert Hyperlink",[{key:"display",label:"Text to display"},{key:"url",label:"URL / Address"}],{display:selected||"",url:String(ed.getAttributes("link").href||"")},v=>{if(!ed.state.doc.eq(snapshot))throw new Error("Document changed. Open Hyperlink again.");const raw=v.url.trim();if(!raw){if(ed.isActive("link")){ed.chain().focus().extendMarkRange("link").unsetLink().run();return;}throw new Error("Enter an address.");}const href=/^(https?:|mailto:|tel:|ftp:|#|\/)/i.test(raw)?raw:`https://${raw}`;const safe=/^#[a-zA-Z0-9_:.%-]+$/.test(href)||/^\/(?![\/\\])[^\s]*$/.test(href)||/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(href)||/^tel:[+0-9().-]+$/i.test(href)||(()=>{try{const u=new URL(href);return ["http:","https:","ftp:"].includes(u.protocol)&&!!u.hostname&&!/\s/.test(href);}catch{return false;}})();if(!safe||/^(?:javascript|data|vbscript):/i.test(raw))throw new Error("Enter a valid website, email, phone number or internal link.");const display=v.display.trim()||selected||href;if(href.startsWith("#")){const target=href.slice(1);let exists=false;ed.state.doc.descendants(n=>{if(n.attrs.nlxpAnchor===target||n.attrs.refId===target)exists=true;});if(!exists)throw new Error("Bookmark or internal reference not found. Use Bookmark or Cross Reference first.");if(!ed.chain().focus().insertContentAt({from,to},{type:"text",text:display,marks:[{type:"nlxpSourceLink",attrs:{target,kind:"cross"}}]}).run())throw new Error("Unable to insert internal link.");}else if(from!==to&&display===selected){if(!ed.chain().focus().setTextSelection({from,to}).setLink({href,target:"_blank",rel:"noopener noreferrer"}).run())throw new Error("Unable to insert hyperlink.");}else if(!ed.chain().focus().insertContentAt({from,to},{type:"text",text:display,marks:[{type:"link",attrs:{href,target:"_blank",rel:"noopener noreferrer"}}]}).run())throw new Error("Unable to insert hyperlink.");});return;
      }
      if(group==="Bookmark"){
        const ed=editor!,snapshot=ed.state.doc;const bookmarks:{pos:number;name:string;id:string}[]=[];snapshot.descendants((n,pos)=>{if(n.attrs.nlxpBookmark&&n.attrs.nlxpAnchor)bookmarks.push({pos,name:n.attrs.nlxpBookmark,id:n.attrs.nlxpAnchor});});
        if(option==="Add"){const $from=ed.state.selection.$from;let depth=$from.depth;while(depth>0&&!(["paragraph","heading"].includes($from.node(depth).type.name)))depth--;if(!depth){setNotice("Place the cursor inside a paragraph or heading.");return;}const pos=$from.before(depth);structured("Add Bookmark",[{key:"name",label:"Bookmark name"}],{name:String($from.node(depth).attrs.nlxpBookmark||ed.state.doc.textBetween(ed.state.selection.from,ed.state.selection.to," ").trim()||"Bookmark "+(bookmarks.length+1))},v=>{const name=v.name.trim();if(!name||name.length>100)throw new Error("Enter a bookmark name (1–100 characters).");if(bookmarks.some(b=>b.name.toLowerCase()===name.toLowerCase()&&b.pos!==pos))throw new Error("Bookmark name already exists.");if(!ed.state.doc.eq(snapshot))throw new Error("Document changed. Open Bookmark again.");const n=ed.state.doc.nodeAt(pos)!;ed.view.dispatch(ed.state.tr.setNodeMarkup(pos,undefined,{...n.attrs,nlxpBookmark:name,nlxpAnchor:n.attrs.nlxpAnchor||"nlxp-bookmark-"+crypto.randomUUID()}));setNotice("Bookmark added.");});return;}
        chooseEntry(option==="Delete"?"Delete Bookmark":"Go to Bookmark",bookmarks.map(b=>b.name),i=>{if(!ed.state.doc.eq(snapshot))throw new Error("Document changed. Open Bookmark again.");const b=bookmarks[i],n=ed.state.doc.nodeAt(b.pos);if(!n)return;if(option==="Delete"){ed.view.dispatch(ed.state.tr.setNodeMarkup(b.pos,undefined,{...n.attrs,nlxpBookmark:null}));setNotice("Bookmark removed. Existing reference anchors retained.");}else {setMode("Edit");requestAnimationFrame(()=>{if(!ed.isDestroyed)ed.chain().focus().setTextSelection(b.pos+1).scrollIntoView().run();});}});return;
      }
      if(group==="Images"&&["Wrap Text Left","Wrap Text Right","Rotate Left 90°","Rotate Right 90°","Rotate 180°"].includes(option)){
        if(!editor!.isActive("image")){setNotice("Select an image in Edit mode first.");return;}
        if(option.startsWith("Wrap")){chain().updateAttributes("image",{nlxpAlign:option.endsWith("Left")?"float-right":"float-left"}).run();return;}
        void rotateSelectedImage(option==="Rotate Left 90°"?-90:option==="Rotate Right 90°"?90:180);return;
      }
      if(group==="Basics"){if(option==="Text")chain().setParagraph().run();if(option==="Heading")chain().setHeading({level:2}).run();if(option==="Quote")chain().toggleBlockquote().run();if(option==="Divider")chain().setHorizontalRule().run();if(["Learning Objectives","Introduction","Prerequisites","Study Time","Lesson Summary","Definition","Key Takeaways"].includes(option))ask(option,"Enter content",v=>insertBlock(option,v));return;}
      
      if(group==="Table"){
        if(option==="Insert Table"||option==="Table"){ask("Insert Table","Rows, columns (e.g. 3, 4)",v=>{const [rows,cols]=v.split(/[,x ]+/).map(Number);if(!Number.isInteger(rows)||!Number.isInteger(cols)||rows<1||rows>100||cols<1||cols>30){setNotice("Enter valid rows (1–100) and columns (1–30).");return;}chain().insertTable({rows,cols,withHeaderRow:true}).run();},"3, 3");return;}
        if(option==="Paste Spreadsheet Data"){ask(option,"Paste tab-separated spreadsheet cells",v=>insertGrid(v.trim().split(/\r?\n/).map(r=>r.split("\t"))));return;}
        if(option==="Import CSV Table"){chooseFile(".csv","csv");return;}
        if(!editor!.isActive("table")){setNotice("Place the cursor in a table first.");return;}
        if(option==="Update Table"){ask(option,"Cell alignment: left, center, right or justify",v=>{if(["left","center","right","justify"].includes(v))chain().setTextAlign(v).run();else setNotice("Invalid alignment.");},"left");return;}
        if(option==="Column Width"){ask(option,"Column width in pixels (40–1200)",v=>{const width=Number(v);if(!Number.isInteger(width)||width<40||width>1200){setNotice("Enter 40–1200 pixels.");return;}chain().setCellAttribute("colwidth",[width]).run();},"120");return;}
        const cmd=chain(); const result=option==="Merge Cells"?cmd.mergeCells().run():option==="Split Cell"?cmd.splitCell().run():option==="Add Row Above"?cmd.addRowBefore().run():option==="Add Row Below"?cmd.addRowAfter().run():option==="Delete Row"?cmd.deleteRow().run():option==="Add Column Left"?cmd.addColumnBefore().run():option==="Add Column Right"?cmd.addColumnAfter().run():option==="Delete Column"?cmd.deleteColumn().run():option==="Header Row"?cmd.toggleHeaderRow().run():option==="Header Column"?cmd.toggleHeaderColumn().run():option==="Delete Table"?cmd.deleteTable().run():false;
        if(!result)setNotice("This operation is unavailable for the selected cells. Select adjacent cells to merge.");return;
      }
      if(option==="Edit Interactive"){openActivityEditor(["Accordion","Tabs","Flip Cards"]);return;}
      if(option==="Edit Quiz"){openActivityEditor(["Multiple Choice","True/False","Matching"]);return;}
      if(option==="Edit Chart / Infographic"){openActivityEditor(["Chart","Infographic"]);return;}
      if(option==="Edit Practice"){openActivityEditor(["Exercise","Reflection","Discussion","Task"]);return;}
      if(option==="Edit Task"){openActivityEditor(["Assignment","Submission","Task"]);return;}
      if(group==="Interactive"||group==="Quiz"||group==="Practice"||(group==="Data"&&["Chart","Infographic"].includes(option))){createActivity(option);return;}
      if(group==="Scenarios"){if(option==="Edit Scenario")openActivityEditor(["Case Study","Decision","Branching"]);else createActivity(option);return;}
      if(group==="Tasks"&&["Assignment","Submission"].includes(option)){createActivity(option);return;}
      if(group==="Media"){
        if(option==="Audio"||option==="Video"||option==="Embed"){
          ask("Insert "+option,"URL",v=>{const src=mediaUrl(v);if(!src){setNotice("Enter a valid HTTP(S) media URL.");return;}if(option==="Audio"&&mediaEmbed(src)){setNotice("Choose Video for YouTube or Vimeo. Audio requires a direct audio file URL.");return;}const ok=chain().insertContent({type:"nlxpMedia",attrs:{src,kind:option==="Audio"?"audio":"video",label:option==="Embed"?"Video":option,mediaId:crypto.randomUUID(),align:"left",width:70}}).run();if(ok){setMode(current=>current==="Preview"?"Edit":current);}else setNotice("Unable to insert media at this selection.");},"","url");return;
        }
        const ed=editor!;const pos=ed.state.selection.from;const node=ed.state.doc.nodeAt(pos);if(node?.type.name!=="nlxpMedia"){setNotice("Select the media frame in Edit mode first.");return;}
        const update=(attrs:Record<string,unknown>)=>{const current=ed.state.doc.nodeAt(pos);if(current?.type.name!=="nlxpMedia"||current.attrs.mediaId!==node.attrs.mediaId){setNotice("Media selection changed. Select the frame again.");return;}ed.view.dispatch(ed.state.tr.setNodeMarkup(pos,undefined,{...current.attrs,...attrs}));};
        if(option.startsWith("Align "))update({align:option.slice(6).toLowerCase()});
        else if(option==="Resize Frame")ask("Resize media frame","Width as percentage (20–100)",v=>{const n=Number(v);if(!Number.isFinite(n)||n<20||n>100){setNotice("Enter a width between 20 and 100.");return;}update({width:n});},String(node.attrs.width||70));
        else if(option==="Edit Media Link")ask("Edit media link","URL",v=>{const src=mediaUrl(v);if(!src||(node.attrs.kind==="audio"&&mediaEmbed(src))){setNotice("Invalid media URL.");return;}update({src,mediaId:crypto.randomUUID()});},String(node.attrs.src),"url");
        return;
      }
      if(group==="Documents"||(group==="Links"&&option==="File Link")){insertResource(option);return;}
      
      if(group==="Images"&&["Align Left","Align Center","Align Right","Crop"].includes(option)){if(!editor!.isActive("image")){setNotice("Select an image in Edit mode first.");return;}if(option==="Crop"){const pos=editor!.state.selection.from;setCrop({src:String(editor!.getAttributes("image").src||""),pos});}else chain().updateAttributes("image",{nlxpAlign:option.split(" ")[1].toLowerCase()}).run();return;}
      if(group==="Images"&&["Alternative Text","Replace","Resize"].includes(option)){if(!editor!.isActive("image")){setNotice("Select an image first.");return;}if(option==="Alternative Text")ask(option,"Describe the image",v=>chain().updateAttributes("image",{alt:v}).run(),String(editor!.getAttributes("image").alt||""));else if(option==="Replace")ask("Replace image","URL",v=>{if(validHttp(v))chain().updateAttributes("image",{src:v}).run();else setNotice("Invalid URL.");},"","url");else ask(option,"Width in pixels (40–1600)",v=>{const n=Number(v);if(Number.isInteger(n)&&n>=40&&n<=1600)chain().updateAttributes("image",{width:n,height:null}).run();else setNotice("Invalid width.");},"400");return;}
      if(group==="Images"&&option==="Upload"){imageInput.current?.click();return;}
      if(group==="Images"&&option==="Gallery"){openDialog("image");return;}
      if(group==="Links"&&option==="Web Link"){openDialog("link");return;}
      if(group==="Links"&&option==="Email"){ask("Email link","Email address",v=>{if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))chain().insertContent({type:"text",text:v,marks:[{type:"link",attrs:{href:"mailto:"+v}}]}).run();else setNotice("Enter a valid email address.");},"","email");return;}
      if(group==="Code"){if(option==="Inline Code"&&!editor!.state.selection.empty){chain().toggleCode().run();return;}const edit=option==="Edit Code";if(edit&&!editor!.isActive("codeBlock")){setNotice("Place the cursor inside a code block first.");return;}setCodeBuilder({language:String(editor!.getAttributes("codeBlock").language||"plaintext"),text:edit?editor!.state.selection.$from.parent.textContent:editor!.state.doc.textBetween(editor!.state.selection.from,editor!.state.selection.to,"\n"),inline:option==="Inline Code",edit});return;}
      if(group==="Math"){if(option==="Edit Equation")openActivityEditor(["Equation"]);else if(option==="Symbols")setSymbolsOpen(true);else createActivity("Equation");return;}
      if(group==="Callouts"){ask(option,"Callout text",v=>{chain().insertContent({type:"blockquote",content:[{type:"paragraph",content:[{type:"text",text:option+": "+v}]}]}).run();});return;}
      if(["Blocks","Practice","Scenarios","Quiz","Tasks"].includes(group)&&!["Columns","Branching","Submission"].includes(option)){ask(option,group==="Quiz"?"Question and answer options (authoring text)":"Content text",v=>insertBlock(option,v));return;}
      
      pending(group,option);return;
    }
    if(tab==="Style"&&group!=="Cross Reference"){
      const color=(v:unknown,fallback:string)=>typeof v==="string"&&/^#[0-9a-f]{6}$/i.test(v)?v:fallback;
      const field=(key:string,label:string,type:StyleField["type"]="text",options?:string[]):StyleField=>({key,label,type,options});
      const open=(title:string,fields:StyleField[],values:Record<string,string>,apply:StyleForm["apply"],preview?:StyleForm["preview"])=>{setStyleError("");setStyleForm({title,fields,values,apply,preview});};
      const update=(p:CSSProperties)=>setPageStyle(old=>({...old,...p}));
      const accent=()=>color(pageSettings.styleAccent,"#2d4cc8");
      const pageOnly=()=>Object.fromEntries((["backgroundColor","color"] as const).filter(k=>pageStyle[k]!==undefined).map(k=>[k,pageStyle[k]])) as CSSProperties;
      const replaceAppearance=(p:CSSProperties)=>setPageStyle(old=>({...Object.fromEntries(Object.entries(old).filter(([k])=>!STYLE_KEYS.includes(k as keyof CSSProperties))),...p}));
      const setAppearanceMeta=(a:string,h:string)=>setPageSettings(old=>({...old,styleAccent:a,styleHover:h}));
      const getLocal=<T,>(key:string,fallback:T):T=>{try{return JSON.parse(localStorage.getItem(storageKey+key)||"null")??fallback;}catch{return fallback;}};
      const putLocal=(key:string,v:unknown)=>{localStorage.setItem(storageKey+key,JSON.stringify(v));};
      const readCustom=()=>getLocal<Record<string,ParagraphPreset>>(":custom-styles",{});
      const mappingStyles=():Record<string,ParagraphPreset>=>({...{"Academic body":{...DEFAULT_PARAGRAPH},"Academic title":{...DEFAULT_PARAGRAPH,size:"32",bold:"Yes",alignment:"center"},"Academic heading":{...DEFAULT_PARAGRAPH,size:"24",bold:"Yes"},"Academic subheading":{...DEFAULT_PARAGRAPH,size:"20",bold:"Yes"},"Research body":{...DEFAULT_PARAGRAPH,font:"Times New Roman",alignment:"justify"}},...readCustom()});
      const readPresets=()=>getLocal<PagePreset[]>(":style-presets",[]);
      const readMapping=()=>{try{return JSON.parse(pageSettings.styleMapping||"{}");}catch{return {};}};
      const paraFields:StyleField[]=[field("font","Font family","select",["Georgia","Segoe UI","Arial","Times New Roman","Verdana","Courier New"]),{key:"size",label:"Font size (px)",type:"number",min:8,max:96},field("color","Text colour","color"),field("alignment","Alignment","select",["left","center","right","justify"]),{key:"spacing",label:"Paragraph spacing (px)",type:"number",min:0,max:100},{key:"lineHeight",label:"Line height",type:"number",min:1,max:3},field("bold","Bold","select",["No","Yes"]),field("italic","Italic","select",["No","Yes"])];
      const ed=editor!;
      const capturedSelection=ed.state.selection;
      const capturedDoc=ed.state.doc;
      const ensureSelection=()=>{if(mode==="Preview")throw Error("Switch to Edit or Split to format text.");if(!ed.state.doc.eq(capturedDoc))throw Error("Document changed. Select your text again.");};
      const applyParagraph=(p:ParagraphPreset)=>{
        ensureSelection();
        const {state,view}=ed;const tr=state.tr;const {from,to,$from}=capturedSelection;
        const patch=(node:typeof state.doc,pos:number)=>{if(!["paragraph","heading"].includes(node.type.name))return;tr.setNodeMarkup(pos,undefined,{...node.attrs,textAlign:p.alignment,nlxpSpacing:p.spacing+"px",nlxpCustomLineHeight:p.lineHeight});};
        if(from===to){for(let d=$from.depth;d>0;d--){if($from.node(d).isTextblock){patch($from.node(d),$from.before(d));break;}}}else state.doc.nodesBetween(from,to,(node,pos)=>patch(node,pos));
        const style=state.schema.marks.textStyle;
        if(from!==to){state.doc.nodesBetween(from,to,(node,pos)=>{if(!node.isText)return;const start=Math.max(from,pos),end=Math.min(to,pos+node.nodeSize);if(start>=end)return;if(style){const old=node.marks.find(m=>m.type===style);tr.removeMark(start,end,style);tr.addMark(start,end,style.create({...old?.attrs,fontFamily:p.font,fontSize:p.size+"px",color:p.color}));}for(const [name,on] of [["bold",p.bold],["italic",p.italic]]){const m=state.schema.marks[name];if(m){if(on==="Yes")tr.addMark(start,end,m.create());else tr.removeMark(start,end,m);}}});}
        tr.setSelection(TextSelection.create(tr.doc,from,to));
        if(from===to){if(style)tr.addStoredMark(style.create({fontFamily:p.font,fontSize:p.size+"px",color:p.color}));for(const [name,on] of [["bold",p.bold],["italic",p.italic]]){const m=state.schema.marks[name];if(m){if(on==="Yes")tr.addStoredMark(m.create());else tr.removeStoredMark(m);}}}
        view.dispatch(tr);ed.commands.focus();setNotice("Custom style applied.");
      };
      const reset=(all:boolean)=>{
        if(!all){ensureSelection();if(capturedSelection.empty){setNotice("Select text to reset its formatting.");return;}}
        if(all&&!window.confirm("Reset document formatting and appearance? Content and page layout will be kept."))return;
        const {state,view}=ed;const tr=state.tr;const from=all?0:capturedSelection.from,to=all?state.doc.content.size:capturedSelection.to;
        const formatting=["bold","italic","strike","underline","textStyle","highlight","subscript","superscript","nlxpTextEffects"];
        for(const name of formatting){const mark=state.schema.marks[name];if(mark)tr.removeMark(from,to,mark);}
        state.doc.nodesBetween(from,to,(node,pos)=>{if(["paragraph","heading"].includes(node.type.name))tr.setNodeMarkup(pos,undefined,{...node.attrs,textAlign:null,nlxpStyle:null,nlxpShade:null,nlxpSpacing:null,nlxpIndent:0,importedMarginLeft:null,importedMarginRight:null,importedMarginTop:null,importedTextIndent:null,nlxpCustomLineHeight:null});});
        if(tr.docChanged)view.dispatch(tr);if(all){replaceAppearance({});setWatermark("");setPageSettings(old=>({...old,styleAccent:"#2d4cc8",styleHover:"No",styleMapping:"{}"}));}ed.commands.focus();setNotice(all?"Document formatting and appearance reset.":"Selected formatting reset.");
      };
      if(group==="Themes"){
        if(option==="Custom"){open("Custom theme",[field("background","Page background","color"),field("text","Default text colour","color"),field("accent","Accent colour","color")],{background:color(pageStyle.backgroundColor,"#ffffff"),text:color(pageStyle.color,"#374151"),accent:accent()},v=>{update({backgroundColor:v.background,color:v.text});setAppearanceMeta(v.accent,pageSettings.styleHover||"No");});}
        else{update(option==="Dark"?{backgroundColor:"#253040",color:"#ffffff"}:{backgroundColor:"#ffffff",color:"#374151"});setNotice(option+" theme applied.");}return;
      }
      if(group==="Effects"){
        const ed=editor!;const selection=ed.state.selection;
        if(mode==="Preview"||!(selection instanceof TextSelection)||selection.empty||!ed.state.doc.textBetween(selection.from,selection.to).trim()){setNotice("Select the text you want to format in Edit or Split mode first.");return;}
        const {from,to}=selection;const originalDoc=ed.state.doc;
        const applyEffect=(key:string,value:string|null)=>{
          if(!ed.state.doc.eq(originalDoc))throw Error("The document changed. Select the text again.");
          const state=ed.state;const mark=state.schema.marks.nlxpTextEffects;const tr=state.tr;
          if(key==="clear")tr.removeMark(from,to,mark);
          else {
            if(value===null||!TEXT_EFFECT_VALUES[key]?.includes(value))throw Error("Choose a valid effect.");
            state.doc.nodesBetween(from,to,(node,pos)=>{if(!node.isText)return;const start=Math.max(from,pos),end=Math.min(to,pos+node.nodeSize);if(start>=end)return;
              const previous=node.marks.find(m=>m.type===mark);const attrs={...previous?.attrs,[key]:value};tr.removeMark(start,end,mark);tr.addMark(start,end,mark.create(attrs));
            });
          }
          if(tr.docChanged)ed.view.dispatch(tr);ed.commands.focus();setNotice(key==="clear"?"Text effects cleared.":"Effect applied to selected text.");
        };
        if(option==="Clear Effects"){applyEffect("clear",null);return;}
        const config:Record<string,{key:string;labels:string[];values:string[]}>={
          Shadow:{key:"shadow",labels:["None","Soft","Medium","Strong"],values:["none","soft","medium","strong"]},
          Opacity:{key:"opacity",labels:["100%","90%","75%","50%","25%"],values:["1","0.9","0.75","0.5","0.25"]},
          Hover:{key:"hover",labels:["Off","Highlight on hover"],values:["off","on"]},
          Glow:{key:"glow",labels:["None","Blue","Gold","Purple"],values:["none","blue","gold","purple"]},
          Outline:{key:"outline",labels:["None","Thin","Medium"],values:["none","thin","medium"]},
          "Letter Spacing":{key:"spacing",labels:["Normal","0.5 px","1 px","2 px","3 px"],values:["normal","0.5px","1px","2px","3px"]},
          "Underline Style":{key:"underline",labels:["None","Single","Double","Dotted","Dashed","Wavy"],values:["none","solid","double","dotted","dashed","wavy"]},
          "Small Caps":{key:"caps",labels:["Off","On"],values:["normal","small-caps"]}
        };
        const c=config[option];if(!c)return;const current=ed.getAttributes("nlxpTextEffects")[c.key];const index=c.values.indexOf(current);
        open("Text "+option.toLowerCase(),[field("effect",option,"select",c.labels)],{effect:c.labels[Math.max(0,index)]},v=>applyEffect(c.key,c.values[c.labels.indexOf(v.effect)]));return;
      }
      if(group==="Watermark"){if(option==="Remove"){setWatermark("");return;}open(option+" watermark",[field("text","Watermark text")],{text:watermark},v=>setWatermark(v.text.trim()));return;}
      if(group==="Custom Style"){
        const saved=readCustom();const names=Object.keys(saved);
        if(option==="Apply"||option==="Edit"){
          const library=option==="Apply"?mappingStyles():saved;const choices=Object.keys(library);
          if(!choices.length){setNotice("Create a custom style first.");return;}
          open("Choose custom style",[field("name","Saved style","select",choices)],{name:choices[0]},v=>{const name=v.name;if(!library[name])throw Error("Choose a style.");if(option==="Apply"){applyParagraph(library[name]);return;}open("Edit custom style",paraFields,{...library[name]},p=>{const next=p as ParagraphPreset;putLocal(":custom-styles",{...saved,[name]:next});setNotice("Custom style updated. Use Apply to format content.");});});return;
        }
        const attrs=ed.getAttributes("textStyle");const block=ed.getAttributes(ed.isActive("heading")?"heading":"paragraph");const initial={...DEFAULT_PARAGRAPH,font:String(attrs.fontFamily||"Georgia").replace(/["']/g,"").split(",")[0],size:String(parseFloat(String(attrs.fontSize||16))||16),color:color(attrs.color,"#374151"),alignment:block.textAlign||"left",spacing:String(parseFloat(block.nlxpSpacing)||0),lineHeight:String(parseFloat(block.nlxpCustomLineHeight)||1.6),bold:ed.isActive("bold")?"Yes":"No",italic:ed.isActive("italic")?"Yes":"No"};if(!paraFields[0].options!.includes(initial.font))initial.font="Georgia";
        open(option==="Save"?"Save custom style":"Create custom style",[field("name","Style name"),...paraFields],{name:"",...initial},v=>{const name=v.name.trim();if(!name)throw Error("Enter a style name.");if(Object.prototype.hasOwnProperty.call(saved,name)&&!window.confirm("Replace existing style?"))return;const {name:_,...rest}=v;putLocal(":custom-styles",{...saved,[name]:rest as ParagraphPreset});setNotice("Custom style saved. Choose Apply to use it.");});return;
      }
      if(group==="Presets"){
        const presets=readPresets();
        if(option==="Save"){open("Save appearance preset",[field("name","Preset name")],{name:""},v=>{const name=v.name.trim();if(!name)throw Error("Enter a preset name.");if(presets.some(p=>p.name===name)&&!window.confirm("Replace existing preset?"))return;putLocal(":style-presets",[...presets.filter(p=>p.name!==name),{name,style:{backgroundColor:"#ffffff",color:"#374151",...pageOnly()},watermark,accent:accent(),hover:"No"}]);setNotice("Appearance preset saved.");});return;}
        const builtins:PagePreset[]=[{name:"Academic light",style:{backgroundColor:"#ffffff",color:"#374151"},watermark:"",accent:"#2d4cc8",hover:"No"},{name:"Dark reading",style:{backgroundColor:"#253040",color:"#ffffff"},watermark:"",accent:"#90b4ff",hover:"No"},{name:"Research paper",style:{backgroundColor:"#fffdf8",color:"#222222"},watermark:"",accent:"#355b48",hover:"No"},{name:"Lecture notes",style:{backgroundColor:"#f5f9ff",color:"#26364b"},watermark:"",accent:"#2d4cc8",hover:"No"},{name:"Project report",style:{backgroundColor:"#ffffff",color:"#303b36"},watermark:"",accent:"#276749",hover:"No"}];
        const items=option==="Manage"?presets:[...builtins,...presets];if(!items.length){setNotice("Save an appearance preset first, then use Manage.");return;}
        open(option==="Manage"?"Manage presets":"Apply appearance preset",[field("name","Preset","select",items.map((p,i)=>`${i+1}. ${p.name}`)),...(option==="Manage"?[field("action","Action","select",["Apply","Delete","Rename"]),field("newName","New name (rename only)")]:[])],{name:`1. ${items[0].name}`,action:"Apply",newName:""},v=>{const p=items[Number(v.name.split(".")[0])-1];if(!p)return;if(v.action==="Delete"){if(window.confirm("Delete this preset?")){putLocal(":style-presets",presets.filter(x=>x!==p));setNotice("Preset deleted.");}return;}if(v.action==="Rename"){const name=v.newName.trim();if(!name||presets.some(x=>x!==p&&x.name===name))throw Error("Enter a unique preset name.");putLocal(":style-presets",presets.map(x=>x===p?{...x,name}:x));setNotice("Preset renamed.");return;}replaceAppearance({backgroundColor:p.style.backgroundColor,color:p.style.color});setWatermark(p.watermark);setAppearanceMeta(p.accent,"No");setNotice("Appearance preset applied.");},v=>items[Number(v.name.split(".")[0])-1]);return;
      }
      if(group==="Style mapping"){
        if(option==="Reset"){setPageSettings(old=>({...old,styleMapping:"{}"}));setNotice("Mapping rules cleared; existing formatting retained.");return;}
        const saved=mappingStyles();const names=Object.keys(saved);const mapping=readMapping() as Record<string,string>;
        if(option==="Map"){
          const none="No mapping";
          open("Map document styles",STYLE_ROLES.map(role=>field(role,role,"select",[none,...names])),Object.fromEntries(STYLE_ROLES.map(role=>[role,names.includes(mapping[role])?mapping[role]:none])),v=>{const next=Object.fromEntries(STYLE_ROLES.filter(role=>names.includes(v[role])).map(role=>[role,v[role]]));setPageSettings(old=>({...old,styleMapping:JSON.stringify(next)}));setNotice(`${Object.keys(next).length} mapping rules saved. Choose Apply to format matching paragraphs.`);});return;
        }
        if(!Object.keys(mapping).length){setNotice("Create a mapping first.");return;}
        const {state,view}=editor!;const tr=state.tr;let count=0;state.doc.descendants((node,pos)=>{if(!["paragraph","heading"].includes(node.type.name))return;const role=node.attrs.nlxpStyle==="title"?"Title":node.attrs.nlxpStyle==="subtitle"?"Subtitle":node.type.name==="heading"?`Heading ${node.attrs.level}`:"Normal";const p=saved[mapping[role]];if(!p)return;tr.setNodeMarkup(pos,undefined,{...node.attrs,textAlign:p.alignment,nlxpSpacing:p.spacing+"px",nlxpCustomLineHeight:p.lineHeight});const from=pos+1,to=pos+node.nodeSize-1;if(to>from){const schema=state.schema;const textStyle=schema.marks.textStyle; if(textStyle){node.descendants((child,offset)=>{if(child.isText){const old=child.marks.find(m=>m.type===textStyle);tr.removeMark(from+offset,from+offset+child.nodeSize,textStyle);tr.addMark(from+offset,from+offset+child.nodeSize,textStyle.create({...(old?.attrs??{}),fontFamily:p.font,fontSize:p.size+"px",color:p.color}));}});}for(const [name,on] of [["bold",p.bold],["italic",p.italic]]){const mark=schema.marks[name];if(mark){if(on==="Yes")tr.addMark(from,to,mark.create());else tr.removeMark(from,to,mark);}}}count++;});if(tr.docChanged)view.dispatch(tr);setNotice(count?`${count} matching paragraphs formatted.`:"No matching paragraphs found. Check your heading types and mapping rules.");return;
      }
      if(group==="Reset Style"){if(option==="Reset Appearance"){setPageStyle(old=>Object.fromEntries(Object.entries(old).filter(([k])=>!STYLE_KEYS.includes(k as keyof CSSProperties))) as CSSProperties);setWatermark("");setAppearanceMeta("#2d4cc8","No");setNotice("Document appearance reset.");}else reset(option==="Reset All");return;}
      return;
    }
    if(tab==="Page"){
      if(group==="Header"||group==="Footer"){
        const current=group==="Header"?headerText:footerText;
        setHfGallery({kind:group,layout:pageSettings[group+" layout"]||"Centered",text:current});return;
      }
      if(group==="Page Number"){setPageNumber(option);return;}
      if(group==="Columns"){setPageStyle(old=>({...old,columnCount:option==="One"?1:option==="Two"?2:3}));return;}
      if(group==="Margins"){const apply=(values:number[])=>{if(values.some(v=>!Number.isFinite(v)||v<0)||values[1]+values[3]>=paperWidth-40||values[0]+values[2]>=paperHeight-40){setNotice("Margins must leave usable space on the page.");return;}setPageStyle(old=>({...old,padding:undefined,paddingTop:values[0],paddingRight:values[1],paddingBottom:values[2],paddingLeft:values[3]}));};if(option==="Custom")ask("Custom margins","Top, right, bottom, left in mm (four comma-separated numbers)",v=>{const parts=v.split(",").map(x=>x.trim());const mm=parts.map(Number);if(parts.length!==4||parts.some(x=>!x)||mm.some(n=>!Number.isFinite(n)||n<0||n>100)){setNotice("Enter four margins between 0 and 100 mm.");return;}apply(mm.map(n=>Math.round(n*96/25.4)));},["Top","Right","Bottom","Left"].map(x=>(marginPx(x as "Top"|"Right"|"Bottom"|"Left")*25.4/96).toFixed(1)).join(", "));else {const n=Math.round((option==="Narrow"?12.7:option==="Wide"?38.1:25.4)*96/25.4);apply([n,n,n,n]);}return;}
      if(group==="Orientation"){setting(group,option);return;}
      if(group==="Page Size"){if(option==="Custom")ask("Custom paper size","Width, height in mm (50–1200 each)",v=>{const p=v.split(",").map(x=>x.trim());const [w,h]=p.map(Number);if(p.length!==2||p.some(x=>!x)||![w,h].every(n=>Number.isFinite(n)&&n>=50&&n<=1200)){setNotice("Enter two dimensions between 50 and 1200 mm.");return;}setPageSettings(old=>({...old,"Page Size":"Custom",customWidthMm:String(w),customHeightMm:String(h)}));},baseMm.join(", "));else setting(group,option);return;}
      if(group==="Layout"){setting(group,option);if(option==="Single"||option==="Page")setMode("Preview");return;}
      if(group==="Structure"){
        const ed=editor!;
        const snapshot=ed.state.doc;
        const navigate=(pos:number,nodeSelection=false)=>{
          if(!ed.state.doc.eq(snapshot)){setNotice("Document changed. Open Structure again.");return;}
          setMode("Edit");
          requestAnimationFrame(()=>{if(ed.isDestroyed||!ed.state.doc.eq(snapshot))return;
            const c=ed.chain().focus();if(nodeSelection)c.setNodeSelection(pos);else c.setTextSelection(pos);c.scrollIntoView().run();
          });
        };
        if(option==="Breaks"){
          const breaks:number[]=[];snapshot.descendants((n,pos)=>{if(n.type.name==="nlxpPageBreak")breaks.push(pos);});
          if(!breaks.length){setNotice("No manual page breaks in this document.");return;}
          chooseEntry("Go to page break",breaks.map((_,i)=>`Page break ${i+1}`),i=>navigate(breaks[i],true));return;
        }
        const headingRows:{name:string;level:number;pos:number}[]=[];
        snapshot.descendants((n,pos)=>{if(n.type.name==="heading")headingRows.push({name:n.textContent||"Untitled heading",level:Number(n.attrs.level)||1,pos:pos+1});});
        if(option==="Outline"){
          chooseEntry("Document outline",headingRows.map(h=>`H${h.level} — ${h.name}`),i=>navigate(headingRows[i].pos));return;
        }
        const doc=ed.getJSON();const sections:{nodes:JSONContent[];name:string;pos:number}[]=[];const preamble:JSONContent[]=[];
        snapshot.forEach((node,offset,index)=>{const json=doc.content?.[index];if(!json)return;if(node.type.name==="heading")sections.push({nodes:[json],name:node.textContent||"Untitled section",pos:offset+1});else if(sections.length)sections[sections.length-1].nodes.push(json);else preamble.push(json);});
        if(!sections.length){setNotice("Add top-level headings to create sections.");return;}
        if(option==="Sections"){chooseEntry("Go to section",sections.map(s=>s.name),i=>navigate(sections[i].pos));return;}
        if(option==="Order"){
          if(sections.length<2){setNotice("Add at least two sections to reorder them.");return;}
          const choices=sections.map((s,i)=>`${i+1}. ${s.name}`);
          structured("Reorder sections",sections.map((_,i)=>({key:String(i),label:`Position ${i+1}`,type:"select",options:choices})),Object.fromEntries(choices.map((name,i)=>[String(i),name])),v=>{
            if(!ed.state.doc.eq(snapshot))throw new Error("Document changed. Open Structure again.");
            const order=choices.map((_,i)=>choices.indexOf(v[String(i)]));
            if(order.some(i=>i<0)||new Set(order).size!==sections.length)throw new Error("Choose each section exactly once.");
            if(!ed.commands.setContent({...doc,content:[...preamble,...order.flatMap(i=>sections[i].nodes)]}))throw new Error("Unable to reorder sections.");
            setNotice("Sections reordered.");
          });return;
        }
        return;
      }
      if(group==="Page Break"){if(option==="Insert")chain().insertContent({type:"nlxpPageBreak"}).run();else{const selection=editor!.state.selection;const positions:{from:number;to:number}[]=[];editor!.state.doc.descendants((n,pos)=>{if(n.type.name==="nlxpPageBreak")positions.push({from:pos,to:pos+n.nodeSize});});const selected=positions.find(x=>x.from>=selection.from&&x.to<=selection.to)||positions.filter(x=>x.to<=selection.from).at(-1);if(selected)chain().deleteRange(selected).run();else setNotice("Select a page break or place the cursor after it.");}return;}
      return;
    }
    if(tab==="Source"||((tab==="Insert"||tab==="Style")&&group==="Cross Reference")){
      const ed=editor!;
      const selection={from:ed.state.selection.from,to:ed.state.selection.to};
      const selected=ed.state.doc.textBetween(selection.from,selection.to," ").trim();
      const uid=()=>"nlxp-ref-"+(typeof crypto.randomUUID==="function"?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16)).join("-"));
      const txt=(text:string):JSONContent=>({type:"text",text});
      const para=(text:string):JSONContent=>({type:"paragraph",content:text?[txt(text)]:[]});
      const linked=(text:string,target:string,kind:string):JSONContent=>({type:"text",text,marks:[{type:"nlxpSourceLink",attrs:{target,kind}}]});
      const block=(kind:string,lines:JSONContent[],id=uid()):JSONContent=>({type:"nlxpReferenceBlock",attrs:{kind,refId:id},content:lines.length?lines:[para("")]});
      const findBlocks=(kinds:string[])=>{const out:{from:number;to:number;kind:string;id:string;label:string;body:string}[]=[];ed.state.doc.descendants((n,pos)=>{if(n.type.name==="nlxpReferenceBlock"){if(kinds.includes(n.attrs.kind))out.push({from:pos,to:pos+n.nodeSize,kind:n.attrs.kind,id:n.attrs.refId||"",label:n.textContent,body:n.content.content.map(c=>c.textContent).join("\n")});return false;}});return out;};
      const replace=(range:{from:number;to:number},content:JSONContent|JSONContent[])=>{if(!ed.chain().focus().insertContentAt(range,content).run())throw new Error("Unable to update the selected content.");};
      const insertAt=(pos:number,content:JSONContent|JSONContent[])=>{if(!ed.chain().focus().insertContentAt(pos,content).run())throw new Error("Unable to insert at this position.");};
      const chooseBlock=(title:string,kinds:string[],cb:(x:ReturnType<typeof findBlocks>[number])=>void)=>{const entries=findBlocks(kinds);if(!entries.length){setNotice("No matching reference exists. Add one first.");return;}chooseEntry(title,entries.map(x=>x.label.slice(0,140)||x.kind),i=>cb(entries[i]));};
      const generated=(kind:string,lines:JSONContent[],operation:string)=>{const old=findBlocks([kind]);if(operation==="Remove"){if(!old.length){setNotice("No "+kind+" found.");return;}const tr=ed.state.tr;old.slice().reverse().forEach(x=>tr.delete(x.from,x.to));ed.view.dispatch(tr);return;}if(!lines.length){setNotice("No content available for "+kind+".");return;}const content=block(kind,[{type:"heading",attrs:{level:3},content:[txt(kind)]},...lines],old[0]?.id||uid());if(old.length){replace(old[0],content);}else insertAt(operation==="Update"?ed.state.doc.content.size:selection.to,content);setNotice(kind+" updated.");};
      const targets=()=>{const out:{pos:number;label:string;id:string;isHeading:boolean}[]=[];ed.state.doc.descendants((n,pos)=>{if(n.type.name==="nlxpReferenceBlock"){if(["Caption","Captions","Figure","Table","Image"].includes(n.attrs.kind))out.push({pos,label:n.textContent,id:n.attrs.refId||"",isHeading:false});return false;}if(n.type.name==="heading"&&n.textContent.trim())out.push({pos,label:n.textContent,id:n.attrs.nlxpAnchor||"",isHeading:true});else if(group==="Cross Reference"&&n.attrs.nlxpBookmark&&n.attrs.nlxpAnchor)out.push({pos,label:"Bookmark: "+n.attrs.nlxpBookmark,id:n.attrs.nlxpAnchor,isHeading:false});});return out;};
      const anchor=(x:ReturnType<typeof targets>[number])=>{if(x.id)return x.id;const id=uid(),n=ed.state.doc.nodeAt(x.pos);if(!n)throw new Error("Reference target no longer exists.");ed.view.dispatch(ed.state.tr.setNodeMarkup(x.pos,undefined,{...n.attrs,[x.isHeading?"nlxpAnchor":"refId"]:id}));return id;};
      const citationRanges=()=>{const out:{from:number;to:number;number:number}[]=[];ed.state.doc.descendants((n,pos)=>{if(n.type.name==="nlxpReferenceBlock"&&["Bibliography","Footnote","Endnote"].includes(n.attrs.kind))return false;if(n.isText&&!n.marks.some(m=>m.type.name==="nlxpSourceLink"))for(const m of (n.text||"").matchAll(/\[(\d+)\]/g)){const from=pos+(m.index||0);out.push({from,to:from+m[0].length,number:Number(m[1])});}});return out;};
      const sourceOptions=()=>sources.map((v,i)=>`${i+1}. ${v.split(" — http")[0]}`);
      const refreshBibliography=(list:string[])=>{const existing=findBlocks(["Bibliography"]);if(existing.length){if(list.length)generated("Bibliography",list.map((v,i)=>para(`[${i+1}] ${v}`)),"Update");else generated("Bibliography",[],"Remove");}};
      const markRanges=(kind:string)=>{const out:{from:number;to:number;target:string;text:string}[]=[];ed.state.doc.descendants((n,pos)=>{if(!n.isText)return;const m=n.marks.find(m=>m.type.name==="nlxpSourceLink"&&m.attrs.kind===kind);if(m){const prev=out.at(-1);if(prev&&prev.to===pos&&prev.target===m.attrs.target){prev.to=pos+n.nodeSize;prev.text+=n.text||"";}else out.push({from:pos,to:pos+n.nodeSize,target:m.attrs.target,text:n.text||""});}});return out;};
      if(group==="Manage Source"){
        const edit=(i:number)=>{const old=i<0?[]:sources[i].split(" — ");const url=old.at(-1)&&validHttp(old.at(-1)!)?old.pop()!:"";const year=/^\d{4}$/.test(old.at(-1)||"")?old.pop()!:"";structured(i<0?"Add source":"Edit source",[{key:"details",label:"Author and title"},{key:"year",label:"Year (optional)"},{key:"url",label:"URL (optional)"},...(i<0?[{key:"action",label:"After saving",type:"select" as const,options:["Save source only","Save and insert citation"]}]:[])],{details:old.join(" — "),year,url,action:"Save source only"},v=>{if(!v.details.trim())throw new Error("Enter author and title.");if(v.year&&!/^\d{4}$/.test(v.year))throw new Error("Enter a four-digit year.");if(v.url&&!validHttp(v.url))throw new Error("Enter a valid HTTP(S) URL.");const value=[v.details.trim(),v.year.trim(),v.url.trim()].filter(Boolean).join(" — ");const list=i<0?[...sources,value]:sources.map((x,j)=>j===i?value:x);setSources(list);if(i<0&&v.action==="Save and insert citation"){ed.view.dispatch(ed.state.tr.insertText(`[${list.length}]`,selection.to,selection.to));ed.commands.focus();}refreshBibliography(list);setNotice("Source saved." );});};
        if(option==="Add")edit(-1);else chooseEntry(option+" source",sources,i=>{if(option==="Edit"){edit(i);return;}const refs=citationRanges();if(refs.some(x=>x.number===i+1)){setNotice("This source is cited. Remove or change its citations before deleting.");return;}if(!window.confirm("Delete this source?"))return;const tr=ed.state.tr;refs.filter(x=>x.number>i+1).reverse().forEach(x=>tr.insertText(`[${x.number-1}]`,x.from,x.to));if(tr.docChanged)ed.view.dispatch(tr);const list=sources.filter((_,j)=>j!==i);setSources(list);refreshBibliography(list);setNotice("Source deleted; remaining citations renumbered.");});return;
      }
      if(group==="Citation"){
        const refs=citationRanges();const hit=refs.find(x=>selection.from>=x.from&&selection.to<=x.to);
        const edit=(range?:{from:number;to:number;number:number})=>{const options=sourceOptions();if(!options.length){setNotice("Add a source first.");return;}structured(option+" citation",[{key:"source",label:"Source",type:"select",options}],{source:options[(range?.number||1)-1]||options[0]},v=>{const i=options.indexOf(v.source);if(i<0)throw new Error("Select a source.");const at=range||{from:selection.to,to:selection.to};ed.view.dispatch(ed.state.tr.insertText(`[${i+1}]`,at.from,at.to));ed.commands.focus();setNotice("Citation inserted or updated.");});};
        if(option==="Insert")edit();else{const apply=(r:typeof refs[number])=>{if(option==="Remove")ed.chain().focus().deleteRange(r).run();else edit(r);};if(hit)apply(hit);else chooseEntry(option+" citation",refs.map(r=>`[${r.number}] ${sources[r.number-1]||"Missing source"}`),i=>apply(refs[i]));}return;
      }
      if(group==="Bibliography"){generated("Bibliography",sources.map((v,i)=>para(`[${i+1}] ${v}`)),option);return;}
      if(group==="Table Content"){
        if(option==="Remove"){generated("Table of Contents",[],option);return;}
        const existing=findBlocks(["Table of Contents"])[0];let saved:TocConfig|undefined;
        try{const raw=existing&&ed.state.doc.nodeAt(existing.from)?.attrs.tocConfig;if(raw)saved=JSON.parse(raw);}catch{}
        const snapshot=ed.state.doc;
        const items=targets().filter(x=>x.isHeading);const rows=items.map(x=>({label:x.label,level:Number(ed.state.doc.nodeAt(x.pos)?.attrs.level||1),target:x.id||`pending:${x.pos}`}));
        const initial:TocConfig={layout:saved?.layout||"Classic",title:saved?.title||"Table of Contents",depth:saved?.depth||3,rows:option==="Edit"&&saved?saved.rows:option==="Update"&&saved?.layout==="Manual"?saved.rows:rows};
        setTocGallery({initial,apply:v=>{if(!ed.state.doc.eq(snapshot))throw new Error("Document changed. Reopen Table of Contents.");const resolved=v.rows.map(r=>{if(!r.target.startsWith("pending:"))return r;const x=items.find(x=>x.pos===Number(r.target.slice(8)));return {...r,target:x?anchor(x):""};});const config={...v,rows:resolved};const visible=resolved.filter(r=>r.level<=v.depth);const units=tocUnits(visible);const lines:JSONContent[]=visible.map((r,i)=>{const label=(v.layout==="Numbered"?`${i+1}. `:v.layout==="Unit and topics"||v.layout==="Unit, topic and number"?(r.level===1?"Unit "+units[i].unit+": ":v.layout==="Unit, topic and number"?units[i].number+" ":""):"")+r.label.trim();return {type:"paragraph",attrs:{nlxpIndent:v.layout==="Compact"?0:r.level-1},content:[r.target&&v.layout!=="Manual"?linked(label,r.target,"toc"):txt(label)]};});const cols=tocTableColumns(v.layout);if(cols.length){const cell=(c:string,header=false,link?:TocRow):JSONContent=>({type:header?"tableHeader":"tableCell",content:[{type:"paragraph",content:c?[link?.target?linked(c,link.target,"toc"):txt(c)]:[]}]});lines.splice(0,lines.length,{type:"table",content:[{type:"tableRow",content:cols.map(c=>cell(c,true))},...units.map(x=>({type:"tableRow",content:cols.map(c=>cell(c==="Unit"?x.unit:c==="No."?x.number:c==="Page"?x.page||"—":x.topic,false,c==="Topic"?x.row:undefined))}))]});}const content=block("Table of Contents",[para(v.title.trim()),...lines],existing?.id||uid());content.attrs={...content.attrs,tocConfig:JSON.stringify(config),tocLayout:v.layout};if(existing)replace(existing,content);else insertAt(selection.to,content);setNotice("Table of contents applied.");}});return;
      }
      if(group==="Reference Check"){const refs=citationRanges(),used=new Set(refs.map(x=>x.number));const missing=[...used].filter(n=>n<1||n>sources.length).map(n=>`Citation [${n}] has no source.`);const ids=new Set<string>();ed.state.doc.descendants(n=>{if(n.attrs.refId)ids.add(n.attrs.refId);if(n.attrs.nlxpAnchor)ids.add(n.attrs.nlxpAnchor);});if(option==="Missing"){for(const kind of ["cross","note","toc"])for(const r of markRanges(kind))if(!ids.has(r.target))missing.push(`Broken reference: ${r.text}`);info("Missing references",missing.length?[...new Set(missing)]:["No missing references found."]);}else{const unused=sources.map((v,i)=>({v,i})).filter(x=>!used.has(x.i+1)).map(x=>`[${x.i+1}] ${x.v}`);info("Unused sources",unused.length?unused:["All sources are cited."]);}return;}
      if(group==="Index"){if(option==="Remove"){generated("Index",[],option);return;}if(option==="Mark"){if(!selected){setNotice("Select the word or phrase to index first.");return;}structured("Mark index entry",[{key:"term",label:"Index term"}],{term:selected},v=>{if(!v.term.trim())throw new Error("Enter an index term.");const tr=ed.state.tr.addMark(selection.from,selection.to,ed.schema.marks.nlxpIndexTerm.create({term:v.term.trim()}));ed.view.dispatch(tr);setNotice("Index entry marked.");});return;}const counts=new Map<string,number>();ed.state.doc.descendants(n=>{if(n.type.name==="nlxpReferenceBlock")return false;if(n.isText)for(const m of n.marks)if(m.type.name==="nlxpIndexTerm"&&m.attrs.term){const k=String(m.attrs.term);counts.set(k,(counts.get(k)||0)+1);}});generated("Index",[...counts].sort(([a],[b])=>a.localeCompare(b)).map(([term])=>para(term)),option);return;}
      if(group==="Cross Reference"){const refs=markRanges("cross");if(option==="Update All"){const list=targets();const tr=ed.state.tr;let count=0;refs.slice().reverse().forEach(r=>{const x=list.find(t=>t.id===r.target);if(x){tr.replaceWith(r.from,r.to,ed.schema.text(x.label,[ed.schema.marks.nlxpSourceLink.create({target:r.target,kind:"cross"})]));count++;}});if(tr.docChanged)ed.view.dispatch(tr);setNotice(`${count} cross references updated to their target titles.`);return;}const configure=(range:{from:number;to:number;target?:string;text?:string})=>{const items=targets(),options=items.map((x,i)=>`${i+1}. ${x.label}`);if(!items.length){setNotice("Add a heading, bookmark or caption first.");return;}const old=items.findIndex(x=>x.id===range.target);structured(option+" cross reference",[{key:"target",label:"Reference target",type:"select",options},{key:"text",label:"Display text (optional)"}],{target:options[Math.max(0,old)],text:range.text||""},v=>{const x=items[options.indexOf(v.target)];if(!x)throw new Error("Select a target.");replace(range,linked(v.text.trim()||x.label,anchor(x),"cross"));});};if(option==="Insert")configure(selection);else{const apply=(r:typeof refs[number])=>{if(option==="Remove")ed.chain().focus().deleteRange(r).run();else configure(r);};const hit=refs.find(r=>selection.from>=r.from&&selection.to<=r.to);if(hit)apply(hit);else chooseEntry(option+" cross reference",refs.map(r=>r.text),i=>apply(refs[i]));}return;}
      if(group==="Note"){const kinds=["Footnote","Endnote"];if(option==="Remove"){chooseBlock("Remove note",kinds,x=>{const ranges=[{from:x.from,to:x.to},...markRanges("note").filter(r=>r.target===x.id)].sort((a,b)=>b.from-a.from);const tr=ed.state.tr;ranges.forEach(r=>tr.delete(r.from,r.to));ed.view.dispatch(tr);});return;}if(option==="Edit"){chooseBlock("Edit note",kinds,x=>structured("Edit "+x.kind,[{key:"text",label:"Note text"}],{text:x.body.replace(/^\[\d+\]\s*/,"")},v=>{if(!v.text.trim())throw new Error("Enter note text.");const prefix=/^\[\d+\]/.exec(x.body)?.[0]||"";replace(x,block(x.kind,[para(prefix+" "+v.text.trim())],x.id||uid()));}));return;}const kind=option==="Footnote"?"Footnote":"Endnote";structured("Insert "+kind.toLowerCase(),[{key:"text",label:"Note text"}],{text:""},v=>{if(!v.text.trim())throw new Error("Enter note text.");const number=Math.max(0,...findBlocks([kind]).map(x=>Number(/^\[(\d+)\]/.exec(x.body)?.[1]||0)))+1,id=uid();const marker=ed.schema.text(kind==="Footnote"?String(number):`[E${number}]`,[ed.schema.marks.nlxpSourceLink.create({target:id,kind:"note"}),...(ed.schema.marks.superscript?[ed.schema.marks.superscript.create()]:[])]);const note=ed.schema.nodeFromJSON(block(kind,[para(`[${number}] ${v.text.trim()}`)],id));const tr=ed.state.tr.insert(selection.to,marker);tr.insert(tr.doc.content.size,note);ed.view.dispatch(tr);ed.commands.focus();setNotice(kind+" inserted. Footnotes appear on their reference page in paginated preview; endnotes remain at the end.");});return;}
      if(group==="Caption"||group==="Glossary"||group==="Attribution"){
        const kinds=group==="Caption"?["Caption","Captions","Figure","Table","Image"]:[group];
        const configure=(existing?:ReturnType<typeof findBlocks>[number])=>{const label=group==="Caption"?"Caption text":group==="Glossary"?"Definition":"Credit / source";const fields:StyleField[]=group==="Caption"?[{key:"kind",label:"Caption type",type:"select",options:["Figure","Table","Image","Caption"]},{key:"text",label}]:group==="Glossary"?[{key:"term",label:"Term"},{key:"text",label}]:[{key:"creator",label:"Creator / organization"},{key:"text",label},{key:"url",label:"URL (optional)"}];const old=existing?.body.split("\n")||[];const values:Record<string,string>=group==="Caption"?{kind:existing?(existing.kind==="Captions"?"Caption":existing.kind):["Figure","Table","Image"].includes(option)?option:"Figure",text:existing?old.join(" ").replace(/^(?:Figure|Table|Image|Caption)(?:\s+\d+)?[:. —-]*\s*/,""):""}:group==="Glossary"?{term:existing?old[0]:selected,text:existing?old.slice(1).join(" "):""}:{creator:existing?old[0]:"",text:existing?old[1]||"":"",url:existing?old[2]||"":""};
          let pos=selection.to;if(group==="Caption"&&!existing&&["Table","Image","Figure"].includes(option)){const sel=ed.state.selection;const node=sel instanceof NodeSelection?sel.node:null;if(node&&["image","nlxpMedia","nlxpActivity"].includes(node.type.name))pos=sel.to;else if(option==="Table"){let found=false;for(let d=sel.$from.depth;d>0;d--)if(sel.$from.node(d).type.name==="table"){pos=sel.$from.after(d);found=true;break;}if(!found){setNotice("Place the cursor in the table first.");return;}}else if(option==="Image"){setNotice("Select an image first.");return;}}
          structured((existing?"Edit ":"Add ")+group.toLowerCase(),fields,values,v=>{if(!v.text.trim())throw new Error("Enter "+label.toLowerCase()+".");let kind=group,lines:JSONContent[]=[];if(group==="Caption"){kind=v.kind;const number=existing?(/^(?:Figure|Table|Image|Caption)\s+(\d+)/.exec(existing.body)?.[1]||String(findBlocks([kind]).length+1)):String(Math.max(0,...findBlocks([kind]).map(x=>Number(/^(?:Figure|Table|Image|Caption)\s+(\d+)/.exec(x.body)?.[1]||0)))+1);lines=[para(`${kind} ${number}: ${v.text.trim()}`)];}else if(group==="Glossary"){if(!v.term.trim())throw new Error("Enter a term.");lines=[para(v.term.trim()),para(v.text.trim())];}else{if(!v.creator.trim())throw new Error("Enter a creator or organization.");if(v.url&&!validHttp(v.url))throw new Error("Enter a valid HTTP(S) URL.");lines=[para(v.creator.trim()),para(v.text.trim()),...(v.url?[{type:"paragraph",content:[{type:"text",text:v.url,marks:[{type:"link",attrs:{href:v.url}}]}]} as JSONContent]:[])];}const b=block(kind,lines,existing?.id||uid());if(existing)replace(existing,b);else insertAt(pos,b);});};
        if(option==="Edit"||option==="Remove")chooseBlock(option+" "+group.toLowerCase(),kinds,x=>{if(option==="Remove"){ed.chain().focus().deleteRange(x).run();}else configure(x);});else configure();return;
      }
      return;
    }
    if(tab==="Test"){
      const ed=editor!;
      const choose=(heading:string,items:string[],cb:(i:number)=>void)=>chooseEntry(heading,items,cb);
      const report=(heading:string,items:string[])=>info(heading,items.length?items:["No issues found by this local check."]);
      const reviewDoc=ed.state.doc;
      const guard=()=>{if(ed.state.doc!==reviewDoc)throw new Error("Document changed. Reopen this action.");};
      const quizzes=()=>activities().filter(x=>["Multiple Choice","True/False","Matching"].includes(x.data.kind));
      const issues=()=>[...checkDocument(),...quizzes().flatMap(x=>x.data.kind==="Matching"?(x.data.entries.length<2||x.data.entries.some(e=>!e.label.trim()||!e.value.trim())||new Set(x.data.entries.map(e=>e.value)).size!==x.data.entries.length?["Invalid matching pairs: "+x.data.title]:[]):(!Number.isInteger(x.data.answer)||x.data.answer!<0||x.data.answer!>=x.data.entries.length?["Missing correct answer: "+x.data.title]:[]))];
      const repeated:{from:number;to:number;word:string}[]=[];
      ed.state.doc.descendants((n,pos)=>{if(n.isText&&n.text){for(const m of n.text.matchAll(/\b(\w+)\s+\1\b/gi)){const from=pos+(m.index??0);repeated.push({from,to:from+m[0].length,word:m[1]});}}});
      const fixRepeated=()=>{guard();const tr=ed.state.tr;for(const r of [...repeated].reverse())tr.insertText(r.word,r.from,r.to);if(tr.docChanged)ed.view.dispatch(tr);setNotice(`${repeated.length} repeated word occurrence(s) corrected.`);};
      if(group==="Spell"){
        setMode("Edit");
        const list=proofIssues(ed.state.doc).filter(x=>option==="Suggestions"||x.kind===(option==="Spelling"?"spelling":"grammar"));
        if(!list.length){setNotice(option==="Spelling"?"No common spelling errors found. Browser dictionary checking is also active.":"No issues found by local proofreading rules.");return;}
        choose(option+" — select correction",list.map(x=>`${x.text} → ${x.replacement}`),i=>{const x=list[i];structured("Review correction",[{key:"word",label:"Correction"},{key:"action",label:"Action",type:"select",options:["Change","Change All","Ignore"]}],{word:x.replacement,action:"Change"},v=>{guard();if(v.action==="Ignore")return;if(!v.word.trim())throw new Error("Enter a correction.");const matches=v.action==="Change All"?list.filter(y=>y.text===x.text&&y.kind===x.kind):[x];const tr=ed.state.tr;matches.slice().reverse().forEach(y=>tr.insertText(v.word,y.from,y.to));ed.view.dispatch(tr);setNotice(`${matches.length} correction(s) applied.`);});});return;
      }
      if(group==="Quiz"){
        const all=quizzes();if(!all.length){setNotice("Insert a quiz first using Insert → Quiz.");return;}
        choose("Select quiz",all.map(x=>x.data.title),i=>{const item=all[i];const payload=item.data;
          const update=(next:ActivityData)=>{guard();const n=ed.state.doc.nodeAt(item.pos);if(n?.type.name!=="nlxpActivity"||n.attrs.payload?.id!==payload.id)throw new Error("Quiz changed. Select it again.");ed.view.dispatch(ed.state.tr.setNodeMarkup(item.pos,undefined,{...n.attrs,payload:next}));setNotice("Quiz updated.");};
          if(option==="Scoring"){info("Quiz scoring",[`${payload.title}: ${payload.kind==="Matching"?payload.entries.length:1} possible point(s).`,"One point per correct answer or matching pair. Local preview does not record learner grades."]);return;}
          if(option==="Feedback"){structured("Quiz feedback",[{key:"text",label:"Feedback shown after checking an answer"}],{text:payload.feedback||""},v=>update({...payload,feedback:v.text}));return;}
          if(payload.kind==="Matching"){structured("Matching answer key",payload.entries.map((e,j)=>({key:String(j),label:e.label})),Object.fromEntries(payload.entries.map((e,j)=>[String(j),e.value])),v=>{const entries=payload.entries.map((e,j)=>({...e,value:v[String(j)].trim()}));if(entries.some(e=>!e.value)||new Set(entries.map(e=>e.value)).size!==entries.length)throw new Error("Enter distinct, non-empty matching answers.");update({...payload,entries});});return;}
          const options=payload.entries.map((e,j)=>`${j+1}. ${e.label||e.value}`);if(!options.length){setNotice("Quiz has no answers.");return;}structured("Correct answer",[{key:"answer",label:"Correct option",type:"select",options}],{answer:options[payload.answer??0]||options[0]},v=>{const answer=options.indexOf(v.answer);if(answer<0)throw new Error("Select an answer.");update({...payload,answer});});
        });return;
      }
      if(group==="Align"){
        const all=quizzes();if(option==="Coverage"){const mapped=all.filter(x=>pageSettings["test.objective."+x.data.id]);info("Objective coverage",[`${mapped.length} of ${all.length} quizzes mapped to an objective.`,...all.map(x=>x.data.title+": "+(pageSettings["test.objective."+x.data.id]||"Not mapped"))]);return;}
        if(!all.length){setNotice("Insert a quiz first.");return;}choose("Select quiz",all.map(x=>x.data.title),i=>{const x=all[i].data;const key="test."+(option==="Objectives"?"objective.":"difficulty.")+x.id;structured(option,[option==="Objectives"?{key:"value",label:"Learning objective"}:{key:"value",label:"Difficulty",type:"select",options:["Easy","Medium","Hard"]}],{value:pageSettings[key]||(option==="Difficulty"?"Medium":"")},v=>setting(key,v.value));});return;
      }
      if(group==="Flow"){
        if(option==="Conditions"){structured("Section flow conditions",[{key:"rule",label:"Navigation rule",type:"select",options:["Free navigation","Sequential","Complete previous section"]},{key:"message",label:"Learner message (optional)"}],{rule:pageSettings["test.flow.rule"]||"Free navigation",message:pageSettings["test.flow.message"]||""},v=>{setPageSettings(o=>({...o,"test.flow.rule":v.rule,"test.flow.message":v.message}));setNotice("Flow configuration saved locally; learner enforcement requires LMS integration.");});return;}
        const positions:number[]=[];ed.state.doc.descendants((n,pos)=>{if(n.type.name==="heading")positions.push(pos+1);});const current=ed.state.selection.from;const next=option==="Next"?positions.find(x=>x>current):positions.filter(x=>x<current).at(-1);if(next!==undefined){setMode("Edit");chain().setTextSelection(next).scrollIntoView().run();}else setNotice("No further section in this direction.");return;
      }
      if(group==="Track"){
        if(option==="Track Changes"){if(tracked){setNotice("A review checkpoint is already active.");return;}setTracked(ed.getJSON());setNotice("Review checkpoint created. Subsequent changes can be accepted or rejected together.");return;}
        if(!tracked){setNotice("Create a review checkpoint first.");return;}
        if(option==="View Changes"){const original=ed.schema.nodeFromJSON(tracked);const current=ed.state.doc;const diff=original.content.findDiffStart(current.content);if(diff===null){info("Review changes",["No changes since the checkpoint."]);return;}const end=original.content.findDiffEnd(current.content);info("Review changes",["Changed content (combined range):","Before: "+original.textBetween(diff,Math.max(diff,end?.a??original.content.size)," "),"After: "+current.textBetween(diff,Math.max(diff,end?.b??current.content.size)," "),"Formatting-only changes may show identical text. Accept or Reject applies to the whole checkpoint."]);return;}
        if(option==="Reject"&&!window.confirm("Restore the review checkpoint and discard subsequent edits?"))return;if(option==="Reject")ed.commands.setContent(tracked);setTracked(null);setNotice(option==="Reject"?"Checkpoint restored.":"Current document accepted.");return;
      }
      if(group==="Access"&&option==="Alt Text"){
        const images:{pos:number;label:string;alt:string}[]=[];ed.state.doc.descendants((n,pos)=>{if(n.type.name==="image")images.push({pos,label:String(n.attrs.alt||"Image without alt text"),alt:String(n.attrs.alt||"")});});if(!images.length){setNotice("No images found.");return;}choose("Image alternative text",images.map(x=>x.label),i=>{const x=images[i];structured("Edit alternative text",[{key:"text",label:"Describe the image (empty for decorative image)"}],{text:x.alt},v=>{guard();const n=ed.state.doc.nodeAt(x.pos);if(n?.type.name!=="image")throw new Error("Image changed.");ed.view.dispatch(ed.state.tr.setNodeMarkup(x.pos,undefined,{...n.attrs,alt:v.text}));setNotice("Alternative text updated.");});});return;
      }
      if(group==="Access"&&option==="Contrast"){
        const parse=(v:string)=>{const m=/^#([0-9a-f]{6})$/i.exec(v);return m?m[1].match(/../g)!.map(x=>parseInt(x,16)/255):null;};const lum=(a:number[])=>a.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);const bg=parse(String(pageStyle.backgroundColor||"#ffffff"));const colors=new Set<string>([String(pageStyle.color||"#374151")]);ed.state.doc.descendants(n=>{for(const m of n.marks)if(m.type.name==="textStyle"&&m.attrs.color)colors.add(String(m.attrs.color));});report("Contrast check",[...Array.from(colors).map(c=>{const fg=parse(c);if(!fg||!bg)return c+": unsupported color format";const a=lum(fg),b=lum(bg),r=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);return `${c}: ${r.toFixed(2)}:1 — ${r>=4.5?"Pass":"Below 4.5:1"}`;}),"Uses solid page background and normal text threshold; highlights, opacity and images are not evaluated."]);return;
      }
      if(group==="Structure"){
        const hs:{pos:number;text:string;level:number}[]=[];ed.state.doc.descendants((n,pos)=>{if(n.type.name==="heading")hs.push({pos,text:n.textContent,level:Number(n.attrs.level)});});const seen=new Set<string>();const duplicates=hs.filter(x=>{const k=x.text.trim().toLowerCase();const exists=seen.has(k);seen.add(k);return exists;});const list=option==="Duplicates"?duplicates:hs;if(!list.length){setNotice(option==="Duplicates"?"No duplicate headings.":"No headings found.");return;}choose(option==="Duplicates"?"Duplicate headings":"Document headings",list.map(x=>`H${x.level}: ${x.text||"Empty heading"}`),i=>{const x=list[i];setMode("Edit");chain().setTextSelection(x.pos+1).scrollIntoView().run();});return;
      }
      if(group==="Test"){
        if(option==="Run"){setMode("Preview");setNotice("Preview test started. Interact with quizzes and activities; no learner attempts are recorded.");return;}
        if(option==="Reset"){setMode("Edit");setInfoPanel(null);setNotice("Preview test closed. Document content retained.");return;}
        report("Document test report",issues());return;
      }
      if(group==="Complete"){
        if(option==="Rules"){structured("Completion rules",[{key:"rule",label:"Completion method",type:"select",options:["Manual","View all sections","Pass quizzes"]},{key:"threshold",label:"Passing score (%)",type:"number",min:0,max:100}],{rule:pageSettings.Completion||"Manual",threshold:pageSettings["test.completion.threshold"]||"80"},v=>{setPageSettings(o=>({...o,Completion:v.rule,"test.completion.threshold":v.threshold}));setNotice("Completion rules saved locally; LMS enforcement is not connected.");});return;}
        if(option==="Reset"){setPageSettings(o=>{const next={...o};delete next.Completion;delete next["test.completion.threshold"];return next;});setNotice("Local completion rules cleared.");return;}
        info("Completion status",["Configured rule: "+(pageSettings.Completion||"Not configured"),"Passing score: "+(pageSettings["test.completion.threshold"]||"Not configured"),"Learner completion is not recorded in this authoring editor."]);return;
      }
      if(group==="Import"){
        if(option==="Check"){info("Import report",[...(importReport.length?importReport:["No imported file in this session."]),...issues()]);return;}
        if(!repeated.length){setMode("Edit");report("Import issues to review",issues());return;}
        structured("Import corrections",[{key:"action",label:"Correction",type:"select",options:["Correct repeated words","Review issues"]}],{action:"Correct repeated words"},v=>{if(v.action==="Correct repeated words")fixRepeated();else report("Import issues",issues());});return;
      }
      return;
    }
    if(tab==="View"){
      if(group==="Speech"){
        if(typeof window==="undefined"||!window.speechSynthesis||!window.SpeechSynthesisUtterance){setNotice("Read Aloud is not supported in this browser.");return;}
        speechRef.current=null;window.speechSynthesis.cancel();setSpeaking(false);if(option==="Stop Speech")return;
        const content=editor!.getText({blockSeparator:"\n"}).trim();if(!content){setNotice("No document text to read.");return;}
        const utterance=new SpeechSynthesisUtterance(content);const language:Record<string,string>={English:"en-IN",Hindi:"hi-IN",Kannada:"kn-IN",Tamil:"ta-IN",Telugu:"te-IN",Malayalam:"ml-IN",French:"fr-FR",Spanish:"es-ES",German:"de-DE",Arabic:"ar-SA"};utterance.lang=language[pageSettings.Languages||"English"]||"en-IN";speechRef.current=utterance;utterance.onend=()=>{if(speechRef.current===utterance){speechRef.current=null;setSpeaking(false);}};utterance.onerror=()=>{if(speechRef.current===utterance){speechRef.current=null;setSpeaking(false);setNotice("Speech playback could not start.");}};setSpeaking(true);window.speechSynthesis.speak(utterance);return;
      }
      if(group==="Device"){setDevice(option);setMode("Preview");return;}
      if(group==="Panels"){if(option==="Vertical Split"||option==="Horizontal Split"){setSplitHorizontal(option==="Horizontal Split");setMode("Split");return;}if(option==="Properties")info("Document properties",[title,`${editor!.getText().length} characters`,`${headings().length} headings`,status]);else if(option==="Media"){const assets:string[]=[];editor!.state.doc.descendants(n=>{if(["image","nlxpMedia"].includes(n.type.name))assets.push(`${n.type.name}: ${String(n.attrs.alt||n.attrs.label||n.attrs.src||"Untitled").slice(0,180)}`);});info("Media assets",assets.length?assets:["No media in document."]);}else info("Content outline",headings().length?headings():["No headings."]);return;}
      if(group==="Languages"&&option==="RTL"){patchBlocks(editor!,{nlxpDirection:"rtl"});return;}
      if(group==="Languages"&&option==="Select"){structured("Document language",[{key:"language",label:"Language",type:"select",options:[...new Set([pageSettings.Languages||"English","English","Hindi","Kannada","Tamil","Telugu","Malayalam","French","Spanish","German","Arabic"])]}],{language:pageSettings.Languages||"English"},v=>setting(group,v.language));return;}
      if(group==="Languages"&&option==="Translate"){if(onAction){pending(group,option);return;}if(aiBusy){setNotice("An AI request is already running.");return;}const ed=editor!,{from,to}=ed.state.selection;setAIError("");setAIDialog({group:"Languages",option:"Translate",context:ed.state.doc.textBetween(from,to,"\n")||ed.getText(),instruction:"",language:pageSettings.Languages||"English",audience:"General learners",image:"",from,to,doc:ed.state.doc});return;}
      pending(group,option);return;
    }
  }
  const activeGuide = guideTopic === null ? null : GUIDE_TOPICS[guideTopic];
  const ActiveGuideIcon = activeGuide ? GUIDE_TOPIC_ICONS[activeGuide.name] ?? BookOpen : BookOpen;
  const guideEntries = GUIDE_TOPICS.flatMap((category,index)=>Array.from(category.tools).map(label=>({category,index,label})));
  const searchResults = guideEntries.filter(x=>guideQuery.trim() && `${x.category.name} ${x.label}`.toLowerCase().includes(guideQuery.trim().toLowerCase()));
  function openGuide(index:number, article:string) { setGuideTopic(index);setGuideArticle(article);setGuideQuery(""); }
  function openPopular(label:string) { const entry=guideEntries.find(x=>x.label===label);if(entry)openGuide(entry.index,label); }
  function guideHome(){setGuideTopic(null);setGuideArticle("");setGuideQuery("");}
  type ContextAction={label:string;icon:LucideIcon;run:()=>void};
  type ContextGroup={label:string;actions:ContextAction[]};
  function contextGroups(target:ContextTarget):ContextGroup[]{
    const activeEditor = editor;
    if (!activeEditor) return [];
    const action=(label:string,icon:LucideIcon,run:()=>void):ContextAction=>({label,icon,run});
    const group=(label:string,actions:ContextAction[]):ContextGroup=>({label,actions});
    const existing=(source:Tab,category:string,options:string[],icon:LucideIcon)=>options.map(option=>action(option,icon,()=>runRibbon(category,option,source)));
    const node=activeEditor.state.doc.nodeAt(target.pos);
    const remove=action("Delete object",Trash2,()=>{const n=activeEditor.state.doc.nodeAt(target.pos);if(n?.type.name!==target.type)return;if(!window.confirm("Delete this selected object?"))return;activeEditor.chain().focus().deleteRange({from:target.pos,to:target.pos+n.nodeSize}).run();setContextTarget(null);});
    const styleNode=(property:string,label:string,initial:string,type:"color"|"text"="text")=>action(label,Palette,()=>{
      const snapshot=activeEditor.state.doc;const n=snapshot.nodeAt(target.pos);if(n?.type.name!==target.type)return;
      const el=document.createElement("div");el.style.cssText=String(n.attrs.nlxpAcademicStyle||"");
      structured(label,[{key:"value",label,type}],{value:el.style.getPropertyValue(property)||initial},v=>{if(!activeEditor.state.doc.eq(snapshot))throw Error("Document changed. Select the object again.");el.style.setProperty(property,v.value);activeEditor.view.dispatch(activeEditor.state.tr.setNodeMarkup(target.pos,undefined,{...n.attrs,nlxpAcademicStyle:academicSafeStyle(el.style.cssText)}));});
    });
    if(target.type==="table"){
      const table=(options:string[])=>existing("Insert","Tables",options,Table2);
      const cellStyle=(property:string,label:string,initial:string,type:"color"|"text")=>action(label,Palette,()=>{const snapshot=activeEditor.state.doc;structured(label,[{key:"value",label,type}],{value:initial},v=>{if(!activeEditor.state.doc.eq(snapshot))throw Error("Table changed. Select the cells again.");const el=document.createElement("div");el.style.cssText=String(activeEditor.getAttributes("tableCell").nlxpAcademicStyle||activeEditor.getAttributes("tableHeader").nlxpAcademicStyle||"");el.style.setProperty(property,v.value);if(!chain().setCellAttribute("nlxpAcademicStyle",academicSafeStyle(el.style.cssText)).run())throw Error("Select a table cell first.");});});
      return contextLayout?[group("Rows & Columns",table(["Add Row Above","Add Row Below","Add Column Left","Add Column Right"])),group("Delete",table(["Delete Row","Delete Column","Delete Table"])),group("Merge & Size",table(["Merge Cells","Split Cell","Column Width","Update Table"]))]:[group("Table Styles",table(["Header Row","Header Column"])),group("Borders & Shading",[cellStyle("border","Cell border","1px solid #aab4bc","text"),cellStyle("background-color","Cell shading","#dfe6e9","color"),cellStyle("vertical-align","Vertical alignment","top","text"),cellStyle("padding","Cell padding","8px","text")]),group("Table Appearance",[styleNode("width","Table width","100%"),styleNode("color","Text colour","#374151","color"),...existing("Source","Caption",["Table"],FileText)])];
    }
    if(target.type==="image")return [group("Adjust",existing("Insert","Images",["Replace","Alternative Text","Resize","Crop"],ImagePlus)),group("Arrange",existing("Insert","Images",["Align Left","Align Center","Align Right","Wrap Text Left","Wrap Text Right"],AlignLeft)),group("Rotate",existing("Insert","Images",["Rotate Left 90°","Rotate Right 90°","Rotate 180°"],RotateCcw)),group("Actions",[...existing("Source","Caption",["Image"],FileText),remove])];
    if(target.type==="nlxpMedia")return [group("Media",existing("Insert","Resources",["Edit Media Link","Resize Frame"],PlaySquare)),group("Arrange",existing("Insert","Resources",["Align Left","Align Center","Align Right"],AlignLeft)),group("Playback",["play","pause","restart"].map(option=>action(option[0].toUpperCase()+option.slice(1),PlaySquare,()=>{const dom=activeEditor.view.nodeDOM(target.pos);if(dom instanceof HTMLElement)mediaAction(dom,option,storageKey);}))),group("Actions",[remove])];
    if(target.type==="nlxpActivity"||target.type==="nlxpEquation")return [group("Content settings",[action("Edit "+(activityData(node?.attrs.payload)?.kind||"content"),Pencil,()=>{const a=activityData(activeEditor.state.doc.nodeAt(target.pos)?.attrs.payload);if(a)setActivityBuilder({edit:true,data:a});}),remove])];
    if(target.type==="nlxpDynamicMap")return [group("Map settings",existing("Insert","Data",["Edit Dynamic Map","Remove Dynamic Map"],Globe))];
    if(target.type==="nlxpProductCard")return [group("Card settings",existing("Insert","Data",["Edit Product Card","Remove Product Card"],Blocks))];
    if(target.type==="codeBlock")return [group("Code",[...existing("Insert","Code",["Edit Code"],Code2),action("Copy code",Copy,()=>{const n=activeEditor.state.doc.nodeAt(target.pos);if(n)void navigator.clipboard.writeText(n.textContent).catch(()=>setNotice("Unable to copy code."));}),remove])];
    if(target.type==="nlxpAcademicBlock")return [group("Report Appearance",[styleNode("color","Text colour","#374151","color"),styleNode("font-family","Font family","Georgia"),styleNode("border","Border","1px solid #aab4bc"),styleNode("padding","Padding","0px")]),group("Document Layout",existing("Page","Header",["Header"],PanelTop).concat(existing("Page","Footer",["Footer"],PanelBottom))),group("Actions",[remove])];
    if(target.type==="link")return [group("Link",[action("Edit link",Link2,()=>{chain().extendMarkRange("link").run();runRibbon("Hyperlink","Hyperlink","Style");}),action("Remove link",Trash2,()=>{chain().extendMarkRange("link").unsetLink().run();setContextTarget(null);})])];
    if(target.type==="header"||target.type==="footer")return [group("Header & Footer",[action("Edit layout",PanelTop,()=>{const kind=target.type==="header"?"Header":"Footer";setHfGallery({kind,layout:pageSettings[kind+" layout"]||"Centered",text:kind==="Header"?headerText:footerText});}),...existing("Page","Page Number",["Top","Bottom","Hide"],Hash)])];
    if(target.type==="nlxpReferenceBlock"){const kind=String(node?.attrs.kind||"");const category=kind==="Table of Contents"?"Table Content":kind==="Bibliography"?"Bibliography":kind==="Index"?"Index":["Footnote","Endnote"].includes(kind)?"Note":["Caption","Captions","Figure","Table","Image"].includes(kind)?"Caption":kind;const options=["Table Content","Bibliography","Index"].includes(category)?["Update","Remove"]:["Caption","Note","Glossary","Attribution"].includes(category)?["Edit","Remove"]:[];return [group("References",[...existing("Source",category,options,BookOpen),remove])];}
    if(target.type==="blockquote")return [group("Callout",[action("Edit text",Pencil,()=>{const n=activeEditor.state.doc.nodeAt(target.pos);if(!n)return;const snapshot=activeEditor.state.doc;ask("Edit callout","Text",v=>{if(!activeEditor.state.doc.eq(snapshot)){setNotice("Content changed. Select the callout again.");return;}if(v.trim())activeEditor.chain().focus().insertContentAt({from:target.pos,to:target.pos+n.nodeSize},{type:"blockquote",content:[{type:"paragraph",content:[{type:"text",text:v}]}]}).run();},n.textContent);}),remove])];
    return [group("Object",[remove])];
  }
  const articleTab: Tab = guideArticle==="Table of Contents"?"Source":guideArticle==="Track"?"Test":activeGuide?.tab==="View"&&RIBBONS["AI Hub"]?.flat(2).some(([label])=>label===guideArticle)?"AI Hub":activeGuide?.tab??"Editors";
  const articleTool = guideArticle==="Table of Contents"?"Table Content":guideArticle;
  const articleOptions = RIBBONS[articleTab]?.flat(2).find(([label])=>label===articleTool)?.[2]??[];
  const support = () => {setSupportTopic(activeGuide?.name??"Something else");setSupportError("");setSupportOpen(true);};
  async function saveSupportDraft(){
    setSupportError("");
    if(!supportMessage.trim()){setSupportError("Please describe what you need help with.");return;}
    if(supportFile && supportFile.size>2*1024*1024){setSupportError("Please choose a screenshot smaller than 2 MB.");return;}
    try {
      const attachment = supportFile ? await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(supportFile);}) : null;
      localStorage.setItem(storageKey+":support-draft",JSON.stringify({topic:supportTopic,message:supportMessage,email:supportEmail,attachment,filename:supportFile?.name,createdAt:new Date().toISOString()}));
      setSupportOpen(false);setSupportMessage("");setSupportEmail("");setSupportFile(null);setNotice("Support request saved on this device only. It has not been sent; support service is not connected.");
    } catch {setSupportError("Unable to save the local request. Try removing the screenshot.");}
  }
  return <div ref={mediaRoot} className={`${styles.root} nlx-editor-root ${expanded ? "nlx-expanded" : ""}`}>
    <input ref={imageInput} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden onChange={e => { loadImage(e.target.files?.[0]); e.target.value = ""; }}/>
    <input ref={importInput} type="file" accept={importKind} hidden onChange={e => { void importFile(e.target.files?.[0]); e.target.value = ""; }}/>
    <div className="nlx-shell">
      {tab==="User Guide"?<header className="nlx-topbar nlx-guide-header"><Tool label="Back to editor" className="nlx-top-action" action={()=>setTab("Editors")}><ArrowLeft/>Course</Tool><h2>Text Editor User Guide</h2><Tool label="Contact Support" className="nlx-top-action" action={support}>Contact Support</Tool></header>:<header className="nlx-topbar">
        <div className="nlx-top-left">
          <Tool label="Back to Course" className="nlx-top-action nlx-course" action={goBack}><ArrowLeft/><span>Course</span></Tool>
          <Tool label="Undo" action={() => chain().undo().run()} disabled={!editor.can().undo()}><Undo2/></Tool>
          <Tool label="Redo" action={() => chain().redo().run()} disabled={!editor.can().redo()}><Redo2/></Tool>
          <input className="nlx-title-input" aria-label="Document title" value={title} onChange={e => changeTitle(e.target.value)} onBlur={() => { if (!title.trim()) changeTitle("Untitled document"); }}/>
          <span className="nlx-save-status" role="status">{status === "Not Saved yet" ? <CloudOff/> : <BadgeCheck/>}{status}</span>
        </div>
        <div className="nlx-top-right">
          <Tool label="Save Draft" className="nlx-top-action" action={() => void save()} disabled={busy}><Save/><span>Save Draft</span></Tool>
          <Menu label="Share" className="nlx-top-share" options={[{label:"Copy Link",action:()=>info("Copy Link",["A shareable document URL requires backend storage and access controls. Use Copy Content to share text."])},{label:"Manage Access",action:()=>pending("Share","Manage Access")},{label:"Copy Content",action:()=>void share()}]}><Share2/><span>Share</span></Menu>
          <Tool label="Save and Confirm" className="nlx-top-action" action={() => void save(true)} disabled={busy}><BadgeCheck/><span>Save and Confirm</span></Tool>
          <Tool label={expanded ? "Restore window" : "Fullscreen"} className="nlx-fullscreen" action={() => setExpanded(v => !v)}>{expanded ? <Minimize2/> : <Maximize2/>}</Tool>
          <Tool label="Close editor" action={goBack}><SquareX/></Tool>
        </div>
      </header>}
      <div className="nlx-workspace">
        <section className="nlx-ribbon" hidden={tab==="User Guide"}>
          <div className="nlx-ribbon-top">
            <div className="nlx-tabs-wrap">
              <nav className="nlx-tabs" aria-label="Editor sections">{TABS.map(name => <button type="button" key={name} className={!contextTarget&&tab === name ? "selected" : ""} aria-current={!contextTarget&&tab === name ? "page" : undefined} onClick={() => switchTab(name)}>{name}</button>)}{contextTarget&&<><button type="button" className={!contextLayout?"selected nlx-context-tab":"nlx-context-tab"} onClick={()=>setContextLayout(false)}>{contextTarget.kind}</button>{contextTarget.type==="table"&&<button type="button" className={contextLayout?"selected nlx-context-tab":"nlx-context-tab"} onClick={()=>setContextLayout(true)}>Table Layout</button>}</>}</nav>
            </div>
            <div className="nlx-modes" role="group" aria-label="Document view">{(["Edit", "Split", "Preview"] as const).map(value => <button key={value} type="button" className={mode === value ? "selected" : ""} aria-pressed={mode === value} onClick={() => setMode(value)}>{value}</button>)}</div>
          </div>
          {contextTarget&&contextTarget.type!=="text" ? <div className="nlx-context-ribbon" aria-label={contextTarget.kind}>{contextGroups(contextTarget).map((g,i)=><div className="nlx-context-group" key={g.label} style={{color:["#67096e","#087d85","#d63384","#2a7308"][i%4]}}><div className="nlx-context-buttons">{g.actions.map(a=><Tool key={a.label} label={a.label} className="nlx-text-tool nlx-context-button" action={a.run}><a.icon/><span>{a.label}</span></Tool>)}</div><span className="nlx-exact-label">{g.label}</span></div>)}</div> : tab === "Editors" ? <div className="nlx-editor-groups nlx-exact-ribbon"><div className="nlx-exact-group nlx-exact-clipboard" role="toolbar" aria-label="Clipboard"><div className="nlx-tool-row"><Tool label="Paste" className="nlx-text-tool" action={()=>void clipboardAction("paste")}> <span>Paste</span><ClipboardCheck/></Tool><Tool label="Copy" className="nlx-text-tool" action={()=>void clipboardAction("copy")}> <span>Copy</span><Copy/></Tool></div><div className="nlx-tool-row"><Tool label="Cut" className="nlx-text-tool" action={()=>void clipboardAction("cut")}> <span>Cut</span><Scissors/></Tool><Tool label="Format painter" className="nlx-text-tool" active={paintReady} action={paintFormat}><span>Format</span><Paintbrush/></Tool></div><span className="nlx-exact-label">Clipboard</span></div><div className="nlx-exact-group nlx-exact-font" role="toolbar" aria-label="Font"><div className="nlx-tool-row"><Menu label="Font family" className="nlx-font-menu nlx-inset-menu" options={opts(EDITOR_FONTS, v => chain().setFontFamily(FONT_CSS[v] || v).run())}><span>{currentFont}</span></Menu><Menu label="Font size" className="nlx-size-menu nlx-inset-menu" options={opts(SIZES.map(String), v => setFontSize(Number(v)))}><span>{currentSize}</span></Menu><Tool label="Increase font size" action={() => setFontSize(currentSize + 2)}><span className="nlx-font-size-icon">A↑</span></Tool><Tool label="Decrease font size" action={() => setFontSize(currentSize - 2)}><span className="nlx-font-size-icon">A↓</span></Tool><Menu label="Change case" className="nlx-case-menu nlx-inset-menu" options={[{ label: "UPPERCASE", action: () => setCase("upper") }, { label: "lowercase", action: () => setCase("lower") }, { label: "Title Case", action: () => setCase("title") }]}><span className="nlx-case-icon">Aa</span></Menu><Tool label="Clear formatting" action={() => { chain().unsetAllMarks().clearNodes().run(); patchBlocks(editor, { nlxpIndent: 0, nlxpSpacing: null, nlxpStyle: null, nlxpShade: null, nlxpDirection: null, textAlign: null }); }}><RemoveFormatting/></Tool><Tool label="Bold" active={editor.isActive("bold")} action={() => chain().toggleBold().run()}><Bold/></Tool><Tool label="Italic" active={editor.isActive("italic")} action={() => chain().toggleItalic().run()}><Italic/></Tool></div><div className="nlx-tool-row"><Menu label="Underline" className="nlx-underline-menu" options={[{label:"Underline",action:()=>chain().setUnderline().run()},{label:"No underline",action:()=>chain().unsetUnderline().run()}]}><Underline/></Menu><Tool label="Strikethrough" active={editor.isActive("strike")} action={() => chain().toggleStrike().run()}><Strikethrough/></Tool><Tool label="Subscript" active={editor.isActive("subscript")} action={() => chain().unsetSuperscript().toggleSubscript().run()}><SubIcon/></Tool><Tool label="Superscript" active={editor.isActive("superscript")} action={() => chain().unsetSubscript().toggleSuperscript().run()}><SuperIcon/></Tool><Menu label="Text case" className="nlx-case-menu" options={[{label:"UPPERCASE",action:()=>setCase("upper")},{label:"lowercase",action:()=>setCase("lower")},{label:"Title Case",action:()=>setCase("title")}]}><span className="nlx-case-icon">Aa</span></Menu><ColorTool label="Highlight colour" value={highlight} onColor={v => { setHighlight(v); chain().setHighlight({ color: v }).run(); }}><Highlighter/><ChevronDown size={10}/></ColorTool><ColorTool label="Font colour" value={fontColor} onColor={v => { setFontColor(v); chain().setColor(v).run(); }}><Baseline/><ChevronDown size={10}/></ColorTool></div><span className="nlx-exact-label">Font</span></div><div className="nlx-exact-group nlx-exact-paragraph" role="toolbar" aria-label="Paragraph"><div className="nlx-tool-row"><Menu label="Bulleted list" className="nlx-list-menu" options={[...[["●  Solid circle",BULLET_STYLES[0]],["○  Hollow circle",BULLET_STYLES[1]],["■  Square",BULLET_STYLES[2]],["◆  Diamond",BULLET_STYLES[3]],["✓  Check mark",BULLET_STYLES[4]],["➜  Arrow",BULLET_STYLES[5]]].map(([label,marker])=>({label,action:()=>applyList("bulletList",marker)})),{label:"Define new bullet",action:()=>setActionDialog({title:"Define new bullet",label:"Enter a bullet symbol (up to 4 characters)",value:"•",apply:v=>{const symbol=v.trim();if(!symbol||Array.from(symbol).length>4||/[\x00-\x1f\x7f]/.test(symbol)){setNotice("Enter a valid bullet symbol.");return;}applyList("bulletList",JSON.stringify(symbol+"  "));}})},{label:"Checklist",action:()=>chain().toggleTaskList().run()},{label:"Adjust list indentation",action:customListIndent},{label:"Remove list",action:()=>{if(editor.isActive("bulletList"))chain().toggleBulletList().run();}}]}><List/></Menu><Menu label="Numbered list" className="nlx-list-menu" options={[...[["1. 2. 3.",NUMBER_STYLES[0]],["01. 02. 03.",NUMBER_STYLES[1]],["a. b. c.",NUMBER_STYLES[2]],["A. B. C.",NUMBER_STYLES[3]],["i. ii. iii.",NUMBER_STYLES[4]],["I. II. III.",NUMBER_STYLES[5]]].map(([label,marker])=>({label,action:()=>applyList("orderedList",marker)})),{label:"Restart at 1",action:()=>listStart(1)},{label:"Continue numbering",action:continueNumbering},{label:"Set numbering value",action:()=>setActionDialog({title:"Set numbering value",label:"Start at (1–999999)",value:String(editor.getAttributes("orderedList").start||1),apply:v=>{const n=Number(v);if(!Number.isInteger(n)||n<1||n>999999){setNotice("Enter a positive whole number up to 999999.");return;}listStart(n);}})},{label:"Adjust list indentation",action:customListIndent},{label:"Remove list",action:()=>{if(editor.isActive("orderedList"))chain().toggleOrderedList().run();}}]}><ListOrdered/></Menu><Menu label="Multilevel list" className="nlx-list-menu" options={[{label:"● ○ ■  Nested bullets",action:()=>multilevelStyle("bulletList",true)},{label:"1. 2. 3.  Nested numbers",action:()=>multilevelStyle("orderedList",false)},{label:"1. a. i.  Mixed numbering",action:()=>multilevelStyle("orderedList",true)},{label:"Increase list level",action:()=>indent(1)},{label:"Decrease list level",action:()=>indent(-1)},{label:"Adjust list indentation",action:customListIndent},{label:"Remove list level",action:()=>indent(-1)}]}><ListTree/></Menu><Tool label="Increase indent" action={() => indent(1)}><IndentIncrease/></Tool><Tool label="Decrease indent" action={() => indent(-1)}><IndentDecrease/></Tool><Tool label="Sort A–Z" action={sortLines}><ArrowDownAZ/></Tool><Tool label="Show paragraph marks" active={marks} action={() => setMarks(v => !v)}><Pilcrow/></Tool></div><div className="nlx-tool-row">{([{ name: "left", Icon: AlignLeft }, { name: "center", Icon: AlignCenter }, { name: "right", Icon: AlignRight }, { name: "justify", Icon: AlignJustify }] as const).map(({ name, Icon }) => <Tool key={name} label={`Align ${name}`} active={editor.isActive({ textAlign: name })} action={() => chain().setTextAlign(name).run()}><Icon/></Tool>)}<Menu label="Line and paragraph spacing" className="nlx-list-menu" options={[...opts(["1", "1.15", "1.5", "2", "2.5", "3"], v => chain().setLineHeight(v).run()),...opts(["0px", "6px", "12px", "18px", "24px"], v => patchBlocks(editor, { nlxpSpacing: v }))]}><ArrowUpDown/></Menu><NeuroColor label="Paragraph shading" value={shade} onColor={v=>{setShade(v);patchBlocks(editor,{nlxpShade:v});}} onClear={()=>patchBlocks(editor,{nlxpShade:null})}><PaintBucket/><ChevronDown size={12}/></NeuroColor><Menu label="Paragraph borders" className="nlx-list-menu" options={[{label:"All borders",action:()=>patchBlocks(editor,{nlxpRibbonBorder:"all"})},{label:"Top border",action:()=>patchBlocks(editor,{nlxpRibbonBorder:"top"})},{label:"Bottom border",action:()=>patchBlocks(editor,{nlxpRibbonBorder:"bottom"})},{label:"Left border",action:()=>patchBlocks(editor,{nlxpRibbonBorder:"left"})},{label:"Right border",action:()=>patchBlocks(editor,{nlxpRibbonBorder:"right"})},{label:"No border",action:()=>patchBlocks(editor,{nlxpRibbonBorder:null})}]}><Square strokeDasharray="2 2"/></Menu></div><span className="nlx-exact-label">Paragraph</span></div><div className="nlx-exact-group nlx-exact-styles" role="toolbar" aria-label="Styles"><div className="nlx-tool-row">{["Normal","No spacing","Title","Subtitle"].map(label=><Tool key={label} label={label} className="nlx-text-tool" action={()=>style(label)}>{label==="Subtitle"?"Sub title":label}</Tool>)}</div><div className="nlx-tool-row">{textTool("Quote",()=>style("Quote"),editor.isActive("blockquote"))}{[1,2,3,4,5,6].map(level=><Tool key={level} label={`Heading ${level}`} className="nlx-text-tool" action={()=>style(`Heading ${level}`)} active={editor.isActive("heading",{level})}>H{level}</Tool>)}</div><span className="nlx-exact-label">Styles</span></div><div className="nlx-exact-group nlx-exact-editing" role="toolbar" aria-label="Editing"><div className="nlx-tool-row"><Tool label="Find" className="nlx-text-tool" action={openFind}><Search/>Find</Tool></div><div className="nlx-tool-row"><Tool label="Replace" className="nlx-text-tool" action={openFind}><RotateCcw/>Replace</Tool></div><span className="nlx-exact-label">Editing</span></div></div> : tab === "User Guide" ? null : tab==="View"?<div className="nlx-feature-groups nlx-feature-view nlx-direct-view">
            {([ ["Panels",[["Properties",PanelTop],["Media",ImagePlus],["Vertical Split",Columns2],["Horizontal Split",Rows2]]], ["Device",[["Desktop",Monitor],["Tablet",Tablet],["Mobile",Smartphone]]], ["Languages",[["Select",Languages],["Translate",Languages],["RTL",ArrowUpDown]]], ["Speech",[["Read Aloud",Volume2],["Stop Speech",VolumeX]]] ] as [string,[string,LucideIcon][]][]).map(([group,items])=><div className="nlx-group nlx-view-direct-group" key={group} role="toolbar" aria-label={group}><div className="nlx-view-direct-items">{items.map(([label,Icon])=><Tool key={label} label={label} className="nlx-feature-button nlx-view-direct-button" active={group==="Device"?device===label&&mode==="Preview":group==="Panels"&&label.endsWith("Split")?mode==="Split"&&splitHorizontal===(label==="Horizontal Split"):label==="Read Aloud"?speaking:false} disabled={label==="Stop Speech"&&!speaking} action={()=>runRibbon(group,label)}><Icon/><span>{label}</span></Tool>)}</div><div className="nlx-exact-label">{group}</div></div>)}
          </div> : <div className={`nlx-feature-groups nlx-feature-${tab.toLowerCase().replaceAll(" ","-")}`}>
            {RIBBONS[tab]?.map((group,i)=>tab==="Insert"&&group.every(row=>row.length===0)?null:tab==="Test"&&group[0]?.[0]?.[0]==="Zoom"?<div key={i} className="nlx-group nlx-view-direct-group" role="toolbar" aria-label="Zoom"><div className="nlx-view-direct-items">{([ ["Zoom In",ZoomIn],["Zoom Out",ZoomOut],["Reset",RotateCcw] ] as [string,LucideIcon][]).map(([label,Icon])=><Tool key={label} label={label} className="nlx-feature-button nlx-view-direct-button" disabled={label==="Zoom In"&&zoom>=200||label==="Zoom Out"&&zoom<=50} action={()=>runRibbon("Zoom",label)}><Icon/><span>{label}</span></Tool>)}</div><div className="nlx-exact-label">Zoom · {zoom}%</div></div>:<div className="nlx-feature-unit" key={i}>{i>0&&<div className="nlx-ribbon-divider"/>}<div className="nlx-group nlx-feature-group" role="toolbar" aria-label={`${tab} group ${i+1}`}>
              {group.map((row,j)=><div className="nlx-feature-row" key={j}>{row.map(([label,Icon,options])=>options.length?<Menu key={label} label={label} className="nlx-feature-menu" options={opts(options,v=>runRibbon(label,v))}><Icon/><span>{label}</span></Menu>:<Tool key={label} label={label} className="nlx-feature-button" action={()=>runRibbon(label,label)}><Icon/><span>{label}</span></Tool>)}</div>)}
              {tab==="Insert"&&<span className="nlx-exact-label">{["Pages & Tables","Illustrations","Media & Links","Header & Symbols","Content & Data","Learning Activities"][i]}</span>}
              {tab==="File"&&<span className="nlx-exact-label">{i===0?"Document":"Actions"}</span>}
              {tab!=="File"&&tab!=="Insert"&&<span className="nlx-exact-label">{({Style:["Appearance","Styles","Document Elements"],Page:["Page Setup","Structure & Layout"],Source:["Source Formats","References","Document References"],Test:["Review & Accessibility","Assessment & Validation"],Reports:["Academic & Education","Organization & Institutions","Skill & Training","Documents & Publishing"],"AI Hub":["Content & Learning","Language & Review"]} as Partial<Record<Tab,string[]>>)[tab]?.[i]}</span>}
            </div></div>)}
          </div>}
        </section>
        {tab==="User Guide"&&<section className="nlx-guide nlx-guide-v2">
          <div className="nlx-guide-inner">
            <div className="nlx-guide-hero">
              <div className="nlx-guide-hero-copy">
                <span className="nlx-guide-kicker">Professional support centre</span>
                <h2>How can we help?</h2>
                <p>Search a tool by name, explore the most-used workflows, or browse topics by area.</p>
              </div>
              <div className="nlx-guide-search-wrap">
                <div className="nlx-guide-search"><Search size={19}/><input aria-label="Search guide" value={guideQuery} onChange={e=>setGuideQuery(e.target.value)} placeholder={'Try “Find and Replace” or “Save”'}/>{guideQuery&&<button type="button" aria-label="Clear search" onClick={()=>setGuideQuery("")}><X size={16}/></button>}</div>
                <div className="nlx-guide-popular"><span>Popular:</span>{["Find and Replace","Save","Quiz","Page Number","Track"].map(v=><button key={v} onClick={()=>openPopular(v)}>{v}</button>)}</div>
              </div>
            </div>
            {guideQuery.trim()?<div className="nlx-guide-results"><h3>Search results</h3>{searchResults.length?searchResults.map(r=>{const ResultIcon = GUIDE_TOPIC_ICONS[r.category.name] ?? BookOpen; return <button key={`${r.index}-${r.label}`} onClick={()=>openGuide(r.index,r.label)}><span className="nlx-guide-result-icon" style={{background:`${r.category.color}1c`,color:r.category.color}}><ResultIcon size={16}/></span><span className="nlx-guide-result-text"><strong>{r.label}</strong><small>{r.category.name}</small></span></button>; }):<p>No matching topics. Try a different tool name.</p>}</div>:activeGuide&&guideTopic!==null?<>
              <nav className="nlx-guide-crumb" aria-label="Guide breadcrumb"><button onClick={guideHome}>Guide</button><span>/</span><button onClick={()=>openGuide(guideTopic,activeGuide.tools[0])}>{activeGuide.name}</button><span>/</span><strong>{guideArticle}</strong></nav>
              <div className="nlx-guide-detail">
                <aside className="nlx-guide-sidebar">
                  <div className="nlx-guide-topic-card" style={{"--nlx-guide-accent": activeGuide.color} as CSSProperties}>
                    <span className="nlx-guide-topic-icon"><ActiveGuideIcon size={20}/></span>
                    <div>
                      <h3>{activeGuide.name}</h3>
                      <p>{activeGuide.description}</p>
                    </div>
                  </div>
                  <div className="nlx-guide-topic-list">{activeGuide.tools.map(label=><button key={label} aria-current={guideArticle===label?"page":undefined} onClick={()=>openGuide(guideTopic,label)}>{label}</button>)}</div>
                </aside>
                <article className="nlx-guide-article" style={{"--nlx-guide-accent": activeGuide.color} as CSSProperties}>
                  <div className="nlx-guide-article-head">
                    <span className="nlx-guide-location">Find it in: {articleTab}{articleTab==="File"?" menu":" tab"}</span>
                    <h2>{guideArticle}</h2>
                  </div>
                  <div className="nlx-guide-callout">
                    <p>{GUIDE_HELP[guideArticle]??`${guideArticle} is available in the ${articleTab} toolbar. ${articleOptions.length?`Available menu options: ${articleOptions.join(", ")}.`:"Use the relevant formatting control for your current document."} Some advanced tools require LMS integration.`}</p>
                  </div>
                  <h3>How to use it</h3>
                  <ol><li>Open the <strong>{articleTab} {articleTab==="File"?"menu":"tab"}</strong>.</li><li>Click <strong>{articleTool}</strong>.</li><li>Choose an option, then check the result on your page.</li></ol>
                  <div className="nlx-guide-tip"><strong>Tip:</strong> Made a mistake? Press Ctrl+Z (Cmd+Z on Mac) to undo editing changes.</div>
                  <h3>Related</h3>
                  <div className="nlx-guide-related">{activeGuide.tools.filter(t=>t!==guideArticle).slice(0,4).map(t=><button key={t} onClick={()=>openGuide(guideTopic,t)}>{t}</button>)}</div>
                  <div className="nlx-guide-feedback"><span>Was this helpful?</span>{["Yes","No"].map(v=><button key={v} aria-pressed={guideHelpful[`${guideTopic}:${guideArticle}`]===v} onClick={()=>setGuideHelpful(prev=>({...prev,[`${guideTopic}:${guideArticle}`]:v}))}>{v}</button>)}{guideHelpful[`${guideTopic}:${guideArticle}`]&&<small role="status">Thank you for your feedback.</small>}</div>
                </article>
              </div>
            </>:<>
              <h3>Start here</h3>
              <div className="nlx-guide-start">{GUIDE_START_CARDS.map(({title,description,action,icon:Icon,tone})=><button key={title} className={`nlx-guide-start-card ${tone}`} onClick={()=>openPopular(action)}><span className="nlx-guide-start-icon"><Icon size={18}/></span><strong>{title}</strong><span>{description}</span></button>)}</div>
              <h3>Browse by topic</h3>
              <div className="nlx-guide-cards">{GUIDE_TOPICS.map((topic,i)=>{const TopicIcon = GUIDE_TOPIC_ICONS[topic.name] ?? BookOpen; return <button key={topic.name} onClick={()=>openGuide(i,topic.tools[0])} style={{"--nlx-guide-accent": topic.color} as CSSProperties}><div className="nlx-guide-card-top"><span className="nlx-guide-card-icon"><TopicIcon size={18}/></span><small>{topic.tools.length} topics</small></div><strong>{topic.name}</strong><span>{topic.description}</span></button>;})}</div>
            </>}
            <div className="nlx-guide-support"><div><strong>Still stuck?</strong><p>Contact your institution’s support team for assistance.</p></div><button onClick={support}>Contact support</button></div>
          </div>
        </section>}
        <section hidden={tab==="User Guide"} className={`nlx-canvas-panel ${pageSettings.styleHover==="Yes"?"nlx-style-hover-enabled":""} ${mode === "Split" ? "nlx-split" : ""} ${splitHorizontal?"nlx-horizontal":""} ${markdownOpen||htmlOpen?"nlx-main-markdown":""}`}>
          <input hidden ref={markdownFile} type="file" accept=".md,.markdown" onChange={async e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";if(file)try{const source=await file.text();if(!editor!.isEmpty&&!markdownOpen&&!window.confirm("Replace existing content with Markdown?"))return;setHtmlOpen(false);setMarkdownOpen(true);setMode("Split");updateMarkdown(source);}catch{setMarkdownError("Unable to read file.");}}}/>
          <input hidden ref={htmlFile} type="file" accept=".html,.htm" onChange={async e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";if(!file)return;if(!editor.isEmpty&&!window.confirm("Replace current content with imported HTML?"))return;try{const source=await file.text();setMarkdownOpen(false);setHtmlOpen(true);setMode("Split");updateRichHtml(source);}catch{setNotice("Unable to read HTML file.");}}}/>
          {(htmlOpen||markdownOpen)&&mode!=="Preview"&&<div className="nlx-main-markdown-source"><textarea aria-label={htmlOpen?"HTML source":"Markdown source"} value={htmlOpen?htmlSource:markdownSource} onChange={e=>htmlOpen?updateRichHtml(e.target.value):updateMarkdown(e.target.value)} placeholder={htmlOpen?"<h1>Heading</h1>":"# Heading"} spellCheck={false}/>{!htmlOpen&&markdownError&&<p role="alert">{markdownError}</p>}</div>}
          <div ref={splitEditorHost} onDoubleClickCapture={e=>{const el=e.target instanceof Element?e.target.closest(".nlx-hf-edit-target"):null;if(el){const kind=el.getAttribute("data-kind")==="Footer"?"footer":"header";setContextLayout(false);setContextTarget({kind:"Header & Footer Design",type:kind,pos:0});}}} className={mode==="Split"?"nlx-split-editor-host":"nlx-editor-host"} hidden={mode==="Preview"||markdownOpen||htmlOpen} style={markdownOpen||htmlOpen?{display:"none"}:undefined}>
          <div className={`nlx-canvas ${pageSettings.styleHover==="Yes"?"nlx-style-hover":""} ${mode==="Split"?"nlx-split-edit-sheet":""} ${marks ? "nlx-show-marks" : ""} ${wrap ? "" : "nlx-no-wrap"}`} style={{ ...paperStyle,...contentStyle,...(mode === "Edit" ? { width: "100%", maxWidth: "none", backgroundColor:pageStyle.backgroundColor??"#eaeaea" } : mode==="Split"?{...splitPaperStyle,"--nlx-zoom":1}: {}) }} hidden={mode === "Preview"}>
            {watermark&&<div className="nlx-watermark" aria-hidden="true">{watermark}</div>}{(headerText||pageSettings["Header layout"])&&<EditableHeaderFooter text={headerText} title={title} number={1} layout={pageSettings["Header layout"]||"Centered"} kind="Header" onChange={setHeaderText}/>}{pageNumber==="Top"&&<div className="nlx-page-meta">1</div>}<EditorContent editor={editor}/>{(footerText||pageSettings["Footer layout"])&&<EditableHeaderFooter text={footerText} title={title} number={1} layout={pageSettings["Footer layout"]||"Centered"} kind="Footer" onChange={setFooterText}/>}{pageNumber==="Bottom"&&<div className="nlx-page-meta">1</div>}
          </div>
          </div>
          {preview&&htmlOpen&&<iframe className="nlx-rich-html-preview" title="Rich HTML5 preview" sandbox="" referrerPolicy="no-referrer" srcDoc={richHtmlPreview(htmlSource)}/>}
          {preview && !htmlOpen && (layout==="Page"?<PaginatedPreview html={safeHtml(editor.getHTML())} makePage={exportPage} width={paperWidth} height={paperHeight} settingsKey={JSON.stringify({paperStyle,watermark,headerText,footerText,pageNumber,paperColumns,accent:pageSettings.styleAccent,headerLayout:pageSettings["Header layout"],footerLayout:pageSettings["Footer layout"],title})} device={device} zoom={zoom} marks={marks} wrap={wrap} sharedScale={mode==="Split"?splitScale:undefined} onActivity={handleActivityClick}/>:<div className={`nlx-preview-stack ${mode==="Split"?"nlx-split-continuous-preview":""}`}>{[safeHtml(editor.getHTML())].map((html,i)=><div key={i} className={`nlx-canvas nlx-preview ${pageSettings.styleHover==="Yes"?"nlx-style-hover":""} ${marks ? "nlx-show-marks" : ""} ${wrap ? "" : "nlx-no-wrap"}`} style={{...paperStyle,...contentStyle,maxWidth:device==="Mobile"?Math.min(390,paperWidth):device==="Tablet"?Math.min(768,paperWidth):paperWidth,...(mode==="Split"?{...splitPaperStyle,"--nlx-zoom":1}:{}),...(layout==="Continuous"?{minHeight:0,"--nlx-content-height":"0px"}: {})} as CSSProperties}>{watermark&&<div className="nlx-watermark" aria-hidden="true">{watermark}</div>}<HeaderFooterContent text={headerText} title={title} number={1} layout={pageSettings["Header layout"]||"Centered"} kind="Header"/>{pageNumber==="Top"&&<div className="nlx-page-meta">{i+1}</div>}<div className="nlx-document" onClick={e=>{if(openDocumentHyperlink(e.target,e.currentTarget)){e.preventDefault();return;}const a=(e.target as Element).closest?.("a[data-nlxp-target]");if(a){const id=a.getAttribute("data-nlxp-target");const match=Array.from(e.currentTarget.querySelectorAll("[id]")).find(el=>el.id===id);if(match){e.preventDefault();match.scrollIntoView({block:"center"});}}handleActivityClick(e.target);}} dangerouslySetInnerHTML={{__html:html}}/><HeaderFooterContent text={footerText} title={title} number={1} layout={pageSettings["Footer layout"]||"Centered"} kind="Footer"/>{pageNumber==="Bottom"&&<div className="nlx-page-meta">{i+1}</div>}</div>)}</div>)}
          <style>{`@media print { @page { size: ${widthMm}mm ${heightMm}mm; margin: 0; } }`}</style>
          {showStats && <div className="nlx-stats"><FileText size={16}/> Words: {editor.getText().trim() ? editor.getText().trim().split(/\s+/).length : 0} · Characters: {editor.getText().length} · {zoom}%</div>}
        </section>
      </div>
    </div>
    {supportOpen&&<div className="nlx-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setSupportOpen(false);}}><form className="nlx-dialog nlx-support-dialog" role="dialog" aria-modal="true" aria-labelledby="nlx-support-title" onKeyDown={e=>{if(e.key==="Escape")setSupportOpen(false);}} onSubmit={e=>{e.preventDefault();void saveSupportDraft();}}>
      <div className="nlx-dialog-heading"><h2 id="nlx-support-title">Contact support</h2><Tool label="Close" action={()=>setSupportOpen(false)}><X/></Tool></div><p>Tell us what you need. Support delivery is not connected in this frontend.</p>
      <div className="nlx-support-field"><span id="nlx-support-topic-label">Topic</span><StyleSelect label="Topic" value={supportTopic} options={[...GUIDE_TOPICS.map(t=>t.name),"Something else"]} onChange={setSupportTopic}/></div>
      <label>What do you need help with?<textarea autoFocus required value={supportMessage} onChange={e=>setSupportMessage(e.target.value)} placeholder="Describe what you were trying to do"/></label>
      <label>Your email<input type="email" required value={supportEmail} onChange={e=>setSupportEmail(e.target.value)} placeholder="name@company.com"/></label>
      <label>Screenshot (optional)<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setSupportFile(e.target.files?.[0]??null)}/></label>
      {supportError&&<p role="alert" className="nlx-support-error">{supportError}</p>}
      <div className="nlx-dialog-actions"><button type="button" onClick={()=>setSupportOpen(false)}>Cancel</button><button type="submit" className="nlx-support-primary">Save request locally</button></div>
    </form></div>}
    {filePicker&&<div className="nlx-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setFilePicker(null);}}><div className="nlx-dialog nlx-file-picker" role="dialog" aria-modal="true" aria-label={filePicker.title}>
      <div className="nlx-dialog-heading"><h2>{filePicker.title}</h2><Tool label="Close" action={()=>setFilePicker(null)}><X/></Tool></div>
      {filePicker.menu?<div className="nlx-file-rows">{[{label:"Browse Templates",run:browseTemplates},{label:"Use Lesson Template",run:()=>chooseTemplate("Lesson Template")},{label:"Use TOC Template",run:()=>chooseTemplate("TOC Template")},{label:"Use Course Template",run:()=>chooseTemplate("Course Template")}].map(t=><button type="button" className="nlx-file-row" key={t.label} onClick={t.run}><FileText size={20}/><span>{t.label}</span><ChevronDown size={15}/></button>)}</div>:<>
      <label>Search<input autoFocus value={fileQuery} onChange={e=>setFileQuery(e.target.value)} placeholder="Search by name"/></label>
      <div className="nlx-file-picker-body"><div className="nlx-file-rows" aria-label="Available items">{filePicker.items.map((item,i)=>({item,i})).filter(({item})=>item.title.toLowerCase().includes(fileQuery.toLowerCase())).map(({item,i})=><button type="button" key={i} className="nlx-file-row" aria-pressed={filePicker.selected===i} onClick={()=>setFilePicker({...filePicker,selected:i})}><FileText size={20}/><span><strong>{item.title}</strong><small>{filePicker.action==="Restore"||filePicker.action==="Compare"?`Version ${filePicker.items.length-i} · ${i===0?"Most recent":"Earlier snapshot"}`:filePicker.action==="Use template"?"Editable template":"Saved document"}</small></span><span className="nlx-file-radio" aria-hidden="true">{filePicker.selected===i?"✓":""}</span></button>)}{!filePicker.items.some(item=>item.title.toLowerCase().includes(fileQuery.toLowerCase()))&&<p>No matching items in this browser.</p>}</div>
      <div className="nlx-file-preview"><h3>Preview</h3>{filePicker.items[filePicker.selected]?<div className="nlx-document" dangerouslySetInnerHTML={{__html:safeHtml(filePicker.items[filePicker.selected].html||"")}}/>:<p>Select an item to preview its content.</p>}</div></div>
      <div className="nlx-dialog-actions">{filePicker.manage&&<button type="button" className="nlx-tool nlx-text-tool" disabled={filePicker.selected<0} onClick={()=>{if(!window.confirm("Delete selected saved template?"))return;const items=filePicker.items.filter((_,i)=>i!==filePicker.selected);try{localStorage.setItem(storageKey+":templates",JSON.stringify(items));setFilePicker({...filePicker,items,selected:-1});}catch{setNotice("Unable to delete template.");}}}>Delete template</button>}{textTool("Cancel",()=>setFilePicker(null))}<button type="button" className="nlx-tool nlx-text-tool nlx-file-primary" disabled={filePicker.selected<0} onClick={applyFilePicker}>{filePicker.action}</button></div></>}
    </div></div>}
    {symbolsOpen&&<SymbolPicker onClose={()=>setSymbolsOpen(false)} onApply={v=>{chain().insertContent({type:"text",text:v}).run();setSymbolsOpen(false);}}/>}
    {smartArtOpen&&<SmartArtGallery onClose={()=>setSmartArtOpen(false)} onApply={(variant,rows)=>{try{if(!chain().insertContent({type:"nlxpSmartArt",attrs:{variant},content:[smartArtTable(rows)]}).run())throw new Error("Unable to insert SmartArt.");setSmartArtOpen(false);setMode("Edit");}catch(e){setNotice(e instanceof Error?e.message:"Unable to insert SmartArt.");}}}/>}
    {activityBuilder&&<ActivityBuilder key={activityBuilder.data.id} initial={activityBuilder.data} onApply={applyActivity} onClose={()=>setActivityBuilder(null)}/>}
    {crop&&<CropDialog src={crop.src} onClose={()=>setCrop(null)} onApply={src=>{const node=editor!.state.doc.nodeAt(crop.pos);if(node?.type.name!=="image"||node.attrs.src!==crop.src){setNotice("Select the image again.");setCrop(null);return;}editor!.view.dispatch(editor!.state.tr.setNodeMarkup(crop.pos,undefined,{...node.attrs,src,height:null}));setCrop(null);}}/>}
    {codeBuilder&&<div className="nlx-modal-backdrop"><div className="nlx-dialog nlx-insert-builder" role="dialog" aria-modal="true" aria-label="Code editor"><div className="nlx-dialog-heading"><h2>{codeBuilder.inline?"Inline code":"Code block"}</h2><Tool label="Close" action={()=>setCodeBuilder(null)}><X/></Tool></div>{!codeBuilder.inline&&<div className="nlx-form-select-field"><span>Language</span><StyleSelect label="Language" value={codeBuilder.language} options={[...new Set([codeBuilder.language,"plaintext","python","javascript","typescript","java","c","cpp","csharp","html","css","sql","bash","json","xml","r","go","rust","php","kotlin","swift","matlab"])]} onChange={language=>setCodeBuilder({...codeBuilder,language})}/></div>}<label>Code<textarea className="nlx-code-input" spellCheck={false} value={codeBuilder.text} onChange={e=>setCodeBuilder({...codeBuilder,text:e.target.value})}/></label><p>Code is displayed as learning content; it is not executed.</p><div className="nlx-dialog-actions">{textTool("Cancel",()=>setCodeBuilder(null))}{textTool("Apply",()=>{const c=codeBuilder;if(!c.text.trim()){setNotice("Enter code first.");return;}if(c.inline)chain().insertContent({type:"text",text:c.text,marks:[{type:"code"}]}).run();else if(c.edit){const {$from}=editor!.state.selection;if($from.parent.type.name!=="codeBlock"){setNotice("Select the code block again.");return;}chain().insertContentAt({from:$from.before(),to:$from.after()},{type:"codeBlock",attrs:{language:c.language},content:[{type:"text",text:c.text}]}).run();}else chain().insertContent({type:"codeBlock",attrs:{language:c.language},content:[{type:"text",text:c.text}]}).run();setCodeBuilder(null);})}</div></div></div>}
    {tocGallery&&<TocGallery initial={tocGallery.initial} onClose={()=>setTocGallery(null)} onApply={v=>{tocGallery.apply(v);setTocGallery(null);}}/>}
    {hfGallery&&<div className="nlx-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setHfGallery(null);}}><section className="nlx-dialog nlx-hf-gallery" role="dialog" aria-modal="true" aria-label={hfGallery.kind+" gallery"}>
      <div className="nlx-dialog-heading"><h2>{hfGallery.kind}</h2><Tool label="Close" action={()=>setHfGallery(null)}><X/></Tool></div>
      <div className="nlx-hf-body"><div className="nlx-hf-grid" role="group" aria-label="Layouts">{HF_LAYOUTS.map(layout=><button type="button" key={layout} className="nlx-hf-card" aria-pressed={hfGallery.layout===layout} onClick={()=>setHfGallery(old=>old?{...old,layout,text:old.layout===layout?old.text:hfSample(layout,old.kind)}:old)}><div className="nlx-hf-mini" aria-hidden="true">{hfGallery.kind==="Header"&&<HeaderFooterContent text={hfSample(layout,"Header")} title="Document title" number={1} layout={layout} kind="Header"/>}<div className="nlx-hf-lines"><i/><i/><i/></div>{hfGallery.kind==="Footer"&&<HeaderFooterContent text={hfSample(layout,"Footer")} title="Document title" number={1} layout={layout} kind="Footer"/>}</div><span>{layout}</span></button>)}</div>
      <div className="nlx-hf-detail"><h3>Preview</h3><div className="nlx-hf-sheet">{hfGallery.kind==="Header"&&<HeaderFooterContent text={hfGallery.text} title={title} number={1} layout={hfGallery.layout} kind="Header"/>}<div className="nlx-hf-lines"><i/><i/><i/><i/><i/></div>{hfGallery.kind==="Footer"&&<HeaderFooterContent text={hfGallery.text} title={title} number={1} layout={hfGallery.layout} kind="Footer"/>}</div><label>Content<input value={hfGallery.text} onChange={e=>setHfGallery(old=>old?{...old,text:e.target.value}:old)} placeholder="Enter text"/></label></div></div>
      <div className="nlx-dialog-actions"><button type="button" className="nlx-tool nlx-text-tool" onClick={()=>{const {kind,layout,text}=hfGallery;(kind==="Header"?setHeaderText:setFooterText)(text);setPageSettings(old=>({...old,[kind+" layout"]:layout}));setHfGallery(null);setNotice(kind+" updated.");}}>Apply</button></div>
    </section></div>}
    {aiDialog&&<div className="nlx-modal-backdrop" onKeyDown={e=>{if(e.key==="Escape"){e.stopPropagation();closeAI();}}}><section className="nlx-dialog nlx-ai-dialog" role="dialog" aria-modal="true" aria-label="AI Hub"><div className="nlx-dialog-heading"><h2>{aiDialog.group} — {aiDialog.option}</h2><Tool label="Close" action={closeAI}><X/></Tool></div>
      {!aiDialog.resultOnly?<><label>Topic or source content<textarea autoFocus value={aiDialog.context} maxLength={30000} onChange={e=>setAIDialog(v=>v?{...v,context:e.target.value}:v)} disabled={aiBusy}/></label><label>Instructions (optional)<textarea placeholder="Specify the desired output, level, number of questions or other details" value={aiDialog.instruction} maxLength={4000} onChange={e=>setAIDialog(v=>v?{...v,instruction:e.target.value}:v)} disabled={aiBusy}/></label><div className="nlx-ai-settings"><label>Output language<input value={aiDialog.language} onChange={e=>setAIDialog(v=>v?{...v,language:e.target.value}:v)} disabled={aiBusy}/></label><label>Audience<input value={aiDialog.audience} onChange={e=>setAIDialog(v=>v?{...v,audience:e.target.value}:v)} disabled={aiBusy}/></label></div>{aiDialog.group==="Access"&&aiDialog.option==="Alt Text"&&<label>Image (PNG, JPEG or WebP, up to 2 MB)<input type="file" accept="image/png,image/jpeg,image/webp" disabled={aiBusy} onChange={e=>{const file=e.target.files?.[0];if(!file)return;if(file.size>2000000||!/^image\/(png|jpeg|webp)$/.test(file.type)){setAIError("Choose a supported image smaller than 2 MB.");return;}const reader=new FileReader();reader.onload=()=>setAIDialog(v=>v?{...v,image:String(reader.result)}:v);reader.readAsDataURL(file);}}/>{aiDialog.image&&<img className="nlx-ai-image" src={aiDialog.image} alt="Image for AI description"/>}</label>}<p>The built-in service sends the content shown above and any attached image. A connected custom AI service may also receive the full document. Review confidential content before generating.</p></>:<><label>Review and edit generated output<textarea className="nlx-ai-output" value={aiOutput} onChange={e=>setAIOutput(e.target.value)}/></label><p>Review facts, citations and answers before inserting. Code testing provides suggested tests, not execution.</p></>}
      {aiError&&<p role="alert" className="nlx-support-error">{aiError}</p>}{aiBusy&&<p role="status">Generating AI content…</p>}<div className="nlx-dialog-actions"><Tool label={aiBusy?"Cancel request":"Close"} className="nlx-text-tool" action={closeAI}>{aiBusy?"Cancel request":"Close"}</Tool>{aiDialog.resultOnly?<>{aiDialog.group!=="Apply"&&<Tool label="Back to prompt" className="nlx-text-tool" action={()=>setAIDialog(v=>v?{...v,resultOnly:false}:v)}>Back to prompt</Tool>}<Tool label="Copy output" className="nlx-text-tool" action={()=>void navigator.clipboard.writeText(aiOutput).then(()=>setNotice("AI output copied.")).catch(()=>setAIError("Clipboard unavailable."))}>Copy</Tool><Tool label="Replace" className="nlx-text-tool" disabled={!aiOutput.trim()} action={()=>void applyAI(true)}>Replace</Tool><Tool label="Insert" className="nlx-text-tool nlx-dialog-primary" disabled={!aiOutput.trim()} action={()=>void applyAI(false)}>Insert</Tool></>:<Tool label="Generate" className="nlx-text-tool nlx-dialog-primary" disabled={aiBusy} action={()=>void generateAI()}>{aiBusy?"Generating…":"Generate"}</Tool>}</div></section></div>}
    {styleForm&&<div className="nlx-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setStyleForm(null);}}><form className={`nlx-dialog nlx-style-form ${(tab==="Source"||tab==="Test")?"nlx-source-form":""} ${styleForm.fields.length===1?"nlx-style-single":""} ${styleForm.fields.length>4?"nlx-style-multi":""}`} role="dialog" aria-modal="true" aria-label={styleForm.title} onSubmit={e=>{e.preventDefault();if(productUploadPending.current){setStyleError("Wait for the product image to finish loading.");return;}const current=styleForm;setStyleForm(old=>old===current?null:old);try{current.apply(current.values);}catch(err){setStyleForm(current);setStyleError(err instanceof Error?err.message:"Unable to apply style.");}}}><div className="nlx-dialog-heading"><h2>{styleForm.title}</h2><Tool label="Close" action={()=>setStyleForm(null)}><X/></Tool></div><div className="nlx-style-fields">{styleForm.fields.filter(f=>f.key!=="newName"||styleForm.values.action==="Rename").map(f=><div className="nlx-style-field" key={f.key}>{f.type==="select"?<><span className="nlx-style-field-label">{f.label}</span><StyleSelect label={f.label} value={styleForm.values[f.key]??""} options={f.options??[]} onChange={value=>setStyleForm(old=>old?{...old,values:{...old.values,[f.key]:value}}:old)}/></>:f.type==="color"?<><span className="nlx-style-field-label">{f.label}</span><NeuroColor label={f.label} value={styleForm.values[f.key]??""} onColor={value=>{const next={...styleForm,values:{...styleForm.values,[f.key]:value}};if(styleForm.fields.length===1){try{next.apply(next.values);setStyleForm(null);}catch(err){setStyleForm(next);setStyleError(err instanceof Error?err.message:"Unable to apply colour.");}}else setStyleForm(next);}}/></>:<label>{f.label}<input type={f.type||"text"} min={f.min} max={f.max} step={f.type==="number"?"any":undefined} required={styleForm.title.includes("Product Card")?["name","description"].includes(f.key):f.key!=="newName"&&f.key!=="display"&&!(["Page","Source","Test","View","AI Hub","User Guide","Insert"].includes(tab)&&["text","year","url","message"].includes(f.key))} value={styleForm.values[f.key]??""} onChange={e=>setStyleForm(old=>old?{...old,values:{...old.values,[f.key]:e.target.value}}:old)}/></label>}{styleForm.title.includes("Product Card")&&f.key==="image"&&<><label>Upload product image<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;if(!["image/png","image/jpeg","image/webp","image/gif"].includes(file.type)||file.size>5*1024*1024){setStyleError("Choose a PNG, JPG, WebP or GIF image up to 5 MB.");return;}if(productUploadPending.current)return;productUploadPending.current=true;setProductUploading(true);let objectUrl="";try{objectUrl=URL.createObjectURL(file);const img=new window.Image();img.src=objectUrl;await img.decode();const scale=Math.min(1,800/Math.max(img.width,img.height));const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));const ctx=canvas.getContext("2d");if(!ctx)throw Error();ctx.drawImage(img,0,0,canvas.width,canvas.height);const value=canvas.toDataURL("image/png");if(!productImage(value))throw Error("Invalid image data");setStyleForm(old=>old&&old.title===styleForm.title?{...old,values:{...old.values,image:value}}:old);setStyleError("");}catch{setStyleError("Unable to read image.");}finally{if(objectUrl)URL.revokeObjectURL(objectUrl);productUploadPending.current=false;setProductUploading(false);}}} disabled={productUploading}/></label>{productUploading&&<p role="status">Preparing product image…</p>}{productImage(styleForm.values.image||"")&&<img src={productImage(styleForm.values.image)} referrerPolicy="no-referrer" alt="Product image preview" style={{maxWidth:"100%",maxHeight:120,objectFit:"contain"}} onError={()=>setStyleError("Image could not load. Upload a local image instead.")}/>}</>}</div>)}</div>{styleForm.preview&&(()=>{const preset=styleForm.preview(styleForm.values);return preset?<div className="nlx-style-preset-preview" style={{backgroundColor:"#fff",color:"#374151",...preset.style}}><strong style={{color:preset.accent}}>{preset.name}</strong><p>Sample heading and learning content</p>{preset.watermark&&<small>{preset.watermark}</small>}</div>:null;})()}{styleForm.documentPreview&&<div className="nlx-signature-preview"><strong>Preview</strong><div className="nlx-document" dangerouslySetInnerHTML={{__html:safeHtml(styleForm.documentPreview(styleForm.values))}}/></div>}{styleError&&<p role="alert" className="nlx-support-error">{styleError}</p>}<div className="nlx-dialog-actions"><Tool label="Cancel" className="nlx-text-tool" action={()=>setStyleForm(null)}>Cancel</Tool><button type="submit" disabled={productUploading} className="nlx-tool nlx-text-tool nlx-dialog-primary">{styleForm.applyLabel||"Apply"}</button></div></form></div>}
    {actionDialog?.inputKind&&<div className="nlx-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setActionDialog(null);}}><form className={`nlx-dialog${actionDialog.inputKind?" nlx-resource-dialog":""}`} role="dialog" aria-modal="true" aria-label={actionDialog.title} onSubmit={e=>{e.preventDefault();const d=actionDialog;const v=d.inputKind?d.value.trim():d.value;if(d.inputKind==="url"&&!validHttp(v)){setNotice("Enter a valid HTTP(S) URL.");return;}if(d.inputKind==="email"&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)){setNotice("Enter a valid email address.");return;}if(d.title==="Insert Audio"&&mediaEmbed(v)){setNotice("Choose Video for YouTube or Vimeo.");return;}setActionDialog(null);d.apply(v);}}><div className="nlx-dialog-heading"><h2>{actionDialog.title}</h2><Tool label="Close" action={()=>setActionDialog(null)}><X/></Tool></div><label>{actionDialog.label}{actionDialog.inputKind?<input autoFocus required type={actionDialog.inputKind} placeholder={actionDialog.inputKind==="url"?"https://":"name@example.com"} value={actionDialog.value} onChange={e=>setActionDialog({...actionDialog,value:e.target.value})}/>:<textarea autoFocus value={actionDialog.value} onChange={e=>setActionDialog({...actionDialog,value:e.target.value})}/>}</label><div className="nlx-dialog-actions">{textTool("Cancel",()=>setActionDialog(null))}<button type="submit" className="nlx-tool nlx-text-tool nlx-dialog-primary">{actionDialog.inputKind&&actionDialog.title.startsWith("Insert ")?"Insert":"Apply"}</button></div></form></div>}
    {actionDialog&&!actionDialog.inputKind&&<div className="nlx-modal-backdrop" onMouseDown={e=>{if(["Page","Source","Test","View","AI Hub","User Guide"].includes(tab)&&e.target===e.currentTarget)setActionDialog(null);}}><div className="nlx-dialog nlx-action-text-dialog" role="dialog" aria-modal="true" aria-label={actionDialog.title}><div className="nlx-dialog-heading"><h2>{actionDialog.title}</h2><Tool label="Close" action={()=>setActionDialog(null)}><X/></Tool></div><label>{actionDialog.label}{["Page","Source","Test","View","AI Hub","User Guide"].includes(tab)&&/number|caption|language|year|order|margin|dimension/i.test(actionDialog.label)&&!/comment|paste/i.test(actionDialog.label)?<input autoFocus value={actionDialog.value} onChange={e=>setActionDialog({...actionDialog,value:e.target.value})}/>:<textarea autoFocus value={actionDialog.value} onChange={e=>setActionDialog({...actionDialog,value:e.target.value})}/>}</label><div className="nlx-dialog-actions">{textTool("Cancel",()=>setActionDialog(null))}{textTool("Apply",()=>{const d=actionDialog;setActionDialog(null);d.apply(d.value);})}</div></div></div>}
    {mapDialog&&<MapDialog initial={mapDialog.config} readOnly={mapDialog.view} onClose={()=>setMapDialog(null)} onSave={config=>{if(!editor)return;const attrs={config:JSON.stringify(config)};if(mapDialog.pos!==undefined){const node=editor.state.doc.nodeAt(mapDialog.pos);if(node?.type.name!=="nlxpDynamicMap"){setNotice("Map no longer exists.");setMapDialog(null);return;}editor.view.dispatch(editor.state.tr.setNodeMarkup(mapDialog.pos,undefined,attrs));}else editor.chain().focus().insertContent({type:"nlxpDynamicMap",attrs}).run();setMapDialog(null);}}/>}
    {infoPanel&&<div className="nlx-modal-backdrop"><div className={`nlx-dialog ${tab==="Test"?"nlx-test-report":""}`} role="dialog" aria-modal="true"><div className="nlx-dialog-heading"><h2>{infoPanel.title}</h2><Tool label="Close" action={()=>setInfoPanel(null)}><X/></Tool></div>{infoPanel.lines.map((line,i)=><p key={i}>{line}</p>)}<div className="nlx-dialog-actions">{textTool("Close",()=>setInfoPanel(null))}</div></div></div>}
    {notice && <div className="nlx-notice" role="status"><span>{notice}</span><button type="button" aria-label="Dismiss message" onClick={() => setNotice("")}><X size={17}/></button></div>}
    {findOpen && <div className="nlx-modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setFindOpen(false); }}><div className="nlx-dialog" role="dialog" aria-modal="true" aria-label="Find and Replace"><div className="nlx-dialog-heading"><h2>Find and Replace</h2><Tool label="Close" action={() => setFindOpen(false)}><X/></Tool></div><label>Find<input autoFocus value={findText} onChange={e => { setFindText(e.target.value); setMatchIndex(-1); setFindStatus(""); }}/></label><label>Replace with<input value={replaceText} onChange={e => setReplaceText(e.target.value)}/></label><label className="nlx-check"><input type="checkbox" checked={matchCase} onChange={e => { setMatchCase(e.target.checked); setMatchIndex(-1); }}/> Match case</label><label className="nlx-check"><input type="checkbox" checked={wholeWords} onChange={e=>{setWholeWords(e.target.checked);setMatchIndex(-1);}}/> Whole words</label><label className="nlx-check"><input type="checkbox" disabled={!searchRange.current} checked={searchSelection} onChange={e=>{setSearchSelection(e.target.checked);setMatchIndex(-1);}}/> Search selection</label><p role="status">{findStatus}</p><div className="nlx-dialog-actions">{textTool("Find Next", findNext)}{textTool("Replace", () => replace(false))}{textTool("Replace All", () => replace(true))}</div></div></div>}
    {dialog && <div className="nlx-modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setDialog(null); }}><div className="nlx-dialog nlx-resource-dialog" role="dialog" aria-modal="true" aria-label={`Insert ${dialog}`}><div className="nlx-dialog-heading"><h2>Insert {dialog === "link" ? "Link" : "Image"}</h2><Tool label="Close" action={() => setDialog(null)}><X/></Tool></div><label>URL<input autoFocus type="url" placeholder="https://" value={url} onChange={e => setUrl(e.target.value)} onKeyDown={e => { if (e.key === "Enter") insertUrl(); }}/></label><div className="nlx-dialog-actions">{textTool("Cancel", () => setDialog(null))}{textTool("Insert", insertUrl)}</div></div></div>}
  </div>;
}
