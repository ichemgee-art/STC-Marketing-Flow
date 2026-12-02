"use client";

import { useMemo, useState, useRef } from "react";
import { CalendarDays, Clock3, Plus, Trash2, Pencil, Check } from "lucide-react";
import { supabase } from "@/lib/supabase";
import {companyMonthRange,inCompanyMonth,companyDefaultDay,addDays} from "@/lib/report-period";
import MonthlyReports from "./monthly-reports";
import {clockParts,timeInputValue} from "@/lib/report-clock";
import { confirmInCurrentLanguage } from "./app-language-provider";
import type { Member } from "@/lib/domain";
import {readableError} from "@/lib/workspace-quality";
import {validWorkPeriod,overlapsDatedWorkPeriod,minutesInput,periodEndMinutes} from "@/lib/seo-hours";

export type SeoHours = {
  id: string; profile_id: string; work_date: string; start_minutes: number;
  end_minutes: number; activities: string; created_by: string; version:number; edited_at:string|null;
};
const cairoToday=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());

const asMinutes=(value:string)=>{const [hours,minutes]=value.split(":").map(Number);return hours*60+minutes;};
const timeLabel=(m:number)=>Math.floor(m/60)+" ساعة"+(m%60?" و"+m%60+" دقيقة":"");
function ClockText({minutes}:{minutes:number}){
 const c=clockParts(minutes);return <span className="seo-clock-text"><bdi>{c.hour}:{c.minute}</bdi> <span>{c.period}</span></span>;
}
function WorkTimeInput({label,value,onChange}:{label:string;value:string;onChange:(v:string)=>void}){
 const c=clockParts(asMinutes(value));
 return <fieldset className="seo-clock-field"><legend>{label}</legend><div className="seo-clock-input" dir="ltr">
 <select aria-label="الساعة" value={c.hour} onChange={e=>onChange(timeInputValue(Number(e.target.value),Number(c.minute),c.ampm))}>{Array.from({length:12},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select>
 <span>:</span><select aria-label="الدقائق" value={c.minute} onChange={e=>onChange(timeInputValue(c.hour,Number(e.target.value),c.ampm))}>{Array.from({length:60},(_,i)=>String(i).padStart(2,"0")).map(m=><option key={m} value={m}>{m}</option>)}</select>
 <select aria-label="صباحًا أو مساءً" value={c.ampm} onChange={e=>onChange(timeInputValue(c.hour,Number(c.minute),e.target.value as "AM"|"PM"))}><option value="AM">صباحًا</option><option value="PM">مساءً</option></select>
 </div></fieldset>;
}
export default function SeoDailyReport({
  profileId, profileName, brand, member, monthKey, entries, onRefresh, onNotice, onError,
}: {
  profileId:string; profileName:string; brand:string; member:Member; monthKey:string; entries:SeoHours[];
  onRefresh:()=>Promise<void>; onNotice:(message:string)=>void; onError:(message:string)=>void;
}) {
  const manager=member.role==="manager";
  const [date,setDate]=useState(()=>{
    const now=cairoToday();
    const preferred=monthKey?companyDefaultDay(monthKey,now):now;
    if(!manager||!monthKey)return preferred;
    const recorded=entries.filter(e=>e.profile_id===profileId&&inCompanyMonth(e.work_date,monthKey)).map(e=>e.work_date).sort().reverse();
    return recorded.includes(preferred)?preferred:recorded[0]||preferred;
  });
  const [start,setStart]=useState("09:00");
  const [end,setEnd]=useState("17:00");
  const activityKey=(d:string)=>"stc:seo-hours-draft:"+member.id+":"+profileId+":"+d;
  const readActivity=(d:string)=>{try{return manager?"":sessionStorage.getItem(activityKey(d))||"";}catch{return "";}};
  const [activity,setActivity]=useState(()=>readActivity(date));
  function changeActivity(value:string){setActivity(value);try{if(value)sessionStorage.setItem(activityKey(date),value);else sessionStorage.removeItem(activityKey(date));}catch{}}
  const [saving,setSaving]=useState(false);
  const lock=useRef(false);
  const [editing,setEditing]=useState<{id:string;version:number;date:string;start:string;end:string}|null>(null);
  const changeDate=(value:string)=>{setEditing(null);setDate(value);setActivity(readActivity(value));};
  const monthEntries=useMemo(()=>entries.filter(e=>e.profile_id===profileId&&!!monthKey&&inCompanyMonth(e.work_date,monthKey)),[entries,profileId,monthKey]);
  const days=useMemo(()=>[...new Set([date,...monthEntries.map(e=>e.work_date)])].filter(d=>!!monthKey&&inCompanyMonth(d,monthKey)).sort().reverse(),[date,monthEntries,monthKey]);
  const rows=monthEntries.filter(e=>e.work_date===date).sort((a,b)=>a.start_minutes-b.start_minutes);
  const duration=rows.reduce((n,r)=>n+r.end_minutes-r.start_minutes,0);
  const monthDuration=monthEntries.reduce((n,r)=>n+r.end_minutes-r.start_minutes,0);
  const draftFrom=asMinutes(start),draftTo=periodEndMinutes(end,draftFrom);
  const editFrom=editing?asMinutes(editing.start):0,editTo=editing?periodEndMinutes(editing.end,editFrom):0;
  async function submitHours() {
    if(manager||lock.current||editing)return;
    if(!monthKey||!inCompanyMonth(date,monthKey)){onError("اختار يوم جوه الشهر اللي فاتحه.");return;}
    const from=asMinutes(start),to=periodEndMinutes(end,from);
    if(!validWorkPeriod(from,to)){
      onError("اتأكد من مواعيد البداية والنهاية.");return;
    }
    if(!activity.trim()||activity.trim().length<2||activity.trim().length>3000){
      onError("اكتب باختصار اشتغلت على إيه خلال الفترة دي.");return;
    }
    if(overlapsDatedWorkPeriod(entries.filter(e=>e.profile_id===profileId),date,from,to)){
      onError("الساعات دي متداخلة مع فترة انت سجلتها قبل كده.");return;
    }
    lock.current=true;setSaving(true);
    try {
      const result=await supabase.from("stc_seo_hours").insert({
        profile_id:profileId,work_date:date,start_minutes:from,end_minutes:to,
        activities:activity.trim(),created_by:member.id,
      });
      if(result.error)throw result.error;
      changeActivity("");await onRefresh();onNotice("اتحفظ تقرير الفترة دي، والساعات اتحسبت.");
    } catch(e) { onError(hoursError(e)); }
    finally {lock.current=false;setSaving(false);}
  }
  function hoursError(error:unknown){
    if(typeof error==="object"&&error!==null&&"code" in error&&error.code==="23P01")return "الساعات دي متداخلة مع فترة انت سجلتها قبل كده.";
    return readableError(error);
  }
  async function saveHoursEdit(){
    if(manager||lock.current||!editing)return;
    const draft=editing;
    const row=rows.find(r=>r.id===draft.id&&r.created_by===member.id);
    if(!row||draft.date!==date||!inCompanyMonth(date,monthKey)){onError("الفترة مش متاحة للتعديل.");return;}
    const from=asMinutes(draft.start),to=periodEndMinutes(draft.end,from);
    if(!validWorkPeriod(from,to)){onError("اتأكد من مواعيد البداية والنهاية.");return;}
    if(overlapsDatedWorkPeriod(entries.filter(e=>e.profile_id===profileId),date,from,to,draft.id)){onError("الساعات دي متداخلة مع فترة انت سجلتها قبل كده.");return;}
    lock.current=true;setSaving(true);
    try{
      const r=await supabase.from("stc_seo_hours").update({start_minutes:from,end_minutes:to}).eq("id",draft.id).eq("profile_id",profileId).eq("work_date",draft.date).eq("created_by",member.id).eq("version",draft.version).select("id");
      if(r.error)throw r.error;
      if(r.data?.length!==1){await onRefresh();throw Error("الفترة اتعدلت من جهاز تاني. الغي التعديل وافتح أحدث نسخة.");}
      setEditing(null);await onRefresh();onNotice("تم تعديل الساعات وتحديث الإجمالي عند ناردين.");
    }catch(e){onError(hoursError(e));}finally{lock.current=false;setSaving(false);}
  }
  async function removeHours(id:string){
    if(manager){onError("حساب ناردين للمتابعة، مش لتسجيل أو مسح ساعات الموظف.");return;}
    if(lock.current||editing)return;
    const row=rows.find(r=>r.id===id&&r.created_by===member.id);
    if(!row)return;
    lock.current=true;setSaving(true);
    try{
      if(!(await confirmInCurrentLanguage("متأكد إنك عايز تمسح فترة الساعات دي؟")))return;
      const r=await supabase.from("stc_seo_hours").delete().eq("id",id).eq("profile_id",profileId).eq("version",row.version).select("id");
      if(r.error)throw r.error;
      if(r.data?.length!==1)throw Error("الفترة اتعدلت من جهاز تاني. الغي التعديل وافتح أحدث نسخة.");
      await onRefresh();onNotice("اتمسحت الفترة دي من التقرير.");
    }catch(e){onError(hoursError(e));}finally{lock.current=false;setSaving(false);}
  }
  return <section className="seo-daily-panel">
    <div className="seo-daily-intro">
      <div><span className="seo-target-kicker">تقرير اليوم</span>
        <h2><Clock3 size={23}/> ساعات الشغل والحاجات اللي اتعملت</h2>
        <p>اختار اليوم وهتشوف ساعات الشغل والأعمال المسجلة في التقرير اليومي فقط.</p>
      </div>
      <div className="seo-daily-actions">
        <label className="seo-daily-picker"><CalendarDays size={18}/> اليوم<input type="date" value={date}
          min={monthKey?companyMonthRange(monthKey).first:undefined} max={monthKey?companyMonthRange(monthKey).last:undefined}
          disabled={saving||!!editing} onChange={e=>{if(monthKey&&inCompanyMonth(e.target.value,monthKey))changeDate(e.target.value);}}/></label>
        <MonthlyReports department="seo" member={member} people={[{id:profileId,name:profileName,brand}]} initialMonth={monthKey||undefined} scopeLabel="تصدير التقرير اليومي" dailyOnly/>
      </div>
    </div>
    <div className="seo-daily-summary">
      <div><Clock3 size={19}/><span>ساعات اليوم</span><strong>{timeLabel(duration)}</strong></div>
      <div><CalendarDays size={19}/><span>ساعات الشهر</span><strong>{timeLabel(monthDuration)}</strong></div>
      <div><CalendarDays size={19}/><span>فترات الشغل المسجلة اليوم</span><strong>{rows.length}</strong></div>
    </div>
    {!manager&&<form className="seo-daily-entry-form" onSubmit={e=>{e.preventDefault();void submitHours();}}>
      <h3><Plus size={19}/> ضيف فترة شغل</h3>
      <div className="seo-daily-entry-fields">
        <WorkTimeInput label="من الساعة" value={start} onChange={setStart}/>
        <WorkTimeInput label="للساعة" value={end} onChange={setEnd}/>
        <label className="seo-daily-activity">عملت إيه؟<textarea rows={2} value={activity} maxLength={3000} onChange={e=>changeActivity(e.target.value)} placeholder="مثلاً: تحديث 3 صفحات، كتابة جزء من بلوج، مراجعة Search Console…" required/><small>{activity.length} / 3000</small></label>
      </div>
      {validWorkPeriod(draftFrom,draftTo)&&<div className="seo-hours-preview"><strong>إجمالي الفترة: <span>{timeLabel(draftTo-draftFrom)}</span></strong>{draftTo>=1440&&<small>النهاية في اليوم التالي <bdi>{addDays(date,1).split("-").reverse().join("/")}</bdi> · كل الساعات تتحسب على يوم البداية.</small>}</div>}
      <button type="submit" disabled={saving||!!editing}><Plus size={17}/>{saving?"بنسجّل…":"سجّل الساعات والشغل"}</button>
    </form>}
    <nav className="seo-day-navigation" aria-label="أيام العمل المسجلة">
      <div className="seo-day-nav-title"><CalendarDays size={19}/><div><strong>أيام العمل المسجلة</strong><p>اختار يوم لعرض تفاصيله</p></div></div>
      <div className="seo-day-buttons">{days.map(d=>{const dayRows=monthEntries.filter(e=>e.work_date===d);const minutes=dayRows.reduce((sum,e)=>sum+e.end_minutes-e.start_minutes,0);return <button type="button" key={d} aria-pressed={d===date} className={d===date?"selected":""} disabled={saving||!!editing} onClick={()=>changeDate(d)}><CalendarDays size={17}/><span><strong><bdi>{d.split("-").reverse().join("/")}</bdi></strong><small>{timeLabel(minutes)}</small></span>{d===date&&<Check size={17}/>}</button>;})}</div>
    </nav>
    <div className="seo-daily-column-grid" style={{gridTemplateColumns:"minmax(0,1fr)"}}>
      <div className="seo-daily-block">
        <h3 className="seo-day-heading"><Clock3 size={19}/><span>تفاصيل اليوم ({rows.length})</span><bdi className="seo-selected-date">{date.split("-").reverse().join("/")}</bdi></h3>
        <div id="seo-day-details">
        {!rows.length&&<p className="seo-daily-muted">مفيش ساعات متسجّلة لليوم ده.</p>}
        <div className="seo-daily-timeline">{rows.map(row=><article key={row.id}>
          <div className="seo-daily-time"><div className="seo-clock-range"><span>من</span> <ClockText minutes={row.start_minutes}/> <span>إلى</span> <ClockText minutes={row.end_minutes}/>{row.end_minutes>=1440&&<span className="seo-next-day">اليوم التالي <bdi>{addDays(row.work_date,1).split("-").reverse().join("/")}</bdi></span>}</div>
            <small>{timeLabel(row.end_minutes-row.start_minutes)}</small></div>
          <p className="seo-activity-text">{row.activities.split(/(https?:\/\/[^\s<>"]+)/gi).map((part,index)=>{if(!/^https?:\/\//i.test(part))return part;try{const url=new URL(part);if(url.protocol!=="https:"&&url.protocol!=="http:")return part;return <a key={index} href={url.href} target="_blank" rel="noopener noreferrer" dir="ltr">{part}</a>;}catch{return part;}})}</p>
          {row.edited_at&&<small className="seo-hours-edited">تم تعديل الساعات</small>}
          {!manager&&row.created_by===member.id&&(editing?.id===row.id?<form className="seo-hours-edit" onSubmit={e=>{e.preventDefault();void saveHoursEdit();}}>
            <div className="seo-hours-edit-fields"><WorkTimeInput label="من الساعة" value={editing.start} onChange={v=>setEditing(old=>old?{...old,start:v}:null)}/><WorkTimeInput label="للساعة" value={editing.end} onChange={v=>setEditing(old=>old?{...old,end:v}:null)}/></div>
            {validWorkPeriod(editFrom,editTo)&&<div className="seo-hours-preview"><strong>إجمالي الساعات بعد التعديل: {timeLabel(editTo-editFrom)}</strong>{editTo>=1440&&<small>النهاية في اليوم التالي <bdi>{addDays(editing.date,1).split("-").reverse().join("/")}</bdi> · كل الساعات تتحسب على يوم البداية.</small>}</div>}
            <div className="seo-hours-actions"><button type="submit" disabled={saving}><Check size={16}/> حفظ التعديل</button><button type="button" className="secondary" disabled={saving} onClick={()=>setEditing(null)}>إلغاء</button></div>
          </form>:<div className="seo-hours-actions"><button type="button" className="secondary" disabled={saving||!!editing} onClick={()=>setEditing({id:row.id,version:row.version,date:row.work_date,start:minutesInput(row.start_minutes),end:minutesInput(row.end_minutes)})}><Pencil size={15}/> تعديل الساعات</button><button type="button" className="danger" disabled={saving||!!editing} onClick={()=>void removeHours(row.id)}><Trash2 size={15}/> حذف الفترة</button></div>)}
        </article>)}</div></div>
      </div>
    </div>
  </section>;
}
