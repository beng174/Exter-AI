import {stepCommerce} from '../commerce/jobs.js';
import {queueTerritoryClusters,applyTerritoryAliases} from './clusters.js';
import {stepShop} from '../shop/jobs.js';
import {randomUUID} from 'node:crypto';
import type pg from 'pg';
import type {DatabaseSync} from 'node:sqlite';
import {readBrand} from '../db.js';
import {configuredCreativeCompetitors} from '../demo/creative-competitors.js';
import {mediaBrokerConfig} from '../ad-media/api.js';
import {brokerAcknowledgement,type WorkerObserver} from '../infrastructure/worker-diagnostics.js';
import {workerClaimGate} from '../infrastructure/worker-recovery.js';
import {assertProxySupport} from '../connectors/http.js';
import {syncDecisionItems,adoptProfiles} from './sync.js';
import {createProfileBatch,stepDecisionBatch} from './batches.js';
import {DecisionProvider} from './provider.js';
import {queueNarratives,syncReviewItems} from './narratives.js';
export async function enqueueDecision(pool:Pick<pg.Pool,'query'>,workspace:string){await pool.query('INSERT INTO decision_workers(id,workspace_id) VALUES($1,$2) ON CONFLICT(workspace_id) DO UPDATE SET available_at=LEAST(decision_workers.available_at,now())',[randomUUID(),workspace]);}
export async function stepDecision(pool:pg.Pool,db:DatabaseSync,workspace:string,options:{env?:Record<string,string|undefined>;provider?:DecisionProvider}={}){
 const brand=readBrand(db,workspace);if(!brand||brand.mode==='demo')return false;const keys=[workspace,...configuredCreativeCompetitors(db,brand).map(c=>c.brandId||c.key)];
 await stepShop(pool,workspace,{env:options.env});
 await stepCommerce(pool,workspace,options.env);
 await syncDecisionItems(pool,db,workspace,keys,100);await syncReviewItems(pool,db,workspace,keys);await adoptProfiles(pool,workspace);await applyTerritoryAliases(pool,workspace);
 const batch=(await pool.query("SELECT * FROM decision_batches WHERE workspace_id=$1 AND status IN ('queued','running','starting') AND available_at<=now() ORDER BY created_at LIMIT 1",[workspace])).rows[0];
 if(batch){await stepDecisionBatch(pool,batch,{...options,db});return true;}
 const active=(await pool.query("SELECT 1 FROM decision_batches WHERE workspace_id=$1 AND status IN ('queued','running','starting','uncertain','paused') LIMIT 1",[workspace])).rowCount;
 if(!active){if(!await createProfileBatch(pool,db,workspace,options.env)&&!await queueTerritoryClusters(pool,workspace))await queueNarratives(pool,workspace,keys);}
 return true;
}
export async function workDecisionOnce(pool:pg.Pool,options:WorkerObserver&{env?:Record<string,string|undefined>;fetch?:typeof fetch}={}){
 const env=options.env||process.env,config=mediaBrokerConfig(env);if(!config)return false;
 await pool.query(`INSERT INTO decision_workers(id,workspace_id) SELECT md5(workspace_id),workspace_id FROM (SELECT DISTINCT workspace_id FROM web_creative_index UNION SELECT DISTINCT workspace_id FROM organic_accounts UNION SELECT DISTINCT workspace_id FROM shop_accounts UNION SELECT DISTINCT workspace_id FROM creator_commerce_jobs) w ON CONFLICT(workspace_id) DO NOTHING`);
 const owner=randomUUID(),row=(await pool.query(`UPDATE decision_workers SET lease_owner=$1,lease_until=now()+interval '5 minutes' WHERE id=(SELECT j.id FROM decision_workers j WHERE j.status='queued' AND j.available_at<=now() AND (lease_until IS NULL OR lease_until<now()) AND ${workerClaimGate('decision','j.id')} ORDER BY available_at FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`,[owner])).rows[0];if(!row)return false;
 options.onClaim?.({id:row.id,owner,workspaceId:row.workspace_id,status:row.status});try{assertProxySupport(Boolean(options.fetch),env);const response=await(options.fetch||fetch)(`${config.origin}/api/decision/step/${row.id}/${owner}`,{method:'POST',headers:{'X-Exter-Ad-Media-Token':config.token},redirect:'error',signal:AbortSignal.timeout(240000)});await brokerAcknowledgement(response);return true;}finally{await pool.query("UPDATE decision_workers SET lease_owner=NULL,lease_until=NULL,available_at=now()+interval '5 seconds' WHERE id=$1 AND lease_owner=$2",[row.id,owner]);}
}
