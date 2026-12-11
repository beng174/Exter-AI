import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderToStaticMarkup} from 'react-dom/server';
import {createElement} from 'react';
import {mkdir,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
await mkdir(resolve('work'),{recursive:true});const dir=await mkdtemp(resolve('work/setup-render-'));
const compiled=await build({entryPoints:['src/components/onboarding/OnboardingProgress.tsx'],bundle:true,format:'esm',platform:'node',write:false,external:['react','react-dom'],loader:{'.css':'empty'}});await writeFile(join(dir,'view.mjs'),compiled.outputFiles[0].contents);const {SetupSteps}=await import(pathToFileURL(join(dir,'view.mjs')).href);after(()=>rm(dir,{recursive:true,force:true}));
import type {OnboardingView} from '../shared/onboarding/types';
const steps=['complete','running','queued','failed'].map((status,i)=>({key:String(i),label:['Website analysed','Page found','Competitors found','TikTok accounts'][i],count:i,status,detail:status==='failed'?'Confirm which account belongs to this brand.':'',estimatedGbp:.1,reservedGbp:0,actualGbp:null,costBasis:'estimated',checkedAt:null})) as OnboardingView['steps'];
test('setup steps preserve counts, use readable statuses and show the attention reason once',()=>{
 const html=renderToStaticMarkup(createElement(SetupSteps,{steps}));
 for(const status of ['Complete','In progress','Queued','Needs attention'])assert.ok(html.includes(status));
 assert.equal((html.match(/Confirm which account belongs to this brand\./g)||[]).length,1);
 const visible=html.replace(/<details class="onboarding-cost-details">[\s\S]*?<\/details>/g,'');assert.ok(!visible.includes('Estimate'));assert.ok(!visible.includes('Observed'));assert.ok(!visible.includes('Modelled'));
});
test('brand setup uses one sequence and each step keeps costs collapsed in three columns',()=>{
 const source=readFileSync('src/components/onboarding/OnboardingProgress.tsx','utf8');
 assert.match(source,/<details className="onboarding-cost-details"><summary>Costs<\/summary>/);
 const html=renderToStaticMarkup(createElement(SetupSteps,{steps}));assert.equal((html.match(/<details class="onboarding-cost-details">/g)||[]).length,steps.length);for(const label of ['Estimate','Held','Cost so far'])assert.equal(html.split(`<dt>${label}</dt>`).length-1,steps.length);
 const brand=readFileSync('src/components/research/BrandScreen.tsx','utf8');
 assert.ok(brand.indexOf('<OnboardingProgress')<brand.indexOf('title="Brand profile"'));
 assert.ok(brand.indexOf('title="Brand profile"')<brand.indexOf('title="What the public sources say"'));
 assert.ok(brand.indexOf('title="What the public sources say"')<brand.indexOf('<CompetitorManager'));
});
