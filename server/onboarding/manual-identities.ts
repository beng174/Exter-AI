import type pg from 'pg';
import type {DatabaseSync} from 'node:sqlite';
import type {CompetitorChoice,CompetitorIdentityCandidate} from '../../shared/onboarding/types.js';
import {strictPageMatches} from '../../shared/onboarding/competitors.js';
import {rankIdentity,sameDomain} from '../../shared/onboarding/rules.js';
import {captionDomain} from '../../shared/meta-page-candidates.js';
import {readBrand} from '../db.js';
import {OnboardingWait,mergeDiscoveredPages} from './meta.js';
import {readWebsite} from './website.js';
import {applyCompetitor} from './store.js';
import {handoffCompetitor} from './competitor-store.js';
import type {OnboardingOptions} from './jobs.js';
import {TikTokCommercialConnector,tiktokCommercialStatus} from '../connectors/tiktok-commercial.js';
import {tikTokPublishedWindow} from '../connectors/tiktok-dates.js';
import {tikTokSlot,TikTokWait} from '../tiktok/jobs.js';
const nameKey=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
export async function stepManualIdentity(pool:pg.Pool,db:DatabaseSync,run:any,options:OnboardingOptions,update:(phase?:string,status?:string,delay?:number,error?:string|null)=>Promise<unknown>){
 const data=run.data as any,env=options.env||process.env,choice=readBrand(db,run.workspace_id)?.competitorProfiles?.find(c=>c.domain===data.manualDomain);
 if(!choice){await update(undefined,'complete');return true;}
 data.manualChoice=choice;choice.setupErrors||={};choice.identityCandidates||=[];
 const persist=async()=>{const latest=readBrand(db,run.workspace_id)?.competitorProfiles?.find(c=>c.domain===choice.domain);if(!latest)return;
  const merged={...choice,manualFields:latest.manualFields};
  for(const field of latest.manualFields||[])if(field==='metaPageId')merged.pageIds=latest.pageIds;else if(field==='tiktokAdvertiserId')merged.tiktokAdvertiserIds=latest.tiktokAdvertiserIds;else if(field==='tiktokHandle')merged.tiktokHandle=latest.tiktokHandle;else if(field==='instagramHandle')merged.instagramHandle=latest.instagramHandle;
  await applyCompetitor(pool,db,run.workspace_id,merged);await handoffCompetitor(pool,db,run.workspace_id,merged,env);
 };
 const candidates=(platform:CompetitorIdentityCandidate['platform'],rows:CompetitorIdentityCandidate[])=>{choice.identityCandidates=[...(choice.identityCandidates||[]).filter(c=>c.platform!==platform),...rows.slice(0,3)];};
 const failure=(platform:string,e:unknown)=>{if(e instanceof OnboardingWait||e instanceof TikTokWait)throw new OnboardingWait(e instanceof OnboardingWait?e.milliseconds:e.ms);if((e as any)?.code&&/^[A-Z0-9]{5}$/.test((e as any).code))throw e;choice.setupErrors![platform]='This source could not be checked. Retry or enter an identity manually.';};
 if(run.phase==='manual-website'){
  try{data.pages=[await readWebsite('https://'+choice.domain+'/',choice.domain,options.website)];}catch(e){failure('Website',e);}
  await persist();await update('manual-meta-pages');return true;
 }
 if(run.phase==='manual-meta-pages'){
  if(choice.pageIds.length||!env.META_ACCESS_TOKEN?.trim()){if(!env.META_ACCESS_TOKEN?.trim())choice.setupErrors.Meta='Meta needs its token in Render.';await persist();await update('manual-tiktok');return true;}
  try{data.ownPages=(await options.meta!.pages(choice.name)).pages;}catch(e){failure('Meta',e);}
  await persist();await update('manual-meta-ads');return true;
 }
 if(run.phase==='manual-meta-ads'){
  try{const page=await options.meta!.ads(choice.name,null,false);data.ownPages=mergeDiscoveredPages(data.ownPages||[],page.rows,choice.domain,[]).pages;}catch(e){failure('Meta',e);}
  const matches=strictPageMatches(rankIdentity(data.ownPages||[],choice.name,choice.domain),choice.name,choice.domain);
  choice.pageIds=matches.filter(p=>p.highConfidence).map(p=>p.pageId);
  candidates('Meta',matches.map(p=>({platform:'Meta',id:p.pageId,name:p.name,domain:captionDomain(p.website||p.domain),confirmed:p.highConfidence,confidence:p.confidence,reasons:p.reasons,examples:p.examples.slice(0,2).map(a=>({platform:'Meta',url:'https://www.facebook.com/ads/library/?id='+a.id,title:a.copy||p.name}))})));
  await persist();await update('manual-tiktok');return true;
 }
 const tiktok=options.tiktok||new TikTokCommercialConnector({env,beforeRequest:()=>tikTokSlot(pool)});
 if(run.phase==='manual-tiktok'){
  if(choice.tiktokAdvertiserIds?.length||!tiktokCommercialStatus(env).configured){await update('manual-social');return true;}
  try{const window=tikTokPublishedWindow(options.now?.()||new Date()),page=await tiktok.page({searchTerm:choice.name.slice(0,50),countries:['GB'],publishedFrom:window.from,publishedTo:window.to,maxCount:10});data.manualTikTok=page.ads.map(a=>({id:a.id,advertiserId:a.advertiserId,advertiserName:a.advertiserName,title:a.title,landingUrl:captionDomain(a.landingUrl)?'https://'+captionDomain(a.landingUrl)+'/':null}));data.manualTikTokOffset=0;}catch(e){failure('TikTok ads',e);data.manualTikTok=[];}
  await persist();await update('manual-tiktok-details');return true;
 }
 if(run.phase==='manual-tiktok-details'){
  const rows=data.manualTikTok||[],i=data.manualTikTokOffset||0;
  if(i<rows.length){let ad=rows[i];if(!ad.landingUrl)try{ad=await tiktok.detail(ad.id);}catch(e){failure('TikTok ads',e);}
   const domain=captionDomain(ad.landingUrl),confirmed=nameKey(ad.advertiserName||'')===nameKey(choice.name)&&sameDomain(domain,choice.domain),old=(choice.identityCandidates||[]).filter(c=>c.platform==='TikTok ads');
   if(ad.advertiserId&&!old.some(c=>c.id===ad.advertiserId))old.push({platform:'TikTok ads',id:ad.advertiserId,name:ad.advertiserName||choice.name,domain,confirmed,confidence:confirmed?99:domain?70:40,reasons:confirmed?['Advertiser name and linked website match.']:['Confirm this advertiser against its website.'],examples:[{platform:'TikTok',url:'https://library.tiktok.com/ads/detail/'+ad.id,title:ad.title||choice.name}]});
   candidates('TikTok ads',old);if(confirmed)choice.tiktokAdvertiserIds=[...new Set([...(choice.tiktokAdvertiserIds||[]),ad.advertiserId])];
   data.manualTikTokOffset=i+1;await persist();await update();return true;
  }
  delete data.manualTikTok;await update('manual-social');return true;
 }
 if(run.phase==='manual-social'){
  for(const platform of ['TikTok organic','Instagram'] as const){const field=platform==='Instagram'?'instagramHandle':'tiktokHandle';if(choice[field])continue;
   const rows:CompetitorIdentityCandidate[]=[];
   for(const page of data.pages||[])for(const link of page.socialLinks||[]){try{const u=new URL(link);if(platform==='Instagram'?!/^(?:www\.)?instagram\.com$/.test(u.hostname):!/^(?:www\.)?tiktok\.com$/.test(u.hostname))continue;const handle=u.pathname.split('/').filter(Boolean)[0]?.replace(/^@/,'').toLowerCase();if(!handle||!/^[a-z0-9._]{1,30}$/.test(handle)||['p','reel','explore','share'].includes(handle))continue;
     const confirmed=nameKey(handle)===nameKey(choice.name);rows.push({platform,id:handle,name:handle,domain:choice.domain,confirmed,confidence:confirmed?99:80,reasons:['The saved website links to this account.',...(confirmed?['Account name matches exactly.']:['Confirm the account name.'])],examples:[{platform:platform==='Instagram'?'Instagram':'TikTok',url:u.origin+u.pathname,title:handle}]});if(confirmed)choice[field]=handle;
    }catch{}}
   candidates(platform,rows);
  }
  await persist();await update('complete',(choice.identityCandidates||[]).some(c=>!c.confirmed)?'needs_review':'complete');return true;
 }
 return false;
}
