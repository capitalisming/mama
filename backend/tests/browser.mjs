import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {createApp} from '../dist/app.js'
import {config} from '../dist/config.js'

const cfg=config({APP_MODE:'mock'})
const {app,service}=createApp(cfg)
const url=await app.listen({port:0,host:'127.0.0.1'})
cfg.origins.push(url)
const b=await chromium.launch()
try{
  const p=await b.newPage({reducedMotion:'reduce'})
  p.setDefaultTimeout(7000)
  const errors=[],bodies=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',req=>{if(req.method()==='POST')bodies.push(req.postDataJSON())})
  const click=id=>p.click('#'+id)
  await p.goto(url)
  for(const id of ['sound','start','type','next'])await click(id)
  const send=async(text,n)=>{
    await p.fill('textarea',text)
    await click('send')
    await p.waitForFunction(k=>game.history.length===k,n)
    return p.evaluate(()=>[game.trust,game.history.at(-1).source])
  }
  assert.deepEqual(await send('Я рядом',1),[34,'mock'])
  await p.context().setOffline(true)
  assert.deepEqual(await send('Подожди',2),[42,'offline'])
  await p.context().setOffline(false)
  assert.deepEqual(await send('Не называй код',3),[58,'mock'])
  assert.deepEqual(await send('Сами позвоним в банк, это мошенники',4),[80,'mock'])
  assert.deepEqual(await p.evaluate(()=>[game.result,game.history.length]),['win',4])
  assert.deepEqual(bodies.at(-1).context.trust,58)
  assert.equal(new Set(bodies.map(r=>r.sessionId)).size,1)
  assert.equal(service.metrics.providerCalls,3)
  for(const id of ['next','review','family','gen'])await click(id)
  const word=await p.inputValue('#word')
  assert.ok(word&&!JSON.stringify(bodies).includes(word))
  assert.equal(service.metrics.requests,3)
  for(const id of ['again','start','type','next'])await click(id)
  assert.deepEqual(await send('Мамуль, я на твоей стороне, притормозим на секундочку.',1),[40,'mock'])
  assert.notEqual(bodies[0].sessionId,bodies.at(-1).sessionId)
  // Hold a response, then restart before the response can update the visible game.
  let release
  const gate=new Promise(resolve=>release=resolve)
  await p.route('**/api/turn',async route=>{
    const response=await route.fetch()
    await gate
    await route.fulfill({response}).catch(()=>{})
  })
  await p.fill('textarea','Не называй код')
  const started=p.waitForRequest('**/api/turn')
  await click('send')
  await started
  await p.evaluate(()=>intro())
  release()
  await p.waitForSelector('#start')
  await p.waitForTimeout(100)
  assert.deepEqual(await p.evaluate(()=>[game.trust,game.history.length]),[30,0])
  assert.deepEqual(errors,[])
  console.log('PASS mock → browser offline → mock, 80 on turn four, memo private, new round, late response')
}finally{await b.close();await app.close()}
