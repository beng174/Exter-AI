import type pg from 'pg';
import {JOB_TABLES,QUEUE_JOB_ID} from './worker-recovery.js';
import type {WorkerJobType} from '../../shared/worker-health.js';

/** Known old protocol errors only. Paid identities, reserves and checkpoints stay intact. */
export async function recoverWorkerProtocol(pool:pg.Pool){
 const c=await pool.connect();
 try{await c.query('BEGIN');await c.query("SET LOCAL lock_timeout='2s'; SET LOCAL statement_timeout='15s'");
  await c.query("UPDATE worker_job_failures SET status='resolved',failures=0,next_attempt_at=NULL WHERE job_type='index' AND job_id IN(SELECT id FROM creative_index_jobs WHERE workspace_id LIKE 'demo-competitor:%')");
  const retired=await c.query("DELETE FROM creative_index_jobs WHERE workspace_id LIKE 'demo-competitor:%' RETURNING id");
  const failures=(await c.query(`SELECT job_type,job_id,resume_status FROM worker_job_failures WHERE status IN ('paused','retrying') AND last_error->>'message' IN ('The web step acknowledgement exceeded its size limit.','The web step acknowledgement was invalid.') FOR UPDATE`)).rows;
  for(const f of failures){const table=JOB_TABLES[f.job_type as WorkerJobType];if(!table)continue;
   if(f.job_id!==QUEUE_JOB_ID)await c.query(`UPDATE ${table} SET status=CASE WHEN status='paused' THEN CASE WHEN $2::text IN ('running','starting') THEN $2 ELSE 'queued' END ELSE status END,available_at=now(),lease_owner=NULL,lease_until=NULL WHERE id=$1 AND (lease_until IS NULL OR lease_until<now()) AND status NOT IN ('complete','uncertain','review_required','cancelled','superseded')`,[f.job_id,f.resume_status]);
   await c.query("UPDATE worker_job_failures SET status='resolved',failures=0,next_attempt_at=NULL,resume_status=NULL WHERE job_type=$1 AND job_id=$2",[f.job_type,f.job_id]);
  }
  const timeouts=(await c.query(`UPDATE creative_index_jobs j SET chunk_size=greatest(25,floor(j.chunk_size/2.0)::integer),status='queued',available_at=now(),lease_owner=NULL,lease_until=NULL,last_error='Resuming with a smaller indexing chunk after a saved timeout.' FROM worker_job_failures f WHERE f.job_type='index' AND f.job_id=j.id AND f.status='paused' AND f.last_error->>'code'='57014' AND j.chunk_size>25 AND j.timeout_count=0 AND (j.lease_until IS NULL OR j.lease_until<now()) RETURNING j.id`)).rows;
  for(const j of timeouts)await c.query("UPDATE worker_job_failures SET status='resolved',failures=0,next_attempt_at=NULL WHERE job_type='index' AND job_id=$1",[j.id]);
  await c.query('COMMIT');return {acknowledgements:failures.length,timeouts:timeouts.length,retired:retired.rowCount||0};
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
