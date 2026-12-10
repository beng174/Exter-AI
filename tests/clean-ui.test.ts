import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement as h} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {KpiStrip,PageTemplate,CleanEmpty} from '../src/components/ui/PageTemplate.js';
import {resolveNavigation,visibleNavigation} from '../src/navigation.js';
const render=(component:any,props:any)=>renderToStaticMarkup(h(component,props));
test('headline KPIs preserve observed zero and unknown values without invented period changes',()=>{
 const html=render(KpiStrip,{metrics:[{label:'Ads',value:0,basis:'Observed'},{label:'Reach',value:null,basis:'Observed'},{label:'New ads',value:12345,change:'+20 vs previous period'}]});
 assert.match(html,/>0<\/strong>/);assert.match(html,/>Unavailable<\/strong>/);assert.match(html,/>12,345<\/strong>/);
 assert.equal((html.match(/Previous period unavailable/g)||[]).length,2);assert.match(html,/\+20 vs previous period/);
 assert.throws(()=>render(KpiStrip,{metrics:[]}),/three or four/);
 assert.throws(()=>render(KpiStrip,{metrics:Array.from({length:5},()=>({label:'Extra',value:1}))}),/three or four/);
});
test('the standalone page contract gives the incoming TikTok page the same header and strip',()=>{
 const html=render(PageTemplate,{title:'TikTok',subtitle:'Public posts and ads.',controls:h('button',null,'Switch brand'),metrics:[{label:'Posts',value:12},{label:'Views',value:30000},{label:'Engagement',value:'4%'}],primary:h('section',{'aria-label':'Top posts'},'Posts'),children:h('section',null,'Formats')});
 assert.equal((html.match(/<h1>/g)||[]).length,1);assert.equal((html.match(/class="clean-kpi"/g)||[]).length,3);assert.match(html,/class="clean-primary"/);assert.match(html,/class="clean-section-grid"/);assert.ok(!html.includes('Sample data'));
});
test('empty states have one sentence and one clear action',()=>{
 const html=render(CleanEmpty,{sentence:'No posts match your filters.',action:()=>{},label:'Clear filters'});
 assert.match(html,/<svg/);assert.equal((html.match(/<p>/g)||[]).length,1);assert.equal((html.match(/<button/g)||[]).length,1);
});
test('seven destinations and canonical TikTok preserve old organic links, filters and workspace scope',()=>{
 assert.deepEqual(visibleNavigation().flatMap(g=>g.items.map(i=>i.label)),['Overview','TikTok','Competitors','Creatives','Creators','Territories','Reports']);
 const route=resolveNavigation('/?view=organic&brandId=fixture&author=harper&demo=1&from=2026-10-01');
 assert.equal(route.id,'tiktok');assert.equal(route.redirect,true);assert.equal(route.brandId,'fixture');assert.equal(route.url.searchParams.get('author'),'harper');assert.equal(route.url.searchParams.get('demo'),'1');assert.equal(route.url.searchParams.get('from'),'2026-10-01');
});

test('research body gives every child full width while Overview keeps its more specific 7/5 spans',async()=>{
 const {readFileSync}=await import('node:fs');const css=readFileSync('src/clean.css','utf8');
 assert.ok(css.includes('.clean-ui .clean-research-body>*{grid-column:1/-1;min-width:0}'));
 assert.ok(css.includes('.clean-ui [data-view=overview] .clean-research-body>.ui-section-card:nth-child(2){grid-column:span 7}'));
 assert.ok(css.includes('.clean-ui [data-view=overview] .clean-research-body>.ui-section-card:nth-child(3){grid-column:span 5}'));
});
