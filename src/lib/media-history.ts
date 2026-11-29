import {cairoDate,type ReportPeriod} from "./report-period";
type Revision={brief_id:string;snapshot:Record<string,any>;archived_at:string};
/** Prefer the report version known at the period end; legacy unsnapshotted records
 * cannot be reconstructed exactly, so do not substitute a known later revision. */
export function mediaReportAt(briefId:string,current:Record<string,any>|undefined,history:Revision[],period:ReportPeriod):Record<string,any>|undefined{
 const candidates=[...history.filter(h=>h.brief_id===briefId).map(h=>h.snapshot),...(current?[current]:[])];
 return candidates.filter(r=>{const stamp=r.updated_at||r.created_at;if(!stamp)return true;try{return cairoDate(stamp)<=period.last;}catch{return false;}}).sort((a,b)=>String(b.updated_at||b.created_at||"").localeCompare(String(a.updated_at||a.created_at||"")))[0];
}
