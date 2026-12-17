import {mediaReportAt} from "./media-history";
import {finalMetrics,mediaStage,metricValue,stageCopy} from "./media-final-results";
import {validWorkPeriod} from "./seo-hours";
import {workCategories,workCategoryEnglish,isWorkCategory,workCategoryKey} from "./work-categories";
import {supabase} from "./supabase";
import type {PdfDepartment} from "./weekly-pdf-sections";
import {cairoDate,inReportPeriod,campaignOverlaps,companyMonthRange,inCompanyMonth,type ReportPeriod} from "./report-period";
export type Brand="stc"|"ichem";
export type WeeklyDepartment="all"|"content"|"seo"|"media";
export type Usage={id:string;task_id:string;quantity:number;state:string;activity_date:string;note:string};
export type WeeklyRow=(string|number)[];export type WeeklySection={title:string;headers:string[];rows:WeeklyRow[];chart?:"seo-target";layout?:"member-contributions"|"media-results"};
export type WeeklyPayload={brand:Brand;first:string;last:string;sections:WeeklySection[];notes:string;department?:WeeklyDepartment;formatVersion?:2;softwareTiming?:SoftwareTiming};
export const brandName=(brand:Brand)=>brand==="stc"?"STC":"iChem";
export const brandLogo=(brand:Brand)=>brand==="stc"?"/stc-logo.png":"/ichem-logo.png";
export const platforms=["Facebook","Instagram","LinkedIn","TikTok","YouTube"] as const;
export const states=[["published","Published"],["used","Used"],["scheduled","Scheduled"],["not_used","Not used yet"],["cancelled","Will not be used"]] as const;
export const cats=workCategoryEnglish;
async function pages(query:(a:number,b:number)=>PromiseLike<{data:any[]|null;error:unknown}>){const rows:any[]=[];for(let a=0;;a+=500){const r=await query(a,a+499);if(r.error)throw r.error;const d=r.data||[];rows.push(...d);if(d.length<500)return rows;}}
export async function loadWeeklySource(){
 const [tasks,events,team,usage,profiles,hours,briefs,submissions,seoTargets,seoProgress,mediaHistory,mediaProfiles]=await Promise.all([
 pages((a,b)=>supabase.from("stc_tasks").select("*").is("deleted_at",null).order("id").range(a,b)),
 pages((a,b)=>supabase.from("stc_events").select("id,task_id,actor_id,action,created_at,details").in("action",["assigned","reassigned","in_progress","waiting_review","changes_requested","approved","tomorrow","updated"]).order("id").range(a,b)),
 pages((a,b)=>supabase.from("stc_members").select("id,display_name,shared_team,role,active").order("id").range(a,b)),
 pages((a,b)=>supabase.from("stc_deliverable_usage").select("*").order("id").range(a,b)),
 pages((a,b)=>supabase.from("stc_seo_profiles").select("id,brand,display_name,member_id").order("id").range(a,b)),
 pages((a,b)=>supabase.from("stc_seo_hours").select("id,profile_id,work_date,start_minutes,end_minutes,activities").order("id").range(a,b)),
 pages((a,b)=>supabase.from("stc_media_briefs").select("*").is("deleted_at",null).order("id").range(a,b)),
 pages((a,b)=>supabase.from("stc_media_submissions").select("*").order("id").range(a,b)),
 pages((a,b)=>supabase.from("stc_seo_targets").select("id,profile_id,month_key,title,target_count,cadence,archived_at").order("id").range(a,b)),
 pages((a,b)=>supabase.from("stc_seo_progress").select("id,target_id,work_date,done_count").order("id").range(a,b)),
 pages((a,b)=>supabase.from("stc_media_submission_history").select("brief_id,snapshot,archived_at").order("id").range(a,b)),
 pages((a,b)=>supabase.from("stc_media_profiles").select("id,member_id").order("id").range(a,b))]);
 return {tasks,events,team,usage:usage as Usage[],profiles,hours,briefs,submissions,seoTargets,seoProgress,mediaHistory,mediaProfiles};
}
export type WeeklySource=Omit<Awaited<ReturnType<typeof loadWeeklySource>>,"mediaHistory"|"mediaProfiles">&{mediaHistory?:any[];mediaProfiles?:any[]};
export type Allocation={published:string;next:string;unused:string;note?:string};
export type Carryover=Record<string,number>;
export function carryoverFromArchives(archives:readonly {payload:WeeklyPayload;created_at:string}[],brand:Brand,period:ReportPeriod):Carryover{
 const d=(s:string)=>Date.parse(s+"T00:00:00Z");
 if(d(period.last)-d(period.first)!==6*86400000)return {};
 const previous=archives.filter(a=>a.payload.brand===brand&&d(a.payload.last)===d(period.first)-86400000&&d(a.payload.last)-d(a.payload.first)===6*86400000&&Array.isArray(a.payload.sections)&&a.payload.sections.some(s=>s.title.includes("Deliverables Utilization"))).sort((a,b)=>b.created_at.localeCompare(a.created_at))[0];
 const section=previous?.payload.sections.find(s=>s.title.includes("Deliverables Utilization"));if(!section)return {};
 const next=section.headers.indexOf("Next week");if(next<0)return {};
 const out:Carryover={};for(const row of section.rows){const key=workCategoryKey(row[0]),quantity=Number(row[next]);if(key&&Number.isSafeInteger(quantity)&&quantity>0)out[key]=quantity;}
 return out;
}
export type CategoryTotal={key:string;label:string;total:number};
/** Use canonical category order internally; presentation hides unused categories. */
export function completeCategoryRows(rows:readonly CategoryTotal[]):CategoryTotal[]{
 const map=new Map(rows.map(r=>[r.key,r.total]));
 return workCategories.map(([key,,label])=>({key,label,total:map.get(key)||0}));
}
export function weeklyUsageRows(rows:CategoryTotal[],carry:Carryover={},includeEmpty=false){
 return completeCategoryRows(rows).map(r=>({...r,newTotal:r.total,carried:carry[r.key]||0,total:r.total+(carry[r.key]||0)})).filter(r=>includeEmpty||r.total>0)
  // Stable ordering: green (new approved work) first, then red, in catalog order within each group.
  .sort((a,b)=>Number(b.newTotal>0)-Number(a.newTotal>0));
}
export type Allocations=Record<string,Allocation>;
export const emptyAllocation:Allocation={published:"",next:"",unused:""};
export function weeklyTotals(source:WeeklySource,brand:Brand,period:ReportPeriod){
 const totals:Record<string,number>={};let missing=0;let unknown=0;const details:WeeklyTaskDetail[]=[];const contributions:MemberContribution[]=[];const softwareTiming:SoftwareTiming={minutes:0,recorded:0,missing:0,turnaroundMinutes:0,turnaroundRecorded:0};
 const seen=new Set<string>(),currentById=new Map(source.tasks.map(t=>[t.id,t]));
 // Deterministic order; each task contributes once within the selected period.
 const approvals=source.events.filter(e=>e.action==="approved"&&inReportPeriod(e.created_at,period)).slice().sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at)||String(a.id??"").localeCompare(String(b.id??"")));
 for(const approved of approvals){
  if(seen.has(approved.task_id))continue;seen.add(approved.task_id);
  const current=currentById.get(approved.task_id),snap=approved.details?.after;
  // Live reports exclude removed tasks even when their immutable approval event remains.
  // Saved report snapshots are intentionally unchanged.
  if(!current||current.deleted_at)continue;
  // An explicit historical snapshot is authoritative, even when it is incomplete.
  // Legacy events without a snapshot can use a current row only if there is no
  // recorded later update. Quantity-only corrections are taken from audited approved-to-approved changes.
  let t=snap&&typeof snap==="object"?snap:current&&(!current.updated_at||Date.parse(current.updated_at)<=Date.parse(approved.created_at))?current:null;
  if(t&&current.status==="approved"){
   const correction=source.events.filter(e=>{
    const before=e.details?.before,after=e.details?.after;
    return e.task_id===approved.task_id&&e.action==="updated"&&Date.parse(e.created_at)>=Date.parse(approved.created_at)&&before?.status==="approved"&&after?.status==="approved"&&before.report_brand===after.report_brand&&after.report_brand===t.report_brand&&before.report_category===after.report_category&&before.assignee_id===after.assignee_id&&after.assignee_id===t.assignee_id&&before.actual_quantity!==after.actual_quantity&&Number.isSafeInteger(after.actual_quantity)&&after.actual_quantity>=0&&after.actual_quantity<=1000000;
   }).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)||String(b.id??"").localeCompare(String(a.id??"")))[0];
   if(correction)t={...t,actual_quantity:correction.details.after.actual_quantity};
  }
  if(t?.report_brand!=="stc"&&t?.report_brand!=="ichem"){missing++;continue;}
  if(t.report_brand!==brand)continue;
  if(!isWorkCategory(t.report_category)||t.actual_quantity==null||t.actual_quantity===""||!Number.isSafeInteger(Number(t.actual_quantity))||Number(t.actual_quantity)<0||Number(t.actual_quantity)>1000000){unknown++;continue;}
  // An explicit audited correction of Other to Software Development changes classification
  // only. Keep the original approval date, brand and quantity, never edit history.
  const corrected=t.report_category==="other"&&current.report_category==="software_development"&&source.events.some(e=>e.task_id===approved.task_id&&e.action==="updated"&&Date.parse(e.created_at)>=Date.parse(approved.created_at)&&e.details?.before?.report_category==="other"&&e.details?.after?.report_category==="software_development");
  const category=corrected?"software_development":t.report_category;
  if(category==="software_development"&&Number(t.actual_quantity)>0){
   const timing=workTiming(source,approved,t);
   if(timing.elapsed===null)softwareTiming.missing++;else{softwareTiming.minutes+=timing.elapsed;softwareTiming.recorded++;}
   if(timing.turnaround!==null){softwareTiming.turnaroundMinutes+=timing.turnaround;softwareTiming.turnaroundRecorded++;}
  }
  totals[category]=(totals[category]||0)+Number(t.actual_quantity);if(Number(t.actual_quantity)>0)contributions.push({memberId:typeof t.assignee_id==="string"?t.assignee_id:null,category,title:typeof t.title==="string"&&t.title.trim()?t.title:"Not recorded",quantity:Number(t.actual_quantity)});if(category==="urgent"&&Number(t.actual_quantity)>0)details.push(taskDetail(source,approved,t,category));
 }
 return {rows:completeCategoryRows(Object.entries(totals).map(([key,total])=>({key,label:cats[key],total}))).filter(r=>r.total>0),missing,unknown,details,softwareTiming,contributions};
}
export type MemberContribution={memberId:string|null;category:string;title:string;quantity:number};
/** Use the same accepted approval records as the category totals. No credit from carryover,
 * shared login, deleted task or later reassignment. Active content members with zero work remain visible. */
export type MemberCompletion={assigned:number;approved:number};
 /** Task count, not deliverable quantity. Use last assignment as of the report end.
  * A task reassigned away does not remain in the old assignee's denominator. */
export function weeklyMemberCompletion(source:WeeklySource,brand:Brand,period:ReportPeriod):Map<string,MemberCompletion>{
 const active=new Set(source.tasks.filter(t=>!t.deleted_at).map(t=>t.id));
 const members=new Set(source.team.filter(m=>!m.shared_team).map(m=>m.id));
 const grouped=new Map<string,any[]>();
 for(const e of source.events){if(!active.has(e.task_id)||!["assigned","reassigned","approved"].includes(e.action)||!Number.isFinite(Date.parse(e.created_at))||cairoDate(e.created_at)>period.last)continue;const list=grouped.get(e.task_id)||[];list.push(e);grouped.set(e.task_id,list);}
 const out=new Map<string,MemberCompletion>();
 for(const events of grouped.values()){
  events.sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at)||String(a.id??"").localeCompare(String(b.id??"")));
  const assignment=events.filter(e=>e.action==="assigned"||e.action==="reassigned").at(-1),snap=assignment?.details?.after;
  if(!assignment||!inReportPeriod(assignment.created_at,period)||snap?.report_brand!==brand||!members.has(snap.assignee_id))continue;
  const id=snap.assignee_id,item=out.get(id)||{assigned:0,approved:0};item.assigned++;
  if(events.some(e=>e.action==="approved"&&Date.parse(e.created_at)>=Date.parse(assignment.created_at)&&e.details?.after?.assignee_id===id&&e.details?.after?.report_brand===brand))item.approved++;
  out.set(id,item);
 }
 return out;
}
export function weeklyMemberRows(source:WeeklySource,contributions:MemberContribution[],completion=new Map<string,MemberCompletion>()):WeeklyRow[]{
 const specialists=new Set([...source.profiles,...(source.mediaProfiles||[])].map(p=>p.member_id).filter(Boolean));
 const byId=new Map<string,MemberContribution[]>();
 for(const m of source.team)if(m.active===true&&m.role==="member"&&!m.shared_team&&!specialists.has(m.id))byId.set(m.id,[]);
 for(const c of contributions){const id=c.memberId||"";if(!byId.has(id))byId.set(id,[]);byId.get(id)!.push(c);}
 for(const id of completion.keys())if(!byId.has(id))byId.set(id,[]);
 const name=(id:string)=>{const m=source.team.find(p=>p.id===id);return m&&!m.shared_team?String(m.display_name):"Unattributed work";};
 const groups=[...byId.entries()].sort((a,b)=>name(a[0]).localeCompare(name(b[0]))||a[0].localeCompare(b[0]));
 return groups.flatMap(([id,items])=>{const label=name(id),member=source.team.find(m=>m.id===id&&!m.shared_team),score=member?(completion.get(id)||{assigned:0,approved:0}):null;
  const rows:WeeklyRow[]=items.length?items.slice().sort((a,b)=>workCategories.findIndex(c=>c[0]===a.category)-workCategories.findIndex(c=>c[0]===b.category)||a.title.localeCompare(b.title)).map(c=>[label,cats[c.category],c.title,c.quantity]):[[label,"—","No approved work",0]];
  return rows.map((row,i)=>[...row,...(i===0&&score?[score.assigned,score.approved,score.assigned?Math.round(score.approved/score.assigned*100)+"%":"—"]:["","",""])]);
 });
}
export type WeeklyTaskDetail={category:string;title:string;assignee:string;submitter:string;quantity:number;urgent:boolean;started:string;submitted:string;duration:string};
function stamp(v:unknown){return typeof v==="string"&&Number.isFinite(Date.parse(v))?new Intl.DateTimeFormat("en-GB",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(v)):"Not recorded";}
export type SoftwareTiming={minutes:number;recorded:number;missing:number;turnaroundMinutes:number;turnaroundRecorded:number};
function workTiming(source:WeeklySource,approved:any,t:any){
 const events=source.events.filter(e=>e.task_id===approved.task_id&&Date.parse(e.created_at)<=Date.parse(approved.created_at)).slice().sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at));
 const assignment=events.filter(e=>e.action==="assigned"||e.action==="reassigned").at(-1);
 const submission=events.filter(e=>e.action==="waiting_review"&&(!assignment||Date.parse(e.created_at)>=Date.parse(assignment.created_at))&&!!t.assignee_id&&e.details?.after?.assignee_id===t.assignee_id).at(-1);
 const started=submission?events.find(e=>e.action==="in_progress"&&(!assignment||Date.parse(e.created_at)>=Date.parse(assignment.created_at))&&Date.parse(e.created_at)<=Date.parse(submission.created_at)&&e.details?.after?.assignee_id===t.assignee_id):null;
 const minutesBetween=(a:any,b:any)=>{if(!a||!b)return null;const n=Math.round((Date.parse(b.created_at)-Date.parse(a.created_at))/60000);return Number.isFinite(n)&&n>=0?n:null;};
 const elapsed=minutesBetween(started,submission);
 const turnaround=assignment&&assignment.details?.after?.assignee_id===t.assignee_id?minutesBetween(assignment,submission):null;
 return {started,submission,elapsed,turnaround};
}
function taskDetail(source:WeeklySource,approved:any,t:any,category:string):WeeklyTaskDetail{
 const {started,submission,elapsed}=workTiming(source,approved,t);
 const assignee=source.team.find(p=>p.id===t.assignee_id),actor=source.team.find(p=>p.id===submission?.actor_id);
 return {category,title:typeof t.title==="string"?t.title:"Not recorded",assignee:assignee?.display_name||"Not recorded",submitter:actor?(actor.shared_team?actor.display_name+" (Shared account)":actor.display_name):"Not recorded",quantity:Number(t.actual_quantity),urgent:category==="urgent",started:stamp(started?.created_at),submitted:stamp(submission?.created_at),duration:elapsed!==null&&Number.isFinite(elapsed)&&elapsed>=0?formatSeoDuration(elapsed):"Not recorded"};
}
/** Submitted urgent work is visible immediately, without increasing approved totals. */
export function weeklyPendingUrgent(source:WeeklySource,brand:Brand,period:ReportPeriod):WeeklyTaskDetail[]{
 return source.tasks.filter(t=>!t.deleted_at&&t.status==="waiting_review"&&t.report_category==="urgent"&&t.report_brand===brand).flatMap(current=>{
  const e=source.events.filter(e=>e.task_id===current.id&&e.action==="waiting_review").slice().sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at))[0];
  const t=e?.details?.after;
  if(!e||!inReportPeriod(e.created_at,period)||t?.report_category!=="urgent"||t?.report_brand!==brand||t.assignee_id!==current.assignee_id||!Number.isSafeInteger(Number(t.actual_quantity))||Number(t.actual_quantity)<=0)return [];
  return [taskDetail(source,e,t,"urgent")];
 });
}
export const taskDetailHeaders=["Work type","Task","Assigned to","Submitted by account","Completed quantity","Started (Cairo)","Submitted (Cairo)","Elapsed time (h:mm)"];
export const taskDetailRow=(d:WeeklyTaskDetail):WeeklyRow=>[cats[d.category],d.title,d.assignee,d.submitter,d.quantity,d.started,d.submitted,d.duration];
export function allocationValues(total:number,entry:Allocation=emptyAllocation){
 const values=[entry.published,entry.next,entry.unused].map(v=>v.trim()===""?0:Number(v));
 const valid=values.every(v=>Number.isSafeInteger(v)&&v>=0)&&values.reduce((a,b)=>a+b,0)<=total;
 const entered=[entry.published,entry.next,entry.unused].some(v=>v.trim()!=="");
 return {values,valid,entered,remaining:valid?total-values.reduce((a,b)=>a+b,0):0};
}
/** Central validation for preview, PDF, Excel and archive. Never silently discard stale quantities. */
export function weeklyAllocationErrors(rows:ReturnType<typeof weeklyUsageRows>,allocations:Allocations){
 return rows.flatMap(r=>allocationValues(r.total,allocations[r.key]).valid?[]:[{key:r.key,label:r.label,available:r.total}]);
}
export function weeklyCampaigns(source:WeeklySource,brand:Brand,period:ReportPeriod){
 return source.briefs.filter(b=>b.report_brand===brand).map(b=>({brief:b,result:mediaReportAt(b.id,source.submissions.find(x=>x.brief_id===b.id),source.mediaHistory||[],period)})).filter(({brief:b,result:r})=>inReportPeriod(b.created_at,period)||inReportPeriod(r?.created_at,period)||inReportPeriod(r?.updated_at,period)||campaignOverlaps(r?.start_date,r?.end_date,period));
}
/** Official weekly SEO work comes exclusively from the daily work log, not target progress. */
export function weeklySeo(source:WeeklySource,brand:Brand,period:ReportPeriod){
 const ids=new Set(source.profiles.filter(p=>String(p.brand).toLowerCase()===brand).map(p=>p.id));
 const entries=source.hours.filter(h=>ids.has(h.profile_id)&&inReportPeriod(h.work_date,period))
  .sort((a,b)=>String(a.work_date).localeCompare(String(b.work_date))||Number(a.start_minutes)-Number(b.start_minutes));
 const days=new Map<string,{date:string;activities:string[];minutes:number}>();
 for(const h of entries){
  const item: {date:string;activities:string[];minutes:number}=days.get(h.work_date)??{date:String(h.work_date),activities:[],minutes:0};
  if(typeof h.activities==="string"&&h.activities.trim())item.activities.push(h.activities.trim());
  const from=Number(h.start_minutes),to=Number(h.end_minutes);
  if(validWorkPeriod(from,to))item.minutes+=to-from;
  days.set(h.work_date,item);
 }
 return [...days.values()];
}
/** Weekly quantity / full monthly quota, never inferred from daily work descriptions. */
export function weeklySeoTargets(source:WeeklySource,brand:Brand,period:ReportPeriod){
 const ids=new Set(source.profiles.filter(p=>String(p.brand).toLowerCase()===brand).map(p=>p.id));
 const result:{id:string;month:string;title:string;required:number|null;done:number;percent:number|null;status:string}[]=[];
 for(const t of source.seoTargets||[]){
  if(!ids.has(t.profile_id)||t.cadence!=="monthly"||(t.archived_at&&cairoDate(t.archived_at)<=period.last))continue;
  const bounds=companyMonthRange(t.month_key);if(bounds.first>period.last||bounds.last<period.first)continue;
  const done=(source.seoProgress||[]).filter(p=>p.target_id===t.id&&inCompanyMonth(p.work_date,t.month_key)&&inReportPeriod(p.work_date,period)).reduce((sum,p)=>sum+Number(p.done_count),0);
  const required=t.target_count==null?null:Number(t.target_count);
  const percent=required!==null&&required>0?Math.round(done/required*10000)/100:null;
  result.push({id:t.id,month:t.month_key,title:t.title,required,done,percent,status:done>0?"Work recorded":"No work recorded"});
 }
 return result.sort((a,b)=>a.month.localeCompare(b.month)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
}
export const formatSeoDuration=(minutes:number)=>Math.floor(minutes/60)+":"+String(minutes%60).padStart(2,"0");
export function makeWeeklyReport(source:WeeklySource,brand:Brand,period:ReportPeriod,_legacyPosts:Record<string,string>,_legacyWhatsapp:string,notes:string,department:WeeklyDepartment="all",allocations:Allocations={},selectedCampaigns:string[]=[],carry:Carryover={},includedPdfDepartments?:readonly PdfDepartment[]):WeeklyPayload{
 const {rows,softwareTiming,contributions}=weeklyTotals(source,brand,period);
 const included=(key:PdfDepartment)=>department===key||(department==="all"&&(!includedPdfDepartments||includedPdfDepartments.includes(key)));
 const hasContent=included("content");
 const hasCarry=Object.values(carry).some(n=>n>0);
 const usageRows:WeeklyRow[]=hasContent?weeklyUsageRows(rows,carry,true).map(r=>{const a=allocationValues(r.total,allocations[r.key]);if(!a.valid)throw Error("Invalid allocation");const note=allocations[r.key]?.note||"";return hasCarry?[r.label,r.newTotal,r.carried,r.total,...a.values,a.remaining,note]:[r.label,r.newTotal,...a.values,a.remaining,note];}):[];
 const seoRows:WeeklyRow[]=weeklySeo(source,brand,period).map(r=>[r.date,r.activities.join("\n"),formatSeoDuration(r.minutes)]);
 const selectedMedia=weeklyCampaigns(source,brand,period).filter(({brief})=>selectedCampaigns.includes(brief.id));
 const mediaRows:WeeklyRow[]=selectedMedia.map(({brief:b,result:r})=>[r?.campaign_post||b.post_url,r?.campaign_goal||b.instructions||"",r?.daily_budget??"—",r?.currency||"",r?.start_date||"—",r?.end_date||"—",r?.status||"Assigned"]);
 const finalRows:WeeklyRow[]=selectedMedia.map(({brief:b,result:r})=>[r?.campaign_post||b.post_url,...finalMetrics.map(([key])=>metricValue(r?.[key],key==="final_engagement_rate")),stageCopy[mediaStage(r)].en,r?.final_actual_spend!=null?`${r.final_actual_spend} ${r.currency}`:r?.actual_spend!=null?`${r.actual_spend} ${r.currency}`:"—",[r?.final_notes,r?.results,r?.results_count!=null?`${r.results_count} ${r.result_label||""}`.trim():""].filter(Boolean).join("\n")]);
 const sections:WeeklySection[]=[];
 if(hasContent)sections.push({title:"01 — Design & Content Deliverables Utilization",headers:hasCarry?["Work type","Completed quantity","Carried from previous week","Available quantity","Published / used","Next week","Unused","Not classified","Notes"]:["Work type","Completed quantity","Published / used","Next week","Unused","Not classified","Notes"],rows:usageRows});
 if(hasContent)sections.push({title:"02 — Individual Contributions",headers:["Team member","Work type","Task","Completed quantity","Assigned tasks","Approved tasks","Completion rate"],rows:weeklyMemberRows(source,contributions,weeklyMemberCompletion(source,brand,period)),layout:"member-contributions"});
 if(included("seo")){
  sections.push({title:"04 — SEO Achievements",headers:["Date","Work performed","Hours worked (h:mm)"],rows:seoRows});
 }
 if(included("media")){
  sections.push({title:"05 — Paid Campaigns",headers:["Post","Goal","Daily budget","Currency","From","To","Plan status"],rows:mediaRows});
  sections.push({title:"Campaign Final Results",layout:"media-results",headers:["Post",...finalMetrics.map(([, ,en])=>en),"Final status","Actual spend","Notes"],rows:finalRows});
 }
 const outputDepartment=department==="all"&&includedPdfDepartments?.length===1?includedPdfDepartments[0]:department;
 return {brand,first:period.first,last:period.last,notes,department:outputDepartment,formatVersion:2,sections,...(hasContent&&(softwareTiming.recorded>0||softwareTiming.turnaroundRecorded>0)?{softwareTiming}:{})};
}
