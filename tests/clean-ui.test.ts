import {ResearchEmpty} from '../src/components/ui/ResearchLoading.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement as h} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {KpiStrip,PageTemplate,CleanEmpty,formatKpi} from '../src/components/ui/PageTemplate.js';
import {resolveNavigation,visibleNavigation} from '../src/navigation.js';
const render=(component:any,props:any)=>renderToStaticMarkup(h(component,props));
test('headline KPIs preserve zero, use a quiet missing value, and omit absent comparisons',()=>{
 const html=render(KpiStrip,{metrics:[{label:'Ads',value:0,basis:'Observed'},{label:'Reach',value:null,basis:'Observed'},{label:'New ads',value:12345,change:'+20 vs previous period'}]});
 assert.match(html,/>0<\/strong>/);assert.match(html,/data-empty="true"><span aria-hidden="true">–<\/span>/);assert.match(html,/>12,345<\/strong>/);
 assert.equal((html.match(/No data yet/g)||[]).length,1);assert.ok(!html.includes('Previous period unavailable'));assert.ok(!html.includes('clean-kpi-basis'));assert.match(html,/\+20 vs previous period/);
 assert.match(html,/role="tooltip">Basis: Observed/);assert.match(html,/role="tooltip">Basis: Unavailable/);
 for(const missing of [undefined,NaN,Infinity,'Unavailable','unknown'])assert.equal(formatKpi(missing),'–');
 assert.equal(formatKpi(0),'0');assert.throws(()=>render(KpiStrip,{metrics:Array.from({length:5},()=>({label:'Extra',value:1}))}),/at most four/);
});
test('inapplicable KPIs disappear without padding the strip with made-up values',()=>{
 const html=render(KpiStrip,{metrics:[{label:'Ads',value:0},{label:'Reach',value:null},{label:'Working Score',value:null,applicable:false}]});
 assert.ok(!html.includes('Working Score'));assert.match(html,/data-count="2"/);assert.equal((html.match(/class="clean-kpi"/g)||[]).length,2);
 assert.equal(render(KpiStrip,{metrics:[{label:'Working Score',value:null,applicable:false}]}),'');
 assert.equal(render(KpiStrip,{metrics:[]}),'');
});
test('research recovery links to the selected competitor manager, including sample scope',()=>{
 const html=render(ResearchEmpty,{workspace:'workspace & one',sample:true});
 assert.match(html,/Add competitors/);assert.match(html,/view=settings&amp;section=brand&amp;brandId=workspace%20%26%20one&amp;demo=1#competitor-setup/);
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
