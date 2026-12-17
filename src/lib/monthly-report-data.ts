import {mediaReportAt} from "./media-history";
import {finalMetrics,mediaStage,metricValue,stageCopy} from "./media-final-results";
import {supabase} from "./supabase";
import {reportBrands} from "./report-branding";
import {formatCairoStamp,formatReportRange} from "./report-clock";
import {CONTENT_HEADERS,contentReportRows,type ContentTask} from "./content-report";
import {type DepartmentSheet,type ReportHour} from "./seo-monthly-export";
import {cairoDate,inReportPeriod,campaignOverlaps,inCompanyMonth,companyMonthKey,companyMonthRange,type ReportPeriod} from "./report-period";
export type Department="content"|"seo"|"media";
export type ReportPerson={id:string;name:string;brand?:string};
export const MEDIA_REPORT_HEADERS=["التاريخ","رابط البوست","الهدف","تفاصيل الحملة","حالة الاعتماد النهائي",...finalMetrics.map(([,ar])=>ar),"المصروف الفعلي","ملاحظات النتائج"];
type Row=(string|number)[];
type RecordRow=Record<string,any>;
const status:Record<string,string>={todo:"لم يبدأ",in_progress:"جاري التنفيذ",tomorrow:"غدًا",waiting_review:"بانتظار المراجعة",pending_review:"بانتظار المراجعة",changes_requested:"مطلوب تعديل",approved:"تم الاعتماد",draft:"مسودة",assigned:"توزيع",reassigned:"إعادة توزيع",updated:"تحديث",deleted:"محذوف"};
const label=(v:unknown)=>status[String(v)]||String(v??"");
const str=(v:unknown)=>v==null?"":String(v);
const lines=(...s:(string|false|undefined)[])=>s.filter(Boolean).join("\n");
const stamp=formatCairoStamp;
const mins=(v:number)=>String(Math.floor(v/60)).padStart(2,"0")+":"+String(v%60).padStart(2,"0");
async function pages(query:(from:number,to:number)=>PromiseLike<{data:RecordRow[]|null;error:unknown}>){
 const all:RecordRow[]=[];for(let from=0;;from+=500){const r=await query(from,from+499);if(r.error)throw r.error;const data=r.data||[];all.push(...data);if(data.length<500)return all;}
}
function chunks<T>(items:T[],size=100){const out:T[][]=[];for(let i=0;i<items.length;i+=size)out.push(items.slice(i,i+size));return out;}
async function content(person:ReportPerson,period:ReportPeriod,brands:unknown[]):Promise<Row[]>{
 const tasks=await pages((a,b)=>supabase.from("stc_tasks").select("*").eq("assignee_id",person.id).is("deleted_at",null).order("id").range(a,b));
 const events:RecordRow[]=[],comments:RecordRow[]=[],attachments:RecordRow[]=[];
 const {first,next}=period;
 // Widen UTC range, then use Cairo calendar dates; no DST assumption.
 const start=new Date(Date.parse(first+"T00:00:00Z")-86400000).toISOString(),end=new Date(Date.parse(next+"T00:00:00Z")+86400000).toISOString();
 for(const ids of chunks(tasks.map(t=>t.id))){
  const [e,c,f]=await Promise.all([
   pages((a,b)=>supabase.from("stc_events").select("id,task_id,action,created_at,details").in("task_id",ids).lt("created_at",end).order("id").range(a,b)),
   pages((a,b)=>supabase.from("stc_comments").select("id,task_id,body,created_at").is("deleted_at",null).in("task_id",ids).gte("created_at",start).lt("created_at",end).order("id").range(a,b)),
   pages((a,b)=>supabase.from("stc_attachments").select("id,task_id,filename,size,created_at").in("task_id",ids).gte("created_at",start).lt("created_at",end).order("id").range(a,b))
  ]);events.push(...e);comments.push(...c.filter(x=>inReportPeriod(x.created_at,period)));attachments.push(...f.filter(x=>inReportPeriod(x.created_at,period)));
 }
 return contentReportRows(tasks as ContentTask[],events as Parameters<typeof contentReportRows>[1],comments as Parameters<typeof contentReportRows>[2],attachments as Parameters<typeof contentReportRows>[3],period,b=>brands.push(b));
}
export async function loadSeoDaily(person:ReportPerson,period:ReportPeriod){
 const {first,next}=period;
 const hours=await pages((a,b)=>supabase.from("stc_seo_hours").select("work_date,start_minutes,end_minutes,activities").eq("profile_id",person.id).gte("work_date",first).lt("work_date",next).order("id").range(a,b));
 const work:ReportHour[]=hours.map(h=>({work_date:h.work_date,start_minutes:h.start_minutes,end_minutes:h.end_minutes,activities:h.activities}));
 return {hours:work};
}
async function seo(person:ReportPerson,period:ReportPeriod,dailyOnly=false):Promise<Row[]>{
 if(dailyOnly){
  const {hours}=await loadSeoDaily(person,period);
  const rows:Row[]=[["","إجمالي الساعات","ساعات الفترة","","",mins(hours.reduce((n,x)=>n+x.end_minutes-x.start_minutes,0))]];
  for(const h of hours.sort((a,b)=>a.work_date.localeCompare(b.work_date)||a.start_minutes-b.start_minutes))rows.push([h.work_date,"فترة عمل",formatReportRange(h.start_minutes,h.end_minutes),h.activities,"",mins(h.end_minutes-h.start_minutes)]);
  return rows;
 }
 const months:string[]=[];
 for(let m=companyMonthKey(period.first);m<=companyMonthKey(period.last);m=companyMonthKey(companyMonthRange(m).next))months.push(m);
 const rows:Row[]=[];
 for(const month of months){
  const allTargets=await pages((a,b)=>supabase.from("stc_seo_targets").select("*").eq("profile_id",person.id).eq("month_key",month).order("id").range(a,b));
   const targets=allTargets.filter(t=>!t.archived_at||cairoDate(t.archived_at)>period.last);
  const progress:RecordRow[]=[];
  for(const ids of chunks(targets.map(t=>t.id)))progress.push(...await pages((a,b)=>supabase.from("stc_seo_progress").select("target_id,work_date,done_count,note").in("target_id",ids).gte("work_date",period.first).lt("work_date",period.next).order("id").range(a,b)));
  for(const t of targets){
   const entries=progress.filter(x=>x.target_id===t.id&&inCompanyMonth(String(x.work_date),month));
   const done=entries.reduce((n,x)=>n+Number(x.done_count),0);
   const qualitative=t.target_count==null;
   const daily=t.cadence==="daily";
   const state=qualitative?(done>0?"تم التنفيذ":"لم يتم التنفيذ"):daily?"تارجت يومي":done>=t.target_count?"تم التنفيذ":"لسه ناقص";
   rows.push([month,daily?"تارجت يومي":"تارجت شهري",t.title,lines(t.details,qualitative?"مهمة بدون عدد":"المطلوب: "+t.target_count,entries.map(e=>e.work_date+" · "+(qualitative?(e.done_count>0?"تم التنفيذ":"لم يتم التنفيذ"):e.done_count)+(e.note?" · "+e.note:"")).join("\n")),state,qualitative?"":done]);
  }
 }
 return rows;
}
async function media(person:ReportPerson,period:ReportPeriod,brands:unknown[]):Promise<Row[]>{
 const briefs=await pages((a,b)=>supabase.from("stc_media_briefs").select("*").eq("profile_id",person.id).is("deleted_at",null).order("id").range(a,b));
 const reports:RecordRow[]=[],history:RecordRow[]=[];
 for(const ids of chunks(briefs.map(x=>x.id))){const [r,h]=await Promise.all([pages((a,b)=>supabase.from("stc_media_submissions").select("*").in("brief_id",ids).order("id").range(a,b)),pages((a,b)=>supabase.from("stc_media_submission_history").select("brief_id,snapshot,archived_at").in("brief_id",ids).order("id").range(a,b))]);reports.push(...r);history.push(...h);}
 const {first}=period,rows:Row[]=[];
 for(const x of briefs){const r=mediaReportAt(x.id,reports.find(t=>t.brief_id===x.id),history as Parameters<typeof mediaReportAt>[2],period);
  const overlap=campaignOverlaps(r?.start_date,r?.end_date,period);
  if(!inReportPeriod(x.created_at,period)&&!inReportPeriod(x.updated_at,period)&&!inReportPeriod(r?.created_at,period)&&!inReportPeriod(r?.updated_at,period)&&!overlap)continue;
  const date=inReportPeriod(x.created_at,period)?stamp(x.created_at):overlap?(r!.start_date<first?first:r!.start_date):inReportPeriod(r?.created_at,period)?stamp(r!.created_at):inReportPeriod(r?.updated_at,period)?stamp(r!.updated_at):stamp(x.updated_at);
  brands.push(x.report_brand);
  rows.push([date,r?.campaign_post||x.post_url,r?.campaign_goal||x.goal||x.instructions||"",lines(r&&"الفترة: "+str(r.start_date)+" – "+str(r.end_date),r?.daily_budget!=null&&"الميزانية اليومية: "+r.daily_budget+" "+r.currency,r&&"حالة الخطة: "+label(r.status),r?.note),stageCopy[mediaStage(r)].ar,...finalMetrics.map(([key])=>metricValue(r?.[key],key==="final_engagement_rate")),r?.final_actual_spend!=null?`${r.final_actual_spend} ${r.currency}`:r?.actual_spend!=null?`${r.actual_spend} ${r.currency}`:"—",lines(r?.final_notes,r?.results,r?.results_count!=null&&"عدد النتائج: "+r.results_count+" "+(r.result_label||""),r?.final_review_note)]);
 }
 return rows.sort((a,b)=>String(a[0]).localeCompare(String(b[0])));
}
export async function monthlyReport(department:Department,people:ReportPerson[],period:ReportPeriod,dailyOnly=false):Promise<DepartmentSheet[]>{
 if(!people.length)throw Error("مفيش موظفين متاحين للتقرير.");
 const title={content:"المحتوى والتصميم",seo:"SEO",media:"Media Buying"}[department];
 const result:DepartmentSheet[]=[];
 for(const person of people){const brands:unknown[]=department==="seo"?[person.brand]:[];const rows=await (department==="content"?content(person,period,brands):department==="seo"?seo(person,period,dailyOnly):media(person,period,brands));
  result.push({name:person.name,brands:reportBrands(brands),subtitle:person.name+" | "+(person.brand||title)+" | "+period.label,rows:department==="content"||department==="media"?rows:rows.length?rows:[["","لا توجد بيانات مسجلة","","","",""]],...(department==="content"?{kind:"content" as const,headers:CONTENT_HEADERS}:department==="media"?{kind:"media" as const,headers:MEDIA_REPORT_HEADERS}: {})});}
 return result;
}
