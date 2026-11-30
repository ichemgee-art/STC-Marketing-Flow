"use client";
import {useEffect,useState} from "react";
import type {Task} from "@/lib/domain";
import {supabase} from "@/lib/supabase";
import {loadPages} from "@/lib/load-pages";
import {companyMonthKey,companyMonthRange} from "@/lib/report-period";
import {taskStatusKpis,deliveryKpis,seoKpis,mediaKpis,type KpiEvent,type Target,type Progress,type Hours,type Media} from "@/lib/manager-kpis";
import {readableError} from "@/lib/workspace-quality";
type Profile={id:string;slug:string;display_name:string;brand:string};
type Filter="all"|"active"|"review"|"changes"|"approved"|"late";
type Data={events:KpiEvent[];targets:Target[];progress:Progress[];hours:Hours[];media:Media[];at:string};
export default function ManagerOverview({tasks,today,profiles,onFilter,onSeo,onMedia}:{tasks:Task[];today:string;profiles:Profile[];onFilter:(f:Filter)=>void;onSeo:(slug:string)=>void;onMedia:()=>void}){
 const [open,setOpen]=useState(false),[revision,setRevision]=useState(0),[data,setData]=useState<Data|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(false);
 const month=companyMonthKey(today),range=companyMonthRange(month),counts=taskStatusKpis(tasks,today);
 useEffect(()=>{if(!open)return;let active=true;const load=async()=>{setLoading(true);setError("");try{const [events,targets,progress,hours,media]=await Promise.all([
 loadPages<KpiEvent>((a,b)=>supabase.from("stc_events").select("task_id,action,created_at,details").in("action",["waiting_review","changes_requested","approved"]).order("id").range(a,b)),
 loadPages<Target>((a,b)=>supabase.from("stc_seo_targets").select("id,profile_id,target_count,cadence").eq("month_key",month).is("archived_at",null).order("id").range(a,b)),
 loadPages<Progress>((a,b)=>supabase.from("stc_seo_progress").select("target_id,done_count,work_date").gte("work_date",range.first).lte("work_date",range.last).order("id").range(a,b)),
 loadPages<Hours>((a,b)=>supabase.from("stc_seo_hours").select("profile_id,start_minutes,end_minutes").gte("work_date",range.first).lte("work_date",range.last).order("id").range(a,b)),
 loadPages<Media>((a,b)=>supabase.from("stc_media_submissions").select("currency,actual_spend,results_count,result_label,stc_media_briefs!inner(id,deleted_at)").eq("status","approved").is("stc_media_briefs.deleted_at",null).order("id").range(a,b))
 ]);for(const r of [events,targets,progress,hours,media])if(r.error)throw r.error;if(active)setData({events:events.data,targets:targets.data,progress:progress.data,hours:hours.data,media:media.data,at:new Date().toISOString()});}catch(e){if(active){setData(null);setError(readableError(e));}}finally{if(active)setLoading(false);}};void load();return()=>{active=false;};},[open,revision,month,range.first,range.last]);
 const delivery=data?deliveryKpis(tasks,data.events,month):null,media=data?mediaKpis(data.media):null;
 const pct=(n:number,d:number)=>d?Math.round(n/d*100)+"%":"—";
 const cards:{label:string;value:number;filter:Filter;style?:string}[]=[{label:"إجمالي التاسكات",value:counts.total,filter:"all"},{label:"جاري التنفيذ أو لم يبدأ",value:counts.open,filter:"active"},{label:"مستني مراجعة",value:counts.review,filter:"review",style:"review"},{label:"مطلوب تعديل",value:counts.changes,filter:"changes"},{label:"تم الاعتماد",value:counts.approved,filter:"approved",style:"approved"},{label:"متأخرة وغير معتمدة",value:counts.late,filter:"late",style:"late"}];
 return <section className="flow-overview"><div className="flow-overview-head"><div><h2>لوحة متابعة الإدارة</h2><p>حالة التاسكات الحالية</p></div><button className="easy-btn easy-btn--light" type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?"إخفاء مؤشرات الأداء":"عرض مؤشرات الأداء"}</button></div>
 <div className="flow-overview-grid">{cards.map(c=><button key={c.filter} type="button" className={"flow-overview-metric "+(c.style||"")} onClick={()=>onFilter(c.filter)}><span>{c.label}</span><strong>{c.value}</strong></button>)}</div>
 {open&&<div className="flow-kpi-detail"><div className="flow-kpi-row"><h3>مؤشرات الشهر الحالي <bdi>{range.first} — {range.last}</bdi></h3><button type="button" disabled={loading} onClick={()=>setRevision(v=>v+1)}>تحديث المؤشرات</button></div>
 {loading&&<p role="status">تحميل المؤشرات…</p>}{error&&<p className="easy-error" role="alert">{error}</p>}
 {!loading&&delivery&&data&&media&&<><div className="flow-kpi-grid"><div className="flow-overview-metric"><span>نسبة التسليم في الموعد</span><strong>{pct(delivery.onTime,delivery.dated)}</strong><small>{delivery.onTime}/{delivery.dated} <span>حالات قابلة للقياس</span></small></div><div className="flow-overview-metric"><span>الاعتماد من أول مراجعة</span><strong>{pct(delivery.firstPass,delivery.reviewed)}</strong><small>{delivery.firstPass}/{delivery.reviewed} <span>حالات قابلة للقياس</span></small></div></div><p className="flow-kpi-note">التسليم والاعتماد حسب سجل الحركات، وليس تاريخ تعديل التاسك.</p>
 <div className="flow-kpi-grid">{profiles.map(p=>{const k=seoKpis(p.id,data.targets,data.progress,data.hours);return <div key={p.id} className="flow-overview-metric"><div className="flow-kpi-row"><b>{p.display_name} · {p.brand}</b><button type="button" onClick={()=>onSeo(p.slug)}>SEO</button></div><strong>{k.total?k.met+"/"+k.total:"—"}</strong><span>تارجت مكتمل / تارجت رقمي</span><small>{Math.floor(k.minutes/60)}:{String(k.minutes%60).padStart(2,"0")} <span>ساعات مسجلة</span></small></div>})}</div>
 <div className="flow-overview-metric"><div className="flow-kpi-row"><b>Media Buyer</b><button type="button" onClick={onMedia}>عرض التفاصيل</button></div><span>التقارير المعتمدة الحالية</span><strong>{media.count}</strong><span>المصروف الفعلي المسجل</span>{Object.entries(media.spend).map(([currency,amount])=><b key={currency}><bdi>{amount.toLocaleString("en-US",{maximumFractionDigits:2})} {currency}</bdi></b>)}{!Object.keys(media.spend).length&&<span>لا توجد بيانات كافية</span>}<p className="flow-kpi-note">المصروف حسب التقارير المعتمدة الحالية، وليس مصروف الشهر.</p></div><p className="flow-kpi-note">آخر تحديث <bdi>{new Date(data.at).toLocaleString("en-GB",{timeZone:"Africa/Cairo"})}</bdi></p></>}
 </div>}</section>;
}
