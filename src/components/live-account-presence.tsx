"use client";
import {useEffect,useRef,useState,useCallback} from "react";
import {supabase} from "@/lib/supabase";
import type {Member} from "@/lib/domain";
import {accountState,onlineCount,type PresenceRow,type PresenceState} from "@/lib/presence-state";
import {createRefreshScheduler} from "@/lib/workspace-quality";
export function useLiveAccountPresence(member:Member|null,token?:string){
 const [rows,setRows]=useState<PresenceRow[]>([]),[state,setState]=useState<PresenceState>("loading");
 const control=useRef<{stop:()=>Promise<void>;resume:()=>void}|null>(null),tokenRef=useRef(token);tokenRef.current=token;
 const id=member?.id,manager=member?.role==="manager";
 const stop=useCallback(async()=>{await control.current?.stop();},[]);
 const resume=useCallback(()=>control.current?.resume(),[]);
 useEffect(()=>{
  setRows([]);setState("loading");if(!id)return;
  const tab=crypto.randomUUID();let revision=0,closed=false,disposed=false,refreshing=false;
  const beat=async(active=true)=>{if(disposed||(!navigator.onLine&&active)||closed&&active)return;const rev=++revision;await supabase.rpc("stc_presence_beat",{p_session:tab,p_revision:rev,p_active:active});};
  const sendClose=()=>{if(closed)return;closed=true;const auth=tokenRef.current;if(!auth)return;const rev=++revision;const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;if(url&&key)void fetch(url+"/rest/v1/rpc/stc_presence_beat",{method:"POST",keepalive:true,headers:{"Content-Type":"application/json",apikey:key,Authorization:"Bearer "+auth},body:JSON.stringify({p_session:tab,p_revision:rev,p_active:false})}).catch(()=>{});};
  const refresh=async()=>{if(!manager||disposed||refreshing)return;refreshing=true;try{const r=await supabase.rpc("stc_presence_summary");if(disposed)return;if(r.error){setState("error");return;}setRows((r.data||[]) as PresenceRow[]);setState("ready");}catch{if(!disposed)setState("error");}finally{refreshing=false;}};
  const wake=()=>{if(closed)return;void beat();void refresh();};
  const close=async()=>{if(closed)return;closed=true;const rev=++revision;try{await Promise.race([supabase.rpc("stc_presence_beat",{p_session:tab,p_revision:rev,p_active:false}),new Promise<void>(resolve=>setTimeout(resolve,1500))]);}catch{}};
  const reopen=()=>{closed=false;wake();};
  control.current={stop:close,resume:reopen};
  void beat().then(()=>void refresh()).catch(()=>{});const timer=window.setInterval(wake,20000);const poll=manager?window.setInterval(()=>void refresh(),10000):null;
  const scheduler=createRefreshScheduler(()=>void refresh(),150);
  const channel=manager?supabase.channel("stc-live-account-"+tab).on("postgres_changes",{event:"*",schema:"public",table:"stc_presence_sessions"},scheduler.request).subscribe(s=>{if(s==="SUBSCRIBED")scheduler.request();}):null;
  window.addEventListener("focus",wake);window.addEventListener("online",wake);window.addEventListener("pagehide",sendClose);window.addEventListener("pageshow",reopen);document.addEventListener("visibilitychange",wake);
  return()=>{sendClose();disposed=true;control.current=null;clearInterval(timer);if(poll!==null)clearInterval(poll);scheduler.cancel();if(channel)void supabase.removeChannel(channel);window.removeEventListener("focus",wake);window.removeEventListener("online",wake);window.removeEventListener("pagehide",sendClose);window.removeEventListener("pageshow",reopen);document.removeEventListener("visibilitychange",wake);};
 },[id,manager]);
 return {rows,state,stop,resume};
}
export function AccountPresencePanel({accounts,rows,state,currentId}:{accounts:Member[];rows:PresenceRow[];state:PresenceState;currentId:string}){
 const byId=new Map(rows.map(r=>[r.member_id,r])),count=onlineCount(accounts.map(p=>p.id),rows,state);
 return <section className="flow-presence"><div className="flow-presence-head"><h2>الحسابات المتصلة الآن</h2><small>{count===null?(state==="loading"?"جارٍ التحقق من الاتصال":"حالة الاتصال غير متاحة"):<>{count} / {accounts.length} <span>متصل الآن</span></>}</small></div><div className="flow-presence-grid">{accounts.map(p=>{const row=byId.get(p.id),status=accountState(row,state);return <article className="flow-presence-item" key={p.id}><span aria-hidden className={"flow-presence-dot "+status}/><div className="flow-presence-name"><b data-no-translate>{p.display_name}{p.id===currentId?" •":""}</b><small className={status}>{status==="unknown"?"جارٍ التحقق من الاتصال":status==="online"?"متصل الآن":"غير متصل"}</small>{status==="offline"&&<small>{row?<><span>آخر ظهور</span> <bdi>{new Date(row.last_seen).toLocaleString("en-GB",{timeZone:"Africa/Cairo"})}</bdi></>:"لم يسجل اتصال بعد"}</small>}</div></article>})}</div><p className="flow-presence-note">الحالة تخص الحساب المشترك، وليست كل فرد في الفريق. عند إغلاق الموقع أو انقطاع الإنترنت قد يستغرق اكتشافه حتى 80 ثانية.</p></section>;
}
