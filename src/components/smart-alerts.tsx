"use client";
import {useEffect,useState} from "react";
import {BellRing,ChevronLeft} from "lucide-react";
import type {Task,Member} from "@/lib/domain";
import {supabase} from "@/lib/supabase";
import {loadPages} from "@/lib/load-pages";
import {smartTaskAlerts,type AnalyticsEvent,type AlertKind} from "@/lib/performance-analytics";
import {createRefreshScheduler} from "@/lib/workspace-quality";
import "./performance-analytics.css";
export type ActionAlert={id:string;title:string;detail?:string;urgent?:boolean;open:()=>void};
const labels:Record<AlertKind,string>={review_aged:"مراجعة متأخرة أكثر من 24 ساعة",review:"مستني مراجعتك",changes:"مطلوب تعديل",overdue:"تاسك متأخر",planned:"جه موعد التاسك المؤجل",due_today:"ميعاد التسليم اليوم",due_soon:"ميعاد التسليم قريب"};
export function SmartAlertList({items,compact=false}:{items:ActionAlert[];compact?:boolean}){
 const [expanded,setExpanded]=useState(false);
 return <section className={"pa-alerts"+(compact?" compact":"")}><div className="pa-heading"><div><h2><BellRing size={19}/> تنبيهات ذكية <bdi className="pa-alert-count">{items.length}</bdi></h2><p>حاجات محتاجة متابعة دلوقتي</p></div>{items.length>3&&<button type="button" className="pa-button" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?"إخفاء التفاصيل":"عرض الكل"}</button>}</div>{!items.length?<p className="pa-empty">مفيش تنبيهات محتاجة إجراء حاليًا.</p>:<div className="pa-alert-list">{items.slice(0,expanded?items.length:3).map(a=><button key={a.id} type="button" className={a.urgent?"urgent":""} onClick={a.open}><span className="pa-alert-dot"/><span><b>{a.title}</b>{a.detail&&<small data-no-translate>{a.detail}</small>}</span><ChevronLeft size={17}/></button>)}</div>}<p className="pa-note">تنبيهات متابعة مباشرة، بتختفي عند انتهاء سبب التنبيه.</p></section>;
}
export default function TaskSmartAlerts({tasks,member,today,team,onOpen,extra=[]}:{tasks:Task[];member:Member;today:string;team:Member[];onOpen:(task:Task)=>void;extra?:ActionAlert[]}){
 const [events,setEvents]=useState<AnalyticsEvent[]>([]);
 const manager=member.role==="manager";
 useEffect(()=>{if(!manager)return;let active=true;let seq=0;const load=async()=>{const n=++seq;const r=await loadPages<AnalyticsEvent>((a,b)=>supabase.from("stc_events").select("task_id,action,created_at").eq("action","waiting_review").order("id").range(a,b));if(active&&n===seq)setEvents(r.error?[]:r.data);};const scheduler=createRefreshScheduler(()=>void load(),300);void load();const channel=supabase.channel("smart-alert-"+member.id).on("postgres_changes",{event:"INSERT",schema:"public",table:"stc_events"},scheduler.request).subscribe();const timer=setInterval(()=>{if(document.visibilityState==="visible")scheduler.request();},60000);return()=>{active=false;clearInterval(timer);scheduler.cancel();void supabase.removeChannel(channel);};},[manager,member.id]);
 const names=new Map(team.map(t=>[t.id,t.display_name]));
 const items=smartTaskAlerts(tasks,events,today,Date.now(),manager).map(a=>({id:a.task.id,title:labels[a.kind],detail:a.task.title+" · "+(names.get(a.task.assignee_id)||"")+" · "+(a.kind==="planned"?a.task.planned_for||"":a.kind.startsWith("review")&&a.ageHours!==undefined?Math.floor(a.ageHours)+" h":a.task.due_date||""),urgent:["review_aged","changes","overdue","planned"].includes(a.kind),open:()=>onOpen(a.task)}));
 return <SmartAlertList items={[...items,...extra]}/>;
}
