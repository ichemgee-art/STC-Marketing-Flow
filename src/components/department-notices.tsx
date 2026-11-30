"use client";
import {useEffect,useState,useCallback,useRef} from "react";
import {Bell,CheckCheck,X} from "lucide-react";
import {supabase} from "@/lib/supabase";
import {loadPages} from "@/lib/load-pages";
import {notifySound,unlockSound,setNoticeCount} from "@/lib/notification-sound";
import {createRefreshScheduler,readableError} from "@/lib/workspace-quality";
type DeptNotice={id:string;department:"seo"|"media";kind:string;title:string;profile_id:string;month_key:string|null;created_at:string;read_at:string|null;actor_id:string|null};
const labels:Record<string,string>={assigned:"تكليف جديد",updated:"تم تعديل التكليف",waiting_review:"مستني مراجعتك",approved:"تم الاعتماد",changes_requested:"مطلوب تعديل"};
export default function DepartmentNotices({memberId,onOpen}:{memberId:string;onOpen?:(n:DeptNotice)=>void}){
 const [rows,setRows]=useState<DeptNotice[]>([]),[open,setOpen]=useState(false),[error,setError]=useState(""),[limit,setLimit]=useState(30);
 const serial=useRef(0),seen=useRef<Set<string>|null>(null);
 const refresh=useCallback(async()=>{
  const n=++serial.current;const r=await loadPages<DeptNotice>((a,b)=>supabase.from("stc_department_notices").select("*").eq("recipient_id",memberId).order("created_at",{ascending:false}).order("id").range(a,b));
  if(n!==serial.current)return;if(r.error){setError(r.error.message);return;}
  const prior=seen.current;
  if(prior){for(const row of r.data.filter(x=>!x.read_at&&!prior.has(x.id)).slice(0,3)){notifySound(memberId,row.kind==="approved"?"approved":row.kind==="waiting_review"?"review":"assigned",row.id,row.created_at);}}
  seen.current=new Set(r.data.map(x=>x.id));setRows(r.data);setError("");
 },[memberId]);
 useEffect(()=>{
  const scheduled=createRefreshScheduler(()=>void refresh(),200);void refresh();
  const channel=supabase.channel("department-notices-"+memberId+"-"+crypto.randomUUID()).on("postgres_changes",{event:"*",schema:"public",table:"stc_department_notices",filter:"recipient_id=eq."+memberId},scheduled.request).subscribe(state=>{if(state==="SUBSCRIBED")scheduled.request();});
  const timer=setInterval(scheduled.request,20000);const wake=()=>scheduled.request();window.addEventListener("focus",wake);window.addEventListener("online",wake);
  return()=>{serial.current++;scheduled.cancel();clearInterval(timer);window.removeEventListener("focus",wake);window.removeEventListener("online",wake);void supabase.removeChannel(channel);};
 },[memberId,refresh]);
 const unread=rows.filter(x=>!x.read_at).length;
 useEffect(()=>{setNoticeCount("departments",unread);return()=>setNoticeCount("departments",0);},[unread]);
 async function mark(row?:DeptNotice){
  try{let q=supabase.from("stc_department_notices").update({read_at:new Date().toISOString()}).eq("recipient_id",memberId).is("read_at",null);if(row)q=q.eq("id",row.id);const r=await q;if(r.error)throw r.error;await refresh();if(row&&onOpen){setOpen(false);onOpen(row);}}catch(e){setError(readableError(e));}
 }
 return <div className="stc-department-notices" dir="rtl"><button type="button" className="easy-btn easy-btn--light" aria-expanded={open} onClick={()=>{void unlockSound();setOpen(v=>!v);void refresh();}}><Bell size={17}/> تنبيهات الأقسام {unread>0&&<b>({unread})</b>}</button>
 {open&&<section className="stc-department-notice-panel"><div className="easy-notification-top"><strong>تنبيهات SEO والإعلانات</strong><button className="easy-icon" aria-label="إغلاق الإشعارات" onClick={()=>setOpen(false)}><X size={18}/></button></div>
 {error&&<p role="alert">{error}</p>}{!rows.length&&<p>مفيش إشعارات لسه.</p>}
 {rows.slice(0,limit).map(n=><button type="button" className={"easy-notification "+(!n.read_at?"unread":"")} key={n.id} onClick={()=>void mark(n)}><b>{labels[n.kind]||n.kind} · {n.department==="seo"?"SEO":"Media Buyer"}</b><span data-no-translate>{n.title}</span><small>{n.month_key||""} · {new Date(n.created_at).toLocaleString("ar-EG",{timeZone:"Africa/Cairo",hour12:true})}</small></button>)}
 {rows.length>limit&&<button className="easy-read-all" onClick={()=>setLimit(v=>v+30)}>عرض المزيد</button>}{unread>0&&<button className="easy-read-all" onClick={()=>void mark()}><CheckCheck size={16}/> علّمي الكل مقروء</button>}</section>}</div>;
}
