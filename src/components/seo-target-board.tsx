"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, CheckCircle2, ClipboardCheck, Pencil, Plus, Target, X, Filter, Copy, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import SeoProgressEdit from "./seo-progress-edit";
import LegacyProgressReview from "./legacy-progress-review";
import {otherSeoSlug,sameTarget,targetCopyInsert,type TargetDefinition} from "@/lib/seo-target-copy";
import {confirmInCurrentLanguage} from "./app-language-provider";
import {companyMonthRange,inCompanyMonth,companyDefaultDay} from "@/lib/report-period";
import {progressCount,targetQuantity,isTargetComplete,countCompletedMonthlyTargets} from "@/lib/seo-progress-correction";

export type SeoTarget = {
  id:string;profile_id:string;month_key:string;title:string;details:string;
  target_count:number|null;target_unit:string;cadence:"monthly"|"daily";archived_at?:string|null;
};
export type SeoProgress = {
  id:string;target_id:string;work_date:string;done_count:number;note:string;created_by:string;created_at:string;version?:number;
};
const targetMemory = new Map<string,{at:number;targets:SeoTarget[];progress:SeoProgress[]}>();
export function clearSeoTargetMemory(){targetMemory.clear();}

function cairoToday() {return new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());}
function sumFor(t:SeoTarget,logs:SeoProgress[],day:string) {
  return logs.filter(p=>p.target_id===t.id&&inCompanyMonth(p.work_date,t.month_key)&&(t.cadence==="monthly"||p.work_date===day)).reduce((n,p)=>n+p.done_count,0);
}
function countAll(id:string, logs:SeoProgress[],monthKey:string) {return logs.filter(x=>x.target_id===id&&inCompanyMonth(x.work_date,monthKey)).reduce((sum,x)=>sum+x.done_count,0);}
export default function SeoTargetBoard({
 profileId,profileSlug,monthKey,manager,memberId,onNotice,onError,onUpdated
}:{
 profileId:string;profileSlug:string;monthKey:string;manager:boolean;memberId:string;
 onNotice:(text:string)=>void;onError:(text:string)=>void;onUpdated?:()=>void|Promise<void>;
}) {
 const cacheKey=memberId+":"+profileId+":"+monthKey;
 const recent=targetMemory.get(cacheKey);
 const warm=recent&&Date.now()-recent.at<120_000?recent:null;
 const [targets,setTargets]=useState<SeoTarget[]>(()=>warm?.targets||[]);
 const [archived,setArchived]=useState<SeoTarget[]>([]);
 const [progress,setProgress]=useState<SeoProgress[]>(()=>warm?.progress||[]);
 const [create,setCreate]=useState(false);
 const [editing,setEditing]=useState<SeoTarget|null>(null);
 const [active,setActive]=useState<string|null>(null);
 const [filter,setFilter]=useState<"all"|"pending"|"complete">("all");
 const [amount,setAmount]=useState("1");
 const [note,setNote]=useState("");
 const noteKey="stc-flow2:seo-draft:"+memberId+":"+monthKey+":"+(active||"none");
 useEffect(()=>{
   try{setNote(active?sessionStorage.getItem(noteKey)||"":"");}catch{setNote("");}
 },[noteKey,active]);
 useEffect(()=>{
   if(!active)return;
   try{if(note)sessionStorage.setItem(noteKey,note);else sessionStorage.removeItem(noteKey);}catch{}
 },[noteKey,note,active]);
 const bounds=companyMonthRange(monthKey);
 const [day,setDay]=useState(()=>companyDefaultDay(monthKey,cairoToday()));
 const [busy,setBusy]=useState(false);
 const targetLock=useRef(false);
 const otherSlug=otherSeoSlug(profileSlug);
 const otherName=otherSlug==="sandra"?"ساندرا":"محمد عمر";
 const [loaded,setLoaded]=useState(!!warm);
 const fetchSeq=useRef(0);
 useEffect(()=>()=>{fetchSeq.current++;},[]);
 const load=useCallback(async()=>{
   const seq=++fetchSeq.current;
   const t=await supabase.from("stc_seo_targets").select("*")
     .eq("profile_id",profileId).eq("month_key",monthKey).order("created_at");
   if(seq!==fetchSeq.current)return;
   if(t.error){onError(t.error.message);return;}
   const all=t.data as SeoTarget[];const list=all.filter(t=>!t.archived_at);setArchived(manager?all.filter(t=>!!t.archived_at):[]);
   if(!list.length){
     setTargets([]);setProgress([]);setLoaded(true);
     targetMemory.set(cacheKey,{at:Date.now(),targets:[],progress:[]});
     return;
   }
   const entries:SeoProgress[]=[];
   for(let offset=0;;offset+=500){
     const p=await supabase.from("stc_seo_progress").select("*").in("target_id",list.map(x=>x.id)).order("created_at",{ascending:false}).order("id").range(offset,offset+499);
     if(seq!==fetchSeq.current)return;
     if(p.error){onError(p.error.message);return;}
     entries.push(...(p.data as SeoProgress[]));if(p.data.length<500)break;
   }
   targetMemory.set(cacheKey,{at:Date.now(),targets:list,progress:entries});
   setTargets(list);setProgress(entries);setLoaded(true);
 },[profileId,monthKey,onError,cacheKey,manager]);
 useEffect(()=>{void load();},[load]);
 useEffect(()=>{
   const resume=()=>{if(document.visibilityState==="visible")void load();};
   window.addEventListener("focus",resume);
   document.addEventListener("visibilitychange",resume);
   return()=>{window.removeEventListener("focus",resume);document.removeEventListener("visibilitychange",resume);};
 },[load]);
 useEffect(()=>{
   const channel=supabase.channel("seo-targets-"+profileId+"-"+monthKey)
     .on("postgres_changes",{event:"*",schema:"public",table:"stc_seo_targets"},()=>void load())
     .on("postgres_changes",{event:"*",schema:"public",table:"stc_seo_progress"},()=>void load())
     .subscribe(state=>{if(state==="SUBSCRIBED")void load();});
   const poll=setInterval(()=>{if(document.visibilityState==="visible")void load();},45000);
   return()=>{clearInterval(poll);void supabase.removeChannel(channel);};
 },[profileId,monthKey,load]);
 const monthCompleted=useMemo(()=>countCompletedMonthlyTargets(targets,progress,monthKey),[targets,progress,monthKey]);
 async function getCopyDestination(values:TargetDefinition){
   if(!manager||!otherSlug)throw Error("نسخ التارجت متاح للإدارة فقط.");
   const profile=await supabase.from("stc_seo_profiles").select("id").eq("slug",otherSlug).single();
   if(profile.error)throw profile.error;
   const id=profile.data.id as string;
   const month=await supabase.from("stc_seo_periods").select("id").eq("profile_id",id).eq("month_key",monthKey).eq("period_kind","month").limit(1);
   if(month.error)throw month.error;
   if(!month.data?.length)throw Error("افتحي نفس الشهر عند الموظف التاني الأول، وبعدها انسخي التارجت.");
   let duplicate=false;
   for(let offset=0;;offset+=500){
     const r=await supabase.from("stc_seo_targets").select("title,details,target_count,cadence,target_unit").is("archived_at",null).eq("profile_id",id).eq("month_key",monthKey).order("id").range(offset,offset+499);
     if(r.error)throw r.error;
     if((r.data||[]).some(t=>sameTarget(t,values))){duplicate=true;break;}
     if((r.data||[]).length<500)break;
   }
   return {id,duplicate};
 }
 function targetError(e:unknown){return typeof e==="object"&&e!==null&&"message" in e?String(e.message):"مقدرناش نحفظ التارجت.";}
 async function deleteTarget(target:SeoTarget){
   if(!manager||targetLock.current||target.profile_id!==profileId||target.month_key!==monthKey)return;
   targetLock.current=true;setBusy(true);
   try{
     const confirmed=await confirmInCurrentLanguage(
       "هيتم نقل التارجت للأرشيف مع إنجازاته، وتقدري تسترجعيه. نسخة الموظف التاني والتقرير اليومي مش هيتأثروا.\n"+target.title,
       {title:"تأكيد أرشفة التارجت",confirmText:"أرشفة التارجت",tone:"normal"}
     );
     if(!confirmed)return;
     const r=await supabase.from("stc_seo_targets").update({archived_at:new Date().toISOString()}).eq("id",target.id).eq("profile_id",profileId).eq("month_key",monthKey).is("archived_at",null).select("id");
     if(r.error)throw r.error;
     if(r.data?.length!==1)throw Error("التارجت مش موجود أو مش مسموح بحذفه.");
     clearSeoTargetMemory();
     setTargets(old=>old.filter(t=>t.id!==target.id));setProgress(old=>old.filter(p=>p.target_id!==target.id));
     if(editing?.id===target.id){setEditing(null);setCreate(false);}
     if(active===target.id)setActive(null);
     await load();await onUpdated?.();
     onNotice("تم نقل التارجت للأرشيف.");
   }catch(e){onError(targetError(e));}finally{targetLock.current=false;setBusy(false);}
 }
 async function restoreTarget(target:SeoTarget){
   if(!manager||targetLock.current)return;targetLock.current=true;setBusy(true);
   try{const r=await supabase.from("stc_seo_targets").update({archived_at:null}).eq("id",target.id).eq("profile_id",profileId).eq("month_key",monthKey).not("archived_at","is",null).select("id");if(r.error)throw r.error;if(r.data?.length!==1)throw Error("التارجت مش متاح للاسترجاع.");clearSeoTargetMemory();await load();await onUpdated?.();onNotice("تم استرجاع التارجت بإنجازاته.");}catch(e){onError(targetError(e));}finally{targetLock.current=false;setBusy(false);}
 }
 async function copyTarget(target:SeoTarget){
   if(!manager||!otherSlug||targetLock.current)return;
   targetLock.current=true;setBusy(true);
   try{
     if(!await confirmInCurrentLanguage(otherSlug==="sandra"?"هيتم إنشاء نسخة من التارجت عند ساندرا في نفس الشهر. التارجت الأصلي وإنجازاته هيفضلوا زي ما هم.":"هيتم إنشاء نسخة من التارجت عند محمد عمر في نفس الشهر. التارجت الأصلي وإنجازاته هيفضلوا زي ما هم.",{title:"تأكيد نسخ التارجت",confirmText:"نسخ التارجت",tone:"normal"}))return;
     const dest=await getCopyDestination(target);
     if(dest.duplicate){onNotice("التارجت موجود بالفعل عند الموظف التاني في نفس الشهر.");return;}
     const r=await supabase.from("stc_seo_targets").insert(targetCopyInsert(target,dest.id,monthKey,memberId));
     if(r.error)throw r.error;
     clearSeoTargetMemory();await load();
     onNotice("تم نسخ التارجت بنجاح، والتارجت الأصلي محفوظ زي ما هو.");
   }catch(e){onError(targetError(e));}finally{targetLock.current=false;setBusy(false);}
 }
 async function saveTarget(form:HTMLFormElement){
   if(!manager||targetLock.current)return;
   const f=new FormData(form);
   const title=String(f.get("title")||"").trim();
   const targetCount=targetQuantity(String(f.get("count")||""));
   if(title.length<2||targetCount===undefined){onError("اكتبي اسم التارجت والعدد لو مطلوب بشكل صحيح.");return;}
   targetLock.current=true;setBusy(true);
   try{
     const values={title,details:String(f.get("details")||"").trim(),
       target_count:targetCount,
       cadence:String(f.get("cadence")||"monthly")};
     let message="تمام، التارجت اتسجل وظهر لصاحب الشغل.";
     if(editing){
       const r=await supabase.from("stc_seo_targets").update(values).eq("id",editing.id).eq("profile_id",profileId);
       if(r.error)throw r.error;
     }else{
       const rows=[targetCopyInsert(values,profileId,monthKey,memberId)];
       if(f.get("alsoCopy")==="on"){
         const dest=await getCopyDestination(values);
         if(!dest.duplicate){rows.push(targetCopyInsert(values,dest.id,monthKey,memberId));message="تم إضافة التارجت للموظفين الاتنين.";}
         else message="تم إضافة التارجت هنا، وهو موجود بالفعل عند الموظف التاني.";
       }
       const r=await supabase.from("stc_seo_targets").insert(rows);if(r.error)throw r.error;
     }
     clearSeoTargetMemory();setEditing(null);setCreate(false);await load();onNotice(message);
   }catch(e){onError(targetError(e));}
   finally{targetLock.current=false;setBusy(false);}
 }
 async function saveProgress(target:SeoTarget) {
   // The manager sets targets and reviews employee progress; only the
   // assigned specialist should report completed work.
   if(manager){onError("تسجيل الإنجاز متاح لصاحب الشغل بس، مش لناردين.");return;}
   const n=target.target_count===null?1:progressCount(amount);
   if(n===null){onError("عدد المنجز لازم يكون رقم صحيح أكبر من أو يساوي صفر.");return;}
   if(!inCompanyMonth(day,monthKey)){onError("اختار يوم داخل نفس شهر التارجت.");return;}
   if(target.cadence==="monthly"&&n>0&&sumFor(target,progress,day)+n>(target.target_count??1)){
     onError("العدد ده هيعدّي التارجت الشهري. راجع اللي اتسجّل الأول.");return;
   }
   if(target.cadence==="daily"&&n>0&&sumFor(target,progress,day)+n>(target.target_count??1)){
     onError("العدد ده هيعدّي تارجت اليوم. لو الخطة اتغيرت، ناردين تقدر تعدّل العدد.");return;
   }
   setBusy(true);
   try{
     const r=await supabase.from("stc_seo_progress").insert({
       target_id:target.id,work_date:day,done_count:n,note:note.trim(),created_by:memberId,
     });
     if(r.error)throw r.error;
     try{sessionStorage.removeItem(noteKey);}catch{}
     setNote("");setAmount("1");setActive(null);await load();
     onNotice("اتسجّل الإنجاز ✅ وهتلاقيه في متابعة التارجت.");
   }catch(e){onError(e instanceof Error?e.message:"مقدرناش نسجّل الإنجاز.");}
   finally{setBusy(false);}
 }
 return <section className="seo-target-board">
  <div className="seo-target-header">
   <div><span className="seo-target-kicker">التارجت الرسمي · {monthKey}</span>
    <h2><Target size={23}/> التارجت والمتابعة</h2>
    <p>{manager?"انتي بتحددي المطلوب وبتتابعي اللي الموظف خلّصه. الاسكرينات بتتجمع في تاب الشهر بعيد عن التارجت.":"ده المطلوب منك من ناردين. سجّل اللي خلّصته بـDone مع ملاحظة اختيارية، وارفع الصور في تاب اسكرينات الشهر."}</p>
   </div>
   <div className="seo-target-header-actions">
    <span className="seo-target-achievement"><CheckCircle2 size={18}/>{monthCompleted} تارجت شهري مكتمل</span>
    {manager&&<button type="button" className="seo-target-add" onClick={()=>{setEditing(null);setCreate(x=>!x);}}><Plus size={17}/> ضيفي تارجت</button>}
   </div>
  </div>
  {manager&&(create||editing)&&<form className="seo-target-editor" onSubmit={e=>{e.preventDefault();void saveTarget(e.currentTarget);}} key={editing?.id||"new"}>
    <div className="seo-editor-title"><strong>{editing?"عدّلي التارجت":"تارجت جديد للشهر"}</strong><button type="button" aria-label="إلغاء" onClick={()=>{setEditing(null);setCreate(false);}}><X size={17}/></button></div>
    <label>اسم الشغل<input name="title" defaultValue={editing?.title||""} placeholder="مثلاً: كتابة Blogs" required maxLength={180}/></label>
    <label>تفاصيل أو تعليمات (اختياري)<textarea name="details" defaultValue={editing?.details||""} rows={2} placeholder="المطلوب بالظبط…"/></label>
    <div className="seo-target-form-grid">
      <label>العدد المطلوب (اختياري)<input name="count" type="number" min="0" step="1" max="1000000" defaultValue={editing?.target_count??""} placeholder="اتركيه فاضي أو صفر لو بدون عدد"/></label>
      <label>كل إمتى؟<select name="cadence" defaultValue={editing?.cadence||"monthly"}><option value="monthly">في الشهر</option><option value="daily">كل يوم</option></select></label>
    </div>
    {!editing&&otherSlug&&<label style={{display:"flex",alignItems:"center",gap:8,flexDirection:"row"}}><input type="checkbox" name="alsoCopy" disabled={busy} style={{width:18,height:18,flexShrink:0}}/> <span>ضيفي نفس التارجت عند <span data-no-translate>{otherName}</span> كمان</span></label>}
    <button type="submit" className="seo-target-save" disabled={busy}>{busy?"بنحفظ…":"احفظي التارجت"}</button>
  </form>}
  {manager&&archived.length>0&&<details className="seo-progress-history"><summary>التارجتات المؤرشفة ({archived.length})</summary>{archived.map(t=><div key={t.id}><b data-no-translate>{t.title}</b><p data-no-translate>{t.details}</p><small>{t.target_count??"—"}</small><button type="button" className="seo-live-edit" disabled={busy} onClick={()=>void restoreTarget(t)}>استرجاع التارجت</button></div>)}</details>}
  {!loaded&&<p className="seo-empty-inline">بنحمّل التارجت…</p>}
  {loaded&&!targets.length&&<div className="seo-target-empty">
    <Target size={28}/><strong>لسه ناردين ماحددتش تارجت جديد للشهر ده.</strong>
    <p>الخطة اللي جاية من الإكسيل هتلاقيها تحت في بطاقات «الخطة القديمة». التارجت الجديد بيتسجّل من هنا.</p>
  </div>}
  {!!targets.length&&<>
    <div className="seo-target-day"><CalendarDays size={18}/><span>{manager?"اختاري اليوم عشان تشوفي اللي اتنفّذ:":"اليوم اللي هتسجّل عليه شغلك:"}</span>
      <input type="date" value={day} min={bounds.first} max={bounds.last} onChange={e=>setDay(e.target.value)}/>
    </div>
    <nav className="flow-target-filters" aria-label="تصفية تارجت الشهر"><Filter size={16}/>
      <button type="button" className={filter==="all"?"active":""} onClick={()=>setFilter("all")}>
        الكل <small>{targets.length}</small></button>
      <button type="button" className={filter==="pending"?"active":""} onClick={()=>setFilter("pending")}>
        لسه ناقص <small>{targets.filter(t=>!isTargetComplete(t.target_count,sumFor(t,progress,day))).length}</small></button>
      <button type="button" className={filter==="complete"?"active":""} onClick={()=>setFilter("complete")}>
        اتعمل <small>{targets.filter(t=>isTargetComplete(t.target_count,sumFor(t,progress,day))).length}</small></button>
    </nav>
    <div className="seo-live-card-grid">{targets.filter(t=>{
      const done=t.cadence==="monthly"?countAll(t.id,progress,monthKey):sumFor(t,progress,day);
      return filter==="all"||filter==="complete"&&isTargetComplete(t.target_count,done)||
        filter==="pending"&&!isTargetComplete(t.target_count,done);
    }).map(target=>{
      const done=sumFor(target,progress,day);
      const all=countAll(target.id,progress,monthKey);
      const numeric=target.target_count!==null;
      const pct=target.target_count===null?0:Math.min(100,Math.round((done/target.target_count)*100));
      const completed=isTargetComplete(target.target_count,done);
      const entries=progress.filter(p=>p.target_id===target.id&&inCompanyMonth(p.work_date,monthKey)&&(target.cadence==="monthly"||p.work_date===day));
      const legacy=progress.filter(p=>p.target_id===target.id&&!inCompanyMonth(p.work_date,monthKey));
      return <article key={target.id} className={"seo-live-card"+(completed?" is-done":"")}>
       <div className="seo-live-intro"><div className="seo-live-card-top"><span className={"seo-live-cadence "+target.cadence}>{target.cadence==="daily"?"تارجت يومي":"تارجت شهري"}</span>
         <span className={completed?"seo-live-badge done":"seo-live-badge"}>{completed?"اتعمل ✓":manager?"مستني تنفيذ":"لسه شغال"}</span></div>
       <h3>{target.title}</h3>{target.details&&<p className="seo-live-details">{target.details}</p>}</div>
       <div className={"seo-live-stats"+(!numeric?" seo-live-stats--qualitative":"")}>
       {numeric&&<><div className="seo-live-figures"><strong>{done} <span>/ {target.target_count}</span></strong><small>{target.cadence==="daily"?"في اليوم":"في الشهر"}</small></div>
       <div className="seo-live-track"><div style={{width:pct+"%"}}/></div></>}
       <div className="seo-live-card-foot"><span>{numeric?<>{pct}% من المطلوب {target.cadence==="daily"?"النهارده":""}</>:completed?"تم التنفيذ":"مهمة بدون عدد"}</span></div>
       {numeric&&target.cadence==="daily"&&<p className="seo-target-month-count">إجمالي اللي اتسجّل في الشهر: {all}</p>}
       </div>
       <div className="seo-live-actions">
         {manager&&<div className="seo-live-manager-actions"><button type="button" className="seo-live-edit" disabled={busy} onClick={()=>{setEditing(target);setCreate(false);}}><Pencil size={14}/> تعديل</button>{otherSlug&&<button type="button" className="seo-live-edit seo-live-copy" disabled={busy} onClick={()=>void copyTarget(target)}><Copy size={14}/> نسخ إلى <span data-no-translate>{otherName}</span></button>}<button type="button" className="seo-live-edit seo-live-delete" disabled={busy} onClick={()=>void deleteTarget(target)}><Trash2 size={14}/> أرشفة التارجت</button></div>}
       {!manager&&!completed&&<button type="button" className="seo-live-done-btn" disabled={busy} onClick={()=>{setActive(active===target.id?null:target.id);setNote("");setAmount("1");}}>
         <ClipboardCheck size={17}/> {active===target.id?"اقفل تسجيل الإنجاز":"سجّل Done / إنجاز"}
       </button>}
       </div>
       <div className="seo-live-extra">
       {!manager&&active===target.id&&!completed&&<form className="seo-live-progress-form" onSubmit={e=>{e.preventDefault();void saveProgress(target);}}>
         {target.target_count!==null&&<label>عملت كام؟<input type="number" min="0" max={Math.max(0,target.target_count-done)} value={amount} onChange={e=>setAmount(e.target.value)} required/></label>}
         <label>ملاحظة (اختياري)<textarea rows={2} value={note} onChange={e=>setNote(e.target.value)} placeholder="اللي خلّصته أو رابط الشغل…"/></label>
         <button type="submit" disabled={busy}>{busy?"بنسجّل…":"تمام، سجّل الإنجاز"}</button>
       </form>}
       {entries.length>0&&<details className="seo-progress-history"><summary>آخر الإنجازات والملاحظات ({entries.length})</summary>
         {entries.map(entry=><div key={entry.id}><b>{numeric?entry.done_count:entry.done_count>0?"تم التنفيذ":"لم يتم التنفيذ"} · {entry.work_date}</b>{!inCompanyMonth(entry.work_date,monthKey)&&<small>تسجيل سابق خارج الفترة</small>}{entry.note&&<p data-no-translate>{entry.note}</p>}{!manager&&entry.created_by===memberId&&<SeoProgressEdit entry={entry} qualitative={!numeric} onSaved={load} onNotice={onNotice} onError={onError}/>}</div>)}
       </details>}
       {legacy.length>0&&<details className="seo-progress-history"><summary>تسجيلات قديمة خارج الفترة ({legacy.length})</summary>{legacy.map(entry=><div key={entry.id}><b>{entry.work_date} · {numeric?entry.done_count:entry.done_count>0?"تم التنفيذ":"لم يتم التنفيذ"}</b>{entry.note&&<p data-no-translate>{entry.note}</p>}{manager&&<LegacyProgressReview target={target} entry={entry} onSaved={load}/>}</div>)}</details>}
       </div>
      </article>;
    })}</div>
  </>}
 </section>;
}
