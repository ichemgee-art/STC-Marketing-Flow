import {test} from "node:test";
import assert from "node:assert/strict";
import {prepareWeeklyPdf,createWeeklyPrintFrame} from "../src/lib/weekly-pdf-flow";
test("PDF does not open or focus any print surface while confirmation is pending",async()=>{
 const calls:string[]=[];let confirm!:(value:boolean)=>void;
 const waiting=new Promise<boolean>(r=>{confirm=r;});
 const run=prepareWeeklyPdf(async()=>{calls.push("refresh");calls.push("confirm");if(!await waiting)throw Error("cancelled");calls.push("ready");return "snapshot";},value=>{calls.push("print:"+value);});
 assert.deepEqual(calls,["refresh","confirm"]);confirm(true);await run;
 assert.deepEqual(calls,["refresh","confirm","ready","print:snapshot"]);
});
test("PDF cancellation or failed validation never creates a print surface",async()=>{
 for(const reason of ["cancelled","invalid allocation","network failure"]){let printed=false;await assert.rejects(prepareWeeklyPdf(async()=>{throw Error(reason);},()=>{printed=true;}),new RegExp(reason));assert.equal(printed,false);}
});
test("PDF without confirmation still prepares the fresh snapshot before printing",async()=>{
 const calls:string[]=[];await prepareWeeklyPdf(async()=>{calls.push("validated");return 42;},payload=>{assert.equal(payload,42);calls.push("print");});assert.deepEqual(calls,["validated","print"]);
});
test("print uses an attached offscreen iframe, not another browser tab",()=>{
 const frame={style:{},title:"",tabIndex:0,setAttribute:()=>{}};
 const appended:unknown[]=[];const doc={createElement:(tag:string)=>{assert.equal(tag,"iframe");return frame;},body:{appendChild:(node:unknown)=>appended.push(node)}} as unknown as Document;
 assert.equal(createWeeklyPrintFrame(doc),frame);assert.deepEqual(appended,[frame]);assert.equal(frame.tabIndex,-1);assert.notEqual((frame.style as Record<string,string>).display,"none");
});
