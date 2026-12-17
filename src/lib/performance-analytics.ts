import type {Task} from "./domain";
import {addDays,cairoDate,companyMonthRange,companyMonthKey,inCompanyMonth} from "./report-period";
import {validWorkPeriod} from "./seo-hours";
import {isTargetComplete} from "./seo-progress-correction";
export type Snapshot={assignee_id?:string;due_date?:string|null;report_category?:string|null;actual_quantity?:number|null;report_brand?:string|null};
export type AnalyticsEvent={task_id:string;action:string;created_at:string;details?:{after?:Snapshot|null;before?:Snapshot|null}|null};
export type SeoTarget={id:string;profile_id:string;month_key:string;title:string;target_count:number|null;cadence:string;target_unit:string|null};
export type SeoProgress={target_id:string;work_date:string;done_count:number};
export type SeoHour={profile_id:string;work_date:string;start_minutes:number;end_minutes:number};
export type SeoMetric={id:string;profile_id:string;month_key:string;metric_key:string;before_value:number|null;after_value:number|null;status:string};
export type MediaBrief={id:string;profile_id:string;created_at:string};
export type MediaReport=import("./media-final-results").FinalResultFields&{brief_id:string;status:string;actual_spend?:number|null;currency:string;results_count?:number|null;result_label?:string|null;created_at:string;updated_at:string};
export function previousCompanyMonth(month:string){return companyMonthKey(addDays(companyMonthRange(month).first,-1));}
export const ratio=(n:number,d:number)=>d>0?Math.round(n/d*100):null;
const elapsed=(a:string,b:string)=>{const n=(Date.parse(b)-Date.parse(a))/3600000;return Number.isFinite(n)&&n>=0?n:null;};
const average=(a:number[])=>a.length?a.reduce((s,n)=>s+n,0)/a.length:null;
export function plannedDue(t:Pick<Task,"status"|"planned_for">,today:string){return t.status==="tomorrow"&&!!t.planned_for&&t.planned_for<=today;}
export type AlertKind="review_aged"|"review"|"changes"|"overdue"|"planned"|"due_today"|"due_soon";
export type SmartAlert={task:Task;kind:AlertKind;ageHours?:number};
const order:Record<AlertKind,number>={review_aged:0,changes:1,overdue:2,planned:3,due_today:4,review:5,due_soon:6};
/** One current alert per task; no artificial submission or approval. */
export function smartTaskAlerts(tasks:readonly Task[],events:readonly AnalyticsEvent[],today:string,now:number,manager:boolean):SmartAlert[]{
 const submitted=new Map<string,string>();for(const e of events)if(e.action==="waiting_review"&&(!submitted.has(e.task_id)||Date.parse(submitted.get(e.task_id)!)<Date.parse(e.created_at)))submitted.set(e.task_id,e.created_at);
 const out:SmartAlert[]=[];
 for(const t of tasks){if(t.deleted_at||t.status==="approved")continue;
 if(t.status==="waiting_review"){if(manager){const stamp=submitted.get(t.id),age=stamp?(now-Date.parse(stamp))/3600000:null;out.push({task:t,kind:age!==null&&age>=24?"review_aged":"review",...(age!==null&&age>=0&&Number.isFinite(age)?{ageHours:age}:{})});}continue;}
 if(t.status==="changes_requested"){out.push({task:t,kind:"changes"});continue;}
 if(plannedDue(t,today)){out.push({task:t,kind:"planned"});continue;}
 if(t.due_date&&t.due_date<today){out.push({task:t,kind:"overdue"});continue;}
 if(t.due_date===today){out.push({task:t,kind:"due_today"});continue;}
 if(t.due_date&&t.due_date<=addDays(today,2))out.push({task:t,kind:"due_soon"});
 }
 return out.sort((a,b)=>order[a.kind]-order[b.kind]||(a.task.due_date||"9999").localeCompare(b.task.due_date||"9999")||a.task.id.localeCompare(b.task.id));
}
export type PerformanceBrand="all"|"stc"|"ichem";
export type PerformanceScope={brand?:PerformanceBrand;through?:string};
export function comparisonWindows(month:string,today:string){
 const current=companyMonthRange(month),previous=companyMonthRange(previousCompanyMonth(month));
 const last=today<current.last?today:current.last;
 // Compare completed company cycles in full; compare an unfinished cycle with the same elapsed days.
 const days=Math.max(0,Math.round((Date.parse(last+"T00:00:00Z")-Date.parse(current.first+"T00:00:00Z"))/86400000)+1);
 const priorLast=last===current.last?previous.last:addDays(previous.first,Math.max(0,days-1));
 return {current:{first:current.first,last},previous:{first:previous.first,last:priorLast>previous.last?previous.last:priorLast}};
}
export function taskPerformance(tasks:readonly Task[],events:readonly AnalyticsEvent[],month:string,owner="all",scope:PerformanceScope={}){
 const brand=scope.brand||"all",bounds=companyMonthRange(month),through=scope.through&&scope.through<bounds.last?scope.through:bounds.last;
 const ids=new Set(tasks.filter(t=>!t.deleted_at).map(t=>t.id)),grouped=new Map<string,AnalyticsEvent[]>();
 for(const e of events){if(!ids.has(e.task_id)||!Number.isFinite(Date.parse(e.created_at))||cairoDate(e.created_at)>through)continue;const list=grouped.get(e.task_id)||[];list.push(e);grouped.set(e.task_id,list);}
 const within=(e:AnalyticsEvent)=>inCompanyMonth(cairoDate(e.created_at),month)&&cairoDate(e.created_at)<=through,owns=(e:AnalyticsEvent)=>(owner==="all"||e.details?.after?.assignee_id===owner)&&(brand==="all"||e.details?.after?.report_brand===brand);
 const current=tasks.filter(t=>!t.deleted_at&&(owner==="all"||t.assignee_id===owner)&&(brand==="all"||t.report_brand===brand));
 let assigned=0,submissions=0,approved=0,changes=0,onTime=0,dated=0,firstPass=0,reviewed=0,cohortAssigned=0,cohortApproved=0;
 const execution:number[]=[],reviewWait:number[]=[],days:Record<string,{submitted:number;approved:number}>={},categories:Record<string,number>={};
 function point(e:AnalyticsEvent,key:"submitted"|"approved"){const day=cairoDate(e.created_at),item=days[day]||{submitted:0,approved:0};item[key]++;days[day]=item;}
 const taskMap=new Map(tasks.map(t=>[t.id,t]));
 for(const [taskId,rows] of grouped){
  rows.sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at));
  if(rows.some(e=>["assigned","reassigned"].includes(e.action)&&within(e)&&owns(e)))assigned++;
  const lastAssignment=rows.filter(e=>["assigned","reassigned"].includes(e.action)).at(-1);
  if(lastAssignment&&within(lastAssignment)&&owns(lastAssignment)){cohortAssigned++;if(rows.some(e=>e.action==="approved"&&Date.parse(e.created_at)>=Date.parse(lastAssignment.created_at)&&owns(e)))cohortApproved++;}
  const submit=rows.find(e=>e.action==="waiting_review"&&within(e)&&owns(e));if(submit){submissions++;point(submit,"submitted");}
  const approval=rows.find(e=>e.action==="approved"&&within(e)&&owns(e));if(approval){approved++;point(approval,"approved");const snap=approval.details?.after,qty=snap?.actual_quantity;if(snap?.report_category&&qty!=null&&Number.isFinite(qty)&&qty>=0){const corrected=snap.report_category==="other"&&taskMap.get(taskId)?.report_category==="software_development"&&events.some(e=>e.task_id===taskId&&e.action==="updated"&&Date.parse(e.created_at)>=Date.parse(approval.created_at)&&e.details?.before?.report_category==="other"&&e.details?.after?.report_category==="software_development");const key=corrected?"software_development":snap.report_category;categories[key]=(categories[key]||0)+qty;}}
  if(rows.some(e=>e.action==="changes_requested"&&within(e)&&owns(e)))changes++;
  const first=rows.find(e=>e.action==="waiting_review");if(!first)continue;
  if(owns(first)&&within(first)){const due=first.details?.after?.due_date;if(due){dated++;if(cairoDate(first.created_at)<=due)onTime++;}
   const preceding=rows.filter(e=>Date.parse(e.created_at)<=Date.parse(first.created_at));
   const last=preceding.filter(e=>["assigned","reassigned"].includes(e.action)).at(-1);
   const started=preceding.find(e=>e.action==="in_progress"&&(!last||Date.parse(e.created_at)>=Date.parse(last.created_at))&&e.details?.after?.assignee_id&&e.details.after.assignee_id===first.details?.after?.assignee_id);
   if(started){const h=elapsed(started.created_at,first.created_at);if(h!==null)execution.push(h);}
  }
  const decision=rows.find(e=>Date.parse(e.created_at)>=Date.parse(first.created_at)&&["approved","changes_requested"].includes(e.action));
  if(decision&&owns(first)&&within(decision)){reviewed++;if(decision.action==="approved")firstPass++;const h=elapsed(first.created_at,decision.created_at);if(h!==null)reviewWait.push(h);}
 }
 return {assigned,submissions,approved,changes,onTime,dated,firstPass,reviewed,cohortAssigned,cohortApproved,execution:average(execution),executionN:execution.length,reviewWait:average(reviewWait),reviewN:reviewWait.length,days,categories,current};
}
/** Live operational queue, separate from historical reporting-period activity. */
export function currentWorkload(tasks:readonly Task[],events:readonly AnalyticsEvent[],today:string,now:number,owner="all",brand:PerformanceBrand="all"){
 const active=tasks.filter(t=>!t.deleted_at&&t.status!=="approved"&&(owner==="all"||t.assignee_id===owner)&&(brand==="all"||t.report_brand===brand));
 const open=active.filter(t=>["todo","in_progress","tomorrow","changes_requested"].includes(t.status));
 const review=active.filter(t=>t.status==="waiting_review");
 const overdue=open.filter(t=>!!t.due_date&&t.due_date<today);
 const dueToday=open.filter(t=>t.due_date===today);
 const urgent=open.filter(t=>t.report_category==="urgent"||t.priority==="high");
 const lastSubmit=new Map<string,number>();for(const e of events)if(e.action==="waiting_review"){const ts=Date.parse(e.created_at);if(Number.isFinite(ts)&&ts<=now&&ts>(lastSubmit.get(e.task_id)??-Infinity))lastSubmit.set(e.task_id,ts);}
 const aged=review.filter(t=>lastSubmit.has(t.id)&&now-lastSubmit.get(t.id)!>=86400000);
 return {open,review,overdue,dueToday,urgent,aged};
}
export function seoPerformance(profile:string,month:string,targets:readonly SeoTarget[],progress:readonly SeoProgress[],hours:readonly SeoHour[],metrics:readonly SeoMetric[]){
 const ts=targets.filter(t=>t.profile_id===profile&&t.month_key===month),sums=new Map<string,number>();
 for(const p of progress)if(inCompanyMonth(p.work_date,month))sums.set(p.target_id,(sums.get(p.target_id)||0)+p.done_count);
 const monthly=ts.filter(t=>t.cadence==="monthly").map(t=>({...t,done:sums.get(t.id)||0}));
 const hs=hours.filter(h=>h.profile_id===profile&&inCompanyMonth(h.work_date,month)&&validWorkPeriod(h.start_minutes,h.end_minutes));
 const days:Record<string,number>={};for(const h of hs)days[h.work_date]=(days[h.work_date]||0)+h.end_minutes-h.start_minutes;
 const ms=metrics.filter(m=>m.profile_id===profile&&m.month_key===month);
 return {targets:monthly,met:monthly.filter(t=>isTargetComplete(t.target_count,t.done)).length,total:monthly.length,minutes:hs.reduce((n,h)=>n+h.end_minutes-h.start_minutes,0),workDays:Object.keys(days).length,days,metrics:ms,approved:ms.filter(m=>m.status==="approved").length,pending:ms.filter(m=>m.status==="pending_review").length,changes:ms.filter(m=>m.status==="changes_requested").length};
}
export function mediaPerformance(briefs:readonly MediaBrief[],reports:readonly MediaReport[],month:string,profile="all"){
 const assigned=briefs.filter(b=>(profile==="all"||b.profile_id===profile)&&inCompanyMonth(cairoDate(b.created_at),month));
 const map=new Map(reports.map(r=>[r.brief_id,r])),rows=assigned.map(b=>({brief:b,report:map.get(b.id)})),accepted=rows.flatMap(r=>r.report?.status==="approved"&&(!r.report.final_status||r.report.final_status==="approved")?[r.report]:[]);
 const spend:Record<string,{amount:number;count:number}>={},results:Record<string,number>={},cost:Record<string,{spend:number;results:number;count:number}>={};
 for(const r of accepted){const cur=r.currency?.trim(),amount=r.final_actual_spend??r.actual_spend;
  const validSpend=!!cur&&amount!=null&&Number.isFinite(Number(amount))&&Number(amount)>=0;
  if(validSpend){const x=spend[cur]||{amount:0,count:0};x.amount+=Number(amount);x.count++;spend[cur]=x;}
  const metrics:[[string,number|null|undefined],[string,number|null|undefined],[string,number|null|undefined],[string,number|null|undefined]]=[["Views",r.final_views],["Calls",r.final_calls],["Followers",r.final_followers],["Messages",r.final_messages]];
  const recorded=metrics.some(([,value])=>value!=null)?metrics:[[r.result_label?.trim()||"",r.results_count]] as [string,number|null|undefined][];
  for(const [label,n] of recorded){const validResult=!!label&&n!=null&&Number.isFinite(Number(n))&&Number(n)>=0;
   if(validResult)results[label]=(results[label]||0)+Number(n);
   if(validSpend&&validResult&&Number(n)>0){const key=cur+" | "+label,x=cost[key]||{spend:0,results:0,count:0};x.spend+=Number(amount);x.results+=Number(n);x.count++;cost[key]=x;}}
 }
 return {assigned:assigned.length,reported:rows.filter(r=>r.report).length,approved:accepted.length,pending:rows.filter(r=>r.report?.status==="pending_review"||r.report?.final_status==="pending_review").length,changes:rows.filter(r=>r.report?.status==="changes_requested"||r.report?.final_status==="changes_requested").length,awaitingResults:rows.filter(r=>r.report?.status==="approved"&&r.report?.final_status==="not_submitted").length,spend,results,cost};
}
