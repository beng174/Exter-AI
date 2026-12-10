/** Fictional API-shaped replay for presentation QA. Never imported by production code. */
import {sampleLibrary,sampleBrands,sampleResearch,sampleReports} from '../../shared/sample/workspace.js';
import {sampleDecision,samplePortfolio} from '../../shared/sample/decision.js';
import {sampleCreativeProfile} from '../../shared/sample/profile.js';
import {writeFileSync} from 'node:fs';
const rekey=(value:unknown)=>JSON.parse(JSON.stringify(value).replaceAll('sample-northwick','fixture-northwick').replaceAll('sample-brand-','fixture-brand-').replaceAll('sample-ad-','fixture-ad-'));
const library=rekey(sampleLibrary());delete library.presentation;
for(const row of library.creatives){delete row.presentation;row.owned=false;row.sourceKind='public';row.performance=[];row.publicReach={eu:{type:'observed',value:12000},locations:{type:'observed',value:[{country:'GB',reach:4200+Number(row.adId.split('-').at(-1))*170}]},demographics:{type:'unavailable',value:null}};}
library.creatives[2]={...library.creatives[2],thumbnailUrl:null,imageUrls:[],mediaAvailable:false,previewState:{reason:'not_requested',attempts:0}};
library.ownedStatus='not_configured';library.metaSource={status:'connected',enabled:true,lastSuccessfulCheck:library.lastChecked,message:'Last check completed.'};
const brands=rekey(sampleBrands).map((b:any)=>({...b,mode:'imported'})),reports=rekey(sampleReports).map((r:any)=>({...r,mode:'imported'})),decision=rekey(sampleDecision()),portfolio=rekey(samplePortfolio());
portfolio.territories=decision.territories;portfolio.creators.forEach((c:any,i:number)=>{c.bestVideos=library.creatives.slice(i*3,i*3+3).map((r:any)=>({url:'/?view=creative&brandId=fixture-northwick&id='+r.adId,title:r.title,thumbnail:r.thumbnailUrl}));});
writeFileSync('/tmp/clean-ui-fixture.json',JSON.stringify({library,brands,research:rekey(sampleResearch()),reports,decision,portfolio,profile:rekey(sampleCreativeProfile('sample-northwick','sample-ad-001'))}));
