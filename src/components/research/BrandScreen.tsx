import "../onboarding/BrandSetupLayout.css";
import {CompetitorManager} from '../onboarding/CompetitorManager';
import {OnboardingProgress} from "../onboarding/OnboardingProgress";
import {PrimaryCategories} from "./PrimaryCategories";
import {MetaWatchlistEditor} from "./MetaWatchlistEditor";
import { BrandLogoSettings } from "../ui/BrandIdentity";
import { BrandReadModel } from "./ResearchReadModels";
import { useState } from "react";
import { plainEnum, ukDate } from "../../../shared/creative-presentation";
import { api } from "../../lib/api";
import { SectionCard, Unavailable } from "../ui";
import { SafeLink, type ScreenProps } from "./common";
export function BrandScreen({data,refresh}:ScreenProps) {
  const [editing,setEditing]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
  if(data.library.presentation)return <BrandReadModel library={data.library} model={data.library.presentation}/>;
  const profile=data.research,brand=data.brand;
  const dataSources=`/?view=data&brandId=${encodeURIComponent(data.library.brand.id)}`;
  const refreshResearch=async()=>{setBusy(true);setError("");try{await api("/api/brand-research",{brandId:data.library.brand.id});refresh();}catch{setError("Research did not finish. Earlier evidence is preserved.");}finally{setBusy(false);}};
  const field=(label:string,value:string|undefined,basis?:"Observed"|"Modelled")=><div key={label}><dt>{label}{basis&&<> <span className="brand-basis-info" title={`Basis: ${basis}`} aria-label={`Basis: ${basis}`} tabIndex={0}>ⓘ</span></>}</dt><dd>{value||<Unavailable compact reason={`${label} has not been saved for this brand.`}/>}</dd></div>;
  const positioning=profile?.understanding?[["Products",profile.understanding.categories.join(", ")],["Audience",profile.understanding.audience],["Key claims",profile.understanding.claims.map(claim=>claim.text).join(". ")]].filter(([,value])=>Boolean(value)):profile?.analysis?[['Key message',profile.analysis.keyMessage],['Topic',profile.analysis.topic],['Observed relevance',profile.analysis.observedRelevance],['Observed tension',profile.analysis.observedTension]].filter(([,value])=>Boolean(value)):[];
  return <div className="brand-setup-layout">
    <OnboardingProgress workspaceId={data.library.brand.id} includeCompetitors={false}/>


      <SectionCard title="Brand profile" basisLegend={false} actions={<SafeLink href={data.library.brand.domain?`https://${data.library.brand.domain}`:null}>Website</SafeLink>}>
        {error&&<p role="alert">{error}</p>}<dl className="research-profile">{field("Category",brand?.category,brand?.primaryCategoriesSource==="onboarding"?"Modelled":undefined)}{profile?.understanding?field("UK presence",profile.understanding.ukPresence==="yes"?"UK presence found":profile.understanding.ukPresence==="no"?"No UK presence found":"Needs checking","Modelled"):field("UK presence",(brand as typeof brand&{country?:string})?.country)}{field("Type",(brand as typeof brand&{role?:string})?.role?plainEnum((brand as typeof brand&{role:string}).role):undefined)}{field("Website",data.library.brand.domain)}{field("Product prices",profile?.priceRange?`£${profile.priceRange.min.toFixed(2)} to £${profile.priceRange.max.toFixed(2)}`:undefined,"Observed")}</dl>
        <PrimaryCategories library={data.library} sample={Boolean(data.library.presentation)} onSaved={refresh}/><BrandLogoSettings names={[data.library.brand.name,...data.library.competitors.map(b=>b.name)]}/><details className="brand-profile-details"><summary>Watchlist and research details</summary><h3>Watchlist</h3>
        {data.watchlists===null?<Unavailable reason="Saved watchlist settings could not be read." href={dataSources} linkLabel="Review data sources"/>:data.watchlists.length?<ul className="research-plain-list">{data.watchlists.map(list=><li key={list.id}><strong>{list.page_ids.length?"Advertiser pages":"Category search"}</strong><p>{list.page_ids.join(", ")||list.search_terms.join(", ")} · {list.countries.join(", ")}</p></li>)}</ul>:<p className="research-note">No watchlist has been saved.</p>}
        <h3>Category keywords</h3><div className="research-tags">{(data.watchlists?.some(item=>item.search_terms.length)?data.watchlists.flatMap(item=>item.search_terms):data.brand?.discoveryKeywords||[]).map(term=><span key={term}>{term}</span>)}{!data.watchlists?.some(item=>item.search_terms.length)&&!data.brand?.discoveryKeywords?.length&&<Unavailable compact reason="No category keywords have been saved."/>}</div>
        <button className="button secondary" onClick={()=>setEditing(value=>!value)} disabled={data.watchlists===null}>{editing?"Cancel":"Edit watchlist and keywords"}</button>
        <a className="research-inline-action" href={`/?view=competitors&brandId=${encodeURIComponent(data.library.brand.id)}#competitor-setup`}>Add or collect configured competitors</a>
        {editing&&<MetaWatchlistEditor data={data} onSaved={refresh}/>}
        {positioning.map(([label,value])=><div key={label} title="Basis: Modelled"><h3>{label}</h3><p>{value}</p></div>)}
        {profile?.socialProfiles.map(item=><p key={item.url}><SafeLink href={item.url}>{plainEnum(item.platform)} profile</SafeLink></p>)}
        {profile?.creatorFeatures.map(item=><p key={item.url}><SafeLink href={item.url}>{item.handle}</SafeLink></p>)}
        </details>
      </SectionCard>

        <SectionCard basisLegend={false} title="What the public sources say" help={profile?`Saved website research${ukDate(profile.observedAt)?`, checked ${ukDate(profile.observedAt)}`:""}.`:undefined} actions={profile?<button className="button secondary" disabled={busy} onClick={()=>void refreshResearch()}>Refresh research</button>:undefined} empty={!profile&&{reason:data.researchFailed?"Saved brand research could not be read.":"No public website research is saved.",action:{label:data.researchFailed?"Retry":"Research website",onClick:data.researchFailed?refresh:()=>void refreshResearch()}}}>
          <ul className="brand-source-list">{profile?.sources.map((source,index)=><li key={`${source.url}:${index}`}><strong title={source.title}>{source.title||'Website page'}</strong><span>{plainEnum(source.kind)}</span><SafeLink href={source.url}>Source link</SafeLink></li>)}</ul>
          {profile&&<details className="brand-source-details"><summary>What these sources say</summary><div className="research-fact-list">{profile.facts.map((fact,index)=><article key={index}><strong>{fact.label}</strong><p>{fact.value}</p><blockquote>{fact.quote} <SafeLink href={fact.sourceUrl}>Source link</SafeLink></blockquote></article>)}</div></details>}

        </SectionCard>
    <CompetitorManager workspaceId={data.library.brand.id}/>
  </div>;
}
