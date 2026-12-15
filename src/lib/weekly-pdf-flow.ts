/** Never open/focus a print surface until data preparation and confirmation resolve.
 * Rejected or cancelled preparation must leave the user in the current tab. */
export async function prepareWeeklyPdf<T>(prepare:()=>Promise<T>,print:(payload:T)=>void|Promise<void>){
 const payload=await prepare();
 await print(payload);
}
/** Same-origin offscreen frame; not display:none, which may produce a blank print. */
export function createWeeklyPrintFrame(doc:Document):HTMLIFrameElement{
 const frame=doc.createElement("iframe");
 frame.title="Weekly report print";
 frame.setAttribute("aria-hidden","true");
 frame.tabIndex=-1;
 Object.assign(frame.style,{position:"fixed",left:"-10000px",top:"0",width:"794px",height:"1123px",border:"0",pointerEvents:"none"});
 doc.body.appendChild(frame);
 return frame;
}
