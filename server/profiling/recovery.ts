import type pg from 'pg';
import type {DatabaseSync} from 'node:sqlite';
export const PROFILE_TRANSPORT='compact-json-v1';
/** Only a confirmed unbilled schema rejection is eligible for a fresh attempt. */
export function rejectedProfileSchema(native:any,reason=''){
 const attempts=Array.isArray(native?.attempts)?native.attempts:[],accounting=native?.accounting||attempts.at(-1)?.accounting;
 const text=[reason,native?.error,native?.errorMessage,...attempts.map((a:any)=>a.diagnostic?.message)].filter(v=>typeof v==='string').join(' ');
 const status=native?.diagnostic?.httpStatus||attempts.at(-1)?.diagnostic?.httpStatus;
 return Boolean((status===400||/HTTP 400|INVALID_ARGUMENT/.test(text))&&/too many states|schema.{0,120}constraint/i.test(text)&&accounting?.requestAttempts>0&&accounting.rejectedAttempts===accounting.requestAttempts&&accounting.reservedCostGbp===0);
}
export async function recoverProfileSchemaRejections(pool:pg.Pool,db:DatabaseSync){
 const jobs=(await pool.query("SELECT j.*,f.last_error->>'message' failure FROM creative_profile_jobs j LEFT JOIN worker_job_failures f ON f.job_type='profiling' AND f.job_id=j.id WHERE j.status='paused' AND j.transport_version<>$1 AND j.native_attempt IS NOT NULL AND (j.lease_until IS NULL OR j.lease_until<now()) ORDER BY j.created_at LIMIT 500",[PROFILE_TRANSPORT])).rows;
 let recovered=0;
 for(const j of jobs){let native:any;
  for(const table of ['video_jobs','image_analysis_attempts'])if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table)){
   const row=db.prepare(`SELECT data FROM ${table} WHERE id=? AND brand_id=?`).get(j.native_attempt,j.workspace_id) as {data:string}|undefined;
   if(row)try{native=JSON.parse(row.data);break;}catch{}
  }
  if(!rejectedProfileSchema(native,[j.error,j.failure].filter(Boolean).join(' ')))continue;
  const changed=await pool.query("UPDATE creative_profile_jobs SET status='queued',native_attempt=NULL,paid_dispatch_in_flight=false,transport_version=$2,error='The earlier request was rejected without charge. Retrying with the compact schema.',available_at=now(),lease_owner=NULL,lease_until=NULL WHERE id=$1 AND status='paused' AND transport_version<>$2 AND (lease_until IS NULL OR lease_until<now()) RETURNING id",[j.id,PROFILE_TRANSPORT]);
  if(changed.rowCount){recovered++;await pool.query("UPDATE worker_job_failures SET status='resolved',failures=0,next_attempt_at=NULL WHERE job_type='profiling' AND job_id=$1",[j.id]);}
 }
 return recovered;
}
