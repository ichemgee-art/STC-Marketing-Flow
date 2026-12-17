import {test} from "node:test";
import assert from "node:assert/strict";
import {mediaStage,stageNeedsReview,stageNeedsWork,canEnterFinal,optionalMetric,metricValue} from "../src/lib/media-final-results";
import {makeWeeklyReport,type WeeklySource} from "../src/lib/weekly-report";
import {reportPeriod} from "../src/lib/report-period";
import {buildWeeklyPrintHtml} from "../src/lib/weekly-report-print";
import {buildWeeklyWorkbook,buildDepartmentWorkbook} from "../src/lib/seo-monthly-export";
import {departmentRow} from "../src/lib/report-localization";
import {parseSeoWorkbook} from "../src/lib/seo-workbook";
import {mediaPerformance} from "../src/lib/performance-analytics";
import {MEDIA_REPORT_HEADERS} from "../src/lib/monthly-report-data";

test("initial approval opens the final results step, final approval alone completes the campaign",()=>{
 assert.equal(mediaStage({status:"approved",final_status:"not_submitted"}),"awaiting_results");
 assert.ok(canEnterFinal(mediaStage({status:"approved"})));assert.ok(stageNeedsWork("awaiting_results"));
 assert.ok(stageNeedsReview(mediaStage({status:"approved",final_status:"pending_review"})));
 assert.ok(canEnterFinal(mediaStage({status:"approved",final_status:"changes_requested"})));
 assert.equal(mediaStage({status:"approved",final_status:"approved"}),"completed");
 assert.equal(mediaStage({status:"pending_review",final_status:"approved"}),"plan_review");
 assert.equal(optionalMetric("",100,0.01),null);assert.equal(optionalMetric("0",100,0.01),0);assert.equal(optionalMetric("4.25",100,.01),4.25);assert.throws(()=>optionalMetric("100.1",100,.01));assert.throws(()=>optionalMetric("1.1",1000,1));assert.equal(metricValue(null),"—");assert.equal(metricValue(0),0);
});
const brief={id:"c",profile_id:"p",report_brand:"stc",created_at:"2026-12-12T11:00:00Z",post_url:"https://example.com/ad"};
const result={brief_id:"c",status:"approved",final_status:"approved" as const,daily_budget:100,currency:"EGP",actual_spend:null,final_actual_spend:500,final_views:12345,final_calls:0,final_followers:9,final_messages:null,final_engagement_rate:4.25,final_notes:"<script>note</script>",start_date:"2026-12-12",end_date:"2026-12-15",created_at:"2026-12-12T12:00:00Z",updated_at:"2026-12-16T12:00:00Z"};
const source={briefs:[brief],submissions:[result],tasks:[],events:[],team:[],usage:[],profiles:[],hours:[],seoTargets:[],seoProgress:[]} as WeeklySource;
test("weekly PDF and Excel show distinct metrics, distinguish missing from zero, and escape notes",()=>{
 const report=makeWeeklyReport(source,"stc",reportPeriod("2026-12-11","2026-12-17"),{},"","","media",{},["c"]);
 const final=report.sections.find(s=>s.layout==="media-results")!;assert.deepEqual(final.rows[0].slice(1,7),[12345,0,9,"—","4.25%","Final results approved"]);
 const html=buildWeeklyPrintHtml(report,"ar","https://example.com");assert.match(html,/النتائج النهائية للحملات/);assert.match(html,/عدد المشاهدات/);assert.match(html,/12345/);assert.match(html,/4\.25%/);assert.ok(!html.includes("<script>note</script>"));
 const png=new Uint8Array(24);const parsed=parseSeoWorkbook(Buffer.from(buildWeeklyWorkbook(report,png,"ar")));const sheet=parsed.sheets.find(s=>s.name==="Final results")!;assert.equal(sheet.cells.B5,"12345");assert.equal(sheet.cells.C5,"0");assert.equal(sheet.cells.E5,"—");
});
test("daily report workbook shows the five metrics with localized headings and exact zero",()=>{
 const row=["2026-12-16",brief.post_url,"Goal","","تم الاعتماد النهائي",12345,0,9,"—","4.25%","500 EGP",""];
 assert.equal(departmentRow(row,"media","en")[4],"Final results approved");
 const parsed=parseSeoWorkbook(Buffer.from(buildDepartmentWorkbook([{name:"Ahmed",subtitle:"Media Buying",kind:"media",headers:MEDIA_REPORT_HEADERS,rows:[row]}],[],"en")));
 const cells=parsed.sheets[0].cells;assert.equal(cells.F4,"Views");assert.equal(cells.G5,"0");assert.equal(cells.I5,"—");assert.equal(cells.J5,"4.25%");
});
test("analytics waits for final approval and counts optional results separately",()=>{
 const pending=mediaPerformance([brief],[{...result,final_status:"pending_review"}],"2026-12","p");assert.equal(pending.approved,0);assert.equal(pending.pending,1);assert.deepEqual(pending.results,{});
 const approved=mediaPerformance([brief],[result],"2026-12","p");assert.equal(approved.approved,1);assert.equal(approved.results.Views,12345);assert.equal(approved.results.Calls,0);assert.equal(approved.results.Messages,undefined);assert.equal(approved.spend.EGP.amount,500);
});
