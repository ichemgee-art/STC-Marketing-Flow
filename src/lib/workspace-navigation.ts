import type {FlowView} from "./flow-location";
export type WorkspaceAccess={manager:boolean;seo:string|null;media:boolean;storage:boolean;seoSlugs:readonly string[]};
export function resolveWorkspaceView(request:FlowView,a:WorkspaceAccess,person?:string|null):FlowView{
 const own=a.seo?"seo":a.media?"media":"home";
 if(request==="storage")return a.storage?"storage":own;
 if(request==="seo")return (a.manager&&!!person&&a.seoSlugs.includes(person)||!a.manager&&!!a.seo)?"seo":own;
 if(request==="media")return a.manager||a.media?"media":own;
 if(["reviews","accounts","weekly"].includes(request))return a.manager?request:own;
 if(["home","tasks","alerts"].includes(request)&&!a.manager&&(a.seo||a.media))return own;
 return request;
}
