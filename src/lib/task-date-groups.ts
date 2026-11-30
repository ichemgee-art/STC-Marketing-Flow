import {addDays} from "./report-period";
export type TaskDateGroup<T>={date:string|null;total:number;tasks:T[]};
/** Groups by the same due date shown on task cards; keeps existing order within each day. */
export function groupTasksByDate<T extends {due_date:string|null}>(tasks:readonly T[],limit=Number.POSITIVE_INFINITY):TaskDateGroup<T>[] {
 const groups=new Map<string|null,T[]>();
 for(const task of tasks){const date=task.due_date||null;const existing=groups.get(date);if(existing)existing.push(task);else groups.set(date,[task]);}
 let remaining=Math.max(0,limit);const out:TaskDateGroup<T>[]=[];
 const ordered=[...groups.entries()].sort(([a],[b])=>a===b?0:a===null?1:b===null?-1:b.localeCompare(a));
 for(const [date,items] of ordered){if(remaining<=0)break;const shown=items.slice(0,remaining);out.push({date,total:items.length,tasks:shown});remaining-=shown.length;}
 return out;
}
export function taskDayLabel(date:string|null,today:string){
 if(!date)return "تاسكات بدون موعد تسليم";
 if(date===today)return "النهارده (اليوم)";
 if(date===addDays(today,-1))return "امبارح (أمس)";
 if(date===addDays(today,1))return "بكرة (غدًا)";
 return "";
}
