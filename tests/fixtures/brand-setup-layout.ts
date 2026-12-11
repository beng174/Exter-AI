/** Fictional API replay only. No production code imports these states. */
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
const base=JSON.parse(execFileSync(process.execPath,['--import','tsx','tests/fixtures/automatic-onboarding-ui.ts'],{encoding:'utf8'}));
const states:Record<string,typeof base>={};
for(const state of ['in-progress','complete','no-competitors']){
 const value=structuredClone(base);value.brand.role='client';
 value.research.sources.push({ ...value.research.sources[0],title:'Our reusable bottles, collections and product care for everyday family adventures',url:'https://bottle-workshop.example/collections/reusable-bottles'});
 value.onboarding.pages=[];value.onboarding.confirmedPages=[];
 value.onboarding.steps.splice(3,0,{...value.onboarding.steps[2],key:'tiktok',label:'TikTok accounts',count:2,status:'queued',detail:''});
 if(state==='in-progress'){value.onboarding.steps[1].status='failed';value.onboarding.steps[1].detail='Confirm which Page belongs to this brand.';}
 else if(state==='complete'){value.onboarding.status='complete';value.onboarding.steps.forEach((s:{status:string;detail:string})=>{s.status='complete';s.detail='';});}
 else {value.brand.competitors=[];value.brand.competitorProfiles=[];value.library.competitors=[];value.onboarding.competitors=[];value.onboarding.steps[2].count=0;value.onboarding.steps[2].status='queued';}
 value.competitors={competitors:state==='no-competitors'?[]:value.onboarding.competitors.filter((c:{state:string})=>c.state==='automatic').slice(0,2).map((c:{[key:string]:unknown})=>({...c,platforms:[{platform:'Meta',status:'Collecting',ads:7,posts:0,reason:'Collection is in progress.',href:'/?view=settings&section=data'}]})),suggestions:[]};
 states[state]=value;
}
writeFileSync('/tmp/brand-setup-layout-fixtures.json',JSON.stringify(states));
