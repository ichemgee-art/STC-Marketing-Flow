"use client";
import {useState,useEffect} from "react";
import {supabase} from "@/lib/supabase";
import {companyMonthKey} from "@/lib/report-period";
import {confirmInCurrentLanguage} from "./app-language-provider";
import {readableError} from "@/lib/workspace-quality";
import type {SeoTarget,SeoProgress} from "./seo-target-board";
export default function LegacyProgressReview({target,entry,onSaved}:{target:SeoTarget;entry:SeoProgress;onSaved:()=>void|Promise<void>}){
 const [choices,setChoices]=useState<{id:string;title:string;target_count:number|null;cadence:string}[]>([]),[decision,setDecision]=useState(""),[destination,setDestination]=useState(""),[err,setErr]=useState(""),[busy,setBusy]=useState(false);
 const month=companyMonthKey(entry.work_date);
 useEffect(()=>{let active=true;void(async()=>{const [r,t]=await Promise.all([supabase.from("stc_legacy_progress_reviews").select("decision").eq("source_progress_id",entry.id).maybeSingle(),supabase.from("stc_seo_targets").select("id,title,target_count,cadence").eq("profile_id",target.profile_id).eq("month_key",month).is("archived_at",null)]);if(!active)return;if(r.error||t.error){setErr(r.error?.message||t.error?.message||"تعذر التحميل");return;}setDecision(r.data?.decision||"");setChoices((t.data||[]).filter(x=>x.title.trim().toLowerCase()===target.title.trim().toLowerCase()&&x.cadence===target.cadence&&(x.target_count===null)===(target.target_count===null)));})();return()=>{active=false;};},[entry.id,month,target.profile_id,target.title,target.cadence,target.target_count]);
 async function review(){if(busy||decision)return;if(!await confirmInCurrentLanguage(destination?"نقل الإنجاز للشهر الصحيح مع الاحتفاظ بالسجل الأصلي؟":"الاحتفاظ بالسجل القديم بدون احتسابه في الشهر الجديد؟",{title:"مراجعة سجل قديم",confirmText:"تأكيد المراجعة",tone:"normal"}))return;setBusy(true);try{const r=await supabase.rpc("stc_review_legacy_progress",{p_source:entry.id,p_destination:destination||null});if(r.error)throw r.error;setDecision(destination?"transferred":"retained");await onSaved();}catch(e){setErr(readableError(e));}finally{setBusy(false);}}
 return <div className="seo-progress-history"><small>الشهر الصحيح: {month}</small>{decision?<b>{decision==="transferred"?"تم نقله للشهر الصحيح":"تمت المراجعة — محفوظ كسجل قديم"}</b>:<><select value={destination} disabled={busy} onChange={e=>setDestination(e.target.value)}><option value="">احتفظ بالسجل القديم</option>{choices.map(t=><option key={t.id} value={t.id}>نقل إلى {t.title} · {month}</option>)}</select><button className="seo-live-edit" type="button" disabled={busy} onClick={()=>void review()}>تأكيد المراجعة</button>{!choices.length&&<small>مفيش تارجت مطابق مفتوح في الشهر الصحيح.</small>}</>}{err&&<small role="alert">{err}</small>}</div>;
}
