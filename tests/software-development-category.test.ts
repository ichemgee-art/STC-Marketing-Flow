import {test} from "node:test";import assert from "node:assert/strict";
import {cats,weeklyTotals,type WeeklySource} from "../src/lib/weekly-report";
import {reportWord} from "../src/lib/weekly-report-language";
import {reportDetails} from "../src/lib/report-localization";
import {reportPeriod} from "../src/lib/report-period";
test("software tasks keep a separate weekly total and bilingual report label",()=>{
 const category="software_development";const task={id:"software",report_brand:"stc",report_category:category,actual_quantity:2};
 const source={tasks:[task],events:[{task_id:task.id,action:"approved",created_at:"2026-11-29T12:00:00Z",details:{after:task}}],team:[],usage:[],profiles:[],hours:[],briefs:[],submissions:[],seoTargets:[],seoProgress:[]} as WeeklySource;
 assert.deepEqual(weeklyTotals(source,"stc",reportPeriod("2026-11-26","2026-12-02")).rows,[{key:category,label:"Software Development & Maintenance",total:2}]);
 assert.equal(reportWord(cats[category],"ar"),"تطوير وتعديل الأنظمة");
 assert.equal(reportDetails("نوع الشغل: تطوير وتعديل الأنظمة","en"),"Work type: Software Development & Maintenance");
});
