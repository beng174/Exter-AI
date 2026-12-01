import test from 'node:test';
import assert from 'node:assert/strict';
import {profileResponseSchema,splitProfileOutput} from '../server/profiling/extension.js';
import {IMAGE_RESPONSE_SCHEMA} from '../server/image/schema.js';
import {VIDEO_RESPONSE_JSON_SCHEMA} from '../server/video/prompt.js';
import {profileInput,profileFactor} from './fixtures/profile.js';
import {buildCreativeProfile} from '../shared/profiling/rules.js';
import {geminiRejection} from '../server/gemini/rejection.js';
import {DecisionProvider} from '../server/decision/provider.js';
import {CategoryError} from '../server/public-categories/provider.js';

test('WR-02 every native media schema has a small unconstrained profile transport and no profile enum state explosion',()=>{
 for(const format of ['video','static_image','carousel','catalogue'] as const){
  const base=format==='video'?VIDEO_RESPONSE_JSON_SCHEMA:IMAGE_RESPONSE_SCHEMA;
  const schema=profileResponseSchema(base,profileInput({format})) as any;
  assert(Buffer.byteLength(JSON.stringify(schema))<16000,'Regression ceiling for the complete schema, not an assertion of live provider acceptance.');
  assert(Buffer.byteLength(JSON.stringify(schema))-Buffer.byteLength(JSON.stringify(base))<512);
  assert.equal(schema.properties.profile_factors.type,'string');
  assert(!/"(?:enum|anyOf|oneOf|properties)"/.test(JSON.stringify(schema.properties.profile_factors)));
 }
});
test('WR-02 decoded profile values still require controlled choices and real evidence',()=>{
 const input=profileInput(),factor=profileFactor('primaryPersona',{choice:'Gift buyer',other:null});
 const decoded=splitProfileOutput({angle:'gifting',profile_factors:JSON.stringify({primaryPersona:factor})},true);
 assert.equal((decoded.native as any).angle,'gifting');assert.deepEqual(decoded.extra?.primaryPersona,factor);
 const valid=buildCreativeProfile(input,decoded.extra||{},{model:'fixture',at:'2026-12-01T00:00:00Z'});
 assert.deepEqual(valid.factors.primaryPersona.value,{choice:'Gift buyer',other:null});
 const invalid=buildCreativeProfile(input,{primaryPersona:{...factor,value:{choice:'Invented persona',other:null}}},{model:'fixture',at:'2026-12-01T00:00:00Z'});
 assert.equal(invalid.factors.primaryPersona.value,null);
 assert.equal(splitProfileOutput({profile_factors:'not JSON'},true).extra,null);
 assert.equal(splitProfileOutput({profile_factors:'x'.repeat(120001)},true).extra,null);
});
test('WR-05 provider rejection keeps Google status/reason but no secret, URL or body',async()=>{
 const env={GEMINI_API_KEY:'fixture-key-do-not-export'},message='The specified schema produces a constraint that has too many states for serving. '+env.GEMINI_API_KEY+' https://private.example/path?token=hidden';
 const d=await geminiRejection(Response.json({error:{code:400,status:'INVALID_ARGUMENT',message}} ,{status:400}),env);
 assert.equal(d.httpStatus,400);assert.equal(d.providerStatus,'INVALID_ARGUMENT');assert.match(d.message,/too many states/);
 assert(!JSON.stringify(d).includes(env.GEMINI_API_KEY));assert(!d.message.includes('https://'));assert(d.message.length<=300);
 const provider=new DecisionProvider({env,fetch:async()=>Response.json({error:{code:400,status:'INVALID_ARGUMENT',message}}, {status:400})});
 await assert.rejects(()=>provider.start([{key:'pain',prompt:'Fixture only',data:{}}]),e=>e instanceof CategoryError&&e.rejected&&e.providerDiagnostic?.httpStatus===400&&e.message.includes('too many states'));
});
