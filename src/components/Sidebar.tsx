import { useEffect, useRef } from "react";
import { CircleHelp, Settings2 } from "lucide-react";
import type { Brand } from "../../shared/types";
import { visibleNavigation, type ViewId } from "../navigation";
import "./Sidebar.css";

export function Sidebar({brand,brandId,current,demo,open,onNavigate,onSwitchBrand,onHelp,onClose}:{brand?:Brand;brandId:string;current:ViewId;demo:boolean;open:boolean;onNavigate:(id:ViewId)=>void;onSwitchBrand:()=>void;onHelp:()=>void;onClose:()=>void}) {
  const sidebar=useRef<HTMLElement>(null);
  useEffect(()=>{
    if(!open)return;
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    const overflow=document.body.style.overflow;document.body.style.overflow="hidden";
    const links=()=>Array.from(sidebar.current?.querySelectorAll<HTMLElement>("a[href],button")||[]);
    links()[0]?.focus();
    const escape=(event:KeyboardEvent)=>{
      if(event.key==="Escape")onClose();
      if(event.key==="Tab"){
        const targets=links(),first=targets[0],last=targets.at(-1);
        if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
      }
    };
    const breakpoint=window.matchMedia("(min-width:960px)");
    const closeDesktop=()=>{if(breakpoint.matches)onClose();};
    window.addEventListener("keydown",escape);breakpoint.addEventListener("change",closeDesktop);
    return()=>{window.removeEventListener("keydown",escape);breakpoint.removeEventListener("change",closeDesktop);document.body.style.overflow=overflow;previous?.focus();};
  },[open,onClose]);
  return <aside ref={sidebar} className={`sidebar ui-sidebar ${open?"sidebar-open":""}`} id="main-sidebar">
    <a className="wordmark" href={`/?view=overview&brandId=${encodeURIComponent(brandId)}`} aria-label="Exter AI home" onClick={event=>{if(!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey){event.preventDefault();onNavigate("overview");}}}><span className="exter-wordmark">EXTER <small>AI</small></span></a>
    <nav aria-label="Main navigation">{visibleNavigation(demo).map(group=><section className="ui-nav-group" key={group.label} aria-label={group.label}><h2>Workspace</h2>{group.items.map(item=>{
      const Icon=item.icon,selected=current===item.id || ["creative","winners","formats","patterns","audience"].includes(current)&&item.id==="creatives";
      const href=new URLSearchParams({view:item.id,brandId,...(demo?{demo:"1"}:{})});
      return <a key={item.id} className={`nav-item ${selected?"active":""}`} href={`/?${href}`} aria-current={selected?"page":undefined} onClick={event=>{if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();onNavigate(item.id);}}><Icon size={18}/><span>{item.label}</span></a>;
    })}</section>)}</nav>
    <div className="sidebar-bottom"><a className={`nav-item ${['settings','data','accuracy','labelling','brands'].includes(current)?'active':''}`} href={`/?view=settings&brandId=${encodeURIComponent(brandId)}${demo?'&demo=1':''}`} onClick={event=>{if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();onNavigate('settings');}}><Settings2 size={18}/><span>Settings</span></a><button className="nav-item" onClick={()=>{onClose();onHelp();}}><CircleHelp size={18}/><span>Help</span></button><small className="clean-sidebar-footer">Exter AI</small></div>
  </aside>;
}
