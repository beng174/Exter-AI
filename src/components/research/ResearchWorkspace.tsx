import {OnboardingProgress} from "../onboarding/OnboardingProgress";
import {ResearchLoading,ResearchEmpty} from "../ui/ResearchLoading";
import {reachScorecard} from "../../../shared/meta-research";
import {CleanEmpty,type PageKpi} from "../ui/PageTemplate";
import {ResearchVisuals} from '../visual/ResearchVisuals';
import {CompetitorManager} from '../onboarding/CompetitorManager';
import {IndexingNotice} from "../ui/IndexingNotice";
import {ComparisonFilters} from "../ui/ComparisonFilters";
import {ComparisonContext,scopedResearch,ComparisonNotice} from "./comparison";
import {invalidateWorkspaceReads} from "../../lib/read-cache";
import {MetaWatchlistDialog} from "./MetaWatchlistEditor";
import { BrandName } from "../ui/BrandIdentity";
import { Caveat } from "../ui/Caveat";
import { publicCaptureCount } from "../../../shared/workspace-screens";
import { useState } from "react";
import type { Brand } from "../../../shared/types";
import { selectionFromParams, evidenceUrl, type ResearchDimension } from "../../../shared/creative-research";
import { ukDate } from "../../../shared/creative-presentation";
import { navigateTo, NAVIGATION_EVENT, navigation, type resolveNavigation } from "../../navigation";
import { PageHeader, StatusChip, SectionCard } from "../ui";
import { DateControl } from "../ui/DateControl";
import { Disabled } from "../workspace/ActionWorkspace";
import { useResearchData } from "./useResearchData";
import { HomeScreen } from "./HomeScreen";
import { BrandScreen } from "./BrandScreen";
import { CompetitorsScreen, FormatsScreen, PatternsScreen, AudienceScreen, WinnersScreen } from "./ResearchScreens";
import "../creatives/CreativeBrowserPage.css";
import "./ResearchWorkspace.css";
export const REBUILT_RESEARCH_VIEWS=["overview","brands","competitors","formats","patterns","audience","winners"] as const;
export type ResearchView=(typeof REBUILT_RESEARCH_VIEWS)[number];
const titles:Record<ResearchView,string>={overview:"Overview",brands:"Brand research",competitors:"Competitors",formats:"Formats",patterns:"Patterns",audience:"Audience and voice",winners:"Winners"};
const subtitles:Record<ResearchView,string>={overview:"",brands:"Who each brand is, what its public sources say, and who it competes with.",competitors:"You against your competitors on the same measures, every week.",formats:"Which formats win in your category, how winning ads are built, and how your mix compares.",patterns:"What the category does, what wins, where you differ, and what to do about it.",audience:"What customers say, who competitors' ads reach, and how each brand talks.",winners:"Longest-running public ads."};
export function ResearchWorkspace({brandId,brands,route,onManageBrands}:{brandId:string;brands:Brand[];route:ReturnType<typeof resolveNavigation>;onManageBrands:()=>void}) {
  const view=route.id as ResearchView,params=route.url.searchParams;
  const [refresh,setRefresh]=useState(0),[editingWatchlist,setEditingWatchlist]=useState(false);
  const from=params.get("from")||undefined,to=params.get("to")||undefined;
  const {data,error,loading}=useResearchData(brandId,brands,from,to,refresh,{...Object.fromEntries(params),screen:view});
  const retry=()=>{invalidateWorkspaceReads();setRefresh(value=>value+1);};
  const update=(patch:Record<string,string>)=>{const url=new URL(window.location.href);if(!("offset" in patch))url.searchParams.delete("offset");for(const [key,value] of Object.entries(patch)){if(value&&(value!=="all"||key==="category"))url.searchParams.set(key,value);else url.searchParams.delete(key);}window.history.pushState({},"",url);window.dispatchEvent(new Event(NAVIGATION_EVENT));};
  const dimension=(params.get("dimension")||(view==="patterns"?"hook":"format")) as ResearchDimension;
  const selection={asOf:data?.window.asOf||undefined,platform:params.get("platform")||data?.library.sql?.scopePlatform||undefined,...(view==="winners"&&params.get("brand")?{brand:params.get("brand")!}:{})};

  const filter={platform:params.get("platform")||data?.library.sql?.scopePlatform||undefined,category:params.get("category")||"mine",adFormat:params.get("adFormat")||"same"};
  const hasComparisons=view!=="brands"&&view!=="audience";
  const compared=data?(hasComparisons?scopedResearch(data,filter,params.get("chartFormat"),format=>update({chartFormat:format})):data):null;
  const shared={data:compared!,selection,refresh:retry,onManageBrands};
  const scorecard=data?reachScorecard(data.library,data.window,selection.platform):null;
  const own=scorecard?.brands.find(item=>item.workspaceBrand);
  const metrics:PageKpi[]=[{label:'Active ads',value:own?.active.value,basis:'Observed'}, {label:'New this period',value:own?.launched.value,basis:'Observed',change:own?.launched.value!=null&&own.previousLaunches.value!=null?`${own.launched.value-own.previousLaunches.value>=0?'+':''}${(own.launched.value-own.previousLaunches.value).toLocaleString('en-GB')} vs previous period`:null}, {label:'Median days running',value:own?.medianDays.value,basis:'Observed'}, {label:'Competitors',value:data?.library.competitors.length,basis:'Observed'}];
  const actions=<><nav className="clean-page-links" aria-label="Research views">{(view==='overview'?['overview','winners','briefs']:view==='competitors'?['competitors','patterns','formats']:['winners','formats','patterns','audience']).map(id=><a key={id} aria-current={view===id?'page':undefined} href={`/?view=${id}&brandId=${encodeURIComponent(brandId)}${data?.library.presentation?'&demo=1':''}`}>{id==='overview'?'Overview':id==='briefs'?'Opportunities':navigation.find(item=>item.id===id)?.label}</a>)}</nav>{hasComparisons&&<ComparisonFilters categories={data?.library.brand.primaryCategories} filter={filter} onChange={update}/ >}{view==='competitors'&&Boolean(data?.library.competitors.length)&&<a className="button secondary" href={`/?view=settings&section=brand&brandId=${encodeURIComponent(brandId)}`}>Manage competitors</a>}</>;
  const noRecords=data&&!data.library.creatives.length&&!(data.library.sql?.page.totalAll??data.library.sql?.coverage.ads??0)&&!data.library.competitors.length;
  const sample=brands.find(brand=>brand.id===brandId)?.mode==="demo";
  const subtitle=view==="overview"?data?.window.from&&data.window.to?`${ukDate(data.window.from)} to ${ukDate(data.window.to)}, compared with the week before`:"Saved activity compared with the week before":subtitles[view];
  return <div className="creative-browser research-workspace" data-view={view} data-read-model={data?.library.presentation?"complete":undefined}>
    <PageHeader title={titles[view]} subtitle={view==='overview'?'Your brand, the market and what to do next.':subtitles[view]} actions={actions} metrics={metrics}/>
    <Caveat><p>Counts describe the latest saved public capture, not a verified live feed. A running duration stops at the saved source endpoint and does not establish continuous delivery or sales.</p><p>Share of voice by reach is an Estimated proxy based on published UK reach in the watchlist. Lifetime ad reach is summed without deduplicating people between ads. Ads without published UK reach are excluded. This is not weekly reach, impressions or sales. Unknown classifications stay in the full sample denominator; claim types can overlap.</p><p>Previous active snapshots are not reconstructed. Launch-share trends compare explicit source start dates in two equal windows. Competitor averages exclude uncollected brands; tooltips identify eligible and excluded records.</p><p>Saved website quotes are published by the brand, not independently verified reviews. Saved positioning and creative labels are machine interpretations. They do not establish audience demographics or paid creator partnerships.</p></Caveat>
    {error&&!data?<SectionCard title="Your research"><ResearchEmpty workspace={brandId} sample={sample} sentence="Your research is temporarily unavailable."/></SectionCard>:!data?<SectionCard title="Your research"><ResearchLoading key={JSON.stringify([brandId,view,params.toString(),refresh])} workspace={brandId} sample={sample}/></SectionCard>:noRecords&&view!=="brands"?<SectionCard title="Your research"><ResearchEmpty workspace={brandId} sample={sample}/></SectionCard>:<>
      {view==="brands"&&<SectionCard title="Workspace brands"><div className="reference-brand-strip">{brands.filter(brand=>brand.id===data.library.brand.id||data.library.competitors.some(c=>c.brandId===brand.id)).map(brand=><button key={brand.id} aria-pressed={brand.id===brandId} onClick={()=>navigateTo("brands",brand.id)}><BrandName name={brand.name} size={32}/></button>)}</div></SectionCard>}
      <div className="clean-research-body">{['overview','competitors'].includes(view)&&!data.library.presentation&&<OnboardingProgress workspaceId={brandId} includeCompetitors={false} activeOnly/>}<ComparisonContext.Provider value={compared!.comparison||null}>
      {['overview','competitors','patterns','audience','winners'].includes(view)?<ResearchVisuals key={data.library.brand.id+view} view={view} {...shared} dimension={dimension} onDimension={value=>update({dimension:value})}/>:view==="brands"?<BrandScreen {...shared}/>:view==="competitors"?<CompetitorsScreen {...shared} dimension={dimension} onDimension={value=>update({dimension:value})}/>:view==="formats"?<FormatsScreen {...shared}/>:view==="patterns"?<PatternsScreen {...shared} dimension={dimension} onDimension={value=>update({dimension:value})}/>:view==="audience"?<AudienceScreen {...shared}/>:<WinnersScreen {...shared}/>}
      </ComparisonContext.Provider></div>
    </>}
  </div>;
}
