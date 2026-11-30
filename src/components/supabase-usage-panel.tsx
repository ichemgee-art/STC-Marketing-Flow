"use client";
import {usageRatio} from "@/lib/presence-state";
const bytes=(n:number)=>n>=1e9?(n/1e9).toFixed(2)+" GB":n>=1e6?(n/1e6).toFixed(2)+" MB":n>=1e3?(n/1e3).toFixed(1)+" KB":n+" B";
export default function SupabaseUsagePanel({storageBytes,databaseBytes,measuredAt}:{storageBytes:number|null;databaseBytes:number|null;measuredAt:string|null}){
 const measured=[{name:"حجم الملفات الحالية",used:storageBytes===null?null:Number(storageBytes),limit:1e9},{name:"حجم قاعدة البيانات",used:databaseBytes,limit:500e6}];
 return <section className="storage-usage-panel"><header className="storage-usage-head"><div><h2>لوحة استهلاك Supabase</h2><small>حدود خطة Free المرجعية</small></div><a href="https://supabase.com/dashboard/org/rhizoivnrwzfdlfyjipc/usage" target="_blank" rel="noopener noreferrer">عرض الاستهلاك الرسمي</a></header>
 <div className="storage-usage-grid">{measured.map(m=>{const r=usageRatio(m.used,m.limit);return <article className="storage-usage-card" key={m.name}><strong>{m.name}</strong><small>قياس مباشر للمشروع</small>{r&&m.used!==null?<><b dir="ltr">{bytes(m.used)}</b><div className="storage-usage-percent"><small>{r.percent.toFixed(2)}%</small><small dir="ltr">{bytes(m.limit)}</small></div><div className="storage-usage-track" role="progressbar" aria-label={m.name} aria-valuenow={Math.min(100,r.percent)}><span className={r.percent>=85?"danger":r.percent>=70?"warn":""} style={{width:Math.min(100,r.percent)+"%"}}/></div><small>المتبقي تقريبي <bdi>{bytes(r.remaining)}</bdi></small></>:<><span className="unknown">تعذر قراءة استهلاك Supabase.</span><small>حد الباقة <bdi>{bytes(m.limit)}</bdi></small></>}</article>})}</div>
 <p>الاستهلاك المحاسبي للمؤسسة يختلف عن القياس اللحظي للمشروع.</p>{measuredAt&&<small dir="ltr">{new Date(measuredAt).toLocaleString("en-GB",{timeZone:"Africa/Cairo"})}</small>}
 </section>;
}
