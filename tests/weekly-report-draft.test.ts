import {test} from "node:test";import assert from "node:assert/strict";import {readSelection,saveSelection,readDraft,saveDraft,blankDraft,draftKey,mirroredDraftStore,readStoredDraft,readView,saveView,blankView} from "../src/lib/weekly-report-draft";
function storage(){const data=new Map<string,string>();return {getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);}};}
test("refresh restores selection and all entered values, with account/company/period isolation",()=>{
 const store=storage(),s={...readSelection(store,"manager","2026-11-26T12:00:00Z"),department:"media" as const,lang:"ar" as const};
 const draft={...blankDraft(),allocations:{design:{published:"12",next:"3",unused:"0",note:"Manager note"}},posts:{Facebook:"5"},notes:"Weekly notes",selected:["campaign-1","campaign-2"]};
 assert.equal(saveSelection(store,"manager",s),true);assert.equal(saveDraft(store,"manager",s,draft),true);
 const restored=readSelection(store,"manager");assert.deepEqual(restored,s);assert.deepEqual(readDraft(store,"manager",restored),draft);
 assert.deepEqual(readDraft(store,"another",s),blankDraft());assert.deepEqual(readDraft(store,"manager",{...s,brand:"ichem"}),blankDraft());assert.deepEqual(readDraft(store,"manager",{...s,last:"2026-11-27"}),blankDraft());
 assert.deepEqual(readDraft(store,"manager",{...s,department:"content",lang:"en"}),draft);
 assert.equal(saveDraft(null,"manager",s,draft),false);
 store.setItem(draftKey("manager",s),"broken-json");assert.deepEqual(readDraft(store,"manager",s),blankDraft());
});

test("legacy WhatsApp field is ignored without losing other draft data",()=>{const store=storage(),s=readSelection(store,"manager","2026-12-07T12:00:00Z"),draft={...blankDraft(),notes:"Keep notes",selected:["campaign"]};store.setItem(draftKey("manager",s),JSON.stringify({...draft,whatsapp:"invalid"}));assert.deepEqual(readDraft(store,"manager",s),draft);});

test("existing v1 numbers and notes survive a deployment, reload, storage denial and last-keystroke edits",()=>{
 const local=storage(),tab=storage(),id="nardine",scope=readSelection(local,id,"2026-12-17T12:00:00Z");
 const old={...blankDraft(),allocations:{design:{published:"0",next:"13",unused:"5",note:"ملاحظة قبل التحديث"}},notes:"ملاحظات الإدارة",selected:["ad1","ad2"]};
 assert.ok(saveSelection(local,id,scope));assert.ok(saveDraft(local,id,scope,old));
 const original=local.getItem(draftKey(id,scope)),store=mirroredDraftStore(local,tab);
 assert.deepEqual(readDraft(store,id,readSelection(store,id)),old);
 assert.equal(local.getItem(draftKey(id,scope)),original);
 const blocked={getItem:local.getItem,setItem:()=>{throw Error("blocked");}};
 const next={...old,notes:"آخر حرف قبل Refresh",allocations:{...old.allocations,design:{...old.allocations.design,published:"7"}}};
 assert.ok(saveDraft(mirroredDraftStore(blocked,tab),id,scope,next));
 assert.deepEqual(readDraft(mirroredDraftStore(local,tab),id,scope),next,"stale primary must not override the latest tab copy");
 assert.deepEqual(readDraft(mirroredDraftStore(null,tab),id,scope),next);
 assert.ok(saveDraft(mirroredDraftStore(local,tab),id,scope,{...next,notes:"آخر نسخة"}));
 assert.equal(readDraft(mirroredDraftStore(local,tab),id,scope).notes,"آخر نسخة");
 assert.equal(readStoredDraft(store,"another-manager",scope),null);
 assert.equal(readStoredDraft(store,id,{...scope,brand:"ichem"}),null);
 const unavailable={getItem:()=>{throw Error("blocked");},setItem:()=>{throw Error("blocked");}};
 assert.equal(saveDraft(mirroredDraftStore(unavailable,unavailable),id,scope,next),false);
});
test("open sections, preview, archived report and selection are restored independently of report data",()=>{
 const local=storage(),tab=storage(),id="nardine",scope=readSelection(local,id,"2026-12-17T12:00:00Z");
 const store=mirroredDraftStore(local,tab);
 const selection={...scope,department:"all" as const,lang:"ar" as const};
 const view={...blankView(),preview:true,openCategories:["design","software_development"],urgentOpen:true,archiveOpen:true,archiveId:"saved-report",previewSections:{"all:0:0":false,"all:1:0":true}};
 assert.ok(saveSelection(store,id,selection));assert.ok(saveView(store,id,selection,view));
 const restored=mirroredDraftStore(local,tab);
 assert.deepEqual(readSelection(restored,id),selection);
 assert.deepEqual(readView(restored,id,selection),view);
 assert.deepEqual(readView(restored,id,{...selection,first:"2026-12-01"}),blankView());
 assert.equal(readStoredDraft(restored,id,selection),null,"view actions must not create a blank draft");
 assert.ok(saveDraft(restored,id,selection,blankDraft()));
 assert.deepEqual(readStoredDraft(restored,id,selection),blankDraft(),"deliberately empty draft must be distinguishable from missing");
});

test("PDF selection survives refresh without creating or overwriting the data draft",()=>{
 const local=storage(),scope=readSelection(local,"nardine","2026-12-17T12:00:00Z");
 assert.deepEqual(readView(local,"nardine",scope).pdfDepartments,["content","seo","media"]);
 const draft={...blankDraft(),notes:"Keep notes",allocations:{design:{published:"3",next:"2",unused:"1"}}};
 saveDraft(local,"nardine",scope,draft);
 saveView(local,"nardine",scope,{...blankView(),pdfDepartments:["seo","media"]});
 assert.deepEqual(readView(local,"nardine",scope).pdfDepartments,["seo","media"]);
 assert.deepEqual(readDraft(local,"nardine",scope),draft);
 saveView(local,"nardine",scope,{...blankView(),pdfDepartments:[]});
 assert.deepEqual(readView(local,"nardine",scope).pdfDepartments,[]);
});
