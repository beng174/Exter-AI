/** Browser-only API replay. These fixtures never seed a production workspace. */
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {accuracyUiFixture} from './accuracy-ui.js';
import {sampleCreatorResearch,sampleBriefReport} from '../../shared/sample/research.js';
import {evaluateCreator} from '../../shared/creator-discovery.js';
import {samplePainVocabulary} from '../../shared/sample/decision.js';
const run=(file:string)=>JSON.parse(execFileSync(process.execPath,['--import','tsx',`tests/fixtures/${file}.ts`],{encoding:'utf8'}));
execFileSync(process.execPath,['--import','tsx','tests/fixtures/clean-ui.ts']);
const base=JSON.parse(readFileSync('/tmp/clean-ui-fixture.json','utf8')),setup=run('automatic-onboarding-ui'),organic=run('organic-ui'),creators=run('creator-ui'),creatorPerformance=run('creator-performance-ui');
const date='2026-12-10T09:00:00Z',id=base.library.brand.id;
const replace=(v:unknown)=>JSON.parse(JSON.stringify(v).replaceAll('sample-northwick',id).replaceAll('organic-own',id));
const states:Record<string,any>={};
for(const name of ['full','empty','setup','long']){
 const f=structuredClone(base);f.onboarding=replace(setup.onboarding);f.onboarding.workspaceId=id;f.onboarding.pages=[];f.onboarding.confirmedPages=[];f.onboarding.competitors=[];
 f.onboarding.status=name==='setup'||name==='long'?'running':'complete';
 f.onboarding.steps=f.onboarding.steps.map((s:any,i:number)=>({...s,status:i===1&&['setup','long'].includes(name)?'failed':name==='full'?'complete':s.status,detail:i===1?'Choose the advertiser Page that belongs to this brand before discovery continues. The saved website has several regional accounts and needs a quick review.':'',actualGbp:i===4?null:s.actualGbp}));
 f.organic=replace(organic.data);f.organicCreators=replace(organic.creators);f.organicQuote=organic.quote;
 f.discovery={...creatorPerformance.snapshot,rejected:creators.snapshot.rejected,runs:creators.snapshot.runs};f.discovery.creators=f.discovery.creators.map((r:any)=>{const profile={...r.profile,checkedAt:'2026-12-09T09:00:00Z',growth:{...r.profile.growth,from:'2026-11-09T09:00:00Z',to:'2026-12-09T09:00:00Z'},audit:{...r.profile.audit,observedAt:'2026-12-09T09:00:00Z'},screening:{...r.profile.screening,observedAt:'2026-12-09T09:00:00Z'},posts:r.profile.posts.map((p:any,i:number)=>({...p,at:new Date(Date.UTC(2026,11,9-i*2)).toISOString()}))};return {...r,profile,evaluation:evaluateCreator(profile,f.discovery.brief,[],new Date(date))};});f.creatorPerformance=creatorPerformance.performance;f.creatorDetail=creatorPerformance.details;f.discovery.segments=[{id:'fixture-segment',name:'UK home creators with a strong fit',filters:{},count:3,createdAt:date}];f.accuracy=accuracyUiFixture().accuracy;f.creatorResearch=replace(sampleCreatorResearch());f.briefs=replace(sampleBriefReport());
 f.infrastructure={database:'connected',meta:{status:'connected',message:'Last collection completed.',coverage:'Public ads collected.'},tiktok:{status:'connected'},budgets:[],runs:[],memory:{heapUsedBytes:80000000,heapLimitBytes:400000000,heapPercent:20,rssBytes:120000000,measuredAt:date,warning:false}};
 f.competitors={competitors:f.brands.slice(1,3).map((b:any,i:number)=>({key:b.id,name:b.name,domain:b.domain,confidence:97,state:'automatic',source:'ads',reasons:['Same category and UK activity.'],pageIds:[],platforms:[{platform:'Meta',status:'collecting',ads:24+i,posts:8,reason:'Collection is in progress.',href:'/?view=settings&section=data'}]})),suggestions:[]};
 f.api={
 '/api/connections':{connections:[{platform:'Meta',status:'connected'}]},'/api/budgets':{month:'2026-12',currency:'GBP',timezone:'UTC',pause_threshold:.9,budgets:['inference','data_providers'].map(cost_type=>({cost_type,monthly_budget_gbp:30,used_gbp:4,paused:false,pause_reason:null,threshold_gbp:27,remaining_gbp:23,request_reserve_gbp:.1}))},
 '/api/owned/accounts':{accounts:[],liveDispatchEnabled:false},'/api/public/meta/watchlists':[], '/api/public/meta/source-status':f.library.metaSource,
 '/api/public/tiktok':{configured:false,status:'not_connected',message:'No advertiser connected.',watchlists:[]},'/api/public/meta/page-discovery':{configured:false,suggestions:{}},'/api/public/tiktok/status':{configured:false,status:'not_connected',message:'No advertiser connected.',watchlists:[]},
 '/api/decision/coverage':f.decision.coverage,'/api/decision/quote':{configured:false,total:10,maximumGbp:.2},'/api/decision/vocabularies':{vocabularies:[samplePainVocabulary],categories:['candles']},'/api/decision/runs':{runs:[]},
 '/api/read-access':{configured:false,grants:[]},'/api/shop':{configured:false,accounts:[]},'/api/decision/commerce':{records:[],runs:[],quote:{configured:false,maximumGbp:null}},
 '/api/creator-performance':f.creatorPerformance,'/api/creator-discovery/accuracy':{checks:[]},'/api/profiles/accuracy':{fields:[],labels:[],queue:[]},
 '/api/gemini-smoke/status':{hosted:false,configured:false,configurationErrors:[],remainingGbp:0,running:false,runs:[],supported:true},'/api/gemini-smoke/creatives':{creatives:[]},
 '/api/pattern-labels':{configured:false,limitations:[],hosted:false,sourceAnalysedCount:0,labelledCount:0,remainingCount:0,runs:[],summary:[],candidates:[],labels:[]},'/api/labelling/queue':{items:[],ads:[],total:0,offset:0,limit:48,guide:{fields:[],version:'fixture'}},
 '/api/ad-media/status':{enabled:false,configured:false,message:'Media collection is off.',runs:[],coverage:[],disk:{status:'unavailable'},quote:null},'/api/ad-media/missing':{ads:[],rows:[],total:0,offset:0,limit:48},
 '/api/public-categories/status':{enabled:false,configured:false,batches:[],coverage:{total:0,tagged:0,missing:0,percent:null},runs:[],quote:null},'/api/infrastructure/worker':{failures:[],paused:[],workers:[],jobs:[],status:'healthy'},
 '/api/creators':[], '/api/decision/creator-territories':{creators:[]},'/api/decision/territories':{territories:f.decision.territories},
 };

 f.api['/api/tiktok/lives']={sessions:f.brands.slice(0,3).map((b:any,i:number)=>({id:'fixture-live-'+i,handle:'fictional_'+i,brandName:b.name,title:'An evening of refill ideas for a welcoming home',startsAt:'2026-12-09T18:00:00Z',basis:'announced',offer:'Refill kits and practical tips',sourcePostIds:['fixture-post-'+i],sourceUrl:'https://example.invalid/live/'+i,teaserViews:12000+i*1000,peakViewers:null,gmv:null,currency:null,note:'Announced in a public post.'}))};
 f.api['/api/labelling/queue'].items=[{id:'fixture-label-ad',brandId:id,advertiser:f.brands[0].name,platform:'Meta',copy:'A refill for calm evenings at home.',sourceUrl:'https://example.invalid/ad',imageUrl:'/api/organic/media/fixture-label',creativeKind:'image',isVideo:false,partnershipAttribution:null,storedVideo:null,completedReviews:2}];f.api['/api/labelling/queue'].total=1;
 f.api['/api/ad-media/status']={enabled:true,configured:true,disk:{status:'available',usedBytes:200000000,remainingBytes:800000000,totalBytes:1000000000,videoDownloadsPaused:false,measuredAt:date},runs:[{id:'fixture-media-run',brandKey:id,status:'complete',startedAt:date,finishedAt:date,results:100,adsWithMedia:90,costGbp:.05,reservedGbp:null,costStatus:'actual',gbpPerUsd:.8,error:null,diagnostics:{requested:100,returned:95,matched:90,actorInput:100,actorRequested:100,actorReturned:95,actorQueries:1,stopReasons:[],input:null}}],coverage:f.brands.map((b:any)=>({brandKey:b.id,brandName:b.name,official:100,images:90,videos:40,requested:100,returned:95,matched:90,missing:10,reasons:{not_requested:4,queued:1,no_media:1,not_returned:1,expired:1,unsupported:1,wrong_page:0,budget:0,disk:0,provider:0,file_missing:1},historyIncomplete:false,estimatedRemainingGbp:.01}))};
 f.api['/api/ad-media/missing']={ads:[{brandKey:id,nativeId:'fixture-missing',copy:'A fictional preview awaiting collection.',startAt:'2026-10-01',reason:'not_requested',lastAttemptAt:null}],total:1,offset:0,limit:48};
 f.api['/api/infrastructure/worker']={failures:[{type:'media',jobId:'fixture-job',status:'paused',failures:3,error:{name:'Source check',code:'fixture',message:'Check the saved source settings before retrying.',location:'Fixture worker'},lastFailedAt:date,nextAttemptAt:null}]};
 f.api['/api/decision/vocabularies'].vocabularies.push({...samplePainVocabulary,id:'fixture-proposal',status:'proposed',approvedAt:null});
 if(name==='empty'){
  f.api['/api/tiktok/lives']={sessions:f.brands.slice(0,3).map((b:any,i:number)=>({id:'fixture-live-'+i,handle:'fictional_'+i,brandName:b.name,title:'An evening of refill ideas for a welcoming home',startsAt:'2026-12-09T18:00:00Z',basis:'announced',offer:'Refill kits and practical tips',sourcePostIds:['fixture-post-'+i],sourceUrl:'https://example.invalid/live/'+i,teaserViews:12000+i*1000,peakViewers:null,gmv:null,currency:null,note:'Announced in a public post.'}))};
 f.api['/api/tiktok/lives'].sessions=[];f.api['/api/labelling/queue'].items=[];f.api['/api/labelling/queue'].total=0;f.api['/api/ad-media/status'].coverage=[];f.api['/api/ad-media/status'].runs=[];f.api['/api/ad-media/missing']={ads:[],total:0,offset:0,limit:48};f.api['/api/infrastructure/worker'].failures=[];
  f.library.creatives=[];f.library.competitors=[];f.library.sources=[];f.brands=f.brands.slice(0,1);f.brands[0].competitors=[];f.research=null;f.onboarding=null;f.competitors={competitors:[],suggestions:[]};f.reports=[];f.briefs=null;f.discovery.creators=[];f.discovery.rejected=[];f.discovery.runs=[];f.discovery.segments=[];
  f.decision.territories=[];f.decision.pains=[];f.decision.records=[];f.decision.proof=[];f.decision.coverage={...f.decision.coverage,total:0,profiled:0,full:0,text:0};f.portfolio.creators=[];f.portfolio.concentration=null;f.portfolio.recommendations=[];
  f.organic.posts=[];f.organic.total=0;f.organic.groups=[];f.organic.creators=[];f.organic.trends=[];f.organic.accounts=[];f.organic.summary={posts:0,views:null,engagement:null,frequency:0,lastCheck:null,engagementSample:0,viewSample:0};
 }
 if(name==='long'){
  const brand='Northwick Candle Company with a Very Long Fictional Brand Name'.slice(0,60),old=f.brands[0].name;
  const rename=(value:any):any=>typeof value==='string'?value.replaceAll(old,brand):Array.isArray(value)?value.map(rename):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).map(([k,v])=>[k,rename(v)])):value;
  Object.assign(f,rename(f));f.brands.forEach((b:any,i:number)=>b.name=(i?`Fictional competitor ${i} with an exceptionally long brand name here`:brand).padEnd(60,'x').slice(0,60));
  f.library.brand.name=f.brands[0].name;f.library.creatives.forEach((c:any,i:number)=>{c.title=('A thoughtful fictional candle creative title with extra detail '+i).slice(0,60);c.copy=c.title+'. '+('A longer explanation of everyday routines, products and choices. '.repeat(5)).slice(0,300);});
  for(let i=1;i<base.brands.length;i++){const oldName=base.brands[i].name,newName=f.brands[i].name;const renameAll=(v:any):any=>typeof v==='string'?v.replaceAll(oldName,newName):Array.isArray(v)?v.map(renameAll):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,renameAll(x)])):v;Object.assign(f,renameAll(f));}
  f.api['/api/infrastructure/worker'].failures[0].error.message=('Review the source settings and the saved account identity before trying again. '.repeat(5)).slice(0,300);
  f.onboarding.steps.forEach((s:any)=>{s.count=s.count===null?null:20000;s.detail=('Please review the regional advertiser choices and confirm the right account. '.repeat(5)).slice(0,300);});
  f.discovery.creators.forEach((c:any)=>{c.profile.name=('A fictional creator with an exceptionally long personal name here').slice(0,60);c.profile.bio=('I share everyday home routines and candle ideas. '.repeat(8)).slice(0,300);c.evaluation.screen.rules.forEach((r:any)=>r.reason=('This saved public profile and its recent posts match the selected brief. '.repeat(5)).slice(0,300));});
  f.research.facts.forEach((r:any)=>{r.value=('A detailed brand statement for the layout audit. '.repeat(8)).slice(0,300);r.quote=r.value;});f.research.sources.forEach((r:any)=>r.title=('Long website source title describing candles, families and everyday choices. '.repeat(2)).slice(0,120));
 }
 states[name]=f;
}
writeFileSync(process.argv[2]||'/tmp/no-overlaps-fixtures.json',JSON.stringify(states));
