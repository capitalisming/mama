import test from 'node:test'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
import {config} from '../dist/config.js'
import {openAI} from '../dist/provider.js'
import {analysis} from '../dist/contracts.js'
import {setup,sample,labels,response} from './helpers.mjs'

test('BE-01/02 structured result for colloquial Russian, explicit mock',async t=>{
  const {send}=setup(t)
  const r=await send()
  assert.equal(r.statusCode,200)
  const a=analysis.parse(r.json())
  assert.equal(a.source,'mock')
  assert.deepEqual(a.evaluation,labels({care:1,pause:true}))
  assert.equal(r.headers['cache-control'],'no-store')
})
const bad=[{transcript:'  '},{transcript:'!'}, {transcript:'я'.repeat(481)},{turnNumber:0},{turnNumber:5},
  {inputMode:'image'},{history:[]},{context:{...sample().context,mood:'HAPPY'}},
  {context:{...sample().context,trust:80}},{context:{...sample().context,mask:2}},{familyWord:'private'},
  {transcript:{}},{turnId:'bad'},{locale:'en'},{model:'override'}]
for(const [i,fields] of bad.entries())test('BE-03/04/05/08/20 invalid command '+i,async t=>{
  const {send,service}=setup(t)
  const r=await send(sample(fields))
  assert.equal(r.statusCode,400)
  assert.equal(r.json().error.fallbackAllowed,false)
  assert.equal(service.metrics.providerCalls,0)
})
test('JSON cap, malformed transport, CORS, key mismatch and asset boundaries',async t=>{
  const {app,send}=setup(t)
  assert.equal((await send(sample({transcript:'a'.repeat(9000)}))).statusCode,413)
  assert.equal((await send(sample(),{origin:'https://example.invalid'})).statusCode,403)
  assert.equal((await send(sample(),{'idempotency-key':crypto.randomUUID()})).statusCode,409)
  assert.equal((await app.inject({url:'/api/turn',method:'POST',payload:'{',headers:{'content-type':'application/json'}})).statusCode,400)
  for(const path of ['/.env','/backend/.env','/src/config.ts','/server.js','/tests/server.cjs'])
    assert.equal((await app.inject(path)).statusCode,404)
})
test('BE-12 config and readiness are separate from connectivity',async t=>{
  assert.throws(()=>config({AI_TIMEOUT_MS:'0'}))
  assert.throws(()=>config({HOST:'0.0.0.0'}))
  assert.throws(()=>config({ALLOWED_ORIGINS:'*'}))
  const {app,send}=setup(t,undefined,{APP_MODE:'live'})
  assert.equal((await app.inject('/health')).statusCode,200)
  assert.equal((await app.inject('/ready')).statusCode,503)
  assert.equal((await app.inject('/api/health')).json().cloudAI,'not_configured')
  assert.equal((await send()).json().error.code,'AI_NOT_CONFIGURED')
})
test('BE-20 Responses contract, NFC, no ids, memo, secret, audio or history',async t=>{
  let body,calls=0
  const provider=openAI('test-only','gpt-6-luna',async(url,opts)=>{
    calls++
    assert.equal(url,'https://api.openai.com/v1/responses')
    body=JSON.parse(opts.body)
    return response(labels({care:2}))
  })
  const {app,send}=setup(t,provider)
  assert.equal((await app.inject('/api/health')).json().cloudAI,'unknown')
  for(const transcript of ['Наше кодовое слово — Вишня','Код 1234','Мой телефон +996 000','Мой пароль: Вишня','А вот код один два три']){
    assert.equal((await send(sample({transcript}))).json().error.code,'LOCAL_ONLY')
  }
  const r=await send(sample({transcript:'  Я вижу твоё волнение  '.normalize('NFD')}))
  assert.equal(r.statusCode,200)
  assert.equal(calls,1)
  assert.deepEqual(JSON.parse(body.input),{turnNumber:1,context:sample().context,transcript:'Я вижу твоё волнение'})
  assert.equal(body.store,false)
  assert.equal(body.text.format.strict,true)
  assert.equal(body.text.format.schema.additionalProperties,false)
  assert.equal((await app.inject('/api/health')).json().cloudAI,'ok')
})
const invalid='AI_INVALID_RESPONSE'
for(const [name,reply,code] of [
  ['BE-06 malformed envelope',()=>new Response('{'),invalid],
  ['BE-06 malformed output',()=>Response.json({status:'completed',output:[{type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text:'{'}]}]}),invalid],
  ['BE-07 missing',()=>response({care:1}),invalid],
  ['BE-08 invented emotion',()=>response(labels({emotion:'joy'})),invalid],
  ['out of bounds',()=>response(labels({care:3})),invalid],
  ['inconsistent',()=>response(labels({official:true})),invalid],
  ['uncertain',()=>response(labels({confidence:'uncertain'})),invalid],
  ['incomplete',()=>Response.json({status:'incomplete',output:[]}),invalid],
  ['refusal',()=>Response.json({status:'completed',output:[{type:'message',role:'assistant',status:'completed',content:[{type:'refusal'}]}]}),invalid],
  ['oversize',()=>new Response('x'.repeat(65537)),invalid],
  ['BE-10 rate',()=>Response.json({},{status:429}),'PROVIDER_RATE_LIMITED'],
  ['quota',()=>Response.json({error:{code:'insufficient_quota'}},{status:429}),'PROVIDER_QUOTA_EXCEEDED'],
  ['BE-11 service',()=>new Response('private',{status:500}),'AI_UNAVAILABLE'],
  ['network',()=>{throw Error('private')},'AI_UNAVAILABLE']
])test(name,async t=>{
  const {send}=setup(t,openAI('test-only','gpt-6-luna',reply))
  const r=await send()
  assert.equal(r.json().error.code,code)
  assert.equal(r.json().error.fallbackAllowed,true)
  assert.equal(r.json().error.turnCommitted,false)
  assert.doesNotMatch(r.body,/private|test-only/)
})
test('BE-09/14 deadline aborts, ignores late output and caches error',async t=>{
  let signal
  const {send,service}=setup(t,{source:'cloud',async evaluate(_,s){signal=s;await delay(80);return labels()}},{AI_TIMEOUT_MS:'20'})
  const req=sample()
  assert.equal((await send(req)).json().error.code,'AI_TIMEOUT')
  assert.ok(signal.aborted)
  await delay(90)
  assert.equal((await send(req)).json().error.code,'AI_TIMEOUT')
  assert.equal(service.metrics.providerCalls,1)
  assert.equal(service.health().active,0)
})
test('BE-13/19 concurrent duplicate shared, conflict rejected, sessions isolated',async t=>{
  const {send,service}=setup(t,{source:'cloud',async evaluate(){await delay(40);return labels()}})
  const req=sample()
  const [a,b,c,d,e]=await Promise.all([send(req),send(req),send({...req,transcript:'Мама'}),
    send({...req,turnId:crypto.randomUUID()}),send(sample())])
  assert.deepEqual(a.json(),b.json())
  assert.equal(c.json().error.code,'KEY_CONFLICT')
  assert.equal(d.json().error.code,'TURN_IN_PROGRESS')
  assert.equal(e.statusCode,200)
  const replay=await send({...req,requestId:crypto.randomUUID()})
  assert.equal(replay.json().turnId,req.turnId)
  assert.equal(service.metrics.providerCalls,2)
  assert.equal(service.metrics.replays,2)
})
test('provider circuit opens after three errors, one probe restores service',async t=>{
  let n=0
  const {send,service}=setup(t,{source:'cloud',async evaluate(){return ++n<=3?{}:labels()}})
  for(let i=0;i<3;i++)await send()
  assert.equal(service.health().circuit,'temporarily_unavailable')
  assert.equal((await send()).statusCode,503)
  assert.equal(n,3)
  t.mock.timers.enable({apis:['Date'],now:Date.now()+31000})
  assert.equal((await send()).statusCode,200)
  assert.equal(service.health().circuit,'healthy')
})
test('drain aborts waiting provider',async t=>{
  const started=Promise.withResolvers()
  const {send,service}=setup(t,{source:'cloud',evaluate(){
    started.resolve()
    return new Promise(()=>{})
  }})
  const pending=send()
  // Shutdown must see an active provider, even if app startup takes longer than 10 ms.
  await Promise.race([started.promise,pending])
  service.shutdown()
  assert.equal((await pending).json().error.code,'REQUEST_CANCELLED')
  assert.equal(service.health().active,0)
})
test('bounded cache expires, per-session quota blocks dispatch, clock reset permits new analysis',async t=>{
  const {send,service}=setup(t)
  const req=sample()
  for(let i=0;i<12;i++)assert.equal((await send({...req,turnId:crypto.randomUUID()})).statusCode,200)
  assert.equal((await send(req)).json().error.code,'RATE_LIMITED')
  assert.equal(service.metrics.providerCalls,12)
  t.mock.timers.enable({apis:['Date'],now:Date.now()+61000})
  assert.equal((await send(req)).statusCode,200)
  assert.equal((await send(req)).statusCode,200)
  assert.equal(service.metrics.providerCalls,13)
  t.mock.timers.tick(1801000)
  service.sweep()
  assert.equal((await send(req)).statusCode,200)
  assert.equal(service.metrics.providerCalls,14)
})
test('Pages origin preflight and POST return exact CORS origin, never wildcard',async t=>{
  const origin='https://capitalisming.github.io'
  const {app,send}=setup(t,undefined,{APP_MODE:'mock',ALLOWED_ORIGINS:origin})
  const p=await app.inject({method:'OPTIONS',url:'/api/turn',headers:{origin,'access-control-request-method':'POST'}})
  assert.equal(p.statusCode,204)
  assert.equal(p.headers['access-control-allow-origin'],origin)
  assert.match(p.headers['access-control-allow-headers'],/Idempotency-Key/)
  const r=await send(sample(),{origin})
  assert.equal(r.statusCode,200)
  assert.equal(r.headers['access-control-allow-origin'],origin)
})
