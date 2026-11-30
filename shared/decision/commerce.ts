import {emptyAdStats} from '../creator-performance.js';
import {z} from 'zod';
const number=z.number().finite().nonnegative();
export const commerceAmount=z.object({value:number.nullable(),min:number.nullable(),max:number.nullable()}).strict().refine(v=>(v.value===null||v.min===null&&v.max===null)&&(v.min===null||v.max===null||v.min<=v.max),'Use an exact amount or a valid range.');
const source=z.string().url().max(2000).refine(s=>{try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash;}catch{return false;}},'Use a permanent public source link.');
export const commerceRecordSchema=z.object({
 platform:z.literal('TikTok'),handle:z.string().regex(/^[a-z0-9._]{1,30}$/),country:z.literal('GB'),
 sourceType:z.enum(['public_estimate','marketplace','shop']),scopeType:z.enum(['all_brands','product','shop']).default('all_brands'),scopeId:z.string().max(200).nullable().default(null),sourceUrl:source,checkedAt:z.string().datetime(),
 from:z.string().date(),to:z.string().date(),currency:z.string().regex(/^[A-Z]{3}$/),
 metric:z.enum(['affiliate_gmv_14d','direct_content_gmv','public_estimated_gmv']),
 gmv:commerceAmount,items:commerceAmount,orders:number.nullable(),commission:number.nullable(),
 videoGmv:commerceAmount.nullable(),liveGmv:commerceAmount.nullable(),showcaseGmv:commerceAmount.nullable(),
 followers:number.int().nullable(),averageVideoViews:number.nullable(),averageLiveViews:number.nullable(),categories:z.array(z.string().max(160)).max(30),
 products:z.array(z.object({id:z.string().max(100),name:z.string().max(200),url:source,shopId:z.string().max(100).nullable(),brandKey:z.string().max(200).nullable(),gmv:commerceAmount.nullable(),items:commerceAmount.nullable()}).strict()).max(100),
 shops:z.array(z.object({id:z.string().max(100),name:z.string().max(200),url:source,brandKey:z.string().max(200).nullable()}).strict()).max(30),
 shopId:z.string().max(100).nullable(),definition:z.string().min(1).max(600)
}).strict().refine(v=>v.from<=v.to,'Dates are reversed.').refine(v=>v.sourceType!=='shop'||v.shopId!==null,'Shop outcomes need a shop.');
export type CreatorCommerce=z.infer<typeof commerceRecordSchema>;
export const amount=(value:number|null,min:number|null=null,max:number|null=null)=>({value,min,max});
export const commerceBasis=(r:Pick<CreatorCommerce,'sourceType'>)=>r.sourceType==='public_estimate'?'Estimated':'Observed';
export const commerceLabel=(r:Pick<CreatorCommerce,'sourceType'>)=>r.sourceType==='shop'?'GMV for this shop':r.sourceType==='marketplace'?'Marketplace GMV (all brands)':'Estimated GMV (public signals)';
/** Only identical attribution scopes may replace each other. Never sum sources. */
export function preferredCommerce(rows:CreatorCommerce[]){const rank={shop:3,marketplace:2,public_estimate:1},selected=new Map<string,CreatorCommerce>();for(const r of rows){const key=JSON.stringify([r.handle,r.platform,r.currency,r.from,r.to,r.metric,r.shopId,r.scopeType,r.scopeId]);const old=selected.get(key);if(!old||rank[r.sourceType]>rank[old.sourceType]||rank[r.sourceType]===rank[old.sourceType]&&r.checkedAt>old.checkedAt)selected.set(key,r);}return [...selected.values()];}
export function commercePercentile(values:number[],value:number|null){return value===null||!values.length?null:100*(values.filter(n=>n<value).length+values.filter(n=>n===value).length/2)/values.length;}
export function commerceFit(fit:number|null,gmv:number|null,items:number|null){const parts=[{label:'GMV in this sample',value:gmv,weight:40},{label:'Items sold in this sample',value:items,weight:25},{label:'Brief fit',value:fit,weight:35}],assessed=parts.filter(p=>p.value!==null),weight=assessed.reduce((n,p)=>n+p.weight,0);return {version:'commerce-fit-v1',score:weight?Math.round(assessed.reduce((n,p)=>n+p.value!*p.weight,0)/weight):null,coverage:weight/100,parts,basis:'Estimated'};}
export function commerceSignal(base:any,percentile:number|null,sample:number,sourceLabel:string){if(percentile===null)return base;base=base||{stats:emptyAdStats(),evidence:'No linked ad outcomes are available.',category:'',checkedAt:new Date().toISOString(),parts:[]};const weights:Record<string,number>={backing:20,repeat:10,response:10,audience:10,authenticity:10},parts=[...(base?.parts||[]).map((p:any)=>({...p,availableWeight:p.weight?weights[p.key]*p.availableWeight/p.weight:0,weight:weights[p.key]})),{key:'commerce',label:sourceLabel,value:percentile,weight:40,availableWeight:40,reason:`Compared with ${sample.toLocaleString('en-GB')} creators in the same source and date window.`,formula:'Mean of available GMV and items-sold percentiles.'}],weight=parts.reduce((n,p)=>n+p.availableWeight,0);return {...base,version:'creator-sales-v2',score:Math.round(parts.reduce((n,p)=>n+(p.value??0)*p.availableWeight,0)/weight),coverage:weight/100,confidence:'Low',provisional:weight<100,parts,commerceSample:sample,basis:'Estimated'};}
