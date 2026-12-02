import {addDays} from "./report-period";
/** Stored end minutes are relative to the selected start date, not modulo 24h. */
export function validWorkPeriod(start:number,end:number){return Number.isInteger(start)&&Number.isInteger(end)&&start>=0&&start<1440&&end>start&&end<=start+1440;}
export function overlapsWorkPeriod(rows:readonly {id:string;start_minutes:number;end_minutes:number}[],start:number,end:number,excludeId?:string){return rows.some(r=>r.id!==excludeId&&start<r.end_minutes&&end>r.start_minutes);}
export function overlapsDatedWorkPeriod(rows:readonly {id:string;work_date:string;start_minutes:number;end_minutes:number}[],date:string,start:number,end:number,excludeId?:string){
 const relevant=new Set([addDays(date,-1),date,addDays(date,1)]);
 const base=Date.parse(date+"T00:00:00Z")/60000;
 return rows.some(r=>{
  if(r.id===excludeId||!relevant.has(r.work_date))return false;
  const offset=Date.parse(r.work_date+"T00:00:00Z")/60000-base;
  return start<offset+r.end_minutes&&end>offset+r.start_minutes;
 });
}
export function minutesInput(m:number){return String(Math.floor(m/60)%24).padStart(2,"0")+":"+String(m%60).padStart(2,"0");}
/** Earlier end clock means next day. Preserve the existing midnight endpoint convention. */
export function periodEndMinutes(value:string,start=0){if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))return NaN;const [h,m]=value.split(":").map(Number);const n=h*60+m;return n===0||n<start?n+1440:n;}
