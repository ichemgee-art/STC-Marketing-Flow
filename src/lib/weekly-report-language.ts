import type {WeeklyPayload,WeeklySection} from "./weekly-report";
import {workCategories} from "./work-categories";
import {stageCopy,finalMetrics} from "./media-final-results";
export type ReportLanguage="ar"|"en";
const words:Record<string,string>={"01 — Team Achievements":"١ — إنجازات الفريق","02 — Deliverables Utilization":"٢ — استخدام الأعمال المنفذة","03 — Social Media Posting":"٣ — النشر على منصات التواصل","04 — SEO Achievements":"إنجازات تحسين محركات البحث","05 — Paid Campaigns":"الحملات الإعلانية","06 — WhatsApp":"رسائل واتساب","Team member":"عضو الفريق","Work type":"نوع العمل","Work performed":"الأعمال المنفذة","Completed work":"الأعمال المنجزة","Quantity":"الكمية","Approval date":"تاريخ الاعتماد","Activity date":"تاريخ النشاط","Status":"الحالة","Category":"التصنيف","Deliverable":"العمل المنفذ","Date":"التاريخ","Notes":"ملاحظات","Platform":"المنصة","Published posts":"المنشورات المنشورة","Source":"المصدر","Specialist":"المتخصص","Work":"العمل","Unit":"الوحدة","Post":"المنشور","Goal":"الهدف","Daily budget":"الميزانية اليومية","Currency":"العملة","From":"من","To":"إلى","Results":"النتائج","Metric":"المؤشر","Count":"العدد","Messages":"الرسائل","Manager entry":"إدخال الإدارة","Not recorded":"غير مسجل","Graphic Design":"تصميم جرافيك","AI Images":"صور ذكاء اصطناعي","AI Videos":"فيديوهات ذكاء اصطناعي","Videos":"فيديوهات","Captions":"نصوص المنشورات","Datasheets":"نشرات فنية","Photography":"تصوير","Software Development & Maintenance":"تطوير وتعديل الأنظمة","Other":"أخرى","Unclassified":"غير مصنف","Published":"تم النشر","Used":"تم الاستخدام","Scheduled":"مجدول","Not used yet":"لم يستخدم بعد","Will not be used":"لن يستخدم","Not yet classified":"لم تحدد حالة الاستخدام","Current unallocated quantity":"كمية لم تحدد حالة استخدامها","Assigned":"تم الإسناد","In progress":"جاري التنفيذ","Awaiting review":"بانتظار المراجعة","Changes requested":"مطلوب تعديل","Approved":"تم الاعتماد","pending_review":"بانتظار المراجعة","approved":"تم الاعتماد","changes_requested":"مطلوب تعديل","Facebook":"فيسبوك","Instagram":"إنستجرام","LinkedIn":"لينكدإن","TikTok":"تيك توك","YouTube":"يوتيوب","No recorded data":"لا توجد بيانات مسجلة"};
Object.assign(words,{"Carried from previous week":"مرحّل من الأسبوع السابق","Available quantity":"إجمالي المتاح","Actual spend":"المصروف الفعلي","Result count":"عدد النتائج","Result type":"نوع النتيجة","Content":"المحتوى","07 — SEO Monthly Target Performance":"أداء التارجت الشهري خلال الفترة","Reporting month":"شهر العمل","Target":"التارجت","Monthly target":"المطلوب شهريًا","Completed in period":"المنفذ خلال الفترة","Monthly target achieved (%)":"نسبة التارجت الشهري (%)","Work recorded":"تم تسجيل تنفيذ","No work recorded":"لم يسجل تنفيذ","Hours worked (h:mm)":"ساعات العمل (ساعة:دقيقة)","Completed quantity":"إجمالي المنفذ","Published / used":"تم النشر أو الاستخدام","Next week":"الأسبوع القادم","Unused":"غير مستخدم","Not classified":"لم يحدد بعد","Add New Products":"إضافة منتجات جديدة","Blogs":"المقالات","Optimize Images":"تحسين الصور","Subcategories":"التصنيفات الفرعية"});
Object.assign(words,Object.fromEntries(workCategories.map(([,ar,en])=>[en,ar])),{"Data quality":"مراجعة جودة البيانات","Approvals without valid brand (all brands)":"اعتمادات بدون شركة محددة (كل الشركات)","Approvals without valid category or quantity (selected brand)":"اعتمادات بدون نوع أو كمية صحيحة (الشركة المختارة)"});
Object.assign(words,{"Work details":"تفاصيل الأعمال المنفذة","Urgent tasks":"التاسكات العاجلة","Urgent awaiting review":"عاجل بانتظار المراجعة","Submitted quantity":"العدد المسلّم","Task":"التاسك","Assigned to":"المسؤول","Submitted by account":"حساب التسليم","Priority":"الأولوية","Urgent":"عاجل","Normal":"عادي","Started (Cairo)":"بداية التنفيذ (القاهرة)","Submitted (Cairo)":"التسليم (القاهرة)","Elapsed time (h:mm)":"المدة المنقضية (ساعة:دقيقة)","Management notes":"ملاحظات الإدارة"});
export function weeklyRowTone(section:WeeklySection,row:(string|number)[]):"positive"|"negative"|undefined{
 const i=section.headers.findIndex(h=>h==="Completed quantity"||h==="إجمالي المنفذ");if((section.headers[0]==="Work type"||section.headers[0]==="نوع العمل")&&i>=0&&typeof row[i]==="number")return Number(row[i])>0?"positive":"negative";
 if(section.chart==="seo-target")return row[5]==="Work recorded"||row[5]==="تم تسجيل تنفيذ"?"positive":row[5]==="No work recorded"||row[5]==="لم يسجل تنفيذ"?"negative":undefined;return undefined;
}
Object.assign(words,{"01 — Design & Content Deliverables Utilization":"المحتوى والتصميم","Design & Content":"المحتوى والتصميم"});
Object.assign(words,{"02 — Individual Contributions":"إنجازات كل فرد من فريق التصميم والمحتوى","Unattributed work":"أعمال بدون اسم مسؤول مسجل","No approved work":"لا يوجد تنفيذ معتمد"});
Object.assign(words,{"Assigned tasks":"التاسكات المكلف بها","Approved tasks":"التاسكات المعتمدة","Completion rate":"نسبة الإنجاز"});
Object.assign(words,{"Campaign Final Results":"النتائج النهائية للحملات","Final status":"حالة الاعتماد النهائي","Plan status":"حالة اعتماد التفاصيل"},Object.fromEntries(finalMetrics.map(([,ar,en])=>[en,ar])),Object.fromEntries(Object.values(stageCopy).map(s=>[s.en,s.ar])));
export function reportWord(value:string,lang:ReportLanguage){return lang==="ar"?words[value]??value:value;}
/** Retired standalone WhatsApp section is omitted even when viewing old archived reports. Stored snapshots remain unchanged. */
export const visibleWeeklySections=(report:WeeklyPayload)=>report.sections.filter(s=>s.chart!=="seo-target"&&!/^(?:\d+\s*[—–-]\s*)?(?:WhatsApp(?: Messages)?|رسائل واتساب|SEO Monthly Target Performance|أداء التارجت الشهري خلال الفترة)$/i.test(s.title.trim()));
export function softwareTimingNote(t:WeeklyPayload["softwareTiming"],lang:ReportLanguage):string{
 if(!t||(!t.recorded&&!t.turnaroundRecorded))return "";
 const fmt=(n:number)=>Math.floor(n/60)+":"+String(n%60).padStart(2,"0");
 const ar=lang==="ar",parts:string[]=[];
 if(t.recorded)parts.push(ar?"مدة التنفيذ المنقضية المسجلة: "+fmt(t.minutes)+" (عدد التاسكات: "+t.recorded+")":"Recorded elapsed execution: "+fmt(t.minutes)+" ("+t.recorded+" tasks)");
 if(t.missing)parts.push(ar?"مدة التنفيذ غير مسجلة لـ "+t.missing+" تاسك":"Execution duration unavailable for "+t.missing+" tasks");
 if(t.turnaroundRecorded)parts.push(ar?"من التكليف إلى التسليم: "+fmt(t.turnaroundMinutes)+" ("+t.turnaroundRecorded+" تاسك؛ ليست ساعات عمل فعلية)":"Assignment to submission: "+fmt(t.turnaroundMinutes)+" ("+t.turnaroundRecorded+" tasks; not actual work hours)");
 return parts.join("\n");
}
export function localizedSections(report:WeeklyPayload,lang:ReportLanguage):WeeklySection[]{
 return visibleWeeklySections(report).map(section=>{
 const cols=section.headers.map((h,i)=>["Work type","Category","Status","Plan status","Final status","Platform","Source","Metric","Priority"].includes(h)?i:-1).filter(i=>i>=0);
 return {...section,title:reportWord(section.title,lang),headers:section.headers.map(h=>reportWord(h,lang)),rows:section.rows.map(row=>row.map((v,i)=>{if(section.layout==="member-contributions"&&typeof v==="string"&&(i===0&&v==="Unattributed work"||i===2&&["No approved work","Not recorded"].includes(v)))return reportWord(v,lang);return typeof v==="string"&&(cols.includes(i)||(section.title.includes("SEO")&&(section.headers[i]==="Work"||section.headers[i]==="Target"))||((section.headers[i]==="Quantity"||section.headers[i]==="Count"||section.headers[i]==="Published posts"||section.headers[i]==="Daily budget"||section.headers[i]==="Actual spend"||section.headers[i]==="Result count"||section.headers[i]==="Task"||section.headers[i]==="Assigned to"||section.headers[i]==="Submitted by account"||section.headers[i]==="Started (Cairo)"||section.headers[i]==="Submitted (Cairo)"||section.headers[i]==="Elapsed time (h:mm)")&&v==="Not recorded"))?reportWord(v,lang):v;}))};
 });
}

export function reportGroups(report:WeeklyPayload,lang:ReportLanguage){
 const sections=localizedSections(report,lang);
 if(report.department==="seo"||report.department==="media"){return [{title:report.department==="seo"?(lang==="ar"?"إنجازات تحسين محركات البحث":"SEO Achievements"):(lang==="ar"?"الحملات الإعلانية":"Paid Campaigns"),sections:sections.map(s=>({...s,title:s.layout==="media-results"?s.title:""}))}].filter(g=>g.sections.length);}
 if(visibleWeeklySections(report).some(s=>s.title==="01 — Design & Content Deliverables Utilization")){const raw=visibleWeeklySections(report);const groups:{title:string;sections:WeeklySection[]}[]=[];for(let i=0;i<raw.length;i++){const section=sections[i],name=raw[i].title;const title=name.includes("Deliverables Utilization")?(lang==="ar"?"١. إنجازات المحتوى والتصميم":"1. Design & Content Achievements"):raw[i].layout==="member-contributions"?(lang==="ar"?"٢. إنجازات كل فرد من فريق التصميم والمحتوى":"2. Individual Team Contributions"):name.includes("SEO")?(lang==="ar"?"٣. تحسين محركات البحث":"3. SEO"):(lang==="ar"?"٤. الحملات الإعلانية":"4. Paid Campaigns");let group=groups.find(g=>g.title===title);if(!group){group={title,sections:[]};groups.push(group);}group.sections.push({...section,title:name.includes("Deliverables Utilization")||name.includes("Paid Campaigns")||raw[i].layout==="member-contributions"?"":section.title});}return groups;}
 const groups=[{title:lang==="ar"?"١. إنجازات الفريق":"1. Team Weekly Achievements",sections:[] as WeeklySection[]},{title:lang==="ar"?"٢. استخدام الأعمال المنفذة":"2. Deliverables Utilization Details",sections:[] as WeeklySection[]},{title:lang==="ar"?"٣. النشر على منصات التواصل":"3. Social Media Posting",sections:[] as WeeklySection[]}];
 visibleWeeklySections(report).forEach((s,i)=>{
 const index=s.title.includes("Utilization")?1:s.title.includes("Social Media")?2:0;
 const title=s.title.includes("Team Achievements")||index!==0?"":sections[i].title.replace(/^\d+\s*—\s*/,"");
 groups[index].sections.push({...sections[i],title});
 });
 return groups.filter(g=>g.sections.length);
}

export function memberContributionGroups(section:WeeklySection){
 const groups:{name:string;total:number;rows:(string|number)[][];completion?:{assigned:number;approved:number;percent:number|null}}[]=[];
 for(const row of section.rows){const name=String(row[0]),first=typeof row[4]==="number"&&typeof row[5]==="number";let item=groups.at(-1);if(!item||item.name!==name||first){item={name,total:0,rows:[],...(first?{completion:{assigned:Number(row[4]),approved:Number(row[5]),percent:Number(row[4])>0?Math.round(Number(row[5])/Number(row[4])*100):null}}:{})};groups.push(item);}item.total+=Number(row[3])||0;item.rows.push(row);}
 return groups;
}
export function completionTone(percent:number|null){return percent===null?"neutral":percent===100?"complete":percent===0?"zero":"partial";}
