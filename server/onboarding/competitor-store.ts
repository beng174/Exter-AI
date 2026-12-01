import {randomUUID} from 'node:crypto';
import type pg from 'pg';
import type {DatabaseSync} from 'node:sqlite';
import type {Brand} from '../../shared/types.js';
import type {CompetitorChoice,CompetitorView,CompetitorWorkspace,CompetitorPlatformStatus} from '../../shared/onboarding/types.js';
import {competitorInput} from '../../shared/onboarding/competitors.js';
import {sameDomain} from '../../shared/onboarding/rules.js';
import {readBrand} from '../db.js';
import {configuredCreativeCompetitors} from '../demo/creative-competitors.js';
import {applyCompetitor,competitorKey} from './store.js';
import {enqueueCollection,CollectionBusyError} from '../infrastructure/jobs.js';
import {metaLibraryEnabled} from '../connectors/meta-library.js';
import {tiktokCommercialStatus} from '../connectors/tiktok-commercial.js';
import {ensureTikTokTargets,enqueueTikTok} from '../tiktok/jobs.js';
import {ensureOrganicAccounts} from '../organic/store.js';
import {enqueueOrganic} from '../organic/jobs.js';
import {enqueueCreativeIndex} from '../infrastructure/creative-index-jobs.js';
import {enqueueDecision} from '../decision/jobs.js';
import {enqueueOnboarding} from './queue.js';

export function competitorBrandKey(db:DatabaseSync,workspace:string,choice:Pick<CompetitorChoice,'name'|'domain'|'brandKey'>){
 if(choice.brandKey)return choice.brandKey;
 const registered=(db.prepare('SELECT data FROM brands').all() as {data:string}[]).map(r=>JSON.parse(r.data) as Brand).find(b=>b.mode!=='demo'&&b.id!==workspace&&sameDomain(b.domain,choice.domain));
 const owner=readBrand(db,workspace),configured=owner&&configuredCreativeCompetitors(db,owner).find(c=>c.name.toLowerCase()===choice.name.toLowerCase());
 return registered?.id||configured?.brandId||configured?.key||competitorKey(choice.name);
}
export async function enqueueCompetitorIdentity(pool:pg.Pool,workspace:string,choice:CompetitorChoice){
 const c=await pool.connect();try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',['competitor-identity:'+workspace+':'+choice.domain]);
  const active=(await c.query("SELECT id FROM brand_onboarding_runs WHERE workspace_id=$1 AND data->>'manualDomain'=$2 AND status IN ('queued','running','paused','uncertain') ORDER BY created_at DESC LIMIT 1",[workspace,choice.domain])).rows[0];
  if(active){await c.query("UPDATE brand_onboarding_runs SET data=jsonb_set(data,'{manualChoice}',$2::jsonb),status=CASE WHEN status='paused' THEN 'queued' ELSE status END,available_at=now() WHERE id=$1",[active.id,JSON.stringify(choice)]);await c.query('COMMIT');return active.id;}
  const id=randomUUID(),data={version:2,manualDomain:choice.domain,manualChoice:choice,name:choice.name,domain:choice.domain,pages:[],queue:['https://'+choice.domain+'/'],failedUrls:[],ownPages:[],choices:[],competitorPages:[],searchSeen:[],candidateIndex:0,keywordIndex:0,searchAfter:null,searchPages:0};
  await c.query("INSERT INTO brand_onboarding_runs(id,workspace_id,kind,phase,data) VALUES($1,$2,'initial','manual-website',$3)",[id,workspace,JSON.stringify(data)]);await c.query('COMMIT');return id;
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
export async function handoffCompetitor(pool:pg.Pool,db:DatabaseSync,workspace:string,choice:CompetitorChoice,env=process.env){
 if(!readBrand(db,workspace)?.competitorProfiles?.some(c=>c.domain===choice.domain))return;
 const key=competitorBrandKey(db,workspace,choice),targets=[{key,name:choice.name,domain:choice.domain}];
 if(metaLibraryEnabled(env)&&env.META_ACCESS_TOKEN?.trim())for(const w of(await pool.query("SELECT w.id FROM watchlists w WHERE workspace_id=$1 AND brand_key=$2 AND platform='Meta' AND enabled AND NOT EXISTS(SELECT 1 FROM collection_runs r WHERE r.watchlist_id=w.id AND r.config->>'revision'=w.revision::text)",[workspace,key])).rows){try{await enqueueCollection(pool,w.id);}catch(e){if(!(e instanceof CollectionBusyError))throw e;}}
 if(tiktokCommercialStatus(env).configured){
  if(choice.tiktokAdvertiserIds?.length){const old=(await pool.query("SELECT * FROM watchlists WHERE workspace_id=$1 AND brand_key=$2 AND platform='TikTok' LIMIT 1",[workspace,key])).rows[0];
   if(!old)await pool.query("INSERT INTO watchlists(id,workspace_id,brand_key,platform,business_name,search_terms,page_ids,countries,enabled,managed_by,discovery) VALUES($1,$2,$3,'TikTok',$4,$5,$6,'[\"GB\"]',true,$7,$8)",[randomUUID(),workspace,key,choice.name.slice(0,50),JSON.stringify([choice.name.slice(0,50)]),JSON.stringify(choice.tiktokAdvertiserIds),choice.manualFields?.includes('tiktokAdvertiserId')?'manual':'onboarding',JSON.stringify({domain:choice.domain,name:choice.name,status:'confirmed',candidates:[]})]);
   else if(JSON.stringify(old.page_ids)!==JSON.stringify(choice.tiktokAdvertiserIds))await pool.query("UPDATE watchlists SET page_ids=$2,enabled=true,managed_by=$3,revision=revision+1 WHERE id=$1",[old.id,JSON.stringify(choice.tiktokAdvertiserIds),choice.manualFields?.includes('tiktokAdvertiserId')?'manual':'onboarding']);
  }
  await ensureTikTokTargets(pool,workspace,targets);
  for(const w of(await pool.query("SELECT id,enabled,page_ids FROM watchlists WHERE workspace_id=$1 AND brand_key=$2 AND platform='TikTok'",[workspace,key])).rows)if(w.enabled&&w.page_ids.length&&!(await pool.query("SELECT 1 FROM collection_runs r JOIN watchlists w ON w.id=r.watchlist_id WHERE w.id=$1 AND r.config->>'revision'=w.revision::text AND r.source='tiktok'",[w.id])).rowCount)await enqueueTikTok(pool,w.id);
 }
 await ensureOrganicAccounts(pool,workspace,targets,['TikTok','Instagram']);
 for(const a of(await pool.query('SELECT * FROM organic_accounts WHERE workspace_id=$1 AND brand_key=$2 AND deleted_at IS NULL',[workspace,key])).rows){
  const handle=a.platform==='TikTok'?choice.tiktokHandle:choice.instagramHandle;
  if(handle&&a.handle!==handle)await pool.query("UPDATE organic_accounts SET handle=$2,confirmed_by=$3,status='confirmed',revision=revision+CASE WHEN handle IS DISTINCT FROM $2 THEN 1 ELSE 0 END,enabled=CASE WHEN handle IS DISTINCT FROM $2 THEN false ELSE enabled END,approved_plan=CASE WHEN handle IS DISTINCT FROM $2 THEN NULL ELSE approved_plan END WHERE id=$1",[a.id,handle,choice.manualFields?.includes(a.platform==='TikTok'?'tiktokHandle':'instagramHandle')?'manual':'domain']);
  const current=(await pool.query('SELECT * FROM organic_accounts WHERE id=$1',[a.id])).rows[0];
  if(!current.handle&&!(await pool.query("SELECT 1 FROM organic_jobs WHERE account_id=$1 AND revision=$2 AND kind='discover'",[a.id,current.revision])).rowCount)await enqueueOrganic(pool,a.id,'discover');
  else if(current.enabled&&current.approved_plan&&!(await pool.query("SELECT 1 FROM organic_jobs WHERE account_id=$1 AND revision=$2 AND kind='collect'",[a.id,current.revision])).rowCount)await enqueueOrganic(pool,a.id,'collect');
 }
}
export async function saveManualCompetitor(pool:pg.Pool,db:DatabaseSync,workspace:string,input:Record<string,unknown>,env=process.env){
 const brand=readBrand(db,workspace);if(!brand||brand.mode==='demo')throw new Error('Choose a real workspace.');
 const value=competitorInput(input);if(sameDomain(value.domain,brand.domain))throw new Error('This is your own brand. Add a different website.');
 const previousDomain=typeof input.previousDomain==='string'?input.previousDomain:value.domain,prior=brand.competitorProfiles?.find(c=>c.domain===previousDomain);
 if(previousDomain!==value.domain&&!prior)throw new Error('Choose a saved competitor to edit.');
 if(prior&&prior.domain!==value.domain)await removeCompetitor(pool,db,workspace,prior.domain);
 const fields=['metaPageId','tiktokAdvertiserId','tiktokHandle','instagramHandle'] as const,manual=new Set(prior?.manualFields||[]);
 for(const f of fields)if(value[f]!==undefined){if(value[f])manual.add(f);else manual.delete(f);}
 const choice:CompetitorChoice={...(prior||{}),key:value.domain,name:value.name,domain:value.domain,brandKey:prior?.brandKey||competitorBrandKey(db,workspace,value),pageIds:value.metaPageId===undefined?prior?.pageIds||[]:value.metaPageId?[value.metaPageId]:[],tiktokAdvertiserIds:value.tiktokAdvertiserId===undefined?prior?.tiktokAdvertiserIds||[]:value.tiktokAdvertiserId?[value.tiktokAdvertiserId]:[],tiktokHandle:value.tiktokHandle===undefined?prior?.tiktokHandle:value.tiktokHandle,instagramHandle:value.instagramHandle===undefined?prior?.instagramHandle:value.instagramHandle,manualFields:[...manual],confidence:100,reasons:['Added by you. Source identities are checked separately.'],ukAds:prior?.ukAds||0,reach:prior?.reach??null,categories:prior?.categories||brand.primaryCategories||[],priceRange:prior?.priceRange||null,state:'confirmed',source:'manual'};
 await pool.query("INSERT INTO brand_onboarding_choices(workspace_id,domain,action) VALUES($1,$2,'added') ON CONFLICT(workspace_id,domain) DO UPDATE SET action='added',updated_at=now()",[workspace,value.domain]);
 for(const [field,platform] of [['metaPageId','Meta'],['tiktokAdvertiserId','TikTok']] as const)if(value[field]!==undefined){const ids=field==='metaPageId'?choice.pageIds:choice.tiktokAdvertiserIds||[];await pool.query("UPDATE watchlists SET enabled=false,revision=revision+1,managed_by='manual' WHERE workspace_id=$1 AND brand_key=$2 AND platform=$3 AND NOT(page_ids <@ $4::jsonb)",[workspace,choice.brandKey,platform,JSON.stringify(ids)]);}
 for(const [field,platform] of [['tiktokHandle','TikTok'],['instagramHandle','Instagram']] as const)if(value[field]!==undefined)await pool.query("UPDATE organic_accounts SET handle=$4,enabled=false,approved_plan=NULL,confirmed_by='manual',status=CASE WHEN $4::text IS NULL THEN 'needs_review' ELSE 'confirmed' END,revision=revision+1 WHERE workspace_id=$1 AND brand_key=$2 AND platform=$3 AND handle IS DISTINCT FROM $4",[workspace,choice.brandKey,platform,value[field]||null]);
 await applyCompetitor(pool,db,workspace,choice);const runId=await enqueueCompetitorIdentity(pool,workspace,choice);await handoffCompetitor(pool,db,workspace,choice,env);await enqueueCreativeIndex(pool,workspace);await enqueueDecision(pool,workspace);return {competitor:choice,runId};
}
export async function removeCompetitor(pool:pg.Pool,db:DatabaseSync,workspace:string,domain:string){
 const brand=readBrand(db,workspace),choice=brand?.competitorProfiles?.find(c=>c.domain===domain);if(!brand||!choice)throw new Error('Choose a saved competitor.');
 const c=await pool.connect(),key=competitorBrandKey(db,workspace,choice);try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[workspace]);
  await c.query("INSERT INTO brand_onboarding_choices(workspace_id,domain,action) VALUES($1,$2,'removed') ON CONFLICT(workspace_id,domain) DO UPDATE SET action='removed',updated_at=now()",[workspace,domain]);
  await c.query("UPDATE watchlists SET enabled=false,revision=revision+1 WHERE workspace_id=$1 AND brand_key=$2",[workspace,key]);
  await c.query("UPDATE organic_accounts SET enabled=false,revision=revision+1,approved_plan=NULL,status='paused' WHERE workspace_id=$1 AND brand_key=$2 AND deleted_at IS NULL",[workspace,key]);
  await c.query("UPDATE brand_onboarding_runs SET status='superseded',finished_at=now() WHERE workspace_id=$1 AND data->>'manualDomain'=$2 AND status NOT IN ('complete','uncertain')",[workspace,domain]);
  const latest=readBrand(db,workspace)!;db.prepare('UPDATE brands SET data=? WHERE id=?').run(JSON.stringify({...latest,competitors:latest.competitors.filter(n=>n.toLowerCase()!==choice.name.toLowerCase()),competitorProfiles:latest.competitorProfiles?.filter(c=>c.domain!==domain)}),workspace);
  await c.query('COMMIT');await enqueueCreativeIndex(pool,workspace);
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
export async function readCompetitors(pool:pg.Pool,db:DatabaseSync,workspace:string,env=process.env):Promise<CompetitorWorkspace>{
 const brand=readBrand(db,workspace);if(!brand||brand.mode==='demo')throw new Error('Choose a real workspace.');
 const configured=configuredCreativeCompetitors(db,brand),profiles=configured.map(c=>brand.competitorProfiles?.find(p=>p.name.toLowerCase()===c.name.toLowerCase())||{key:c.key,brandKey:c.brandId||c.key,name:c.name,domain:'',pageIds:[],confidence:100,reasons:['Saved in your watchlist. Add its website to finish setup.'],ukAds:0,reach:null,categories:[],priceRange:null,state:'confirmed',source:'manual'} as CompetitorChoice),keys=configured.map(c=>c.brandId||c.key);
 const [watches,organic,runs,discovery]=await Promise.all([
  pool.query(`SELECT w.*,r.status run_status,r.errors,r.last_successful_check,(SELECT count(DISTINCT o.native_id)::integer FROM ad_observations o JOIN collection_runs x ON x.id=o.run_id WHERE x.watchlist_id=w.id AND x.config->>'revision'=w.revision::text AND o.workspace_id=w.workspace_id) ads FROM watchlists w LEFT JOIN LATERAL(SELECT * FROM collection_runs r WHERE r.watchlist_id=w.id AND r.config->>'revision'=w.revision::text ORDER BY started_at DESC LIMIT 1)r ON true WHERE w.workspace_id=$1 AND w.brand_key=ANY($2::text[])`,[workspace,keys]),
  pool.query(`SELECT a.*,(SELECT count(*)::integer FROM organic_post_brands b WHERE b.account_id=a.id AND b.account_revision=a.revision) posts,(SELECT status FROM organic_jobs j WHERE j.account_id=a.id AND j.revision=a.revision ORDER BY started_at DESC LIMIT 1) run_status FROM organic_accounts a WHERE workspace_id=$1 AND brand_key=ANY($2::text[]) AND deleted_at IS NULL`,[workspace,keys]),
  pool.query("SELECT DISTINCT ON(data->>'manualDomain') data->>'manualDomain' domain,status FROM brand_onboarding_runs WHERE workspace_id=$1 AND data ? 'manualDomain' ORDER BY data->>'manualDomain',created_at DESC",[workspace]),
  pool.query("SELECT id,status,error_kind,jsonb_build_object('choices',data->'choices','sourceErrors',data->'sourceErrors') data FROM brand_onboarding_runs WHERE workspace_id=$1 AND NOT (data ? 'manualDomain') ORDER BY created_at DESC LIMIT 1",[workspace])]);
 const competitors:CompetitorView[]=profiles.map(choice=>{const key=competitorBrandKey(db,workspace,choice),rows=watches.rows.filter(w=>w.brand_key===key),accounts=organic.rows.filter(a=>a.brand_key===key),pending=runs.rows.some(r=>r.domain===choice.domain&&['queued','running'].includes(r.status));
  const statuses:CompetitorPlatformStatus[]=(['Meta','TikTok ads','TikTok organic','Instagram'] as const).map(platform=>{const isAds=platform==='Meta'||platform==='TikTok ads',r=isAds?rows.filter(w=>w.platform===(platform==='Meta'?'Meta':'TikTok')):accounts.filter(a=>a.platform===(platform==='Instagram'?'Instagram':'TikTok')),count=r.reduce((n,x)=>n+Number(isAds?x.ads:x.posts),0),collecting=r.some(x=>['queued','running','starting'].includes(x.run_status)),known=r.some(x=>isAds?x.page_ids.length>0:Boolean(x.handle)),complete=r.length>0&&r.every(x=>x.run_status==='complete');
   const needsCost=!isAds&&known&&r.some(x=>!x.approved_plan),reason=r.flatMap(x=>x.error?[x.error]:x.errors?.length?[x.errors[0].message]:[])[0]||(needsCost?'Review the public-post cost before collection.':!known?'Confirm an identity or enter it manually.':complete&&!count?'The completed source check found no activity.':pending?'Identity checks are queued.':'Source setup is ready.');
   return {platform,status:collecting?'Collecting':!known||needsCost?'Needs one click':complete&&!count?'No activity found':'Connected',reason,ads:isAds?count:0,posts:isAds?0:count,href:`/?view=data&brandId=${encodeURIComponent(workspace)}#${isAds?platform==='Meta'?'source-watchlist':'tiktok-advertisers':'organic-accounts'}`};
  });return {...choice,platforms:statuses,identityPending:pending};
 });
 const d=discovery.rows[0],saved=new Set(profiles.map(c=>c.domain)),removed=new Set((await pool.query("SELECT domain FROM brand_onboarding_choices WHERE workspace_id=$1 AND action='removed'",[workspace])).rows.map(r=>r.domain));
 return {workspaceId:workspace,competitors,suggestions:(d?.data?.choices||[]).filter((c:CompetitorChoice)=>!saved.has(c.domain)&&!removed.has(c.domain)&&c.state!=='removed').slice(0,10),discovery:d?{id:d.id,status:d.status,error:d.error_kind||null}:null};
}
