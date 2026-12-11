import {CompetitorManager} from './CompetitorManager';
import {useEffect,useState,useRef} from "react";
import type {OnboardingView} from "../../../shared/onboarding/types";
import {api} from "../../lib/api";
import {invalidateWorkspaceReads} from "../../lib/read-cache";
import {BrandName,BrandMark} from "../ui/BrandIdentity";
import {SectionCard,DataLabel,StatusChip} from "../ui";
import {ukDate} from "../../../shared/creative-presentation";
import "./OnboardingProgress.css";
const statusNames:Record<string,string>={queued:"Queued",running:"In progress",complete:"Complete",needs_review:"Needs attention",paused:"Needs attention",uncertain:"Needs attention",failed:"Needs attention"};
const money=(value:number|null)=>value===null?"\u2013":value===0?"£0":value<.01?`£${value.toFixed(4)}`:`£${value.toFixed(2)}`;
function PageName({workspaceId,pageId,name}:{workspaceId:string;pageId:string;name:string}){
 const [image,setImage]=useState<string|null>(null);
 useEffect(()=>{let active=true,objectUrl:string|null=null;const controller=new AbortController();fetch(`/api/brands/${encodeURIComponent(workspaceId)}/onboarding/page-picture`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pageId}),signal:controller.signal}).then(async response=>{if(response.status===200&&response.headers.get('content-type')?.startsWith('image/png')){const blob=await response.blob();if(active){objectUrl=URL.createObjectURL(blob);setImage(objectUrl);}}}).catch(()=>{});return()=>{active=false;controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};},[workspaceId,pageId]);
 return <span className="brand-name">{image?<img className="onboarding-page-logo" src={image} alt=""/>:<BrandMark name={name} size={20} nameBeside/>}<span>{name}</span></span>;
}
export function OnboardingProgress({workspaceId,sample=false,includeCompetitors=true,activeOnly=false}:{workspaceId:string;sample?:boolean;includeCompetitors?:boolean;activeOnly?:boolean}){
 const [data,setData]=useState<OnboardingView|null>(null),[failed,setFailed]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[pollVersion,setPollVersion]=useState(0),[swap,setSwap]=useState<Record<string,string>>({});
 const url=`/api/brands/${encodeURIComponent(workspaceId)}/onboarding`;
 const refresh=async()=>{const value=await api<OnboardingView|null>(url);setData(value);setFailed(false);return value;};
 useEffect(()=>{
  if(sample||!workspaceId)return;
  let active=true,previous='';let timer:ReturnType<typeof setTimeout>|undefined;
  const read=async()=>{
   let delay=10000;
   try{
    const value=await api<OnboardingView|null>(url);if(!active)return;setData(value);setFailed(false);
    const signature=JSON.stringify([value?.totals,value?.understanding?.categories,value?.confirmedPages.map(p=>p.pageId),value?.competitors.filter(c=>['automatic','confirmed'].includes(c.state)).map(c=>c.domain)]);
    if(previous&&previous!==signature){invalidateWorkspaceReads();window.dispatchEvent(new Event('exter:brand-identities'));window.dispatchEvent(new Event('exter:onboarding-updated'));}previous=signature;
    delay=value&&['queued','running','paused'].includes(value.status)?10000:60000;
   }catch{if(active)setFailed(true);}
   if(active)timer=setTimeout(read,delay);
  };
  void read();return()=>{active=false;clearTimeout(timer);};
 },[url,sample,workspaceId,pollVersion]);
 async function action(path:string,body:unknown){setBusy(true);setMessage('');try{await api(`/api/brands/${encodeURIComponent(workspaceId)}/onboarding/${path}`,body);await refresh();setPollVersion(value=>value+1);invalidateWorkspaceReads();window.dispatchEvent(new Event('exter:brand-identities'));window.dispatchEvent(new Event('exter:onboarding-updated'));}catch{setMessage('That change could not finish. Refresh and retry.');}finally{setBusy(false);}}
 if(sample||activeOnly&&(!data||data.status==='complete'))return null;if(!data)return includeCompetitors?<CompetitorManager workspaceId={workspaceId}/>:null;
 const current=data.competitors.filter(c=>['automatic','confirmed'].includes(c.state)),suggested=data.competitors.filter(c=>['needs_review','suggested'].includes(c.state));
 return <div className="onboarding-progress" id="brand-setup"><SectionCard title={data.kind==='monthly'?'Monthly competitor review':'Brand setup'} basisLegend={false} actions={<StatusChip status={statusNames[data.status]||'In progress'}/>}>
 {failed&&<p role="status">Progress could not refresh. Earlier details are still shown.</p>}{data.error&&<p role="status">{data.error} <a href={`/?view=data&brandId=${encodeURIComponent(workspaceId)}#monthly-budgets`}>Review Data sources</a></p>}
 <SetupSteps steps={data.steps} busy={busy} onRetry={()=>void api(`/api/brands/${encodeURIComponent(workspaceId)}/competitors/discover`,{}).then(refresh)}/>
 <details className="onboarding-extra"><summary>Setup details and Page choices</summary>
 <p className="onboarding-coverage">{data.totals.ads.toLocaleString('en-GB')} ads · {data.totals.mediaPercent===null?'Preview coverage pending':`${data.totals.mediaPercent.toFixed(1)}% with a preview`} · {data.totals.taggedPercent===null?'Tagging pending':`${data.totals.taggedPercent.toFixed(1)}% tagged`} <DataLabel basis="Observed"/></p>
 {data.understanding&&<details className="onboarding-understanding"><summary>What Exter learned about this brand</summary><dl><div><dt>Website categories <DataLabel basis="Modelled"/></dt><dd>{data.understanding.categories.join(', ')}</dd></div><div><dt>Discovery keywords <DataLabel basis="Modelled"/></dt><dd>{data.understanding.keywords.join(', ')}</dd></div>{data.priceRange&&<div><dt>Product prices <DataLabel basis="Observed"/></dt><dd>£{data.priceRange.min.toFixed(2)} to £{data.priceRange.max.toFixed(2)} · {data.priceRange.products} prices found</dd></div>}{data.understanding.audience&&<div><dt>Audience <DataLabel basis="Modelled"/></dt><dd>{data.understanding.audience}</dd></div>}<div><dt>UK presence <DataLabel basis={data.confirmedPages.some(page=>page.ukAds>0)?"Observed":"Modelled"}/></dt><dd>{data.confirmedPages.some(page=>page.ukAds>0)?'UK ads found':data.understanding.ukPresence==='yes'?'UK presence found':data.understanding.ukPresence==='no'?'No UK presence found':'Needs checking'}{data.understanding.ukReasons.length>0&&` · ${data.understanding.ukReasons.join('. ')}`}</dd></div></dl>{data.understanding.claims.length>0&&<h4>Key claims <DataLabel basis="Modelled"/></h4>}{data.understanding.claims.map((claim,i)=><blockquote key={i}>{claim.text}<p>“{claim.quote}” <a href={data.sources[claim.source]?.url} target="_blank" rel="noreferrer">Website source</a></p></blockquote>)}</details>}
 {(data.confirmedPages.length>0||Boolean(data.manualPages?.length))&&<div className="onboarding-page-list"><h3>Confirmed Pages</h3>{data.confirmedPages.map(page=><div key={page.pageId}><strong><PageName workspaceId={workspaceId} pageId={page.pageId} name={page.name}/></strong><small>Page {page.pageId} · {page.ukAds.toLocaleString('en-GB')} UK ads found</small></div>)}{data.manualPages?.map(id=><div key={id}><strong><PageName workspaceId={workspaceId} pageId={id} name={`Manual Page ${id}`}/></strong><a href={`https://www.facebook.com/ads/library/?view_all_page_id=${id}`} target="_blank" rel="noreferrer">Open in Ad Library</a></div>)}</div>}
 {data.pages.length>0&&<div className="onboarding-review"><h3>Needs one click</h3><p>Choose the Pages that belong to this brand.</p>{data.pages.map(page=><article key={page.pageId}><strong><PageName workspaceId={workspaceId} pageId={page.pageId} name={page.name}/></strong><p>{page.reasons.join(' · ')}</p><span>{page.confidence}% match confidence <DataLabel basis="Estimated"/></span><a href={`https://www.facebook.com/ads/library/?view_all_page_id=${page.pageId}`} target="_blank" rel="noreferrer">View Page ads</a><button className="button secondary" disabled={busy} onClick={()=>void action('confirm-page',{pageId:page.pageId})}>Confirm Page</button></article>)}</div>}
 {current.length>0&&<div className="onboarding-competitors"><h3>Your competitors</h3>{current.map(choice=><article key={choice.domain}><BrandName name={choice.name} size={20}/><p>{choice.reasons.join(' · ')}</p><span>{choice.confidence}% match confidence <DataLabel basis="Estimated"/></span><button className="button secondary" disabled={busy} onClick={()=>void action('competitor',{domain:choice.domain,action:'remove'})}>Remove</button></article>)}</div>}
 {suggested.length>0&&<details className="onboarding-competitors" open={data.kind==='monthly'}><summary>Suggested competitors ({suggested.length})</summary>{suggested.map(choice=><article key={choice.domain}><BrandName name={choice.name} size={20}/><p>{choice.reasons.join(' · ')}</p><span>{choice.confidence}% match confidence <DataLabel basis="Estimated"/></span><div className="onboarding-choice-actions"><button className="button secondary" disabled={busy} onClick={()=>void action('competitor',{domain:choice.domain,action:'add'})}>Add competitor</button>{current.length>0&&<><label>Replace<select aria-label={`Replace competitor for ${choice.name}`} value={swap[choice.domain]||''} onChange={e=>setSwap(value=>({...value,[choice.domain]:e.target.value}))}><option value="">Choose competitor</option>{current.map(row=><option key={row.domain} value={row.domain}>{row.name}</option>)}</select></label><button className="button secondary" disabled={busy||!swap[choice.domain]} onClick={()=>void action('competitor',{domain:choice.domain,action:'swap',swapDomain:swap[choice.domain]})}>Swap</button></>}</div></article>)}</details>}
 </details><div className="onboarding-actions">{data.steps.some(step=>['failed','paused'].includes(step.status))&&<button className="button secondary" disabled={busy} onClick={()=>void api(`/api/brands/${encodeURIComponent(workspaceId)}/competitors/discover`,{}).then(refresh)}>Retry discovery</button>}{data.status==='paused'&&<button className="button secondary" disabled={busy} onClick={()=>void action('retry',{})}>Resume setup</button>}<a href={`/?view=data&brandId=${encodeURIComponent(workspaceId)}#source-watchlist`}>Edit watchlist</a>{data.totals.ads>0&&<a href={`/?view=winners&brandId=${encodeURIComponent(workspaceId)}`}>Open Winners</a>}</div>{message&&<p role="status">{message}</p>}
 <p className="reference-muted">Last update: {ukDate(data.updatedAt,true)}</p>
 <details><summary>About setup and costs</summary><p>Website statements are the brand’s claims. Categories and fit are Modelled. Match confidence is a guide, not proven accuracy. Estimates appear before paid steps. Costs use known usage and the saved exchange-rate ceiling; unknown charges stay held. Missing previews retry daily within your budget.</p><p>Next competitor review: {data.nextReviewAt?ukDate(data.nextReviewAt):'After setup'}. Monthly reviews suggest changes for you to accept. Text batches can take up to 24 hours.</p></details>
 </SectionCard>{includeCompetitors&&<CompetitorManager workspaceId={workspaceId}/>}</div>;
}

/** Presentation only: each step keeps its own action and collapsible cost row. */
export function SetupSteps({steps,busy=false,onRetry}:{steps:OnboardingView['steps'];busy?:boolean;onRetry?:()=>void}) {
 return <ol className="onboarding-checklist">{steps.map(step=><li key={step.key}>
  <div className="onboarding-step-name"><strong>{step.label}</strong><span className="onboarding-count" title="Saved count">{step.count===null?'\u2013':step.count.toLocaleString('en-GB')}</span><StatusChip status={statusNames[step.status]||'Queued'}/></div>
  {step.detail&&<StepReason text={step.detail}/>}
  {['failed','paused','needs_review'].includes(step.status)&&onRetry&&<div className="onboarding-step-action"><button className="button secondary" disabled={busy} onClick={onRetry}>Retry discovery</button></div>}
  <details className="onboarding-cost-details"><summary>Costs</summary><dl className="onboarding-costs" data-layout-compact="costs">{[['Estimate',step.estimatedGbp],['Held',step.reservedGbp],['Cost so far',step.actualGbp]].map(([label,value])=><div key={String(label)}><dt>{label}</dt><dd data-empty={value===null} title={value===null?'No cost recorded yet.':`Basis: ${label==='Cost so far'&&step.costBasis==='observed'?'Observed':'Estimated'}`}>{value===null?'\u2013':money(value as number)}</dd></div>)}</dl></details>
 </li>)}</ol>;
}
function StepReason({text}:{text:string}) {
 const [expanded,setExpanded]=useState(false),[canExpand,setCanExpand]=useState(text.length>95),paragraph=useRef<HTMLParagraphElement>(null);
 useEffect(()=>{if(expanded||!paragraph.current)return;const node=paragraph.current;const measure=()=>setCanExpand(node.scrollHeight>node.clientHeight+1);measure();const observer=new ResizeObserver(measure);observer.observe(node);return()=>observer.disconnect();},[expanded,text]);
 return <div className="onboarding-reason"><p ref={paragraph} className={expanded?'':'onboarding-reason-clamped'}>{text}</p>{canExpand&&<button type="button" className="text-button" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?'Show less':'Show more'}</button>}</div>;
}
