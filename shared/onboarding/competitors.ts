import {captionDomain,pageNameMatch} from '../meta-page-candidates.js';
import {categoryList,normalCategory,sameDomain,priceRange} from './rules.js';
import type {BrandUnderstanding,CompetitorChoice,CompetitorExample,IdentityMatch,WebsitePage} from './types.js';

export function competitorInput(input:Record<string,unknown>){
 const name=typeof input.name==='string'?input.name.trim():'';
 const website=typeof input.website==='string'?input.website.trim():'';
 if(name.length<2||name.length>80||/[<>\x00-\x1f]/.test(name)||website.length>240)throw new Error('Enter a brand name and public website.');
 let domain:string;
 try{const u=new URL(website.includes('://')?website:'https://'+website);domain=captionDomain(u.hostname)||'';
  if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.port||!domain.includes('.')||/^(?:[0-9]+\.){3}[0-9]+$|:/.test(u.hostname)||/(?:^|\.)(?:localhost|local|internal|invalid|lan|home)$/.test(domain))throw new Error();
 }catch{throw new Error('Enter a public website domain.');}
 const id=(key:string)=>{const v=input[key];if(v===undefined)return undefined;if(v==='')return '';if(typeof v!=='string'||!/^\d{1,30}$/.test(v))throw new Error('Use numeric Page and advertiser IDs.');return v;};
 const handle=(key:string)=>{const v=input[key];if(v===undefined)return undefined;if(typeof v!=='string')throw new Error('Use a public account handle.');const h=v.trim().replace(/^@/,'').toLowerCase();if(h&&!/^[a-z0-9._]{1,30}$/.test(h))throw new Error('Use a public account handle.');return h;};
 return {name,domain,metaPageId:id('metaPageId'),tiktokAdvertiserId:id('tiktokAdvertiserId'),tiktokHandle:handle('tiktokHandle'),instagramHandle:handle('instagramHandle')};
}

/** Seeds are words actually present in saved categories or public text, not invented rivals. */
export function discoverySeeds(categories:string[],pages:WebsitePage[],saved:string[]=[]){
 const text=[...categories,...pages.map(p=>p.text)].join(' ').toLowerCase();
 const families=[['water bottles?',['water bottle','leak proof bottle','reusable bottle','kids water bottle','insulated bottle','flask']],['candles?|home fragrance',['candles','home fragrance','reed diffuser']],['skin ?care',['skincare','skin care']],['dog food',['dog food']],['coffee',['coffee']],['supplements?',['supplements']]] as const;
 const matched=families.filter(([pattern])=>new RegExp(pattern,'i').test(text)).flatMap(([,terms])=>[...terms]);
 return categoryList([...saved,...matched,...categories],10);
}
export function publicUnderstanding(name:string,pages:WebsitePage[],categories:string[]=[]):BrandUnderstanding{
 const text=pages.map(p=>p.text).join(' '),seeds=discoverySeeds(categories,pages),specific=categoryList(categories).filter(c=>!/^(?:not yet understood|other|unknown)$/.test(c));
 const inferred=specific.length?specific:seeds.slice(0,6),productBrands=pages.flatMap(p=>p.productBrands||[]),ownProof=/our (?:own )?(?:brand|range)|we (?:design|make|create|manufacture)|designed by us/i.test(text)||productBrands.some(b=>pageNameMatch(name,b)===1);
 const multiBrand=productBrands.length>2&&new Set(productBrands.map(normalCategory)).size>2;
 const reseller=/\b(?:reseller|marketplace|multi.brand|brands we (?:stock|sell)|stockists? of)\b/i.test(text);
 const uk=/\b(?:UK|United Kingdom|Britain|British)\b.{0,60}\b(?:deliver|shipping|shop|designed|based)|\b(?:deliver|shipping|based)\b.{0,60}\b(?:UK|United Kingdom|Britain)\b/i.test(text);
 return {categories:inferred,keywords:seeds,audience:'',ukPresence:uk?'yes':'uncertain',ukReasons:uk?['The public website describes UK activity.']:[],claims:[],businessType:multiBrand||reseller?'retailer':ownProof?'own_brand':'unknown',ownRange:ownProof&&!multiBrand,matchedCategories:specific.filter(c=>categorySupported(c,text)),suggestions:[]};
}
export function categorySupported(category:string,text:string){const c=normalCategory(category),t=normalCategory(text);if(t.includes(c))return true;
 const tokens=c.split(' ').filter(w=>w.length>2&&!['and','the','for','with'].includes(w)).map(w=>w.replace(/s$/,''));
 return tokens.length>0&&tokens.every(w=>new RegExp('\\b'+w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'s?\\b','i').test(t));
}
export function strictPageMatches(pages:IdentityMatch[],name:string,domain:string){return pages.map(p=>({...p,highConfidence:pageNameMatch(name,p.name)===1&&(sameDomain(p.website,domain)||p.domainAds>0&&sameDomain(p.domain,domain))}));}

export interface CompetitorLead {name:string;domain:string;pages:IdentityMatch[];source:CompetitorChoice['source'];examples:CompetitorExample[];tiktokIds?:string[];tiktokAds?:number;organicPosts?:number;ukOrganicPosts?:number;verifiedDomain?:boolean;audience?:string}
export function chooseCompetitor(lead:CompetitorLead,site:WebsitePage[],own:{domain:string;categories:string[];pages:WebsitePage[];audience?:string},profile?:BrandUnderstanding):CompetitorChoice|null{
 if(sameDomain(lead.domain,own.domain))return null;
 const p=profile||publicUnderstanding(lead.name,site,own.categories),matches=own.categories.filter(c=>p.matchedCategories.includes(c)||categorySupported(c,site.map(s=>s.text).join(' ')));
 if(!matches.length||['retailer','marketplace','reseller'].includes(p.businessType)&&!p.ownRange)return null;
 const ownRange=p.businessType==='own_brand'||p.ownRange;
 const verified=lead.pages.filter(p=>p.highConfidence),ads=verified.reduce((n,p)=>n+p.ukAds,0)+(lead.tiktokAds||0),posts=lead.organicPosts||0;
 const uk=ads>0||(lead.ukOrganicPosts||0)>0||p.ukPresence==='yes',identity=verified.length>0||Boolean(lead.verifiedDomain)||site.some(s=>sameDomain(new URL(s.url).hostname,lead.domain));
 if(!uk||!identity)return null;
 const prices=priceRange(site),ownPrices=priceRange(own.pages),price=Boolean(prices&&ownPrices&&prices.max>=ownPrices.min&&prices.min<=ownPrices.max);
 const ownWords=new Set((own.audience||'').toLowerCase().match(/[a-z]{4,}/g)||[]),audienceWords=new Set((p.audience||'').toLowerCase().match(/[a-z]{4,}/g)||[]),audience=ownWords.size?[...ownWords].filter(w=>audienceWords.has(w)).length/ownWords.size:0;
 const category=matches.length/Math.max(1,own.categories.length),activity=Math.min(1,Math.log2(ads+posts+1)/8),rankingScore=45*category+25*activity+20*Number(identity)+5*Number(price)+5*audience;
 const confidence=Math.min(99,Math.round(55+20*Number(ownRange)+15*Number(identity)+5*Number(uk)+4*category));
 return {key:lead.domain,name:lead.name,domain:lead.domain,pageIds:verified.map(p=>p.pageId),tiktokAdvertiserIds:lead.tiktokIds||[],confidence,rankingScore,reasons:[`Sells ${matches.join(', ')}`,...(ads?[`${ads} UK ads found`]:[]),...(posts?[`${posts} category posts mention this brand`]:[]),...(p.ukPresence==='yes'?['UK activity appears on its website']:[]),...(price?['Product prices overlap yours']:[]),...(audience>0?['Audience descriptions overlap']:[])],ukAds:ads,reach:verified.some(p=>p.reach!==null)?verified.reduce((n,p)=>n+(p.reach||0),0):null,categories:matches,priceRange:prices,state:ownRange&&confidence>=90?'automatic':'needs_review',source:lead.source,examples:lead.examples.slice(0,5),audienceOverlap:audience};
}
export function topCompetitors(rows:CompetitorChoice[]){return [...new Map(rows.map(r=>[r.domain,r])).values()].sort((a,b)=>(b.rankingScore??0)-(a.rankingScore??0)||b.confidence-a.confidence||b.ukAds-a.ukAds||a.domain.localeCompare(b.domain));}
