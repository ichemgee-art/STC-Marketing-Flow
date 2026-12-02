"use client";
import {useEffect,useState,useMemo} from "react";
import {BarChart3,RefreshCw,ChevronDown} from "lucide-react";
import type {Task,Member} from "@/lib/domain";
import {supabase} from "@/lib/supabase";
import {loadPages} from "@/lib/load-pages";
import {companyMonthKey,companyMonthRange,cairoDate} from "@/lib/report-period";
import {readableError,createRefreshScheduler} from "@/lib/workspace-quality";
import {taskPerformance,seoPerformance,mediaPerformance,previousCompanyMonth,ratio,type AnalyticsEvent,type SeoTarget,type SeoProgress,type SeoHour,type SeoMetric,type MediaBrief,type MediaReport} from "@/lib/performance-analytics";
import {seoMetricLabel} from "@/lib/seo-metric-labels";
import {cats} from "@/lib/weekly-report";
import "./performance-analytics.css";
type Person={id:string;display_name:string;brand?:string};
type Mode="content"|"seo"|"media";
type Props={member:Member;mode:Mode|"manager";tasks?:Task[];people?:Person[];profiles?:Person[];mediaProfiles?:Person[];profileId?:string;initialMonth?:string;defaultOpen?:boolean};
type Data={events:AnalyticsEvent[];targets:SeoTarget[];progress:SeoProgress[];hours:SeoHour[];metrics:SeoMetric[];briefs:MediaBrief[];reports:MediaReport[];at:string};
const empty=():Data=>({events:[],targets:[],progress:[],hours:[],metrics:[],briefs:[],reports:[],at:""});
const fmt=(v:number)=>v.toLocaleString("en-US",{maximumFractionDigits:2});
const hours=(n:number)=>Math.floor(n/60)+":"+String(n%60).padStart(2,"0");
const rate=(n:number,d:number)=>ratio(n,d)===null?"—":ratio(n,d)+"%";
function Metric({label,value,detail,previous}:{label:string;value:string|number;detail?:string;previous?:string|number}){return <article className="pa-metric"><span>{label}</span><strong dir="ltr">{value}</strong><small className="pa-metric-detail">{detail||""}</small>{previous!==undefined&&<small className="pa-previous">الفترة السابقة: <bdi>{previous}</bdi></small>}</article>;}
function Bars({title,rows}:{title:string;rows:{name:string;value:number;other?:number}[]}){const max=Math.max(1,...rows.flatMap(r=>[r.value,r.other||0]));return <section className="pa-chart"><h4>{title}</h4>{!rows.length?<p>لا توجد بيانات كافية</p>:rows.map((r,i)=><div className="pa-bar-row" key={r.name+":"+i}><span>{r.name}</span><div className="pa-bars"><div><i style={{width:r.value/max*100+"%"}}/></div>{r.other!==undefined&&<div><i className="gold" style={{width:r.other/max*100+"%"}}/></div>}</div><bdi>{fmt(r.value)}{r.other!==undefined?" / "+fmt(r.other):""}</bdi></div>)}</section>;}
export default function PerformanceAnalytics({member,mode,tasks=[],people=[],profiles=[],mediaProfiles=[],profileId,initialMonth,defaultOpen=false}:Props){
 const current=companyMonthKey(cairoDate(new Date().toISOString()));
 const [month,setMonth]=useState(initialMonth||current),[section,setSection]=useState<Mode>(mode==="manager"?"content":mode),[scope,setScope]=useState(profileId||"all"),[open,setOpen]=useState(defaultOpen),[revision,setRevision]=useState(0);
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true);
 const prior=previousCompanyMonth(month),range=companyMonthRange(month),priorRange=companyMonthRange(prior);
 const options=section==="content"?people:section==="seo"?profiles:mediaProfiles;
 const owner=mode==="manager"||mode==="content"&&member.shared_team?scope:profileId||(section==="content"?member.id:"all");
 const seoScope=owner==="all"?options.map(p=>p.id):[owner];
 const hasDepartment=mode==="manager";
 const hasScope=(hasDepartment||member.shared_team&&section==="content")&&options.length>0;
 const selectMode=(s:Mode)=>{if(section!==s){setSection(s);setScope("all");setData(null);}};
 useEffect(()=>{
  if(!open)return;let disposed=false,running=false,again=false;
  async function load(){
   if(disposed)return;if(running){again=true;return;}running=true;setLoading(true);setError("");
   try{const d=empty();
    if(section==="content"){const r=await loadPages<AnalyticsEvent>((a,b)=>supabase.from("stc_events").select("task_id,action,created_at,details").in("action",["assigned","reassigned","in_progress","waiting_review","changes_requested","approved"]).order("id").range(a,b));if(r.error)throw r.error;d.events=r.data;}
    if(section==="seo"){
     const [t,p,h,m]=await Promise.all([
      loadPages<SeoTarget>((a,b)=>supabase.from("stc_seo_targets").select("id,profile_id,month_key,title,target_count,cadence,target_unit").in("month_key",[month,prior]).is("archived_at",null).order("id").range(a,b)),
      loadPages<SeoProgress>((a,b)=>supabase.from("stc_seo_progress").select("target_id,work_date,done_count").gte("work_date",priorRange.first).lte("work_date",range.last).order("id").range(a,b)),
      loadPages<SeoHour>((a,b)=>supabase.from("stc_seo_hours").select("profile_id,work_date,start_minutes,end_minutes").gte("work_date",priorRange.first).lte("work_date",range.last).order("id").range(a,b)),
      loadPages<SeoMetric>((a,b)=>supabase.from("stc_seo_metrics").select("id,profile_id,month_key,metric_key,before_value,after_value,status").in("month_key",[month,prior]).order("id").range(a,b))]);
     for(const r of [t,p,h,m])if(r.error)throw r.error;d.targets=t.data;d.progress=p.data;d.hours=h.data;d.metrics=m.data;
    }
    if(section==="media"){
     const [b,r]=await Promise.all([loadPages<MediaBrief>((a,z)=>supabase.from("stc_media_briefs").select("id,profile_id,created_at").is("deleted_at",null).order("id").range(a,z)),loadPages<MediaReport>((a,z)=>supabase.from("stc_media_submissions").select("brief_id,status,actual_spend,currency,results_count,result_label,created_at,updated_at").order("id").range(a,z))]);if(b.error||r.error)throw b.error||r.error;d.briefs=b.data;d.reports=r.data;
    }
    if(!disposed){d.at=new Date().toISOString();setData(d);}
   }catch(e){if(!disposed){setData(null);setError(readableError(e));}}finally{running=false;if(!disposed){setLoading(false);if(again){again=false;void load();}}}
  }
  const tables=section==="content"?["stc_tasks","stc_events"]:section==="seo"?["stc_seo_targets","stc_seo_progress","stc_seo_hours","stc_seo_metrics"]:["stc_media_briefs","stc_media_submissions"];
  const scheduled=createRefreshScheduler(()=>void load(),300);
  const channel=supabase.channel("performance-"+member.id+"-"+section+"-"+crypto.randomUUID());
  for(const table of tables)channel.on("postgres_changes",{event:"*",schema:"public",table},scheduled.request);
  channel.subscribe(s=>{if(s==="SUBSCRIBED")scheduled.request();});
  void load();const wake=()=>{if(document.visibilityState==="visible")scheduled.request();};const timer=setInterval(wake,60000);window.addEventListener("focus",wake);window.addEventListener("online",wake);
  return()=>{disposed=true;scheduled.cancel();clearInterval(timer);window.removeEventListener("focus",wake);window.removeEventListener("online",wake);void supabase.removeChannel(channel);};
 },[open,section,member.id,month,prior,priorRange.first,range.last,revision]);
 const content=useMemo(()=>data&&section==="content"?{now:taskPerformance(tasks,data.events,month,owner),previous:taskPerformance(tasks,data.events,prior,owner)}:null,[data,section,tasks,month,prior,owner]);
 const media=useMemo(()=>data&&section==="media"?{now:mediaPerformance(data.briefs,data.reports,month,owner),previous:mediaPerformance(data.briefs,data.reports,prior,owner)}:null,[data,section,month,prior,owner]);
 return <section className={"pa-panel pa-mode-"+section+(open?" is-open":" is-collapsed")}><div className="pa-heading"><div className="pa-title"><span className="pa-title-icon"><BarChart3 size={21}/></span><div><h2>تحليل الأداء</h2><p>مؤشرات مبنية على الشغل المسجل فعليًا</p></div></div><button type="button" className="pa-button pa-open-button" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?"إخفاء التحليل":"عرض التحليل"}<ChevronDown size={16}/></button></div>
 {open&&<><div className={"pa-controls"+(hasDepartment?" has-department":"")+(hasScope?" has-scope":"")}>
 {hasDepartment&&<div className="pa-control-field pa-control-department"><span className="pa-field-label">القسم</span><nav className="pa-tabs" aria-label="القسم">{([["content","المحتوى والتصميم"],["seo","SEO"],["media","Media Buying"]] as const).map(([key,label])=><button key={key} type="button" aria-pressed={section===key} onClick={()=>selectMode(key)}>{label}</button>)}</nav></div>}
 <label className="pa-control-field pa-control-month"><span className="pa-field-label">شهر التحليل</span><input type="month" max={current} value={month} onChange={e=>{if(e.target.value&&e.target.value<=current&&e.target.value!==month){setData(null);setMonth(e.target.value);}}}/></label>
 {hasScope&&<label className="pa-control-field pa-control-scope"><span className="pa-field-label">الموظف</span><select value={scope} onChange={e=>setScope(e.target.value)}><option value="all">كل التيم</option>{options.map(p=><option key={p.id} value={p.id}>{p.display_name}{p.brand?" · "+p.brand:""}</option>)}</select></label>}
 <button type="button" className="pa-button pa-refresh" disabled={loading} onClick={()=>setRevision(v=>v+1)}><RefreshCw size={15}/> تحديث المؤشرات</button></div>
 <div className="pa-period"><span>الفترة الحالية <bdi>{range.first} — {range.last}</bdi></span><span>الفترة السابقة <bdi>{priorRange.first} — {priorRange.last}</bdi></span></div>
 {loading&&!data&&<p role="status">تحميل المؤشرات…</p>}{error&&<p role="alert" className="pa-error">{error}</p>}
 {data&&content&&(()=>{const n=content.now,p=content.previous;const statuses=[["لم يبدأ","todo"],["شغال عليها","in_progress"],["هتتعمل بكرة","tomorrow"],["مستني مراجعة","waiting_review"],["مطلوب تعديل","changes_requested"],["تم الاعتماد","approved"]] as const;return <><div className={"pa-grid pa-grid-"+section}><Metric label="تاسكات تم تكليفها" value={n.assigned} previous={p.assigned}/><Metric label="تاسكات تم تسليمها" value={n.submissions} previous={p.submissions}/><Metric label="تاسكات تم اعتمادها" value={n.approved} previous={p.approved}/><Metric label="تاسكات رجعت للتعديل" value={n.changes} previous={p.changes}/><Metric label="نسبة التسليم في الموعد" value={rate(n.onTime,n.dated)} detail={n.onTime+"/"+n.dated+" حالات قابلة للقياس"} previous={rate(p.onTime,p.dated)}/><Metric label="الاعتماد من أول مراجعة" value={rate(n.firstPass,n.reviewed)} detail={n.firstPass+"/"+n.reviewed+" حالات قابلة للقياس"} previous={rate(p.firstPass,p.reviewed)}/><Metric label="متوسط مدة التنفيذ (ساعة)" value={n.execution===null?"—":fmt(n.execution)} detail={n.executionN+" حالات قابلة للقياس"}/><Metric label="متوسط انتظار المراجعة (ساعة)" value={n.reviewWait===null?"—":fmt(n.reviewWait)} detail={n.reviewN+" حالات قابلة للقياس"}/></div>
 <div className="pa-chart-grid"><Bars title="حركة التسليم والاعتماد حسب اليوم" rows={Object.entries(n.days).sort().map(([day,v])=>({name:day,value:v.submitted,other:v.approved}))}/><Bars title="حالة التاسكات الحالية (كل التواريخ)" rows={statuses.map(([name,key])=>({name,value:n.current.filter(t=>t.status===key).length}))}/><Bars title="الكميات المعتمدة حسب نوع الشغل" rows={Object.entries(n.categories).map(([key,value])=>({name:cats[key]||key,value}))}/></div><p className="pa-note"><span className="pa-legend"><i/>التسليمات</span><span className="pa-legend gold"><i/>الاعتمادات</span></p><details className="pa-method"><summary>طريقة حساب المؤشرات</summary><p className="pa-note">الأزرق: التسليمات · الذهبي: الاعتمادات. كل تاسك يُحسب مرة لكل مؤشر. وقت التنفيذ هو الوقت المنقضي من بداية التنفيذ للتسليم، مش ساعات الحضور. الإحصائيات تستبعد التاسكات المحذوفة وتعتمد على سجل الحركات المتاح؛ التخصيص للفرد من صاحب التاسك وقت الحركة.</p></details>
 {mode==="manager"&&owner==="all"&&people.length>0&&<div className="pa-table-wrap"><h4>مقارنة أعضاء المحتوى والتصميم</h4><table><thead><tr><th>الموظف</th><th>تسليمات</th><th>اعتمادات</th><th>في الموعد</th><th>أول مراجعة</th></tr></thead><tbody>{people.map(person=>{const k=taskPerformance(tasks,data.events,month,person.id);return <tr key={person.id}><td data-no-translate>{person.display_name}</td><td>{k.submissions}</td><td>{k.approved}</td><td>{rate(k.onTime,k.dated)} ({k.dated})</td><td>{rate(k.firstPass,k.reviewed)} ({k.reviewed})</td></tr>;})}</tbody></table></div>}</>;})()}
 {data&&section==="seo"&&seoScope.map(id=>{const n=seoPerformance(id,month,data.targets,data.progress,data.hours,data.metrics),p=seoPerformance(id,prior,data.targets,data.progress,data.hours,data.metrics);const who=options.find(v=>v.id===id);return <div key={id} className="pa-subsection">{who&&<h3 data-no-translate>{who.display_name} · {who.brand}</h3>}<div className={"pa-grid pa-grid-"+section}><Metric label="ساعات مسجلة (س:د)" value={hours(n.minutes)} previous={hours(p.minutes)}/><Metric label="أيام العمل المسجلة" value={n.workDays} previous={p.workDays}/><Metric label="التارجت الشهري المكتمل" value={n.met+"/"+n.total} previous={p.met+"/"+p.total}/><Metric label="نسبة التارجت المكتمل" value={rate(n.met,n.total)} previous={rate(p.met,p.total)}/><Metric label="مؤشرات معتمدة" value={n.approved}/><Metric label="مؤشرات مستنية مراجعة" value={n.pending}/><Metric label="مؤشرات مطلوب تعديلها" value={n.changes}/></div>
 <div className="pa-chart-grid"><Bars title="ساعات الشغل حسب يوم البداية" rows={Object.entries(n.days).sort().map(([name,value])=>({name,value:value/60}))}/><Bars title="التقدم في التارجت الرقمي (%)" rows={n.targets.filter(t=>t.target_count&&t.target_count>0).map(t=>({name:t.title,value:Math.round(t.done/t.target_count!*100)}))}/></div>
 <div className="pa-table-wrap"><h4>مؤشرات الموقع قبل وبعد</h4>{n.metrics.length?<table><thead><tr><th>المؤشر</th><th>قبل</th><th>بعد</th><th>الفرق</th><th>الحالة</th></tr></thead><tbody>{n.metrics.map(m=><tr key={m.id}><td>{seoMetricLabel(m.metric_key)}</td><td>{m.before_value??"—"}</td><td>{m.after_value??"—"}</td><td>{m.before_value!=null&&m.after_value!=null?fmt(Number(m.after_value)-Number(m.before_value)):"—"}</td><td>{m.status==="approved"?"تم الاعتماد":m.status==="pending_review"?"مستني مراجعة":m.status==="changes_requested"?"مطلوب تعديل":"مسودة"}</td></tr>)}</tbody></table>:<p>لا توجد بيانات كافية</p>}</div><p className="pa-note">ساعات الليل تُحتسب على يوم البداية. الأرقام قبل وبعد من التقارير المسجلة، وليست قياسًا مباشرًا من Google.</p></div>;})}
 {data&&media&&(()=>{const n=media.now,p=media.previous;return <><div className={"pa-grid pa-grid-"+section}><Metric label="تكليفات الحملات" value={n.assigned} previous={p.assigned}/><Metric label="تقارير تم إرسالها" value={n.reported} previous={p.reported}/><Metric label="تقارير معتمدة" value={n.approved} previous={p.approved}/><Metric label="مستني مراجعة" value={n.pending}/><Metric label="مطلوب تعديل" value={n.changes}/><Metric label="نسبة التقارير المعتمدة" value={rate(n.approved,n.reported)} previous={rate(p.approved,p.reported)}/></div><div className="pa-chart-grid"><Bars title="الحملات حسب حالة التقرير" rows={[{name:"تم الاعتماد",value:n.approved},{name:"مستني مراجعة",value:n.pending},{name:"مطلوب تعديل",value:n.changes},{name:"بدون تقرير",value:n.assigned-n.reported}]}/><section className="pa-chart"><h4>المصروف الفعلي المسجل</h4>{Object.keys(n.spend).length?Object.entries(n.spend).map(([currency,v])=><div className="pa-line" key={currency}><bdi>{fmt(v.amount)} {currency}</bdi><small>{v.count} تقارير معتمدة</small></div>):<p>لا توجد بيانات كافية</p>}</section><section className="pa-chart"><h4>النتائج والتكلفة لكل نتيجة</h4>{Object.entries(n.results).map(([label,v])=><div className="pa-line" key={label}><bdi>{fmt(v)}</bdi><span data-no-translate>{label}</span></div>)}{Object.entries(n.cost).map(([label,v])=><div className="pa-line" key={label}><bdi>{fmt(v.spend/v.results)}</bdi><small data-no-translate>{label} ({v.count})</small></div>)}{!Object.keys(n.results).length&&<p>لا توجد بيانات كافية</p>}</section></div><p className="pa-note">التحليل حسب شهر تكليف الحملة وحالة آخر تقرير حالي، وليس مصروف الشهر المحاسبي. المصروف والنتائج من التقارير المعتمدة، والعملات وأنواع النتائج منفصلة.</p></>;})()}
 {data&&<p className="pa-note">آخر تحديث <bdi>{new Date(data.at).toLocaleString("en-GB",{timeZone:"Africa/Cairo"})}</bdi>{loading?" · جاري التحديث…":""}</p>}
 </>}</section>;
}
