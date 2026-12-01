import type pg from 'pg';
import type {DatabaseSync} from 'node:sqlite';
import type {CompetitorLead} from '../../shared/onboarding/competitors.js';
import type {CompetitorExample,IdentityMatch} from '../../shared/onboarding/types.js';
import {sameDomain} from '../../shared/onboarding/rules.js';
import {captionDomain} from '../../shared/meta-page-candidates.js';
import {readBrandResearch} from '../brand-research.js';
import {rankIdentity} from '../../shared/onboarding/rules.js';
import type {TikTokCommercialAd,TikTokCommercialConnector} from '../connectors/tiktok-commercial.js';
export type DiscoveryTikTok=Pick<TikTokCommercialConnector,'page'|'detail'>;
const permanent=(url:string)=>{try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password?u.origin+u.pathname:null;}catch{return null;}};
export function metaLeads(pages:IdentityMatch[],ownDomain:string):CompetitorLead[]{
 const grouped=new Map<string,CompetitorLead>();
 for(const p of pages){const domain=captionDomain(p.domain||p.website);if(!domain||sameDomain(domain,ownDomain))continue;
  const lead=grouped.get(domain)||{name:p.name,domain,pages:[],source:'ads' as const,examples:[]};lead.pages.push(p);
  lead.examples.push(...p.examples.slice(0,2).map(ad=>({platform:'Meta' as const,url:'https://www.facebook.com/ads/library/?id='+ad.id,title:ad.copy.slice(0,180)||p.name})));grouped.set(domain,lead);
 }
 return [...grouped.values()];
}
export function tikTokLead(ad:TikTokCommercialAd,ownDomain:string):CompetitorLead|null{
 const domain=captionDomain(ad.landingUrl);if(!ad.advertiserId||!ad.advertiserName||!domain||sameDomain(domain,ownDomain))return null;
 return {name:ad.advertiserName,domain,pages:[],source:'tiktok',examples:[{platform:'TikTok',url:'https://library.tiktok.com/ads/detail/'+ad.id,title:(ad.title||ad.advertiserName).slice(0,180)}],tiktokIds:[ad.advertiserId],tiktokAds:1,verifiedDomain:true};
}
export function mergeLead(rows:CompetitorLead[],lead:CompetitorLead){
 const old=rows.find(r=>sameDomain(r.domain,lead.domain));if(!old){if(rows.length<150)rows.push(lead);return;}
 old.examples=[...new Map([...old.examples,...lead.examples].map(e=>[e.url,e])).values()].slice(0,6);
 old.pages=[...new Map([...old.pages,...lead.pages].map(p=>[p.pageId,p])).values()];
 old.tiktokIds=[...new Set([...(old.tiktokIds||[]),...(lead.tiktokIds||[])])].slice(0,8);old.tiktokAds=(old.tiktokAds||0)+(lead.tiktokAds||0);old.organicPosts=(old.organicPosts||0)+(lead.organicPosts||0);old.verifiedDomain=old.verifiedDomain||lead.verifiedDomain;
}
export async function savedCategoryLeads(pool:pg.Pool,db:DatabaseSync,workspace:string,ownDomain:string,keywords:string[]){
 const patterns=keywords.slice(0,10).map(k=>'%'+k.toLowerCase().replace(/[%_\\]/g,'\\$&')+'%');
 const posts=(await pool.query("SELECT platform,url,left(data->>'caption',3000) caption,data->'brandNames' names FROM organic_posts WHERE workspace_id=$1 AND lower(data->>'caption') LIKE ANY($2::text[]) ORDER BY views DESC NULLS LAST,published_at DESC LIMIT 100",[workspace,patterns])).rows;
 const leads:CompetitorLead[]=[],mentions:{name:string;example:CompetitorExample}[]=[];
 for(const p of posts){const source=permanent(p.url);if(!source)continue;const example:CompetitorExample={platform:p.platform==='Instagram'?'Instagram':'TikTok',url:source,title:String(p.caption||'').slice(0,180)};
  for(const raw of String(p.caption||'').match(/https?:\/\/[^\s<>"']+/g)||[]){const domain=captionDomain(raw);if(!domain||sameDomain(domain,ownDomain)||/(?:tiktok|instagram|facebook|youtube|youtu|linktr)\./.test(domain))continue;
   const name=Array.isArray(p.names)&&p.names.length===1?String(p.names[0]).slice(0,80):domain.split('.')[0].replace(/[-_]/g,' ');mergeLead(leads,{name,domain,pages:[],source:'co_mention',examples:[example],organicPosts:1});
  }
  for(const name of [...(String(p.caption||'').matchAll(/@([a-z0-9._]{2,30})/gi))].map(m=>m[1]))if(mentions.length<20&&!mentions.some(m=>m.name===name))mentions.push({name,example});
 }
 const research=readBrandResearch(db,workspace);
 for(const c of research?.competitorCandidates||[]){const domain=captionDomain(c.domain);if(!domain||sameDomain(domain,ownDomain))continue;mergeLead(leads,{name:c.name,domain,pages:[],source:'co_mention',examples:c.sourceUrl&&permanent(c.sourceUrl)?[{platform:'Website',url:permanent(c.sourceUrl)!,title:c.summary||c.name}]:[],organicPosts:0});}
 return {leads,mentions};
}
export function rankedMetaPages(pages:any[],name:string,domain:string){return rankIdentity(pages,name,domain);}
