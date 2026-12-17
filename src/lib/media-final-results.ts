export type FinalStatus="not_submitted"|"pending_review"|"changes_requested"|"approved";
export const finalMetrics=[
 ["final_views","عدد المشاهدات","Views",1000000000,1],
 ["final_calls","عدد الاتصالات","Calls",1000000000,1],
 ["final_followers","عدد المتابعين","Followers",1000000000,1],
 ["final_messages","عدد الرسائل","Messages",1000000000,1],
 ["final_engagement_rate","نسبة التفاعل (%)","Engagement (%)",100,0.01],
] as const;
export type FinalMetricKey=typeof finalMetrics[number][0];
export type FinalResultFields=Partial<Record<FinalMetricKey,number|null>>&{
 final_status?:FinalStatus;final_actual_spend?:number|null;final_notes?:string;
 final_review_note?:string;final_submitted_at?:string|null;final_reviewed_at?:string|null;
};
export type MediaStage="assigned"|"plan_review"|"plan_changes"|"awaiting_results"|"results_review"|"results_changes"|"completed";
export const stageCopy:Record<MediaStage,{ar:string;en:string;tone:"todo"|"pending_review"|"changes_requested"|"approved"}>={
 assigned:{ar:"مستني تفاصيل الحملة",en:"Awaiting campaign plan",tone:"todo"},
 plan_review:{ar:"تفاصيل الحملة بانتظار الاعتماد",en:"Plan awaiting approval",tone:"pending_review"},
 plan_changes:{ar:"مطلوب تعديل تفاصيل الحملة",en:"Plan changes requested",tone:"changes_requested"},
 awaiting_results:{ar:"تم اعتماد التفاصيل — بانتظار النتائج",en:"Plan approved — awaiting results",tone:"todo"},
 results_review:{ar:"النتائج النهائية بانتظار الاعتماد",en:"Final results awaiting approval",tone:"pending_review"},
 results_changes:{ar:"مطلوب تعديل النتائج النهائية",en:"Final results changes requested",tone:"changes_requested"},
 completed:{ar:"تم الاعتماد النهائي",en:"Final results approved",tone:"approved"},
};
export function mediaStage(report?:({status?:string}&FinalResultFields)|null):MediaStage{
 if(!report)return "assigned";
 if(report.status==="pending_review")return "plan_review";
 if(report.status==="changes_requested")return "plan_changes";
 if(report.status!=="approved")return "assigned";
 if(report.final_status==="approved")return "completed";
 if(report.final_status==="pending_review")return "results_review";
 if(report.final_status==="changes_requested")return "results_changes";
 return "awaiting_results";
}
export const stageNeedsWork=(s:MediaStage)=>["assigned","plan_changes","awaiting_results","results_changes"].includes(s);
export const stageNeedsReview=(s:MediaStage)=>s==="plan_review"||s==="results_review";
export const canEnterFinal=(s:MediaStage)=>s==="awaiting_results"||s==="results_changes";
export function optionalMetric(raw:string,max:number,step:number):number|null{
 if(!raw.trim())return null;
 const n=Number(raw);
 if(!Number.isFinite(n)||n<0||n>max||(step===1&&!Number.isInteger(n))||(step!==1&&Math.abs(n*100-Math.round(n*100))>1e-6))throw Error("راجع الأرقام. القيم اختيارية ويجب أن تكون غير سالبة وفي النطاق المسموح.");
 return n;
}
export function metricValue(value:number|null|undefined,rate=false):string|number{
 return value==null?"—":rate?`${value}%`:Number(value);
}
export function finalMetricLines(report:FinalResultFields,lang:"ar"|"en"="ar"){
 return finalMetrics.map(([key,ar,en])=>`${lang==="ar"?ar:en}: ${metricValue(report[key],key==="final_engagement_rate")}`);
}
