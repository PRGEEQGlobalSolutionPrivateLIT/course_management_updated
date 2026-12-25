import type {Data,RecordRow} from '../../foundation/store';
import {resources,accessible} from '../content-library/repository';
export const active=(r:RecordRow)=>!['deleted','archived','inactive','cancelled'].includes((r.status||'').toLowerCase());
export const published=(r:RecordRow)=>['Visible','Published'].includes(r.status);
export const pending=(r:RecordRow)=>['Pending Review','Under Review','Awaiting Approval','Revision Required'].includes(r.status);
export const rows=(d:Data,k:string)=>(d[k]||[]).filter(active);
export const get=(d:Data,k:string,id?:string)=>rows(d,k).find(r=>r.id===id);
export const name=(d:Data,k:string,id?:string)=>get(d,k,id)?.name||id||'—';
export const courseId=(d:Data,o:RecordRow)=>o.course||get(d,'curriculumCourses',o.mapping)?.course||'';
export const programme=(d:Data,c:RecordRow)=>c.assessmentProgramme||c.programme||get(d,'curricula',c.assessmentCurriculum)?.programme||'';
export const department=(d:Data,c:RecordRow)=>c.department||get(d,'programmes',programme(d,c))?.department||'';
export const date=(v?:string)=>v&&Number.isFinite(Date.parse(v))?new Date(v).toLocaleDateString():'—';
export const topics=(c:RecordRow):{id:string;title:string;type:string;document?:string;fileKey?:string;source?:string;config?:string}[]=>{try{return JSON.parse(c.structure||'[]').flatMap((ch:any)=>ch.lessons.flatMap((l:any)=>l.topics))}catch{return []}};
export function reportResources(d:Data,courses:RecordRow[],uid:string,dept:string,admin:boolean){return resources(d).filter(r=>accessible(r,uid,dept,admin)).map(r=>({...r,usage:courses.filter(c=>c.id===r.course||topics(c).some(t=>!!t.document&&t.document===r.topic.document||!!t.fileKey&&t.fileKey===r.topic.fileKey)).length}));}
export function reviewDays(c:RecordRow){const a=Date.parse(c.submittedAt||''),b=Date.parse(c.publishedAt||'');return Number.isFinite(a)&&Number.isFinite(b)&&b>=a?((b-a)/86400000).toFixed(1)+' days':'—'}
export type ReportTable={headers:string[];records:string[][]};
