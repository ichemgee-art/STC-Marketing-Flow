"use client";
import {useEffect,useRef,useState} from "react";
import {ArrowRight,Download,RefreshCw,ChevronDown,CheckCircle2,XCircle} from "lucide-react";
import type {Member} from "@/lib/domain";
import DepartmentNotices from "./department-notices";
import {supabase} from "@/lib/supabase";
import {reportPeriod} from "@/lib/report-period";
import {browserDraftStore,readSelection,readDraft,saveSelection,saveDraft,type Selection,type Draft} from "@/lib/weekly-report-draft";
import {loadWeeklySource,makeWeeklyReport,brandName,brandLogo,platforms,weeklyTotals,weeklySeo,weeklySeoTargets,formatSeoDuration,weeklyCampaigns,allocationValues,emptyAllocation,carryoverFromArchives,weeklyUsageRows,weeklyPendingUrgent,type WeeklyTaskDetail,type Brand,type WeeklySource,type WeeklyPayload,type WeeklyDepartment} from "@/lib/weekly-report";
import {buildWeeklyWorkbook} from "@/lib/seo-monthly-export";
import {reportGroups,reportWord,weeklyRowTone,type ReportLanguage} from "@/lib/weekly-report-language";
import {readableError} from "@/lib/workspace-quality";
import {loadPages} from "@/lib/load-pages";
import {showToast} from "@/lib/toasts";
import {confirmInCurrentLanguage} from "./app-language-provider";
import "./weekly-report-redesign.css";
function WorkDetails({rows}:{rows:WeeklyTaskDetail[]}){return rows.length?<div className="wr-detail-list">{rows.map((d,i)=><article key={i}><strong data-no-translate>{reportWord(d.title,"ar")}</strong><div><span>المسؤول: <b data-no-translate>{reportWord(d.assignee,"ar")}</b></span><span>حساب التسليم: <b data-no-translate>{reportWord(d.submitter,"ar")}</b></span><span>المنفذ: <b>{d.quantity}</b></span><span>مدة التنفيذ المنقضية: <b>{reportWord(d.duration,"ar")}</b></span><span>البداية: <bdi>{reportWord(d.started,"ar")}</bdi></span><span>التسليم: <bdi>{reportWord(d.submitted,"ar")}</bdi></span></div></article>)}</div>:<p className="wr-muted">لا يوجد تنفيذ معتمد خلال الفترة.</p>;}
function TargetBars({rows,lang}:{rows:(string|number)[][];lang:ReportLanguage}){
 const numeric=rows.filter(r=>typeof r[4]==="number");
 return numeric.length?<div className="wr-target-bars" dir={lang==="ar"?"rtl":"ltr"}>{numeric.map((r,i)=><div key={i} className="wr-target-bar"><div><strong>{reportWord(String(r[1]),lang)}</strong><span>{r[0]} · {r[3]} / {r[2]} · {r[4]}%</span></div><svg viewBox="0 0 300 10" width="100%" height="12" preserveAspectRatio="none" aria-hidden="true"><rect width="300" height="10" rx="3" fill="#e5ebf1"/><rect width={Math.max(0,Math.min(300,Number(r[4])*3))} height="10" rx="3" fill="#253a55"/></svg></div>)}</div>:null;
}
function appendTargetBars(doc:Document,rows:(string|number)[][]){
 const ns="http://www.w3.org/2000/svg";
 for(const r of rows){if(typeof r[4]!=="number")continue;
  const row=doc.createElement("div");row.className="target-bar";
  const label=doc.createElement("div");label.textContent=String(r[1])+" · "+r[0]+" | "+r[3]+" / "+r[2]+" | "+r[4]+"%";
  const svg=doc.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 300 10");svg.setAttribute("width","100%");svg.setAttribute("height","12");svg.setAttribute("preserveAspectRatio","none");
  for(const [width,fill] of [[300,"#e5ebf1"],[Math.max(0,Math.min(300,Number(r[4])*3)),"#253a55"]] as const){const rect=doc.createElementNS(ns,"rect");rect.setAttribute("width",String(width));rect.setAttribute("height","10");rect.setAttribute("rx","3");rect.setAttribute("fill",fill);svg.append(rect);}
  row.append(label,svg);doc.body.append(row);
 }
}
function printReport(report:WeeklyPayload,lang:ReportLanguage,prepared?:Window){
 const ar=lang==="ar";
 const win=prepared||window.open("","_blank");if(!win){showToast("اسمح بفتح النوافذ للتقرير ثم حاول تاني.","error");return;}
 win.opener=null;const doc=win.document;doc.open();doc.write('<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Weekly Marketing Team Report</title><style>@page{size:A4;margin:14mm}body{font:11px Arial,sans-serif;color:#253a55}header{display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid #f3b820;padding-bottom:14px}header img{width:130px;max-height:70px;object-fit:contain}h1{font-size:22px;margin:0 0 8px}h2{font-size:15px;margin:22px 0 8px;break-after:avoid}h3{font-size:12px;margin:14px 0 6px;break-after:avoid}table{width:100%;border-collapse:collapse;table-layout:auto}tr.positive td{color:#17653e;background:#eaf6ef}tr.negative td{color:#a62e35;background:#fff0f0}tbody tr:nth-child(even):not(.positive):not(.negative){background:#f5f8fb}.notes-box{border:1px solid #dfe6ee;border-inline-start:4px solid #f3b820;background:#fffaf0;padding:12px;margin-top:18px;white-space:pre-wrap;overflow-wrap:anywhere;break-inside:avoid}th,td{border:1px solid #dfe6ee;padding:6px;text-align:start;overflow-wrap:anywhere;white-space:pre-wrap;vertical-align:top}th{background:#253a55;color:white}thead{display:table-header-group}tr{break-inside:auto} .target-bar{break-inside:avoid;margin:7px 0;font-size:11px;font-weight:bold}.target-bar svg{display:block;margin-top:3px}footer{border-top:1px solid #dfe6ee;margin-top:24px;padding:12px 0}button{margin:12px 0;padding:8px 15px}@media print{button{display:none}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}}</style></head><body></body></html>');doc.close();doc.documentElement.lang=lang;doc.documentElement.dir=ar?"rtl":"ltr";doc.body.style.direction=ar?"rtl":"ltr";
 const header=doc.createElement("header"),text=doc.createElement("div"),title=doc.createElement("h1"),date=doc.createElement("div"),img=doc.createElement("img");title.textContent=ar?"التقرير الأسبوعي لفريق التسويق":"Weekly Marketing Team Report";date.textContent=brandName(report.brand)+" | "+report.first+" — "+report.last;img.src=new URL(brandLogo(report.brand),window.location.origin).href;img.alt=brandName(report.brand);text.append(title,date);header.append(text,img);doc.body.append(header);
 const button=doc.createElement("button");button.textContent=ar?"حفظ PDF / طباعة":"Save PDF / Print";button.onclick=()=>win.print();doc.body.append(button);
 for(const group of reportGroups(report,lang)){const heading=doc.createElement("h2");heading.textContent=group.title;doc.body.append(heading);for(const section of group.sections){if(section.title){const h=doc.createElement("h3");h.textContent=section.title;doc.body.append(h);}const table=doc.createElement("table");const tr=table.createTHead().insertRow();for(const cell of section.headers){const th=doc.createElement("th");th.textContent=cell;tr.append(th);}const body=table.createTBody();for(const row of section.rows.length?section.rows:[[ar?"لا توجد بيانات مسجلة":"No recorded data"]]){const tr=body.insertRow();const tone=weeklyRowTone(section,row);if(tone)tr.className=tone;for(const cell of row)tr.insertCell().textContent=String(cell);}doc.body.append(table);if(section.chart==="seo-target")appendTargetBars(doc,section.rows);}}
 if(report.notes.trim()){const box=doc.createElement("section");box.className="notes-box";const h=doc.createElement("h3");h.textContent=ar?"ملاحظات الإدارة":"Management notes";const p=doc.createElement("div");p.textContent=report.notes;box.append(h,p);doc.body.append(box);}const footer=doc.createElement("footer");footer.textContent=ar?"إعداد: ناردين جمال | مديرة التسويق":"Prepared by: Nardine Gamal | Marketing Manager";footer.style.whiteSpace="pre-wrap";doc.body.append(footer);
 button.disabled=true;const ready=()=>{button.disabled=false;win.focus();};if(img.complete&&img.naturalWidth)ready();else {img.onload=ready;img.onerror=()=>{button.textContent=ar?"تعذر تحميل اللوجو":"Logo unavailable";};}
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
 const [source,setSource]=useState<WeeklySource|null>(null),[saved,setSaved]=useState<{id:string;payload:WeeklyPayload}|null>(null),[busy,setBusy]=useState(false),[err,setErr]=useState(""),[archive,setArchive]=useState<{id:string;payload:WeeklyPayload;created_at:string}[]>([]),[preview,setPreview]=useState(false);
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
  setStorageError(!saveSelection(store,member.id,selection));
  if(changedScope){setSaved(null);setPreview(false);}
 }
 const setBrand=(brand:Brand)=>updateSelection({brand}),setFirst=(first:string)=>updateSelection({first}),setLast=(last:string)=>updateSelection({last}),setDepartment=(department:WeeklyDepartment)=>updateSelection({department}),setLang=(lang:ReportLanguage)=>updateSelection({lang});
 const setPosts=(v:Draft["posts"]|((old:Draft["posts"])=>Draft["posts"]))=>updateDraft("posts",v);
 const setNotes=(v:string)=>updateDraft("notes",v);
 const setAllocations=(v:(old:Draft["allocations"])=>Draft["allocations"])=>updateDraft("allocations",v);
 const setSelected=(v:Draft["selected"]|((old:Draft["selected"])=>Draft["selected"]))=>updateDraft("selected",v);

 const cloudScope=brand+":"+first+":"+last;
 useEffect(()=>{setCloudVersion(null);setCloudMessage("");const seq=++cloudSeq.current;
  if(!first||!last||first>last)return;
  void supabase.from("stc_weekly_drafts").select("version").eq("owner_id",member.id).eq("brand",brand).eq("period_start",first).eq("period_end",last).maybeSingle().then(r=>{if(seq!==cloudSeq.current)return;if(r.error)setCloudMessage(r.error.message);else{setCloudVersion(r.data?.version??0);if(r.data)setCloudMessage("في مسودة محفوظة على السيرفر. تقدري تسترجعيها.");}});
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
    const store=browserDraftStore();saveDraft(store,member.id,editor.selection,r.data.payload as Draft);
    const next={...editor,draft:readDraft(store,member.id,editor.selection)};latest.current=next;setEditor(next);setCloudVersion(r.data.version);setCloudMessage("تم استرجاع المسودة.");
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
 const [syncedAt,setSyncedAt]=useState<string>("");
 async function reload(){const [s,a]=await Promise.all([loadWeeklySource(),loadPages((a,b)=>supabase.from("stc_weekly_report_snapshots").select("id,payload,created_at").order("created_at",{ascending:false}).order("id").range(a,b))]);if(a.error)throw a.error;setSource(s);setSyncedAt(new Date().toLocaleString("ar-EG",{timeZone:"Africa/Cairo",hour12:true}));setArchive(a.data as typeof archive);}
 useEffect(()=>{void reload().catch(e=>setErr(readableError(e)));},[]);
 async function run(fn:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setErr("");try{await fn();}catch(e){setErr(readableError(e));}finally{lock.current=false;setBusy(false);}}
 const period=(()=>{try{return reportPeriod(first,last);}catch{return null;}})();
 const data=source&&period?weeklyTotals(source,brand,period):null;
 const seo=source&&period?weeklySeo(source,brand,period):[];
 const seoTargets=source&&period?weeklySeoTargets(source,brand,period):[];
 const campaigns=source&&period?weeklyCampaigns(source,brand,period):[];
 const carry=period?carryoverFromArchives(archive,brand,period):{};
 const usageRows=weeklyUsageRows(data?.rows||[],carry,true);
 const urgent=data?.details.filter(d=>d.urgent)||[];
 const pendingUrgent=source&&period?weeklyPendingUrgent(source,brand,period):[];
 const showContent=department==="all"||department==="content",showSeo=department==="all"||department==="seo",showMedia=department==="all"||department==="media";
 const validCount=(v:string)=>v===""||(Number.isSafeInteger(Number(v))&&Number(v)>=0);
 const contentValid=usageRows.every(r=>allocationValues(r.total,r.total>0?allocations[r.key]:emptyAllocation).valid)&&Object.values(posts).every(validCount);
 const valid=!!source&&!!period&&(!showContent||contentValid);
 const active=valid&&source&&period?makeWeeklyReport(source,brand,period,posts,"",notes,department,allocations,selected,carry):null;
 const combined=contentValid&&source&&period?makeWeeklyReport(source,brand,period,posts,"",notes,"all",allocations,selected,carry):null;
 const report=saved?.payload??active;
 const changeAllocation=(key:string,field:keyof typeof emptyAllocation,value:string)=>setAllocations(old=>({...old,[key]:{...(old[key]||emptyAllocation),[field]:value}}));
 async function freshReport(){
  if(saved)return saved.payload;
  const editor=latest.current,[s,a]=await Promise.all([loadWeeklySource(),loadPages<{id:string;payload:WeeklyPayload;created_at:string}>((x,y)=>supabase.from("stc_weekly_report_snapshots").select("id,payload,created_at").order("created_at",{ascending:false}).order("id").range(x,y))]);if(a.error)throw a.error;setArchive(a.data);setSource(s);setSyncedAt(new Date().toLocaleString("ar-EG",{timeZone:"Africa/Cairo",hour12:true}));
  if(editor!==latest.current)throw Error("الفترة أو المسودة اتغيرت أثناء التحديث. حاولي تاني.");
  const {brand,first,last,department}=editor.selection;const {posts,notes,allocations,selected}=editor.draft;
  const p=reportPeriod(first,last);const totals=weeklyTotals(s,brand,p),carry=carryoverFromArchives(a.data,brand,p);
  if((department==="all"||department==="content")&&!weeklyUsageRows(totals.rows,carry).every(r=>allocationValues(r.total,allocations[r.key]).valid))throw Error("الأرقام اتغيرت. راجعي توزيع المخرجات قبل التصدير.");
  if((department==="all"||department==="content")&&!Object.values(posts).every(validCount))throw Error("راجع الأعداد المدخلة قبل التصدير.");
  const omitted=weeklyCampaigns(s,brand,p).filter(c=>!selected.includes(c.brief.id)).length;
  if((department==="all"||department==="media")&&omitted&&!await confirmInCurrentLanguage("في حملات متاحة مش مختارة. تكملي التقرير من غيرها؟",{title:"راجعي الحملات",confirmText:"كملي التصدير",tone:"normal"}))throw Error("تم إلغاء التصدير لمراجعة الحملات.");
  if(editor!==latest.current)throw Error("الفترة أو المسودة اتغيرت أثناء التحديث. حاولي تاني.");
  return makeWeeklyReport(s,brand,p,posts,"",notes,department,allocations,selected,carry);
 }
 function exportPdf(){if(lock.current)return;const win=window.open("","_blank");if(!win){setErr("اسمح بفتح النوافذ للتقرير ثم حاول تاني.");return;}win.opener=null;void run(async()=>{try{printReport(await freshReport(),lang,win);}catch(e){win.close();throw e;}});}
 function archiveReport(){void run(async()=>{const payload=await freshReport();const r=await supabase.from("stc_weekly_report_snapshots").insert({brand:payload.brand,period_start:payload.first,period_end:payload.last,payload,created_by:member.id});if(r.error)throw r.error;await reload();showToast("تم حفظ التقرير في الأرشيف.","success");});}
 async function removeArchive(id:string){if(!(await confirmInCurrentLanguage("حذف التقرير المحفوظ من الأرشيف فقط؟ بيانات التاسكات الأصلية لن تتغير.")))return;void run(async()=>{const r=await supabase.from("stc_weekly_report_snapshots").delete().eq("id",id).select("id");if(r.error)throw r.error;if(!r.data?.length)throw Error("Report not found");if(saved?.id===id)setSaved(null);await reload();showToast("تم حذف التقرير.","success");});}
 return <div className="easy-shell" dir="rtl"><header className="easy-header"><div className="wr-brand"><img src={brandLogo(brand)} alt={brandName(brand)}/><strong>تقارير الماركتنج الرسمية</strong></div><DepartmentNotices memberId={member.id}/><button className="easy-btn easy-btn--light" onClick={onBack}><ArrowRight size={18}/> رجوع للتيم</button></header><main className="easy-content wr-page">
 <section className="wr-panel"><h1>التقرير الأسبوعي</h1><div className="wr-fields"><label>الشركة<select value={brand} onChange={e=>{setBrand(e.target.value as Brand);}}><option value="stc">STC</option><option value="ichem">iChem</option></select></label><label>من تاريخ<input type="date" value={first} onChange={e=>{setFirst(e.target.value);}}/></label><label>إلى تاريخ<input type="date" value={last} min={first} onChange={e=>{setLast(e.target.value);}}/></label></div><div className="wr-tabs">{([["content","المحتوى والتصميم"],["seo","SEO والمواقع"],["media","الإعلانات"],["all","كل الأقسام"]] as const).map(([key,label])=><button type="button" key={key} aria-pressed={department===key} onClick={()=>{setDepartment(key);setSaved(null);setPreview(false);}}>{label}</button>)}</div><div className="stc-report-actions"><button className="easy-link-btn" disabled={busy} onClick={()=>void run(reload)}><RefreshCw size={16}/> تحديث البيانات</button><span className="wr-meta">البيانات بتتسحب تلقائيًا من السيستم. {syncedAt&&<span>آخر تحديث: {syncedAt}</span>}</span>{!storageError&&<span className="wr-meta">المسودة بتتحفظ تلقائيًا على الجهاز.</span>}<button type="button" className="easy-link-btn" disabled={cloudVersion===null} onClick={()=>void cloudDraft("save")}>حفظ المسودة على السيرفر</button><button type="button" className="easy-link-btn" disabled={!cloudVersion} onClick={()=>void cloudDraft("load")}>استرجاع مسودة السيرفر</button>{cloudMessage&&<span className="wr-meta" role="status">{cloudMessage}</span>}</div></section>
 {err&&<p role="alert" className="easy-error">{err}</p>}
 {storageError&&<p role="alert" className="wr-warning">تعذر حفظ المسودة على الجهاز. متقفليش الصفحة قبل حفظ التقرير.</p>}
 {!source&&<p>جاري تحميل التقرير…</p>}{!period&&<p role="alert">اختار فترة صحيحة.</p>}
 {!saved&&source&&period&&<>
 {showContent&&<section className="wr-panel"><h2>إنجازات المحتوى والتصميم</h2><p>إجمالي المخرجات المعتمدة خلال الفترة. وزعي العدد حسب الاستخدام. الترحيل بييجي من آخر تقرير مؤرشف للأسبوع السابق المتصل (7 أيام)، ومش بيتحسب كإنجاز جديد.</p>
 {!!data?.missing&&<p className="wr-warning">اعتمادات بدون شركة محددة (كل الشركات): <b>{data.missing}</b> — لم تدخل في الإجماليات.</p>}{!!data?.unknown&&<p className="wr-warning">اعتمادات بدون نوع أو كمية صحيحة (الشركة المختارة): <b>{data.unknown}</b> — لم تدخل في الإجماليات.</p>}
 <div className="wr-summary"><div><span>إجمالي المنفذ الجديد</span><b>{usageRows.reduce((n,r)=>n+r.newTotal,0)}</b></div><div><span>أنواع تم تنفيذها</span><b>{usageRows.filter(r=>r.newTotal>0).length} / {usageRows.length}</b></div><div><span>تاسكات عاجلة معتمدة</span><b>{urgent.length}</b>{pendingUrgent.length>0&&<small>{pendingUrgent.length} بانتظار المراجعة</small>}</div></div><p className="wr-meta">اضغطي على نوع الشغل لعرض التاسكات وتوزيع المخرجات. الأخضر: تنفيذ معتمد؛ الأحمر: لا يوجد تنفيذ جديد معتمد في الفترة.</p>
 <div className="wr-category-list">{usageRows.map(r=>{const v=r.total>0?allocations[r.key]||emptyAllocation:emptyAllocation,a=allocationValues(r.total,v);const details=data?.details.filter(d=>d.category===r.key)||[];return <details key={r.key} className={"wr-category "+(r.newTotal>0?"wr-done":"wr-none")}><summary><ChevronDown size={17} className="wr-chevron"/><span className="wr-category-name">{r.newTotal>0?<CheckCircle2 size={18}/>:<XCircle size={18}/>}<b>{reportWord(r.label,"ar")}</b></span><span className="wr-category-count">{r.key==="urgent"?details.length+" تاسك · ":""}{r.newTotal} منفذ</span><span className="wr-category-status">{r.newTotal>0?"تم التنفيذ":"لا يوجد تنفيذ"}</span>{r.key==="urgent"&&pendingUrgent.length>0&&<span className="wr-pending-count">{pendingUrgent.length} للمراجعة</span>}{!a.valid&&<span className="wr-error">راجع التوزيع</span>}</summary><div className="wr-category-body"><WorkDetails rows={details}/>{r.key==="urgent"&&<><p className="wr-meta">العاجل نوع شغل مستقل. المدة من بداية التنفيذ المسجلة إلى التسليم، وليست ساعات حضور.</p>{pendingUrgent.length>0&&<div className="wr-pending-urgent"><h3>عاجل بانتظار المراجعة ({pendingUrgent.length})</h3><p>التاسكات دي اتسلمت، ولسه مش داخلة في الإجمالي المعتمد.</p><WorkDetails rows={pendingUrgent}/></div>}</>}{r.total>0&&<><div className="wr-quantity-line"><span>منفذ جديد <b>{r.newTotal}</b></span><span>مرحّل <b>{r.carried}</b></span><span>المتاح <b>{r.total}</b></span><span>لم يحدد بعد <b>{a.valid?a.remaining:"—"}</b></span></div><div className="wr-allocation-fields">{(["published","next","unused"] as const).map((key,i)=><label key={key}>{["تم النشر أو الاستخدام","الأسبوع القادم","غير مستخدم"][i]}<input type="number" min={0} max={r.total} step={1} inputMode="numeric" placeholder="0" value={v[key]} onChange={e=>changeAllocation(r.key,key,e.target.value)}/></label>)}</div>{!a.valid&&<p className="wr-error">العدد أكبر من الإجمالي أو غير صحيح</p>}</>}</div></details>;})}</div>
 <details className="wr-compact"><summary>أعداد المنشورات على المنصات (اختياري)</summary><div className="wr-fields">{platforms.map(p=><label key={p}>{p}<input type="number" min={0} step={1} placeholder="—" value={posts[p]||""} onChange={e=>setPosts(old=>({...old,[p]:e.target.value}))}/></label>)}</div></details></section>}
 {showSeo&&<section className="wr-panel"><h2>إنجازات SEO خلال الأسبوع</h2><p>الأعمال المسجلة في التقرير اليومي خلال الفترة المختارة.</p>{seo.length?<><div className="wr-table"><table><thead><tr><th>التاريخ</th><th>الأعمال المنفذة</th><th>ساعات العمل (ساعة:دقيقة)</th></tr></thead><tbody>{seo.map(r=><tr key={r.date}><td>{r.date}</td><td data-no-translate style={{whiteSpace:"pre-wrap"}}>{r.activities.join("\n")}</td><td><b>{formatSeoDuration(r.minutes)}</b></td></tr>)}</tbody></table></div><p><strong>إجمالي ساعات الفترة: </strong><b>{formatSeoDuration(seo.reduce((sum,r)=>sum+r.minutes,0))}</b></p></>:<p>لا توجد أعمال مسجلة في التقرير اليومي خلال الفترة.</p>}<h2>أداء التارجت الشهري خلال الفترة</h2><p>المنفذ خلال الفترة ÷ العدد المطلوب للشهر بالكامل. التارجت اليومي والمهام بدون عدد لا يدخلان في النسبة.</p>{seoTargets.length?<><TargetBars lang="ar" rows={seoTargets.map(r=>[r.month,r.title,r.required??"—",r.required===null?"—":r.done,r.percent??"—",r.status])}/><div className="wr-table"><table><thead><tr><th>شهر العمل</th><th>التارجت</th><th>المطلوب شهريًا</th><th>المنفذ خلال الفترة</th><th>نسبة التارجت الشهري (%)</th><th>الحالة</th></tr></thead><tbody>{seoTargets.map(r=><tr key={r.id}><td>{r.month}</td><td data-no-translate>{r.title}</td><td>{r.required??"—"}</td><td>{r.required===null?"—":r.done}</td><td>{r.percent===null?"—":r.percent+"%"}</td><td className={r.done>0?"wr-positive":"wr-negative"}>{r.done>0?"✓ ":"✕ "}{reportWord(r.status,"ar")}</td></tr>)}</tbody></table></div></>:<p>لا توجد تارجتات شهرية للفترة.</p>}</section>}
 {showMedia&&<section className="wr-panel"><h2>الحملات الإعلانية</h2><p>اختاري الحملات المطلوب إضافتها للتقرير.</p>{campaigns.some(c=>!selected.includes(c.brief.id))&&<p className="wr-warning">في حملات متاحة مش مختارة للتقرير.</p>}{campaigns.length?<><div className="stc-report-actions"><button className="easy-link-btn" onClick={()=>setSelected(campaigns.map(c=>c.brief.id))}>اختيار الكل</button><button className="easy-link-btn" onClick={()=>setSelected([])}>إلغاء الاختيار</button><span>{selected.filter(id=>campaigns.some(c=>c.brief.id===id)).length} / {campaigns.length}</span></div>{campaigns.map(({brief:b,result:r})=><label className="wr-campaign" key={b.id}><input type="checkbox" checked={selected.includes(b.id)} onChange={e=>setSelected(old=>e.target.checked?[...old,b.id]:old.filter(id=>id!==b.id))}/><span><strong data-no-translate>{r?.campaign_goal||b.post_url}</strong><small data-no-translate>{r?.results||"—"}{r?.daily_budget!=null?" · "+r.daily_budget+" "+(r.currency||""):""}</small></span></label>)}</>:<p>لا توجد حملات مسجلة في الفترة.</p>}</section>}
 </>}
 <section className="wr-panel"><div className="wr-report-head"><h2>تصدير التقرير</h2><label>لغة التقرير<select value={lang} onChange={e=>setLang(e.target.value as ReportLanguage)}><option value="ar" data-no-translate>العربية</option><option value="en" data-no-translate>English</option></select></label></div>
 {!saved&&<label className="wr-notes-editor">ملاحظات الإدارة (اختياري)<textarea rows={4} placeholder="اكتبي أهم الملاحظات والتوصيات للفترة…" value={notes} onChange={e=>setNotes(e.target.value)}/></label>}
 <div className="stc-report-actions"><button className="easy-btn easy-btn--light" disabled={!report} onClick={()=>setPreview(v=>!v)}>{preview?"إخفاء المعاينة":"معاينة التقرير"}</button><button className="easy-btn easy-btn--navy" disabled={busy||!report} onClick={exportPdf}><Download size={16}/> PDF</button><button className="easy-btn easy-btn--light" disabled={busy||!report} onClick={()=>void run(async()=>excel(await freshReport(),lang))}>Excel</button>{!saved&&<button className="easy-btn easy-btn--light" disabled={busy||!report} onClick={archiveReport}>حفظ التقرير في الأرشيف</button>}{saved&&<button className="easy-btn easy-btn--light" onClick={()=>{setSaved(null);setPreview(false);}}>رجوع للتقرير الحالي</button>}</div>
 {!saved&&department!=="all"&&<button className="easy-link-btn" disabled={!combined||busy} onClick={()=>{setDepartment("all");setPreview(true);}}>تجهيز التقرير المجمع لكل الأقسام</button>}
 {preview&&report&&<div data-no-translate dir={lang==="ar"?"rtl":"ltr"}><div className="wr-brand"><img src={brandLogo(report.brand)} alt={brandName(report.brand)}/><h3>{report.first} — {report.last}</h3></div>{reportGroups(report,lang).map(g=><div key={g.title}><h3>{g.title}</h3>{g.sections.map((s,k)=><details className="wr-preview-section" key={k} open={!s.title}><summary>{s.title||g.title}</summary><div>{s.chart==="seo-target"&&<TargetBars rows={s.rows} lang={lang}/>}<div className="wr-table"><table><thead><tr>{s.headers.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{s.rows.map((row,i)=><tr key={i} className={weeklyRowTone(s,row)}>{row.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table>{!s.rows.length&&<p>{lang==="ar"?"لا توجد بيانات مسجلة":"No recorded data"}</p>}</div></div></details>)}</div>)}{report.notes.trim()&&<section className="wr-notes-box"><h3>{lang==="ar"?"ملاحظات الإدارة":"Management notes"}</h3><p>{report.notes}</p></section>}</div>}</section>
 <details className="wr-panel wr-compact"><summary>أرشيف التقارير الرسمية</summary>{archive.filter(a=>a.payload.brand===brand).map(a=><div className="wr-archive" key={a.id}><span>{a.payload.first} — {a.payload.last}</span><div className="stc-report-actions">{a.payload.formatVersion===2&&<button className="easy-btn easy-btn--light" onClick={()=>{setSaved(a);setPreview(true);}}>عرض التقرير</button>}{a.payload.formatVersion!==2&&<small>نسخة قديمة</small>}<button className="easy-link-btn easy-danger" disabled={busy} onClick={()=>void removeArchive(a.id)}>حذف التقرير</button></div></div>)}</details>
 </main></div>;
}
