import test, { after } from "node:test";
import assert from "node:assert/strict";
import { mkdir,mkdtemp,writeFile,rm } from "node:fs/promises";
import { resolve,join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { hasValue, displayValue } from "../src/components/ui/value.js";
await mkdir(resolve("work"),{recursive:true});
const dir=await mkdtemp(resolve("work/ui-render-"));
const bundle=await build({entryPoints:["src/components/ui/index.ts"],bundle:true,format:"esm",platform:"node",write:false,external:["react","react-dom"],loader:{".css":"empty"}});
const file=join(dir,"components.mjs");await writeFile(file,bundle.outputFiles[0].contents);
const ui=await import(pathToFileURL(file).href);
after(()=>rm(dir,{recursive:true,force:true}));
const render=(component:any,props:any)=>renderToStaticMarkup(h(component,props));
const text=(html:string)=>html.replace(/<[^>]*>/g,"");
test("UI-01 missing values render Unavailable, never an invented zero",()=>{
  for(const missing of [null,undefined,NaN,Infinity,"","unknown","unsure"]) {
    assert.equal(hasValue(missing),false);assert.equal(displayValue(missing),"Unavailable");
    const result=text(render(ui.MetricTile,{label:"Count",value:missing,basis:"Observed"}));
    assert.match(result,/Unavailable/);assert.doesNotMatch(result,/\b0\b/);
    const card=text(render(ui.CreativeCard,{title:"Stored creative",source:"Source",onOpen:()=>{},metrics:[{label:"Spend",value:missing,basis:"Observed"}]}));assert.match(card,/Unavailable/);assert.doesNotMatch(card,/\b0\b/);
  }
  assert.match(text(render(ui.MetricTile,{label:"Count",value:0,basis:"Observed"})),/Observed0/);
  assert.equal(displayValue(false),"false");
});
test("UI-01 missing metadata, table cells, bars, heatmap values and trends stay Unavailable",()=>{
  for(const [component,props] of [
    [ui.DataTable,{hideUnavailable:false,caption:"Rows",rows:[{id:"a",count:null}],columns:[{key:"count",label:"Count",value:(row:any)=>row.count}],rowKey:(row:any)=>row.id,basis:"Observed"}],
    [ui.BarList,{label:"Counts",items:[{id:"a",label:"Ad",value:null}],basis:"Observed",onSelect:()=>{}}],
    [ui.Heatmap,{label:"Mix",columns:["Brand"],rows:[{id:"a",label:"Group",values:[null]}],basis:"Observed",onSelect:()=>{}}],
    [ui.Sparkline,{values:[null,null],summary:"Trend unavailable"}],
    [ui.Confidence,{level:null}],
    [ui.StatusChip,{status:null}],
    [ui.DataLabel,{}],
  ]) {const result=text(render(component,props));assert.match(result,/Unavailable/);assert.doesNotMatch(result,/\b0\b/);}
});
test("UI-01 primitives expose evidence targets, text status, summaries and real empty states",()=>{
  assert.match(render(ui.Unavailable,{reason:"The source has not synced.",unlock:"Connect the source to unlock this value.",href:"/?view=data"}),/href="\/\?view=data"/);
  assert.match(render(ui.DataTable,{caption:"Ads",rows:[{id:"ad",count:0}],columns:[{key:"count",label:"Count",value:(row:any)=>row.count,sortable:true}],rowKey:(row:any)=>row.id,onRow:()=>{},basis:"Observed"}),/tabindex="0"/);
  assert.match(text(render(ui.StatusChip,{status:"Not connected"})),/Not connected/);
  assert.match(render(ui.Sparkline,{values:[0,2],summary:"Two dated observations, rising from zero to two."}),/aria-label="Two dated observations/);
  assert.match(text(render(ui.EmptyState,{title:"No ads match",description:"Clear filters to see other stored ads."})),/No ads match/);
  const exports=["PageHeader","FilterBar","SectionCard","MetaLine","DataLabel","StatusChip","Confidence","MetricTile","Unavailable","EmptyState","CreativeCard","DataTable","BarList","Heatmap","Sparkline"];
  for(const name of exports)assert.equal(typeof ui[name],"function",name);
});

test("UI-03 retention never plots missing points as zero",()=>{
  const missing=text(render(ui.RetentionChart,{points:[{label:"Retention 25%",creative:null,benchmark:null}],onCreative:()=>{},onBenchmark:()=>{}}));
  assert.match(missing,/Unavailable/);assert.doesNotMatch(missing,/\b0\b/);
  const chart=render(ui.RetentionChart,{points:[{label:"25%",creative:.5,benchmark:.4},{label:"50%",creative:null,benchmark:null},{label:"75%",creative:.2,benchmark:.1}],onCreative:()=>{},onBenchmark:()=>{}});
  assert.ok(!chart.includes('class="retention-creative"'),"missing checkpoints break each line");
  assert.match(chart,/50.0 percent/);assert.match(chart,/Observed/);
});


test("UI-02/UI-03 incomplete metadata is hidden; complete evidence uses UK dates and singular ad",()=>{
  const complete={sampleSize:1,from:"2026-10-30T00:00:00Z",to:"2026-10-30T12:00:00Z",lastChecked:"2026-10-30T12:30:00Z"};
  for(const field of ["sampleSize","from","to","lastChecked"])assert.equal(render(ui.MetaLine,{...complete,[field]:null}),"");
  assert.equal(render(ui.MetaLine,{}),"");
  const known=text(render(ui.MetaLine,complete));assert.match(known,/n = 1 ad · 30 Oct 2026/);assert.doesNotMatch(known,/1 ads|Unavailable/);
  assert.match(text(render(ui.MetaLine,{...complete,sampleSize:0})),/n = 0 ads/);
  assert.match(text(render(ui.MetaLine,{...complete,sampleSize:1240,sampleUnit:"reviews"})),/n = 1240 reviews/);
  assert.match(text(render(ui.MetaLine,{...complete,sampleSize:1,sampleUnit:"creators"})),/n = 1 creator/);
  const empty=render(ui.SectionCard,{title:"Analysis",empty:{reason:"No analysis is saved.",href:"/?view=settings#gemini-smoke-test",linkLabel:"Run analysis"},meta:complete});
  assert.ok(!empty.includes("ui-meta-line"));assert.ok(!empty.includes("<footer"));assert.equal((empty.match(/<a /g)||[]).length,1);
});
test("UI-02 repeated missing values have one short label and a reason tooltip",()=>{
  const gap=render(ui.Unavailable,{compact:true,reason:"This account has not synced.",label:"Not synced",href:"/?view=data"});
  assert.equal(text(gap),"Not synced");assert.match(gap,/title="This account has not synced./);assert.ok(!gap.includes("<p")&&!gap.includes("<a"));
  const table=render(ui.DataTable,{hideUnavailable:false,caption:"Ads",rows:[{id:"a",spend:null}],columns:[{key:"spend",label:"Spend",value:(row:any)=>row.spend,unavailable:()=>({reason:"No owned rows."})}],rowKey:(row:any)=>row.id,basis:"Observed"});
  assert.ok(!table.includes("<p"));assert.match(table,/title="No owned rows/);
  const card=render(ui.CreativeCard,{title:"Saved creative",source:"You",onOpen:()=>{},metrics:[{label:"Spend",value:null,basis:"Observed",reason:"No owned rows.",missingLabel:"Not synced"}]});
  assert.doesNotMatch(card,/<p(?:\s|>)/);assert.ok(!card.includes("/?view=data"));assert.match(text(card),/MetricsNot synced/);
});

test("Creative cards show m:ss, no None tags or unknown-format line, compact Modelled chip and no per-card metadata",()=>{
  const html=render(ui.CreativeCard,{title:"First source copy line",secondary:"Ad 12345678",source:"Fixture brand",duration:11.9322,format:null,tags:["None","","unknown","gifting"],meta:{sampleSize:1,from:"2026-10-30",to:"2026-10-30",lastChecked:"2026-10-30"},onOpen:()=>{}});
  assert.match(html,/title="Ad 12345678"/);assert.match(html,/ui-creative-id sr-only/);
  assert.match(html,/0:12/);assert.ok(!html.includes("11.9322s"));assert.ok(!html.includes("ui-creative-format"));assert.ok(!html.includes("ui-meta-line"));assert.ok(!html.includes(">None<"));assert.match(html,/ui-creative-tags.*ui-data-label-modelled/);
});

test("Fidelity hides fully unavailable columns once, retains observed zero and preserves empty section frames",()=>{
 const html=render(ui.DataTable,{caption:"Saved rows",rows:[{id:"one",value:0},{id:"two",value:null}],columns:[{key:"value",label:"Count",value:(row:any)=>row.value},{key:"score",label:"Working Score",value:()=>null}],rowKey:(row:any)=>row.id,basis:"Observed"});
 assert.equal((html.match(/Only available columns are shown/g)||[]).length,1);assert.ok(!html.includes('data-label="Working Score"'));assert.match(html,/data-label="Count">0/);assert.match(html,/title="This value has not been recorded/);assert.match(html,/>Basis</);
 const empty=render(ui.SectionCard,{title:"Designed chart",empty:{reason:"No saved observations."}});assert.match(empty,/<header><div><h2>Designed chart/);assert.equal((empty.match(/No saved observations/g)||[]).length,1);
});

test("Basis follows row evidence, preserving observed zero and explicit modelled measurements",()=>{
 const rows=[{id:"missing",label:"Missing measurement",value:null,basis:"Unavailable"},{id:"zero",label:"Measured zero",value:0,basis:"Observed"},{id:"model",label:"Saved analysis",value:12,basis:"Modelled"}];
 const html=render(ui.DataTable,{caption:"Evidence",rows,columns:[{key:"label",label:"Measure",value:(row:any)=>row.label},{key:"value",label:"Value",value:(row:any)=>row.value}],rowKey:(row:any)=>row.id,basis:"Observed",rowBasis:(row:any)=>row.basis});
 const labels=[...html.matchAll(/data-label="Basis"><span[^>]*>([^<]+)</g)].map(match=>match[1]);
 assert.deepEqual(labels,["Unavailable","Observed","Modelled"]);assert.match(html,/data-label="Value">0/);assert.match(html,/data-label="Measure">Missing measurement/);
 const absent=render(ui.DataTable,{caption:"Absent",rows:[{id:"missing",value:null}],columns:[{key:"value",label:"Value",value:(row:any)=>row.value}],rowKey:(row:any)=>row.id,basis:"Observed",hideUnavailable:false});
 assert.match(absent,/data-label="Basis"><span[^>]*>Unavailable</);
 const ineligible=render(ui.DataTable,{caption:"Ineligible",rows:[{id:"one",value:12}],columns:[{key:"value",label:"Value",value:(row:any)=>row.value,basis:()=>"Unavailable"}],rowKey:(row:any)=>row.id,basis:"Observed"});
 assert.match(ineligible,/data-label="Basis"><span[^>]*>Unavailable</);
});


test("UI-00/UI-05 logos have decorative alt beside a name and named standalone fallbacks",()=>{
  const named=render(ui.BrandName,{name:"Fictional Candle Co."});assert.match(named,/aria-hidden="true"/);assert.match(named,/Fictional Candle Co\./);
  const standalone=render(ui.BrandMark,{name:"Fictional Candle Co."});assert.match(standalone,/role="img" aria-label="Fictional Candle Co\."/);
  const table=render(ui.DataTable,{caption:"Aligned",rows:[{id:"one",name:"Creative",count:12,label:"Rising"}],rowKey:(r:any)=>r.id,basis:"Observed",columns:[{key:"name",label:"Creative",value:(r:any)=>r.name},{key:"count",label:"Ads",value:(r:any)=>r.count},{key:"label",label:"Label",value:(r:any)=>r.label}]});
  assert.match(table,/class="ui-table-text"[^>]*>Creative/);assert.match(table,/class="ui-table-number"/);assert.match(table,/class="ui-table-chip"/);assert.match(table,/class="ui-table-basis"/);
});


test("UI-05 rendered local logo images use the alt contract and sample marks never request images",()=>{
 const brand={id:"fixture-brand",name:"Fictional Candle Co.",domain:"fictional.example",color:"#233b80",initials:"FC",mode:"imported"};
 const named=renderToStaticMarkup(h(ui.BrandIdentityProvider,{brands:[brand],brandId:brand.id},h(ui.BrandName,{name:brand.name})));
 assert.match(named,/<img[^>]*alt=""/);assert.match(named,/src="\/api\/brand-logos\/fixture-brand/);
 const alone=renderToStaticMarkup(h(ui.BrandIdentityProvider,{brands:[brand],brandId:brand.id},h(ui.BrandMark,{name:brand.name})));
 assert.match(alone,/<img[^>]*alt="Fictional Candle Co\."/);
 const sample=renderToStaticMarkup(h(ui.BrandIdentityProvider,{brands:[{...brand,mode:"demo"}],brandId:brand.id},h(ui.BrandName,{name:brand.name})));
 assert.ok(!sample.includes('<img'));assert.match(sample,/brand-monogram/);
});


test("UI-00 brand decoration preserves custom control children and accessible action labels",()=>{
 const brand={id:"fixture",name:"Fictional Candle Co.",domain:"fictional.example",color:"#233b80",initials:"FC",mode:"imported"};
 const Control=({children}:{children:any})=>h("button",{"aria-label":typeof children==="string"?children+": unavailable":undefined},children);
 const html=renderToStaticMarkup(h(ui.BrandIdentityProvider,{brands:[brand],brandId:brand.id},h(ui.SectionCard,{title:"Score"},h(Control,null,"Score draft"))));
 assert.match(html,/aria-label="Score draft: unavailable"/);
});


test("UI-03/UI-13 partial score headlines always expose coverage and the complete points breakdown",()=>{
 const criteria=["met","met","unknown","met","met"].map((status,i)=>({id:["opening-message","claim-specificity","visible-message","cta","offer-clarity"][i],label:"Check",weight:20,status,explanation:"Saved evidence.",evidence:[]}));
 const score={criteria,score:100,coverage:1,provisional:false,method:"Existing five-check calculation.",adId:"ad",sourceUrl:null};
 const html=render(ui.CreativeScoreBreakdown,{score,workspaceId:"workspace"}),copy=text(html);
 assert.match(copy,/100.*4 of 5 checks assessed.*Provisional/);assert.match(copy,/80 of 80 assessed points = 100. 20 points not assessed/);assert.ok(!copy.includes("100 / 100"));assert.match(copy,/not counted/);assert.match(copy,/Not assessed/);assert.match(copy,/How this score works/);assert.match(copy,/no spend or conversion data/);
 const missing=text(render(ui.ScoreHeadline,{score:{...score,criteria:criteria.map(c=>({...c,status:"unknown"}))}}));assert.match(missing,/Unavailable.*0 of 5 checks assessed.*Provisional/);
});


test("UI-06 comparison columns align text, numbers and headers as one column",()=>{
 const html=render(ui.DataTable,{caption:"Brand comparison",rows:[{id:"count",value:12},{id:"format",value:"Founder-led"},{id:"offer",value:"Free shipping"},{id:"missing",value:null}],columns:[{key:"measure",label:"Measure",value:(r:any)=>r.id},{key:"brand",label:"Fixture brand",align:"mixed",value:(r:any)=>r.value}],rowKey:(r:any)=>r.id,basis:"Observed"});
 assert.match(html,/<th class="ui-table-number"[^>]*>Fixture brand/);
 assert.equal((html.match(/<td class="ui-table-number" data-label="Fixture brand"/g)||[]).length,4);
 assert.match(html,/<td class="ui-table-number" data-label="Fixture brand">Founder-led<\/td>/);
 assert.match(html,/<td class="ui-table-number" data-label="Fixture brand">Free shipping<\/td>/);
});

test("large tables render fifty rows, retain full totals and inspect alignment only once per column",()=>{
 const rows=Array.from({length:7800},(_,id)=>({id,name:`Ad ${id+1}`,days:7800-id}));let valuesRead=0;
 const table=render(ui.DataTable,{caption:"Fixture ads",rows,rowKey:(row:any)=>String(row.id),basis:"Observed",meta:{sampleSize:rows.length,from:"2026-11-01",to:"2026-11-08",lastChecked:"2026-11-09T00:00:00Z"},columns:[{key:"ad",label:"Ad",value:(row:any)=>{valuesRead++;return row.name;}},{key:"days",label:"Duration",value:(row:any)=>{valuesRead++;return row.days;}},{key:"absent",label:"Missing metric",value:()=>null}]});
 assert.equal((table.split("<tbody>")[1].split("</tbody>")[0].match(/<tr/g)||[]).length,50);
 assert.match(table,/Showing 1 to 50 of 7,800/);assert.match(table,/n = 7800 ads/);assert.match(table,/class="ui-table-number"[^>]*>Duration/);
 assert(valuesRead<rows.length*10,`Alignment reads were ${valuesRead}`);assert.ok(!table.includes('data-label="Missing metric"'));
 const small=render(ui.DataTable,{caption:"Small",rows:[{id:1}],rowKey:(row:any)=>String(row.id),basis:"Observed",columns:[{key:"id",label:"ID",value:(row:any)=>row.id}]});assert.ok(!small.includes("ui-table-pagination"));
});

test("preview-loading cards show one title and source actions follow their metrics",()=>{
 const title="A fictional candle for quiet evenings.",html=render(ui.CreativeCard,{title,creative:{brandName:"Fictional Candle House",platform:"Meta",copy:title,sourceUrl:"https://www.facebook.com/ads/library/?id=9001",deliveryStartAt:"2025-08-21",adFormat:"video",previewState:{failedDays:1,reason:"file_missing",lastAttemptAt:"2026-11-10"}},source:"Fictional Candle House",metrics:[{label:"UK reach",value:1234567,basis:"Observed"}],onOpen:()=>{}});
 assert.match(html,/Preview loading/);assert.match(html,/File missing from disk/);assert.match(html,/Video/);assert.match(html,/1,234,567/);assert.match(html,/Observed/);assert.equal((html.match(/<h3/g)||[]).length,1);assert(html.indexOf('</dl>')<html.indexOf('class="ui-card-source-link"'));
});

test('unqueued previews use ad copy once, preserve catalogue titles and never promise an active backfill',()=>{
 const title='A fictional bottle that lasts through school days.',creative={brandName:'Fictional Bottle House',platform:'Meta',copy:title,sourceUrl:'https://www.facebook.com/ads/library/?id=9001',deliveryStartAt:'2026-01-22',previewState:{failedDays:0,reason:'not_requested',lastAttemptAt:null}};
 const html=render(ui.CreativeCard,{title,creative,source:creative.brandName,metrics:[],onOpen:()=>{}});
 assert.match(html,/Preview not collected/);assert.match(html,/Never requested/);assert.match(html,/Collect missing media in Data sources/);assert(!html.includes('During this backfill'));assert(!html.includes('Preview loading'));assert.equal((html.match(new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'g'))||[]).length,2,'The copy appears in the accessible open label and once in the visible poster.');
 assert.equal((html.match(/<h3/g)||[]).length,1);assert.match(html,/22 Jan 2026/);assert.match(html,/\/providers\/meta.svg/);
 const catalogue=render(ui.CreativeCard,{title:'A fictional starter set',creative:{...creative,copy:'{{product.name}}',adFormat:'catalogue',catalogueProduct:{title:'A fictional starter set',description:'Starter set'}},source:creative.brandName,metrics:[],onOpen:()=>{}});assert(!catalogue.includes('{{product.name}}'));assert.match(catalogue,/A fictional starter set/);
});
