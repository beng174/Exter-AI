import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import express from 'express';
import {createServer} from 'node:http';
import {creativeFixture} from './fixtures/creative-sql.js';
import {recoverWorkerProtocol} from '../server/infrastructure/protocol-recovery.js';
import {indexCreativeChunk,firstIndexCheckpoint} from '../server/infrastructure/creative-index.js';
import {attachCreativeIndexStep,enqueueCreativeIndex} from '../server/infrastructure/creative-index-jobs.js';
import {stepDecisionBatch} from '../server/decision/batches.js';
import {DecisionProvider} from '../server/decision/provider.js';

test('WR-01/04 recovery resumes old acknowledgement failures once and removes only obsolete queue rows',async()=>creativeFixture(async p=>{
 await p.query("INSERT INTO creative_index_jobs(id,workspace_id,status,processed,checkpoint) VALUES('index','workspace','paused',125,'{\"phase\":\"official\",\"key\":[\"workspace\",\"Meta\",\"1000125\"]}'),('old','demo-competitor:old-a','queued',0,NULL)");
 await p.query("INSERT INTO decision_workers(id,workspace_id,status) VALUES('decision','workspace','paused')");
 const message='The web step acknowledgement exceeded its size limit.';
 for(const [type,id] of [['index','index'],['decision','decision']])await p.query("INSERT INTO worker_job_failures(job_type,job_id,workspace_id,failures,status,last_error,resume_status) VALUES($1,$2,'workspace',3,'paused',$3,'queued')",[type,id,JSON.stringify({message})]);
 const result=await recoverWorkerProtocol(p);assert.equal(result.acknowledgements,2);assert.equal(result.retired,1);
 const job=(await p.query("SELECT * FROM creative_index_jobs WHERE id='index'")).rows[0];assert.equal(job.status,'queued');assert.equal(job.processed,125);assert.equal(job.checkpoint.key[2],'1000125');
 assert.equal((await p.query('SELECT count(*)::integer n FROM ad_observations')).rows[0].n,12);
 await enqueueCreativeIndex(p,'demo-competitor:old-a');assert.equal((await p.query("SELECT count(*)::integer n FROM creative_index_jobs WHERE workspace_id LIKE 'demo-competitor:%'")).rows[0].n,0);
 assert.deepEqual(await recoverWorkerProtocol(p),{acknowledgements:0,timeouts:0,retired:0});
},12));

test('WR-03 a real statement timeout reduces only the failed chunk and keeps earlier commits',async()=>creativeFixture(async(p,db,b,g)=>{
 const checkpoint={...firstIndexCheckpoint(),phase:'official' as const};
 const first=await indexCreativeChunk(p,db,b,[],g,{checkpoint,chunkSize:50});assert.equal(first.processed,50);
 const owner=randomUUID();await p.query("INSERT INTO creative_index_jobs(id,workspace_id,status,checkpoint,processed,chunk_size,lease_owner,lease_until) VALUES($1,$1,'running',$2,50,500,$3,now()+interval '5 minutes')",[b.id,JSON.stringify(first.checkpoint),owner]);
 const app=express();app.locals.creativeGallery=g;attachCreativeIndexStep(app,db,()=>p,{EXTER_AD_MEDIA_BROKER_TOKEN:'fixture-broker-key-'.repeat(3)},{beforeWrite:async c=>{await c.query("SET LOCAL statement_timeout='5ms'");await c.query('SELECT pg_sleep(.03)');}});
 const server=createServer(app);await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));const port=(server.address() as any).port;
 try{const response=await fetch(`http://127.0.0.1:${port}/api/creative-index/step/${b.id}/${owner}`,{method:'POST',headers:{'X-Exter-Ad-Media-Token':'fixture-broker-key-'.repeat(3)}});assert.equal(response.status,200);assert.deepEqual(await response.json(),{worked:true});
  const row=(await p.query('SELECT * FROM creative_index_jobs WHERE id=$1',[b.id])).rows[0];assert.equal(row.chunk_size,250);assert.equal(row.processed,50);assert.deepEqual(row.checkpoint,first.checkpoint);assert.equal(row.timeout_count,1);
  assert.equal((await p.query('SELECT count(*)::integer n FROM web_creative_index')).rows[0].n,50);
  const next=await indexCreativeChunk(p,db,b,[],g,{checkpoint:row.checkpoint,chunkSize:row.chunk_size});assert.equal(next.processed,70);assert.equal((await p.query('SELECT count(*)::integer n FROM web_creative_index')).rows[0].n,120);
 }finally{await new Promise<void>(r=>server.close(()=>r()));}
},120));

test('WR-05 a rejected pain proposal saves its actual safe reason and releases only its rejected hold',async()=>creativeFixture(async p=>{
 await p.query("UPDATE budget_settings SET monthly_budget_gbp=10 WHERE cost_type='inference'");
 const id=randomUUID(),env={GEMINI_API_KEY:'fixture-private-key',GEMINI_REQUEST_RESERVE_GBP:'.1',EXTER_AD_MEDIA_GBP_PER_USD:'1'};
 const run={id,workspace_id:'workspace',kind:'vocabulary',status:'queued',items:[{key:'pain',category:'candles',quotes:[],request:{key:'pain',prompt:'Fixture labels only',data:{category:'candles'}}}]};
 await p.query("INSERT INTO decision_batches(id,workspace_id,kind,items) VALUES($1,'workspace','vocabulary',$2)",[id,JSON.stringify(run.items)]);
 const provider=new DecisionProvider({env,fetch:async()=>Response.json({error:{code:400,status:'INVALID_ARGUMENT',message:'The request has an unsupported field. fixture-private-key https://private.example/secret'}},{status:400})});
 await stepDecisionBatch(p,run,{env,provider});const saved=(await p.query('SELECT * FROM decision_batches WHERE id=$1',[id])).rows[0];
 assert.equal(saved.status,'failed');assert.match(saved.error,/HTTP 400 INVALID_ARGUMENT.*unsupported field/);assert.equal(saved.provider_error.httpStatus,400);
 assert(!JSON.stringify(saved.provider_error).includes('fixture-private-key'));assert(!saved.error.includes('https://'));
 assert.equal((await p.query('SELECT status FROM cost_ledger WHERE id=$1',[saved.reservation_id])).rows[0].status,'released');
},0));
