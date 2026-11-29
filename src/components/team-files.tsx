"use client";
import {useEffect,useState,useCallback} from "react";
import {supabase} from "@/lib/supabase";
import {loadPages} from "@/lib/load-pages";
type FileRow={id:string;task_id:string;filename:string;object_path:string;size:number};
type TaskRow={id:string;title:string};
export default function TeamFiles({onBack}:{onBack:()=>void}){
 const [files,setFiles]=useState<FileRow[]>([]),[tasks,setTasks]=useState<TaskRow[]>([]),[query,setQuery]=useState(""),[error,setError]=useState(""),[loading,setLoading]=useState(true),[limit,setLimit]=useState(40);
 const refresh=useCallback(async()=>{setLoading(true);try{const [f,t]=await Promise.all([loadPages<FileRow>((a,b)=>supabase.from("stc_attachments").select("id,task_id,filename,object_path,size").order("id").range(a,b)),loadPages<TaskRow>((a,b)=>supabase.from("stc_tasks").select("id,title").is("deleted_at",null).order("id").range(a,b))]);if(f.error||t.error)throw Error(f.error?.message||t.error?.message);setFiles(f.data);setTasks(t.data);setError("");}catch(e){setError(e instanceof Error?e.message:"تعذر تحميل الملفات");}finally{setLoading(false);}},[]);
 useEffect(()=>{void refresh();},[refresh]);
 const titles=new Map(tasks.map(t=>[t.id,t.title]));
 const visible=files.filter(f=>titles.has(f.task_id)&&(f.filename+" "+titles.get(f.task_id)).toLowerCase().includes(query.toLowerCase()));
 async function download(f:FileRow){const r=await supabase.storage.from("stc-task-files").createSignedUrl(f.object_path,60,{download:f.filename});if(r.error){setError(r.error.message);return;}const a=document.createElement("a");a.href=r.data.signedUrl;a.rel="noopener noreferrer";a.click();}
 return <main dir="rtl" className="easy-main"><div className="easy-section-heading"><h1>ملفات تاسكات التيم</h1><button className="easy-btn easy-btn--light" onClick={onBack}>رجوع للتاسكات</button></div><p>الملفات المرتبطة بالتاسكات المسموح لحسابك يشوفها فقط. ملفات الإدارة والأقسام الأخرى محمية.</p><label>بحث<input value={query} onChange={e=>{setQuery(e.target.value);setLimit(40);}}/></label><button className="easy-btn easy-btn--light" onClick={()=>void refresh()}>تحديث</button>{error&&<p role="alert">{error}</p>}{loading?<p>جاري التحميل…</p>:<><p>{visible.length} ملف</p>{visible.slice(0,limit).map(f=><div key={f.id} className="easy-task-meta"><span>{f.filename} · {titles.get(f.task_id)} · {Math.round(f.size/1024)} KB</span><button className="easy-btn easy-btn--light" onClick={()=>void download(f)}>تحميل</button></div>)}{visible.length>limit&&<button className="easy-btn easy-btn--light" onClick={()=>setLimit(v=>v+40)}>عرض المزيد</button>}</>}</main>;
}
