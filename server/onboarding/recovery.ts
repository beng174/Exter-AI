import type pg from 'pg';
import type {DatabaseSync} from 'node:sqlite';
import type {Brand} from '../../shared/types.js';
import type {CompetitorChoice,BrandUnderstanding,WebsitePage} from '../../shared/onboarding/types.js';
import {discoverySeeds,publicUnderstanding,chooseCompetitor,topCompetitors,type CompetitorLead} from '../../shared/onboarding/competitors.js';
import {rankIdentity,sameDomain} from '../../shared/onboarding/rules.js';
import {readBrand} from '../db.js';
import {saveBrandResearch,readBrandResearch} from '../brand-research.js';
import {configuredCreativeCompetitors} from '../demo/creative-competitors.js';
import {canonicalWorkspaceBrands} from '../demo/reconcile.js';
import {OnboardingWait,mergeDiscoveredPages} from './meta.js';
import {readWebsite,crawlLinks} from './website.js';
import {applyUnderstanding,applyOwnPages,applyCompetitor} from './store.js';
import {enqueueOnboarding} from './queue.js';
import {stepRecord,profileBatchStep,type OnboardingOptions} from './jobs.js';
import {competitorBrandKey,handoffCompetitor,enqueueCompetitorIdentity} from './competitor-store.js';
import {stepManualIdentity} from './manual-identities.js';
import {metaLeads,tikTokLead,mergeLead,savedCategoryLeads} from './sources.js';
import {TikTokCommercialConnector,tiktokCommercialStatus} from '../connectors/tiktok-commercial.js';
import {tikTokPublishedWindow} from '../connectors/tiktok-dates.js';
import {tikTokSlot,TikTokWait} from '../tiktok/jobs.js';
import {CategoryError} from '../public-categories/provider.js';
import {MetaCollectionError} from '../connectors/meta-library.js';
import {enqueueCreativeIndex} from '../infrastructure/creative-index-jobs.js';
import {createHash} from 'node:crypto';

/** Free, idempotent deployment repair. No provider request is made here. */
export async function recoverEmptyWorkspaces(pool:pg.Pool,db:DatabaseSync){
 let queued=0;
 for(const brand of canonicalWorkspaceBrands(db).filter(b=>b.mode!=='demo'&&!b.id.startsWith('demo-competitor:')&&b.domain)){
  if(configuredCreativeCompetitors(db,brand).length)continue;
  if((await pool.query('SELECT 1 FROM brand_onboarding_recoveries WHERE workspace_id=$1 AND version>=2',[brand.id])).rowCount)continue;
  const old=(await pool.query("SELECT * FROM brand_onboarding_runs WHERE workspace_id=$1 AND NOT(data ? 'manualDomain') AND status IN ('queued','running','paused','uncertain') ORDER BY created_at DESC LIMIT 1",[brand.id])).rows[0];
  if(old?.data?.version===2){await pool.query('INSERT INTO brand_onboarding_recoveries(workspace_id,version,run_id) VALUES($1,2,$2) ON CONFLICT DO NOTHING',[brand.id,old.id]);continue;}
  const held=old?(await pool.query("SELECT 1 FROM brand_onboarding_steps s JOIN cost_ledger l ON l.id=s.reservation_id WHERE s.run_id=$1 AND l.status='reserved' LIMIT 1",[old.id])).rowCount:0;
  if(old&&(old.lease_until&&new Date(old.lease_until)>new Date()))continue;
  if(old&&old.status!=='uncertain')await pool.query("UPDATE brand_onboarding_runs SET status=$2,finished_at=now() WHERE id=$1",[old.id,held?'review_required':'superseded']);
  const id=await enqueueOnboarding(pool,brand,'initial',{force:true,skipAI:Boolean(held)});
  await pool.query('INSERT INTO brand_onboarding_recoveries(workspace_id,version,run_id) VALUES($1,2,$2) ON CONFLICT DO NOTHING',[brand.id,id]);queued++;
 }
 return queued;
}
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
export async function stepCompetitorRecovery(pool:pg.Pool,db:DatabaseSync,run:any,options:OnboardingOptions,update:(phase?:string,status?:string,delay?:number,error?:string|null)=>Promise<unknown>){
 const d=run.data as any,env=options.env||process.env,brand=readBrand(db,run.workspace_id)!;
 if(d.manualDomain)return stepManualIdentity(pool,db,run,options,update);
 d.sourceErrors||={};d.leads||=[];d.candidateSites||={};d.candidateProfiles||={};
 const record=(key:string,status:string,detail='',count?:number)=>stepRecord(pool,run.id,key,status,{detail,...(count===undefined?{}:{count})});
 const fail=async(key:string,e:unknown)=>{
  if(e instanceof OnboardingWait||e instanceof TikTokWait)throw new OnboardingWait(e instanceof OnboardingWait?e.milliseconds:e.ms);
  if(e instanceof MetaCollectionError&&e.reducePage)throw e;
  if((e as any)?.code&&/^[A-Z0-9]{5}$/.test((e as any).code))throw e;
  const reason=key==='website'?'The website could not be read. Other discovery sources are continuing.':e instanceof CategoryError&&e.kind==='uncertain'?'An earlier paid start needs review. Free discovery continues.':e instanceof CategoryError&&e.kind==='budget'?'Website analysis is waiting for the AI budget. Free discovery continues.':e instanceof CategoryError&&e.kind==='configuration'?'The AI key or reserve is not configured. Free discovery continues.':`${key==='tiktok_discovery'?'TikTok':'This source'} could not finish. Other discovery sources are continuing.`;
  d.sourceErrors[key]=reason;await record(key,e instanceof CategoryError&&e.kind==='uncertain'?'uncertain':'failed',reason);return reason;
 };
 const addSuggestionLeads=()=>{for(const s of d.profile?.suggestions||[])if(!sameDomain(s.domain,d.domain))mergeLead(d.leads,{name:s.name,domain:s.domain,pages:[],source:'suggestion',examples:[{platform:'Website',url:'https://'+s.domain+'/',title:s.name}]});};
 const pollUnderstanding=async()=>{
  if(!d.pendingAI||d.skipAI)return false;
  try{const result=await profileBatchStep(pool,run.id,'understanding',[{key:'profile',input:{name:d.name,domain:d.domain,pages:d.pages,categories:[]}}],options.ai!,env);
   if(result?.profile?.categories.length){d.profile=result.profile;d.pendingAI=false;await applyUnderstanding(pool,db,brand.id,result.profile,d.pages,run.kind);addSuggestionLeads();return true;}
  }catch(e){await fail('understanding',e);d.pendingAI=false;d.skipAI=true;}
  return false;
 };
 if(run.phase==='website'){
  const url=d.queue.shift();
  if(url){d.visitedUrls=[...(d.visitedUrls||[]),url];try{const page=await readWebsite(url,d.domain,options.website);d.pages.push(page);d.queue=[...new Set([...d.queue,...crawlLinks(d.pages,d.domain)])].filter(x=>!d.visitedUrls.includes(x)&&!d.failedUrls.includes(x)).slice(0,8-d.pages.length);delete d.sourceErrors.website;}catch(e){d.failedUrls.push(url);await fail('website',e);}
   await record('website',d.pages.length?'running':'failed',d.sourceErrors.website||'',d.pages.length);await update();return true;
  }
  const saved=(await pool.query('SELECT profile FROM brand_onboarding_profiles WHERE workspace_id=$1',[brand.id])).rows[0]?.profile;
  d.profile=saved||publicUnderstanding(brand.name,d.pages,brand.primaryCategories?.length?brand.primaryCategories:[brand.category].filter(c=>c&&!/not yet|unknown|other/i.test(c)));
  d.profile.keywords=discoverySeeds(d.profile.categories,d.pages,brand.discoveryKeywords||d.profile.keywords);
  if(d.pages.length){await applyUnderstanding(pool,db,brand.id,d.profile,d.pages,run.kind);const research=readBrandResearch(db,brand.id);if(research&&!research.facts.length)saveBrandResearch(db,{...research,facts:d.pages.slice(0,4).map((p:WebsitePage)=>({label:'Website page',value:p.title,quote:p.text.slice(0,180),sourceUrl:p.url,kind:'observed' as const}))});}
  await record('website',d.pages.length?'complete':'failed',d.sourceErrors.website||'',d.pages.length);
  await update('understanding');return true;
 }
 if(run.phase==='understanding'){
  if(d.skipAI||!d.pages.length||!env.GEMINI_API_KEY?.trim()){d.sourceErrors.understanding=d.skipAI?'Earlier paid work needs review. No extra AI request was started.':!d.pages.length?'Website analysis needs a readable page. Other discovery sources are continuing.':'The AI key is not configured. Free discovery is continuing.';await record('understanding','paused',d.sourceErrors.understanding);await update('pages');return true;}
  try{const result=await profileBatchStep(pool,run.id,'understanding',[{key:'profile',input:{name:d.name,domain:d.domain,pages:d.pages,categories:[]}}],options.ai!,env);
   if(result?.profile){d.profile=result.profile;await applyUnderstanding(pool,db,brand.id,result.profile,d.pages,run.kind);addSuggestionLeads();}
   else{const step=(await pool.query("SELECT status FROM brand_onboarding_steps WHERE run_id=$1 AND key='understanding'",[run.id])).rows[0];if(step?.status==='queued'){await update(undefined,'running',5000);return true;}d.pendingAI=true;}
  }catch(e){await fail('understanding',e);d.skipAI=true;}
  await update('pages');return true;
 }
 if(run.phase==='pages'){
  if(!env.META_ACCESS_TOKEN?.trim()){d.sourceErrors.pages='Meta is not configured. Other discovery sources are continuing.';await record('pages','paused',d.sourceErrors.pages);await update('discovery');return true;}
  const existing=(await pool.query("SELECT page_ids FROM watchlists WHERE workspace_id=$1 AND brand_key=$1 AND platform='Meta' AND enabled AND jsonb_array_length(page_ids)>0",[brand.id])).rows;
  if(existing.length){await record('pages','complete','Saved Page identities are used.',existing.flatMap(r=>r.page_ids).length);await update('discovery');return true;}
  try{if(!d.pagesSearched){const result=await options.meta!.pages(d.name);d.ownPages=result.pages;d.pagesSearched=true;await update();return true;}
   const page=await options.meta!.ads(d.name,d.ownAfter||null,false,undefined,d.ownPageSize||100),merged=mergeDiscoveredPages(d.ownPages,page.rows,d.domain,d.ownSearchSeen||[]);d.ownPages=merged.pages;d.ownSearchSeen=merged.seen;d.ownAfter=page.after;d.ownSearchPages=(d.ownSearchPages||0)+1;
   if(page.after&&d.ownSearchPages<3){await update();return true;}
   d.ownMatches=rankIdentity(d.ownPages,d.name,d.domain);await applyOwnPages(pool,db,brand.id,d.ownMatches.filter((p:any)=>p.highConfidence));await record('pages',d.ownMatches.some((p:any)=>p.highConfidence)?'complete':'needs_review','',d.ownMatches.filter((p:any)=>p.highConfidence).length);
  }catch(e){await fail('pages',e);}
  await update('discovery');return true;
 }
 const keywords=discoverySeeds(readBrand(db,brand.id)?.primaryCategories||d.profile?.categories||[],d.pages,brand.discoveryKeywords||d.profile?.keywords||[]);
 if(run.phase==='discovery'){
  if(!env.META_ACCESS_TOKEN?.trim()){d.sourceErrors.meta_discovery='Meta needs its token in Render. Other discovery sources are continuing.';await record('meta_discovery','paused',d.sourceErrors.meta_discovery);await update('discovery-tiktok');return true;}
  const index=d.keywordIndex||0;
  if(index<keywords.length){try{const page=await options.meta!.ads(keywords[index],d.searchAfter||null,true,undefined,d.searchPageSize||100),merged=mergeDiscoveredPages(d.competitorPages,page.rows,null,d.searchSeen||[]);d.competitorPages=merged.pages;d.searchSeen=merged.seen;d.searchPages=(d.searchPages||0)+1;
    if(page.after&&d.searchPages<3&&d.searchSeen.length<3000)d.searchAfter=page.after;else{d.keywordIndex=index+1;d.searchAfter=null;d.searchPages=0;}
    await record('meta_discovery','running','',d.competitorPages.length);await update();return true;
   }catch(e){await fail('meta_discovery',e);d.keywordIndex=keywords.length;}
  }
  for(const lead of metaLeads(rankIdentity(d.competitorPages,d.name,d.domain),d.domain)){
   lead.pages=rankIdentity(lead.pages,lead.name,lead.domain);mergeLead(d.leads,lead);
  }
  if(!d.sourceErrors.meta_discovery)await record('meta_discovery','complete','',d.leads.length);
  await update('discovery-tiktok');return true;
 }
 const tik=options.tiktok||new TikTokCommercialConnector({env,beforeRequest:()=>tikTokSlot(pool)});
 if(run.phase==='discovery-tiktok'){
  if(!tiktokCommercialStatus(env).configured){d.sourceErrors.tiktok_discovery='TikTok needs its client keys in Render. Other discovery sources are continuing.';await record('tiktok_discovery','paused',d.sourceErrors.tiktok_discovery);await update('discovery-saved');return true;}
  if(d.tiktokPending?.length){const id=d.tiktokPending[0];try{const lead=tikTokLead(await tik.detail(id),d.domain);if(lead)mergeLead(d.leads,lead);}catch(e){await fail('tiktok_discovery',e);}d.tiktokPending.shift();await update();return true;}
  const index=d.tiktokKeyword||0;
  if(index<keywords.length){try{d.tiktokWindow||=tikTokPublishedWindow(options.now?.()||new Date());const page=await tik.page({searchTerm:keywords[index].slice(0,50),countries:['GB'],publishedFrom:d.tiktokWindow.from,publishedTo:d.tiktokWindow.to,status:'ACTIVE',maxCount:10,...(d.tiktokCursor?{cursor:d.tiktokCursor}:{})});
    const seen=new Set<string>(d.tiktokAdvertisers||[]);d.tiktokPending=[];
    for(const ad of page.ads){if(!ad.advertiserId||seen.has(ad.advertiserId))continue;seen.add(ad.advertiserId);const lead=tikTokLead(ad,d.domain);if(lead)mergeLead(d.leads,lead);else d.tiktokPending.push(ad.id);}
    d.tiktokAdvertisers=[...seen].slice(0,150);d.tiktokPages=(d.tiktokPages||0)+1;
    if(page.cursor&&d.tiktokPages<2)d.tiktokCursor=page.cursor;else{d.tiktokKeyword=index+1;d.tiktokCursor=null;d.tiktokPages=0;}
    await record('tiktok_discovery','running','',d.leads.filter((l:CompetitorLead)=>l.tiktokIds?.length).length);await update();return true;
   }catch(e){await fail('tiktok_discovery',e);d.tiktokKeyword=keywords.length;}
  }
  if(!d.sourceErrors.tiktok_discovery)await record('tiktok_discovery','complete','',d.leads.filter((l:CompetitorLead)=>l.tiktokIds?.length).length);
  await update('discovery-saved');return true;
 }
 if(run.phase==='discovery-saved'){
  const saved=await savedCategoryLeads(pool,db,brand.id,d.domain,keywords);for(const l of saved.leads)mergeLead(d.leads,l);d.mentions=saved.mentions;d.mentionIndex=0;
  addSuggestionLeads();await record('organic_discovery','complete','Saved category posts and website/review co-mentions were checked.',saved.leads.length);await update('discovery-mentions');return true;
 }
 if(run.phase==='discovery-mentions'){
  const mention=(d.mentions||[])[d.mentionIndex||0];if(mention&&d.mentionIndex<8&&env.META_ACCESS_TOKEN?.trim()){
   try{const found=await options.meta!.pages(mention.name);for(const p of found.pages){const domain=p.website;if(domain&&!sameDomain(domain,d.domain))mergeLead(d.leads,{name:p.name,domain,pages:rankIdentity([p],p.name,domain),source:'co_mention',examples:[mention.example],organicPosts:1});}}catch(e){await fail('organic_discovery',e);}
   d.mentionIndex=(d.mentionIndex||0)+1;await update();return true;
  }
  d.candidateDomains=d.leads.slice(0,24);d.candidateIndex=0;await update('competitors');return true;
 }
 if(run.phase==='competitors'){
  d.visits=(d.visits||0)+1;if(d.pendingAI&&d.visits%4===0){await pollUnderstanding();for(const l of d.leads)if(!d.candidateDomains.some((c:CompetitorLead)=>sameDomain(c.domain,l.domain))&&d.candidateDomains.length<24)d.candidateDomains.push(l);await update();return true;}
  const lead=d.candidateDomains[d.candidateIndex];
  if(lead){if(d.candidateSites[lead.domain]){d.candidateIndex++;await update();return true;}
   if((await pool.query("SELECT 1 FROM brand_onboarding_choices WHERE workspace_id=$1 AND domain=$2 AND action='removed'",[brand.id,lead.domain])).rowCount){d.candidateIndex++;await update();return true;}
   const work=d.candidateWeb?.domain===lead.domain?d.candidateWeb:{domain:lead.domain,pages:[],queue:['https://'+lead.domain+'/'],failed:[]};d.candidateWeb=work;
   if(work.queue.length&&work.pages.length<5){const url=work.queue.shift();try{work.pages.push(await readWebsite(url,lead.domain,options.website));work.queue=[...new Set([...work.queue,...crawlLinks(work.pages,lead.domain)])].filter(x=>!work.failed.includes(x)&&!work.pages.some((p:WebsitePage)=>p.url===x)).slice(0,5-work.pages.length);}catch(e){work.failed.push(url);if((e as any)?.code)throw e;}await update();return true;}
   d.candidateSites[lead.domain]=work.pages;d.candidateWeb=null;d.candidateIndex++;await update();return true;
  }
  d.choices=d.candidateDomains.flatMap((l:CompetitorLead)=>{const c=chooseCompetitor(l,d.candidateSites[l.domain]||[],{domain:d.domain,categories:readBrand(db,brand.id)?.primaryCategories||d.profile.categories,pages:d.pages,audience:d.profile?.audience},d.candidateProfiles[l.domain]);return c?[c]:[];});
  await update('apply');return true;
 }
 if(run.phase==='apply'){
  const removed=new Set((await pool.query("SELECT domain FROM brand_onboarding_choices WHERE workspace_id=$1 AND action='removed'",[brand.id])).rows.map(r=>r.domain));
  const sorted=topCompetitors(d.choices.filter((c:CompetitorChoice)=>!removed.has(c.domain))),current=readBrand(db,brand.id)!,saved=new Set(current.competitorProfiles?.map(c=>c.domain)||[]);
  if(run.kind==='monthly'){d.choices=sorted.filter(c=>!saved.has(c.domain)).slice(0,10).map(c=>({...c,state:'suggested'}));await record('competitors','complete','',d.choices.length);await update('complete',d.choices.length?'needs_review':'complete');return true;}
  const automatic=sorted.filter(c=>c.state==='automatic'&&!saved.has(c.domain)).slice(0,Math.max(0,5-current.competitors.length));
  for(const c of automatic){c.brandKey=competitorBrandKey(db,brand.id,c);await applyCompetitor(pool,db,brand.id,c);await enqueueCompetitorIdentity(pool,brand.id,c);await handoffCompetitor(pool,db,brand.id,c,env);}
  if(automatic.length)await enqueueCreativeIndex(pool,brand.id);
  const added=new Set([...saved,...automatic.map(c=>c.domain)]);d.choices=[...sorted.filter(c=>added.has(c.domain)),...sorted.filter(c=>!added.has(c.domain)).slice(0,10).map(c=>({...c,state:c.state==='automatic'?'suggested':c.state}))];
  await record('competitors','complete','',readBrand(db,brand.id)!.competitors.length);await update(d.refined?'enrichment':'refine');return true;
 }
 if(run.phase==='refine'){
  if(d.pendingAI){await pollUnderstanding();if(d.pendingAI){await update(undefined,'running',30000);return true;}
   const extra=d.leads.filter((l:CompetitorLead)=>!d.candidateDomains.some((c:CompetitorLead)=>sameDomain(c.domain,l.domain)));if(extra.length){d.candidateDomains=[...d.candidateDomains,...extra].slice(0,24);d.candidateIndex=0;await update('competitors');return true;}
  }
  if(!d.skipAI&&env.GEMINI_API_KEY?.trim()){
   const pending=d.candidateDomains.filter((l:CompetitorLead)=>d.candidateSites[l.domain]?.length&&!d.candidateProfiles[l.domain]);
   if(pending.length){const requests=pending.map((l:CompetitorLead)=>({key:hash(l.domain),input:{name:l.name,domain:l.domain,pages:d.candidateSites[l.domain],categories:readBrand(db,brand.id)?.primaryCategories||d.profile.categories}})),key='competitor:'+hash(requests.map((r:any)=>r.key)).slice(0,20);
    try{const results=await profileBatchStep(pool,run.id,key,requests,options.ai!,env);if(!results){await update(undefined,'running',30000);return true;}for(const l of pending)d.candidateProfiles[l.domain]=results[hash(l.domain)]||publicUnderstanding(l.name,d.candidateSites[l.domain],d.profile.categories);}catch(e){await fail('competitors',e);d.skipAI=true;}
    d.refined=true;d.candidateIndex=0;await update('competitors');return true;
   }
  }
  d.refined=true;await update('enrichment');return true;
 }
 if(run.phase==='enrichment'){
  const {readMediaCoverage}=await import('../ad-media/coverage.js'),{countTaggedAds}=await import('../public-categories/jobs.js');
  const coverage=await readMediaCoverage(pool,brand.id),ads=coverage.reduce((n,c)=>n+c.official,0),images=coverage.reduce((n,c)=>n+c.images,0),tagged=await countTaggedAds(pool,brand.id);
  const states=(await pool.query("SELECT r.status FROM collection_runs r JOIN watchlists w ON w.id=r.watchlist_id WHERE w.workspace_id=$1 AND w.enabled AND r.config->>'revision'=w.revision::text",[brand.id])).rows;
  const active=states.some(r=>['queued','running'].includes(r.status)),failed=states.some(r=>['failed','paused','not_connected'].includes(r.status));
  await record('collection',active?'running':failed?'paused':states.length?'complete':'needs_review',states.length?'':'Source identities or collection settings need attention.',ads);
  await record('media',images>=ads&&ads>0?'complete':active?'running':'needs_review',`${images.toLocaleString('en-GB')} of ${ads.toLocaleString('en-GB')} ads with previews`,images);
  await record('tagging',tagged>=ads&&ads>0?'complete':active?'running':'needs_review',`${tagged.toLocaleString('en-GB')} of ${ads.toLocaleString('en-GB')} ads tagged`,tagged);
  const index=(await pool.query('SELECT status FROM creative_index_jobs WHERE workspace_id=$1 ORDER BY created_at DESC LIMIT 1',[brand.id])).rows[0];
  await record('comparisons',index?.status==='complete'&&tagged>0?'complete':'needs_review','Comparisons use saved category and format groups.');
  if(active){await update(undefined,'running',30000);return true;}
  await update('complete',!states.length||failed||Object.keys(d.sourceErrors).length||d.choices.some((c:CompetitorChoice)=>c.state==='needs_review')?'needs_review':'complete');return true;
 }
 return false;
}
