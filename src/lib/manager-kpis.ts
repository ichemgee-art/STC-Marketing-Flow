import {cairoDate,inCompanyMonth} from "./report-period";
import type {Task} from "./domain";
export type KpiEvent={task_id:string;action:string;created_at:string;details?:{after?:{due_date?:string|null}}|null};
export type Target={id:string;profile_id:string;target_count:number|null;cadence:string};
export type Progress={target_id:string;done_count:number;work_date:string};
export type Hours={profile_id:string;start_minutes:number;end_minutes:number};
export type Media={currency:string|null;actual_spend:number|null;results_count:number|null;result_label:string|null};
export function taskStatusKpis(tasks:readonly Task[],today:string){const live=tasks.filter(t=>!t.deleted_at);return {total:live.length,open:live.filter(t=>["todo","in_progress","tomorrow"].includes(t.status)).length,review:live.filter(t=>t.status==="waiting_review").length,changes:live.filter(t=>t.status==="changes_requested").length,approved:live.filter(t=>t.status==="approved").length,late:live.filter(t=>t.due_date&&t.due_date<today&&t.status!=="approved").length};}
export function deliveryKpis(tasks:readonly Pick<Task,"id"|"deleted_at">[],events:readonly KpiEvent[],month:string){
 const ids=new Set(tasks.filter(t=>!t.deleted_at).map(t=>t.id));const grouped=new Map<string,KpiEvent[]>();
 for(const e of events){if(!ids.has(e.task_id))continue;const arr=grouped.get(e.task_id)||[];arr.push(e);grouped.set(e.task_id,arr);}
 let onTime=0,dated=0,firstPass=0,reviewed=0;
 for(const rows of grouped.values()){rows.sort((a,b)=>a.created_at.localeCompare(b.created_at));const first=rows.find(e=>e.action==="waiting_review");if(!first)continue;const day=cairoDate(first.created_at);const due=first.details?.after?.due_date;if(due&&inCompanyMonth(day,month)){dated++;if(day<=due)onTime++;}
 const decision=rows.find(e=>e.created_at>=first.created_at&&(e.action==="approved"||e.action==="changes_requested"));if(decision&&inCompanyMonth(cairoDate(decision.created_at),month)){reviewed++;if(decision.action==="approved")firstPass++;}}
 return {onTime,dated,firstPass,reviewed};
}
export function seoKpis(profile:string,targets:readonly Target[],progress:readonly Progress[],hours:readonly Hours[]){
 const done=new Map<string,number>();for(const row of progress)done.set(row.target_id,(done.get(row.target_id)||0)+row.done_count);
 const numeric=targets.filter(t=>t.profile_id===profile&&t.cadence==="monthly"&&t.target_count!==null&&t.target_count>0);
 return {met:numeric.filter(t=>(done.get(t.id)||0)>=t.target_count!).length,total:numeric.length,minutes:hours.filter(h=>h.profile_id===profile).reduce((n,h)=>n+Math.max(0,h.end_minutes-h.start_minutes),0)};
}
export function mediaKpis(rows:readonly Media[]){const spend:Record<string,number>={};for(const r of rows){if(r.actual_spend!==null&&r.currency&&["EGP","USD"].includes(r.currency)&&Number.isFinite(Number(r.actual_spend)))spend[r.currency]=(spend[r.currency]||0)+Number(r.actual_spend);}return {count:rows.length,spend};}
