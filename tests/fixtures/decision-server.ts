// DR-08 browser-only replay of the real 20,000-ad SQL fixture. No providers.
import express from 'express';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {openDatabase} from '../../server/db.js';
import {createApp} from '../../server/app.js';
import {BrandLogoStore} from '../../server/brand-logos.js';
import {pageFindings} from '../../shared/decision/findings.js';
const fixture=JSON.parse(readFileSync(process.env.INDEX_FIXTURE_OUTPUT||'/tmp/decision-real-pages.json','utf8')),db=openDatabase(':memory:',false),brand=fixture.brand;
db.prepare('INSERT INTO brands VALUES(?,?)').run(brand.id,JSON.stringify(brand));
const app=express();
app.get('/api/brands/:id/creatives',(req,res)=>res.json(fixture.pages[String(req.query.screen||'creatives')]||fixture.pages.creatives));
app.get('/api/decision/findings',(req,res)=>res.json({findings:pageFindings(String(req.query.view||'overview'),brand.id,{ads:20000,previews:0,knownFormats:20000,profiled:0,full:0,text:0,posts:0,creators:0,reviews:0,qualified:0,territories:0,tests:0,leadingFormat:'Video',longest:39,checked:'2026-11-09T12:00:00Z',brands:1})}));
const real=createApp(db);real.locals.brandLogos=new BrandLogoStore({root:'work/decision-fixture-media',fetch:async()=>{throw new Error('Fixture network is disabled.');},resolve:async()=>[{address:'93.184.215.14',family:4}]});app.use(real);
const root=resolve(process.env.PREVIEW_DIST_PATH||'dist');app.use(express.static(root));app.get('/{*path}',(_q,r)=>r.sendFile(resolve(root,'index.html')));app.listen(Number(process.env.PREVIEW_PORT||3120),'127.0.0.1',()=>console.log('Decision fixture browser ready. No provider calls.'));
