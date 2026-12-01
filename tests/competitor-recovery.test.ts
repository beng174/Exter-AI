import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chooseCompetitor,competitorInput,discoverySeeds} from '../shared/onboarding/competitors.js';
import {openDatabase} from '../server/db.js';
import {readBrandResearch,saveBrandResearch} from '../server/brand-research.js';
import {onboardingBrand} from '../server/onboarding/store.js';
import {rejectedProfileSchema} from '../server/profiling/recovery.js';
const site=(text:string)=>[{url:'https://rival.example/',title:'Fictional Rival',text,links:[],socialLinks:[],prices:[],checkedAt:'2026-12-01'}];
test('CR discovery rejects self, retailers, resellers and unproved UK activity',()=>{
 const lead={name:'Fictional Rival',domain:'rival.example',pages:[],source:'suggestion' as const,examples:[]},own={domain:'own.example',categories:['water bottles'],pages:[]};
 assert.equal(chooseCompetitor(lead,site('We design water bottles.'),own),null);
 assert.equal(chooseCompetitor(lead,site('Brands we stock. Multi-brand reseller. Water bottles. UK delivery.'),own),null);
 assert.equal(chooseCompetitor({...lead,domain:'own.example'},site('Our own brand water bottles. UK delivery.'),own),null);
 const valid=chooseCompetitor(lead,site('We design our own brand water bottles. UK delivery.'),own);assert.equal(valid?.state,'automatic');
 assert(discoverySeeds(['water bottles'],[]).includes('kids water bottle'));
 assert.throws(()=>competitorInput({name:'Rival',website:'http://127.0.0.1/'}));assert.throws(()=>competitorInput({name:'Rival',website:'rival.example',metaPageId:'notnumeric'}));
});
test('CR-05 research ignores a foreign brand/domain record and the context strip filters global brands',()=>{
 const db=openDatabase(':memory:',false);try{const b=onboardingBrand(db,'Fictional Bottle Works','bottle-workshop.example');saveBrandResearch(db,{brandId:b.id,brandName:'Foreign Brand',domain:'foreign.example',facts:[],sources:[]} as any);assert.equal(readBrandResearch(db,b.id),null);
 const source=readFileSync('src/components/research/ResearchWorkspace.tsx','utf8');assert.match(source,/brands\.filter\(brand=>brand.id===data.library.brand.id\|\|data.library.competitors.some/);
 }finally{db.close();}
});
test('WR only known unbilled schema rejections can restart automatically; uncertain paid holds cannot',()=>{
 const safe={error:'Gemini HTTP 400 INVALID_ARGUMENT: schema constraint has too many states',accounting:{requestAttempts:1,rejectedAttempts:1,reservedCostGbp:0}};assert(rejectedProfileSchema(safe));assert(!rejectedProfileSchema({...safe,accounting:{...safe.accounting,reservedCostGbp:.1}}));assert(!rejectedProfileSchema({...safe,accounting:{...safe.accounting,rejectedAttempts:0}}));
});
