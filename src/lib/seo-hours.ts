export function validWorkPeriod(start:number,end:number){return Number.isInteger(start)&&Number.isInteger(end)&&start>=0&&start<1440&&end<=1440&&end>start;}
export function overlapsWorkPeriod(rows:readonly {id:string;start_minutes:number;end_minutes:number}[],start:number,end:number,excludeId?:string){return rows.some(r=>r.id!==excludeId&&start<r.end_minutes&&end>r.start_minutes);}
export function minutesInput(m:number){return String(Math.floor(m/60)%24).padStart(2,"0")+":"+String(m%60).padStart(2,"0");}
export function periodEndMinutes(value:string){const [h,m]=value.split(":").map(Number);const n=h*60+m;return n===0?1440:n;}
