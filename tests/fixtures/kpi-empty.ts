/** Browser replay only. No sample or production database is changed. */
import {sampleLibrary} from '../../shared/sample/workspace.js';
import {browserCreative} from './creative-browser.js';
import {writeFileSync} from 'node:fs';
const library=sampleLibrary();delete library.presentation;
library.brand={...library.brand,id:'fixture-empty',name:'Northwick Candle Co.'};
library.creatives=[];library.competitors=[];library.sources=[];library.ownedStatus='not_configured';library.lastChecked=null;
const organic={accounts:[],selected:null,configured:false,posts:[],total:0,offset:0,limit:24,summary:{posts:0,views:null,viewSample:0,engagement:null,engagementSample:0,frequency:0,lastCheck:null},groups:[],creators:[],trends:[],runs:[],from:'2026-10-01',to:'2026-11-02',coverage:'No public posts are saved.'};
const populated={...library,creatives:Array.from({length:12},(_,i)=>browserCreative({adId:'fixture-ad-'+i,nativeId:String(10000+i),brandId:library.brand.id,brandName:library.brand.name,adFormat:'video',productCategories:['candles'],publicEvidence:true}))};
writeFileSync('/tmp/kpi-empty-fixture.json',JSON.stringify({library,populated,brands:[{...library.brand,mode:'imported',competitors:[],initials:'NC',color:'#246278',voice:[],createdAt:'2026-11-02'}],organic}));
