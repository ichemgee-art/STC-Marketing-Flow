export type TargetDefinition={title:string;details:string;target_count:number|null;cadence:string;target_unit?:string|null};
export function otherSeoSlug(slug:string){return slug==="sandra"?"mohamed-omar":slug==="mohamed-omar"?"sandra":null;}
export function targetDefinition(t:TargetDefinition){
 return {title:t.title.trim(),details:t.details.trim(),target_count:t.target_count,cadence:t.cadence,target_unit:t.target_unit||"مهمة"};
}
export function sameTarget(a:TargetDefinition,b:TargetDefinition){
 const x=targetDefinition(a),y=targetDefinition(b);
 return x.title.toLowerCase()===y.title.toLowerCase()&&x.details===y.details&&x.target_count===y.target_count&&x.cadence===y.cadence;
}
export function targetCopyInsert(t:TargetDefinition,profileId:string,monthKey:string,managerId:string){
 return {...targetDefinition(t),profile_id:profileId,month_key:monthKey,created_by:managerId};
}
