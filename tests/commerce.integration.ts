import test from 'node:test';
import assert from 'node:assert/strict';
import {creativeFixture} from './fixtures/creative-sql.js';
import {commerceFixture} from './fixtures/commerce.js';
import {amount} from '../shared/decision/commerce.js';
import {saveCommerce,commercePage,commerceRanks} from '../server/commerce/store.js';
import {commercePortfolio} from '../server/commerce/portfolio.js';
import {stepShop} from '../server/shop/jobs.js';
import {quoteCommerce,approveCommerce,stepCommerce} from '../server/commerce/jobs.js';
import {reserveCost} from '../server/infrastructure/budget.js';
const env={APIFY_TOKEN:'fixture-access',APIFY_TIKTOK_SHOP_ACTOR_ID:'fictional/public-commerce',APIFY_REQUEST_RESERVE_GBP:'1',EXTER_AD_MEDIA_GBP_PER_USD:'0.8'};
test('SP-04 public commerce works without a shop; ranges, currencies and sources stay separate',async()=>creativeFixture(async p=>{
 await saveCommerce(p,'workspace',[commerceFixture(),commerceFixture({handle:'other.creator',gmv:amount(800)}),commerceFixture({currency:'EUR',gmv:amount(99999)}),commerceFixture({sourceType:'marketplace',metric:'affiliate_gmv_14d',gmv:amount(null,1500,3000)})]);const page=await commercePage(p,'workspace');assert.equal(page.total,4);assert.equal((await commercePage(p,'another')).total,0);
 const cohorts=await commercePortfolio(p,'workspace'),gbp=cohorts.cohorts.find(c=>c.source_type==='public_estimate'&&c.currency==='GBP'),portfolio=await commercePortfolio(p,'workspace',gbp.id);assert.equal(portfolio.selected?.concentration?.top1,60);assert.equal(portfolio.selected?.concentration?.total,2000);const ranged=await commercePortfolio(p,'workspace',cohorts.cohorts.find(c=>c.source_type==='marketplace').id);assert.equal(ranged.selected?.concentration,null);assert.equal(ranged.selected?.ranged,1);
 const ranks=await commerceRanks(p,'workspace',['fictional.creator']);assert.equal(ranks[0].source_type,'marketplace');assert.equal(ranks[0].data.gmv.value,null);
},0));
test('SP-04 queued public lookup requires a current quote, durable paid ID and actual-cost reconciliation',async()=>creativeFixture(async p=>{
 await p.query("INSERT INTO decision_items(workspace_id,kind,platform,entity_id,brand_key,brand_name,source_updated,source_created,input,input_hash,status,category) VALUES('workspace','organic_post','TikTok','fixture-post','workspace','Fictional House',now(),now(),'{}','fixture','complete','candles')");const q=await quoteCommerce(p,'workspace',env);await assert.rejects(()=>approveCommerce(p,'workspace',['workspace'],'stale',env));const j=await approveCommerce(p,'workspace',['workspace'],q.hash,env);await assert.rejects(()=>approveCommerce(p,'workspace',['workspace'],q.hash,env));
 await p.query("UPDATE budget_settings SET monthly_budget_gbp=100 WHERE cost_type='data_providers'");const reservation=await reserveCost(p,'data_providers','apify',1);await p.query("INSERT INTO creator_provider_runs(reservation_id,workspace_id,phase,step,actor_id,actor_run_id,dataset_id,status,usage_usd,gbp_per_usd,started_at,commerce_job_id) VALUES($1,'workspace','commerce',0,'fictional~public-commerce','fixture-run','fixture-dataset','SUCCEEDED',.25,.8,now(),$2)",[reservation,j.id]);let starts=0;const source={run:async()=>{starts++;throw new Error();},page:async()=>[commerceFixture({from:q.from,to:q.to})]};await stepCommerce(p,'workspace',env,source);assert.equal(starts,0);assert.equal((await p.query('SELECT status FROM creator_commerce_jobs WHERE id=$1',[j.id])).rows[0].status,'complete');assert.equal((await commercePage(p,'workspace')).total,1);assert.equal((await p.query('SELECT cost_gbp::float8 cost,status FROM cost_ledger WHERE id=$1',[reservation])).rows[0].cost,.2);
},0));
test('SP-04 deleted public creators stay suppressed and official jobs stay off without approval',async()=>creativeFixture(async p=>{
 await p.query("INSERT INTO organic_suppression(workspace_id,platform,kind,value) VALUES('workspace','TikTok','author','fictional.creator')");await saveCommerce(p,'workspace',[commerceFixture()]);assert.equal((await commercePage(p,'workspace')).total,0);let calls=0;assert.equal(await stepShop(p,'workspace',{env:{TIKTOK_SHOP_APP_KEY:'fixture'},provider:{page:async()=>{calls++;}} as any}),false);assert.equal(calls,0);
},0));

test('SP-04 authorised marketplace reads need an enabled switch and seller scope; only saved observations leave the adapter',async()=>creativeFixture(async p=>{
 const {refreshMarketplace}=await import('../server/commerce/marketplace.js');let calls=0;const account={workspace_id:'workspace',status:'connected',scopes:['seller.creator_marketplace.read'],shop_cipher:'fixture-cipher',vault_ref:'fixture-ref'},provider={get:async()=>{calls++;return {creator:{username:'fictional.creator',selection_region:'GB',gmv_range:{min:100,max:200},units_sold:5}};}} as any,vault={get:async()=>({access_token:'fixture-access',expiresAt:Date.now()+60000})} as any;await assert.rejects(()=>refreshMarketplace(p,account,['fixture-id'],{env:{},provider,vault}));assert.equal(calls,0);const result=await refreshMarketplace(p,account,['fixture-id'],{env:{EXTER_TIKTOK_SHOP_ENABLED:'true'},provider,vault});assert.equal(result.saved,1);assert.equal((await commercePage(p,'workspace')).records[0].sourceType,'marketplace');assert(!JSON.stringify((await commercePage(p,'workspace'))).includes('fixture-access'));
},0));
