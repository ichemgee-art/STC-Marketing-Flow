"use client";
import {useEffect,useState,useSyncExternalStore} from "react";
import {BellRing,ChevronLeft} from "lucide-react";
import type {Task,Member} from "@/lib/domain";
import {supabase} from "@/lib/supabase";
import {loadPages} from "@/lib/load-pages";
import {smartTaskAlerts,type AnalyticsEvent,type AlertKind} from "@/lib/performance-analytics";
import {createRefreshScheduler} from "@/lib/workspace-quality";
import "./performance-analytics.css";
import {createSinglePanel,uniquePanelItems} from "@/lib/single-panel";
const alertPanel=createSinglePanel();
const noPanel=()=>undefined;
export type ActionAlert={id:string;title:string;detail?:string;urgent?:boolean;open:()=>void};
const labels:Record<AlertKind,string>={review_aged:"مراجعة متأخرة أكثر من 24 ساعة",review:"مستني مراجعتك",changes:"مطلوب تعديل",overdue:"تاسك متأخر",planned:"جه موعد التاسك المؤجل",due_today:"ميعاد التسليم اليوم",due_soon:"ميعاد التسليم قريب"};
export function SmartAlertList({items,compact=false}:{items:ActionAlert[];compact?:boolean}){
 const [owner]=useState(()=>Symbol("smart-alert-panel"));
 const selected=useSyncExternalStore(alertPanel.subscribe,alertPanel.getSnapshot,noPanel);
 const [expanded,setExpanded]=useState(false);
 useEffect(()=>alertPanel.register(owner),[owner]);
 const unique=uniquePanelItems(items);
 if(selected!==owner)return null;
 return <section className={"pa-alerts"+(compact?" compact":"")} data-smart-alert-panel>
  <div className="pa-alert-header"><div className="pa-alert-title"><BellRing size={18}/><h2>تنبيهات ذكية</h2><bdi className="pa-alert-count">{unique.length}</bdi></div>
  {unique.length>2?<button type="button" className="pa-button pa-alert-toggle" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?"إخفاء التفاصيل":"عرض كل التنبيهات"} <ChevronLeft size={15}/></button>:unique.length===0?<span className="pa-empty">مفيش تنبيهات محتاجة إجراء حاليًا.</span>:null}</div>
  {unique.length>0&&<div className={"pa-alert-list"+(expanded?" is-expanded":"")}>{unique.slice(0,expanded?unique.length:2).map(a=><button key={a.id} type="button" className={a.urgent?"urgent":""} onClick={a.open}><span className="pa-alert-dot"/><span><b>{a.title}</b>{a.detail&&<small data-no-translate>{a.detail}</small>}</span><ChevronLeft size={16}/></button>)}</div>}
  {unique.length>2&&!expanded&&<p className="pa-note pa-more-alerts"><bdi>+{unique.length-2}</bdi> تنبيهات أخرى</p>}
 </section>;
}
export default function TaskSmartAlerts({tasks,member,today,team,onOpen,extra=[]}:{tasks:Task[];member:Member;today:string;team:Member[];onOpen:(task:Task)=>void;extra?:ActionAlert[]}){
 const [events,setEvents]=useState<AnalyticsEvent[]>([]);
 const manager=member.role==="manager";
 useEffect(()=>{if(!manager)return;let active=true;let seq=0;const load=async()=>{const n=++seq;const r=await loadPages<AnalyticsEvent>((a,b)=>supabase.from("stc_events").select("task_id,action,created_at").eq("action","waiting_review").order("id").range(a,b));if(active&&n===seq)setEvents(r.error?[]:r.data);};const scheduler=createRefreshScheduler(()=>void load(),300);void load();const channel=supabase.channel("smart-alert-"+member.id).on("postgres_changes",{event:"INSERT",schema:"public",table:"stc_events"},scheduler.request).subscribe();const timer=setInterval(()=>{if(document.visibilityState==="visible")scheduler.request();},60000);return()=>{active=false;clearInterval(timer);scheduler.cancel();void supabase.removeChannel(channel);};},[manager,member.id]);
 const names=new Map(team.map(t=>[t.id,t.display_name]));
 const items=smartTaskAlerts(tasks,events,today,Date.now(),manager).map(a=>({id:a.task.id,title:labels[a.kind],detail:a.task.title+" · "+(names.get(a.task.assignee_id)||"")+" · "+(a.kind==="planned"?a.task.planned_for||"":a.kind.startsWith("review")&&a.ageHours!==undefined?Math.floor(a.ageHours)+" h":a.task.due_date||""),urgent:["review_aged","changes","overdue","planned"].includes(a.kind),open:()=>onOpen(a.task)}));
 return <SmartAlertList items={[...items,...extra]}/>;
}
