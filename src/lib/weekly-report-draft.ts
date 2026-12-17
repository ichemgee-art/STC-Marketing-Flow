import type {Allocations,Brand,WeeklyDepartment} from "./weekly-report";
import type {ReportLanguage} from "./weekly-report-language";
import {isWorkCategory} from "./work-categories";
import {normalizePdfDepartments,type PdfDepartment} from "./weekly-pdf-sections";
import {addDays,cairoDate} from "./report-period";
export type Selection={brand:Brand;first:string;last:string;department:WeeklyDepartment;lang:ReportLanguage};
export type Draft={allocations:Allocations;posts:Record<string,string>;notes:string;selected:string[]};
type Store=Pick<Storage,"getItem"|"setItem">&Partial<Pick<Storage,"removeItem">>;
export type ReportView={preview:boolean;openCategories:string[];urgentOpen:boolean;archiveOpen:boolean;archiveId:string|null;previewSections:Record<string,boolean>;pdfDepartments:PdfDepartment[]};
export const blankView=():ReportView=>({preview:false,openCategories:[],urgentOpen:false,archiveOpen:false,archiveId:null,previewSections:{},pdfDepartments:normalizePdfDepartments(undefined)});
export const blankDraft=():Draft=>({allocations:{},posts:{},notes:"",selected:[]});
const prefix="stc:weekly-draft:v1:";
export const selectionKey=(id:string)=>prefix+id+":selection";
export const draftKey=(id:string,s:Selection)=>prefix+id+":period:"+JSON.stringify([s.brand,s.first,s.last]);
const isObject=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const isDate=(v:unknown):v is string=>typeof v==="string"&&(/^\d{4}-\d{2}-\d{2}$/.test(v)||v==="");
const stringMap=(v:unknown):Record<string,string>=>isObject(v)?Object.fromEntries(Object.entries(v).filter((e):e is [string,string]=>typeof e[1]==="string")):{};
function read(store:Store|null,key:string):unknown{try{return JSON.parse(store?.getItem(key)||"null");}catch{return null;}}
function write(store:Store|null,key:string,value:unknown){try{if(!store)return false;store.setItem(key,JSON.stringify(value));return true;}catch{return false;}}
export function readSelection(store:Store|null,id:string,now=new Date().toISOString()):Selection{
 const last=cairoDate(now),fallback:Selection={brand:"stc",first:addDays(last,-6),last,department:"content",lang:"en"};
 const v=read(store,selectionKey(id));if(!isObject(v))return fallback;
 return {brand:v.brand==="ichem"?"ichem":"stc",first:isDate(v.first)?v.first:fallback.first,last:isDate(v.last)?v.last:fallback.last,department:v.department==="seo"||v.department==="media"||v.department==="all"?v.department:"content",lang:v.lang==="ar"?"ar":"en"};
}
export function normalizeDraft(v:unknown):Draft{
 if(!isObject(v))return blankDraft();
 const allocations:Allocations={};
 if(isObject(v.allocations))for(const [key,row] of Object.entries(v.allocations)){
  if(!isWorkCategory(key)||!isObject(row))continue;
  allocations[key]={published:typeof row.published==="string"?row.published:"",next:typeof row.next==="string"?row.next:"",unused:typeof row.unused==="string"?row.unused:"",...(typeof row.note==="string"?{note:row.note}:{})};
 }
 return {allocations,posts:stringMap(v.posts),notes:typeof v.notes==="string"?v.notes:"",selected:Array.isArray(v.selected)?v.selected.filter((s):s is string=>typeof s==="string"):[]};
}
/** Distinguish a deliberately empty draft from a missing draft, so a cloud backup never overwrites local edits. */
export function readStoredDraft(store:Store|null,id:string,selection:Selection):Draft|null{
 const value=read(store,draftKey(id,selection));return isObject(value)?normalizeDraft(value):null;
}
export function readDraft(store:Store|null,id:string,selection:Selection):Draft{return readStoredDraft(store,id,selection)??blankDraft();}
export const viewKey=(id:string,s:Selection)=>draftKey(id,s)+":view";
export function readView(store:Store|null,id:string,s:Selection):ReportView{
 const v=read(store,viewKey(id,s));if(!isObject(v))return blankView();
 return {preview:v.preview===true,openCategories:Array.isArray(v.openCategories)?v.openCategories.filter((k):k is string=>typeof k==="string"&&isWorkCategory(k)):[],urgentOpen:v.urgentOpen===true,archiveOpen:v.archiveOpen===true,archiveId:typeof v.archiveId==="string"?v.archiveId:null,previewSections:isObject(v.previewSections)?Object.fromEntries(Object.entries(v.previewSections).filter((e):e is [string,boolean]=>typeof e[1]==="boolean")):{},pdfDepartments:normalizePdfDepartments(v.pdfDepartments)};
}
export const saveView=(store:Store|null,id:string,s:Selection,view:ReportView)=>write(store,viewKey(id,s),view);
export const saveSelection=(store:Store|null,id:string,selection:Selection)=>write(store,selectionKey(id),selection);
export const saveDraft=(store:Store|null,id:string,selection:Selection,draft:Draft)=>write(store,draftKey(id,selection),draft);
/** Preserve the original localStorage keys and raw payloads. Each write is also mirrored
 * synchronously in sessionStorage, which survives a reload of the same tab even if the
 * browser subsequently blocks localStorage. A failed primary write is flagged so a stale
 * primary value cannot mask the newer recovery copy. */
export function mirroredDraftStore(primary:Store|null,backup:Store|null):Store|null{
 if(!primary&&!backup)return null;
 const keyFor=(key:string)=>key+":tab-recovery";
 return {
  getItem(key){
   const recovery=read(backup,keyFor(key));
   const mirror=isObject(recovery)&&typeof recovery.value==="string"?recovery:null;
   if(mirror?.primarySaved===false)return mirror.value as string;
   try{const value=primary?.getItem(key);if(value!==null&&value!==undefined){try{
    JSON.parse(value);
    // Mirror existing v1 data upon first read, without rewriting the original key.
    if(!mirror||mirror.value!==value)try{backup?.setItem(keyFor(key),JSON.stringify({value,primarySaved:true}));}catch{}
    return value;
   }catch{if(!mirror)return value;}}}catch{}
   return mirror?mirror.value as string:null;
  },
  setItem(key,value){
   let primarySaved=false,backupSaved=false;
   try{if(primary){primary.setItem(key,value);primarySaved=true;}}catch{}
   try{if(backup){backup.setItem(keyFor(key),JSON.stringify({value,primarySaved}));backupSaved=true;}}catch{if(primarySaved)try{backup?.removeItem?.(keyFor(key));}catch{}}
   if(!primarySaved&&!backupSaved)throw Error("Draft storage unavailable");
  }
 };
}
export function browserDraftStore():Store|null{
 if(typeof window==="undefined")return null;
 let primary:Storage|null=null,backup:Storage|null=null;
 try{primary=window.localStorage;}catch{}
 try{backup=window.sessionStorage;}catch{}
 return mirroredDraftStore(primary,backup);
}
