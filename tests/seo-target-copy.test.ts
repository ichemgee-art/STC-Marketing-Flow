import {test} from "node:test";import assert from "node:assert/strict";
import {otherSeoSlug,sameTarget,targetCopyInsert} from "../src/lib/seo-target-copy";
test("copy keeps the entire target definition but never identity or progress",()=>{
 const t={id:"old",profile_id:"mohamed",month_key:"2026-12",created_by:"old-author",title:"ALT Text",details:"Review images",target_count:null,cadence:"daily",target_unit:"مهمة",done_count:9};
 const copy=targetCopyInsert(t,"sandra","2026-12","manager");
 assert.deepEqual(copy,{title:"ALT Text",details:"Review images",target_count:null,cadence:"daily",target_unit:"مهمة",profile_id:"sandra",month_key:"2026-12",created_by:"manager"});
 assert.equal(otherSeoSlug("sandra"),"mohamed-omar");assert.equal(otherSeoSlug("mohamed-omar"),"sandra");assert.equal(otherSeoSlug("other"),null);
 assert.equal(sameTarget(t,copy),true);assert.equal(sameTarget(t,{...copy,target_count:5}),false);assert.equal(sameTarget(t,{...copy,cadence:"monthly"}),false);
});
