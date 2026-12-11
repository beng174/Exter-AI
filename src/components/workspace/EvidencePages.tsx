import {PageHeader} from "../ui/PageHeader";
import {CleanEmpty} from "../ui/PageTemplate";
import {Panel,ThumbRow} from "../visual/Visual";
import {FileChartColumnIncreasing} from "lucide-react";
import {BriefVisual} from '../visual/BriefVisual';
import {creatorBriefHref} from "../../../shared/creator-search";
import {DraftLikelihood,LikelihoodContent} from "../ui/Likelihood";
import {comparableBriefs,comparisonEvidenceIds,cohortLabel} from "../../../shared/public-comparisons";
import {ComparisonFilters} from "../ui/ComparisonFilters";
import {NAVIGATION_EVENT,navigateHref} from "../../navigation";
import { BrandText } from "../ui/BrandIdentity";
import { scoreCheckLabel } from "../../../shared/creative-score-presentation";
import { CreativeScoreBreakdown, ScoreHeadline } from "../ui/CreativeScoreBreakdown";
import { BriefsReadModel, ScoresReadModel, ReportsReadModel } from "./ActionReadModels";
import { publicCaptureCount,savedScoreRows,safeEvidenceHref } from "../../../shared/workspace-screens";
import { useState } from "react";
import { Upload } from "lucide-react";
import type { DemoEvidence, DemoPoint } from "../../../shared/brand-demo";
import type { Report } from "../../../shared/types";
import { SectionCard, DataLabel, StatusChip, DataTable, Unavailable } from "../ui";
import { CreativeRow } from "../ui/CreativeRow";
import { evidenceUrl } from "../../../shared/creative-research";
import { creativeTitle,ukDate } from "../../../shared/creative-presentation";
import { api } from "../../lib/api";
import { openCreativeRoute } from "../../navigation";
import { metadata } from "../research/common";
import { Disabled,type ActionProps } from "./ActionWorkspace";
function Evidence({items,workspaceId}:{items:DemoEvidence[];workspaceId:string}) {return <div className="brief-evidence-links">{items.map((item,index)=>item.adId?<a key={index} href={evidenceUrl(workspaceId,{ad:item.adId})}><BrandText>{item.quote||"Supporting creative"}</BrandText></a>:item.sourceUrl&&safeEvidenceHref(item.sourceUrl)?<a key={index} href={item.sourceUrl} target="_blank" rel="noopener noreferrer"><BrandText>{item.quote||"Source"}</BrandText></a>:null)}</div>;}
function Point({point,workspaceId}:{point:DemoPoint;workspaceId:string}) {return <><p><BrandText>{point.text}</BrandText></p><Evidence items={point.evidence} workspaceId={workspaceId}/></>;}
export function BriefsPage({data,header}:ActionProps) {
  const [selected,setSelected]=useState("");const {base,drafts}=data,id=base.library.brand.id;
  const filter={platform:new URLSearchParams(typeof window==='undefined'?'':window.location.search).get('platform')||base.library.sql?.scopePlatform,category:new URLSearchParams(typeof window==="undefined"?"":window.location.search).get("category")||"mine",adFormat:new URLSearchParams(typeof window==="undefined"?"":window.location.search).get("adFormat")||"same"};
  const source=(drafts.value?.opportunities||[]).map(brief=>({...brief,evidence:comparisonEvidenceIds(brief).map(adId=>({adId}))}));
  const matched=comparableBriefs(source,base.library.creatives,base.library.brand.primaryCategories||[],filter,base.library.sql?.cohorts),opportunities=matched.map(item=>(drafts.value?.opportunities||[]).find(brief=>brief.id===item.brief.id)!),chosen=opportunities.find(item=>item.id===selected)||opportunities[0];
  const change=(patch:Record<string,string>)=>{const url=new URL(window.location.href);for(const [key,value]of Object.entries(patch))url.searchParams.set(key,value);window.history.pushState({},"",url);window.dispatchEvent(new Event(NAVIGATION_EVENT));};

  return <>{header()}<BriefVisual library={base.library} opportunities={opportunities}/></>;
}
export function ScoresPage({data,header}:ActionProps) {
  const [selected,setSelected]=useState("");const rows=savedScoreRows(data.base.library.creatives),chosen=rows.find(row=>row.adId===selected)||rows[0],id=data.base.library.brand.id;
  const page=data.base.library.sql?.page,changePage=(offset:number)=>{const url=new URL(window.location.href);url.searchParams.set("offset",String(offset));navigateHref(url.href);};
  if(data.base.library.presentation)return <>{header()}<ScoresReadModel library={data.base.library} model={data.base.library.presentation}/></>;
  return <>{header()}<div className="score-layout">
    <SectionCard title="Score a draft"><DraftLikelihood workspaceId={id}/></SectionCard>
    <SectionCard title="Selected result">
      {chosen?.score?<><label>Saved creative<select aria-label="Select saved score" value={chosen.adId} onChange={event=>setSelected(event.target.value)}>{rows.map(row=><option key={row.adId} value={row.adId}>{creativeTitle(row)}</option>)}</select></label>{page&&(page.hasNext||page.offset>0)&&<div className="creative-show-more"><button className="button secondary" disabled={!page.offset} onClick={()=>changePage(Math.max(0,page.offset-page.limit))}>Previous scores</button><button className="button secondary" disabled={!page.hasNext} onClick={()=>changePage(page.offset+page.limit)}>Next scores</button></div>}<CreativeRow row={chosen}/><CreativeScoreBreakdown score={chosen.score} workspaceId={id}/></>:<p className="reference-muted">Select a saved creative score to see its checklist.</p>}
    </SectionCard>
  </div><SectionCard title="Recent scores" meta={metadata(data.base)} empty={!rows.length&&{reason:"No creative checklist scores are saved.",href:`/?view=settings&brandId=${encodeURIComponent(id)}#gemini-smoke-test`,linkLabel:"Run analysis"}}><DataTable caption="Recent creative scores" basis="Estimated" rows={rows} rowKey={row=>row.adId} onRow={row=>openCreativeRoute(row.adId,id)} columns={[{key:"creative",label:"Creative",value:row=>row.adId,render:row=><CreativeRow row={row}/>},{key:"type",label:"Type",value:()=>"Saved ad"},{key:"score",label:"Creative score",value:row=>row.score?row.score.score??"Not assessed":null,render:row=><ScoreHeadline score={row.score!} compact/>},{key:"missing",label:"Checks to review",value:row=>row.score?.criteria.filter(item=>item.status!=="met").map(scoreCheckLabel).join(", ")||"All checks met"},{key:"working",label:"Working Score",value:()=>null}]}/></SectionCard><SectionCard title="Predictive score"><LikelihoodContent estimate={chosen?.likelihood}/></SectionCard></>;
}
const sectionNames=["Headline","Top working ads","Rising this week","What changed","You against competitors","What to work on","Last week's tests","Data coverage"];
export function ReportsPage({data,header,refresh}:ActionProps) {
  const [selected,setSelected]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[detail,setDetail]=useState(false);
  const sample=data.base.library.presentation, reports=(data.reports.value||[]).filter(r=>r.mode!=='demo'||data.base.brand?.mode==='demo'),id=data.base.library.brand.id;
  const weeks=sample?sample.Reports.weeks.map((w,i)=>({id:String(i),title:w.t,date:w.d})):reports.map(r=>({id:r.id,title:r.title,date:ukDate(r.createdAt)}));
  const chosen=weeks.find(r=>r.id===selected)||weeks[0],saved=reports.find(r=>r.id===chosen?.id),rows=data.base.library.creatives;
  const generate=async()=>{setBusy(true);setError('');try{const report=await api<Report>('/api/reports',{brandId:id});setSelected(report.id);refresh();}catch{setError('Your report could not be generated. Try again.');}finally{setBusy(false);}};
  const headline=<PageHeader title="Reports" subtitle="A clear weekly view of your brand and the market." metrics={[{label:'Saved reports',value:weeks.length,basis:'Observed'},{label:'Ads in scope',value:data.base.library.sql?.coverage.ads??rows.length,basis:'Observed'},{label:'Competitors',value:data.base.library.competitors.length,basis:'Observed'}]} actions={<button className="button primary" disabled={busy||Boolean(sample)} onClick={()=>void generate()}>{busy?'Generating…':'Generate report'}</button>}/>;
  if(!weeks.length)return <>{headline}<SectionCard title="Weekly reports">{error&&<p role="alert">{error}</p>}<CleanEmpty sentence="Create your first weekly report." action={()=>void generate()} disabled={busy||Boolean(sample)} label="Generate report"/></SectionCard></>;
  return <>{headline}<SectionCard title="Ads in your current view" help="These ads follow your current filters. Open a saved report to read its original contents."><ThumbRow rows={rows.slice(0,3)} onOpen={r=>openCreativeRoute(r.adId,id)}/></SectionCard>
  <div className="clean-report-grid"><SectionCard title="Weekly reports"><div className="clean-report-list">{weeks.map(w=><button key={w.id} aria-pressed={w.id===chosen?.id} onClick={()=>setSelected(w.id)}><strong title={w.title}>{w.title.replace(/^.*?·\s*/,'')}</strong><small>{w.date}</small></button>)}</div>{!weeks.length&&<CleanEmpty sentence="Create your first weekly report." action={()=>void generate()} disabled={busy||Boolean(sample)} label="Generate report"/>}</SectionCard>
  <SectionCard title={chosen?.title||'Report preview'} actions={chosen&&<button className="text-button" onClick={()=>setDetail(true)}>Open report</button>}><div className="clean-report-preview">{error&&<p role="alert">{error}</p>}{chosen?<><div className="clean-report-cover"><FileChartColumnIncreasing size={32}/><div><strong>{data.base.library.brand.name}</strong><small>{chosen.date}</small></div><StatusChip status="Saved"/></div><h3>Explore this week</h3><div className="clean-link-grid"><a className="button secondary" href={`/?view=winners&brandId=${id}`}>Winners</a><a className="button secondary" href={`/?view=territories&brandId=${id}`}>Territories</a><a className="button secondary" href={`/?view=briefs&brandId=${id}`}>Opportunities</a></div>{saved&&<a className="button secondary" href={`/api/reports/${encodeURIComponent(saved.id)}/download`}>Download report</a>}</>:<CleanEmpty sentence="Your saved report will appear here." action={`/?view=creatives&brandId=${id}`} label="Explore ads"/>}</div></SectionCard></div>
  {detail&&<Panel title={chosen?.title||'Report'} onClose={()=>setDetail(false)}>{sample?<ReportsReadModel library={data.base.library} model={sample}/>:saved?<div className="clean-report-text">{saved.content}</div>:null}</Panel>}</>;
}
