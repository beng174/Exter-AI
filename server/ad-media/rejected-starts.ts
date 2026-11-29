import type pg from "pg";

/** A 401 response rejects dispatch. Network failures and unreadable successes do not. */
export async function releaseRejectedMediaStart(client:pg.PoolClient,id:string,owner?:string){
 await client.query('BEGIN');
 try{
  const run=(await client.query(`SELECT * FROM ad_media_runs WHERE id=$1 AND platform='Meta'
   AND status IN ('starting','uncertain') AND actor_run_id IS NULL AND dataset_id IS NULL
   AND results=0 AND result_offset=0 AND returned_ads=0 AND matched_ads=0
   AND ($2::text IS NULL AND (lease_until IS NULL OR lease_until<=now()) OR lease_owner=$2 AND lease_until>now())
   FOR UPDATE`,[id,owner??null])).rows[0];
  if(!run?.reservation_id){await client.query('ROLLBACK');return false;}
  if(!owner){
   const failure=(await client.query("SELECT last_error FROM worker_job_failures WHERE job_type='media' AND job_id=$1 FOR UPDATE",[id])).rows[0]?.last_error;
   if(failure?.name!=='AdMediaError'||failure?.message!=='provider'||failure?.httpStatus!==401){await client.query('ROLLBACK');return false;}
  }
  await client.query("SELECT monthly_budget_gbp FROM budget_settings WHERE cost_type='data_providers' FOR UPDATE");
  const released=await client.query(`UPDATE cost_ledger SET cost_gbp=0,status='released'
   WHERE id=$1 AND cost_type='data_providers' AND provider='apify_ad_media' AND status='reserved' RETURNING id`,[run.reservation_id]);
  if(!released.rowCount){await client.query('ROLLBACK');return false;}
  // Keep the ledger row, initial hold, request IDs and diagnostics as history.
  await client.query(`UPDATE ad_media_runs SET status='paused',error_kind='configuration',
   input_details=COALESCE(input_details,'{}'::jsonb)||jsonb_build_object('rejectedHoldIds',COALESCE(input_details->'rejectedHoldIds','[]'::jsonb)||to_jsonb(reservation_id),'rejectedHttpStatus',401),
   reservation_id=NULL,available_at=now() WHERE id=$1`,[id]);
  await client.query('COMMIT');return true;
 }catch(error){await client.query('ROLLBACK');throw error;}
}

/** Explicit retry can recover old 401 starts from their controlled worker diagnostic. */
export async function recoverRejectedMediaStarts(pool:pg.Pool,workspace:string,brandKey:string|null=null){
 const ids=(await pool.query(`SELECT r.id FROM ad_media_runs r JOIN worker_job_failures f ON f.job_type='media' AND f.job_id=r.id
  WHERE r.workspace_id=$1 AND ($2::text IS NULL OR r.brand_key=$2) AND r.platform='Meta' AND r.status='uncertain'
   AND f.last_error->>'name'='AdMediaError' AND f.last_error->>'message'='provider' AND f.last_error->>'httpStatus'='401'
  ORDER BY r.started_at LIMIT 100`,[workspace,brandKey])).rows;
 let recovered=0;
 for(const row of ids){const client=await pool.connect();try{if(await releaseRejectedMediaStart(client,row.id))recovered++;}finally{client.release();}}
 return recovered;
}
