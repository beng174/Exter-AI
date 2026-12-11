import {randomUUID} from 'node:crypto';
import type {Express} from 'express';
import type {DatabaseSync} from 'node:sqlite';
import type pg from 'pg';
import {readBrand} from '../db.js';

export interface LiveSessionInput {handle:string;brandName:string;title:string;startsAt:string;endsAt?:string|null;basis?:'announced'|'observed'|'official';offer?:string|null;sourcePostIds?:string[];sourceUrl?:string|null;teaserViews?:number|null;peakViewers?:number|null;gmv?:number|null;currency?:string|null;note?:string|null}
export interface LiveSessionView {id:string;handle:string;brandName:string;title:string;startsAt:string;endsAt:string|null;basis:'announced'|'observed'|'official';offer:string|null;sourcePostIds:string[];sourceUrl:string|null;teaserViews:number|null;peakViewers:number|null;gmv:number|null;currency:string|null;note:string|null}

const handleOk=(h:unknown)=>typeof h==='string'&&/^[a-z0-9._]{2,24}$/.test(h);
const num=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
const text=(v:unknown,max:number)=>typeof v==='string'&&v.trim()?v.trim().slice(0,max):null;

/** Upserts LIVE sessions for a workspace. Never invents a number: missing values stay NULL. */
export async function saveLiveSessions(pool:pg.Pool,workspace:string,sessions:LiveSessionInput[]){
  let saved=0;
  for(const s of sessions){
    const starts=new Date(s.startsAt);
    if(!handleOk(s.handle)||!text(s.title,200)||!Number.isFinite(starts.getTime()))continue;
    const ends=s.endsAt?new Date(s.endsAt):null;
    const url=text(s.sourceUrl,500);
    await pool.query(`INSERT INTO tiktok_live_sessions(id,workspace_id,handle,brand_name,title,starts_at,ends_at,basis,offer,source_post_ids,source_url,teaser_views,peak_viewers,gmv,currency,note)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
      ON CONFLICT(workspace_id,handle,starts_at) DO UPDATE SET brand_name=excluded.brand_name,title=excluded.title,ends_at=excluded.ends_at,basis=excluded.basis,offer=excluded.offer,source_post_ids=excluded.source_post_ids,source_url=excluded.source_url,teaser_views=excluded.teaser_views,peak_viewers=excluded.peak_viewers,gmv=excluded.gmv,currency=excluded.currency,note=excluded.note,updated_at=now()`,
      [randomUUID(),workspace,s.handle,text(s.brandName,120)||s.handle,text(s.title,200),starts.toISOString(),ends&&Number.isFinite(ends.getTime())?ends.toISOString():null,
       ['announced','observed','official'].includes(s.basis||'')?s.basis:'announced',text(s.offer,300),JSON.stringify((s.sourcePostIds||[]).filter(id=>/^\d{1,30}$/.test(id)).slice(0,20)),
       url&&url.startsWith('https://www.tiktok.com/')?url:null,num(s.teaserViews),num(s.peakViewers),num(s.gmv),s.currency&&/^[A-Z]{3}$/.test(s.currency)?s.currency:null,text(s.note,300)]);
    saved++;
  }
  return saved;
}

export async function readLiveSessions(pool:pg.Pool,workspace:string):Promise<LiveSessionView[]>{
  const rows=(await pool.query('SELECT * FROM tiktok_live_sessions WHERE workspace_id=$1 ORDER BY starts_at DESC LIMIT 200',[workspace])).rows;
  return rows.map(r=>({id:r.id,handle:r.handle,brandName:r.brand_name,title:r.title,startsAt:new Date(r.starts_at).toISOString(),endsAt:r.ends_at?new Date(r.ends_at).toISOString():null,basis:r.basis,offer:r.offer,sourcePostIds:r.source_post_ids||[],sourceUrl:r.source_url,teaserViews:r.teaser_views==null?null:Number(r.teaser_views),peakViewers:r.peak_viewers==null?null:Number(r.peak_viewers),gmv:r.gmv==null?null:Number(r.gmv),currency:r.currency,note:r.note}));
}

export function attachTikTokLives(app:Express,db:DatabaseSync,getPool:()=>pg.Pool){
  app.get('/api/tiktok/lives',async(req,res)=>{
    res.setHeader('Cache-Control','private, no-store');
    const id=typeof req.query.workspaceId==='string'?req.query.workspaceId:'';
    const brand=id&&id.length<200?readBrand(db,id):null;
    if(!brand||brand.mode==='demo'){res.status(404).json({error:'Choose a real workspace for TikTok LIVE.'});return;}
    if(!process.env.DATABASE_URL){res.json({sessions:[],configured:false});return;}
    try{res.json({sessions:await readLiveSessions(getPool(),id),configured:true});}
    catch{res.status(503).json({error:'TikTok LIVE sessions could not be read.'});}
  });
}
