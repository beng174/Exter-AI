import {commerceRecordSchema,type CreatorCommerce,amount} from '../../shared/decision/commerce.js';
import {ApifyCreatorProvider} from '../creators/apify.js';
import type {CreatorRunScope} from '../creators/run-store.js';
export interface CommerceQuery {handles:string[];categories:string[];country:'GB';from:string;to:string}
/** Replacements return the same bounded, provenance-preserving DTO, never provider rows. */
export interface CreatorCommerceSource {
 run(query:CommerceQuery,scope:CreatorRunScope):Promise<{datasetId:string|null;found:number|null;status:string}>;
 page(dataset:string,offset:number):Promise<CreatorCommerce[]>;
}
export class PublicCommerceSource implements CreatorCommerceSource {
 constructor(private client:ApifyCreatorProvider){}
 async run(query:CommerceQuery,scope:CreatorRunScope){let current:any;await this.client.collectCommerce({contractVersion:'exter-creator-commerce-v1',country:'GB',creatorHandles:query.handles,categoryKeywords:query.categories,dateFrom:query.from,dateTo:query.to,includeProducts:true,includeShops:true,maxResults:500},500,{scope,progress:async r=>{current=r;}});return {datasetId:current?.datasetId||null,found:current?.found??null,status:current?.status||'UNKNOWN'};}
 async page(dataset:string,offset:number){const rows=await this.client.readOrganicRows(dataset,offset,20);return rows.map(row=>{const parsed=commerceRecordSchema.parse(row);if(parsed.sourceType!=='public_estimate'||parsed.shopId!==null)throw new Error('Public commerce returned an unsupported source scope.');return parsed;});}
}
const numeric=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:typeof v==='string'&&/^\d+(\.\d+)?$/.test(v)?Number(v):null;
/** Marketplace ranges stay ranges. No midpoint or competitor attribution is invented. */
export function marketplaceCommerce(raw:any,context:{from:string;to:string;checkedAt:string;currency:string}):CreatorCommerce{
 const c=raw?.creator;if(!c||c.selection_region!=='GB')throw new Error('This marketplace creator is outside the UK scope.');
 const money=(exact:any,range:any)=>amount(numeric(exact?.amount??exact),numeric(range?.min),numeric(range?.max));
 return commerceRecordSchema.parse({platform:'TikTok',handle:c.username,country:'GB',sourceType:'marketplace',sourceUrl:`https://www.tiktok.com/@${c.username}`,checkedAt:context.checkedAt,from:context.from,to:context.to,currency:c.gmv?.currency||context.currency,metric:'affiliate_gmv_14d',gmv:money(c.gmv,c.gmv_range),items:money(c.units_sold,c.units_sold_range),orders:null,commission:null,videoGmv:null,liveGmv:null,showcaseGmv:null,followers:numeric(c.follower_count),averageVideoViews:numeric(c.avg_video_views),averageLiveViews:numeric(c.avg_live_views),categories:Array.isArray(c.category_ids)?c.category_ids.map(String):[],products:[],shops:[],shopId:null,definition:'Paid affiliate orders, including returns and refunds, attributed within 14 days of clicking a content product link. LIVE, video and showcase; all brands.'});
}
