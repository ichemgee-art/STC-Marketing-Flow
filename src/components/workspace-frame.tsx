"use client";
import {useEffect,useRef,useState,type ReactNode} from "react";
import {LayoutDashboard,ListTodo,BellRing,ClipboardCheck,ChartNoAxesCombined,FileText,HardDrive,UsersRound,Search,Megaphone,LogOut,Menu,X,PanelRightClose} from "lucide-react";
import type {LucideIcon} from "lucide-react";
import BrandLockup from "./brand-lockup";
import FlowBrand from "./flow-brand";
import type {Member} from "@/lib/domain";
import type {FlowView} from "@/lib/flow-location";
import "./workspace-frame.css";
export type NavItem={id:string;label:string;icon:LucideIcon;view:FlowView;person?:string;count?:number};
export type NavGroup={title:string;items:NavItem[]};
export function makeWorkspaceNav({manager,ownSeo,ownMedia,seo,storage,reviewCount,unread}:{manager:boolean;ownSeo:string|null;ownMedia:boolean;seo:{slug:string;brand:string}[];storage:boolean;reviewCount:number;unread:number}):NavGroup[]{
 const main:NavItem[]=!manager&&(ownSeo||ownMedia)?[ownSeo?{id:"seo:"+ownSeo,label:"مساحة SEO",icon:Search,view:"seo",person:ownSeo}:{id:"media",label:"الحملات الإعلانية",icon:Megaphone,view:"media"}]:[{id:"home",label:"الرئيسية",icon:LayoutDashboard,view:"home"},{id:"tasks",label:"التاسكات",icon:ListTodo,view:"tasks"},{id:"alerts",label:"التنبيهات",icon:BellRing,view:"alerts",count:unread}];
 if(manager)main.push({id:"reviews",label:"المراجعات",icon:ClipboardCheck,view:"reviews",count:reviewCount});
 const groups:NavGroup[]=[{title:"مساحة العمل",items:main}];
 if(manager)groups.push({title:"الأقسام",items:[...seo.map(p=>({id:"seo:"+p.slug,label:"SEO · "+p.brand,icon:Search,view:"seo" as const,person:p.slug})),{id:"media",label:"الإعلانات",icon:Megaphone,view:"media"}]});
 groups.push({title:"المتابعة والتقارير",items:[{id:"analytics",label:"تحليل الأداء",icon:ChartNoAxesCombined,view:"analytics"},{id:"reports",label:"التقارير والتصدير",icon:FileText,view:"reports"},...(manager?[{id:"weekly",label:"التقارير الرسمية",icon:FileText,view:"weekly" as const},{id:"accounts",label:"الحسابات المتصلة",icon:UsersRound,view:"accounts" as const}]:[]),...(storage?[{id:"storage",label:"التخزين والملفات",icon:HardDrive,view:"storage" as const}]:[])]});
 return groups;
}
export default function WorkspaceFrame({member,groups,active,title,onNavigate,onLogout,children}:{member:Member;groups:NavGroup[];active:string;title:string;onNavigate:(item:NavItem)=>void;onLogout:()=>void;children:ReactNode}){
 const [mobileOpen,setMobileOpen]=useState(false),[collapsed,setCollapsed]=useState(false);
 const menu=useRef<HTMLButtonElement|null>(null),first=useRef<HTMLButtonElement|null>(null);
 useEffect(()=>{setMobileOpen(false);},[active,member.id]);
 useEffect(()=>{if(!mobileOpen)return;const media=window.matchMedia("(min-width:821px)");const close=()=>{if(media.matches)setMobileOpen(false);};media.addEventListener("change",close);return()=>media.removeEventListener("change",close);},[mobileOpen]);
 useEffect(()=>{if(!mobileOpen)return;first.current?.focus();const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){setMobileOpen(false);menu.current?.focus();}};document.addEventListener("keydown",key);return()=>document.removeEventListener("keydown",key);},[mobileOpen]);
 const role=member.role==="manager"?"الإدارة":member.shared_team?"حساب التيم المشترك":"عضو الفريق";
 return <div className={"wf-shell"+(collapsed?" wf-collapsed":"")}>
  <div className="wf-mobile"><button type="button" ref={menu} className="wf-mobile-menu" aria-expanded={mobileOpen} aria-controls="wf-navigation" aria-label="فتح قائمة التنقل" onClick={()=>setMobileOpen(v=>!v)}><Menu size={22}/></button><FlowBrand surface="dark" iconOnly/><span className="wf-mobile-title">{title}</span><BrandLockup size="compact"/></div>
  {mobileOpen&&<button type="button" className="wf-backdrop" aria-label="إغلاق قائمة التنقل" onClick={()=>{setMobileOpen(false);menu.current?.focus();}}/>}
  <aside id="wf-navigation" className={"wf-sidebar"+(mobileOpen?" wf-mobile-open":"")} aria-label="التنقل الرئيسي">
   <div className="wf-brand"><FlowBrand surface="dark"/><BrandLockup size="compact"/><button type="button" className="wf-mobile-close" aria-label="إغلاق قائمة التنقل" onClick={()=>{setMobileOpen(false);menu.current?.focus();}}><X size={20}/></button></div>
   <button type="button" className="wf-collapse" aria-label={collapsed?"توسيع القائمة":"تصغير القائمة"} title={collapsed?"توسيع القائمة":"تصغير القائمة"} onClick={()=>setCollapsed(v=>!v)}><PanelRightClose size={18}/><span>تصغير القائمة</span></button>
   <nav className="wf-nav">{groups.map((g,i)=><div className="wf-nav-group" key={g.title}><h2>{g.title}</h2>{g.items.map((item,j)=>{const Icon=item.icon;return <button ref={i===0&&j===0?first:undefined} type="button" key={item.id} className={"wf-nav-item"+(active===item.id?" is-active":"")} title={item.label} aria-label={item.label} aria-current={active===item.id?"page":undefined} onClick={()=>{setMobileOpen(false);onNavigate(item);}}><Icon size={19}/><span className="wf-nav-label">{item.label}</span>{!!item.count&&<bdi className="wf-count">{item.count}</bdi>}</button>;})}</div>)}</nav>
   <footer className="wf-side-footer"><div className="wf-user"><span className="wf-avatar">{member.display_name.charAt(0).toUpperCase()}</span><div><b data-no-translate>{member.display_name}</b><small>{role}</small></div></div><button type="button" className="wf-logout" aria-label="تسجيل خروج" title="تسجيل خروج" onClick={onLogout}><LogOut size={18}/><span>تسجيل خروج</span></button></footer>
  </aside><div className="wf-content" inert={mobileOpen}>{children}</div></div>;
}
