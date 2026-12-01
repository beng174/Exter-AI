import {createHash,randomBytes,randomUUID} from 'node:crypto';
import type pg from 'pg';
export interface ReadGrant {id:string;user:string;brands:string[];audience:'internal'|'client'}
export const personalDigest=(key:string)=>createHash('sha256').update(key).digest('hex');
export async function createReadGrant(pool:pg.Pool,user:string,brands:string[],audience:'internal'|'client',days=90){
 if(!user.trim()||user.length>100||!brands.length||brands.length>100||!['internal','client'].includes(audience)||!Number.isInteger(days)||days<1||days>365)throw new Error('Choose a user, brands and expiry.');
 const token='exter_read_'+randomBytes(32).toString('base64url'),id=randomUUID();await pool.query("INSERT INTO mcp_read_grants(id,user_name,token_hash,brand_ids,audience,expires_at) VALUES($1,$2,$3,$4,$5,now()+$6::integer*interval '1 day')",[id,user.trim(),personalDigest(token),[...new Set(brands)],audience,days]);return {id,token};
}
export async function authenticateReadGrant(pool:pg.Pool,key:string):Promise<ReadGrant|null>{
 if(!/^exter_read_[A-Za-z0-9_-]{43}$/.test(key))return null;
 const hash=personalDigest(key),r=(await pool.query('SELECT id,user_name,brand_ids,audience FROM mcp_read_grants WHERE token_hash=$1 AND revoked_at IS NULL AND expires_at>now()',[hash])).rows[0];if(!r)return null;
 const limit=(await pool.query("INSERT INTO mcp_read_limits(token_hash,minute,requests) VALUES($1,date_trunc('minute',now()),1) ON CONFLICT(token_hash,minute) DO UPDATE SET requests=mcp_read_limits.requests+1 RETURNING requests",[hash])).rows[0];if(limit.requests>60)throw Object.assign(new Error('Read limit reached. Try again in one minute.'),{status:429});
 await pool.query('UPDATE mcp_read_grants SET last_used_at=now() WHERE id=$1',[r.id]);await pool.query("DELETE FROM mcp_read_limits WHERE minute<now()-interval '2 minutes'");return {id:r.id,user:r.user_name,brands:r.brand_ids,audience:r.audience};
}
export async function grantStillLive(pool:pg.Pool,g:ReadGrant,w:string){return g.brands.includes(w)&&Boolean((await pool.query('SELECT 1 FROM mcp_read_grants WHERE id=$1 AND revoked_at IS NULL AND expires_at>now() AND $2=ANY(brand_ids) AND audience=$3',[g.id,w,g.audience])).rowCount);}
