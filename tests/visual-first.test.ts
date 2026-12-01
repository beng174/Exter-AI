import test from 'node:test';
import assert from 'node:assert/strict';
import {visualNumber,measuredBars,overviewShares,priorityShares,winnerLabelCounts} from '../shared/visual-presentation.js';
test('visual numbers preserve missing and zero values with UK separators',()=>{
 for(const v of [null,undefined,NaN,Infinity])assert.equal(visualNumber(v),'Not assessed');assert.equal(visualNumber(0),'0');assert.equal(visualNumber(14561),'14,561');assert.equal(visualNumber(12.345,'%'),'12.3%');
});
test('charts omit unmeasured rows without dropping a measured zero or coercing unknowns',()=>{
 const rows=[{you:null,category:null},{you:0,category:null},{you:undefined,category:NaN},{you:4,category:12}];assert.deepEqual(measuredBars(rows),[rows[1],rows[3]]);
});
test('overview mini bars show the actual supplied shares, not a gap or win rate',()=>{
 assert.deepEqual(overviewShares('competitors 31% of ads, you 2%'),{you:2,category:31});assert.deepEqual(overviewShares('38% win rate'),{you:null,category:null});assert.deepEqual(overviewShares('competitors 0% of ads, you 0%'),{you:0,category:0});
});

test('priority mini bars retain known single-sided shares without inventing the other side',()=>{assert.deepEqual(priorityShares([{k:'Competitor usage',v:'9%',d:'19 of 214 ads'}]),{you:null,category:9});assert.deepEqual(priorityShares([{k:'Your usage',v:'30%',d:'market 24% of ads'}]),{you:30,category:24});});

test('unscored ads never imply zero winners, while a known label can have a real zero count',()=>{assert.deepEqual(winnerLabelCounts(['Proven winner','Rising'],[null,undefined]),{'Proven winner':null,Rising:null});assert.deepEqual(winnerLabelCounts(['Proven winner','Rising'],['Rising',null]),{'Proven winner':0,Rising:1});});
