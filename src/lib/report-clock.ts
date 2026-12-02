export function clockParts(minutes:number){
 const h=Math.floor(minutes/60)%24,m=minutes%60;
 return {hour:h%12||12,minute:String(m).padStart(2,"0"),period:h<12?"صباحًا":h<15?"ظهرًا":h<18?"عصرًا":"مساءً",ampm:h<12?"AM" as const:"PM" as const};
}
export function formatReportClock(minutes:number,lang:"ar"|"en"="ar"){
 const c=clockParts(minutes);return c.hour+":"+c.minute+" "+(lang==="ar"?c.period:c.ampm);
}
export function formatReportEndClock(minutes:number,lang:"ar"|"en"="ar"){
 return formatReportClock(minutes,lang)+(minutes>=1440?(lang==="ar"?" (اليوم التالي)":" (next day)"):"");
}
export function formatReportRange(from:number,to:number,lang:"ar"|"en"="ar"){
 return lang==="ar"?"من "+formatReportClock(from)+" إلى "+formatReportEndClock(to):"From "+formatReportClock(from,"en")+" to "+formatReportEndClock(to,"en");
}
export function formatCairoStamp(value:string){
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date(value));
 const get=(k:string)=>parts.find(p=>p.type===k)?.value||"";
 return get("year")+"-"+get("month")+"-"+get("day")+" · "+formatReportClock(Number(get("hour"))*60+Number(get("minute")));
}
export function timeInputValue(hour:number,minute:number,period:"AM"|"PM"){
 return String(hour%12+(period==="PM"?12:0)).padStart(2,"0")+":"+String(minute).padStart(2,"0");
}
