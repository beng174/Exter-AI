import {commerceRecordSchema,type CreatorCommerce,amount} from '../../shared/decision/commerce.js';
import {ApifyCreatorProvider} from '../creators/apify.js';
import type {CreatorRunScope} from '../creators/run-store.js';
export interface CommerceQuery {handles:string[];categories:string[];country:'GB';from:string;to:string}
/** Replacements return the same bounded, provenance-preserving DTO, never provider rows. */
export interface CreatorCommerceSource {
 run(query:CommerceQuery,scope:CreatorRunScope):Promise<{datasetId:string|null;found:number|null;status:string}>;
 page(dataset:string,offset:number):Promise<{records:CreatorCommerce[];read:number;done:boolean}>;
}
export class PublicCommerceSource implements CreatorCommerceSource {
 constructor(private client:ApifyCreatorProvider,private actor=process.env.APIFY_TIKTOK_SHOP_ACTOR_ID||''){}
 async run(query:CommerceQuery,scope:CreatorRunScope){let current:any;const known=this.actor.replace('~','/')==='lergassy/tiktok-shop-creators-scraper',actorInput=known?{keywords:query.categories.slice(0,5),country:'GB',period:'last30Day',sortBy:'revenue',maxResultsPerSource:100,addAnalytics:false}:{contractVersion:'exter-creator-commerce-v1',country:'GB',creatorHandles:query.handles,categoryKeywords:query.categories,dateFrom:query.from,dateTo:query.to,includeProducts:true,includeShops:true,maxResults:500};await this.client.collectCommerce(actorInput,500,{scope,progress:async r=>{current=r;}});return {datasetId:current?.datasetId||null,found:current?.found??null,status:current?.status||'UNKNOWN'};}
 async page(dataset:string,offset:number){const rows=await this.client.readOrganicRows(dataset,offset,20);const records=rows.filter((row:any)=>row?.type!=='notice'&&row?.type!=='error').map(row=>{const parsed=this.actor.replace('~','/')==='lergassy/tiktok-shop-creators-scraper'?normalisePublicCommerce(row):commerceRecordSchema.parse(row);if(parsed.sourceType!=='public_estimate'||parsed.shopId!==null)throw new Error('Public commerce returned an unsupported source scope.');return parsed;});return {records,read:rows.length,done:rows.length<20};}
}
const numeric=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:typeof v==='string'&&/^\d+(\.\d+)?$/.test(v)?Number(v):null;
/** Marketplace ranges stay ranges. No midpoint or competitor attribution is invented. */
export function marketplaceCommerce(raw:any,context:{from:string;to:string;checkedAt:string;currency:string}):CreatorCommerce{
 const c=raw?.creator;if(!c||c.selection_region!=='GB')throw new Error('This marketplace creator is outside the UK scope.');
 const money=(exact:any,range:any)=>amount(numeric(exact?.amount??exact),numeric(range?.min),numeric(range?.max));
 return commerceRecordSchema.parse({platform:'TikTok',handle:c.username,country:'GB',sourceType:'marketplace',sourceUrl:`https://www.tiktok.com/@${c.username}`,checkedAt:context.checkedAt,from:context.from,to:context.to,currency:c.gmv?.currency||context.currency,metric:'affiliate_gmv_14d',gmv:money(c.gmv,c.gmv_range),items:money(c.units_sold,c.units_sold_range),orders:null,commission:null,videoGmv:null,liveGmv:null,showcaseGmv:null,followers:numeric(c.follower_count),averageVideoViews:numeric(c.avg_video_views),averageLiveViews:numeric(c.avg_live_views),categories:Array.isArray(c.category_ids)?c.category_ids.map(String):[],products:[],shops:[],shopId:null,definition:'Paid affiliate orders, including returns and refunds, attributed within 14 days of clicking a content product link. LIVE, video and showcase; all brands.'});
}

/** Documented UK public actor shape; contacts and unrelated analytics are discarded. */
export function normalisePublicCommerce(raw:any):CreatorCommerce{
 if(raw?.type!=='creator'||raw.country!=='GB'||raw.period!=='last30Day'||raw.currency!=='USD'||typeof raw.username!=='string')throw new Error('The public commerce source returned a different market or period.');
 const at=new Date(raw.scrapedAt);if(!Number.isFinite(at.getTime()))throw new Error('The public commerce source has no check date.');const to=at.toISOString().slice(0,10),from=new Date(Date.parse(to)-29*86400000).toISOString().slice(0,10),handle=raw.username.toLowerCase(),id=typeof raw.sourceInput==='string'&&/^[0-9]{1,100}$/.test(raw.sourceInput)?raw.sourceInput:null,scope=raw.source==='product'&&id?'product':raw.source==='shop'&&id?'shop':'all_brands';
 return commerceRecordSchema.parse({platform:'TikTok',handle,country:'GB',sourceType:'public_estimate',scopeType:scope,scopeId:scope==='all_brands'?null:id,sourceUrl:`https://www.tiktok.com/@${handle}`,checkedAt:at.toISOString(),from,to,currency:'USD',metric:'public_estimated_gmv',gmv:amount(numeric(raw.revenue)),items:amount(numeric(raw.unitsSold)),orders:null,commission:null,videoGmv:amount(numeric(raw.videoRevenue)),liveGmv:amount(numeric(raw.liveRevenue)),showcaseGmv:null,followers:numeric(raw.followers),averageVideoViews:null,averageLiveViews:null,categories:typeof raw.category==='string'?[raw.category]:[],products:scope==='product'?[{id,name:'Promoted product',url:'https://shop.tiktok.com/view/product/'+id,shopId:null,brandKey:null,gmv:amount(numeric(raw.revenue)),items:amount(numeric(raw.unitsSold))}]:[],shops:scope==='shop'?[{id,name:'Promoted shop',url:'https://shop.tiktok.com/view/shop/'+id,brandKey:null}]:[],shopId:null,definition:scope==='all_brands'?'Estimated creator GMV across promoted brands for the last 30 days; USD. Not shop accounts or commission.':'Estimated creator GMV for this promoted '+scope+' only; USD. Not verified shop outcomes.'});
}
