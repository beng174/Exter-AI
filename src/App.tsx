import {WorkspaceStatus} from "./components/ui/WorkspaceStatus";
import {SettingsWorkspace} from "./components/workspace/SettingsWorkspace";
import {DateControl} from "./components/ui/DateControl";
import {navigateHref} from "./navigation";
import {TerritoriesPage} from "./components/decision/TerritoriesPage";
import {DecisionPresentation} from "./components/decision/Presentation";
import {OrganicPage} from './components/workspace/OrganicPage';
import { SAMPLE_BRAND_ID, isSampleId } from "../shared/sample/identity";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, Check, ChevronRight, CircleHelp, Globe2, LoaderCircle, Menu, MessageSquareText, Plus, Search, X } from "lucide-react";
import type { Brand, Category, Page } from "../shared/types";
import { canonicaliseLocation, navigateTo, followWorkspaceLink, NAVIGATION_EVENT, resolveNavigation, navigation, type ViewId } from "./navigation";
import {workspaceBrands,preferredWorkspace} from "./lib/workspace-brands";
import { api } from "./lib/api";
import { Sidebar } from "./components/Sidebar";
import { PageHeader, PageHeaderContext } from "./components/ui/PageHeader";
import { ResearchWorkspace, REBUILT_RESEARCH_VIEWS } from "./components/research/ResearchWorkspace";
import { CreativeBrowserPage } from "./components/creatives/CreativeBrowserPage";
import { ActionWorkspace, ACTION_VIEWS } from "./components/workspace/ActionWorkspace";

import { BrandDemoReport } from "./components/BrandDemoReport";
import { BrandLogo } from "./components/BrandLogo";
import { BrandIdentityProvider, BrandMark, BrandName } from "./components/ui/BrandIdentity";
import "./shell.css";
import "./reference.css";
import "./alignment.css";
import "./clean.css";
import "./layout-safety.css";

function BrandModal({
  brands,
  current,
  onClose,
  onSelect,
  onCreated,
}: {
  brands: Brand[];
  current: string;
  onClose: () => void;
  onSelect: (b: Brand) => void;
  onCreated: (b: Brand) => void;
}) {
  const [name, setName] = useState(""),
    [domain, setDomain] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      onCreated(
        (await api<{brand:Brand}>("/api/onboarding/start", {name:name.trim(),website:domain.trim()})).brand,
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="modal brand-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Brand workspace"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          className="icon-button modal-close"
          onClick={onClose}
          aria-label="Close workspace selection"
        >
          <X size={19} />
        </button>
        <span className="eyebrow">YOUR WORKSPACES</span>
        <h2>A new perspective starts here.</h2>
        <p>Choose a brand or start automatic setup.</p>
        <div className="brand-options" data-layout-scroll="y" role="region" aria-label="Workspaces" tabIndex={0}>
          {brands.map((b) => (
            <button key={b.id} title={b.category} onClick={() => onSelect(b)}>
              <BrandMark name={b.name} size={32} nameBeside/>
              <span>
                <strong>{b.name}</strong>

              </span>
              {b.mode==="demo"&&<small>Sample</small>}{b.id === current ? (
                <Check size={17} />
              ) : (
                <ChevronRight size={17} />
              )}
            </button>
          ))}
        </div>
        <form onSubmit={create}><fieldset disabled={brands.some(brand=>brand.mode==="demo")} style={{border:0,padding:0,margin:0,display:"contents"}}>
          <h3>Add your own brand</h3>
          <div className="form-row">
            <label>
              Brand name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Your brand"
                required
                maxLength={80}
              />
            </label>
            <label>
              Website
              <input
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder="yourbrand.com"
                required
                maxLength={180}
              />
            </label>
          </div>
          <p className="form-hint">Exter reads your website, finds matching Pages and competitors, then collects and tags ads. Paid steps use your existing budgets. Costs and progress appear in Brand research.</p>
          {error && (
            <p className="error-text" role="alert">
              {error}
            </p>
          )}
          <button
            className="button primary"
            type="submit"
            disabled={busy || !name.trim() || !domain.trim()}
          >
            {busy ? (
              <LoaderCircle className="spin" size={16} />
            ) : (
              <Plus size={16} />
            )}{" "}
            Start automatic setup
          </button>
        </fieldset></form>
      </section>
    </div>
  );
}

function WorkspaceApp() {
  const [route,setRoute]=useState(()=>resolveNavigation(window.location.href));
  const [brandId,setBrandId]=useState(()=>new URLSearchParams(window.location.search).get("demo")==="1"?(isSampleId(new URLSearchParams(window.location.search).get("brandId"))?new URLSearchParams(window.location.search).get("brandId")!:SAMPLE_BRAND_ID):(new URLSearchParams(window.location.search).get("brandId")||localStorage.getItem("exter-brand")||"valentte"));
  const [brandRevision,setBrandRevision]=useState(0),[brandBusy,setBrandBusy]=useState(false);
  const [brands,setBrands]=useState<Brand[]>([]),[brandOpen,setBrandOpen]=useState(false),[menuOpen,setMenuOpen]=useState(false),[helpOpen,setHelpOpen]=useState(false),[error,setError]=useState("");
  const demoEnabled=route.url.searchParams.get("demo")==="1",brand=brands.find(item=>item.id===brandId);
  const page=route.screen,current=navigation.find(item=>item.id===route.id)!;
  useEffect(()=>{document.addEventListener("click",followWorkspaceLink);return()=>document.removeEventListener("click",followWorkspaceLink);},[]);
  useEffect(()=>{const sync=()=>{const next=canonicaliseLocation();setRoute(next);if(next.brandId)setBrandId(next.brandId);setMenuOpen(false);};sync();window.addEventListener("popstate",sync);window.addEventListener(NAVIGATION_EVENT,sync);return()=>{window.removeEventListener("popstate",sync);window.removeEventListener(NAVIGATION_EVENT,sync);};},[]);
  useEffect(()=>{let active=true;setBrandBusy(true);
    api<unknown>("/api/brands").then(value=>{if(!active)return;const result=workspaceBrands(value,demoEnabled);setBrands(result.brands);setError(result.unavailable?"Some brand details are unavailable.":"");const preferred=preferredWorkspace(result.brands,brandId);if(preferred)setBrandId(preferred.id);}).catch(()=>{if(active)setError("Brand list is unavailable. Your current page is still available.");}).finally(()=>{if(active)setBrandBusy(false);});
    return()=>{active=false;};
  },[demoEnabled,brandRevision]);
  useEffect(()=>{const update=()=>setBrandRevision(value=>value+1);window.addEventListener("exter:onboarding-updated",update);return()=>window.removeEventListener("exter:onboarding-updated",update);},[]);
  useEffect(()=>{if(!isSampleId(brandId))localStorage.setItem("exter-brand",brandId);const url=new URL(window.location.href);if(url.searchParams.get("brandId")!==brandId){url.searchParams.set("brandId",brandId);window.history.replaceState({},"",url);setRoute(resolveNavigation(url.href));}},[brandId]);
  useEffect(()=>{const key=(event:KeyboardEvent)=>{if(event.key==="Escape"){setBrandOpen(false);setHelpOpen(false);setMenuOpen(false);}};window.addEventListener("keydown",key);return()=>window.removeEventListener("keydown",key);},[]);
  const modalIsOpen=brandOpen||helpOpen;
  useEffect(()=>{if(!modalIsOpen)return;const previous=document.activeElement as HTMLElement|null,dialog=document.querySelector<HTMLElement>('[role="dialog"]');if(!dialog)return;const targets=()=>Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input,select,textarea,[tabindex="0"]')).filter(el=>el.getClientRects().length);targets()[0]?.focus();const trap=(event:KeyboardEvent)=>{if(event.key!=="Tab")return;const list=targets(),first=list[0],last=list.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}};document.addEventListener("keydown",trap);return()=>{document.removeEventListener("keydown",trap);previous?.focus();};},[modalIsOpen]);
  useEffect(()=>{const id=window.location.hash.slice(1);if(!id)return;const timer=window.setTimeout(()=>document.getElementById(id)?.scrollIntoView({block:"start"}),300);return()=>window.clearTimeout(timer);},[route.id,brandId,route.url.hash]);
  function navigate(id:ViewId){navigateTo(id,brandId);window.scrollTo(0,0);}
  useEffect(()=>{
    if(!demoEnabled)return;
    const keepSample=(event:MouseEvent)=>{const target=event.target instanceof Element?event.target.closest<HTMLAnchorElement>('a[href]'):null;if(!target)return;const url=new URL(target.href,window.location.origin);if(url.origin===window.location.origin && url.pathname==="/"){url.searchParams.set("demo","1");target.href=url.href;}};
    const scopeLinks=()=>document.querySelectorAll<HTMLAnchorElement>('a[href]').forEach(link=>{const url=new URL(link.href,window.location.origin);if(url.origin===window.location.origin&&url.pathname==="/"&&url.searchParams.get("demo")!=="1"){url.searchParams.set("demo","1");link.href=url.href;}});
    scopeLinks();const observer=new MutationObserver(scopeLinks);observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["href"]});
    document.addEventListener("click",keepSample,true);return()=>{observer.disconnect();document.removeEventListener("click",keepSample,true);};
  },[demoEnabled]);
  function select(b:Brand){navigateTo("overview",b.id);setBrandOpen(false);}
  const isSettings=['settings','data','accuracy','labelling','brands'].includes(route.id);
  const filterChange=(patch:Record<string,string>)=>{const url=new URL(window.location.href);url.searchParams.delete('offset');for(const [key,value]of Object.entries(patch)){if(value&&value!=='all')url.searchParams.set(key,value);else url.searchParams.delete(key);}navigateHref(url);};
  const controls=<><button className="clean-brand-switch" onClick={()=>setBrandOpen(true)} aria-label="Switch brand"><BrandMark name={brand?.name||'Workspace'} size={32} nameBeside/><span>{brand?.name||'Choose brand'}{brand?.mode==='demo'&&<small>Sample</small>}</span><ChevronRight size={14}/></button><DateControl from={route.url.searchParams.get('from')} to={route.url.searchParams.get('to')} label="Date range" onChange={filterChange}/><label className="clean-platform">Platform<select aria-label="Platform" value={route.url.searchParams.get('platform')||'all'} onChange={e=>filterChange({platform:e.target.value})}><option value="all">{["overview","competitors","formats","patterns","winners","briefs","audience"].includes(route.id)?"Auto platform":"All platforms"}</option><option value="Meta">Meta</option><option value="TikTok">TikTok</option></select></label></>;
  const status=<WorkspaceStatus key={brandId} workspace={brandId} sample={demoEnabled}/>;
  return <BrandIdentityProvider brands={brands} brandId={brandId}><div className="app-shell reference-shell">
    <Sidebar brand={brand} brandId={brandId} current={route.id} demo={demoEnabled} open={menuOpen} onNavigate={navigate} onSwitchBrand={()=>setBrandOpen(true)} onHelp={()=>setHelpOpen(true)} onClose={()=>setMenuOpen(false)}/>
    {menuOpen&&<button className="ui-mobile-scrim" aria-label="Close navigation" onClick={()=>setMenuOpen(false)}/>}
    <div className="main-shell"><button className="icon-button mobile-menu clean-mobile-menu" aria-label="Toggle navigation" aria-expanded={menuOpen} aria-controls="main-sidebar" onClick={()=>setMenuOpen(!menuOpen)}><Menu size={21}/></button>
      <DecisionPresentation view={route.id} workspace={brandId} sample={demoEnabled}><PageHeaderContext.Provider value={{demo:demoEnabled,controls,status,title:isSettings?'Settings':route.id==='overview'?'Overview':route.id==='tiktok'?'TikTok':undefined}}><main className="reference-ui clean-ui" data-screen={route.id}>
      {error&&<div className="workspace-status-banner" role="alert"><span>{error}</span><button className="button secondary" aria-label="Retry brand list" disabled={brandBusy} onClick={()=>setBrandRevision(value=>value+1)}>{brandBusy?"Retrying…":"Retry"}</button></div>}
      {isSettings?<SettingsWorkspace key={brandId} brandId={brandId} brand={brand} brands={brands} route={route} sample={demoEnabled} onManageBrands={()=>setBrandOpen(true)}/>:route.id==="territories"?<TerritoriesPage key={brandId} workspaceId={brandId} sample={demoEnabled}/>:route.id==="tiktok"?<OrganicPage key={brandId} workspaceId={brandId} sample={demoEnabled}/>: (REBUILT_RESEARCH_VIEWS as readonly string[]).includes(route.id)?<ResearchWorkspace key={brandId} brandId={brandId} brands={brands} route={route} onManageBrands={()=>setBrandOpen(true)}/>:route.id==="creatives"||route.id==="creative"?<CreativeBrowserPage key={brandId} brandId={brandId} route={route} refresh={0}/>:ACTION_VIEWS.includes(route.id)?<ActionWorkspace key={brandId} brandId={brandId} brand={brand} route={route}/>:page==="demo"&&demoEnabled?<ActionWorkspace key={brandId} brandId={brandId} brand={brand} route={{...route,id:"reports",screen:"reports"}}/>:page==="demo"?<BrandDemoReport brandId={brandId}/>:null}
      <footer className="main-footer"><span className="footer-logo">Exter AI</span><details className="workspace-data-note" id="about-data"><summary><CircleHelp size={14}/> About this data</summary><p>{demoEnabled?'Fictional sample data. Actions are read-only.':'Public ad activity does not establish sales.'}</p><div id="screen-caveats"/><a href={`/?view=settings&section=data&brandId=${brandId}`}>Data status</a></details></footer>
      </main></PageHeaderContext.Provider></DecisionPresentation>
    </div>
    {brandOpen&&<BrandModal brands={brands} current={brandId} onClose={()=>setBrandOpen(false)} onSelect={select} onCreated={b=>{setBrands(list=>[...list.filter(item=>item.id!==b.id),b]);select(b);}}/>}
    {helpOpen&&<div className="modal-backdrop" onClick={()=>setHelpOpen(false)}><section className="modal help-modal" role="dialog" aria-modal="true" aria-label="Getting started" onClick={event=>event.stopPropagation()}><button className="modal-close icon-button" aria-label="Close help" onClick={()=>setHelpOpen(false)}><X size={20}/></button><h2>Getting started</h2><p>Choose your brand, review its saved sources and open any creative to inspect its evidence.</p><button className="button primary" onClick={()=>{setHelpOpen(false);navigate("data");}}>Explore data sources</button></section></div>}
  </div></BrandIdentityProvider>;
}

export default function App() {
  const match = /^\/demo\/([^/]+)\/?$/.exec(window.location.pathname);
  if (match) {
    let brandId: string;
    try { brandId = decodeURIComponent(match[1]); } catch { return <main>Invalid brand report link.</main>; }
    return <main className="client-demo-shell"><div className="client-demo-wordmark"><BrandLogo /></div><BrandDemoReport brandId={brandId} /></main>;
  }
  return <WorkspaceApp />;
}
