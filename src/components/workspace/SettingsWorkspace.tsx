import type {ReactNode} from 'react';
import type {Brand} from '../../../shared/types';
import {PageHeader,PageHeaderContext} from '../ui/PageHeader';
import {SectionCard} from '../ui';
import {ActionWorkspace} from './ActionWorkspace';
import {AccuracyPage} from './AccuracyPage';
import {ResearchWorkspace} from '../research/ResearchWorkspace';
import {DemoPreparation} from '../DemoPreparation';
import {PatternLabelControls} from '../PatternLabelControls';
import {GeminiSmokeTest} from '../GeminiSmokeTest';
import {LabellingTool} from '../LabellingTool';
import {InfrastructureStatus} from '../InfrastructureStatus';
import {CompetitorManager} from '../onboarding/CompetitorManager';
import {resolveNavigation,navigateTo} from '../../navigation';
export function SettingsWorkspace({brandId,brand,brands,route,sample,onManageBrands}:{brandId:string;brand?:Brand;brands:Brand[];route:ReturnType<typeof resolveNavigation>;sample:boolean;onManageBrands:()=>void}) {
  const legacy:Record<string,string>={data:'data',accuracy:'accuracy',labelling:'labelling',brands:'brand'};
  const section=legacy[route.id]||route.url.searchParams.get('section')||(['#gemini-smoke-test','#brand-demo-preparation','#pattern-labels'].includes(route.url.hash)||route.url.searchParams.has('analysisAdId')?'tests':'data');
  const tabs=[['data','Data status'],['brand','Brand and watchlist'],['tests','Tests and preparation'],['accuracy','Accuracy'],['labelling','Labelling'],['research','More research']];
  const nested=(id:string)=>({...route,id,screen:resolveNavigation('/?view='+id).screen}) as ReturnType<typeof resolveNavigation>;
  let content:ReactNode;
  if(section==='accuracy')content=<AccuracyPage workspaceId={brandId}/>;
  else if(section==='brand')content=<><CompetitorManager workspaceId={brandId} sample={sample}/><ResearchWorkspace brandId={brandId} brands={brands} route={nested('brands')} onManageBrands={onManageBrands}/></>;
  else if(section==='tests')content=sample?<SectionCard title="Tests and preparation"><p>Sample data is read-only.</p></SectionCard>:<><SectionCard title="Website research"><DemoPreparation brandId={brandId} onBrandChange={id=>navigateTo('settings',id)}/></SectionCard><SectionCard title="Pattern labels"><PatternLabelControls brandId={brandId}/></SectionCard><SectionCard title="Analysis check"><GeminiSmokeTest/></SectionCard></>;
  else if(section==='labelling')content=<SectionCard title="Labelling">{sample?<p>Sample labels are fixed.</p>:<LabellingTool brandId={brandId}/>}</SectionCard>;
  else if(section==='research')content=<SectionCard title="Research tools"><div className="clean-link-grid">{[['winners','Winners'],['patterns','Patterns'],['formats','Formats'],['audience','Audience and voice'],['briefs','Opportunities and briefs'],['scores','Scores'],['ask','Ask Exter']].map(([id,label])=><a className="button secondary" key={id} href={`/?view=${id}&brandId=${brandId}${sample?'&demo=1':''}`}>{label}</a>)}</div></SectionCard>;
  else content=<><ActionWorkspace brandId={brandId} brand={brand} route={nested('data')}/><SectionCard title="Infrastructure"><InfrastructureStatus/></SectionCard></>;
  return <div className="clean-settings"><PageHeader title="Settings" subtitle="Manage your sources, budgets and quality checks."/><SectionCard title="Workspace settings"><nav className="clean-settings-tabs" aria-label="Settings sections">{tabs.map(([key,label])=><a key={key} aria-current={section===key?'page':undefined} href={`/?view=settings&section=${key}&brandId=${encodeURIComponent(brandId)}${sample?'&demo=1':''}`}>{label}</a>)}</nav></SectionCard><PageHeaderContext.Provider value={{hide:true,demo:sample}}>{content}</PageHeaderContext.Provider></div>;
}
