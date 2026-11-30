export type PresenceRow={member_id:string;last_seen:string;online:boolean};
export type PresenceState="loading"|"ready"|"error";
export function accountState(row:PresenceRow|undefined,state:PresenceState){if(state!=="ready")return "unknown";return row?.online?"online":"offline";}
export function onlineCount(ids:readonly string[],rows:readonly PresenceRow[],state:PresenceState){if(state!=="ready")return null;const active=new Set(rows.filter(r=>r.online).map(r=>r.member_id));return ids.filter(id=>active.has(id)).length;}
export function usageRatio(used:number|null,limit:number){if(used===null||!Number.isFinite(used)||used<0||limit<=0)return null;return {percent:used/limit*100,remaining:Math.max(0,limit-used)};}
