import type {Data,RecordRow} from '../../foundation/store';
import type {Topic,Chapter} from '../create-course/content';

export type Resource={
  id:string;
  title:string;
  owner:string;
  department:string;
  scope:string;
  status:string;
  version:string;
  topic:Topic;
  course:string;
  created:string;
  language:string;
  tags:string;
  root?:string;
  school?:string;
  updated?:string;
};

export function canonicalOwner(
  data:Data,
  value:string
):string{
  const key=(value||'').trim();

  if(!key)return '';

  return (data.users||[]).find(
    u=>u.id===key||
    (u.email||'').trim().toLowerCase()===key.toLowerCase()
  )?.id||key;
}

export function resources(data:Data):Resource[]{
  const result:Resource[]=[];

  // Preserve independently created library resources.
  for(const r of data.contentLibrary||[]){
    try{
      result.push({
        ...r,
        course:r.course||'',
        owner:canonicalOwner(data,r.owner),
        topic:JSON.parse(r.topic)
      } as Resource);
    }catch{}
  }

  // Collect resources under their respective course folders.
  for(const c of data.courses||[]){
    if(![
      'Visible',
      'Published',
      'Draft',
      'Pending Review',
      'Under Review',
      'Awaiting Approval'
    ].includes(c.status))continue;

    try{
      const chapters=JSON.parse(
        c.structure||'[]'
      ) as Chapter[];

      const topics=chapters.flatMap(
        chapter=>chapter.lessons.flatMap(
          lesson=>lesson.topics
        )
      );

      for(const t of topics){
        if(
          !t.document&&
          !t.fileKey&&
          !t.source&&
          !t.config
        )continue;

        const resourceId=c.id+':'+t.id;

        // Prevent duplicate entries for the same course topic,
        // without hiding resources reused in other courses.
        if(result.some(
          r=>r.course===c.id&&(
            r.id===resourceId||
            r.topic.id===t.id
          )
        ))continue;

        result.push({
          id:resourceId,
          title:t.title,
          owner:canonicalOwner(
            data,
            c.owner||c.author||c.createdBy||''
          ),
          department:c.department||'',
          scope:'Private',
          status:[
            'Visible',
            'Published'
          ].includes(c.status)?'Published':'Draft',
          version:c.version||'1',
          topic:t,
          course:c.id,
          created:
            c.createdAt||
            c.created||
            c.submittedAt||
            '',
          language:c.language||'',
          tags:''
        });
      }
    }catch{}
  }

  return result;
}

export function accessible(
  r:Resource,
  user:string,
  department:string,
  admin:boolean
){
  return admin||
    r.owner===user||
    r.status==='Published'&&(
      r.scope==='Institution'||
      r.scope==='Department'&&
      !!department&&
      r.department===department
    );
}

export function encode(r:Resource):RecordRow{
  return {
    ...r,
    root:r.root||r.id,
    school:r.school||'',
    updated:r.updated||r.created,
    topic:JSON.stringify(r.topic)
  };
}