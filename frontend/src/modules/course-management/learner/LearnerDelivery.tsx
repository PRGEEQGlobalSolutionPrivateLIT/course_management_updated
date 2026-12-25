'use client';
import {useEffect,useState,useRef,type CSSProperties,type ReactNode,type RefObject} from 'react';
import type JSZip from 'jszip';
import renderStyles from '../create-course/CreateCourse.module.css';
import {hasProductCards,productReviewHtml} from '../../content-management/text-editor/ProductCard';
import {DocumentMaps} from '../../content-management/text-editor/DynamicMap';
import {useRouter,useSearchParams} from 'next/navigation';
import Header from '../components/Header';
import Sidebar from '../components/Sidebar';
import {readSession,isLearner,isAcademicTenant,resolveLearnerAccount} from '../config/access';
import {load,save,subscribeFoundation,type Data,type RecordRow} from '../../foundation/store';
import {hydrateLearningDocuments,readDocument,readPdf} from '../create-course/learningDocument';
import {resolveCompletionRule,resolveCompletionThreshold,isManualCompletion,completionRuleError} from '../create-course/content';
import ScormReview from '../create-course/ScormReview';
import {isLearningPackage} from '../create-course/scormPackage';
import shell from '../../foundation/Foundation.module.css';
import s from './LearnerDelivery.module.css';
import {eligibleLearners,liveRegistration,prerequisiteOK} from '../offerings/learnerAllocation';
const menus=['Learning Dashboard','My Courses','Course Catalogue','Learning Schedule','Learning History','My Performance'];
type Topic={config?:string;id:string;title:string;type:string;required?:string;completion?:string;completionThreshold?:string;document?:string;fileKey?:string;file?:string;source?:string;description?:string};
type Group={id:string;title:string;lessons:{id:string;title:string;topics:Topic[]}[]};
type Progress={done:string[];last:string;notes:Record<string,string>;bookmarks?:string[];seconds?:number;lastActivity?:string;rating?:number;review?:string;ratedAt?:string};
const empty=():Progress=>({done:[],last:'',notes:{}});
function groups(c:RecordRow):Group[]{try{const a=JSON.parse(c.structure||'[]');return Array.isArray(a)?a:[]}catch{return []}}
// Saved hierarchy labels are display-only; preserve the original topic IDs and sequence.
function structureLabel(c:RecordRow,level:'chapter'|'lesson'|'topic'){
 const depth=Math.max(1,Math.min(4,Math.trunc(Number(c.structureCustomDepth)||3)));
 const index=level==='chapter'?(depth===4?2:1):level==='lesson'?(depth===4?3:2):depth;
 return c['structureLevel'+index]?.trim()||({chapter:'Unit',lesson:'Lesson',topic:'Topic'}[level]);
}
const topics=(c:RecordRow)=>groups(c).flatMap(g=>(g.lessons||[]).flatMap(l=>l.topics||[]));
const required=(t:Topic)=>!['no','false','optional','0'].includes(String(t.required??'').toLowerCase());
const completionSettings=(t:Topic)=>({type:t.type,completion:t.completion||'',completionThreshold:t.completionThreshold});
const manual=(t:Topic)=>isManualCompletion(completionSettings(t));
function validLearningUrl(value:string){try{const parsed=new URL(value.trim());return ["http:","https:"].includes(parsed.protocol)&&!parsed.username&&!parsed.password}catch{return false}}
function richHtmlPreview(source:string){return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src https: data:; media-src https: data:; font-src data:; base-uri 'none'; form-action 'none'; frame-src 'none'"><style>body{margin:24px;font:16px/1.6 Segoe UI,Arial,sans-serif;overflow-wrap:anywhere}img,video{max-width:100%}</style></head><body>${source}</body></html>`;}
function WordReview({file}:{file:File}){const host=useRef<HTMLDivElement>(null);const [error,E]=useState('');const [busy,B]=useState(true);useEffect(()=>{let active=true;const target=host.current;if(!target)return;E('');B(true);target.replaceChildren();const shadow=target.shadowRoot||target.attachShadow({mode:'open'});shadow.replaceChildren();const body=document.createElement('div');const styles=document.createElement('div');shadow.append(styles,body);void (async()=>{try{const {renderAsync}=await import('docx-preview');await renderAsync(await file.arrayBuffer(),body,styles,{inWrapper:true,breakPages:true,ignoreWidth:false,ignoreHeight:false,ignoreFonts:false,renderHeaders:true,renderFooters:true,renderFootnotes:true,renderEndnotes:true,useBase64URL:true,renderAltChunks:false});}catch{if(active)E('Unable to render this Word document. Download or replace the original file.');}finally{if(active)B(false)}})();return()=>{active=false;shadow.replaceChildren()}},[file]);return <>{busy&&<p role="status">Preparing formatted Word preview…</p>}{error&&<p role="alert">{error}</p>}<div ref={host} style={{width:'100%',overflow:'auto',maxHeight:'65vh'}}/></>}
// Step 4 content review — local viewers, shared with the existing PDF/DOCX review modal.
/* Read-only, local Office previews. No uploaded file is sent to an external service. */
const children = (node: Element | undefined | null, tag: string): Element[] =>
  node ? Array.from(node.children).filter(child => child.localName === tag) : [];
const child = (node: Element | undefined | null, tag: string) => children(node, tag)[0];
const descendants = (node: Document | Element | undefined | null, tag: string): Element[] =>
  node ? Array.from(node.getElementsByTagNameNS('*', tag)) : [];
const first = (node: Document | Element | undefined | null, tag: string) => descendants(node, tag)[0];
const num = (value: string | null | undefined, fallback = 0) => {
  const n = value == null || value === '' ? NaN : Number(value);
  return Number.isFinite(n) ? n : fallback;
};
const relId = (element: Element, name = 'id') =>
  element.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', name)
  || element.getAttributeNS('http://purl.oclc.org/ooxml/officeDocument/relationships', name)
  || element.getAttribute('r:' + name) || '';
const XML_LIMIT = 18 * 1024 * 1024;

async function xml(zip: JSZip, path: string): Promise<Document> {
  const entry = zip.file(path);
  if (!entry) throw Error('Missing document part');
  const value = await entry.async('string');
  if (value.length > XML_LIMIT || /<!DOCTYPE/i.test(value)) throw Error('Unsupported document part');
  const parsed = new DOMParser().parseFromString(value, 'application/xml');
  if (parsed.getElementsByTagName('parsererror').length) throw Error('Invalid document XML');
  return parsed;
}
function insidePath(base: string, target: string) {
  const parts: string[] = [];
  const absolute = target.startsWith('/') ? target.slice(1) : base.slice(0, base.lastIndexOf('/') + 1) + target;
  for (const piece of absolute.split('/')) {
    if (!piece || piece === '.') continue;
    if (piece === '..') { if (!parts.length) return ''; parts.pop(); }
    else parts.push(piece);
  }
  return parts.join('/');
}
async function relationships(zip: JSZip, path: string) {
  const base = path.slice(0, path.lastIndexOf('/') + 1);
  const name = path.slice(base.length);
  const result = new Map<string, {path: string; type: string}>();
  const relPath = base + '_rels/' + name + '.rels';
  if (!zip.file(relPath)) return result;
  for (const rel of descendants(await xml(zip, relPath), 'Relationship')) {
    if (rel.getAttribute('TargetMode') === 'External') continue;
    const target = rel.getAttribute('Target') || '';
    if (/^[a-z][a-z\d+.-]*:/i.test(target)) continue;
    const destination = insidePath(path, target);
    if (destination) result.set(rel.getAttribute('Id') || '', {path: destination, type: rel.getAttribute('Type') || ''});
  }
  return result;
}
async function openArchive(file: File) {
  const {default: Zip} = await import('jszip');
  return Zip.loadAsync(await file.arrayBuffer());
}
function relatedPath(rel: Map<string, {path: string; type: string}>, type: string) {
  return Array.from(rel.values()).find(v => v.type.endsWith('/' + type))?.path;
}
const message = 'Unable to render this file. Use Download file to open the original.';

type SheetRef = {name: string; path: string};
type Cell = {value: string; formula?: string; style?: number};
type CellStyle = {font?: CSSProperties; fill?: string; align?: CSSProperties['textAlign']; format?: string; wrap?: boolean};
type GridData = {cells: Map<string, Cell>; rows: number; cols: number; styles: CellStyle[]; merges: {r: number; c: number; r2: number; c2: number}[]; clipped: boolean; columnWidths?: Map<number,number>};
type Workbook = {zip?: JSZip; sheets: SheetRef[]; strings: string[]; styles: CellStyle[]; csv?: GridData; date1904?: boolean};
const GRID_ROWS = 10000, GRID_COLS = 256, ROW_PAGE = 80, COL_PAGE = 24;
const textValue = (node: Element | undefined) => descendants(node, 't').map(n => n.textContent || '').join('');
const colorHex = (value?: string | null) => value && /^(?:[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value) ? '#' + value.slice(-6) : undefined;
function colName(index: number) {
  let output = '';
  for (let i = index; i > 0; i = Math.floor((i - 1) / 26)) output = String.fromCharCode(65 + (i - 1) % 26) + output;
  return output;
}
function address(value: string) {
  const match = /^\$?([A-Z]{1,3})\$?(\d+)$/i.exec(value);
  if (!match) return null;
  let c = 0;
  for (const ch of match[1].toUpperCase()) c = c * 26 + ch.charCodeAt(0) - 64;
  return {r: Number(match[2]), c};
}
function parseCSV(input: string): GridData {
  input = input.replace(/^\uFEFF/, '');
  const cells = new Map<string, Cell>();
  let field = '', r = 1, c = 1, rows = 1, cols = 1, quoted = false, clipped = false;
  const commit = () => {
    if (r <= GRID_ROWS && c <= GRID_COLS) {
      if (field !== '') cells.set(r + ':' + c, {value: field});
      rows = Math.max(rows, r); cols = Math.max(cols, c);
    } else clipped = true;
    field = ''; c++;
  };
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '"') {
      if (quoted && input[i + 1] === '"') {field += '"'; i++;}
      else if (quoted || field === '') quoted = !quoted;
      else field += ch;
    } else if (!quoted && ch === ',') commit();
    else if (!quoted && (ch === '\r' || ch === '\n')) {
      commit(); if (ch === '\r' && input[i + 1] === '\n') i++;
      r++; c = 1;
      if (r > GRID_ROWS && i < input.length - 1) {clipped = true; break;}
    } else field += ch;
  }
  if (field || c > 1 || !/[\r\n]$/.test(input)) commit();
  return {cells, rows, cols, styles: [], merges: [], clipped};
}
async function sheetStyles(zip: JSZip, path: string | undefined): Promise<CellStyle[]> {
  if (!path || !zip.file(path)) return [];
  const root = (await xml(zip, path)).documentElement;
  const fonts = children(child(root, 'fonts'), 'font');
  const fills = children(child(root, 'fills'), 'fill');
  const custom = new Map(children(child(root, 'numFmts'), 'numFmt').map(n => [n.getAttribute('numFmtId'), n.getAttribute('formatCode') || '']));
  const builtins: Record<string, string> = {'9':'0%', '10':'0.00%', '14':'m/d/yy', '15':'d-mmm-yy', '16':'d-mmm', '17':'mmm-yy', '22':'m/d/yy h:mm', '2':'0.00', '4':'#,##0.00'};
  return children(child(root, 'cellXfs'), 'xf').map(xf => {
    const font = fonts[num(xf.getAttribute('fontId'))], fill = fills[num(xf.getAttribute('fillId'))];
    const pattern = child(fill, 'patternFill'), alignment = child(xf, 'alignment'), h = alignment?.getAttribute('horizontal');
    return {
      font: font ? {fontWeight: child(font, 'b') ? 700 : undefined, fontStyle: child(font, 'i') ? 'italic' : undefined, color: colorHex(child(font, 'color')?.getAttribute('rgb'))} : undefined,
      fill: pattern?.getAttribute('patternType') === 'solid' ? colorHex(child(pattern, 'fgColor')?.getAttribute('rgb')) : undefined,
      align: h === 'left' || h === 'center' || h === 'right' ? h : undefined,
      wrap: alignment?.getAttribute('wrapText') === '1',
      format: custom.get(xf.getAttribute('numFmtId')) || builtins[xf.getAttribute('numFmtId') || ''],
    };
  });
}
async function readWorkbook(file: File): Promise<Workbook> {
  if (/\.csv$/i.test(file.name)) return {sheets: [{name: 'CSV', path: ''}], strings: [], styles: [], csv: parseCSV(await file.text())};
  const zip = await openArchive(file), path = 'xl/workbook.xml';
  const doc = await xml(zip, path), rel = await relationships(zip, path);
  const sheets = descendants(doc, 'sheet').flatMap((el, i) => {
    const target = rel.get(relId(el));
    return target && target.type.endsWith('/worksheet') ? [{name: el.getAttribute('name') || 'Sheet ' + (i + 1), path: target.path}] : [];
  });
  if (!sheets.length) throw Error('No worksheets');
  const sharedPath = relatedPath(rel, 'sharedStrings');
  const strings = sharedPath && zip.file(sharedPath) ? descendants(await xml(zip, sharedPath), 'si').map(textValue) : [];
  const date1904 = ['1', 'true'].includes(first(doc, 'workbookPr')?.getAttribute('date1904') || '');
  return {zip, sheets, strings, styles: await sheetStyles(zip, relatedPath(rel, 'styles')), date1904};
}
function formatCell(raw: string, format: string | undefined, date1904?: boolean) {
  if (!format || !raw || !Number.isFinite(Number(raw))) return raw;
  const n = Number(raw);
  const code = format.replace(/"[^"]*"|\\./g, '').toLowerCase();
  if (code.includes('%')) return (n * 100).toFixed(code.includes('.00') ? 2 : 0) + '%';
  if (/[yd]/.test(code) && n >= 0 && n <= 2958465) {
    if (!date1904 && n === 60) return '29 Feb 1900';
    const base = Date.UTC(date1904 ? 1904 : 1899, date1904 ? 0 : 11, date1904 ? 1 : 31);
    const date = new Date(base + (n - (!date1904 && n > 60 ? 1 : 0)) * 86400000);
    if (!Number.isNaN(date.getTime())) return date.toLocaleDateString('en-GB', {timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric'}) + (code.includes('h:') ? ' ' + date.toISOString().slice(11,16) : '');
  }
  if (/^#?,?##?0(?:\.0+)?$|^0\.0+$/.test(code)) {
    const digits = code.split('.')[1]?.length || 0;
    return n.toLocaleString('en-US', {useGrouping: code.includes(','), minimumFractionDigits: Math.min(10,digits), maximumFractionDigits: Math.min(10,digits)});
  }
  return raw;
}
async function readSheet(book: Workbook, index: number): Promise<GridData> {
  if (book.csv) return book.csv;
  const doc = await xml(book.zip!, book.sheets[index].path);
  let rows = 1, cols = 1, clipped = false;
  const cells = new Map<string, Cell>();
  let fallbackRow = 0;
  for (const row of descendants(doc, 'row')) {
    fallbackRow = num(row.getAttribute('r'), fallbackRow + 1);
    let fallbackCol = 0;
    for (const el of children(row, 'c')) {
      const point = address(el.getAttribute('r') || '') || {r: fallbackRow, c: fallbackCol + 1};
      fallbackCol = point.c;
      if (point.r < 1 || point.c < 1 || point.r > GRID_ROWS || point.c > GRID_COLS) {clipped = true; continue;}
      rows = Math.max(rows, point.r); cols = Math.max(cols, point.c);
      const raw = child(el, 'v')?.textContent || '', type = el.getAttribute('t'), formula = child(el, 'f')?.textContent || undefined, style = num(el.getAttribute('s'), -1);
      const value = type === 's' ? book.strings[Number(raw)] ?? raw : type === 'inlineStr' ? textValue(child(el, 'is')) : type === 'b' ? (raw === '1' ? 'TRUE' : 'FALSE') : type && type !== 'n' ? raw : formatCell(raw, book.styles[style]?.format, book.date1904);
      cells.set(point.r + ':' + point.c, {value: value || (formula && !raw ? '=' + formula : ''), formula, style});
    }
  }
  const merges: GridData['merges'] = [];
  for (const merge of descendants(doc, 'mergeCell')) {
    const [start, end] = (merge.getAttribute('ref') || '').split(':');
    const a = address(start || ''), b = address(end || '');
    if (!a || !b || a.r > GRID_ROWS || a.c > GRID_COLS || b.r < a.r || b.c < a.c) continue;
    if (b.r > GRID_ROWS || b.c > GRID_COLS) clipped = true;
    const r2 = Math.min(b.r, GRID_ROWS), c2 = Math.min(b.c, GRID_COLS);
    merges.push({r: a.r, c: a.c, r2, c2}); rows = Math.max(rows, r2); cols = Math.max(cols, c2);
  }
  const columnWidths = new Map<number,number>();
  for (const col of descendants(doc, 'col')) {
    const lo = Math.max(1, Math.floor(num(col.getAttribute('min'),1)));
    const hi = Math.min(GRID_COLS, Math.floor(num(col.getAttribute('max'),lo)));
    const width = num(col.getAttribute('width'));
    if (width > 0) for(let c=lo;c<=hi;c++) columnWidths.set(c,Math.max(96,Math.min(360,Math.round(width*7+12))));
  }
  return {cells, rows, cols, styles: book.styles, merges, clipped, columnWidths};
}

function SpreadsheetReview({file}: {file: File}) {
  const [book, setBook] = useState<Workbook | null>(null), [sheet, setSheet] = useState(0), [grid, setGrid] = useState<GridData | null>(null);
  const [rowPage, setRowPage] = useState(0), [colPage, setColPage] = useState(0), [error, setError] = useState('');
  useEffect(() => {
    let active = true; setBook(null); setGrid(null); setError(''); setSheet(0); setRowPage(0); setColPage(0);
    readWorkbook(file).then(value => {if (active) setBook(value);}).catch(() => {if (active) setError(message);});
    return () => {active = false;};
  }, [file]);
  useEffect(() => {
    if (!book) return;
    let active = true; setGrid(null); setError(''); setRowPage(0); setColPage(0);
    readSheet(book, sheet).then(value => {if (active) setGrid(value);}).catch(() => {if (active) setError(message);});
    return () => {active = false;};
  }, [book, sheet]);
  const startRow = rowPage * ROW_PAGE + 1, startCol = colPage * COL_PAGE + 1;
  const endRow = grid ? Math.min(startRow + ROW_PAGE - 1, grid.rows) : 0;
  const endCol = grid ? Math.min(startCol + COL_PAGE - 1, grid.cols) : 0;
  const visibleRows = grid ? Array.from({length: Math.max(0, endRow - startRow + 1)}, (_, i) => startRow + i) : [];
  const visibleCols = grid ? Array.from({length: Math.max(0, endCol - startCol + 1)}, (_, i) => startCol + i) : [];
  // Clip merged ranges at page boundaries, without hiding the original cell value.
  const covered = new Map<string, {r: number; c: number; rowSpan: number; colSpan: number; show: boolean}>();
  if (grid) for (const m of grid.merges) {
    const top = Math.max(startRow, m.r), left = Math.max(startCol, m.c), bottom = Math.min(endRow, m.r2), right = Math.min(endCol, m.c2);
    for (let r = top; r <= bottom; r++) for (let c = left; c <= right; c++) covered.set(r + ':' + c, {r: m.r, c: m.c, rowSpan: bottom - top + 1, colSpan: right - left + 1, show: r === top && c === left});
  }
  const columnWidths=visibleCols.map(c=>{
    const configured=grid?.columnWidths?.get(c);
    if(configured)return configured;
    let chars=10;
    for(const r of visibleRows){
      const merged=covered.get(r+':'+c);
      if(merged&&merged.colSpan>1)continue;
      const value=grid?.cells.get(r+':'+c)?.value||'';
      for(const line of value.slice(0,256).split(/\r?\n/))chars=Math.max(chars,Math.min(46,line.length));
    }
    return Math.max(104,Math.min(340,chars*7+28));
  });
  const tableWidth=48+columnWidths.reduce((total,w)=>total+w,0);
  return <div className={renderStyles.formatReview+' '+renderStyles.spreadsheetReview}>
    <div className={renderStyles.formatHeading}><strong title={file.name}>{file.name}</strong><small>{book ? book.sheets.length + ' worksheet' + (book.sheets.length === 1 ? '' : 's') : 'Spreadsheet'}</small></div>
    {book && <div className={renderStyles.sheetTabs} aria-label="Worksheets">{book.sheets.map((item, i) => <button type="button" key={i} aria-pressed={sheet === i} onClick={() => setSheet(i)}>{item.name}</button>)}</div>}
    {error ? <p role="alert" className={renderStyles.formatError}>{error}</p> : !grid ? <p role="status">Preparing worksheet…</p> : <>
      <div className={renderStyles.formatToolbar+' '+renderStyles.sheetToolbar}>
        <div className={renderStyles.sheetPageGroup}><span>Rows {startRow}–{endRow} of {grid.rows}</span>{grid.rows>ROW_PAGE&&<div className={renderStyles.sheetPageButtons}><button type="button" disabled={!rowPage} onClick={() => setRowPage(v => v - 1)}>← Back rows</button><button type="button" disabled={endRow >= grid.rows} onClick={() => setRowPage(v => v + 1)}>Next rows →</button></div>}</div>
        <div className={renderStyles.sheetPageGroup}><span>Columns {colName(startCol)}–{colName(endCol)}</span>{grid.cols>COL_PAGE&&<div className={renderStyles.sheetPageButtons}><button type="button" disabled={!colPage} onClick={() => setColPage(v => v - 1)}>← Back columns</button><button type="button" disabled={endCol >= grid.cols} onClick={() => setColPage(v => v + 1)}>Next columns →</button></div>}</div>
      </div>
      <div key={sheet+':'+rowPage+':'+colPage} className={renderStyles.sheetViewport} tabIndex={0} aria-label="Worksheet preview"><table className={renderStyles.sheetTable} style={{width:'max(100%, '+tableWidth+'px)'}} aria-label={book?.sheets[sheet]?.name || 'Worksheet'}><colgroup><col style={{width:48}}/>{visibleCols.map((c,i)=><col key={c} style={{width:columnWidths[i]}}/>)}</colgroup><thead><tr><th scope="col">#</th>{visibleCols.map(c => <th scope="col" key={c}>{colName(c)}</th>)}</tr></thead><tbody>{visibleRows.map(r => <tr key={r}><th scope="row">{r}</th>{visibleCols.map(c => {
        const m = covered.get(r + ':' + c);
        if (m && !m.show) return null;
        const cell = grid.cells.get((m?.r ?? r) + ':' + (m?.c ?? c)), style = grid.styles[cell?.style ?? -1];
        return <td key={c} rowSpan={m?.rowSpan} colSpan={m?.colSpan} style={{...style?.font, backgroundColor: style?.fill, textAlign: style?.align, whiteSpace: style?.wrap ? 'pre-wrap' : undefined}} title={cell?.formula ? '=' + cell.formula : cell?.value}>{cell?.value || ''}</td>;
      })}</tr>)}</tbody></table></div>
      <small className={renderStyles.formatNote}>{grid.clipped ? 'Preview limited to 10,000 rows and 256 columns. Download the original for the complete worksheet. ' : ''}Read-only preview. Formulas show saved results; calculations, charts and macros are not executed.</small>
    </>}
  </div>;
}

type Deck = {zip: JSZip; slides: string[]; width: number; height: number};
type SlideText = {text: string; style: CSSProperties};
type Paragraph = {runs: SlideText[]; style: CSSProperties};
type SlideShape = {kind: 'shape' | 'image' | 'table' | 'unsupported'; style: CSSProperties; paragraphs?: Paragraph[]; src?: string; rows?: string[][]; label?: string};
type Slide = {background: string; shapes: SlideShape[]};
const EMU = 9525;
const px = (value: string | null | undefined) => num(value) / EMU;
type Palette = Record<string, string>;
const defaultPalette: Palette = {dk1:'#111111', lt1:'#ffffff', dk2:'#334155', lt2:'#e2e8f0', accent1:'#4472c4', accent2:'#ed7d31', accent3:'#a5a5a5', accent4:'#ffc000', accent5:'#5b9bd5', accent6:'#70ad47', hlink:'#0563c1', folHlink:'#954f72'};
function drawColor(node: Element | undefined, palette: Palette) {
  if (!node) return undefined;
  const color = child(node, 'srgbClr') || child(node, 'schemeClr') || child(node, 'sysClr') || child(node, 'prstClr');
  if (!color) return undefined;
  const v = color.getAttribute('val') || '';
  const aliases: Record<string,string> = {tx1:'dk1', tx2:'dk2', bg1:'lt1', bg2:'lt2'};
  return color.localName === 'schemeClr' ? palette[aliases[v] || v] : colorHex(color.getAttribute('lastClr') || v);
}
async function readDeck(file: File): Promise<Deck> {
  const zip = await openArchive(file), path = 'ppt/presentation.xml', presentation = await xml(zip, path), rel = await relationships(zip, path);
  const slides = children(first(presentation, 'sldIdLst'), 'sldId').flatMap(el => {
    const target = rel.get(relId(el)); return target && target.type.endsWith('/slide') ? [target.path] : [];
  });
  if (!slides.length) throw Error('No slides');
  const size = first(presentation, 'sldSz');
  return {zip, slides, width: Math.max(1, px(size?.getAttribute('cx')) || 960), height: Math.max(1, px(size?.getAttribute('cy')) || 540)};
}
function placeholder(el: Element, parents: (Document | undefined)[]) {
  const ph = first(el, 'ph'); if (!ph) return [];
  const idx = ph.getAttribute('idx'), type = ph.getAttribute('type') || 'body';
  return parents.map(doc => {
    const shapes = children(first(doc, 'spTree'), 'sp');
    return shapes.find(shape => {
      const p = first(shape, 'ph'); return p && idx !== null && p.getAttribute('idx') === idx;
    }) || shapes.find(shape => {const p = first(shape, 'ph'); return p && (p.getAttribute('type') || 'body') === type;});
  }).filter((element): element is Element => !!element);
}
function textParagraphs(body: Element | undefined, fallbackBodies: Element[], palette: Palette, title: boolean): Paragraph[] {
  return children(body, 'p').map(p => {
    const pp = child(p, 'pPr'), level = Math.max(0,Math.min(8,num(pp?.getAttribute('lvl'))));
    const inherited = fallbackBodies.map(b => child(child(b,'lstStyle'), 'lvl' + (level + 1) + 'pPr') || child(children(b, 'p')[level] || children(b,'p')[0], 'pPr')).filter(Boolean);
    const defaults = [child(pp,'defRPr'),...inherited.map(v => child(v,'defRPr'))];
    const pAttr = (key: string) => [pp,...inherited].map(v => v?.getAttribute(key)).find(v => v != null);
    const runStyle = (rp: Element | undefined): CSSProperties => {
      const candidates = [rp,...defaults];
      const attr = (key: string) => candidates.map(v => v?.getAttribute(key)).find(v => v != null);
      const color = candidates.map(v => drawColor(child(v,'solidFill'),palette)).find(Boolean);
      const family = candidates.map(v => child(v,'latin')?.getAttribute('typeface')).find(v => v && !v.startsWith('+'));
      return {fontFamily: family || 'Arial, sans-serif', fontSize: Math.min(240,Math.max(6,num(attr('sz'),title?3200:2000)/100*4/3)), fontWeight: attr('b') === '1' ? 700 : undefined, fontStyle: attr('i') === '1' ? 'italic' : undefined, textDecoration: attr('u') && attr('u') !== 'none' ? 'underline' : undefined, color: color || palette.dk1};
    };
    const runs: SlideText[] = [];
    const bullet = child(pp,'buChar')?.getAttribute('char');
    if (bullet) runs.push({text: bullet + ' ', style: runStyle(undefined)});
    for (const r of Array.from(p.children)) {
      if (r.localName === 'br') runs.push({text:'\n',style:runStyle(undefined)});
      if (r.localName === 'r' || r.localName === 'fld') runs.push({text:child(r,'t')?.textContent || '',style:runStyle(child(r,'rPr'))});
    }
    const a = pAttr('algn');
    return {runs,style:{textAlign:a==='ctr'?'center':a==='r'?'right':a==='just'?'justify':'left', marginLeft: Math.max(0,px(pAttr('marL'))), marginTop: num(child(child(pp,'spcBef'),'spcPts')?.getAttribute('val')) / 100 * 4 / 3, marginBottom: 0, lineHeight: 1.15}};
  });
}
async function readSlide(deck: Deck, index: number, objectUrls: string[]): Promise<Slide> {
  const {zip} = deck, path = deck.slides[index], doc = await xml(zip,path), rel = await relationships(zip,path);
  const layoutPath = relatedPath(rel,'slideLayout');
  const layout = layoutPath && zip.file(layoutPath) ? await xml(zip,layoutPath) : undefined;
  const layoutRel = layoutPath ? await relationships(zip,layoutPath) : new Map<string,{path:string;type:string}>();
  const masterPath = relatedPath(layoutRel,'slideMaster');
  const master = masterPath && zip.file(masterPath) ? await xml(zip,masterPath) : undefined;
  const masterRel = masterPath ? await relationships(zip,masterPath) : new Map<string,{path:string;type:string}>();
  const themePath = relatedPath(masterRel,'theme') || relatedPath(rel,'theme');
  const palette = {...defaultPalette};
  if (themePath && zip.file(themePath)) {
    const scheme = first(await xml(zip,themePath),'clrScheme');
    if (scheme) for (const node of Array.from(scheme.children)) {const c = drawColor(node,palette); if(c) palette[node.localName]=c;}
  }
  const background = [doc,layout,master].map(d => drawColor(child(child(first(d,'bg'),'bgPr'),'solidFill'),palette)).find(Boolean) || palette.lt1;
  const shapes: SlideShape[] = [];
  type Transform = {x:number;y:number;sx:number;sy:number};
  async function walk(tree: Element | undefined, transform: Transform, refs: typeof rel, inherited: (Document | undefined)[], skipPlaceholders: boolean) {
    if (!tree) return;
    for (const el of Array.from(tree.children)) {
      if (shapes.length >= 300) break;
      const tag = el.localName;
      if (tag === 'grpSp') {
        const xf=child(child(el,'grpSpPr'),'xfrm'), off=child(xf,'off'), ext=child(xf,'ext'), co=child(xf,'chOff'), ce=child(xf,'chExt');
        const sx=px(ext?.getAttribute('cx'))/(px(ce?.getAttribute('cx'))||1), sy=px(ext?.getAttribute('cy'))/(px(ce?.getAttribute('cy'))||1);
        await walk(el,{x:transform.x+(px(off?.getAttribute('x'))-px(co?.getAttribute('x'))*sx)*transform.sx,y:transform.y+(px(off?.getAttribute('y'))-px(co?.getAttribute('y'))*sy)*transform.sy,sx:transform.sx*sx,sy:transform.sy*sy},refs,inherited,skipPlaceholders);
        continue;
      }
      if (!['sp','pic','graphicFrame','cxnSp'].includes(tag) || (skipPlaceholders && first(el,'ph'))) continue;
      const parents=placeholder(el,inherited), sp=child(el,'spPr');
      const xf=child(el,'xfrm')||child(sp,'xfrm')||parents.map(p=>child(child(p,'spPr'),'xfrm')).find(Boolean);
      const off=child(xf,'off'), ext=child(xf,'ext');
      if (!off || !ext) continue;
      const w=Math.max(1,px(ext.getAttribute('cx'))*transform.sx), h=Math.max(1,px(ext.getAttribute('cy'))*transform.sy);
      const style: CSSProperties={left:transform.x+px(off.getAttribute('x'))*transform.sx,top:transform.y+px(off.getAttribute('y'))*transform.sy,width:w,height:h,transform:num(xf?.getAttribute('rot'))? 'rotate('+num(xf?.getAttribute('rot'))/60000+'deg)':undefined};
      if (tag==='pic') {
        const blip=first(el,'blip'), entry=relId(blip||el,'embed'), imagePath=refs.get(entry)?.path;
        const extn=imagePath?.split('.').pop()?.toLowerCase()||'';
        const mime:Record<string,string>={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp',bmp:'image/bmp'};
        if(imagePath && mime[extn] && zip.file(imagePath)) {
          const bytes=await zip.file(imagePath)!.async('uint8array');
          if(bytes.byteLength<=20*1024*1024){const src=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:mime[extn]}));objectUrls.push(src);shapes.push({kind:'image',style,src,label:first(el,'cNvPr')?.getAttribute('descr')||''});}
        } else shapes.push({kind:'unsupported',style,label:'Image preview unavailable'});
        continue;
      }
      if(tag==='graphicFrame'){
        const table=first(el,'tbl');
        shapes.push(table?{kind:'table',style,rows:children(table,'tr').map(row=>children(row,'tc').map(cell=>descendants(cell,'t').map(t=>t.textContent||'').join(' ')))}:{kind:'unsupported',style,label:'Chart or embedded object — view in original'});
        continue;
      }
      const fill=drawColor(child(sp,'solidFill'),palette), line=child(sp,'ln'), border=drawColor(child(line,'solidFill'),palette), geometry=child(sp,'prstGeom')?.getAttribute('prst');
      const body=child(el,'txBody'), bodyProps=child(body,'bodyPr') || parents.map(p=>child(child(p,'txBody'),'bodyPr')).find(Boolean);
      const anchor=bodyProps?.getAttribute('anchor');
      const fallbackBodies=parents.map(p=>child(p,'txBody')).filter((p):p is Element=>!!p);
      const title=['title','ctrTitle'].includes(first(el,'ph')?.getAttribute('type')||'');
      Object.assign(style,{backgroundColor:child(sp,'noFill')?'transparent':fill,border:border?'solid '+Math.max(1,px(line?.getAttribute('w')))+'px '+border:undefined,borderRadius:geometry==='ellipse'?'50%':geometry==='roundRect'?12:0,padding:[px(bodyProps?.getAttribute('tIns')||'45720'),px(bodyProps?.getAttribute('rIns')||'91440'),px(bodyProps?.getAttribute('bIns')||'45720'),px(bodyProps?.getAttribute('lIns')||'91440')].map(v=>v+'px').join(' '),justifyContent:anchor==='ctr'?'center':anchor==='b'?'flex-end':'flex-start'});
      shapes.push({kind:'shape',style,paragraphs:textParagraphs(body,fallbackBodies,palette,title)});
    }
  }
  const origin={x:0,y:0,sx:1,sy:1};
  if(doc.documentElement.getAttribute('showMasterSp')!=='0' && layout?.documentElement.getAttribute('showMasterSp')!=='0') await walk(first(master,'spTree'),origin,masterRel,[],true);
  await walk(first(layout,'spTree'),origin,layoutRel,[master],true);
  await walk(first(doc,'spTree'),origin,rel,[layout,master],false);
  return {background,shapes};
}

function slideFit(width:number,height:number,slideWidth:number,slideHeight:number){
  if(width<=0||height<=0||slideWidth<=0||slideHeight<=0)return 0;
  return Math.min(width/slideWidth,height/slideHeight);
}
function PowerPointReview({file,onUnit}:{file:File;onUnit?:(index:number,total:number)=>void}) {
  const [deck,setDeck]=useState<Deck|null>(null),[index,setIndex]=useState(0),[slide,setSlide]=useState<Slide|null>(null),[error,setError]=useState('');
  const unitRef=useRef(onUnit);unitRef.current=onUnit;

   const [available,setAvailable]=useState({width:0,height:0});
  const [full,setFull]=useState(false);
  const frame=useRef<HTMLDivElement>(null), viewer=useRef<HTMLDivElement>(null);
  useEffect(()=>{let active=true;setDeck(null);setIndex(0);setSlide(null);setError('');readDeck(file).then(v=>{if(active)setDeck(v)}).catch(()=>{if(active)setError(message)});return()=>{active=false}},[file]);
  useEffect(()=>{if(!deck)return;let active=true;const urls:string[]=[];setSlide(null);setError('');readSlide(deck,index,urls).then(v=>{if(active){setSlide(v);unitRef.current?.(index+1,deck.slides.length)}}).catch(()=>{if(active)setError(message)}).finally(()=>{if(!active)urls.splice(0).forEach(u=>URL.revokeObjectURL(u))});return()=>{active=false;urls.splice(0).forEach(u=>URL.revokeObjectURL(u))}},[deck,index]);
  useEffect(()=>{
    const el=frame.current;if(!el)return;
    const measure=()=>{const width=el.clientWidth,height=el.clientHeight;setAvailable(p=>p.width===width&&p.height===height?p:{width,height});};
    measure();const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(measure):undefined;
    observer?.observe(el);window.addEventListener('resize',measure);
    return()=>{observer?.disconnect();window.removeEventListener('resize',measure)};
  },[]);
  useEffect(()=>{const sync=()=>setFull(document.fullscreenElement===viewer.current);document.addEventListener('fullscreenchange',sync);return()=>document.removeEventListener('fullscreenchange',sync)},[]);
  const toggleFull=async()=>{try{if(document.fullscreenElement===viewer.current)await document.exitFullscreen();else if(viewer.current?.requestFullscreen)await viewer.current.requestFullscreen();}catch{setFull(false)}};
  // Trim unused slide canvas only for a single unrotated picture without other visible content.
  const visible=slide?.shapes.filter(v=>v.kind!=='shape'||v.style.backgroundColor&&v.style.backgroundColor!=='transparent'||v.style.border||v.paragraphs?.some(p=>p.runs.some(r=>r.text.trim())))||[];
  const picture=visible.length===1&&visible[0].kind==='image'&&!visible[0].style.transform?visible[0]:null;
  const crop=picture&&deck&&Number(picture.style.left)>=0&&Number(picture.style.top)>=0&&Number(picture.style.left)+Number(picture.style.width)<=deck.width+1&&Number(picture.style.top)+Number(picture.style.height)<=deck.height+1?picture:null;
  const w=crop?Number(crop.style.width):deck?.width||960,h=crop?Number(crop.style.height):deck?.height||540;
  const scale=slideFit(available.width,available.height,w,h);
  return <div ref={viewer} className={s.pptViewer}>
    <div className={s.pptHeading}><strong title={file.name}>{file.name}</strong><small>{deck?deck.slides.length+' slides':'PowerPoint presentation'}</small></div>

    <div ref={frame} className={s.pptStage} style={{aspectRatio:`${w} / ${h}`}}>
      {error?<p role="alert">{error}</p>:!deck||!slide||!scale?<p role="status">Preparing slide…</p>:<div className={s.pptSurface} style={{width:w*scale,height:h*scale}}><div className={renderStyles.slideCanvas} style={{width:deck.width,height:deck.height,maxWidth:'none',maxHeight:'none',background:slide.background,transform:'scale('+scale+')',transformOrigin:'top left',position:'absolute',top:-(crop?Number(crop.style.top):0)*scale,left:-(crop?Number(crop.style.left):0)*scale}} aria-label={'Slide '+(index+1)}>
        {slide.shapes.map((shape,i)=>shape.kind==='image'?<img key={i} className={renderStyles.slideImage} src={shape.src} alt={shape.label||''} style={{...shape.style,maxWidth:"none",maxHeight:"none",borderRadius:0,objectFit:"fill"}}/>:shape.kind==='table'?<div key={i} className={renderStyles.slideObject} style={shape.style}><table className={renderStyles.slideTable}><tbody>{shape.rows?.map((row,r)=><tr key={r}>{row.map((cell,c)=><td key={c}>{cell}</td>)}</tr>)}</tbody></table></div>:shape.kind==='unsupported'?<div key={i} className={renderStyles.slideObject} style={shape.style}>{shape.label}</div>:<div key={i} className={renderStyles.slideShape} style={shape.style}>{shape.paragraphs?.map((p,j)=><div key={j} style={p.style}>{p.runs.map((run,k)=><span key={k} style={run.style}>{run.text}</span>)}</div>)}</div>)}
      </div></div>}
    </div>
    {deck&&<div className={s.pptToolbar}><button type="button" disabled={!index} onClick={()=>setIndex(v=>Math.max(0,v-1))}>← Back</button><select aria-label="Select slide" value={index} onChange={e=>setIndex(Number(e.target.value))}>{deck.slides.map((_,i)=><option key={i} value={i}>{i+1} of {deck.slides.length}</option>)}</select><button type="button" disabled={index>=deck.slides.length-1} onClick={()=>setIndex(v=>Math.min(deck.slides.length-1,v+1))}>Next →</button><button type="button" onClick={()=>void toggleFull()}>{full?'Exit full screen':'Full screen'}</button></div>}
    <small>Preview may differ from the original PowerPoint.</small>
  </div>;
}

function AudioReview({source,title,download=false}:{source:string;title:string;download?:boolean}) {
  const [failed,setFailed]=useState(false);
  useEffect(()=>setFailed(false),[source]);
  return <div className={renderStyles.formatReview}><div className={renderStyles.audioReview}><div className={renderStyles.audioIcon} aria-hidden="true"><svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3 14v-3a9 9 0 0 1 18 0v3M3 13h2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H4a1 1 0 0 1-1-1zM21 13h-2a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2h1a1 1 0 0 0 1-1z"/></svg></div><div className={renderStyles.formatHeading}><strong>{title}</strong><small>Audio / Podcast</small></div><audio key={source} controls controlsList={download?undefined:"nodownload"} preload="metadata" src={source} onError={()=>setFailed(true)} aria-label={'Play '+title}/>{failed&&<p role="alert" className={renderStyles.formatError}>This audio could not be played. Open or download the original file to try another player.</p>}</div></div>;
}

function videoEmbed(url:URL){
  const host=url.hostname.toLowerCase(),parts=url.pathname.split('/').filter(Boolean);
  if(['youtu.be','youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com','youtube-nocookie.com'].includes(host)){
    const video=host==='youtu.be'?parts[0]:url.pathname==='/watch'?url.searchParams.get('v'):['embed','shorts','live','v'].includes(parts[0])?parts[1]:null;
    if(video&&/^[A-Za-z0-9_-]{11}$/.test(video)){
      const params=new URLSearchParams({playsinline:'1',rel:'0'});
      const timestamp=url.searchParams.get('start')||url.searchParams.get('t')||'';
      const units=/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i.exec(timestamp);
      const seconds=/^\d+$/.test(timestamp)?Number(timestamp):units?Number(units[1]||0)*3600+Number(units[2]||0)*60+Number(units[3]||0):0;
      if(Number.isSafeInteger(seconds)&&seconds>0)params.set('start',String(seconds));
      return 'https://www.youtube-nocookie.com/embed/'+video+'?'+params.toString();
    }
  }else if(['vimeo.com','www.vimeo.com','player.vimeo.com'].includes(host)){
    const video=parts[0]==='video'?parts[1]:parts[0];
    if(video&&/^\d+$/.test(video)){
      const hash=url.searchParams.get('h')||(parts[0]==='video'?parts[2]:parts[1]);
      return 'https://player.vimeo.com/video/'+video+(hash&&/^[a-z0-9]+$/i.test(hash)?'?h='+encodeURIComponent(hash):'');
    }
  }
  return '';
}
/* A remote PDF is opened through the same native PDF frame once CORS allows
   a bounded, verified PDF response. The original link remains available. */
function LinkedPdfReview({source,title}:{source:string;title:string}) {
  const [local,setLocal]=useState(''),[error,setError]=useState('');
  useEffect(()=>{
    const controller=new AbortController();let active=true,objectUrl='';
    setLocal('');setError('');
    void (async()=>{
      try{
        const response=await fetch(source,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
        if(!response.ok||!response.body)throw Error();
        const limit=20*1024*1024;
        if(Number(response.headers.get('content-length')||0)>limit)throw Error();
        const reader=response.body.getReader(),parts:BlobPart[]=[];
        let length=0;
        try{
          while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>limit){await reader.cancel();throw Error();}parts.push(new Uint8Array(value));}
        }finally{reader.releaseLock();}
        if(!active)return;
        const pdf=new Blob(parts,{type:'application/pdf'});
        const signature=await pdf.slice(0,1024).text();if(!signature.startsWith('%PDF-'))throw Error();
        if(!active)return;
        objectUrl=URL.createObjectURL(pdf);setLocal(objectUrl);
      }catch{if(active)setError('The PDF provider blocks in-app access or the file exceeds 20 MB. Open the original link.');}
    })();
    return()=>{active=false;controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[source]);
  return error?<p role="alert" className={renderStyles.formatError}>{error}</p>:local?<iframe className={renderStyles.documentFrame} src={local+'#toolbar=0&navpanes=0&scrollbar=1'} title={title||'Linked PDF'}/>:<p role="status">Preparing linked PDF…</p>;
}

function TextbookReview({source,file,title,onUnit}:{source:string;file?:File;title:string;onUnit?:(index:number,total:number)=>void}){
 const [pdf,setPdf]=useState<import('pdfjs-dist').PDFDocumentProxy|null>(null);
 const [page,setPage]=useState(1),[zoom,setZoom]=useState(100),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 const [chapters,setChapters]=useState<{title:string;page:number}[]>([]);
 const canvas=useRef<HTMLCanvasElement>(null);
 const selected=file;const unitRef=useRef(onUnit);unitRef.current=onUnit;
 useEffect(()=>{let active=true;let task:ReturnType<typeof import('pdfjs-dist').getDocument>|undefined;
 setPdf(null);setPage(1);setChapters([]);setError('');setLoading(true);
 void (async()=>{try{
 const lib=await import('pdfjs-dist');if(!active)return;
 lib.GlobalWorkerOptions.workerSrc='/assets/pdfjs/pdf.worker.min.mjs';
 const options={cMapUrl:'/assets/pdfjs/cmaps/',cMapPacked:true,standardFontDataUrl:'/assets/pdfjs/standard_fonts/'};
 if(selected){if(selected.size>80*1024*1024)throw Error('PDF must be at most 80 MB.');const data=new Uint8Array(await selected.arrayBuffer());if(!active)return;task=lib.getDocument({...options,data});}
 else {if(!validLearningUrl(source))throw Error('Choose a PDF or enter a valid textbook URL.');task=lib.getDocument({...options,url:source,withCredentials:false});}
 const doc=await task.promise;if(!active)return;setPdf(doc);setLoading(false);
 const outline=await doc.getOutline();const items:{title:string;page:number}[]=[];
 const walk=async(nodes:NonNullable<typeof outline>)=>{for(const node of nodes){if(!active)return;try{const dest=typeof node.dest==='string'?await doc.getDestination(node.dest):node.dest;if(Array.isArray(dest)&&dest.length){const ref=dest[0];const index=typeof ref==='number'?ref:await doc.getPageIndex(ref);if(index>=0&&index<doc.numPages)items.push({title:node.title,page:index+1});}}catch{}if(node.items?.length)await walk(node.items);}};
 if(outline)await walk(outline);if(active)setChapters(items);
 }catch(e){if(active){setLoading(false);setError('Unable to load the textbook PDF. The URL may be a webpage or the publisher may block PDF access. Download the PDF and upload it in the content creation form. '+(e instanceof Error?e.message:''));}}})();
 return()=>{active=false;if(task)void task.destroy().catch(()=>{});};},[source,selected]);
 useEffect(()=>{if(!pdf)return;let active=true;let render:import('pdfjs-dist').RenderTask|undefined;
 void (async()=>{try{const p=await pdf.getPage(page);if(!active||!canvas.current)return;const viewport=p.getViewport({scale:zoom/100*1.25});const c=canvas.current;const ctx=c.getContext('2d');if(!ctx)throw Error('Canvas unavailable');c.width=Math.ceil(viewport.width);c.height=Math.ceil(viewport.height);render=p.render({canvasContext:ctx,viewport});await render.promise;if(active)unitRef.current?.(page,pdf.numPages);}catch(e){if(active)setError(e instanceof Error?e.message:'Unable to render page.');}})();return()=>{active=false;render?.cancel();};},[pdf,page,zoom]);
 return <div className={renderStyles.textbookReview}><div className={renderStyles.textbookSource}>

 {validLearningUrl(source)&&<a href={source} target="_blank" rel="noopener noreferrer">Open original textbook ↗</a>}
 </div>{loading&&<p role="status">Loading textbook…</p>}{error&&<p role="alert" className={renderStyles.formatError}>{error}</p>}
 {pdf&&<><div className={renderStyles.textbookToolbar}>{chapters.length>0&&<select className={renderStyles.textbookChapters} aria-label="Textbook chapters" value="" onChange={e=>{if(e.target.value)setPage(Number(e.target.value));}}><option value="">Contents / chapters</option>{chapters.map((c,i)=><option key={i} value={c.page}>{c.title}</option>)}</select>}<div className={renderStyles.textbookPageGroup}><button type="button" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Back</button><label className={renderStyles.textbookPageField}>Page <input aria-label="Page number" type="number" min={1} max={pdf.numPages} value={page} onChange={e=>{const n=Number(e.target.value);if(Number.isInteger(n)&&n>=1&&n<=pdf.numPages)setPage(n);}}/></label><span>of {pdf.numPages}</span><button type="button" disabled={page>=pdf.numPages} onClick={()=>setPage(p=>p+1)}>Next</button></div><div className={renderStyles.textbookZoomGroup}><button type="button" disabled={zoom<=50} onClick={()=>setZoom(z=>z-25)}>−</button><span>{zoom}%</span><button type="button" disabled={zoom>=200} onClick={()=>setZoom(z=>z+25)}>+</button></div></div><div className={renderStyles.textbookViewport}><canvas ref={canvas} aria-label={`${title||'Textbook'} page ${page}`} style={{display:'block',margin:'0 auto'}}/></div></>}
 </div>;
}

function WebsiteReview({source,title}:{source:string;title:string}){
 const [embed,setEmbed]=useState(false);
 if(!validLearningUrl(source))return <p role="alert">Enter a valid HTTP or HTTPS URL.</p>;
 return <div className={renderStyles.linkedReview}><div className={renderStyles.savedDocument}><div className={renderStyles.documentIdentity}><div><strong>{title||'External Website'}</strong><small style={{overflowWrap:'anywhere'}}>{source}</small></div></div><div className={renderStyles.documentActions}><a href={source} target="_blank" rel="noopener noreferrer">Open Website ↗</a><button type="button" onClick={()=>setEmbed(v=>!v)}>{embed?'Hide Preview':'Embedded Preview'}</button></div></div><small>Some providers block embedded access. Open the website directly if the preview is unavailable.</small>{embed&&<iframe className={renderStyles.linkWebsite} title={title||'External website'} src={source} sandbox="allow-scripts allow-forms" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/>}</div>;
}

function LtiProviderReview({topic}:{topic:Topic}){
 const reference=(topic.config||topic.source||'').trim();
 const href=validLearningUrl(reference)?reference:'';
 const provider=href?new URL(href).hostname:reference;
 return <div className={renderStyles.ltiReview}>
   <div className={renderStyles.ltiIdentity}><div><strong>{topic.title||'External Learning Tool'}</strong><small>LTI 1.3 Advantage</small></div></div>
   <dl className={renderStyles.ltiDetails}><dt>Provider / resource</dt><dd>{provider||'Not specified'}</dd><dt>Registration</dt><dd>Not verified — integration required</dd><dt>Authentication</dt><dd>OIDC / signed LTI launch</dd><dt>Grade synchronization</dt><dd>Not connected</dd></dl>
   <p className={renderStyles.ltiNotice} role="status">This is a configuration preview. Register the tool with NeuroLXP before launching learning content. A provider URL alone cannot initiate an LTI session.</p>
   <div className={renderStyles.ltiActions}>{href&&<a href={href} target="_blank" rel="noopener noreferrer">Open provider website ↗</a>}<button type="button" disabled>Launch Learning Tool</button></div>
 </div>;
}

function EmbeddedToolReview({source,title}:{source:string;title:string}){
 const stage=useRef<HTMLDivElement>(null);
 const [size,setSize]=useState({width:0,height:0});
 useEffect(()=>{const el=stage.current;if(!el)return;const measure=()=>{const r=el.getBoundingClientRect();setSize(old=>old.width===r.width&&old.height===r.height?old:{width:r.width,height:r.height})};measure();const observer=new ResizeObserver(measure);observer.observe(el);return()=>observer.disconnect()},[]);
 const width=1024,height=700,scale=Math.min(size.width/width,size.height/height);
 return <div className={s.toolViewer}><div className={s.toolStage} ref={stage}><iframe key={source} className={s.toolFrame} title={title||'Embedded learning tool'} src={source} sandbox="allow-scripts" referrerPolicy="no-referrer" allowFullScreen style={{width,height,transform:`translate(-50%, -50%) scale(${scale||1})`,visibility:scale>0?'visible':'hidden'}}/></div><div className={s.toolActions}><a href={source} target="_blank" rel="noopener noreferrer">Open original content ↗</a></div></div>;
}

function LinkedContentReview({source,title,type,videoDownload=false}:{source:string;title:string;type:string;videoDownload?:boolean}){
  const [failed,setFailed]=useState(false);
  useEffect(()=>setFailed(false),[source]);
  let url:URL;
  try{url=new URL(source.trim());if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error();}catch{return <p role="alert" className={renderStyles.formatError}>Enter a valid HTTP or HTTPS URL.</p>}
  const href=url.href,embed=videoEmbed(url),ext=url.pathname.split('.').pop()?.toLowerCase()||'';
  const meeting=['Zoom','Microsoft Teams','Google Meet'].includes(type);
  const directAudio=['mp3','wav','m4a','aac','flac','oga','opus','ogg'].includes(ext);
  const directVideo=['mp4','webm','mov','m4v','ogv'].includes(ext);
  const directImage=['png','jpg','jpeg','gif','webp','bmp','avif'].includes(ext);
  const provider=['youtu.be','youtube.com','www.youtube.com','m.youtube.com','youtube-nocookie.com','www.youtube-nocookie.com','vimeo.com','www.vimeo.com','player.vimeo.com'].includes(url.hostname.toLowerCase());
  // Render the actual player / webpage in the existing review modal, not a link-only placeholder.
  return <div className={renderStyles.linkedReview}>
    {meeting?<p>Meeting participation is handled in its own platform.</p>:embed?<iframe
      key={embed}
      className={renderStyles.linkVideo}
      title={title||'Linked video player'}
      src={embed}
      loading="eager"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
      onError={()=>setFailed(true)}
    />:provider?<p role="alert" className={renderStyles.formatError}>Use an individual video link to preview this video here.</p>:directAudio?<AudioReview source={href} title={title||'Linked audio'}/>:directVideo?<video key={href} controls controlsList={videoDownload?undefined:"nodownload"} playsInline preload="metadata" className={renderStyles.linkMedia} src={href} onError={()=>setFailed(true)}/>:directImage?<img className={renderStyles.linkMedia} src={href} alt={title||'Linked image'} referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>:ext==='pdf'?<LinkedPdfReview source={href} title={title}/>:<iframe className={renderStyles.linkWebsite} key={href} title={title||'Linked website preview'} src={href} sandbox="allow-scripts" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>}
    {failed&&<p className={renderStyles.formatError} role="alert">The embedded content could not load.</p>}
    <div className={renderStyles.linkFallback}>
      <small>{meeting?'Open the session in its provider.':'If the provider blocks the preview,'}</small>
      <a href={href} target="_blank" rel="noopener noreferrer">{meeting?'Join session':'open the original content'} ↗</a>
    </div>
  </div>;
}


// Interactive HTML5 only — open the uploaded package without using the SCORM runtime.
const HTML5_EXPANDED_LIMIT=48*1024*1024;
async function html5Archive(file:File){
 if(!/\.zip$/i.test(file.name)||!file.size||file.size>20*1024*1024)throw Error('Choose a non-empty HTML5 ZIP up to 20 MB.');
 const zip=await openArchive(file);
 const entries=Object.values(zip.files).filter(entry=>!entry.dir);
 if(entries.length>1000)throw Error('The HTML5 package contains too many files.');
 let total=0;
 for(const entry of entries){
  const size=(entry as unknown as {_data?:{uncompressedSize?:number}})._data?.uncompressedSize;
  if(typeof size!=='number'||!Number.isSafeInteger(size)||size<0)throw Error('Unable to validate the HTML5 package size.');
  total+=size;
  if(total>HTML5_EXPANDED_LIMIT)throw Error('The expanded HTML5 package exceeds 48 MB.');
 }
 const indexes=entries.map(entry=>entry.name).filter(name=>!name.startsWith('__MACOSX/')&&/(^|\/)index\.html?$/i.test(name));
 const root=indexes.find(name=>/^index\.html?$/i.test(name));
 const sorted=indexes.sort((a,b)=>a.split('/').length-b.split('/').length);
 const entryPath=root||(sorted.length&&(!sorted[1]||sorted[0].split('/').length<sorted[1].split('/').length)?sorted[0]:'');
 if(!entryPath)throw Error(indexes.length?'Multiple launch pages found. Put the main index.html at the ZIP root.':'The ZIP must contain an index.html launch page.');
 return {zip,entryPath};
}
async function html5Document(file:File){
 const {zip,entryPath}=await html5Archive(file);
 const html=await zip.file(entryPath)!.async('string');
 if(!html.trim())throw Error('The HTML5 launch page is empty.');
 if(html.length>8*1024*1024)throw Error('The HTML5 launch page exceeds 8 MB.');
 // A template is inert: uploaded scripts and resources are not executed in the LMS.
 const template=document.createElement('template');
 template.innerHTML=html;
 const root='https://html5-package.invalid/';
 const mime:Record<string,string>={js:'text/javascript',mjs:'text/javascript',css:'text/css',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',avif:'image/avif',svg:'image/svg+xml',ico:'image/x-icon',mp4:'video/mp4',webm:'video/webm',mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',woff:'font/woff',woff2:'font/woff2',ttf:'font/ttf'};
 const cached=new Map<string,string>();
 function localPath(value:string,from:string){
  const ref=value.trim();
  if(!ref||ref.startsWith('#')||/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(ref))return '';
  const resolved=new URL(ref,new URL(from.split('/').map(encodeURIComponent).join('/'),root));
  if(resolved.origin!==new URL(root).origin)return '';
  return decodeURIComponent(resolved.pathname.slice(1));
 }
 async function asset(value:string,from:string):Promise<string>{
  const path=localPath(value,from);
  if(!path)return value;
  const ext=path.split('.').pop()?.toLowerCase()||'';
  if(!mime[ext])throw Error('Unsupported packaged resource: '+path);
  const existing=cached.get(path);if(existing)return existing;
  const entry=zip.file(path);if(!entry)throw Error('Missing packaged resource: '+path);
  const data=ext==='css'?'data:text/css;charset=utf-8,'+encodeURIComponent(await rewriteCss(await entry.async('string'),path)):'data:'+mime[ext]+';base64,'+await entry.async('base64');
  cached.set(path,data);return data;
 }
 async function rewriteCss(css:string,from:string){
  const pattern=/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi;
  let result='',end=0;
  for(const match of css.matchAll(pattern)){
   const value=(match[1]??match[2]??match[3]??'').trim();
   const path=localPath(value,from);
   if(!path)continue;
   // CSS-to-CSS imports need a real package server; do not follow recursively.
   if(/\.css$/i.test(path))throw Error('Nested CSS imports need a hosted HTML5 package.');
   result+=css.slice(end,match.index)+'url("'+await asset(value,from)+'")';
   end=match.index!+match[0].length;
  }
  return result+css.slice(end);
 }
 let rewritten=false;
 for(const element of Array.from(template.content.querySelectorAll('base,meta[http-equiv]'))){
  if(element.tagName==='BASE'||/^refresh$/i.test(element.getAttribute('http-equiv')||'')){element.remove();rewritten=true;}
 }
 const refs:[string,string][]=[['script[src]','src'],['link[rel~="stylesheet"][href]','href'],['img[src]','src'],['input[type="image"][src]','src'],['source[src]','src'],['audio[src]','src'],['video[src]','src'],['video[poster]','poster']];
 for(const [selector,attribute] of refs){
  for(const element of Array.from(template.content.querySelectorAll(selector))){
   const original=element.getAttribute(attribute)||'';
   const replacement=await asset(original,entryPath);
   if(replacement!==original){element.setAttribute(attribute,replacement);rewritten=true;}
  }
 }
 for(const style of Array.from(template.content.querySelectorAll('style'))){
  const original=style.textContent||'',replacement=await rewriteCss(original,entryPath);
  if(replacement!==original){style.textContent=replacement;rewritten=true;}
 }
 for(const element of Array.from(template.content.querySelectorAll('[style]'))){
  const original=element.getAttribute('style')||'',replacement=await rewriteCss(original,entryPath);
  if(replacement!==original){element.setAttribute('style',replacement);rewritten=true;}
 }
 // Restrict package access to local inline/data resources. The opaque-origin sandbox
 // also prevents access to LMS cookies, storage and parent DOM.
 const policy="default-src 'none'; script-src 'unsafe-inline' data:; style-src 'unsafe-inline' data:; img-src data:; media-src data:; font-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
 const guard='<meta http-equiv="Content-Security-Policy" content="'+policy+'"><meta name="referrer" content="no-referrer">';
 // Preserve the original document (including body attributes) for standalone packages.
 const raw=rewritten?template.innerHTML:html.replace(/^\s*<!doctype[^>]*>/i,'');
 return '<!doctype html>'+guard+raw;
}
type ActivityEvidence={completed:boolean;score?:number};
function usePackageEvidence(frame:RefObject<HTMLIFrameElement|null>,onActivity?: (e:ActivityEvidence)=>void){
 const callback=useRef(onActivity);callback.current=onActivity;
 useEffect(()=>{const receive=(event:MessageEvent)=>{if(!frame.current||event.source!==frame.current.contentWindow||event.origin!=='null')return;const d=event.data;if(!d||d.type!=='neurolxp-activity-result'||typeof d.completed!=='boolean')return;if(d.score!==undefined&&(typeof d.score!=='number'||!Number.isFinite(d.score)||d.score<0||d.score>100))return;callback.current?.({completed:d.completed,score:d.score});};window.addEventListener('message',receive);return()=>window.removeEventListener('message',receive)},[frame]);
}
function Html5Review({file,title,onActivity}:{file:File;title:string;onActivity?:(e:ActivityEvidence)=>void}){
 const frame=useRef<HTMLIFrameElement>(null);
 const [html,H]=useState(''),[error,E]=useState(''),[busy,B]=useState(true),[downloadUrl,D]=useState('');
 usePackageEvidence(frame,onActivity);
 useEffect(()=>{
  let active=true;const url=URL.createObjectURL(file);
  H('');E('');B(true);D(url);
  void html5Document(file).then(value=>{if(active)H(value)}).catch(err=>{if(active)E(err instanceof Error?err.message:'Unable to read the HTML5 ZIP.')}).finally(()=>{if(active)B(false)});
  return()=>{active=false;URL.revokeObjectURL(url)};
 },[file]);
 return <div className={renderStyles.html5Review}>
  {busy?<p role="status">Preparing interactive HTML5 content…</p>:error?<p className={renderStyles.formatError} role="alert">{error}</p>:html?<iframe ref={frame} title={title||'Interactive HTML5 preview'} className={renderStyles.html5Frame} sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={html}/>:null}
  
 </div>;
}

// Simulation only: reuse the isolated HTML5 package loader without changing the HTML5 viewer.
async function simulationDocument(file:File){
 try{return await html5Document(file)}
 catch(err){throw Error(err instanceof Error?err.message.replace(/HTML5/gi,'Simulation'):'Unable to open the Simulation ZIP.')}
}
function SimulationReview({file,title,onActivity}:{file:File;title:string;onActivity?:(e:ActivityEvidence)=>void}){
 const frame=useRef<HTMLIFrameElement>(null);
 const [html,H]=useState(''),[error,E]=useState(''),[busy,B]=useState(true),[downloadUrl,D]=useState(''),[run,R]=useState(0);
 usePackageEvidence(frame,onActivity);
 useEffect(()=>{
  let active=true;const url=URL.createObjectURL(file);
  H('');E('');B(true);D(url);R(0);
  void simulationDocument(file).then(document=>{if(active)H(document)}).catch(err=>{if(active)E(err instanceof Error?err.message:'Unable to open the Simulation ZIP.')}).finally(()=>{if(active)B(false)});
  return()=>{active=false;URL.revokeObjectURL(url)};
 },[file]);
 return <div className={renderStyles.simulationReview}>
  {busy?<p role="status">Preparing simulation…</p>:error?<p className={renderStyles.formatError} role="alert">{error}</p>:html?<iframe ref={frame} key={run} title={title||'Simulation preview'} className={renderStyles.simulationFrame} sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={html}/>:null}
  <div className={renderStyles.simulationActions}>
   
   {!busy&&!error&&html&&<button type="button" onClick={()=>R(value=>value+1)}>Restart Simulation</button>}
  </div>
 </div>;
}

// Immersive formats only. Existing Interactive HTML5, Simulation and SCORM players are unchanged.
const immersiveZipType=(type:string)=>type==='WebXR Module'||type==='VR Simulation';
const immersiveModelType=(type:string)=>type==='AR Overlay'||type==='3D Learning Asset';
const immersiveType=(type:string)=>immersiveZipType(type)||immersiveModelType(type);

async function immersivePackageDocument(file:File,type:string){
 try{return await html5Document(file)}
 catch(err){throw Error(err instanceof Error?err.message.replace(/HTML5/gi,type):'Unable to open the immersive ZIP.')}
}

async function validateImmersiveModel(file:File,type:string){
 if(!file.size||file.size>20*1024*1024)throw Error('Choose a non-empty model file up to 20 MB.');
 const ext=file.name.split('.').pop()?.toLowerCase()||'';
 if(!['glb','gltf','usdz'].includes(ext)||(type==='AR Overlay'&&ext==='gltf'))throw Error('Choose a supported model file for '+type+'.');
 if(ext==='usdz'){
  const zip=await openArchive(file);
  const entries=Object.values(zip.files).filter(entry=>!entry.dir);
  if(!entries.length||entries.length>1000||!entries.some(entry=>/\.(usd|usda|usdc)$/i.test(entry.name)))throw Error('USDZ must contain a USD scene.');
  let total=0;
  for(const entry of entries){
   const size=(entry as unknown as {_data?:{uncompressedSize?:number}})._data?.uncompressedSize;
   if(typeof size!=='number'||!Number.isSafeInteger(size)||size<0)throw Error('Unable to validate USDZ package size.');
   total+=size;if(total>48*1024*1024)throw Error('Expanded USDZ exceeds 48 MB.');
  }
  return ext;
 }
 let json:unknown;
 try{
  if(ext==='glb'){
   const bytes=await file.arrayBuffer();
   if(bytes.byteLength<20)throw Error();
   const v=new DataView(bytes);
   const size=v.getUint32(12,true);
   if(v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==bytes.byteLength||v.getUint32(16,true)!==0x4e4f534a||!size||size>bytes.byteLength-20)throw Error();
   json=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,size)).trim());
  }else json=JSON.parse(await file.text());
 }catch{throw Error('Invalid model. Upload a valid glTF 2.0 (.glb or .gltf) file.')}
 const model=json as {asset?:{version?:string};scenes?:unknown[];nodes?:unknown[];buffers?:{uri?:string}[];images?:{uri?:string}[]}|null;
 if(!model||model.asset?.version!=='2.0'||!Array.isArray(model.scenes)||!model.scenes.length||!Array.isArray(model.nodes))throw Error('The model must contain a valid glTF 2.0 scene.');
 for(const items of [model.buffers,model.images]){
  if(items!==undefined&&!Array.isArray(items))throw Error('Invalid model resources.');
  for(const resource of items||[]){
   if(!resource||typeof resource!=='object')throw Error('Invalid model resource.');
   if(resource.uri!==undefined&&(typeof resource.uri!=='string'||!/^data:/i.test(resource.uri)))throw Error('Use a self-contained GLB or embed all buffers and textures into the glTF. External model files are not loaded.');
  }
 }
 return ext;
}

function ImmersivePackageReview({file,title,type,onActivity}:{file:File;title:string;type:string;onActivity?:(e:ActivityEvidence)=>void}){
 const [html,H]=useState(''),[error,E]=useState(''),[busy,B]=useState(true),[downloadUrl,D]=useState(''),[run,R]=useState(0);
 const frame=useRef<HTMLIFrameElement>(null);
 usePackageEvidence(frame,onActivity);
 useEffect(()=>{
  let active=true;const url=URL.createObjectURL(file);
  H('');E('');B(true);D(url);R(0);
  void immersivePackageDocument(file,type).then(value=>{if(active)H(value)}).catch(err=>{if(active)E(err instanceof Error?err.message:'Unable to open this immersive package.')}).finally(()=>{if(active)B(false)});
  return()=>{active=false;URL.revokeObjectURL(url)};
 },[file,type]);
 const full=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(frame.current?.requestFullscreen)await frame.current.requestFullscreen();else E('Fullscreen is unavailable in this browser.');}catch{E('Fullscreen was blocked by this browser.')}};
 return <div className={renderStyles.immersiveReview}>
  <small className={renderStyles.immersiveHint}>Explore this experience on your screen. A supported XR device, browser, secure context and browser permission are required for headset mode.</small>
  {busy?<p role="status">Preparing {type}…</p>:null}
  {error&&<p className={renderStyles.formatError} role="alert">{error}</p>}
  {html&&!busy&&<iframe ref={frame} key={run} className={renderStyles.immersiveFrame} title={title||type} sandbox="allow-scripts allow-pointer-lock" allow="xr-spatial-tracking *; fullscreen *" allowFullScreen referrerPolicy="no-referrer" srcDoc={html}/>}
  <div className={renderStyles.immersiveActions}>
   
   {html&&!busy&&<><button type="button" onClick={()=>R(value=>value+1)}>Restart Experience</button><button type="button" onClick={()=>void full()}>Full Screen</button></>}
  </div>
 </div>;
}

type ImmersiveViewerElement=HTMLElement&{cameraOrbit:string;cameraTarget:string;fieldOfView:string;autoRotate:boolean;canActivateAR:boolean;activateAR:()=>Promise<void>;jumpCameraToGoal?:()=>void};
function ImmersiveModelReview({file,title,type}:{file:File;title:string;type:string}){
 const host=useRef<HTMLDivElement>(null),viewer=useRef<ImmersiveViewerElement|null>(null);
 const [url,U]=useState(''),[extension,X]=useState(''),[busy,B]=useState(true),[error,E]=useState(''),[arAvailable,A]=useState(false),[quickLook,Q]=useState(false),[status,S]=useState(''),[rotate,R]=useState(false);
 const ar=type==='AR Overlay';
 useEffect(()=>{
  let active=true,objectUrl='',element:ImmersiveViewerElement|null=null,timer:ReturnType<typeof setTimeout>|undefined,arProbe:ReturnType<typeof setInterval>|undefined;
  const jobs=host.current;B(true);E('');U('');X('');A(false);Q(false);S('');R(false);viewer.current=null;
  const ready=async()=>{
   try{
    const ext=await validateImmersiveModel(file,type);if(!active)return;
    objectUrl=URL.createObjectURL(new Blob([file],{type:ext==='usdz'?'model/vnd.usdz+zip':ext==='gltf'?'model/gltf+json':'model/gltf-binary'}));U(objectUrl);X(ext);
    if(ext==='usdz'){
     let supported=false;try{supported=document.createElement('a').relList.supports('ar')}catch{}
     Q(supported);B(false);return;
    }
    await import('@google/model-viewer');
    await customElements.whenDefined('model-viewer');if(!active||!jobs)return;
    element=document.createElement('model-viewer') as ImmersiveViewerElement;
    viewer.current=element;
    element.className=renderStyles.immersiveModel;
    element.setAttribute('alt',title||file.name);
    element.setAttribute('camera-controls','');
    element.setAttribute('touch-action','pan-y');
    element.setAttribute('shadow-intensity','0.8');
    element.setAttribute('exposure','1');
    element.setAttribute('camera-orbit','auto auto auto');
    if(ar){element.setAttribute('ar','');element.setAttribute('ar-modes','webxr quick-look');}
    const loaded=()=>{if(!active||!element)return;clearTimeout(timer);E('');B(false);A(Boolean(ar&&element.canActivateAR));};
    const failed=()=>{if(!active)return;clearTimeout(timer);B(false);E('Unable to render this 3D model. Check its format and browser WebGL support.');};
    const arStatus=(event:Event)=>{if(!active||!element)return;const value=(event as CustomEvent<{status?:string}>).detail?.status;A(Boolean(ar&&element.canActivateAR));if(value==='failed')S('AR could not start on this device. You can still inspect the 3D model.');else if(value==='session-started')S('Move your device slowly to find a surface.');else if(value==='object-placed')S('Object placed.');else if(value==='not-presenting')S('');};
    element.addEventListener('load',loaded);element.addEventListener('error',failed);element.addEventListener('ar-status',arStatus);
    jobs.replaceChildren(element);element.setAttribute('src',objectUrl);if(ar)arProbe=setInterval(()=>{if(active&&element)A(Boolean(element.canActivateAR))},600);
    timer=setTimeout(()=>{if(active){B(false);E('Model loading timed out. Try a smaller self-contained model.')}},45000);
   }catch(err){if(active){B(false);E(err instanceof Error?err.message:'Unable to prepare the model viewer.');}}
  };
  void ready();
  return()=>{active=false;clearTimeout(timer);clearInterval(arProbe);if(element){element.removeAttribute('src');element.remove();}if(viewer.current===element)viewer.current=null;if(objectUrl)URL.revokeObjectURL(objectUrl)};
 },[file,type,title,ar]);
 const reset=()=>{const v=viewer.current;if(!v)return;v.cameraOrbit='auto auto auto';v.cameraTarget='auto auto auto';v.fieldOfView='auto';v.jumpCameraToGoal?.();v.autoRotate=false;R(false);};
 const spin=()=>{const v=viewer.current;if(!v)return;v.autoRotate=!v.autoRotate;R(v.autoRotate);};
 const launch=()=>{const v=viewer.current;if(!v?.canActivateAR){S('AR is unavailable on this device or browser.');return;}S('Starting AR…');void v.activateAR().catch(()=>S('AR could not start. Check browser permissions and device support.'));};
 return <div className={renderStyles.immersiveReview}>
  {busy&&<p role="status">Preparing {type}…</p>}
  {error&&<p role="alert" className={renderStyles.formatError}>{error}</p>}
  <div ref={host} className={renderStyles.immersiveModelHost} hidden={extension==='usdz'||(!busy&&!!error)}/>
  {extension==='usdz'&&!busy&&!error&&<div className={renderStyles.immersiveNative}>
   <strong>USDZ model</strong><p>{file.name}</p>
   {quickLook?<><p>Open the uploaded model in Apple Quick Look. Native preview depends on your device accepting local USDZ files.</p><a className={renderStyles.immersiveQuickLook} rel="ar" href={url}><img alt="" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"/><span>Open in AR / Quick Look</span></a></>:<p>This browser does not support native USDZ viewing. Open the downloaded file on a compatible Apple device, or upload a GLB for an interactive browser preview.</p>}
  </div>}
  {extension&&extension!=='usdz'&&!busy&&!error&&<><small className={renderStyles.immersiveHint}>Drag to rotate · Scroll or pinch to zoom · Shift + drag to pan.</small>{ar&&<small className={renderStyles.immersiveHint}>{arAvailable?'Use View in AR to place the model on a real surface.':'AR requires a compatible device and browser. The 3D preview is available here.'}</small>}</>}
  {status&&<p role="status" className={renderStyles.immersiveHint}>{status}</p>}
  <div className={renderStyles.immersiveActions}>
    
    {extension&&extension!=='usdz'&&!busy&&!error&&<><button type="button" onClick={reset}>Reset View</button><button type="button" aria-pressed={rotate} onClick={spin}>{rotate?'Stop Rotation':'Auto Rotate'}</button>{ar&&<button type="button" disabled={!arAvailable} onClick={launch}>View in AR</button>}</>}
  </div>
 </div>;
}

// Interactive Video only. Interactions are stored in the existing Topic.config JSON.
type VideoInteractionKind='mcq'|'trueFalse'|'hotspot'|'information';
type VideoInteraction={id:string;at:number;kind:VideoInteractionKind;prompt:string;options:string[];correct:number;feedback:string;x:number;y:number};
type VideoInteractionDraft=Omit<VideoInteraction,'at'>&{at:string};
const videoInteractionKinds:{value:VideoInteractionKind;label:string}[]=[{value:'mcq',label:'Multiple Choice'},{value:'trueFalse',label:'True / False'},{value:'hotspot',label:'Clickable Hotspot'},{value:'information',label:'Information Overlay'}];
const videoInteractionLabel=(kind:VideoInteractionKind)=>videoInteractionKinds.find(item=>item.value===kind)?.label||'Interaction';
const videoTimestamp=(seconds:number)=>{const tenths=Math.max(0,Math.round(seconds*10));const value=Math.floor(tenths/10);return Math.floor(value/60).toString().padStart(2,'0')+':'+(value%60).toString().padStart(2,'0')+(tenths%10?'.'+(tenths%10):'')};
const isVideoQuestion=(kind:VideoInteractionKind)=>kind==='mcq'||kind==='trueFalse';
function videoConfigObject(config:string):Record<string,unknown>{
 try{const parsed=JSON.parse(config||'{}');return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed:{}}catch{return {}}
}
function readVideoInteractions(config:string):VideoInteraction[]{
 const section=videoConfigObject(config).interactiveVideo;
 if(!section||typeof section!=='object')return [];
 const raw=(section as {interactions?:unknown}).interactions;
 if(!Array.isArray(raw))return [];
 const seen=new Set<string>();
 return raw.filter((item:unknown):item is VideoInteraction=>{
  if(!item||typeof item!=='object')return false;
  const q=item as VideoInteraction;
  if(typeof q.id!=='string'||!q.id||seen.has(q.id)||typeof q.at!=='number'||!Number.isFinite(q.at)||q.at<0||!videoInteractionKinds.some(k=>k.value===q.kind)||typeof q.prompt!=='string'||!q.prompt.trim()||typeof q.feedback!=='string'||!Array.isArray(q.options)||!q.options.every(v=>typeof v==='string')||!Number.isInteger(q.correct)||!Number.isFinite(q.x)||!Number.isFinite(q.y)||q.x<5||q.x>95||q.y<5||q.y>95)return false;
  if(isVideoQuestion(q.kind)&&(q.options.length<2||q.options.length>(q.kind==='mcq'?6:2)||q.options.some(v=>!v.trim())||q.correct<0||q.correct>=q.options.length))return false;
  if(q.kind==='trueFalse'&&(q.options[0]!=='True'||q.options[1]!=='False'))return false;
  seen.add(q.id);return true;
 }).sort((a,b)=>a.at-b.at);
}
function videoInteractionsConfig(config:string,interactions:VideoInteraction[]):string{
 return JSON.stringify({...videoConfigObject(config),interactiveVideo:{version:1,interactions:[...interactions].sort((a,b)=>a.at-b.at)}});
}
function freshVideoInteraction(at:number,kind:VideoInteractionKind='mcq'):VideoInteractionDraft{
 return {id:'',at:String(Math.floor(Math.max(0,at)*10)/10),kind,prompt:'',options:kind==='trueFalse'?['True','False']:kind==='mcq'?['','','','']:[],correct:-1,feedback:'',x:50,y:50};
}
function validateVideoInteraction(item:VideoInteractionDraft,duration:number,others:VideoInteraction[]):string{
 const at=Number(item.at);
 if(!Number.isFinite(duration)||duration<=0)return 'Wait for the video to finish loading.';
 if(!item.at.trim()||!Number.isFinite(at)||at<0||at>=duration)return 'Enter a timestamp before the end of the video.';
 if(Math.abs(at*10-Math.round(at*10))>0.00001)return 'Use a timestamp with up to one decimal place.';
 if(others.some(q=>q.id!==item.id&&Math.abs(q.at-at)<0.05))return 'An interaction already exists at this timestamp. Choose another time.';
 if(!item.prompt.trim()||item.prompt.trim().length>250)return 'Enter a question or instruction (maximum 250 characters).';
 if(item.feedback.length>250)return 'Feedback must be within 250 characters.';
 if(isVideoQuestion(item.kind)){
  if(item.options.length<2||item.options.length>6||item.options.some(v=>!v.trim()||v.trim().length>120))return 'Enter all answer options (maximum 120 characters each).';
  if(new Set(item.options.map(v=>v.trim().toLowerCase())).size!==item.options.length)return 'Answer options must be different.';
  if(!Number.isInteger(item.correct)||item.correct<0||item.correct>=item.options.length)return 'Select the correct answer.';
 }
 if(item.kind==='hotspot'&&(!Number.isFinite(item.x)||!Number.isFinite(item.y)||item.x<5||item.x>95||item.y<5||item.y>95))return 'Hotspot position must be between 5% and 95%.';
 return '';
}
function nextVideoInteraction(interactions:VideoInteraction[],completed:Set<string>,time:number){
 return interactions.find(item=>!completed.has(item.id)&&item.at<=time+0.025);
}
function InteractiveVideoPlayer({url,items,videoDownload=false,interactionKey,onInteractions}:{url:string;items:VideoInteraction[];videoDownload?:boolean;interactionKey?:string;onInteractions?:(ready:boolean)=>void}){
 const video=useRef<HTMLVideoElement>(null),activeRef=useRef<VideoInteraction|null>(null),done=useRef<Set<string>>(new Set());
 const stage=useRef<HTMLDivElement>(null);
 const [active,A]=useState<VideoInteraction|null>(null),[choice,C]=useState<number|null>(null),[submitted,S]=useState(false),[count,N]=useState(0),[ended,End]=useState(false),[duration,D]=useState(0),[mediaError,M]=useState('');
 const [fullscreen,FS]=useState(false);
 useEffect(()=>{const changed=()=>FS(document.fullscreenElement===stage.current);document.addEventListener('fullscreenchange',changed);return()=>document.removeEventListener('fullscreenchange',changed)},[]);
 useEffect(()=>{if(!interactionKey)return;try{const saved=JSON.parse(localStorage.getItem(interactionKey)||'[]');if(Array.isArray(saved)){done.current=new Set(items.filter(i=>saved.includes(i.id)).map(i=>i.id));N(done.current.size)}}catch{}},[interactionKey]);
 useEffect(()=>{onInteractions?.(duration>0&&!items.some(i=>i.at>=duration)&&count===items.length&&!mediaError)},[duration,count,items.length,mediaError,onInteractions]);
 const correct=!!active&&(!isVideoQuestion(active.kind)||choice===active.correct);
 const gate=(element:HTMLVideoElement)=>{
  const waiting=activeRef.current;
  if(waiting){element.pause();if(Math.abs(element.currentTime-waiting.at)>0.08)element.currentTime=waiting.at;return true}
  const next=nextVideoInteraction(items.filter(item=>!Number.isFinite(element.duration)||item.at<element.duration),done.current,element.currentTime);
  if(!next)return false;
  activeRef.current=next;element.pause();if(Math.abs(element.currentTime-next.at)>0.025)element.currentTime=next.at;
  A(next);C(null);S(false);End(false);return true;
 };
 const play=()=>{const element=video.current;if(element){void element.play().catch(()=>{ /* Native play control remains available. */ })}};
 const finish=()=>{
  const waiting=activeRef.current;if(!waiting)return;
  done.current.add(waiting.id);if(interactionKey){try{localStorage.setItem(interactionKey,JSON.stringify([...done.current]))}catch{done.current.delete(waiting.id);M("Unable to save interaction progress.");return}}M('');N(done.current.size);activeRef.current=null;A(null);C(null);S(false);play();
 };
 const restart=()=>{const element=video.current;if(!element)return;element.pause();done.current=new Set();if(interactionKey){try{localStorage.removeItem(interactionKey)}catch{M("Unable to reset interaction progress.")}}activeRef.current=null;A(null);C(null);S(false);N(0);End(false);element.currentTime=0;play()};
 const metadata=(element:HTMLVideoElement)=>{const seconds=element.duration;D(Number.isFinite(seconds)?seconds:0);M('')};
 const outside=duration>0&&items.some(item=>item.at>=duration);
 return <div className={renderStyles.ivPlayer} ref={stage}>
  <div className={renderStyles.ivRow}><strong>{count} / {items.length} interactions completed</strong><div className={renderStyles.ivItemActions}><button type="button" disabled={!duration} onClick={restart}>Restart Video</button>{typeof document!=='undefined'&&document.fullscreenEnabled&&<button type="button" onClick={()=>{if(document.fullscreenElement===stage.current)void document.exitFullscreen().catch(()=>{});else if(stage.current?.requestFullscreen)void stage.current.requestFullscreen().catch(()=>{})}}>{fullscreen?'Exit Fullscreen':'Fullscreen'}</button>}</div></div>
  {!items.length&&<p className={renderStyles.ivHint}>No interactions have been added. Switch to Interactions to author a clickable activity.</p>}
  {outside&&<p className={renderStyles.formatError} role="alert">One or more timestamps are outside this video. Edit them before testing completion.</p>}
  <div className={renderStyles.ivStage}>
   <video ref={video} src={url} controls={!active} controlsList={videoDownload?"nofullscreen":"nofullscreen nodownload"} disablePictureInPicture playsInline preload="metadata" onLoadedMetadata={e=>metadata(e.currentTarget)} onDurationChange={e=>metadata(e.currentTarget)} onPlay={e=>{End(false);gate(e.currentTarget)}} onTimeUpdate={e=>gate(e.currentTarget)} onSeeking={e=>gate(e.currentTarget)} onEnded={e=>{if(!gate(e.currentTarget))End(true)}} onError={()=>M('Unable to play this video. Replace the file with a supported MP4 or WebM.')}/>
   {active?.kind==='hotspot'&&!submitted&&<button type="button" className={renderStyles.ivHotspotMarker} style={{left:active.x+'%',top:active.y+'%'}} aria-label="Activate hotspot" onClick={()=>S(true)}>+</button>}
  </div>
  {mediaError&&<p className={renderStyles.formatError} role="alert">{mediaError}</p>}
  {active&&<section className={renderStyles.ivInteractionPanel} aria-label={videoInteractionLabel(active.kind)}>
   <small>Video paused · {videoTimestamp(active.at)} · {videoInteractionLabel(active.kind)}</small>
   <h3>{active.prompt}</h3>
   {isVideoQuestion(active.kind)&&<>
    <div className={renderStyles.ivAnswers}>{active.options.map((option,index)=><button type="button" aria-pressed={choice===index} disabled={submitted} key={index} className={renderStyles.ivAnswerChoice} onClick={()=>{C(index)}}><span className={renderStyles.ivAnswerDot} aria-hidden="true"/>{option}</button>)}</div>
    {!submitted?<button type="button" className={renderStyles.primary} disabled={choice===null} onClick={()=>S(true)}>Submit Answer</button>:<>
     <p role="status" className={correct?renderStyles.success:renderStyles.formatError}>{correct?(active.feedback||'Correct! You can continue.'):'Incorrect. Please try again.'}</p>
     {correct?<button type="button" onClick={finish}>Continue Video</button>:<button type="button" onClick={()=>{S(false);C(null)}}>Try Again</button>}
    </>}
   </>}
   {active.kind==='information'&&<button type="button" onClick={finish}>Continue Video</button>}
   {active.kind==='hotspot'&&(!submitted?<p>Click the marked hotspot on the video.</p>:<><p role="status" className={renderStyles.success}>{active.feedback||'Hotspot activated.'}</p><button type="button" onClick={finish}>Continue Video</button></>)}
  </section>}
  {ended&&!active&&<p role="status" className={count===items.length?renderStyles.success:renderStyles.formatError}>{count===items.length?'Video completed. All interactions completed.':'Video ended. Some interactions remain incomplete. Review their timestamps.'}</p>}
 </div>;
}

export function DocumentPreview({topic,download=false,videoDownload=false,onUnit,interactionKey,onInteractions,onActivity}:{topic:Topic;download?:boolean;videoDownload?:boolean;onUnit?:(index:number,total:number)=>void;interactionKey?:string;onInteractions?:(ready:boolean)=>void;onActivity?:(e:ActivityEvidence)=>void}){
 const [asset,A]=useState<{doc:ReturnType<typeof readDocument>;file?:File;url:string}|null>(null),[error,E]=useState(''),[busy,B]=useState(true);
 useEffect(()=>{let live=true;let object='';A(null);E('');B(true);void(async()=>{try{if(topic.document)await hydrateLearningDocuments([topic.document]);const doc=readDocument(topic.document);const key=doc?.pdfKey||topic.fileKey;let file:File|undefined;if(key){const blob=await readPdf(key);if(!live)return;file=new File([blob],doc?.pdfKey?(doc.pdfName||'Learning content.pdf'):(topic.file||'Resource'),{type:blob.type});object=URL.createObjectURL(file)}if(live)A({doc,file,url:object})}catch{if(live)E('Saved content is unavailable in this browser.')}finally{if(live)B(false)}})();return()=>{live=false;if(object)URL.revokeObjectURL(object)}},[topic.id,topic.type,topic.document,topic.fileKey,topic.file]);
 const type=topic.type,source=topic.source||'',config=topic.config||'',title=topic.title;
 if(busy)return <div className={s.preview}><p>Loading content…</p></div>;
 const doc=asset?.doc,file=asset?.file,url=asset?.url||'',ext=file?.name.split('.').pop()?.toLowerCase()||'';
 let content:ReactNode=null;
 if(type==='LTI 1.3 Advantage')content=<LtiProviderReview topic={topic}/>;
 else if(type==='Digital Textbook')content=<TextbookReview source={source} file={file} title={title} onUnit={onUnit}/>;
 else if(type==='External Website')content=<WebsiteReview source={source} title={title}/>;
 else if(doc){content=<>{hasProductCards(doc.document)?<iframe title={title} sandbox="allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer" srcDoc={productReviewHtml(doc.html)}/>:doc.richHtml!==undefined?<iframe title={title} sandbox="" srcDoc={richHtmlPreview(doc.richHtml)}/>:<><DocumentMaps document={doc.document}/>{url?(onUnit&&file?<TextbookReview source='' file={file} title={title} onUnit={onUnit}/>:<iframe title={title} src={url+'#toolbar=0'}/>):doc.html?<iframe title={title} sandbox="" srcDoc={richHtmlPreview(doc.html)}/>:null}</>}</>}
 else if(file){content=immersiveZipType(type)?<ImmersivePackageReview file={file} title={title} type={type} onActivity={onActivity}/>:immersiveModelType(type)?<ImmersiveModelReview file={file} title={title} type={type}/>:type==='Simulation'?<SimulationReview file={file} title={title} onActivity={onActivity}/>:type==='Interactive HTML5'?<Html5Review file={file} title={title} onActivity={onActivity}/>:type==='Interactive Video'?<InteractiveVideoPlayer url={url} items={readVideoInteractions(config)} videoDownload={videoDownload} interactionKey={interactionKey} onInteractions={onInteractions}/>:ext==='docx'?<WordReview file={file}/>:ext==='pptx'?<PowerPointReview file={file} onUnit={onUnit}/>:['xlsx','csv'].includes(ext)?<SpreadsheetReview file={file}/>:ext==='pdf'||file.type==='application/pdf'?(onUnit?<TextbookReview source='' file={file} title={title} onUnit={onUnit}/>:<iframe title={title} src={url+'#toolbar=0'}/>):file.type.startsWith('video/')||['mp4','webm','mov','m4v','ogv'].includes(ext)?<video controls controlsList={videoDownload?undefined:'nodownload'} src={url}/>:file.type.startsWith('audio/')||['mp3','wav','m4a','aac','flac','oga','opus','ogg'].includes(ext)?<AudioReview source={url} title={title} download={download}/>:file.type.startsWith('image/')||['png','jpg','jpeg','gif','webp','bmp','avif'].includes(ext)?<img src={url} alt={title}/>:<p>A compatible runtime is required to open this file.</p>}
 else if(validLearningUrl(source)||validLearningUrl(config)){const href=validLearningUrl(source)?source:config;content=type==='Embedded Tool'?<EmbeddedToolReview source={href} title={title}/>:type==='Hyperlinks'?<a href={href} target="_blank" rel="noopener noreferrer">{href}</a>:<LinkedContentReview source={href} title={title} type={type} videoDownload={videoDownload}/>}
 else if(source||config)content=<pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{source||config}</pre>;
 return <div className={s.preview}>{error&&<p role="alert">{error}</p>}{content||(!error&&<p>Content delivery integration is pending for this activity.</p>)}{url&&((['Video File','Interactive Video','Screen Recording'].includes(type)||file?.type.startsWith('video/')||['mp4','webm','mov','m4v','ogv'].includes(ext))?videoDownload:download)&&<a href={url} download={file?.name||'Resource'}>Download resource</a>}</div>
}
// Native media evidence is scoped to the existing learner/offering/version key.
type PlaybackEvidence={ranges:[number,number][];position:number};
function mergePlayed(ranges:[number,number][],media:HTMLMediaElement):[number,number][]{
 const all=[...ranges];for(let i=0;i<media.played.length;i++)all.push([media.played.start(i),media.played.end(i)]);
 const result:[number,number][]=[];for(const [a,b] of all.filter(([a,b])=>Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b>a).sort((a,b)=>a[0]-b[0])){const last=result[result.length-1];if(last&&a<=last[1])last[1]=Math.max(last[1],b);else result.push([a,b]);}return result;
}
function Preview(props:{topic:Topic;download?:boolean;videoDownload?:boolean;trackingKey:string;scormProgressKey:string;onComplete:()=>boolean;completed:boolean}){
 const {topic,trackingKey,onComplete,completed}=props;
 const host=useRef<HTMLDivElement>(null),callback=useRef(onComplete);callback.current=onComplete;
 const [watched,W]=useState(0),[storageError,SE]=useState(false);
 const interactive=topic.type==='Interactive Video';
 const [interactionsReady,IR]=useState(false);
 const settings=completionSettings(topic),rule=resolveCompletionRule(settings),ruleError=completionRuleError(settings);
 const native=!ruleError&&(['Watch percentage','Watch full video','Listen percentage','Listen full audio'].includes(rule||'')||(interactive&&rule==='Interactive completion')); 
 const readyRef=useRef(false);readyRef.current=!interactive||interactionsReady;
 const threshold=rule==='Watch full video'||rule==='Listen full audio'?100:resolveCompletionThreshold(settings)??90;
 const coverage=!ruleError&&(rule==='Page coverage'||rule==='Slide coverage');
 const packageTracked=['Interactive HTML5','Simulation','WebXR Module','VR Simulation'].includes(topic.type)&&!ruleError&&(rule==='Interactive completion'||rule==='Passing score');
 const [activityNotice,AN]=useState('');
 const onActivity=(e:ActivityEvidence)=>{if(!packageTracked||!trackingKey||!e.completed)return;const scoreRule=rule==='Passing score';const target=resolveCompletionThreshold(settings)??Infinity;if(scoreRule&&(!Number.isFinite(target)||target<0||target>100||e.score===undefined||e.score<target)){AN('Required score has not been achieved.');return;}try{localStorage.setItem(trackingKey+':activity',JSON.stringify(e));if(callback.current())AN('Activity completed.');}catch{SE(true)}};
 useEffect(()=>{if(!packageTracked||completed||!trackingKey)return;try{const e=JSON.parse(localStorage.getItem(trackingKey+':activity')||'null');if(e?.completed===true)onActivity(e)}catch{SE(true)}},[trackingKey,packageTracked,completed]);
 const coverageThreshold=resolveCompletionThreshold(settings)??100;
 const onUnit=(index:number,total:number)=>{if(!coverage||!trackingKey||!Number.isInteger(index)||index<1||index>total)return;try{const k=trackingKey+':units';const old=JSON.parse(localStorage.getItem(k)||'null');const units=new Set<number>(old?.total===total&&Array.isArray(old.units)?old.units.filter((n:unknown)=>typeof n==='number'&&Number.isInteger(n)&&n>=1&&n<=total):[]);units.add(index);localStorage.setItem(k,JSON.stringify({total,units:[...units]}));const pct=units.size/total*100;W(Math.floor(pct));if(pct>=coverageThreshold)callback.current();}catch{SE(true)}};
 useEffect(()=>{if(!native||!host.current||!trackingKey)return;
 const root=host.current;let evidence:PlaybackEvidence={ranges:[],position:0};try{const old=JSON.parse(localStorage.getItem(trackingKey)||'null');if(old&&Array.isArray(old.ranges))evidence=old}catch{SE(true)}
 const restored=new WeakSet<HTMLMediaElement>();let lastSave=0;
 const restore=(m:HTMLMediaElement)=>{if(restored.has(m)||!Number.isFinite(m.duration)||m.duration<=0)return;restored.add(m);if(evidence.position>0&&evidence.position<m.duration-1)m.currentTime=evidence.position;};
 const capture=(event:Event)=>{const m=event.target;if(!(m instanceof HTMLMediaElement)||!Number.isFinite(m.duration)||m.duration<=0)return;if(event.type==='loadedmetadata'){restore(m);return;}if(!restored.has(m))restore(m);evidence={ranges:mergePlayed(evidence.ranges,m),position:m.currentTime};const pct=Math.min(100,evidence.ranges.reduce((sum,[a,b])=>sum+Math.max(0,Math.min(b,m.duration)-a),0)/m.duration*100);W(Math.floor(pct));const now=Date.now();if(now-lastSave>=1000||event.type!=='timeupdate'||pct>=threshold){try{localStorage.setItem(trackingKey,JSON.stringify(evidence));lastSave=now;}catch{SE(true);return;}}if(pct>=threshold&&readyRef.current)callback.current();};
 const events=['loadedmetadata','timeupdate','pause','ended','seeked'];events.forEach(e=>root.addEventListener(e,capture,true));return()=>{events.forEach(e=>root.removeEventListener(e,capture,true));try{localStorage.setItem(trackingKey,JSON.stringify(evidence))}catch{}};
 },[native,trackingKey,threshold]);
 useEffect(()=>{if(native&&interactive&&interactionsReady&&!completed&&watched>=threshold)callback.current()},[native,interactive,interactionsReady,completed,watched,threshold]);
 return <div ref={host} className={s.trackedPreview}>{isLearningPackage(topic.type)?<ScormReview key={topic.id} topic={topic} learner progressKey={props.scormProgressKey} onComplete={()=>{if(!completed&&(ruleError||!onComplete()))throw Error('Unable to record course completion.')}}/>:<DocumentPreview topic={topic} download={props.download} videoDownload={props.videoDownload} onUnit={coverage?onUnit:undefined} interactionKey={interactive?trackingKey+':interactions':undefined} onInteractions={interactive?IR:undefined} onActivity={packageTracked?onActivity:undefined}/>} {ruleError&&!completed&&<p role="alert">{ruleError}</p>} {packageTracked&&!completed&&<div className={s.activityProgress} role="status"><small>{activityNotice||"Waiting for a completion result from the activity."}</small>{storageError&&<small>Unable to save activity evidence.</small>}</div>} {coverage&&!completed&&<div className={s.activityProgress} role="status"><small>Page / slide coverage: {watched}% / {coverageThreshold}% required</small><progress max={100} value={watched}/>{storageError&&<small>Unable to save coverage.</small>}</div>} {native&&!completed&&<div className={s.activityProgress} role="status"><small>Playback completion: {watched}% / {threshold}% required</small><progress max={100} value={watched}/>{topic.type==='YouTube / Vimeo'&&<small>Embedded provider playback requires a supported tracking integration.</small>}{storageError&&<small className={s.error}>Unable to save playback evidence.</small>}</div>}</div>;
}
function CourseImage({course,banner=false}:{course:RecordRow;banner?:boolean}){const sources=(banner?[course.banner,course.thumbnail]:[course.thumbnail,course.banner]).filter(Boolean);const [failed,setFailed]=useState<string[]>([]);const src=sources.find(value=>!failed.includes(value));return <div className={banner?s.heroImage:s.cover}>{src?<img src={src} alt={course.name||'Course image'} onError={()=>setFailed(previous=>[...previous,src])}/>:!banner?<span aria-hidden="true">▤</span>:null}</div>}
function CourseCompletion({course,progress,onRate}:{course:RecordRow;progress:Progress;onRate:(rating:number,review:string)=>void}){
 const [rating,R]=useState(0),[review,W]=useState('');
 const rated=Number.isInteger(progress.rating)&&Number(progress.rating)>=1&&Number(progress.rating)<=5;
 return <section className={s.completionCard}><h2>Learning activities completed</h2><p>Learning progress: 100%. Complete the remaining requirements to finish this course.</p>
 {course.ratingsEnabled==='Yes'&&<div className={s.completionItem}><h3>Rate this course</h3>{rated?<p role="status">Rating submitted: {progress.rating} / 5</p>:<><div className={s.ratingStars} role="group" aria-label="Course rating">{[1,2,3,4,5].map(n=><button key={n} type="button" aria-label={n+' stars'} aria-pressed={rating===n} onClick={()=>R(n)}>{n<=rating?'★':'☆'}</button>)}</div><label>Review (optional)<textarea value={review} maxLength={1000} onChange={e=>W(e.target.value)}/></label><button type="button" disabled={!rating} onClick={()=>onRate(rating,review.trim())}>Submit rating</button></>}</div>}
 {course.feedbackEnabled==='Yes'&&<div className={s.completionItem}><h3>Course feedback</h3><p>Feedback submission is pending. The linked Survey &amp; Polling response integration is not yet available.</p></div>}
 </section>;
}
export default function LearnerDelivery(){const router=useRouter();const searchParams=useSearchParams();const requestedPage=searchParams?.get('view')||menus[0];const [session,S]=useState<ReturnType<typeof readSession>>(null),[data,D]=useState<Data>({}),[collapsed,C]=useState(false),[page,P]=useState(menus[0]),[selected,O]=useState(''),[view,V]=useState('list'),[tab,T]=useState('Overview'),[topicId,I]=useState(''),[panel,N]=useState('Content'),[query,Q]=useState(''),[filter,F]=useState('All Courses'),[year,Y]=useState(''),[term,H]=useState(''),[progress,G]=useState<Record<string,Progress>>({}),[error,E]=useState('');
const [courseIndex,setCourseIndex]=useState(true);
const [today,setToday]=useState('');
useEffect(()=>{const refresh=()=>setToday((()=>{const n=new Date();return n.getFullYear()+'-'+String(n.getMonth()+1).padStart(2,'0')+'-'+String(n.getDate()).padStart(2,'0')})());refresh();const timer=window.setInterval(refresh,30000);window.addEventListener('focus',refresh);return()=>{window.clearInterval(timer);window.removeEventListener('focus',refresh)}},[]);
useEffect(()=>{if(view!=='player')setCourseIndex(true)},[view]);
useEffect(()=>{const v=readSession();const institutionId=v?.institutionId;if(!v||!institutionId){router.replace('/');return}S(v);const refresh=()=>{D(load(institutionId))};refresh();C(innerWidth<700);const unsubscribe=subscribeFoundation(institutionId,D);window.addEventListener('focus',refresh);return()=>{unsubscribe();window.removeEventListener('focus',refresh)}},[router]);
const rows=(k:string)=>data[k]||[];const get=(k:string,id?:string)=>rows(k).find(r=>r.id===id);const name=(k:string,id?:string)=>get(k,id)?.name||'—';const user=resolveLearnerAccount(session,rows('users'));const academic=isAcademicTenant(session);const key=user&&session?`neurolxp-learner-progress:${session.institutionId}:${user.id}`:'';
useEffect(()=>{if(!key){G({});return}const refresh=()=>{try{G(JSON.parse(localStorage.getItem(key)||'{}'))}catch{G({})}};refresh();const listener=(event:StorageEvent)=>{if(event.key===key||event.key===null)refresh()};window.addEventListener('storage',listener);return()=>window.removeEventListener('storage',listener)},[key]);
// Next.js Link updates searchParams during client navigation, not necessarily popstate.
useEffect(()=>{
  P(menus.includes(requestedPage)?requestedPage:menus[0]);
  V('list');O('');E('');Q('');F('All Courses');Y('');H('');
},[requestedPage]);
const courseFor=(o:RecordRow)=>{const id=o.course||get('curriculumCourses',o.mapping)?.course;return id&&o.version?rows('courses').find(c=>c.id===id&&c.version===o.version):undefined};
const offerings=user&&isLearner(session)?rows('offerings').filter(o=>['Active','Scheduled','Completed'].includes(o.status)&&rows('registrations').some(r=>r.offering===o.id&&r.student===user.id&&liveRegistration(r))).flatMap(o=>{const c=courseFor(o);return c?[{o,c}]:[]}):[];
const current=offerings.find(x=>x.o.id===selected);const pkey=(o:RecordRow)=>o.id+':'+(o.version||'');const state=(o:RecordRow)=>progress[pkey(o)]||empty();const percent=(o:RecordRow,c:RecordRow)=>{const ts=topics(c).filter(required);return ts.length?Math.min(ts.every(t=>state(o).done.includes(t.id))?100:99,Math.round(ts.filter(t=>state(o).done.includes(t.id)).length/ts.length*100)):0};const pendingCompletion=(o:RecordRow,c:RecordRow)=>percent(o,c)===100&&((c.ratingsEnabled==='Yes'&&!(Number.isInteger(state(o).rating)&&Number(state(o).rating)>=1&&Number(state(o).rating)<=5))||c.feedbackEnabled==='Yes');const status=(o:RecordRow,c:RecordRow)=>percent(o,c)===100?(pendingCompletion(o,c)?'Completion Pending':'Completed'):(state(o).last||state(o).done.length>0)?'In Progress':'Not Started';const canPlay=(o:RecordRow,c:RecordRow)=>!!today&&!!user&&!!session?.institutionId&&prerequisiteOK(data,o,user.id,session.institutionId)&&(!o.releaseDate||today>=o.releaseDate)&&(!o.accessExpiry||today<=o.accessExpiry)&&['Active','Completed'].includes(o.status)&&!!o.version&&o.version===c.version&&(!o.start||o.start<=today);
const unlocked=(o:RecordRow,c:RecordRow,id:string)=>{const ts=topics(c),i=ts.findIndex(t=>t.id===id);if(i<0)return false;if(o.sequence!=='sequential')return true;let previous=ts.slice(0,i);if(o.sequenceLevel==='Unit'){const g=groups(c),j=g.findIndex(x=>x.lessons.some(l=>l.topics.some(t=>t.id===id)));previous=g.slice(0,j).flatMap(x=>x.lessons.flatMap(l=>l.topics))}else if(o.sequenceLevel==='Lesson'){const ls=groups(c).flatMap(g=>g.lessons),j=ls.findIndex(l=>l.topics.some(t=>t.id===id));previous=ls.slice(0,j).flatMap(l=>l.topics)}return previous.filter(required).every(t=>state(o).done.includes(t.id))};
const deadlineOK=(o:RecordRow)=>!o.deadline||o.lateCompletion==='yes'||Date.parse(today)<=Date.parse(o.deadline)+Math.max(0,Number(o.grace)||0)*86400000;
const catalogueCourse=(c:RecordRow|undefined)=>!!c&&['visible','published'].includes((c.status||'').toLowerCase())&&!c.supersededBy;
function enrol(o:RecordRow){if(!today||!session?.institutionId||!user)return;const d=load(session.institutionId),fresh=(d.offerings||[]).find(x=>x.id===o.id);const account=resolveLearnerAccount(session,d.users||[]);if(!fresh||!account||account.id!==user.id||!(d.courses||[]).some(c=>c.id===(fresh.course||(d.curriculumCourses||[]).find(m=>m.id===fresh.mapping)?.course)&&!!fresh.version&&c.version===fresh.version&&catalogueCourse(c))||!['Active','Scheduled'].includes(fresh.status)||!['self','approval'].includes(fresh.method)||!eligibleLearners(d,fresh).some(u=>u.id===user.id)||!prerequisiteOK(d,fresh,user.id,session.institutionId)||fresh.enrolOpen&&today<fresh.enrolOpen||fresh.enrolClose&&today>fresh.enrolClose){E('Enrolment eligibility, prerequisite or date restriction.');return}const rs=d.registrations||[];if(rs.some(r=>r.offering===o.id&&r.student===user.id)){E('Registration already exists.');return}if(Number(fresh.capacity)>0&&rs.filter(r=>r.offering===o.id&&(liveRegistration(r)||r.status==='Pending')).length>=Number(fresh.capacity)){E('Offering capacity reached.');return}const next={...d,registrations:[...rs,{id:crypto.randomUUID(),offering:o.id,student:user.id,status:fresh.method==='approval'?'Pending':'Saved',course:fresh.course||(d.curriculumCourses||[]).find(m=>m.id===fresh.mapping)?.course||'',version:fresh.version,courseVersion:fresh.version,programme:fresh.programme||'',curriculum:fresh.curriculum||'',curriculumVersion:fresh.curriculumVersion||'',syllabusId:fresh.syllabusId||'',syllabusVersion:fresh.syllabusVersion||'',enrolledAt:new Date().toISOString()}]};save(session.institutionId,next);D(next);E('')}
function update(o:RecordRow,patch:Partial<Progress>){if(!key||!current||current.o.id!==o.id||!canPlay(current.o,current.c))return false;try{const latest=JSON.parse(localStorage.getItem(key)||'{}') as Record<string,Progress>;const next={...latest,[pkey(o)]:{...(latest[pkey(o)]||empty()),...patch,...(patch.done?{done:[...new Set([...(latest[pkey(o)]?.done||[]),...patch.done])]}:{}),lastActivity:new Date().toISOString()}};localStorage.setItem(key,JSON.stringify(next));G(next);E('');return true}catch{E('Unable to save learning progress.');return false}}
useEffect(()=>{if(!key||view!=='player'||panel!=='Content'||!current||pendingCompletion(current.o,current.c)||!canPlay(current.o,current.c))return;const k=pkey(current.o);const timer=window.setInterval(()=>{if(document.visibilityState!=='visible'||!document.hasFocus())return;try{const latest=JSON.parse(localStorage.getItem(key)||'{}') as Record<string,Progress>;const old=latest[k]||empty();const next={...latest,[k]:{...old,seconds:(old.seconds||0)+15,lastActivity:new Date().toISOString()}};localStorage.setItem(key,JSON.stringify(next));G(next)}catch{E('Unable to save learning time.')}},15000);return()=>window.clearInterval(timer)},[key,view,panel,selected,topicId,current?.o.version,current?.o.status,today,data,user?.id,session?.institutionId,!!(current&&pendingCompletion(current.o,current.c))]);
function navigate(v:string){
  if(v==='My Learning Paths'){router.push('/course-management/learning-paths');return}
  if(!menus.includes(v))return;
  E('');P(v);V('list');O('');Q('');F('All Courses');Y('');H('');
  router.push('/course-management/learner?view='+encodeURIComponent(v));
}
function open(o:RecordRow){E('');O(o.id);T('Overview');V('overview')}
function play(o:RecordRow,c:RecordRow){if(!canPlay(o,c))return;const ts=topics(c);const id=ts.find(t=>t.id===state(o).last&&unlocked(o,c,t.id))?.id||ts.find(t=>unlocked(o,c,t.id))?.id;if(!id)return;I(id);update(o,{last:id});N('Content');V('player')}
const logout=()=>{sessionStorage.removeItem('neurolxp-course-session');router.replace('/')};const stats=(items:[string,string|number,string][]) => <div className={s.stats}>{items.map(([label,value,color])=><article key={label}><span style={{color}}>◉</span><small>{label}</small><strong style={{color}}>{value}</strong></article>)}</div>;
const bar=(v:number)=><div className={s.bar}><div style={{width:`${v}%`}}/></div>;
const cards=(list:typeof offerings)=><div className={s.cards}>{list.map(({o,c})=><article key={o.id}><CourseImage key={c.id+":"+(c.thumbnail||"").length+":"+(c.banner||"").length} course={c}/><small>{c.code}{academic&&c.credits?' · '+c.credits+' Credits':''}</small><h3>{c.name}</h3><small>{name('users',o.faculty)}</small><span>{status(o,c)} · {o.status}</span>{bar(percent(o,c))}<small>{percent(o,c)}% completed</small><button className={s.primary} onClick={()=>open(o)}>{state(o).last?'Resume Learning':'View Course'}</button></article>)}{!list.length&&<p>No matching assigned courses.</p>}</div>;
// Derive every learner view from the same institution-scoped, version-specific registrations.
const registrations=user?rows('registrations').filter(r=>r.student===user.id&&liveRegistration(r)):[];
const visibleGrades=(o:RecordRow)=>{
  const ownIds=new Set(registrations.filter(r=>r.offering===o.id).map(r=>r.id));
  return rows('grades').filter(r=>ownIds.has(r.registration)&&['Approved','Published'].includes(r.status));
};
const verifiedGrade=(o:RecordRow)=>{
  const list=visibleGrades(o);
  // Do not select an arbitrary result when multiple approved records disagree.
  return list.length&&list.every(r=>r.result===list[0].result&&r.grade===list[0].grade&&r.score===list[0].score)?list[0]:undefined;
};
const completed=offerings.filter(({o,c})=>status(o,c)==='Completed');
const inProgress=offerings.filter(({o,c})=>['In Progress','Completion Pending'].includes(status(o,c)));
const notStarted=offerings.filter(({o,c})=>status(o,c)==='Not Started');
const totalMinutes=Math.floor(offerings.reduce((total,{o})=>total+Math.max(0,Number(state(o).seconds)||0),0)/60);
const overall=offerings.length?Math.round(offerings.reduce((total,{o,c})=>total+percent(o,c),0)/offerings.length):0;
const passed=offerings.filter(({o})=>verifiedGrade(o)?.result==='Pass');
const passedCredits=new Map<string,number>();
for(const {c} of passed){const credit=Number(c.credits);if(c.credits&&Number.isFinite(credit)&&credit>=0)passedCredits.set(c.id,credit)}
const earnedCredits=[...passedCredits.values()].reduce((sum,n)=>sum+n,0);
const recordedResults=offerings.filter(({o})=>!!verifiedGrade(o)).length;
const pendingAssessments=offerings.reduce((sum,{o,c})=>sum+topics(c).filter(t=>t.type==='Assessment'&&!state(o).done.includes(t.id)).length,0);
type ScheduleItem={id:string;date:string;label:string;detail:string;offering:RecordRow};
const schedule:ScheduleItem[]=[];
const addSchedule=(o:RecordRow,date:string|undefined,label:string,detail:string,id:string)=>{
  if(date&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date)))schedule.push({id,date,label,detail,offering:o});
};
for(const {o,c} of offerings){
  addSchedule(o,o.start,'Course starts',c.name,o.id+':start');
  addSchedule(o,o.end,'Course ends',c.name,o.id+':end');
  addSchedule(o,o.deadline,'Completion deadline',c.name,o.id+':deadline');
  for(const activity of rows('sessions')){
    if(/cancelled|inactive|deleted|withdrawn|archived|draft|rejected/i.test(activity.status||''))continue;
    const allocated=activity.allocation?get('allocations',activity.allocation)?.offering:undefined;
    if(activity.allocation&&!allocated)continue;
    if(activity.offering&&allocated&&activity.offering!==allocated)continue;
    if((activity.offering||allocated)!==o.id)continue;
    addSchedule(o,activity.date,activity.name||'Teaching session',c.name+(activity.hours?' · '+activity.hours+' hours':''),o.id+':session:'+activity.id);
  }
}
schedule.sort((a,b)=>a.date.localeCompare(b.date)||a.label.localeCompare(b.label));
const upcoming=today?schedule.filter(item=>item.date>=today&&item.offering.status!=='Completed'):[];
const dateLabel=(value:string|undefined)=>{if(!value)return '—';const parsed=new Date(value.length===10?value+'T00:00:00':value);return Number.isNaN(parsed.getTime())?'—':parsed.toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});};
const matchesSearch=(c:RecordRow)=>`${c.name||''} ${c.code||''}`.toLowerCase().includes(query.trim().toLowerCase());
const available=user?rows('offerings').filter(o=>['Active','Scheduled'].includes(o.status)&&['self','approval'].includes(o.method)&&catalogueCourse(courseFor(o))&&eligibleLearners(data,o).some(u=>u.id===user.id)&&!offerings.some(x=>x.o.id===o.id)).flatMap(o=>{const c=courseFor(o);return c&&matchesSearch(c)?[{o,c}]:[]}):[];
const scheduleList=(items:ScheduleItem[],emptyText:string)=><div className={s.scheduleList}>{items.length?items.map(item=><article key={item.id} className={s.scheduleRow}><time dateTime={item.date}>{dateLabel(item.date)}</time><div><h3>{item.label}</h3><p>{item.detail}</p></div><button onClick={()=>open(item.offering)}>View course</button></article>):<p>{emptyText}</p>}</div>;
const learnerContext=[session?.institution,academic?get('programmes',user?.programme)?.name:undefined,academic?get('batches',user?.batch)?.name:undefined].filter(Boolean).join(' · ');
if(!session)return <p>Opening learning dashboard…</p>;
return <div className={shell.shell}><Sidebar collapsed={collapsed} moduleView courseView active="learner" onToggle={()=>C(!collapsed)} onNavigate={navigate} onLogout={logout}/><div className={shell.workspace}><Header institution={session.institution||''} onToggle={()=>C(!collapsed)} onLogout={logout}/><main className={s.main+(view==='player'&&!(current&&pendingCompletion(current.o,current.c))?' '+s.playerPage:'')}><small>Dashboard » Course Management » {page}{view!=='list'&&current?' » '+current.c.name:''}</small>{
!user||!isLearner(session)?<p>Access denied. An active learner account is required.</p>:<>
{error&&<p role="alert" className={s.error}>{error}</p>}
{view==='list'?<>
<h1>{page===menus[0]?`Welcome, ${user.name||'Learner'}!`:page}</h1>
<p>{learnerContext||session.role}</p>
{page===menus[0]?<>
  {stats([['Assigned Courses',offerings.length,'#2D4CC8'],['In Progress',inProgress.length,'#087D85'],['Completed',completed.length,'#218252'],['Overall Progress',overall+'%','#2D4CC8']])}
  <div className={s.heading}><h2>Continue Learning</h2><button onClick={()=>navigate('My Courses')}>View all courses</button></div>
  {cards([...inProgress].sort((a,b)=>(state(b.o).lastActivity||'').localeCompare(state(a.o).lastActivity||'')))}
  <h2>Assigned Courses</h2>{cards(notStarted)}
  <section className={s.card}>
    <div className={s.heading}><h2>Upcoming Activities</h2><button onClick={()=>navigate('Learning Schedule')}>View schedule</button></div>
    {scheduleList(upcoming.slice(0,5),'No upcoming course activities scheduled.')}
  </section>
</>:page===menus[1]||page===menus[4]?<>
  <div className={s.filters+(academic?'':' '+s.searchOnly)}>
    {academic&&<><label>Academic Year<select value={year} onChange={e=>{Y(e.target.value);H('')}}><option value="">All</option>{rows('years').map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
    <label>Semester<select value={term} onChange={e=>H(e.target.value)}><option value="">All</option>{rows('terms').filter(r=>!year||r.year===year).map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label></>}
    <label>Search<input value={query} onChange={e=>Q(e.target.value)} placeholder="Search course name or code"/></label>
  </div>
  {page===menus[1]?<>
    <div className={s.tabs}>{['All Courses','In Progress','Completion Pending','Not Started','Completed'].map(t=><button key={t} className={filter===t?s.active:''} onClick={()=>F(t)}>{t}</button>)}</div>
    {cards(offerings.filter(({o,c})=>(!year||o.year===year)&&(!term||o.term===term)&&(filter==='All Courses'||status(o,c)===filter)&&matchesSearch(c)))}
  </>:<section className={s.card}>
    <h2>Completed Courses</h2>
    {completed.filter(({o,c})=>(!year||o.year===year)&&(!term||o.term===term)&&matchesSearch(c)).length?(
      <div className={s.historyList}>
        {completed.filter(({o,c})=>(!year||o.year===year)&&(!term||o.term===term)&&matchesSearch(c)).sort((a,b)=>(state(b.o).lastActivity||'').localeCompare(state(a.o).lastActivity||'')).map(({o,c})=><article className={s.historyRow} key={o.id}>
          <div><h3>{c.name}</h3><small>{c.code} · Version {o.version}</small></div>
          <div><small>Last activity</small><p>{dateLabel(state(o).lastActivity)}</p></div>
          <div><small>Learning time</small><p>{Math.floor((state(o).seconds||0)/60)} min</p></div>
          <button onClick={()=>open(o)}>View course</button>
        </article>)}
      </div>
    ):<p>No completed courses matching your filters.</p>}
  </section>}
</>:page===menus[2]?<>
  <div className={s.filters+' '+s.searchOnly}><label>Search catalogue<input value={query} onChange={e=>Q(e.target.value)} placeholder="Search course name or code"/></label></div>
  <h2>Assigned catalogue</h2>{cards(offerings.filter(({c})=>matchesSearch(c)))}
  <h2>Available offerings</h2>
  {available.length?<div className={s.cards}>{available.map(({o,c})=>{
    const existing=rows('registrations').find(r=>r.offering===o.id&&r.student===user.id);
    const reason=!today?'Checking access':existing?'Request recorded':o.enrolOpen&&today<o.enrolOpen?'Enrolment not open':o.enrolClose&&today>o.enrolClose?'Enrolment closed':!prerequisiteOK(data,o,user.id,session.institutionId||'')?'Prerequisite incomplete':Number(o.capacity)>0&&rows('registrations').filter(r=>r.offering===o.id&&(liveRegistration(r)||r.status==='Pending')).length>=Number(o.capacity)?'Offering full':'';
    return <article key={o.id}><CourseImage course={c}/><small>{c.code} · Version {o.version}</small><h3>{c.name}</h3><p>{dateLabel(o.start)} – {dateLabel(o.end)}</p><button className={s.primary} disabled={!!reason} onClick={()=>enrol(o)}>{reason||(o.method==='approval'?'Request enrolment':'Enrol')}</button></article>
  })}</div>:<section className={s.card}><p>No matching published offerings available for enrolment.</p></section>}
</>:page===menus[3]?<>
  <section className={s.card}><h2>Upcoming Activities</h2>{scheduleList(upcoming,'No upcoming course activities scheduled.')}</section>
  <section className={s.card}><h2>Offering Schedule</h2>
    {offerings.length?offerings.map(({o,c})=><article key={o.id} className={s.scheduleRow}><div><h3>{c.name}</h3><small>{o.status} · Version {o.version}</small></div><div><small>Start – End</small><p>{dateLabel(o.start)} – {dateLabel(o.end)}</p>{o.deadline&&<small>Deadline: {dateLabel(o.deadline)}</small>}</div><button onClick={()=>open(o)}>View course</button></article>):<p>No course offerings assigned.</p>}
  </section>
  {schedule.some(item=>!!today&&item.date<today)&&<section className={s.card}><h2>Previous Activities</h2>{scheduleList(schedule.filter(item=>item.date<today).reverse(),'No previous activities.')}</section>}
</>:<>
  {stats([['Courses',offerings.length,'#2D4CC8'],['Learning Time',totalMinutes+' min','#087D85'],['Overall Progress',overall+'%','#2D4CC8'],['Completed',completed.length,'#218252']])}
  <section className={s.card}><h2>Course Progress</h2>
    {offerings.length?offerings.map(({o,c})=><div key={o.id} className={s.performanceRow}><div className={s.heading}><h3>{c.name}</h3><small>{status(o,c)} · {percent(o,c)}%</small></div>{bar(percent(o,c))}<div className={s.heading}><small>{Math.floor((state(o).seconds||0)/60)} min · Last activity: {dateLabel(state(o).lastActivity)}</small><button onClick={()=>open(o)}>View course</button></div></div>):<p>No assigned course progress available.</p>}
  </section>
  <section className={s.card}><h2>Assessment & Results</h2>
    <p>{pendingAssessments} assessment activities without recorded topic completion.</p>
    {recordedResults>0?<>
      {stats([['Recorded course results',recordedResults,'#2D4CC8'],['Passed course offerings',passed.length,'#218252'],...(academic?[['Passed course credits',earnedCredits,'#67096E'] as [string,number,string]]:[])])}
      {offerings.filter(({o})=>visibleGrades(o).length).map(({o,c})=>{const grade=verifiedGrade(o);return <div className={s.historyRow} key={o.id}><h3>{c.name}</h3>{grade?<><p>{grade.result||'Result not recorded'}{grade.grade?' · Grade '+grade.grade:''}</p><p>{grade.score?grade.score+'%':'Score not recorded'}</p></>:<p>Conflicting approved results require review.</p>}</div>})}
      {academic&&<small>Passed course credits use approved or published results for distinct course IDs. This is not a final credit or graduation audit.</small>}
    </>:<p>No verified course results available yet.</p>}
    <small>Detailed assessment attempts and external activity results require their respective module integration.</small>
  </section>
</>}
</>:current&&(()=>{const {o,c}=current;const ts=topics(c);const t=ts.find(x=>x.id===topicId);const idx=ts.findIndex(x=>x.id===topicId);const go=(id:string)=>{if(!canPlay(o,c)||!unlocked(o,c,id)){E('Learning access is unavailable or previous required learning is incomplete.');return}I(id);N('Content');update(o,{last:id})};return pendingCompletion(o,c)&&canPlay(o,c)?<><button onClick={()=>V('list')}>Back to courses</button><h1>{c.name}</h1><CourseCompletion key={pkey(o)} course={c} progress={state(o)} onRate={(rating,review)=>{if(c.ratingsEnabled==='Yes'&&percent(o,c)===100&&Number.isInteger(rating)&&rating>=1&&rating<=5&&!state(o).ratedAt)update(o,{rating,review,ratedAt:new Date().toISOString()})}}/></>:view==='overview'?<><button onClick={()=>V('list')}>Back</button><div className={s.hero}>{(c.banner||c.thumbnail)&&<CourseImage key={c.id} course={c} banner/>}<small>{c.code} · Version {o.version||'—'}</small><h1>{c.name}</h1><p>{academic&&c.credits?c.credits+' Credits · ':''}{name('users',o.faculty)}</p><p>Course Progress · {percent(o,c)}%</p>{bar(percent(o,c))}<button disabled={!canPlay(o,c)||!ts.length} onClick={()=>play(o,c)}>{state(o).last?'Resume Learning':'Start Learning'}</button>{!canPlay(o,c)&&<p>Learning unavailable: check the offering dates, access expiry and mandatory prerequisites.</p>}</div>{stats([['Units',groups(c).length,'#2D4CC8'],['Topics',ts.length,'#2D4CC8'],['Assessments',ts.filter(t=>t.type==='Assessment').length,'#2D4CC8'],...(academic?[['Credits',c.credits||'—','#2D4CC8'] as [string,string,string]]:[])])}<div className={s.tabs}>{['Overview','Course Content','Learning Outcomes','Assessments','Faculty','Resources'].map(v=><button key={v} className={tab===v?s.active:''} onClick={()=>T(v)}>{v}</button>)}</div><div className={s.card}><h2>{tab}</h2>{tab==='Overview'?<><p>{c.description||'No description available.'}</p><p>Delivery Mode: {o.mode||'—'}{academic?' · Academic Year: '+name('years',o.year):''}</p></>:tab==='Course Content'?groups(c).map(g=><details key={g.id}><summary>{g.title}</summary>{g.lessons.map(l=><div key={l.id}><h3>{l.title}</h3>{l.topics.map(t=><p key={t.id}>{t.title}</p>)}</div>)}</details>):tab==='Learning Outcomes'?rows('cos').filter(r=>r.course===c.id).map(r=><p key={r.id}>{r.code} · {r.name||r.description}</p>):tab==='Faculty'?<p>{name('users',o.faculty)} · Primary Faculty<br/>{o.additional&&name('users',o.additional)}</p>:ts.filter(t=>tab==='Assessments'?t.type==='Assessment':!!(t.fileKey||t.source)).map(t=><p key={t.id}>{t.title}</p>)}</div></>:t&&canPlay(o,c)&&unlocked(o,c,t.id)?<><div className={s.heading}><h1 title={c.name}>{c.name}</h1><button type="button" onClick={()=>setCourseIndex(v=>!v)} aria-expanded={courseIndex}>{courseIndex?"Hide course content":"Course content"}</button><button onClick={()=>V('overview')}>Course Overview</button></div><div className={s.playerProgress}><small>{percent(o,c)}% Completed</small>{bar(percent(o,c))}</div><div className={s.player+(!courseIndex?" "+s.indexHidden:"")}><aside className={s.card} hidden={!courseIndex}><h2>Course Content</h2>{groups(c).map((g,gi)=><details key={g.id} open><summary>{g.title||structureLabel(c,'chapter')+' '+(gi+1)}</summary>{g.lessons.map((l,li)=><div key={l.id}><h3>{l.title||structureLabel(c,'lesson')+' '+(li+1)}</h3>{l.topics.map((x,xi)=><button key={x.id} className={x.id===t.id?s.active:''} disabled={!unlocked(o,c,x.id)} onClick={()=>go(x.id)}>{!unlocked(o,c,x.id)?'🔒 ':''}{state(o).done.includes(x.id)?'✓':'○'} {x.title||structureLabel(c,'topic')+' '+(xi+1)}</button>)}</div>)}</details>)}</aside><section className={s.card}><div className={s.topicHeading}><h2>{t.title}</h2><small>{t.type}</small></div><div className={s.playerBody}>{panel==='Content'?<Preview key={t.id} topic={t} download={o.download==="yes"} videoDownload={o.videoDownload==="yes"} trackingKey={key+":"+pkey(o)+":"+t.id+":media"} scormProgressKey={key?"neurolxp-scorm-progress:"+JSON.stringify([session.institutionId,user.id,o.id,c.id,o.version,t.id]):""} completed={state(o).done.includes(t.id)} onComplete={()=>{if(state(o).done.includes(t.id))return true;if(!deadlineOK(o)||!unlocked(o,c,t.id))return false;return update(o,{done:[t.id]})}}/>:panel==='My Notes'?<textarea value={state(o).notes[t.id]||''} onChange={e=>update(o,{notes:{...state(o).notes,[t.id]:e.target.value}})} placeholder="Write your personal learning notes…"/>:<p>{t.description||'No additional resource description.'}</p>}</div><div className={s.heading}><small>Learning time: {Math.floor((state(o).seconds||0)/60)} min</small><button disabled={o.bookmarkPermission==='no'} onClick={()=>update(o,{bookmarks:state(o).bookmarks?.includes(t.id)?state(o).bookmarks!.filter(id=>id!==t.id):[...(state(o).bookmarks||[]),t.id]})}>{state(o).bookmarks?.includes(t.id)?'Remove Bookmark':'Bookmark Topic'}</button></div><div className={s.tabs}>{['Content',...(o.notesPermission==='no'?[]:['My Notes']),'Resources'].map(v=><button key={v} className={panel===v?s.active:''} onClick={()=>N(v)}>{v}</button>)}</div><div className={s.heading}><button disabled={idx===0} onClick={()=>go(ts[idx-1].id)}>Back</button><button disabled={!deadlineOK(o)||!manual(t)||state(o).done.includes(t.id)} onClick={()=>update(o,{done:[...new Set([...state(o).done,t.id])]})}>{state(o).done.includes(t.id)?'Completed':manual(t)?'Mark Complete':'Awaiting Completion'}</button><button className={s.primary} disabled={idx===ts.length-1||!unlocked(o,c,ts[idx+1]?.id||'')} onClick={()=>go(ts[idx+1].id)}>Next</button></div>{!manual(t)&&!state(o).done.includes(t.id)&&<small>{['Video File','Audio / Podcast','Screen Recording'].includes(t.type)?'Complete the required playback to unlock the next activity.':'Completion requires the configured activity integration.'}</small>}</section></div></>:<p>Learning content unavailable.</p>})()}{view!=='list'&&!current&&<div className={s.card}><p>This offering is no longer accessible or its assigned course version is unavailable.</p><button onClick={()=>V('list')}>Back to courses</button></div>}</>}</main></div></div>}
