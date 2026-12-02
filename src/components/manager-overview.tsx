"use client";
import type {Task,Member} from "@/lib/domain";
import {taskStatusKpis} from "@/lib/manager-kpis";
import PerformanceAnalytics from "./performance-analytics";
type Person={id:string;display_name:string;brand?:string};
type Profile=Person&{slug:string};
type Filter="all"|"active"|"review"|"changes"|"approved"|"late";
export default function ManagerOverview({member,people,mediaProfiles,tasks,today,profiles,onFilter,showAnalytics=true}:{member:Member;people:Person[];mediaProfiles:Person[];tasks:Task[];today:string;profiles:Profile[];onFilter:(f:Filter)=>void;onSeo:(slug:string)=>void;onMedia:()=>void;showAnalytics?:boolean}){
 const counts=taskStatusKpis(tasks,today);
 const cards:{label:string;value:number;filter:Filter;style?:string}[]=[{label:"إجمالي التاسكات",value:counts.total,filter:"all"},{label:"جاري التنفيذ أو لم يبدأ",value:counts.open,filter:"active"},{label:"مستني مراجعة",value:counts.review,filter:"review",style:"review"},{label:"مطلوب تعديل",value:counts.changes,filter:"changes"},{label:"تم الاعتماد",value:counts.approved,filter:"approved",style:"approved"},{label:"متأخرة وغير معتمدة",value:counts.late,filter:"late",style:"late"}];
 return <><section className="flow-overview"><div className="flow-overview-head"><div><h2>{member.role==="manager"?"لوحة متابعة الإدارة":"ملخص التاسكات"}</h2><p>حالة التاسكات الحالية</p></div></div><div className="flow-overview-grid">{cards.map(c=><button key={c.filter} type="button" className={"flow-overview-metric "+(c.style||"")} onClick={()=>onFilter(c.filter)}><span>{c.label}</span><strong>{c.value}</strong></button>)}</div></section>{showAnalytics&&<PerformanceAnalytics member={member} mode={member.role==="manager"?"manager":"content"} tasks={tasks} people={people} profiles={profiles} mediaProfiles={mediaProfiles}/>}</>;
}
