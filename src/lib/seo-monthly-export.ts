import {reportLabel,departmentRow} from "./report-localization";
import {localizedSections,visibleWeeklySections,weeklyRowTone,type ReportLanguage} from "./weekly-report-language";
/** Browser XLSX export: all user-supplied strings are literal inline cells, never formulas. */
export type ReportHour={work_date:string;start_minutes:number;end_minutes:number;activities:string};
export type ReportAchievement={work_date:string;title:string;unit:string;qualitative?:boolean;done_count:number;note:string};
import {companyReportMonth,companyMonthRange,type ReportPeriod} from "./report-period";
import {formatReportClock,formatReportEndClock} from "./report-clock";
import {reportBrands,reportBrandTitle,type ReportBrand,type ReportLogo} from "./report-branding";
type Report={profileName:string;brand:string;monthKey:string;hours:ReportHour[];done:ReportAchievement[];period?:ReportPeriod;hoursOnly?:boolean;logos?:ReportLogo[];lang?:ReportLanguage};
export function monthBounds(month:string){return companyMonthRange(month);}

type Cell={v:string|number;s:number};
const c=(v:string|number,s=0):Cell=>({v,s});
const esc=(v:string)=>v.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g,"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main",rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships",pkg="http://schemas.openxmlformats.org/package/2006/relationships";
const header=(labels:string[])=>labels.map(v=>c(v,1));
const duration=(m:number)=>c(m/1440,4);
const day=(s:string)=>c(Date.parse(s+"T00:00:00Z")/86400000+25569,2);
const time=(m:number)=>c(formatReportClock(m));
function sheet(rows:Cell[][],widths:number[],lang:ReportLanguage="ar"){
 const end=String.fromCharCode(64+widths.length);
 return xml+'<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0" rightToLeft="'+(lang==="ar"?"1":"0")+'"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="20"/><cols>'+widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join("")+'</cols><sheetData>'+rows.map((row,i)=>{
  const rn=i+1,ht=i===0?30:i===3?28:Math.min(250,Math.max(23,...row.map(x=>typeof x.v==="string"?x.v.split("\n").reduce((n,line)=>n+Math.max(1,Math.ceil(line.length/65)),0)*20:23)));
  return '<row r="'+rn+'" ht="'+ht+'" customHeight="1">'+row.map((x,j)=>{
   const ref=String.fromCharCode(65+j)+rn;
   return typeof x.v==="number"?'<c r="'+ref+'" s="'+x.s+'"><v>'+x.v+'</v></c>':'<c r="'+ref+'" s="'+x.s+'" t="inlineStr"><is><t xml:space="preserve">'+esc(x.v)+'</t></is></c>';
  }).join("")+'</row>';
 }).join("")+'</sheetData><autoFilter ref="A4:'+end+rows.length+'"/><mergeCells count="2"><mergeCell ref="A1:'+end+'1"/><mergeCell ref="A2:'+end+'2"/></mergeCells></worksheet>';
}
const styles=xml+'<styleSheet xmlns="'+ns+'"><numFmts count="3"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/><numFmt numFmtId="165" formatCode="[h]:mm"/><numFmt numFmtId="166" formatCode="[h]:mm"/></numFmts><fonts count="4"><font><sz val="11"/><name val="Arial"/><color rgb="FF253A55"/></font><font><b/><sz val="12"/><name val="Arial"/><color rgb="FFFFFFFF"/></font><font><b/><sz val="11"/><name val="Arial"/><color rgb="FF17653E"/></font><font><b/><sz val="11"/><name val="Arial"/><color rgb="FFA62E35"/></font></fonts><fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF253A55"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF1C9"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEAF6EF"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF0F0"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="9"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="166" fontId="0" fillId="3" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="2" fillId="4" borderId="0" xfId="0" applyFill="1" applyFont="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="3" fillId="5" borderId="0" xfId="0" applyFill="1" applyFont="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
const enc=new TextEncoder();
function crc(data:Uint8Array){let v=0xffffffff;for(const b of data){v^=b;for(let i=0;i<8;i++)v=(v>>>1)^((v&1)?0xedb88320:0);}return (v^0xffffffff)>>>0;}
function zip(files:Record<string,string|Uint8Array>){
 const chunks:Uint8Array[]=[],central:Uint8Array[]=[];let offset=0,total=0;
 for(const [name,content] of Object.entries(files)){
  const n=enc.encode(name),data=typeof content==="string"?enc.encode(content):content,sum=crc(data);
  const local=new Uint8Array(30+n.length),l=new DataView(local.buffer);
  l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint32(14,sum,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,n.length,true);local.set(n,30);
  const ct=new Uint8Array(46+n.length),v=new DataView(ct.buffer);
  v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint32(16,sum,true);v.setUint32(20,data.length,true);v.setUint32(24,data.length,true);v.setUint16(28,n.length,true);v.setUint32(42,offset,true);ct.set(n,46);
  chunks.push(local,data);central.push(ct);offset+=local.length+data.length;total+=ct.length;
 }
 const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,central.length,true);v.setUint16(10,central.length,true);v.setUint32(12,total,true);v.setUint32(16,offset,true);
 const output=new Uint8Array(offset+total+22);let pos=0;for(const part of [...chunks,...central,end]){output.set(part,pos);pos+=part.length;}return output;
}
export function buildSeoMonthlyWorkbook(report:Report){
 const period=report.period??companyReportMonth(report.monthKey);
 const lang=report.lang??"ar",L=(v:string)=>reportLabel(v,lang);
 const {first,next}=period,inMonth=(s:string)=>s>=first&&s<next;
 const hours=report.hours.filter(h=>inMonth(h.work_date)).sort((a,b)=>a.work_date.localeCompare(b.work_date)||a.start_minutes-b.start_minutes);
 const done=(report.hoursOnly?[]:report.done).filter(h=>inMonth(h.work_date)).sort((a,b)=>a.work_date.localeCompare(b.work_date));
 const days=[...new Set([...hours.map(h=>h.work_date),...done.map(h=>h.work_date)])].sort();
 const total=hours.reduce((n,h)=>n+h.end_minutes-h.start_minutes,0);
 const prefix=(title:string,labels:string[])=>[[c(title,1)],[c(report.profileName+" | "+report.brand+" | "+period.label)],[c(L("إجمالي ساعات الفترة")),c(total/1440,5)],header(labels.map(L))];
 const brandTitle=reportBrandTitle(reportBrands([report.brand]));
 const detail=prefix(brandTitle+" | "+L("فترات العمل"),["التاريخ","من الساعة","إلى الساعة","مدة الفترة","الأعمال المنفذة"]);
 for(const h of hours)detail.push([day(h.work_date),c(formatReportClock(h.start_minutes,lang)),c(formatReportEndClock(h.end_minutes,lang)),duration(h.end_minutes-h.start_minutes),c(h.activities)]);
 const daily=prefix(brandTitle+" | "+L("ملخص التقرير"),["التاريخ","إجمالي ساعات اليوم","عدد الفترات","الأعمال المسجلة",...(report.hoursOnly?[]:["عدد سجلات Done"])]);
 for(const date of days){const rows=hours.filter(h=>h.work_date===date);daily.push([day(date),duration(rows.reduce((n,h)=>n+h.end_minutes-h.start_minutes,0)),c(rows.length),c(rows.map(h=>h.activities).join("\n")),...(report.hoursOnly?[]:[c(done.filter(h=>h.work_date===date&&h.done_count>0).length)])]);}
 const achievements=prefix(brandTitle+" | "+L("الإنجازات المسجلة Done"),["التاريخ","التارجت","المنفذ","حالة التنفيذ","الملاحظات"]);
 for(const h of done)achievements.push([day(h.work_date),c(h.title),c(h.qualitative?"":h.done_count),c(L(h.done_count===0?"لم يتم التنفيذ":h.qualitative?"تم التنفيذ":"")),c(h.note||"")]);
 const names=[period.fileKey===report.monthKey?"ملخص الشهر":"ملخص الفترة","فترات العمل","الإنجازات"].map(L),sheets=[sheet(daily,[17,23,17,85,22],lang),sheet(detail,[17,23,23,18,85],lang),sheet(achievements,[17,42,15,20,75],lang)];
 return packWorkbook(report.hoursOnly?names.slice(0,2):names,report.hoursOnly?[sheet(daily,[17,23,17,85],lang),sheets[1]]:sheets,report.logos);
}
function packWorkbook(names:string[],sheets:string[],logos:ReportLogo[]=[]){
 const files:Record<string,string|Uint8Array>={
  "[Content_Types].xml":xml+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+names.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("")+'</Types>',
  "_rels/.rels":xml+'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
  "xl/workbook.xml":xml+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><bookViews><workbookView/></bookViews><sheets>'+names.map((n,i)=>'<sheet name="'+esc(n)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join("")+'</sheets></workbook>',
  "xl/_rels/workbook.xml.rels":xml+'<Relationships xmlns="'+pkg+'">'+names.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join("")+'<Relationship Id="rId'+(names.length+1)+'" Type="'+rel+'/styles" Target="styles.xml"/></Relationships>',
  "xl/styles.xml":styles,...Object.fromEntries(sheets.map((s,i)=>["xl/worksheets/sheet"+(i+1)+".xml",s]))
 };
 if(logos.length){
  const relationships=(body:string)=>xml+'<Relationships xmlns="'+pkg+'">'+body+'</Relationships>';
  const relationship=(id:string,type:string,target:string)=>'<Relationship Id="'+id+'" Type="'+rel+'/'+type+'" Target="'+target+'"/>';
  for(const logo of logos)files["xl/media/"+logo.brand+".png"]=logo.bytes;
  let overrides='<Default Extension="png" ContentType="image/png"/>';
  sheets.forEach((s,i)=>{
   const n=i+1,key="xl/worksheets/sheet"+n+".xml";
   const last=s.match(/<mergeCell ref="A1:([A-Z])1"\/>/)?.[1]||"E";
   const cols=last.charCodeAt(0)-64,reserve=Math.min(logos.length,cols-1),end=String.fromCharCode(64+cols-reserve);
   files[key]=s.replace(/<mergeCell ref="A1:[A-Z]1"\/>/,'<mergeCell ref="A1:'+end+'1"/>').replace(/<mergeCell ref="A2:[A-Z]2"\/>/,'<mergeCell ref="A2:'+end+'2"/>').replace('</worksheet>','<drawing xmlns:r="'+rel+'" r:id="rId1"/></worksheet>');
   const anchors=logos.map((logo,j)=>{
    const png=new DataView(logo.bytes.buffer,logo.bytes.byteOffset,logo.bytes.byteLength),w=logo.bytes.byteLength>=24?png.getUint32(16):1,h=logo.bytes.byteLength>=24?png.getUint32(20):1;
    const scale=Math.min(850000/Math.max(1,w),330000/Math.max(1,h));
    return '<xdr:oneCellAnchor><xdr:from><xdr:col>'+Math.max(0,cols-reserve+j)+'</xdr:col><xdr:colOff>30000</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>20000</xdr:rowOff></xdr:from><xdr:ext cx="'+Math.max(1,Math.round(w*scale))+'" cy="'+Math.max(1,Math.round(h*scale))+'"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="'+(j+1)+'" name="'+logo.brand+' logo"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip xmlns:r="'+rel+'" r:embed="rId'+(j+1)+'"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr><xdr:clientData/></xdr:oneCellAnchor>';
   }).join("");
   files["xl/drawings/drawing"+n+".xml"]=xml+'<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">'+anchors+'</xdr:wsDr>';
   files["xl/drawings/_rels/drawing"+n+".xml.rels"]=relationships(logos.map((logo,j)=>relationship("rId"+(j+1),"image","../media/"+logo.brand+".png")).join(""));
   files["xl/worksheets/_rels/sheet"+n+".xml.rels"]=relationships(relationship("rId1","drawing","../drawings/drawing"+n+".xml"));
   overrides+='<Override PartName="/xl/drawings/drawing'+n+'.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>';
  });
  files["[Content_Types].xml"]=String(files["[Content_Types].xml"]).replace("</Types>",overrides+"</Types>");
 }
 return zip(files);
}

export type DepartmentSheet={name:string;subtitle:string;rows:(string|number)[][];kind?:"content"|"media";headers?:string[];brands?:ReportBrand[]};
export function buildDepartmentWorkbook(reports:DepartmentSheet[],logos:ReportLogo[]=[],lang:ReportLanguage="ar"){
 const used=new Set<string>();
 const names=reports.map(r=>{
  const base=r.name.replace(/[\\/?*\[\]:]/g," ").replace(/^'+|'+$/g,"").trim().slice(0,28)||"Report";
  let name=base,i=2;while(used.has(name.toLowerCase()))name=base.slice(0,26)+" "+i++;
  used.add(name.toLowerCase());return name;
 });
 const sheets=reports.map(r=>sheet([[c(reportBrandTitle(r.brands||reportBrands([]))+" | "+reportLabel("تقرير الفترة",lang),1)],[c(r.subtitle.split(" | ").map(v=>reportLabel(v,lang)).join(" | "))],[c(reportLabel("البيانات المسجلة في السيستم",lang))],header((r.headers??["التاريخ","النوع","العمل / العنوان","التفاصيل","الحالة","القيمة / المدة"]).map(v=>reportLabel(v,lang))),...r.rows.map(row=>departmentRow(row,r.kind,lang).map(v=>c(v)))],r.kind==="content"?[42,100,20,20,27]:r.kind==="media"?[22,45,40,40,32,17,17,17,17,19,22,50]:[23,24,42,105,24,22],lang));
 return packWorkbook(names,sheets,logos);
}

import type {WeeklyPayload} from "./weekly-report";
export function buildWeeklyWorkbook(report:WeeklyPayload,logo:Uint8Array,lang:ReportLanguage="en"){
 const compactContent=report.department==="content"&&visibleWeeklySections(report).some(s=>s.title==="01 — Design & Content Deliverables Utilization");
 const names=[...visibleWeeklySections(report).map((s,i)=>s.layout==="member-contributions"?"Team members":s.layout==="media-results"?"Final results":s.title.includes("Team Achievements")?"Achievements":s.title.includes("Utilization")?"Utilization":s.title.includes("Social Media")?"Social media":s.chart==="seo-target"?"SEO targets":s.title.includes("SEO")?"SEO daily":s.title.includes("Campaigns")?"Campaigns":s.title==="Data quality"?"Data quality":s.title==="Work details"?"Work details":s.title==="Urgent tasks"?"Urgent tasks":s.title==="Urgent awaiting review"?"Urgent pending":"Section "+(i+1)),...(compactContent?[]:["Report notes"])];
 const sections=[...localizedSections(report,lang),...(compactContent?[]:[{title:lang==="ar"?"ملاحظات التقرير":"Report notes",headers:lang==="ar"?["إعداد","الوظيفة","ملاحظات"]:["Prepared by","Role","Notes"],rows:[["Nardine Gamal","Marketing Manager",report.notes]]}])];
 const sheets=sections.map((section,index)=>sheet([[c(section.title,1)],[c(report.brand==="stc"?"STC":"iChem")],[c(report.first+" — "+report.last) ],header(section.headers),...section.rows.map(row=>{const tone=weeklyRowTone(section,row);return row.map((v,i)=>c(v,tone==="positive"?6:tone==="negative"?7:section.layout==="member-contributions"&&i===0?8:section.layout==="member-contributions"&&i===3&&Number(v)>0?6:section.title===(lang==="ar"?"ملاحظات التقرير":"Report notes")&&i===2?8:0));}),...(compactContent&&index===0?[[c(lang==="ar"?"إعداد: ناردين جمال | مديرة التسويق":"Prepared by: Nardine Gamal | Marketing Manager")],...(report.notes.trim()?[[c(lang==="ar"?"ملاحظات الإدارة":"Management notes",1),c(report.notes,8)]]:[])]:[])],section.headers.map((h,i)=>section.layout==="member-contributions"?[26,32,64,16,20,20,20][i]:section.layout==="media-results"?[44,17,17,17,17,19,34,22,48][i]:h==="Notes"||h==="ملاحظات"?48:section.headers.length>=7?i===0?31:17:i===2?55:28),lang));
 const png=new DataView(logo.buffer,logo.byteOffset,logo.byteLength);const width=logo.byteLength>=24?png.getUint32(16):1,height=logo.byteLength>=24?png.getUint32(20):1;const scale=Math.min(1100000/Math.max(1,width),450000/Math.max(1,height));const cx=Math.max(1,Math.round(width*scale)),cy=Math.max(1,Math.round(height*scale));
 const drawing=xml+'<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><xdr:oneCellAnchor><xdr:from><xdr:col>3</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="'+cx+'" cy="'+cy+'"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="1" name="Company logo"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip xmlns:r="'+rel+'" r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>';
 const linked=sheets.map(s=>s.replace('</worksheet>','<drawing xmlns:r="'+rel+'" r:id="rId1"/></worksheet>'));
 const relationships=(body:string)=>xml+'<Relationships xmlns="'+pkg+'">'+body+'</Relationships>';
 const relationship=(id:string,type:string,target:string)=>'<Relationship Id="'+id+'" Type="'+rel+'/'+type+'" Target="'+target+'"/>';
 const files:Record<string,string|Uint8Array>={
 "[Content_Types].xml":xml+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>'+names.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("")+'</Types>',
 "_rels/.rels":relationships(relationship("rId1","officeDocument","xl/workbook.xml")),
 "xl/workbook.xml":xml+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets>'+names.map((n,i)=>'<sheet name="'+n+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join("")+'</sheets></workbook>',
 "xl/_rels/workbook.xml.rels":relationships(names.map((_,i)=>relationship("rId"+(i+1),"worksheet","worksheets/sheet"+(i+1)+".xml")).join("")+relationship("rId"+(names.length+1),"styles","styles.xml")),
 "xl/styles.xml":styles,"xl/drawings/drawing1.xml":drawing,"xl/drawings/_rels/drawing1.xml.rels":relationships(relationship("rId1","image","../media/logo.png")),"xl/media/logo.png":logo};
 linked.forEach((s,i)=>{files["xl/worksheets/sheet"+(i+1)+".xml"]=s;files["xl/worksheets/_rels/sheet"+(i+1)+".xml.rels"]=relationships(relationship("rId1","drawing","../drawings/drawing1.xml"));});
 return zip(files);
}
