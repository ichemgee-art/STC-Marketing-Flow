"use client";
import {useEffect,useRef,useState} from "react";
import {ArrowRight,Download,RefreshCw,ChevronDown,CheckCircle2,XCircle} from "lucide-react";
import type {Member} from "@/lib/domain";
import DepartmentNotices from "./department-notices";
import {supabase} from "@/lib/supabase";
import {reportPeriod} from "@/lib/report-period";
import {browserDraftStore,readSelection,readDraft,readStoredDraft,normalizeDraft,saveSelection,saveDraft,readView,saveView,type ReportView,type Selection,type Draft} from "@/lib/weekly-report-draft";
import {loadWeeklySource,makeWeeklyReport,brandName,brandLogo,weeklyTotals,weeklySeo,formatSeoDuration,weeklyCampaigns,allocationValues,emptyAllocation,carryoverFromArchives,weeklyUsageRows,weeklyPendingUrgent,weeklyAllocationErrors,type WeeklySection,type WeeklyTaskDetail,type Brand,type WeeklySource,type WeeklyPayload,type WeeklyDepartment} from "@/lib/weekly-report";
import {buildWeeklyWorkbook} from "@/lib/seo-monthly-export";
import {buildWeeklyPrintHtml} from "@/lib/weekly-report-print";
import {prepareWeeklyPdf,createWeeklyPrintFrame} from "@/lib/weekly-pdf-flow";
import {pdfDepartmentKeys,normalizePdfDepartments,selectArchivedPdfDepartments,type PdfDepartment} from "@/lib/weekly-pdf-sections";
import {reportGroups,reportWord,weeklyRowTone,softwareTimingNote,memberContributionGroups,completionTone,localizedSections,type ReportLanguage} from "@/lib/weekly-report-language";
import {readableError} from "@/lib/workspace-quality";
import {loadPages} from "@/lib/load-pages";
import {showToast} from "@/lib/toasts";
import {confirmInCurrentLanguage} from "./app-language-provider";
import {mediaStage,stageCopy,finalMetricLines} from "@/lib/media-final-results";
import "./weekly-report-redesign.css";
function WorkDetails({rows}:{rows:WeeklyTaskDetail[]}){return rows.length?<div className="wr-detail-list">{rows.map((d,i)=><article key={i}><strong data-no-translate>{reportWord(d.title,"ar")}</strong><div><span>المسؤول: <b data-no-translate>{reportWord(d.assignee,"ar")}</b></span><span>حساب التسليم: <b data-no-translate>{reportWord(d.submitter,"ar")}</b></span><span>المنفذ: <b>{d.quantity}</b></span><span>مدة التنفيذ المنقضية: <b>{reportWord(d.duration,"ar")}</b></span><span>البداية: <bdi>{reportWord(d.started,"ar")}</bdi></span><span>التسليم: <bdi>{reportWord(d.submitted,"ar")}</bdi></span></div></article>)}</div>:<p className="wr-muted">لا يوجد تنفيذ معتمد خلال الفترة.</p>;}
function MemberCards({section,lang}:{section:WeeklySection;lang:ReportLanguage}){
 const ar=lang==="ar";return <div className="wr-member-grid" data-no-translate dir={ar?"rtl":"ltr"}>{memberContributionGroups(section).map((g,index)=><article className={"wr-member-card"+(g.total===0?" wr-member-empty":"")} key={g.name+index}><header><strong>{g.name}</strong><span>{g.total} {ar?"منفذ":"deliverables"}</span></header>{g.completion&&<div className={"wr-rating "+completionTone(g.completion.percent)}><div><strong>{ar?"نسبة إنجاز التاسكات":"Task completion rate"}</strong><b dir="ltr">{g.completion.percent===null?"—":g.completion.percent+"%"}</b></div><div className="wr-rating-track"><i style={{width:(g.completion.percent||0)+"%"}}/></div><small>{g.completion.assigned?g.completion.approved+" / "+g.completion.assigned+" "+(ar?"تاسك معتمد":"tasks approved"):(ar?"لا توجد تكليفات في الفترة":"No assignments in period")}</small></div>}<div className="wr-member-body">{g.rows.map((row,i)=><div className="wr-member-task" key={i}><div><small>{row[1]}</small><b>{row[2]}</b></div><span>{row[3]}</span></div>)}</div></article>)}{!section.rows.length&&<p>{ar?"لا توجد بيانات مسجلة":"No recorded data"}</p>}</div>;
}
function CampaignResultCards({section,lang}:{section:WeeklySection;lang:ReportLanguage}){
 return <div className="wr-campaign-results">{section.rows.length?section.rows.map((r,i)=><article className="wr-campaign-result" key={i}><div className="wr-campaign-result-head"><strong dir="auto">{r[0]}</strong><span>{r[6]}</span></div><div className="wr-campaign-result-metrics">{r.slice(1,6).map((v,j)=><div key={j}><small>{section.headers[j+1]}</small><b dir="ltr">{v}</b></div>)}</div>{r[7]!=="—"&&<p><b>{section.headers[7]}:</b> {r[7]}</p>}{r[8]&&<p dir="auto">{r[8]}</p>}</article>):<p>{lang==="ar"?"لا توجد بيانات مسجلة":"No recorded data"}</p>}</div>;
}
function printReport(report:WeeklyPayload,lang:ReportLanguage,win:Window){
 const doc=win.document;doc.open();doc.write(buildWeeklyPrintHtml(report,lang,window.location.origin));doc.close();
 const button=doc.getElementById("weekly-print") as HTMLButtonElement|null,img=doc.getElementById("weekly-logo") as HTMLImageElement|null;
 // Always provide a manual print action. An unavailable logo or font must not block printing.
 let autoDone=false;
 const print=()=>{if(win.closed)return;autoDone=true;win.focus();try{win.print();}catch{/* manual button remains available */}};
 if(button)button.onclick=print;
 if(img)img.onerror=()=>{img.style.display="none";};
 // Native print may be suppressed by some browsers; the explicit button remains usable.
 const imageReady=new Promise<void>(resolve=>{if(!img||img.complete)resolve();else{img.addEventListener("load",()=>resolve(),{once:true});img.addEventListener("error",()=>resolve(),{once:true});}});
 const fontReady=doc.fonts?.ready??Promise.resolve();
 const timeout=new Promise<void>(resolve=>setTimeout(resolve,1800));
 void Promise.race([Promise.all([imageReady,fontReady]),timeout]).then(()=>{if(!autoDone&&!win.closed)print();});
}
async function excel(report:WeeklyPayload,lang:ReportLanguage){const response=await fetch(brandLogo(report.brand));if(!response.ok)throw Error("Logo unavailable");const logo=new Uint8Array(await response.arrayBuffer());const bytes=buildWeeklyWorkbook(report,logo,lang);const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));const a=document.createElement("a");a.href=url;a.download=brandName(report.brand)+"-Marketing-"+report.first+"-to-"+report.last+".xlsx";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export default function WeeklyReports({member,onBack}:{member:Member;onBack:()=>void}){
 const [editor,setEditor]=useState(()=>{const store=browserDraftStore(),selection=readSelection(store,member.id);return {selection,draft:readDraft(store,member.id,selection)};});
 const latest=useRef(editor);
 const [storageError,setStorageError]=useState(false);
 const [cloudVersion,setCloudVersion]=useState<number|null>(null),[cloudMessage,setCloudMessage]=useState("");
 const cloudLock=useRef(false),cloudSeq=useRef(0);
 const {brand,first,last,department,lang}=editor.selection;
 const {posts,notes,allocations,selected}=editor.draft;
 const [source,setSource]=useState<WeeklySource|null>(null),[busy,setBusy]=useState(false),[err,setErr]=useState(""),[archive,setArchive]=useState<{id:string;payload:WeeklyPayload;created_at:string}[]>([]);
 const [view,setView]=useState(()=>readView(browserDraftStore(),member.id,editor.selection)),viewRef=useRef(view);
 const preview=view.preview,saved=archive.find(a=>a.id===view.archiveId&&a.payload.brand===brand&&a.payload.formatVersion===2)??null;
 const combinedPdf=saved?saved.payload.department==="all":department==="all";
 const pdfKey=combinedPdf?view.pdfDepartments.join(","):"single";
 const pdfKeyRef=useRef(pdfKey);pdfKeyRef.current=pdfKey;
 function updateView(patch:Partial<ReportView>){
  const current=viewRef.current,next={...current,...patch};
  if(JSON.stringify(current)===JSON.stringify(next))return;
  viewRef.current=next;setView(next);
  if(!saveView(browserDraftStore(),member.id,latest.current.selection,next))setStorageError(true);
 }
 function togglePdfDepartment(key:PdfDepartment,checked:boolean){const old=viewRef.current.pdfDepartments;updateView({pdfDepartments:normalizePdfDepartments(checked?[...old,key]:old.filter(k=>k!==key))});}
 const setPreview=(value:boolean|((old:boolean)=>boolean))=>updateView({preview:typeof value==="function"?value(viewRef.current.preview):value});
 const setSaved=(value:{id:string}|null)=>updateView({archiveId:value?.id??null});
 function setCategoryOpen(key:string,open:boolean){
  const old=viewRef.current.openCategories;
  if(old.includes(key)===open)return;
  updateView({openCategories:open?[...old,key]:old.filter(k=>k!==key)});
 }
 function setPreviewSection(key:string,open:boolean,initial:boolean){
  if((viewRef.current.previewSections[key]??initial)===open)return;
  updateView({previewSections:{...viewRef.current.previewSections,[key]:open}});
 }
 // Do not let a browser refresh silently lose edits if it rejects both storage mechanisms.
 useEffect(()=>{
  if(!storageError)return;
  const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};
  window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);
 },[storageError]);

 // Persist synchronously in input handlers, not a delayed effect that can lose the final keystroke on refresh.
 function updateDraft<K extends keyof Draft>(key:K,value:Draft[K]|((old:Draft[K])=>Draft[K])){
  const old=latest.current;
  const next={...old,draft:{...old.draft,[key]:typeof value==="function"?(value as (old:Draft[K])=>Draft[K])(old.draft[key]):value}};
  latest.current=next;setEditor(next);
  const store=browserDraftStore();
  const draftOk=saveDraft(store,member.id,next.selection,next.draft),selectionOk=saveSelection(store,member.id,next.selection);
  setStorageError(!draftOk||!selectionOk);
 }
 function updateSelection(patch:Partial<Selection>){
  const old=latest.current,selection={...old.selection,...patch},store=browserDraftStore();
  const changedScope=old.selection.brand!==selection.brand||old.selection.first!==selection.first||old.selection.last!==selection.last;
  const next={selection,draft:changedScope?readDraft(store,member.id,selection):old.draft};
  latest.current=next;setEditor(next);
  if(!saveSelection(store,member.id,selection))setStorageError(true);
  if(changedScope){const restored=readView(store,member.id,selection);viewRef.current=restored;setView(restored);}
 }
 const setBrand=(brand:Brand)=>updateSelection({brand}),setFirst=(first:string)=>updateSelection({first}),setLast=(last:string)=>updateSelection({last}),setDepartment=(department:WeeklyDepartment)=>updateSelection({department}),setLang=(lang:ReportLanguage)=>updateSelection({lang});
 const setNotes=(v:string)=>updateDraft("notes",v);
 const setAllocations=(v:(old:Draft["allocations"])=>Draft["allocations"])=>updateDraft("allocations",v);
 const setSelected=(v:Draft["selected"]|((old:Draft["selected"])=>Draft["selected"]))=>updateDraft("selected",v);

 // Keep existing v1 drafts intact; pin the selected date range even before the first edit.
 useEffect(()=>{const current=latest.current;if(!saveSelection(browserDraftStore(),member.id,current.selection))setStorageError(true);},[member.id]);
 const cloudScope=brand+":"+first+":"+last;
 useEffect(()=>{setCloudVersion(null);setCloudMessage("");const seq=++cloudSeq.current,requested=latest.current;
  if(!first||!last||first>last)return;
  const store=browserDraftStore(),hadLocal=readStoredDraft(store,member.id,requested.selection)!==null;
  void supabase.from("stc_weekly_drafts").select("version,payload").eq("owner_id",member.id).eq("brand",brand).eq("period_start",first).eq("period_end",last).maybeSingle().then(r=>{
   if(seq!==cloudSeq.current)return;
   if(r.error){setCloudMessage(r.error.message);return;}
   setCloudVersion(r.data?.version??0);
   if(!r.data)return;
   // Restore a server backup automatically ONLY when there is no local draft and no edit
   // happened while loading. An explicitly emptied or newer local draft always wins.
   if(!hadLocal&&latest.current===requested&&readStoredDraft(store,member.id,requested.selection)===null){
    const draft=normalizeDraft(r.data.payload),next={...requested,draft};
    const ok=saveDraft(store,member.id,next.selection,draft);
    latest.current=next;setEditor(next);setStorageError(!ok);setCloudMessage("تم استرجاع المسودة.");
   }else setCloudMessage("في مسودة محفوظة على السيرفر. تقدري تسترجعيها.");
  });
  return()=>{cloudSeq.current++;};
 },[member.id,cloudScope,brand,first,last]);
 async function cloudDraft(action:"save"|"load"){
  if(cloudLock.current||cloudVersion===null)return;cloudLock.current=true;
  const seq=cloudSeq.current,editor=latest.current;
  try{
   const q=()=>supabase.from("stc_weekly_drafts").select("payload,version").eq("owner_id",member.id).eq("brand",editor.selection.brand).eq("period_start",editor.selection.first).eq("period_end",editor.selection.last);
   if(action==="load"){
    const r=await q().maybeSingle();if(r.error)throw r.error;if(!r.data)throw Error("مفيش مسودة محفوظة على السيرفر.");
    if(seq!==cloudSeq.current||editor!==latest.current)return;
    if(!await confirmInCurrentLanguage("استرجاع مسودة السيرفر بدل المسودة الحالية؟",{title:"استرجاع المسودة",confirmText:"استرجاع",tone:"normal"}))return;
    if(seq!==cloudSeq.current||editor!==latest.current)return;
    const store=browserDraftStore(),draft=normalizeDraft(r.data.payload),ok=saveDraft(store,member.id,editor.selection,draft);
    const next={...editor,draft};latest.current=next;setEditor(next);setStorageError(!ok);setCloudVersion(r.data.version);setCloudMessage("تم استرجاع المسودة.");
   }else{
    // Never overwrite a server draft without first explicitly loading its version.
    if(cloudVersion>0&&!await confirmInCurrentLanguage("حفظ المسودة الحالية بدل النسخة المحفوظة على السيرفر؟",{title:"حفظ المسودة",confirmText:"حفظ",tone:"normal"}))return;
    const values={owner_id:member.id,brand:editor.selection.brand,period_start:editor.selection.first,period_end:editor.selection.last,payload:editor.draft};
    const r=cloudVersion===0?await supabase.from("stc_weekly_drafts").insert(values).select("version"):await supabase.from("stc_weekly_drafts").update({payload:editor.draft}).eq("owner_id",member.id).eq("brand",editor.selection.brand).eq("period_start",editor.selection.first).eq("period_end",editor.selection.last).eq("version",cloudVersion).select("version");
    if(r.error)throw r.error;if(r.data?.length!==1)throw Error("المسودة اتغيرت على جهاز تاني. استرجعي أحدث نسخة قبل الحفظ.");
    if(seq===cloudSeq.current){setCloudVersion(r.data[0].version);setCloudMessage("تم حفظ المسودة على السيرفر.");}
   }
  }catch(e){if(seq===cloudSeq.current)setCloudMessage(readableError(e));}finally{cloudLock.current=false;}
 }
 const lock=useRef(false);
 const printFrame=useRef<HTMLIFrameElement|null>(null);
 const [preparedPdf,setPreparedPdf]=useState<{payload:WeeklyPayload;lang:ReportLanguage;editor:typeof editor;savedId:string|null;pdfKey:string}|null>(null);
 const savedId=saved?.id??null,savedIdRef=useRef(savedId);savedIdRef.current=savedId;
 useEffect(()=>()=>{printFrame.current?.remove();printFrame.current=null;},[]);
 const pdfReady=preparedPdf&&preparedPdf.editor===editor&&preparedPdf.savedId===savedId&&preparedPdf.pdfKey===pdfKey;
 const [syncedAt,setSyncedAt]=useState<string>("");
 async function reload(){const [s,a]=await Promise.all([loadWeeklySource(),loadPages((a,b)=>supabase.from("stc_weekly_report_snapshots").select("id,payload,created_at").order("created_at",{ascending:false}).order("id").range(a,b))]);if(a.error)throw a.error;setSource(s);setSyncedAt(new Date().toLocaleString("ar-EG",{timeZone:"Africa/Cairo",hour12:true}));setArchive(a.data as typeof archive);}
 useEffect(()=>{void reload().catch(e=>setErr(readableError(e)));},[]);
 async function run(fn:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setErr("");try{await fn();}catch(e){setErr(readableError(e));}finally{lock.current=false;setBusy(false);}}
 const period=(()=>{try{return reportPeriod(first,last);}catch{return null;}})();
 const data=source&&period?weeklyTotals(source,brand,period):null;
 const seo=source&&period?weeklySeo(source,brand,period):[];
 const campaigns=source&&period?weeklyCampaigns(source,brand,period):[];
 const carry=period?carryoverFromArchives(archive,brand,period):{};
 const usageRows=weeklyUsageRows(data?.rows||[],carry,true);
 const urgent=data?.details.filter(d=>d.urgent)||[];
 const pendingUrgent=source&&period?weeklyPendingUrgent(source,brand,period):[];
 const showContent=department==="all"||department==="content",showSeo=department==="all"||department==="seo",showMedia=department==="all"||department==="media";
 const allocationErrors=weeklyAllocationErrors(usageRows,allocations);
 const contentValid=allocationErrors.length===0;
 const valid=!!source&&!!period&&(!showContent||contentValid);
 const active=valid&&source&&period?makeWeeklyReport(source,brand,period,posts,"",notes,department,allocations,selected,carry):null;
 const combined=contentValid&&source&&period?makeWeeklyReport(source,brand,period,posts,"",notes,"all",allocations,selected,carry):null;
 const report=saved?.payload??active;
 const canExportPdf=combinedPdf?view.pdfDepartments.length>0&&(!!saved||!!source&&!!period&&(!view.pdfDepartments.includes("content")||contentValid)):!!report;
 const memberSection=source&&period&&showContent?localizedSections(makeWeeklyReport(source,brand,period,{},"","","content",{},[],carry),"ar").find(s=>s.layout==="member-contributions"):undefined;
 const changeAllocation=(key:string,field:keyof typeof emptyAllocation,value:string)=>setAllocations(old=>({...old,[key]:{...(old[key]||emptyAllocation),[field]:value}}));
 async function freshReport(pdfSelection?:readonly PdfDepartment[]){
  if(pdfSelection&&!pdfSelection.length)throw Error("اختاري قسم واحد على الأقل للـ PDF.");
  if(saved)return pdfSelection?selectArchivedPdfDepartments(saved.payload,pdfSelection):saved.payload;
  const editor=latest.current,[s,a]=await Promise.all([loadWeeklySource(),loadPages<{id:string;payload:WeeklyPayload;created_at:string}>((x,y)=>supabase.from("stc_weekly_report_snapshots").select("id,payload,created_at").order("created_at",{ascending:false}).order("id").range(x,y))]);if(a.error)throw a.error;setArchive(a.data);setSource(s);setSyncedAt(new Date().toLocaleString("ar-EG",{timeZone:"Africa/Cairo",hour12:true}));
  if(editor!==latest.current)throw Error("الفترة أو المسودة اتغيرت أثناء التحديث. حاولي تاني.");
  const {brand,first,last,department}=editor.selection;const {posts,notes,allocations,selected}=editor.draft;
  const p=reportPeriod(first,last);const totals=weeklyTotals(s,brand,p),carry=carryoverFromArchives(a.data,brand,p);
  const includes=(key:PdfDepartment)=>department===key||department==="all"&&(!pdfSelection||pdfSelection.includes(key));
  if(includes("content")&&weeklyAllocationErrors(weeklyUsageRows(totals.rows,carry,true),allocations).length>0)throw Error("الأرقام اتغيرت. راجعي توزيع الأعمال المنفذة قبل التصدير.");
  const omitted=weeklyCampaigns(s,brand,p).filter(c=>!selected.includes(c.brief.id)).length;
  if(includes("media")&&omitted&&!await confirmInCurrentLanguage("في حملات متاحة مش مختارة. تكملي التقرير من غيرها؟",{title:"راجعي الحملات",confirmText:"كملي التصدير",tone:"normal"}))throw Error("تم إلغاء التصدير لمراجعة الحملات.");
  if(editor!==latest.current)throw Error("الفترة أو المسودة اتغيرت أثناء التحديث. حاولي تاني.");
  return makeWeeklyReport(s,brand,p,posts,"",notes,department,allocations,selected,carry,pdfSelection);
 }
 function exportPdf(){
  if(lock.current)return;
  const requested=latest.current,archiveId=savedId,selection=combinedPdf?[...viewRef.current.pdfDepartments]:undefined,requestedPdfKey=pdfKey;
  if(!canExportPdf)return;
  setPreparedPdf(null);
  void run(async()=>prepareWeeklyPdf(()=>freshReport(selection),payload=>{
   if(requested!==latest.current||archiveId!==savedIdRef.current||requestedPdfKey!==pdfKeyRef.current)throw Error("الفترة أو المسودة اتغيرت أثناء التحديث. حاولي تاني.");
   // Fresh data validation and all confirmations have finished in the current tab.
   const prepared={payload,lang,editor:requested,savedId:archiveId,pdfKey:requestedPdfKey};
   setPreparedPdf(prepared);
   printFrame.current?.remove();printFrame.current=null;
   try{
    const frame=createWeeklyPrintFrame(document);
    printFrame.current=frame;
    const target=frame.contentWindow;if(!target)throw Error("Print frame unavailable");
    printReport(payload,lang,target);
   }catch{printFrame.current?.remove();printFrame.current=null;setErr("التقرير جاهز. اضغطي فتح نسخة الطباعة.");}
  }));
 }
 function openPreparedPdf(){
  if(lock.current||!pdfReady||!preparedPdf)return;
  // A separate tab is only an explicit fallback after confirmation, opened on this click.
  const win=window.open("","_blank");
  if(!win){setErr("المتصفح منع نافذة PDF. اسمحي بالنوافذ المنبثقة للموقع واضغطي PDF تاني.");return;}
  win.opener=null;
  try{printReport(preparedPdf.payload,preparedPdf.lang,win);}catch(e){win.close();setErr(readableError(e));}
 }
 function archiveReport(){void run(async()=>{const payload=await freshReport();const r=await supabase.from("stc_weekly_report_snapshots").insert({brand:payload.brand,period_start:payload.first,period_end:payload.last,payload,created_by:member.id});if(r.error)throw r.error;await reload();showToast("تم حفظ التقرير في الأرشيف.","success");});}
 async function removeArchive(id:string){if(!(await confirmInCurrentLanguage("حذف التقرير المحفوظ من الأرشيف فقط؟ بيانات التاسكات الأصلية لن تتغير.")))return;void run(async()=>{const r=await supabase.from("stc_weekly_report_snapshots").delete().eq("id",id).select("id");if(r.error)throw r.error;if(!r.data?.length)throw Error("Report not found");if(saved?.id===id)setSaved(null);await reload();showToast("تم حذف التقرير.","success");});}
 return <div className="easy-shell" dir="rtl"><header className="easy-header"><div className="wr-brand"><img src={brandLogo(brand)} alt={brandName(brand)}/><strong>تقارير الماركتنج الرسمية</strong></div><DepartmentNotices memberId={member.id}/><button className="easy-btn easy-btn--light" onClick={onBack}><ArrowRight size={18}/> رجوع للتيم</button></header><main className="easy-content wr-page">
 <section className="wr-panel"><h1>التقرير الأسبوعي</h1><div className="wr-fields"><label>الشركة<select value={brand} onChange={e=>{setBrand(e.target.value as Brand);}}><option value="stc">STC</option><option value="ichem">iChem</option></select></label><label>من تاريخ<input type="date" value={first} onChange={e=>{setFirst(e.target.value);}}/></label><label>إلى تاريخ<input type="date" value={last} min={first} onChange={e=>{setLast(e.target.value);}}/></label></div><div className="wr-tabs">{([["content","المحتوى والتصميم"],["seo","SEO والمواقع"],["media","الإعلانات"],["all","كل الأقسام"]] as const).map(([key,label])=><button type="button" key={key} aria-pressed={department===key} onClick={()=>{setDepartment(key);setSaved(null);setPreview(false);}}>{label}</button>)}</div><div className="stc-report-actions"><button className="easy-link-btn" disabled={busy} onClick={()=>void run(reload)}><RefreshCw size={16}/> تحديث البيانات</button><span className="wr-meta">البيانات بتتسحب تلقائيًا من السيستم. {syncedAt&&<span>آخر تحديث: {syncedAt}</span>}</span>{!storageError&&<span className="wr-meta">المسودة بتتحفظ تلقائيًا على الجهاز.</span>}<button type="button" className="easy-link-btn" disabled={cloudVersion===null} onClick={()=>void cloudDraft("save")}>حفظ المسودة على السيرفر</button><button type="button" className="easy-link-btn" disabled={!cloudVersion} onClick={()=>void cloudDraft("load")}>استرجاع مسودة السيرفر</button>{cloudMessage&&<span className="wr-meta" role="status">{cloudMessage}</span>}</div></section>
 {err&&<p role="alert" className="easy-error">{err}</p>}
 {storageError&&<p role="alert" className="wr-warning">تعذر حفظ المسودة على الجهاز. متقفليش الصفحة قبل حفظ التقرير.</p>}
 {!source&&<p>جاري تحميل التقرير…</p>}{!period&&<p role="alert">اختار فترة صحيحة.</p>}
 {!saved&&source&&period&&<>
 {showContent&&<section className="wr-panel"><h2>إنجازات المحتوى والتصميم</h2><p>المنفذ بيتحسب تلقائيًا. افتحي النوع لتوزيع الأعداد وإضافة ملاحظة لو محتاجة.</p>
 {!!data?.missing&&<p className="wr-warning">اعتمادات بدون شركة محددة (كل الشركات): <b>{data.missing}</b> — لم تدخل في الإجماليات.</p>}{!!data?.unknown&&<p className="wr-warning">اعتمادات بدون نوع أو كمية صحيحة (الشركة المختارة): <b>{data.unknown}</b> — لم تدخل في الإجماليات.</p>}
 <div className="wr-category-list wr-simple-list">{usageRows.map(r=>{const entry=allocations[r.key]||emptyAllocation,v=entry,a=allocationValues(r.total,v);return <details key={cloudScope+":"+r.key} open={view.openCategories.includes(r.key)} onToggle={e=>{if(e.target===e.currentTarget&&latest.current.selection.brand+":"+latest.current.selection.first+":"+latest.current.selection.last===cloudScope)setCategoryOpen(r.key,e.currentTarget.open);}} className={"wr-category "+(r.newTotal>0?"wr-done":"wr-none")}><summary><ChevronDown size={17} className="wr-chevron"/><span className="wr-category-name">{r.newTotal>0?<CheckCircle2 size={18}/>:<XCircle size={18}/>}<b>{reportWord(r.label,"ar")}</b></span><span className="wr-category-count">{r.newTotal} منفذ</span>{r.key==="urgent"&&pendingUrgent.length>0&&<span className="wr-pending-count">{pendingUrgent.length} للمراجعة</span>}{!a.valid&&<span className="wr-error">راجع التوزيع</span>}</summary><div className="wr-category-body">{r.carried>0&&<p className="wr-meta">مرحّل: {r.carried} · المتاح: {r.total}</p>}<div className="wr-allocation-fields">{(["published","next","unused"] as const).map((key,i)=><label key={key}>{["تم النشر أو الاستخدام","الأسبوع القادم","غير مستخدم"][i]}<input type="number" min={0} max={r.total} step={1} inputMode="numeric" placeholder="0" value={v[key]} onChange={e=>changeAllocation(r.key,key,e.target.value)}/></label>)}</div><label className="wr-category-note">ملاحظة (اختياري)<input type="text" value={entry.note||""} placeholder="اكتبي ملاحظة لو محتاجة" onChange={e=>changeAllocation(r.key,"note",e.target.value)}/></label>{r.key==="software_development"&&softwareTimingNote(data?.softwareTiming,"ar")&&<p className="wr-meta" style={{whiteSpace:"pre-line"}}>{softwareTimingNote(data?.softwareTiming,"ar")}</p>}<p className="wr-meta">المتاح للتوزيع: <b>{r.total}</b> · لم يحدد بعد: <b>{a.valid?a.remaining:"—"}</b></p>{!a.valid&&<p className="wr-error">مجموع النشر والأسبوع القادم وغير المستخدم لازم يكون {r.total} أو أقل.</p>}{r.key==="urgent"&&(urgent.length>0||pendingUrgent.length>0)&&<details className="wr-urgent-details" open={view.urgentOpen} onToggle={e=>{if(e.target===e.currentTarget&&latest.current.selection.brand+":"+latest.current.selection.first+":"+latest.current.selection.last===cloudScope)updateView({urgentOpen:e.currentTarget.open});}}><summary>تفاصيل التاسكات العاجلة ({urgent.length+pendingUrgent.length})</summary>{urgent.length>0&&<WorkDetails rows={urgent}/>}{pendingUrgent.length>0&&<div className="wr-pending-urgent"><h3>عاجل بانتظار المراجعة ({pendingUrgent.length})</h3><WorkDetails rows={pendingUrgent}/></div>}</details>}</div></details>;})}</div></section>}
 {showContent&&memberSection&&<section className="wr-panel"><h2>إنجازات كل فرد من فريق التصميم والمحتوى</h2><p>الشغل المعتمد في الفترة المختارة، حسب المسؤول المسجل وقت الاعتماد. نسبة الإنجاز من تكليفات الفترة فقط، حسب آخر إسناد حتى نهاية الفترة. التاسكات السابقة المعتمدة تظهر ضمن الأعمال المنفذة ولا تدخل في النسبة.</p><MemberCards section={memberSection} lang="ar"/></section>}
 {showSeo&&<section className="wr-panel"><h2>إنجازات SEO خلال الأسبوع</h2><p>الأعمال المسجلة في التقرير اليومي خلال الفترة المختارة.</p>{seo.length?<><div className="wr-table"><table><thead><tr><th>التاريخ</th><th>الأعمال المنفذة</th><th>ساعات العمل (ساعة:دقيقة)</th></tr></thead><tbody>{seo.map(r=><tr key={r.date}><td>{r.date}</td><td data-no-translate style={{whiteSpace:"pre-wrap"}}>{r.activities.join("\n")}</td><td><b>{formatSeoDuration(r.minutes)}</b></td></tr>)}</tbody></table></div><p><strong>إجمالي ساعات الفترة: </strong><b>{formatSeoDuration(seo.reduce((sum,r)=>sum+r.minutes,0))}</b></p></>:<p>لا توجد أعمال مسجلة في التقرير اليومي خلال الفترة.</p>}</section>}
 {showMedia&&<section className="wr-panel"><h2>الحملات الإعلانية</h2><p>اختاري الحملات المطلوب إضافتها للتقرير.</p>{campaigns.some(c=>!selected.includes(c.brief.id))&&<p className="wr-warning">في حملات متاحة مش مختارة للتقرير.</p>}{campaigns.length?<><div className="stc-report-actions"><button className="easy-link-btn" onClick={()=>setSelected(campaigns.map(c=>c.brief.id))}>اختيار الكل</button><button className="easy-link-btn" onClick={()=>setSelected([])}>إلغاء الاختيار</button><span>{selected.filter(id=>campaigns.some(c=>c.brief.id===id)).length} / {campaigns.length}</span></div>{campaigns.map(({brief:b,result:r})=><label className="wr-campaign" key={b.id}><input type="checkbox" checked={selected.includes(b.id)} onChange={e=>setSelected(old=>e.target.checked?[...old,b.id]:old.filter(id=>id!==b.id))}/><span><strong data-no-translate>{r?.campaign_goal||b.post_url}</strong><small data-no-translate>{stageCopy[mediaStage(r)].ar}{r?.daily_budget!=null?" · "+r.daily_budget+" "+(r.currency||""):""}{r?.final_status&&r.final_status!=="not_submitted"&&<><br/>{finalMetricLines(r).join(" | ")}</>}</small></span></label>)}</>:<p>لا توجد حملات مسجلة في الفترة.</p>}</section>}
 </>}
 <section className="wr-panel"><div className="wr-report-head"><h2>تصدير التقرير</h2><label>لغة التقرير<select value={lang} onChange={e=>setLang(e.target.value as ReportLanguage)}><option value="ar" data-no-translate>العربية</option><option value="en" data-no-translate>English</option></select></label></div>
 {!saved&&<label className="wr-notes-editor">ملاحظات الإدارة (اختياري)<textarea rows={4} placeholder="اكتبي أهم الملاحظات والتوصيات للفترة…" value={notes} onChange={e=>setNotes(e.target.value)}/></label>}
 {!saved&&showContent&&allocationErrors.length>0&&<p className="wr-error" role="alert">راجعي التوزيع قبل التصدير: {allocationErrors.map(e=>reportWord(e.label,"ar")+" (المتاح "+e.available+")").join("، ")}</p>}
 {combinedPdf&&<fieldset className="wr-pdf-departments"><legend>الأقسام في ملف PDF</legend><div>{pdfDepartmentKeys.map((key,i)=><label key={key}><input type="checkbox" checked={view.pdfDepartments.includes(key)} disabled={busy} onChange={e=>togglePdfDepartment(key,e.target.checked)}/><span>{["المحتوى والتصميم","SEO والمواقع","الإعلانات"][i]}</span></label>)}</div>{!view.pdfDepartments.length&&<p role="alert" className="wr-error">اختاري قسم واحد على الأقل للـ PDF.</p>}</fieldset>}
 <div className="stc-report-actions"><button className="easy-btn easy-btn--light" disabled={!report} onClick={()=>setPreview(v=>!v)}>{preview?"إخفاء المعاينة":"معاينة التقرير"}</button><button className="easy-btn easy-btn--navy" disabled={busy||!canExportPdf} onClick={exportPdf}><Download size={16}/> PDF</button>{pdfReady&&<button type="button" className="easy-btn easy-btn--light" disabled={busy} onClick={openPreparedPdf}>فتح نسخة الطباعة</button>}<button className="easy-btn easy-btn--light" disabled={busy||!report} onClick={()=>void run(async()=>excel(await freshReport(),lang))}>Excel</button>{!saved&&<button className="easy-btn easy-btn--light" disabled={busy||!report} onClick={archiveReport}>حفظ التقرير في الأرشيف</button>}{saved&&<button className="easy-btn easy-btn--light" onClick={()=>{setSaved(null);setPreview(false);}}>رجوع للتقرير الحالي</button>}</div>
 {!saved&&department!=="all"&&<button className="easy-link-btn" disabled={!combined||busy} onClick={()=>{setDepartment("all");setPreview(true);}}>تجهيز التقرير المجمع لكل الأقسام</button>}
 {busy&&<p className="wr-meta" role="status">جاري تجهيز التقرير…</p>}
 {preview&&report&&<div data-no-translate dir={lang==="ar"?"rtl":"ltr"}><div className="wr-brand"><img src={brandLogo(report.brand)} alt={brandName(report.brand)}/><h3>{report.first} — {report.last}</h3></div>{reportGroups(report,lang).map((g,i)=><div key={g.title}><h3>{g.title}</h3>{g.sections.map((s,k)=>{const sectionKey=(saved?.id||department)+":"+i+":"+k;return <details className="wr-preview-section" key={sectionKey} open={view.previewSections[sectionKey]??!s.title} onToggle={e=>{if(e.target===e.currentTarget&&latest.current.selection.brand+":"+latest.current.selection.first+":"+latest.current.selection.last===cloudScope)setPreviewSection(sectionKey,e.currentTarget.open,!s.title);}}><summary>{s.title||g.title}</summary><div>{s.layout==="member-contributions"?<MemberCards section={s} lang={lang}/>:s.layout==="media-results"?<CampaignResultCards section={s} lang={lang}/>:<div className="wr-table"><table><thead><tr>{s.headers.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{s.rows.map((row,i)=><tr key={i} className={weeklyRowTone(s,row)}>{row.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table>{!s.rows.length&&<p>{lang==="ar"?"لا توجد بيانات مسجلة":"No recorded data"}</p>}</div>}</div></details>;})}</div>)}{report.notes.trim()&&<section className="wr-notes-box"><h3>{lang==="ar"?"ملاحظات الإدارة":"Management notes"}</h3><p>{report.notes}</p></section>}</div>}</section>
 <details key={cloudScope+":archive"} className="wr-panel wr-compact" open={view.archiveOpen} onToggle={e=>{if(e.target===e.currentTarget&&latest.current.selection.brand+":"+latest.current.selection.first+":"+latest.current.selection.last===cloudScope)updateView({archiveOpen:e.currentTarget.open});}}><summary>أرشيف التقارير الرسمية</summary>{archive.filter(a=>a.payload.brand===brand).map(a=><div className="wr-archive" key={a.id}><span>{a.payload.first} — {a.payload.last}</span><div className="stc-report-actions">{a.payload.formatVersion===2&&<button className="easy-btn easy-btn--light" onClick={()=>{setSaved(a);setPreview(true);}}>عرض التقرير</button>}{a.payload.formatVersion!==2&&<small>نسخة قديمة</small>}<button className="easy-link-btn easy-danger" disabled={busy} onClick={()=>void removeArchive(a.id)}>حذف التقرير</button></div></div>)}</details>
 </main></div>;
}
